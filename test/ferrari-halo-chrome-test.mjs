// Uses the installed Ferrari catalog/model, not an injected preview. Dedicated Chrome only;
// configure APEX_CDP_URL and APEX_CDP_DEDICATED as in podium-chrome-test.mjs.
import {connect} from './chrome-cdp.mjs';import fs from 'node:fs';
const c=await connect(),out=process.env.APEX_TEST_OUTPUT||'.preview/ferrari-halo';fs.mkdirSync(out,{recursive:true});
const installed=JSON.parse(fs.readFileSync(new URL('../assets/f1-2026/package-manifest.json',import.meta.url))).cars.ferrari;
const origin=new URL(process.env.APEX_TEST_ORIGIN||'http://127.0.0.1:8779');
if(!['localhost','127.0.0.1','[::1]'].includes(origin.hostname))throw Error('Use a loopback test server');
const assert=(ok,message)=>{if(!ok)throw Error(message);};
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
 await c.call('Page.navigate',{url:new URL('/src/play.html?team=ferrari&pose=steer&quality=0&cam=0&d=0&line=off',origin).href});
 await c.until('typeof game!=="undefined" && latestTelemetry?.ready',60000);
 assert(await c.evaluate(`APEX_TEAM_CARS.ferrari.sha256==='${installed.sha256}'&&game.scene.getObjectByName('player-car').children[0].userData.modelSha===APEX_TEAM_CARS.ferrari.sha256`),'Installed Ferrari catalog/model mismatch');
 const structure=await c.evaluate(`(()=>{const car=game.scene.getObjectByName('player-car'),meshes=[],wheels=[];car.traverse(o=>{if(o.isMesh&&!o.userData.glow)meshes.push({name:o.name,triangles:o.geometry.index.count/3,body:o.userData.carBody||false});if(o.userData.wheel!==undefined)wheels.push({index:o.userData.wheel,pivot:o.position.toArray()});});return{meshes,wheels};})()`);
 assert(structure.meshes.length===(installed.meshCount??5),'Installed exterior mesh count differs');assert(structure.wheels.length===4,'Wheel count changed');
 assert(structure.meshes.reduce((s,m)=>s+m.triangles,0)===installed.triangles,'Installed triangle count differs');
 assert(structure.wheels.every(w=>w.pivot.every((v,k)=>Math.abs(v-installed.wheels[w.index].position[k])<1e-5)),'Original wheel pivot changed');
 assert(structure.meshes.filter(m=>m.name.startsWith('ferrari_exterior_halo_')).every(m=>m.body),'Halo must hide with exterior body');
 const nose=await c.evaluate(`(()=>{const n=game.scene.getObjectByName('player-car').getObjectByName('ferrari_nose_vector_livery_pilot');return n?{triangles:n.geometry.index.count/3,body:n.userData.carBody,texture:!!n.material.map,alphaTest:n.material.alphaTest,depthWrite:n.material.depthWrite,transparent:n.material.transparent}:null})()`);
 assert(nose&&nose.body&&nose.texture&&nose.alphaTest===.5&&nose.depthWrite&&!nose.transparent,'Installed nose alpha/depth configuration differs');
 const steering=[];
 for(const angle of [-.4,0,.4]){
  await c.evaluate(`game.state.poseCam={a:.7,r:8,h:2.7};game.sim.roadAngle=${angle}`);
  await new Promise(r=>setTimeout(r,300));
  steering.push(await c.evaluate(`(()=>{const wheels=[];game.scene.getObjectByName('player-car').traverse(o=>{if(o.userData.wheel!==undefined)wheels.push({index:o.userData.wheel,angle:o.rotation.y,pivot:o.position.toArray()});});return wheels;})()`));
  assert(steering.at(-1).every(w=>Math.abs(w.angle-(w.index<2?-angle:0))<1e-6),'Steering motion incorrect');
 }
 await c.evaluate('game.sim.roadAngle=0;document.querySelector("pre").hidden=true');await new Promise(r=>setTimeout(r,500));
 fs.writeFileSync(out+'/chrome-transferred-halo.png',Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
 for(const [name,pose]of [['oblique',{a:.7,r:6.2,h:3.1}],['overhead',{a:0,r:.001,h:7.1}],['other-side',{a:-.9,r:6.2,h:3.1}],['grazing',{a:.7,r:6.2,h:.9}]]){
  await c.evaluate(`game.state.poseCam=${JSON.stringify(pose)}`);await new Promise(r=>setTimeout(r,300));
  assert(await c.evaluate('game.renderer.getContext().getError()===0'),'WebGL error');
  fs.writeFileSync(out+'/chrome-installed-'+name+'.png',Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
 }
 await c.evaluate(`window.haloDraw=[];window.haloOriginalRender=game.renderer.render.bind(game.renderer);game.renderer.render=(scene,camera)=>{if(scene===game.scene&&!game.renderer.getRenderTarget()&&game.state.camMode===2){const car=scene.getObjectByName('player-car'),parts=[];car.traverse(o=>{if(o.isMesh&&o.userData.carBody){let visible=true;for(let p=o;p;p=p.parent)if(!p.visible)visible=false;parts.push({name:o.name,visible});}});haloDraw.push(parts);}return haloOriginalRender(scene,camera)};game.state.poseCam=null;game.camera(2);`);
 await c.until('haloDraw.length>2');
 const bodyParts=structure.meshes.filter(m=>m.body).length;
 assert(await c.evaluate(`haloDraw.every(parts=>parts.length===${bodyParts}&&parts.every(p=>p.visible===false))`),'Exterior carBody part duplicated in detailed POV draw');
 await c.evaluate(`game.renderer.render=haloOriginalRender;game.team('mclaren')`);await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="mclaren"',60000);
 assert(!c.events.some(e=>e.method==='Runtime.exceptionThrown'),'JavaScript exception');
 const report={status:'PASS',scope:'Installed Ferrari exterior parts, pivots and sampled steering; no full realism/continuous clearance acceptance',modelSha:installed.sha256,structure,nose,steering,checks:[installed.meshCount+' exterior meshes and '+installed.triangles+' triangles loaded','Four original pivots and sampled steering retained','Nose uses alpha-tested texture and writes depth','Overhead, both sides and grazing views captured without WebGL errors','All '+bodyParts+' exterior carBody parts hide during detailed POV main draw','Ferrari to McLaren switch succeeds','No JavaScript exceptions']};
 fs.writeFileSync(out+'/chrome-results.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{await c.close();}
