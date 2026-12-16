// Actual composer renders for all five reviewed explicit ghost-paint declarations.
// Dedicated test Chrome only. Synthetic replay positions/camera are declared fixtures.
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import{connect}from'./chrome-cdp.mjs';
const out=process.env.APEX_TEST_OUTPUT||'.preview/paint-supports-installed';fs.mkdirSync(out,{recursive:true});
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
const declared=Object.entries(manifest.cars).filter(([,c])=>c.paintSupports);
assert.deepEqual(declared.map(([id])=>id).sort(),['audi','cadillac','ferrari','mclaren','redbull']);
const paths=['src/game.js','docs/game.js','design/project/game.js','vendor/f1-cars.js','docs/vendor/f1-cars.js','design/project/vendor/f1-cars.js','assets/f1-2026/package-manifest.json'];
for(const[id]of declared)for(const base of ['vendor','docs/vendor','design/project/vendor'])paths.push(base+'/f1-models/'+id+'.glb');
const pins=Object.fromEntries(paths.map(p=>[p,hash(p)]));
const report={status:'RUNNING',testSha256:hash(import.meta.filename),pins,fixtures:'Production loader/model/clone/composer. Synthetic two-sample replay and paused player. Camera alone reframed for visibility; no actor geometry/material edits.',cases:[]};
const c=await connect();
const watch=`window.paintQA={frames:0,last:null};const render=game.renderer.render;game.renderer.render=function(scene,camera){const target=this.getRenderTarget(),world=scene===game.scene&&(!target||target.width===this.domElement.width&&target.height===this.domElement.height);if(!world)return render.call(this,scene,camera);const ghost=scene.getObjectByName('ghost-car'),player=scene.getObjectByName('player-car'),pos=camera.position.clone(),quat=camera.quaternion.clone(),fov=camera.fov;
 if(ghost?.visible){ghost.updateMatrixWorld(true);const centre=ghost.getWorldPosition(new THREE.Vector3()),eye=new THREE.Vector3(5.2,3,5.2).applyQuaternion(ghost.getWorldQuaternion(new THREE.Quaternion())).add(centre);camera.position.copy(eye);camera.fov=45;camera.lookAt(centre.clone().add(new THREE.Vector3(0,.5,0)));camera.updateMatrixWorld(true);camera.updateProjectionMatrix();}
 const draws=[],hooks=[];for(const actor of [player,ghost].filter(Boolean))actor.traverse(o=>{if(!o.isMesh)return;const old=o.onBeforeRender;hooks.push([o,old]);o.onBeforeRender=function(...a){old.apply(this,a);if(a[0]===game.renderer&&a[1]===game.scene)draws.push({actor:actor.name,name:o.name});};});
 let result;try{result=render.call(this,scene,camera);const visible=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true},state=actor=>{if(!actor)return null;const meshes=[];actor.traverse(o=>{if(o.isMesh)meshes.push({name:o.name,visible:visible(o),localVisible:o.visible,geometry:o.geometry.uuid,matrix:o.matrix.toArray(),paint:o.userData.paintSupport===true,glow:o.userData.glow===true,carBody:o.userData.carBody===true,material:o.material.uuid,map:o.material.map?.uuid??null,transparent:o.material.transparent,castShadow:o.castShadow,receiveShadow:o.receiveShadow,submitted:draws.some(d=>d.actor===actor.name&&d.name===o.name)});});return{team:actor.userData.modelTeam,sha:actor.children.find(o=>o.userData.modelSha)?.userData.modelSha,meshes}};paintQA.frames++;paintQA.last={player:state(player),ghost:state(ghost),quality:game.state.quality,composer:!!target,gl:this.getContext().getError()};}finally{for(const[o,old]of hooks)o.onBeforeRender=old;camera.position.copy(pos);camera.quaternion.copy(quat);camera.fov=fov;camera.updateMatrixWorld(true);camera.updateProjectionMatrix();}return result;};`;
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
 await c.call('Page.navigate',{url:'http://127.0.0.1:8779/src/play.html?team=audi&track=virel&quality=2&cam=0&d=0&line=off'});
 await c.until('typeof game!=="undefined"&&latestTelemetry?.ready',60000);
 await c.call('Runtime.evaluate',{expression:'game.mute(true);game.key("F24",false)',userGesture:true});
 await c.evaluate(watch);
 for(const[id,entry]of declared){
  await c.evaluate('game.team('+JSON.stringify(id)+')');await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==='+JSON.stringify(id),60000);
  await c.evaluate(`(()=>{game.graphics(2);game.begin({time:38,ghost:true});game.state.phase='paused';game.state.ghost=true;game.state.lineMode=0;game.camera(0);delete game.state.poseCam;document.querySelector('#hud').hidden=true;game.sim.lap=1;game.sim.t=0;game.sim.lapStart=0;const psi=game.sim.psi,x=game.sim.x+Math.cos(psi)*12-Math.sin(psi)*4,z=game.sim.z+Math.sin(psi)*12+Math.cos(psi)*4;game.sim.bestRec={n:2,t:[0,100],x:[x,x],z:[z,z],psi:[psi,psi],v:[0,0],thr:[0,0],brk:[0,0],lapTime:100,sectors:[30,60,100],lap:1};game.sim.bestLap=100;})()`);
  await c.until('game.scene.getObjectByName("ghost-car")?.visible',60000);const frame=await c.evaluate('paintQA.frames');await c.until('paintQA.frames>'+frame+'+3',60000);
  const state=await c.evaluate('paintQA.last'),names=entry.paintSupports.nodes;
  assert(state.composer&&state.quality===2&&state.gl===0);assert.equal(state.player.sha,entry.sha256);assert.equal(state.ghost.sha,entry.sha256);
  assert.deepEqual(state.player.meshes.filter(m=>m.paint).map(m=>m.name).sort(),names);
  assert.deepEqual(state.ghost.meshes.filter(m=>m.paint).map(m=>m.name).sort(),names);
  assert.equal(state.ghost.meshes.length,state.player.meshes.length,'Clone mesh count');report.currentState={team:id,...state};for(const [meshIndex,p] of state.player.meshes.entries()){const g=state.ghost.meshes[meshIndex];assert.equal(g.name,p.name,'Clone traversal identity '+meshIndex);assert.equal(g.geometry,p.geometry,'Shared geometry '+meshIndex+' '+p.name);assert.deepEqual(g.matrix,p.matrix);assert(!g.map&&!g.castShadow&&!g.receiveShadow,'Original ghost material/shadow state');if(names.includes(p.name)){assert(p.visible&&p.map,'Normal paint remains visible and mapped');assert(!g.visible&&!g.submitted,'Ghost paint support hidden');}else if(!p.glow){assert.equal(g.localVisible,p.localVisible,'Physical visibility preserved: '+p.name);}}
  assert(state.ghost.meshes.some(m=>!m.paint&&m.submitted),'Original physical ghost actually drawn');
  const file=id+'-ghost-q2.png';fs.writeFileSync(out+'/'+file,Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
  report.cases.push({team:id,file,hidden:names,...state});console.log(JSON.stringify({team:id,hidden:names.length,physicalMeshes:state.ghost.meshes.filter(m=>!m.paint).length,composer:true,gl:0}));
 }
 await c.evaluate('game.destroy()');
 report.exceptions=c.events.filter(e=>e.method==='Runtime.exceptionThrown');report.consoleErrors=c.events.filter(e=>e.method==='Runtime.consoleAPICalled'&&e.params.type==='error');assert.equal(report.exceptions.length,0);assert.equal(report.consoleErrors.length,0);
 for(const[p,h]of Object.entries(pins))assert.equal(hash(p),h,p+' unchanged');
 report.status='PASS five actual-render declared ghost/player pairs; visual review required';fs.writeFileSync(out+'/receipt.json',JSON.stringify(report,null,2)+'\n');console.log(report.status);
}catch(e){report.status='FAILED';report.error=String(e.stack||e);fs.writeFileSync(out+'/failed-'+Date.now()+'.json',JSON.stringify(report,null,2)+'\n');throw e;}finally{await c.close();}
