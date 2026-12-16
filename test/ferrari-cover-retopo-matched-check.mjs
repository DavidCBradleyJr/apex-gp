import fs from 'node:fs';
import assert from 'node:assert/strict';
import {connect} from './chrome-cdp.mjs';
const base='assets/f1-2026/ferrari-cover-retopo/';
const asset=process.env.APEX_RETOPO_ASSET||'exterior',out=base+(asset==='pov'?'pov/':''),c=await connect(),samples=[];
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1600,height:900,deviceScaleFactor:1,mobile:false});
 for(const mode of['source','pilot']){
  await c.call('Page.navigate',{url:'http://127.0.0.1:8779/'+base+'preview.html?asset='+asset+'&mode='+mode});
  await c.until(`['true','fail'].includes(document.body.dataset.ready)`);
  assert.equal(await c.evaluate('document.body.dataset.ready'),'true',await c.evaluate('document.querySelector("pre").textContent'));
  await c.evaluate('document.querySelector("aside").hidden=true;ferrariRetopo.edgeGroup.visible=false;document.querySelector("#edges").checked=false');
  for(const view of['top','left','right','oblique-left','oblique-right','full-top']){
   await c.evaluate(`document.querySelector('#close').checked=${view==='full-top'?'false':'true'};ferrariRetopo.setView('${view==='full-top'?'top':view}')`);
   const sample=await c.evaluate(`(()=>{
    const s=ferrariRetopo,g=s.renderer.getContext(),width=s.renderer.domElement.width,height=s.renderer.domElement.height;
    let meshes=0,triangles=0;s.model.traverse(o=>{if(o.isMesh){meshes++;triangles+=o.geometry.index.count/3;}});
    const result={sha256:s.sha256,camera:s.camera.position.toArray(),quaternion:s.camera.quaternion.toArray(),zoom:s.camera.zoom,ortho:[s.camera.left,s.camera.right,s.camera.top,s.camera.bottom],meshes,triangles,glError:g.getError()};
    if('${view}'==='top'){
     const pixels=new Uint8Array(width*height*4);g.readPixels(0,0,width,height,g.RGBA,g.UNSIGNED_BYTE,pixels);
     const corners=[new THREE.Vector3(-.86,0,-.20),new THREE.Vector3(-.50,0,.20)].map(p=>p.project(s.camera));
     const x0=Math.max(0,Math.floor((Math.min(...corners.map(p=>p.x))+1)*width/2)),x1=Math.min(width-1,Math.ceil((Math.max(...corners.map(p=>p.x))+1)*width/2));
     const y0=Math.max(0,Math.floor((Math.min(...corners.map(p=>p.y))+1)*height/2)),y1=Math.min(height-1,Math.ceil((Math.max(...corners.map(p=>p.y))+1)*height/2)),mask=new Set();
     const bands={negativeZ:0,positiveZ:0,center30mmGap:0};let minimumAbsZ=Infinity;
     for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const k=(y*width+x)*4,r=pixels[k],a=pixels[k+1],b=pixels[k+2];
      if(b>80&&b>r*1.3&&b>a*1.05){
       mask.add(y*width+x);const z=s.camera.position.z-(2*y/height-1)*(s.camera.top-s.camera.bottom)/2/s.camera.zoom;
       minimumAbsZ=Math.min(minimumAbsZ,Math.abs(z));bands[z<0?'negativeZ':'positiveZ']++;if(Math.abs(z)<=.015)bands.center30mmGap++;
      }
     }
     const components=[];while(mask.size){const todo=[mask.values().next().value];let count=0;
      while(todo.length){const k=todo.pop();if(!mask.delete(k))continue;count++;const x=k%width,y=Math.floor(k/width);
       for(const n of[x>x0?k-1:-1,x<x1?k+1:-1,y>y0?k-width:-1,y<y1?k+width:-1])if(mask.has(n))todo.push(n);
      }components.push(count);
     }
     result.hpBlueComponents=components.sort((a,b)=>b-a);result.hpBlueBands=bands;result.hpMinimumAbsZ=Number.isFinite(minimumAbsZ)?minimumAbsZ:null;
    }
    return result;
   })()`);
   assert.equal(sample.glError,0);
   if(mode==='pilot'&&view==='top'){
    // Negative letter cutouts split each official blue symbol. Verify occupied
    // side bands and a clean central gap, rather than assuming one component/mark.
    assert(sample.hpBlueBands.negativeZ>100&&sample.hpBlueBands.positiveZ>100,'A top HP footprint is missing');
    assert.equal(sample.hpBlueBands.center30mmGap,0,'Top HP marks join across the center strip');
   }
   samples.push({mode,view,...sample});
   fs.writeFileSync(out+`evidence/${mode}-${view}.png`,Buffer.from((await c.call('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
 }
 for(const p of samples.filter(s=>s.mode==='pilot')){
  const s=samples.find(s=>s.mode==='source'&&s.view===p.view);for(const key of['camera','quaternion','zoom','ortho'])assert.deepEqual(p[key],s[key]);
 }
 assert(!c.events.some(e=>e.method==='Runtime.exceptionThrown'));
 const report={status:'PASS: actual r147 load, matched source/pilot cameras and separated top HP content only',asset,samples,runtimeExceptions:[],limits:['No reference dimension/contour/IoU, proportion, material, silhouette or source-transition watertight acceptance.','Full top camera uses approximate axle registration; source normalization is not measured CAD.','Rear module only; forward cowl and old source corner remnants remain.']};
 fs.writeFileSync(out+'evidence/matched-browser-report.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({asset,source:samples[0].sha256,pilot:samples.find(s=>s.mode==='pilot').sha256,topHp:samples.find(s=>s.mode==='pilot'&&s.view==='top').hpBlueBands,views:samples.length/2,errors:0}));
}finally{await c.close();}
