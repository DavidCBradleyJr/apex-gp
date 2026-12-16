// Node 22+, no npm dependencies. Build and serve the repository root first:
//   node tools/build.mjs
// Serve the repository root on loopback port 8779 using any static HTTP server.
// Launch a separate disposable Chrome with --remote-debugging-port=9333,
// --user-data-dir=<a NEW dedicated test directory>, and --enable-automation.
// PowerShell example, after starting that Chrome and the local server:
//   $env:APEX_CDP_URL='http://127.0.0.1:9333'; $env:APEX_CDP_DEDICATED='1'
//   $env:APEX_TEST_ORIGIN='http://127.0.0.1:8779'; node test/podium-chrome-test.mjs
// APEX_TEST_OUTPUT defaults to .preview; set it to another directory for artifacts,
// or 'none' to skip screenshots and JSON. The JSON result also prints to stdout.
// This checks car loading/selection and modal behavior. Inspect the PNGs for visual
// quality; it does not establish model accuracy, sustained FPS or hardware safety.
import {connect} from './chrome-cdp.mjs';
import fs from 'node:fs';
import path from 'node:path';
const origin = new URL(process.env.APEX_TEST_ORIGIN || 'http://127.0.0.1:8779');
if (!['http:', 'https:'].includes(origin.protocol) || !['localhost','127.0.0.1','[::1]'].includes(origin.hostname)) throw Error('APEX_TEST_ORIGIN must be a loopback test server.');
const output = process.env.APEX_TEST_OUTPUT === 'none' ? null : path.resolve(process.env.APEX_TEST_OUTPUT || '.preview');
if (output) fs.mkdirSync(output, { recursive: true });
const screenshot = async (client, name) => { if(output) fs.writeFileSync(path.join(output,name),Buffer.from((await client.call('Page.captureScreenshot',{format:'png'})).data,'base64')); };
const c = await connect(), checks=[];
let scriptId;
const assert = (ok,label) => {if(!ok)throw Error(label);checks.push(label);};
try {
  await c.call('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  scriptId=(await c.call('Page.addScriptToEvaluateOnNewDocument',{source:`navigator.getGamepads=()=>[];localStorage.setItem('apexgp.rig.asked','1');localStorage.setItem('apexgp.settings.v1',JSON.stringify({team:'apex',gfx:'0',map:false}));{let api;Object.defineProperty(window,'ApexGP',{configurable:true,get(){return api},set(v){api=v;const create=v.create;v.create=(...args)=>window.podiumGame=create(...args)}});}`})).identifier;
  await c.call('Page.navigate',{url:new URL('/docs/index.html?team=mclaren',origin).href});
  await c.until('!!window.ApexGP && !!document.querySelector("#garageBtn")?.onclick');
  await c.evaluate(`localStorage.setItem('apexgp.rig.asked','1'); for(const d of document.querySelectorAll('dialog[open]'))d.close(); const Original=THREE.WebGLRenderer; THREE.WebGLRenderer=function(...args){const r=new Original(...args),render=r.render.bind(r);r.render=(scene,camera)=>{const result=render(scene,camera);window.podiumFrames=(window.podiumFrames||0)+1;window.podiumScene=scene;window.podiumLastRender=performance.now();return result};return r};THREE.WebGLRenderer.prototype=Original.prototype;document.querySelector('#garageBtn').click()`);
  await c.until('document.querySelector(".agp-garage[open]") && !document.querySelector(".agpg-confirm").disabled',60000);
  const ids=await c.evaluate('[...document.querySelectorAll(".agpg-team")].map(b=>b.dataset.team)');
  assert(ids.length===12&&ids.includes('audi')&&ids.includes('cadillac'),'Eleven actual team cards and Apex available');
  for(const id of ids){
    await c.evaluate(`document.querySelector('[data-team="${id}"]').click()`);
    await c.until(`!document.querySelector('.agpg-confirm').disabled && document.querySelector('[data-team="${id}"]').getAttribute('aria-pressed')==='true'`,60000);
    if(id!=='apex')await c.until(`!!window.podiumScene?.getObjectByName(APEX_TEAM_CARS['${id}'].root)`);
    assert(await c.evaluate("document.querySelector('.agpg-status').textContent.includes('Drag to rotate')"),`${id} GLB loads`);
  }
  await c.call('Network.enable');await c.call('Network.setCacheDisabled',{cacheDisabled:true});
  await c.call('Network.setBlockedURLs',{urls:['*vendor/f1-models/audi.glb*']});
  await c.evaluate(`document.querySelector('[data-team="audi"]').click()`);
  await c.until(`document.querySelector('.agpg-status').textContent.includes('could not load')`);
  assert(await c.evaluate(`document.querySelector('.agpg-confirm').disabled`),'Failed model shows visible error and blocks confirmation');
  await c.call('Network.setBlockedURLs',{urls:[]});
  await c.evaluate(`document.querySelector('[data-team="audi"]').click()`);
  await c.until(`!document.querySelector('.agpg-confirm').disabled`);
  assert(true,'Clicking the same team retries and recovers');
  await c.evaluate(`document.querySelector('[data-team="mclaren"]').click();document.querySelector('[data-team="ferrari"]').click()`);
  await c.until(`!document.querySelector('.agpg-confirm').disabled && !!podiumScene.getObjectByName(APEX_TEAM_CARS.ferrari.root)`,60000);
  await new Promise(r=>setTimeout(r,1300));
  await screenshot(c,'ferrari-podium.png');
  await c.evaluate(`document.querySelector('[data-view="front"]').click()`);
  assert(await c.evaluate(`document.querySelector('[data-view="front"]').getAttribute('aria-pressed')==='true'`),'Front inspection view');
  await c.evaluate(`document.querySelector('canvas[aria-label^="3D car preview"]').dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight',bubbles:true}))`);
  assert(await c.evaluate(`document.querySelector('[data-view="orbit"]').getAttribute('aria-pressed')==='true'`),'Keyboard rotates preview');
  await c.evaluate(`document.querySelector('.agpg-confirm').click()`);
  await c.until(`JSON.parse(localStorage.getItem('apexgp.settings.v1')).team==='ferrari' && !document.querySelector('.agp-garage').open`);
  await c.until(`podiumGame.scene.getObjectByName('player-car').userData.modelTeam==='ferrari' && !!podiumGame.scene.getObjectByName(APEX_TEAM_CARS.ferrari.root)`,60000);
  assert(true,'Confirm commits and persists Ferrari');
  await new Promise(r=>setTimeout(r,200));const frames=await c.evaluate('podiumFrames');
  await new Promise(r=>setTimeout(r,300));assert(await c.evaluate('podiumFrames')===frames,'Showroom rendering stops while closed');
  await c.call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await c.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await c.evaluate(`document.querySelector('#garageBtn').click()`);
  await c.until(`!document.querySelector('.agpg-confirm').disabled && document.querySelector('.agpg-spin').disabled`);
  assert(await c.evaluate(`(()=>{const d=document.querySelector('.agp-garage');return d.scrollWidth<=d.clientWidth+1})()`),'Mobile garage has no horizontal overflow');
  await c.until(`!!podiumScene?.getObjectByName(APEX_TEAM_CARS.ferrari.root) && performance.now()-podiumLastRender>=300`, 5000);
  const reducedFrames=await c.evaluate('podiumFrames');await new Promise(r=>setTimeout(r,300));
  assert(await c.evaluate('podiumFrames')===reducedFrames,'Reduced motion presents static scene without continuous frames');
  await screenshot(c,'mobile-podium.png');
  await c.evaluate(`document.querySelector('.agpg-close').click()`);
  const errors=c.events.filter(e=>e.method==='Runtime.exceptionThrown');assert(!errors.length,'No JavaScript exceptions');
  const result={status:'PASS podium',checks,errors};if(output)fs.writeFileSync(path.join(output,'podium-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
} catch (error) {
  const result={status:'FAIL podium',checks,error:error.stack||String(error)};
  if(output)fs.writeFileSync(path.join(output,'podium-results.json'),JSON.stringify(result,null,2));
  console.error(JSON.stringify(result));throw error;
} finally {
  await Promise.allSettled([
    scriptId ? c.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:scriptId}) : Promise.resolve(),
    c.call('Network.setBlockedURLs',{urls:[]}),
    c.call('Network.setCacheDisabled',{cacheDisabled:false})
  ]);
  await c.close();
}
