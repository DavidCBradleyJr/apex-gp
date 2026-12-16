// Disposable local Chrome integration; no production/art/legacy evidence writes.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import assert from 'node:assert/strict';
import {connect} from './chrome-cdp.mjs';
const project=path.resolve(import.meta.dirname,'..'),read=f=>fs.readFileSync(path.join(project,f)),sha=b=>crypto.createHash('sha256').update(b).digest('hex'),pin=file=>({file,sha256:sha(read(file))});
const manifestFile='assets/f1-2026/package-manifest.json',manifest=JSON.parse(read(manifestFile)),pov=manifest.cars.ferrari.pov;
assert.equal(pov.driver.sha256,'8ae51049b2710ad1eb41bc7a4c5dca3b880573a701650dd88fa98113d9c66d70');assert(pov.profileOverride,'Reviewed LCD declaration required');
const helper='test/ferrari-wheel-v4-scene-check.js',source=pin('assets/f1-2026/'+pov.driver.localDerivative.sourceFile),target=pin('vendor/f1-models/'+pov.driver.file),after=pin('assets/f1-2026/'+pov.profileOverride.after.file),components=pin('assets/f1-2026/wheel-refinement/source-components.json');
assert.equal(source.sha256,pov.profileOverride.sourceDriverSha256);assert.equal(target.sha256,pov.driver.sha256);assert.equal(after.sha256,pov.profileOverride.after.sha256);
const origin=new URL(process.env.APEX_TEST_ORIGIN||'http://127.0.0.1:8779');assert(['127.0.0.1','localhost','[::1]'].includes(origin.hostname));
const evidence='assets/f1-2026/evidence/ferrari-wheel-v4-installed-integration',run='run-'+new Date().toISOString().replaceAll(':','-').replaceAll('.','-'),out=path.join(project,evidence,run);fs.mkdirSync(out,{recursive:true});
const pins=[manifestFile,'vendor/f1-cars.js','src/game.js','vendor/three.min.js','vendor/GLTFLoader.js',helper,'test/ferrari-wheel-v4-integration-test.mjs','test/chrome-cdp.mjs','tools/lib/f1-reviewed-pov-profile.mjs'].map(pin);
const config={pov,source,target,after,components,servedPins:[...pins,target]},receipt={observedAt:new Date().toISOString(),status:'RUNNING',scope:'Adopted-V4 finite game preservation and lifecycle regression; no anatomy/full wheel accuracy verdict',origin:origin.origin,pins,source,target,after,components,screenshots:[]};
const c=await connect();
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1800,height:1200,deviceScaleFactor:1,mobile:false});await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
 await c.call('Page.navigate',{url:new URL('/src/play.html?team=ferrari&pose=steer&cam=2&quality=1&d=0&line=off',origin).href});await c.until('typeof game!=="undefined"&&latestTelemetry?.ready&&!!game.scene.getObjectByName("team-pov-ferrari")',60000);
 // play.html begins automatically. Resume its muted AudioContext with a test
 // user gesture before lifecycle destruction; do not suppress promise errors.
 const unlock=await c.call('Runtime.evaluate',{expression:'game.mute(true);game.key("F24",false)',userGesture:true,returnByValue:true});assert(!unlock.exceptionDetails,'Muted audio activation failed');receipt.audioActivation='Muted game.key(F24,false) under CDP userGesture before injection; no audio API patched or rejection filtered.';
 await c.evaluate(`document.querySelector('#hud').hidden=true;window.__ferrariWheelV4Config=${JSON.stringify(config)};(()=>{const s=document.createElement('script');s.src='/'+${JSON.stringify(helper)};document.body.append(s);})()`);
 for(const angle of [0,90,-90,180,-180]){
  await c.until('window.__ferrariWheelV4Integration?.capture!==null&&!!window.__ferrariWheelV4Integration?.capture||window.__ferrariWheelV4Integration?.status==="FAIL"',60000);
  const state=await c.evaluate('window.__ferrariWheelV4Integration');assert.notEqual(state.status,'FAIL',state.error);assert.equal(state.capture.angle,angle);
  const file='pose-'+(angle<0?'minus':angle>0?'plus':'')+Math.abs(angle)+'.png',bytes=Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64');fs.writeFileSync(path.join(out,file),bytes);receipt.screenshots.push({file,sha256:sha(bytes),angle,frame:state.capture.frame});await c.evaluate('window.__ferrariWheelV4Integration.capture=null');
 }
 await c.until('window.__ferrariWheelV4Integration?.status!=="RUNNING"',120000);receipt.result=await c.evaluate('window.__ferrariWheelV4Integration');assert.equal(receipt.result.status,'PASS',receipt.result.error);
 receipt.runtimeExceptions=c.events.filter(e=>e.method==='Runtime.exceptionThrown').map(e=>e.params);assert.equal(receipt.runtimeExceptions.length,0,'Unexpected browser exception');
 for(const pin of [...pins,source,target,after,components])assert.equal(sha(read(pin.file)),pin.sha256,'Input changed during regression: '+pin.file);
 receipt.status='PASS';
}catch(error){receipt.status='FAIL';receipt.error=error.stack;try{receipt.result=await c.evaluate('window.__ferrariWheelV4Integration');}catch{}throw error;}
finally{receipt.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');await c.close();console.log(JSON.stringify({status:receipt.status,receipt:path.relative(project,path.join(out,'receipt.json')).replaceAll('\\','/'),poses:receipt.result?.poses?.length,checks:receipt.result?.checks?.length,error:receipt.error}));}
