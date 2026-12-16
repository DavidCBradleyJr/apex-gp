import fs from 'node:fs';import assert from 'node:assert/strict';import {connect} from './chrome-cdp.mjs';
const dir='assets/f1-2026/ferrari-cover-refinement/',report=JSON.parse(fs.readFileSync(dir+'pilot-report.json')),c=await connect(),samples=[];
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1600,height:900,deviceScaleFactor:1,mobile:false});
 for(const mode of ['source','pilot']){
  await c.call('Page.navigate',{url:'http://127.0.0.1:8779/'+dir+'preview.html'+(mode==='source'?'?source':'')});
  await c.until(`['true','fail'].includes(document.body.dataset.ready)`);assert.equal(await c.evaluate('document.body.dataset.ready'),'true',await c.evaluate('document.querySelector("pre").textContent'));
  assert.equal(await c.evaluate('ferrariCoverStudy.sha256'),mode==='source'?report.source.sha256:report.output.sha256);await c.evaluate('document.querySelector("aside").hidden=true');
  for(const view of ['top','left','right','oblique-left','oblique-right','grazing-left','grazing-right']){
   await c.evaluate(`ferrariCoverStudy.setView('${view}')`);
   const sample=await c.evaluate(`(()=>{const s=ferrariCoverStudy,g=s.renderer.getContext(),width=s.renderer.domElement.width,height=s.renderer.domElement.height,pixels=new Uint8Array(width*height*4);g.readPixels(0,0,width,height,g.RGBA,g.UNSIGNED_BYTE,pixels);const center=new THREE.Vector3(-.65,.87,0).project(s.camera),cx=(center.x+1)*width/2,cy=(center.y+1)*height/2;let bluePixels=0;for(let y=Math.max(0,Math.floor(cy-55));y<Math.min(height,cy+55);y++)for(let x=Math.max(0,Math.floor(cx-55));x<Math.min(width,cx+55);x++){const k=(y*width+x)*4,r=pixels[k],a=pixels[k+1],b=pixels[k+2];if(b>r*1.25&&b>a*1.05&&b>80)bluePixels++;}let meshes=0,triangles=0,coverMeshes=0;s.model.traverse(o=>{if(o.isMesh){meshes++;triangles+=o.geometry.index.count/3;if(o.name.startsWith('ferrari_cover_'))coverMeshes++;}});return{sha256:s.sha256,meshes,triangles,coverMeshes,view:s.view,cameraPosition:s.camera.position.toArray(),cameraUp:s.camera.up.toArray(),cameraQuaternion:s.camera.quaternion.toArray(),ortho:[s.camera.left,s.camera.right,s.camera.top,s.camera.bottom],glError:g.getError(),hpRegionBluePixels:bluePixels};})()`);
   assert.equal(sample.glError,0);assert.equal(sample.coverMeshes,mode==='source'?0:3);
   if(['left','right'].includes(view))assert(mode==='source'?sample.hpRegionBluePixels<30:sample.hpRegionBluePixels>100,'HP region pixel content missing/unexpected: '+mode+' '+view);
   samples.push({mode,...sample});fs.writeFileSync(dir+`evidence/${mode}-${view}.png`,Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
 }
 for(const sample of samples.filter(s=>s.mode==='pilot')){const source=samples.find(s=>s.mode==='source'&&s.view===sample.view);assert.deepEqual(sample.cameraPosition,source.cameraPosition);assert.deepEqual(sample.cameraQuaternion,source.cameraQuaternion);assert.deepEqual(sample.ortho,source.ortho);}
 assert(!c.events.some(e=>e.method==='Runtime.exceptionThrown'),'Runtime exception in cover viewer');
 await c.call('Page.navigate',{url:'http://127.0.0.1:8779/'+dir+'comparison.html'});await c.until(`document.body.dataset.ready==='true'`);await c.evaluate('Promise.all(Array.from(document.images).map(i=>i.decode()))');
 fs.writeFileSync(dir+'evidence/comparison-overhead.png',Buffer.from((await c.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true})).data,'base64'));
 fs.writeFileSync(dir+'evidence/browser-report.json',JSON.stringify({status:'PASS: actual r147 source/pilot loading and matched camera/light mechanics only',sourceSha256:report.source.sha256,pilotSha256:report.output.sha256,samples,runtimeExceptions:[],pixelCheck:'Both lateral pilot HP regions contain >100 blue pixels; source corresponding regions <30. Content gate only, not logo placement/shape accuracy.',limits:['White mask IoU against photograph is unmeasured.','Reference camera/registration is approximate; source shape is unchanged.','Grazing captures expose source facets/seam steps; no all-angle cleanliness acceptance.','No actual-game profile or runtime installation.']},null,2)+'\n');
 console.log(JSON.stringify({source:report.source.sha256,pilot:report.output.sha256,matchedViews:samples.length/2,sidePixelSamples:samples.filter(s=>['left','right'].includes(s.view)).map(s=>({mode:s.mode,view:s.view,blue:s.hpRegionBluePixels})),runtimeExceptions:0}));
}finally{await c.close();}
