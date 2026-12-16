// Uninstalled RB22 source/pilot, matched cameras and lights. Own incognito context.
// APEX_CDP_URL=http://127.0.0.1:9333 APEX_CDP_DEDICATED=1 node tools/prepare-redbull-chrome-evidence.mjs
// Requires an already running dedicated Chrome and local project HTTP server.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {connect} from '../test/chrome-cdp.mjs';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'assets/f1-2026/redbull-refinement/evidence/v2');
const origin=(process.env.APEX_TEST_ORIGIN||'http://127.0.0.1:8779').replace(/\/$/,'');
fs.mkdirSync(dir,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),c=await connect(),records=[];
try{
  await c.call('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});
  for(const [variant,model]of [['baseline','source/redbull-original.glb'],['v1','rb22-max3-nose-pilot.glb'],['v2','rb22-max3-nose-v2-pilot.glb']]){
    await c.call('Page.navigate',{url:`${origin}/assets/f1-2026/redbull-refinement/preview.html?clean=1&model=${model}&v=${Date.now()}`});
    await c.until('document.body.dataset.ready==="1"');
    for(const view of ['top','side','oblique','nose-top','nose-oblique','nose-other-oblique']){
      const details=await c.evaluate(`(()=>{const s=rbStudy,c=s.camera;if(${JSON.stringify(view)}.startsWith('nose-')){c.left=-1.05;c.right=1.05;c.top=.65625;c.bottom=-.65625;c.up.set(0,1,0);if(${JSON.stringify(view)}==='nose-top'){c.position.set(1.77,10,0);c.up.set(0,0,1);c.lookAt(1.77,0,0);}else{c.position.set(5.5,4,${JSON.stringify(view)}==='nose-other-oblique'?-3.3:3.3);c.lookAt(1.77,.5,0);}c.updateProjectionMatrix();s.renderer.render(s.scene,c);}else{s.setView(${JSON.stringify(view)});}let meshes=0;s.model.traverse(n=>{if(n.isMesh)meshes++;});return{meshes,renderer:s.renderer.getContext().getParameter(7937),camera:{position:c.position.toArray(),up:c.up.toArray(),left:c.left,right:c.right,top:c.top,bottom:c.bottom}}})()`);
      const png=Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'),file=`${variant}-${view}.png`;fs.writeFileSync(path.join(dir,file),png);records.push({variant,view,file,sha256:sha(png),...details});
    }
  }
}finally{await c.close();}
fs.writeFileSync(path.join(dir,'chrome-comparison.json'),JSON.stringify({status:'Uninstalled source/pilot comparison; not proof of full vehicle accuracy',captures:records,lights:'Hemisphere .6; directional 1.2/.5; ACES .85; Three r147, identical source and pilot',sourceSha256:sha(fs.readFileSync(path.join(dir,'../../source/redbull-original.glb'))),pilotSha256:sha(fs.readFileSync(path.join(dir,'../../rb22-max3-nose-v2-pilot.glb'))),contextDisposed:true},null,2)+'\n');
console.log(JSON.stringify({captures:records.length,contextDisposed:true}));
