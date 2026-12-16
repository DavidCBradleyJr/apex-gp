// Isolated actual-game preview: no runtime installation or source-model edits.
// Uses a disposable context in explicitly dedicated test Chrome (see chrome-cdp.mjs).
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {connect} from './chrome-cdp.mjs';

const dir='assets/f1-2026/mclaren-interior/evidence/game-fit';
const pins={shell:'97187dd0c194bbc4053d9be705a17323f29761e1d4b8cf01ea37b712ad8bc564',exterior:'cc360e4eabb18eb15a30ad115f70c190eb4c66dcc3a9c41484ccdebe4600ebb8'};
const files={shell:'assets/f1-2026/mclaren-interior/cockpit-shell-pilot.glb',exterior:'vendor/f1-models/mclaren.glb'};
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
for(const key of Object.keys(pins))assert.equal(hash(files[key]),pins[key]);
fs.mkdirSync(dir,{recursive:true});
const c=await connect(),samples=[];
const near=(actual,expected,message)=>assert(Math.abs(actual-expected)<1e-5,`${message}: ${actual} vs ${expected}`);
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});
 await c.call('Page.navigate',{url:process.env.APEX_MCLAREN_PREVIEW_URL||'http://127.0.0.1:8779/test/mclaren-interior-preview.html'});
 await c.until(`['true','fail'].includes(document.body.dataset.ready)`,90000);
 assert.equal(await c.evaluate('document.body.dataset.ready'),'true',await c.evaluate('document.querySelector("#status").textContent'));
 await c.evaluate('document.querySelector("aside").hidden=true');
 const frames=()=>c.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
 const validate=sample=>{
  [.04,.94,0].forEach((v,k)=>near(sample.cameraCarFrame[k],v,'Camera frame'));
  [.55,.66,0].forEach((v,k)=>near(sample.hubCarFrame[k],v,'Hub frame'));
  [-.68,.02,0].forEach((v,k)=>near(sample.rigDeltaCarFrame[k],v,'Rig frame'));
  assert.equal(sample.cameraFov,60);assert.equal(sample.glError,0);
  assert(sample.staticSharedHidden&&sample.sourceBodyHidden,'Static shared cockpit or exterior body still visible');
  assert.equal(sample.roadWheels.length,4);assert(sample.roadWheels.every(w=>w.visible),'Exterior road wheel hidden');
  assert.equal(sample.inactiveMirrors.length,2);
  assert.deepEqual(sample.neutralGloves,['Neutral dorsal badge correction','Neutral dorsal badge correction']);
  assert(sample.sleeveCuffDistancesM.every(d=>d<1e-5),'Sleeve detached from cuff target');
 };
 for(const angle of [0,-180,180]){
  await c.evaluate(`mclarenInteriorPreview.setSteering(${angle})`);await frames();
  const sample=await c.evaluate('mclarenInteriorPreview.lastMainPass');validate(sample);near(sample.steeringDegrees,angle,'Steering angle');samples.push(sample);
  const suffix=angle<0?'minus180':angle>0?'plus180':'center';
  fs.writeFileSync(`${dir}/game-${suffix}.png`,Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
 }
 const psi=await c.evaluate('mclarenInteriorPreview.game.sim.psi');
 await c.evaluate(`mclarenInteriorPreview.game.sim.psi=${psi}+Math.PI/3;mclarenInteriorPreview.setSteering(0)`);await frames();
 const rotated=await c.evaluate('mclarenInteriorPreview.lastMainPass');validate(rotated);
 await c.evaluate(`mclarenInteriorPreview.game.sim.psi=${psi}`);await frames();
 const exceptions=c.events.filter(e=>e.method==='Runtime.exceptionThrown');assert.equal(exceptions.length,0,'Actual-game preview runtime exceptions');
 for(const key of Object.keys(pins))assert.equal(hash(files[key]),pins[key]);
 const report={status:'PASS: isolated actual-game main-render fitting transforms and source isolation only',pins,quality:1,samples,rotatedCarCheck:{yawDeltaRadians:Math.PI/3,...rotated},runtimeExceptions:exceptions,sourceAssetsUnchanged:true,limits:['Generic shared wheel, neutral hands and sleeves are fitting placeholders, not an MCL40 wheel/driver.','No actual triangle intersection, anatomy, continuous contact, sightline or proportion acceptance.','Mirror placeholder faces are hidden; no live rear imagery.','No cockpit is installed in the runtime catalog.']};
 fs.writeFileSync(`${dir}/game-preview-report.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await c.close();}
