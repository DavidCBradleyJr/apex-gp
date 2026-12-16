// Installed McLaren model in the actual engine; no GLB or production injection.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {connect} from './chrome-cdp.mjs';
const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
const expected=manifest.cars.mclaren;
const reviewedComplete=expected.sha256==='39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a';assert(expected.sha256==='84fe3458c1982882c1eaf19b742f4dbbeb293d6480ab6f182ad53f8063bd43ba'||reviewedComplete,'Only exact reviewed front-feature successor');
const origin=new URL(process.env.APEX_TEST_ORIGIN||'http://127.0.0.1:8779');
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
const out=process.env.APEX_TEST_OUTPUT||'.preview/mclaren84-installed';fs.mkdirSync(out,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const parts={mclaren_clean_nose_cap_pilot:6,mclaren_front_F_sensor_pilot:168,mclaren_clean_nose_vector_livery_pilot:1096};
const report={status:'PASS',scope:'Installed front-feature rendering, camera visibility and team-swap ownership; no full car accuracy or continuous clearance verdict',mclarenSha:expected.sha256,engineSha:sha(fs.readFileSync('src/game.js')),reviewedCompleteDryFronts:reviewedComplete,samples:[]};
const c=await connect();
try{
 await c.call('Network.enable');
 await c.call('Network.setCacheDisabled',{cacheDisabled:true});
 await c.call('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});
 await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
 await c.call('Page.navigate',{url:new URL('/src/play.html?team=mclaren&pose=steer&cam=0&quality=1&d=0&line=off',origin).href});
 await c.until('typeof game!=="undefined"&&latestTelemetry?.ready&&latestTelemetry.modelTeam==="mclaren"',60000);
 await c.call('Runtime.evaluate',{expression:'game.mute(true);game.key("F24",false)',userGesture:true});
 await c.evaluate(`document.querySelector('pre').hidden=true;window.mclInstalledTest={draws:{},disposals:{},samples:{}};
  for(const name of ${JSON.stringify(Object.keys(parts))}){
   const o=game.scene.getObjectByName('player-car').getObjectByName(name);if(!o)throw Error('Missing '+name);
   o.onBeforeRender=()=>{if(!game.renderer.getRenderTarget())mclInstalledTest.draws[name]=(mclInstalledTest.draws[name]||0)+1};
   o.geometry.addEventListener('dispose',()=>mclInstalledTest.disposals[name]=(mclInstalledTest.disposals[name]||0)+1);
  }
  const render=game.renderer.render;game.renderer.render=function(scene,camera){
   const player=game.scene.getObjectByName('player-car');
   if(!this.getRenderTarget()&&player?.userData.modelTeam==='mclaren'){
    const visible=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true},parts={};
    for(const name of ${JSON.stringify(Object.keys(parts))}){const o=player.getObjectByName(name);parts[name]={triangles:o.geometry.index.count/3,carBody:o.userData.carBody,visible:visible(o),alphaTest:o.material.alphaTest,depthWrite:o.material.depthWrite,mainDraws:mclInstalledTest.draws[name]||0}};
    const wheels=[];player.traverse(o=>{if(o.userData.wheel!==undefined)wheels.push({index:o.userData.wheel,visible:visible(o)})});
    const rig=game.scene.getObjectByName('shared-cockpit'),frontProxies=rig.children.filter(o=>o.isGroup&&Math.abs(o.position.x-1.71)<1e-6&&Math.abs(Math.abs(o.position.z)-.8)<1e-6).map(o=>({visible:visible(o),meshes:o.children.filter(c=>c.isMesh).length}));
    mclInstalledTest.samples[game.state.camMode]={camera:game.state.camMode,telemetryCamera:latestTelemetry.camera,parts,wheels,frontProxies,sharedCockpit:visible(rig)};
   }
   return render.call(this,scene,camera);
  }`);
 const served=await c.evaluate(`(async()=>{const b=await(await fetch(APEX_TEAM_CARS.mclaren.url)).arrayBuffer();return{sha:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),n=>n.toString(16).padStart(2,'0')).join(''),url:APEX_TEAM_CARS.mclaren.url,catalog:APEX_TEAM_CARS.mclaren.sha256}})()`);
 assert.equal(served.sha,expected.sha256);assert.equal(served.catalog,expected.sha256);
 assert.equal(new URL(served.url).searchParams.get('v'),expected.sha256.slice(0,12));report.served=served;
 for(const camera of [0,1,2]){
  await c.evaluate(`game.camera(${camera})`);await new Promise(r=>setTimeout(r,600));
  const sample=await c.evaluate(`({...mclInstalledTest.samples[${camera}],glError:game.renderer.getContext().getError()})`);
  assert.equal(sample.camera,camera);assert.equal(sample.glError,0);assert.equal(sample.wheels.length,4);
  assert.deepEqual(sample.wheels.map(w=>w.index).sort(),[0,1,2,3]);
  for(const wheel of sample.wheels)assert.equal(wheel.visible,camera!==2||wheel.index>=2||reviewedComplete);
  assert.equal(sample.frontProxies.length,2);assert(sample.frontProxies.every(p=>p.meshes>0&&p.visible===(camera===2&&!reviewedComplete)));
  for(const[name,triangles]of Object.entries(parts)){
   assert.equal(sample.parts[name].triangles,triangles);assert.equal(sample.parts[name].carBody,true);
   assert.equal(sample.parts[name].visible,camera!==2);if(camera!==2)assert(sample.parts[name].mainDraws>0);
  }
  assert.equal(sample.parts.mclaren_clean_nose_vector_livery_pilot.alphaTest,.5);assert(sample.parts.mclaren_clean_nose_vector_livery_pilot.depthWrite);
  assert.equal(sample.sharedCockpit,camera===2);report.samples.push(sample);
  fs.writeFileSync(path.join(out,'mclaren-camera-'+camera+'.png'),Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
 }
 await c.evaluate('game.team("ferrari");game.camera(2)');
 await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="ferrari"&&!!game.scene.getObjectByName("team-pov-ferrari")',60000);
 const swapped=await c.evaluate(`({newPartsAbsent:${JSON.stringify(Object.keys(parts))}.every(n=>!game.scene.getObjectByName('player-car').getObjectByName(n)),disposals:mclInstalledTest.disposals,driver:game.scene.getObjectByName('team-pov-ferrari').userData.driverSha,glError:game.renderer.getContext().getError()})`);
 assert(swapped.newPartsAbsent);assert.equal(swapped.driver,manifest.cars.ferrari.pov.driver.sha256);assert.equal(swapped.glError,0);
 for(const name of Object.keys(parts))assert.equal(swapped.disposals[name],1,'New geometry released exactly once: '+name);
 report.swapToFerrari=swapped;
 await c.evaluate('game.team("mclaren");game.camera(0)');await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="mclaren"',60000);
 assert(await c.evaluate(`${JSON.stringify(Object.keys(parts))}.every(n=>!!game.scene.getObjectByName('player-car').getObjectByName(n))&&!game.scene.getObjectByName('team-pov-ferrari')`));report.swapBackToMcLaren=true;
 report.exceptions=c.events.filter(e=>e.method==='Runtime.exceptionThrown');assert.equal(report.exceptions.length,0);
 fs.writeFileSync(path.join(out,'chrome-installed-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await c.close();}
