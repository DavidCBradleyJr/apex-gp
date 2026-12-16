// Verifies the published-layout garage selection against an installed fitted cockpit.
import assert from 'node:assert/strict';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { connect } from './chrome-cdp.mjs';
const [team, evidenceDirectory]=process.argv.slice(2);
const manifest=JSON.parse(readFileSync(new URL('../assets/f1-2026/package-manifest.json',import.meta.url)));
const profile=manifest.cars[team]?.fittedCockpit;
assert(profile,'Select a team with an installed fitted cockpit');
const origin=new URL(process.env.APEX_TEST_ORIGIN??'http://127.0.0.1:8779');
assert.equal(origin.hostname,'127.0.0.1');
const artifacts=evidenceDirectory?realpathSync(evidenceDirectory):null;
if(artifacts){
  const project=realpathSync(new URL('../assets/f1-2026/',import.meta.url))+sep;
  assert.match(project,/^d:[\\/]/i);
  assert(artifacts.startsWith(project),'Evidence directory must be within the D: project');
}
const c=await connect();
async function capture(label){
  if(!artifacts)return;
  const data=(await c.call('Page.captureScreenshot',{format:'png'})).data;
  writeFileSync(resolve(artifacts,team+'-'+label+'.png'),Buffer.from(data,'base64'));
}
try {
  await c.call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  await c.call('Page.addScriptToEvaluateOnNewDocument',{source:`
    navigator.getGamepads=()=>[];
    localStorage.setItem('apexgp.rig.asked','1');
    localStorage.setItem('apexgp.settings.v1',JSON.stringify({team:'apex',gfx:'0',map:false}));
    let api;
    Object.defineProperty(window,'ApexGP',{configurable:true,get(){return api},set(value){
      api=value;const create=value.create;value.create=(...args)=>window.fittedGame=create(...args);
    }});
  `});
  await c.call('Page.navigate',{url:new URL('/docs/index.html',origin).href});
  await c.until('!!window.fittedGame&&!!document.querySelector("#garageBtn")?.onclick');
  await c.evaluate(`for(const d of document.querySelectorAll('dialog[open]'))d.close();document.querySelector('#garageBtn').click();true`);
  await c.until('!!document.querySelector(".agp-garage[open]")');
  const card=JSON.stringify('[data-team='+team+']');
  const teamId=JSON.stringify(team);
  await c.evaluate(`document.querySelector(${card}).click();true`);
  await c.until(`document.querySelector(${card}).getAttribute('aria-pressed')==='true'&&!document.querySelector('.agpg-confirm').disabled`);
  await new Promise(resolve=>setTimeout(resolve,1000));
  await capture('podium');
  await c.evaluate("document.querySelector('.agpg-confirm').click();true");
  await c.until(`JSON.parse(localStorage.getItem('apexgp.settings.v1')).team===${teamId} && !document.querySelector('.agp-garage').open && fittedGame.scene.getObjectByName('player-car')?.userData.modelTeam===${teamId}`);
  await c.evaluate("fittedGame.begin({});Object.assign(fittedGame.state,{phase:'paused',camMode:2,lineMode:0});true");
  await c.until(`!!fittedGame.scene.getObjectByName('team-pov-'+${teamId})?.visible`);
  const stats=await c.evaluate(`(()=>{
    const game=fittedGame,fit=game.scene.getObjectByName('team-pov-'+${teamId});
    return {team:game.scene.getObjectByName('player-car').userData.modelTeam,
      sha:fit.userData.carSha,driver:fit.userData.driverFit,url:APEX_TEAM_CARS[${teamId}].fittedCockpit.part.url,
      error:game.renderer.getContext().getError()};
  })()`);
  assert.equal(stats.team,team);
  assert.equal(stats.sha,profile.part.sha256);
  assert.equal(stats.error,0);
  assert.equal(new URL(stats.url).pathname,'/docs/vendor/f1-models/'+profile.part.file);
  assert.equal(new URL(stats.url).searchParams.get('v'),profile.part.sha256.slice(0,12));
  assert.equal(c.events.filter(e=>e.method==='Runtime.exceptionThrown').length,0);
  await capture('game');
  if(artifacts)writeFileSync(resolve(artifacts,'podium-to-cockpit.json'),JSON.stringify(stats,null,2)+'\n');
  console.log('Podium to fitted cockpit PASS',JSON.stringify(stats));
}finally{await c.close();}
