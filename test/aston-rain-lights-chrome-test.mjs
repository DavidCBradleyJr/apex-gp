import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {connect} from './chrome-cdp.mjs';
import {astonRearLampLenses} from '../tools/lib/f1-aston-melbourne-finish-scope.mjs';
import {reviewedAstonMelbourneFinish} from '../tools/lib/f1-reviewed-aston-melbourne-finish.mjs';
import {reviewedAudiFrontAero} from '../tools/lib/f1-reviewed-audi-front-aero.mjs';

const team=process.argv.includes('--audi')?'audi':'aston';
const study='assets/f1-2026/'+(team==='audi'?'audi-r26-melbourne-rear-wing-study':'aston-amr26-melbourne-finish-study');
const report=JSON.parse(fs.readFileSync(path.join(study,'report.json')));
const lampNames=team==='audi'?report.lamps:astonRearLampLenses;
const origin=new URL(process.env.APEX_TEST_ORIGIN||'http://127.0.0.1:8779');
assert.equal(origin.hostname,'127.0.0.1');
const output=path.resolve(process.env.APEX_TEST_OUTPUT||path.join(study,'evidence','rain-lights'));
assert.match(output,/^d:[\\/]/i);
fs.mkdirSync(output,{recursive:true});

function probe(names) {
  window.readRainLamps=actor=>{
    const car=game.scene.getObjectByName(actor);
    const lamps=names.map(name=>car?.getObjectByName(name));
    if(lamps.some(mesh=>!mesh?.isMesh))return null;
    return {
      visible:car.visible,model:car.children.find(node=>node.userData.modelSha)?.userData.modelSha,
      lights:lamps.map(mesh=>({
        name:mesh.name,material:mesh.material.uuid,intensity:mesh.material.emissiveIntensity,
        emissive:mesh.material.emissive.toArray(),position:mesh.position.toArray(),shadows:mesh.castShadow,
      })),
    };
  };
}
const c=await connect(), samples={}, images={};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
const audi=team==='audi'?reviewedAudiFrontAero(manifest):null;
const adopted=audi?.rear??reviewedAstonMelbourneFinish(manifest);
assert.equal(adopted.exterior,(report.output??report.outputs.exterior).sha256);
const pins={model:(audi?.active??adopted.active).exterior,game:sha(fs.readFileSync('src/game.js'))};
const player='player-car';
const query=actor=>'readRainLamps('+JSON.stringify(actor)+')';
const step=async expression=>{
  const result=await c.call('Runtime.evaluate',{expression,userGesture:true});
  assert(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));
};

async function expect(actor,intensity) {
  const expression=query(actor);
  await c.until(expression+'?.visible&&'+expression+'.lights.every(light=>light.intensity==='+intensity+')',25000);
  const result=await c.evaluate(expression);
  assert.equal(result.model,pins.model);
  assert.deepEqual(result.lights.map(light=>light.name),lampNames);
  assert.equal(new Set(result.lights.map(light=>light.material)).size,1);
  return result;
}
async function capture(name) {
  const png=Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64');
  assert(png.length>20000);
  fs.writeFileSync(path.join(output,name+'.png'),png);
  images[name]=sha(png);
}

try {
  await c.call('Network.enable');
  await c.call('Network.setCacheDisabled',{cacheDisabled:true});
  await c.call('Emulation.setDeviceMetricsOverride',{width:1050,height:665,deviceScaleFactor:1,mobile:false});
  await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
  await c.call('Page.navigate',{url:new URL('/src/play.html?team='+team+'&track=virel&pose=steer&quality=2&cam=0&d=0&line=off',origin).href});
  await c.until('typeof game!=="undefined"&&latestTelemetry?.ready',60000);
  await c.evaluate('('+probe.toString()+')('+JSON.stringify(lampNames)+')');
  const served=await c.evaluate('(async()=>{const hash=async url=>{const res=await fetch(url);if(!res.ok)throw Error(res.status);return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await res.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("");};return {model:await hash(APEX_TEAM_CARS['+JSON.stringify(team)+'].url),game:await hash("/src/game.js")};})()');
  assert.deepEqual(served,pins);
  await step('game.mute(true);game.key("F24",false);document.querySelector("#hud").hidden=true');
  const fixedView='game.sim.placeAt(220,0);game.state.poseCam={a:3.06,r:4.5,h:.94};game.state.phase="paused";';
  await step('game.begin({wet:false});'+fixedView);
  samples.dry=await expect(player,0);
  await capture('dry');
  await step('game.begin({wet:true});'+fixedView);
  samples.wet=await expect(player,2.5);
  assert.equal(samples.dry.lights[0].material,samples.wet.lights[0].material);
  assert(samples.wet.lights.every(mesh=>mesh.emissive[0]>2*mesh.emissive[1]));
  await capture('wet');
  assert.notEqual(images.dry,images.wet);

  const actor=await c.evaluate('(()=>{game.begin({mode:"race",laps:1,skill:"pro",wet:true});const ai=game.race.cars[0];ai.team='+JSON.stringify(team)+';ai.sim.placeAt(220,4);game.state.phase="paused";return "opponent-"+ai.code;})()');
  samples.opponentWet=await expect(actor,2.5);
  assert.notEqual(samples.opponentWet.lights[0].material,samples.wet.lights[0].material);
  await c.evaluate('game.race.cars[0].sim.setup.wet=false');
  samples.opponentDry=await expect(actor,0);
  samples.playerDuringDryOpponent=await expect(player,2.5);

  await step('game.begin({wet:true,ghost:true});game.state.phase="paused";game.state.ghost=true;game.sim.lap=1;const s=game.sim;s.bestRec={n:2,t:[0,100],x:[s.x+10,s.x+10],z:[s.z,s.z],psi:[s.psi,s.psi],v:[0,0],thr:[0,0],brk:[0,0],lapTime:100,sectors:[30,60,100],lap:1};');
  await c.until('readRainLamps("ghost-car")?.visible');
  samples.ghost=await c.evaluate('readRainLamps("ghost-car")');
  assert(samples.ghost.lights.every(mesh=>!mesh.shadows&&mesh.emissive[2]>mesh.emissive[0]&&mesh.material!==samples.wet.lights[0].material));
  await step('game.begin({wet:false});'+fixedView);
  samples.returnedToDry=await expect(player,0);
  await c.evaluate('window.rainLampDisposals=0;game.scene.getObjectByName("player-car").getObjectByName('+JSON.stringify(lampNames[0])+').material.addEventListener("dispose",()=>rainLampDisposals++);game.team("mercedes")');
  await c.until('latestTelemetry?.ready&&!readRainLamps("player-car")');
  assert.equal(await c.evaluate('rainLampDisposals'),1);
  await c.evaluate('game.team('+JSON.stringify(team)+')');
  samples.reloaded=await expect(player,0);
  assert.notEqual(samples.reloaded.lights[0].material,samples.dry.lights[0].material);
  assert.equal(await c.evaluate('rainLampDisposals'),1);
  assert(c.events.every(e=>e.method!=='Runtime.exceptionThrown'&&
    !(e.method==='Runtime.consoleAPICalled'&&e.params.type==='error')));
  fs.writeFileSync(path.join(output,'receipt.json'),JSON.stringify({status:'PASS',pins,samples,images},null,2)+'\n');
  console.log('PASS '+team+' rear lights, dry/wet, player and AI material isolation, ghost and dry reset.');
} finally {await c.close();}
