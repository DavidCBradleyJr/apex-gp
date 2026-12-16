// Installed dedicated POV: use disposable local Chrome and current package pins.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {connect} from './chrome-cdp.mjs';
import {reviewedFerrariCowlPaint} from '../tools/lib/f1-reviewed-ferrari-cowl.mjs';
const manifest = JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
const exterior = manifest.cars.ferrari;
const expected = exterior.pov;
const cowl = reviewedFerrariCowlPaint(manifest);
const out = process.env.APEX_TEST_OUTPUT || '.preview/ferrari-pov-nose';
const origin = new URL(process.env.APEX_TEST_ORIGIN || 'http://127.0.0.1:8779');
assert(['localhost','127.0.0.1','[::1]'].includes(origin.hostname));
fs.mkdirSync(out,{recursive:true});
const pages=['src/index.html','src/play.html','docs/index.html','design/project/Main.dc.html'];const pageVersions=Object.fromEntries(pages.map(file=>[file,[...new Set([...fs.readFileSync(file,'utf8').matchAll(/[?&]v=(team-garage-\d+)/g)].map(m=>m[1]))]]));for(const versions of Object.values(pageVersions))assert.equal(versions.length,1,'One cache version per HTML');const expectedVersion=pageVersions['src/play.html'][0];assert(Object.values(pageVersions).every(v=>v[0]===expectedVersion),'All source/build/Design cache tags agree');
const c=await connect(),report={status:'PASS',scope:'Installed dedicated POV nose consistency and sampled steering; no full cockpit accuracy/continuous collision verdict',carSha:expected.car.sha256,driverSha:expected.driver.sha256,samples:[]};
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1800,height:1200,deviceScaleFactor:1,mobile:false});await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
 await c.call('Page.navigate',{url:new URL('/src/play.html?team=ferrari&pose=steer&cam=2&quality=1&d=0&line=off',origin).href});await c.until('typeof game!=="undefined" && latestTelemetry?.ready && !!game.scene.getObjectByName("team-pov-ferrari")',60000);await c.evaluate('document.querySelector("pre").hidden=true');
 if(cowl) {
  const served = await c.evaluate("(async () => {const fer=APEX_TEAM_CARS.ferrari;return Promise.all([fer,fer.pov.car,fer.pov.driver].map(async part=>({url:part.url,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await(await fetch(part.url)).arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')})));})()");
  const parts=[exterior,expected.car,expected.driver];
  assert.deepEqual(served.map(part=>part.sha256),parts.map(part=>part.sha256));
  for(const [i,part] of served.entries()) {
    const url = new URL(part.url);
    assert.equal(path.basename(url.pathname),parts[i].file);
    assert.equal(url.searchParams.get('v'),part.sha256.slice(0,12));
  }
  report.served=served;
 }
 for(const angle of [0,-180,180]){
  await c.evaluate(`game.sim.roadAngle=ApexGP.CAR.maxLock*${angle}/180`);await new Promise(r=>setTimeout(r,350));
  const data=await c.evaluate(`(()=>{const p=game.scene.getObjectByName('team-pov-ferrari'),n=p.getObjectByName('ferrari_pov_nose_vector_livery');return{carSha:p.userData.carSha,driverSha:p.userData.driverSha,steeringFrame:p.userData.steeringFrame,decal:n?{visible:n.visible,triangles:n.geometry.index.count/3,alphaTest:n.material.alphaTest,depthWrite:n.material.depthWrite,texture:!!n.material.map}:null,glError:game.renderer.getContext().getError()}})()`);
  if(cowl) {
   const body = await c.evaluate("(() => {const p=game.scene.getObjectByName('team-pov-ferrari'),b=p.getObjectByName('body'),m=b.material;return {visible:p.visible&&b.visible,material:m.name,texture:[m.map.image.width,m.map.image.height],triangles:b.geometry.index.count/3};})()");
   assert(body.visible);
   assert.match(body.material,/SF-26 cowl paint study\)$/);
   assert.deepEqual(body.texture,[2048,2048]);
   assert.equal(body.triangles,41331);
   data.body=body;
  }
  assert.equal(data.carSha,expected.car.sha256);assert.equal(data.driverSha,expected.driver.sha256);assert.equal(data.glError,0);assert(data.decal?.visible&&data.decal.texture&&data.decal.depthWrite);assert.equal(data.decal.alphaTest,.5);assert.equal(data.decal.triangles,2001);report.samples.push({angle,...data});fs.writeFileSync(path.join(out,'chrome-installed-'+angle+'.png'),Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
 }
 if(cowl) {
  await c.evaluate("game.graphics(2);game.camera(0);game.state.poseCam={a:.72,r:4.75,h:2.65};document.querySelector('#hud').hidden=true;");
  await c.until("game.state.camMode===0&&game.scene.getObjectByName('player-car').visible");
  const look = await c.evaluate("(() => {const car=game.scene.getObjectByName('player-car'),body=car.getObjectByName('body'),nose=car.getObjectByName('ferrari_nose_vector_livery_pilot');return {model:car.children[0].userData.modelSha,material:body.material.name,texture:[body.material.map.image.width,body.material.map.image.height],triangles:body.geometry.index.count/3,visible:body.visible,shadows:body.castShadow&&body.receiveShadow&&game.renderer.shadowMap.enabled,nose:!!nose?.material.map&&nose.visible,gl:game.renderer.getContext().getError()};})()");
  assert.equal(look.model,exterior.sha256);
  assert.match(look.material,/SF-26 cowl paint study\)$/);
  assert.deepEqual(look.texture,[2048,2048]);
  assert.equal(look.triangles,41385);
  assert(look.visible&&look.shadows&&look.nose);
  assert.equal(look.gl,0);
  report.paintedExterior=look;
  const png=await c.call('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(out,'chrome-installed-exterior.png'),Buffer.from(png.data,'base64'));
 }
 await c.evaluate('game.team("mclaren")');await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="mclaren"',60000);assert(!c.events.some(e=>e.method==='Runtime.exceptionThrown'),'Runtime exception during POV/swap');report.swapToMcLaren=true;
 // Built standalone UI uses the same generic action name; bindings retain drs IDs.
 await c.call('Page.navigate',{url:new URL('/docs/index.html',origin).href});await c.until('!!window.ApexGP && !!document.querySelector("#cDrs")',30000);
 const text=await c.evaluate(`({chip:document.querySelector('#cDrs').textContent,help:[...document.querySelectorAll('span,.note')].map(e=>e.textContent).join(' '),scripts:[...document.scripts].filter(s=>s.src&&['game.js','rig.js','f1-cars.js','car-showroom.js'].includes(new URL(s.src).pathname.split('/').pop())).map(s=>s.src)})`);assert.equal(text.chip,'AERO');assert(text.help.includes('Aero (in zones)'));assert(!/\bDRS\b/.test(text.help));assert.equal(text.scripts.length,4);assert(text.scripts.every(s=>new URL(s).searchParams.get('v')===expectedVersion));report.builtUiAeroLabels=true;report.builtUiScriptVersion=expectedVersion;report.pageCacheVersions=pageVersions;
 fs.writeFileSync(path.join(out,'chrome-installed-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await c.close();}
