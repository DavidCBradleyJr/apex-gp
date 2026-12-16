/** Numeric PBR-mask pilots; no albedo edits, generation, installation or renderer.
 * node tools/prepare-f1-materials.mjs [ferrari|mclaren ...]
 * Immutable inputs are pinned in assets/f1-2026/material-sources/input-manifest.json;
 * the installed runtime models are never used as future material-pilot inputs.
 * Existing embedded JPEG is decoded locally with Windows System.Drawing. New PNG
 * channels are material data: R=reserved zero, G=scaled roughness, B=metallic.
 * V3 retains the exact baseline paint factor and adds no clearcoat extension.
 * No extra mesh,
 * primitive, vertex, triangle or UV is created. Scalars/classifiers are art trials.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const root=path.resolve(import.meta.dirname,'..'),size=1024;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const classes={paint:{roughness:.8999999761581421,coat:0,metallic:0,colour:[245,110,25]},carbon:{roughness:.75,coat:0,metallic:0,colour:[35,135,210]},trim:{roughness:.85,coat:0,metallic:0,colour:[140,70,190]},rubber:{roughness:.87,coat:0,metallic:0,colour:[50,70,65]},rim:{roughness:.45,coat:0,metallic:.5,colour:[210,190,110]}};
const priority={paint:1,rim:2,carbon:3,trim:4,rubber:5};
const names=Object.keys(classes),classId=Object.fromEntries(names.map((n,i)=>[n,i+1]));
const decoder=String.raw`
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;using System.IO;using System.Drawing;using System.Drawing.Imaging;using System.Runtime.InteropServices;
public static class MaterialPixels {public static void Decode(string input,string output){
 using(var original=new Bitmap(input))using(var bitmap=new Bitmap(original.Width,original.Height,PixelFormat.Format32bppArgb)){
  using(var g=Graphics.FromImage(bitmap)){g.DrawImageUnscaled(original,0,0);}
  var d=bitmap.LockBits(new Rectangle(0,0,bitmap.Width,bitmap.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
  try{byte[] bytes=new byte[Math.Abs(d.Stride)*d.Height];Marshal.Copy(d.Scan0,bytes,0,bytes.Length);
   using(var file=new BinaryWriter(File.Create(output))){file.Write(bitmap.Width);file.Write(bitmap.Height);
    for(int y=0;y<bitmap.Height;y++){int row=d.Stride>=0?y*d.Stride:(bitmap.Height-1-y)*-d.Stride;
     for(int x=0;x<bitmap.Width;x++){int i=row+x*4;file.Write(bytes[i+2]);file.Write(bytes[i+1]);file.Write(bytes[i]);file.Write(bytes[i+3]);}}}
  }finally{bitmap.UnlockBits(d);}
 }}}
'@
[MaterialPixels]::Decode($env:APEX_MATERIAL_INPUT,$env:APEX_MATERIAL_OUTPUT)
`;
function decode(file,out){assert.equal(process.platform,'win32','This pilot requires local Windows System.Drawing; no package download is attempted');execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(decoder,'utf16le').toString('base64')],{env:{...process.env,APEX_MATERIAL_INPUT:file,APEX_MATERIAL_OUTPUT:out},stdio:'pipe'});const b=fs.readFileSync(out);return{width:b.readInt32LE(),height:b.readInt32LE(4),pixels:b.subarray(8)};}
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc(b){let n=0xffffffff;for(const v of b)n=table[(n^v)&255]^(n>>>8);return(n^0xffffffff)>>>0;}
function png(rgb){const chunk=(name,data)=>{const type=Buffer.from(name),h=Buffer.alloc(4),c=Buffer.alloc(4);h.writeUInt32BE(data.length);c.writeUInt32BE(crc(Buffer.concat([type,data])));return Buffer.concat([h,type,data,c]);},ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=2;const rows=Buffer.alloc((size*3+1)*size);for(let y=0;y<size;y++)rgb.copy(rows,y*(size*3+1)+1,y*size*3,(y+1)*size*3);return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))]);}
function load(file){const bytes=fs.readFileSync(file),n=bytes.readUInt32LE(12);assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.length,bytes.readUInt32LE(8));return{bytes,doc:JSON.parse(bytes.toString('utf8',20,20+n)),bin:bytes.subarray(28+n,28+n+bytes.readUInt32LE(20+n))};}
function values(asset,index){const a=asset.doc.accessors[index],v=asset.doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3}[a.type],b={5123:2,5125:4,5126:4}[a.componentType];assert(n&&b&&!a.sparse);return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,k)=>{const p=(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||n*b)+k*b;return a.componentType===5126?asset.bin.readFloatLE(p):a.componentType===5123?asset.bin.readUInt16LE(p):asset.bin.readUInt32LE(p);}));}
function sample(image,uv){const x=Math.max(0,Math.min(image.width-1,Math.round(uv[0]*(image.width-1)))),y=Math.max(0,Math.min(image.height-1,Math.round(uv[1]*(image.height-1)))),i=(y*image.width+x)*4;return[image.pixels[i],image.pixels[i+1],image.pixels[i+2]];}
const weights=[[1/3,1/3,1/3],[.65,.175,.175],[.175,.65,.175],[.175,.175,.65]];
function votes(team,colour){const[r,g,b]=colour;return{paint:team==='ferrari'?(r>65&&r>g*1.35&&r>b*1.3?1:0):(r>100&&g>35&&r>g*1.04&&g>b*1.32?1:0),white:Math.min(r,g,b)>145?1:0,dark:Math.max(r,g,b)<90?1:0};}
const mix=(a,w)=>[0,1,2].map(k=>a.reduce((s,p,i)=>s+p[k]*w[i],0));
function pilot(team){
  assert(['ferrari','mclaren'].includes(team),'Only reference-inspected Ferrari/McLaren pilot profiles are enabled');
  const inputManifest='assets/f1-2026/material-sources/input-manifest.json',inputBytes=fs.readFileSync(path.join(root,inputManifest)),input=JSON.parse(inputBytes).cars[team];
  assert(input&&path.basename(input.file)===input.file,'Pinned material input file required');
  const source=path.join(root,'assets/f1-2026/material-sources',input.file),asset=load(source);assert.equal(sha(asset.bytes),input.sha256,'Immutable material source hash mismatch');
  const doc=structuredClone(asset.doc),outDir=path.join(root,'assets/f1-2026/evidence/material-pilot',team);fs.mkdirSync(outDir,{recursive:true});
  const image=doc.images[0],imageView=doc.bufferViews[image.bufferView],albedo=asset.bin.subarray(imageView.byteOffset||0,(imageView.byteOffset||0)+imageView.byteLength),atlasFile=path.join(outDir,'source-atlas.jpg'),rawFile=path.join(outDir,'decoded.rgba');assert.equal(image.mimeType,'image/jpeg');fs.writeFileSync(atlasFile,albedo);
  const pixels=decode(atlasFile,rawFile);fs.unlinkSync(rawFile);
  const atlas=new Uint8Array(size*size),conflicts=new Uint8Array(size*size),meshReports=[],wheelMeshes=[];
  const bodyRoughness=asset.doc.materials[0].pbrMetallicRoughness.roughnessFactor;assert.equal(bodyRoughness,classes.paint.roughness,'Paint must retain exact pinned baseline roughness');
  function fill(uv,kind,positions,wheelRadius){
    const u=uv.map(v=>[v[0]*(size-1),v[1]*(size-1)]),[a,b,c]=u,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-10)return;
    const x0=Math.max(0,Math.floor(Math.min(...u.map(v=>v[0])))),x1=Math.min(size-1,Math.ceil(Math.max(...u.map(v=>v[0])))),y0=Math.max(0,Math.floor(Math.min(...u.map(v=>v[1])))),y1=Math.min(size-1,Math.ceil(Math.max(...u.map(v=>v[1]))));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const wa=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/den,wb=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/den,wc=1-wa-wb;if(Math.min(wa,wb,wc)<-1e-5)continue;
      let cls=kind;if(wheelRadius){const p=mix(positions,[wa,wb,wc]);cls=Math.hypot(p[0],p[1])<wheelRadius*.68?'rim':'rubber';}
      const i=y*size+x,id=classId[cls],old=atlas[i];if(old&&old!==id)conflicts[i]=1;if(!old||priority[cls]>priority[names[old-1]])atlas[i]=id;
    }
  }
  const catalog={wheels:input.wheels};assert.equal(catalog.wheels.length,4,'Pinned wheel geometry required');
  const parent=new Map();for(const[i,n]of doc.nodes.entries())for(const c of n.children||[])parent.set(c,i);
  for(const node of doc.nodes.filter(n=>n.mesh!==undefined)){
    const mesh=doc.meshes[node.mesh];if(mesh.primitives.length!==1)throw Error('Pilot keeps one primitive per mesh');const p=mesh.primitives[0],material=doc.materials[p.material];
    if(material.pbrMetallicRoughness?.baseColorTexture?.index!==0){meshReports.push({node:node.name,preservedMaterial:true});continue;}
    assert.equal(p.material,0);const pos=values(asset,p.attributes.POSITION),uv=values(asset,p.attributes.TEXCOORD_0),index=values(asset,p.indices).flat(),faces=[];
    const groupParent=Array.from({length:index.length/3},(_,i)=>i),find=x=>{while(groupParent[x]!==x){groupParent[x]=groupParent[groupParent[x]];x=groupParent[x];}return x;},union=(a,b)=>{a=find(a);b=find(b);if(a!==b)groupParent[b]=a;},first=new Map();
    for(let f=0;f<index.length/3;f++)for(const i of index.slice(f*3,f*3+3)){const key=pos[i].map(v=>Math.round(v*1e6)).join(',');if(first.has(key))union(first.get(key),f);else first.set(key,f);}
    const groupVotes=new Map();
    for(let f=0;f<index.length/3;f++){
      const ids=index.slice(f*3,f*3+3),q=ids.map(i=>uv[i]),points=ids.map(i=>pos[i]),centre=mix(points,[1/3,1/3,1/3]),v={paint:0,white:0,dark:0};
      for(const w of weights){const t=votes(team,sample(pixels,[q.reduce((s,t,i)=>s+t[0]*w[i],0),q.reduce((s,t,i)=>s+t[1]*w[i],0)]));for(const k of Object.keys(v))v[k]+=t[k]/weights.length;}
      const ab=points[1].map((v,k)=>v-points[0][k]),ac=points[2].map((v,k)=>v-points[0][k]),area=Math.hypot(ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0])/2,g=find(f);if(!groupVotes.has(g))groupVotes.set(g,{paint:0,white:0,dark:0,area:0,triangles:0});const gv=groupVotes.get(g);gv.area+=area;gv.triangles++;for(const k of Object.keys(v))gv[k]+=v[k]*area;
      faces.push({ids,q,points,centre,v,group:g});
    }
    let wheel=null,n=doc.nodes.indexOf(node);while(parent.has(n)){n=parent.get(n);if(doc.nodes[n].extras?.wheel!==undefined){wheel=doc.nodes[n].extras.wheel;break;}}
    if(wheel!==null)wheelMeshes.push(node.mesh);
    const counts=Object.fromEntries(names.map(n=>[n,0])),ambiguous=[];
    for(const[f,face]of faces.entries()){
      const gv=groupVotes.get(face.group),paint=gv.paint/gv.area,white=gv.white/gv.area;let kind;
      if(wheel!==null)kind=Math.hypot(face.centre[0],face.centre[1])<catalog.wheels[wheel].radius*.68?'rim':'rubber';
      else if(paint>.45||white>.5||face.v.paint>=.5||(face.v.white>=.75&&paint>.18))kind='paint';
      else if(face.v.dark>.75&&face.centre[0]>-.55&&face.centre[0]<.8&&Math.abs(face.centre[2])<.28&&face.centre[1]>.35&&face.centre[1]<.72)kind='trim';
      else kind='carbon';
      counts[kind]++;if(wheel===null&&kind==='carbon'&&face.v.paint>0&&ambiguous.length<100)ambiguous.push(f);
      fill(face.q,kind,face.points,wheel===null?null:catalog.wheels[wheel].radius);
    }
    meshReports.push({node:node.name,triangles:faces.length,classesByTriangleCentroid:counts,topologyComponents:groupVotes.size,ambiguousMixedPaintCarbonTriangleExamples:ambiguous,componentVotes:[...groupVotes.entries()].map(([first,g])=>({firstTriangle:first,triangles:g.triangles,area:g.area,paintFraction:g.paint/g.area,whiteFraction:g.white/g.area,darkFraction:g.dark/g.area}))});
  }
  const coverage=Object.fromEntries(names.map(n=>[n,0]));for(const id of atlas)if(id)coverage[names[id-1]]++;
  // Two pixels of padding on otherwise unoccupied atlas texels prevent black
  // filtering borders. Existing covered texels are never replaced by dilation.
  for(let pass=0;pass<2;pass++){const old=atlas.slice();for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){const i=y*size+x;if(old[i])continue;for(const j of[i-1,i+1,i-size,i+size])if(old[j]){atlas[i]=old[j];break;}}}
  // Paint is encoded as G=255 with the original material roughness factor,
  // retaining baseline exactly. Wheels use their own material factor=1 so their
  // numeric rubber/rim values retain the earlier 8-bit encoding unchanged.
  const factorFor=cls=>cls==='rubber'||cls==='rim'?1:bodyRoughness;
  const mask=Buffer.alloc(size*size*3),debug=Buffer.alloc(size*size*3);for(let i=0;i<atlas.length;i++){const cls=names[atlas[i]-1],c=classes[cls];mask[i*3]=0;mask[i*3+1]=Math.min(255,Math.round((c?.roughness??bodyRoughness)/factorFor(cls)*255));mask[i*3+2]=Math.round((c?.metallic||0)*255);for(let k=0;k<3;k++)debug[i*3+k]=conflicts[i]?[255,0,255][k]:(c?.colour||[12,12,12])[k];}
  const imageBytes=png(mask);fs.writeFileSync(path.join(outDir,'pbr-mask.png'),imageBytes);fs.writeFileSync(path.join(outDir,'classes-debug.png'),png(debug));
  const view=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:asset.bin.length,byteLength:imageBytes.length});const imageIndex=doc.images.length;doc.images.push({name:team+'_numeric_PBR_mask',bufferView:view,mimeType:'image/png'});doc.samplers??=[];const sampler=doc.samplers.length;doc.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071});const texture=doc.textures.length;doc.textures.push({sampler,source:imageIndex});
  const m=doc.materials[0],wheelMaterial=structuredClone(m);m.name=team+'_baseline_paint_carbon_pilot';m.pbrMetallicRoughness.roughnessFactor=bodyRoughness;m.pbrMetallicRoughness.metallicFactor=1;m.pbrMetallicRoughness.metallicRoughnessTexture={index:texture};
  wheelMaterial.name=team+'_rubber_rim_pilot';wheelMaterial.pbrMetallicRoughness.roughnessFactor=1;wheelMaterial.pbrMetallicRoughness.metallicFactor=1;wheelMaterial.pbrMetallicRoughness.metallicRoughnessTexture={index:texture};const wheelMaterialIndex=doc.materials.length;doc.materials.push(wheelMaterial);for(const mesh of wheelMeshes)doc.meshes[mesh].primitives[0].material=wheelMaterialIndex;
  const payload=Buffer.concat([asset.bin,imageBytes]),binary=Buffer.concat([payload,Buffer.alloc((4-payload.length%4)%4)]);doc.buffers[0].byteLength=payload.length;const j=Buffer.from(JSON.stringify(doc)),js=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+js.length+binary.length,8);header.writeUInt32LE(js.length,12);header.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(binary.length);bh.writeUInt32LE(0x004e4942,4);const result=Buffer.concat([header,js,bh,binary]);
  const out='assets/f1-2026/derivatives/'+team+'-material-pilot.glb';fs.writeFileSync(path.join(root,out),result);const after=load(path.join(root,out));assert(after.bin.subarray(0,asset.bin.length).equals(asset.bin));for(const key of['nodes','accessors'])assert.deepEqual(after.doc[key],asset.doc[key]);const topology=d=>d.meshes.map(m=>({...m,primitives:m.primitives.map(({material,...p})=>p)}));assert.deepEqual(topology(after.doc),topology(asset.doc));assert.deepEqual(after.doc.images.slice(0,asset.doc.images.length),asset.doc.images);assert.deepEqual(after.doc.materials.slice(1,asset.doc.materials.length),asset.doc.materials.slice(1));
  const references=JSON.parse(fs.readFileSync(path.join(root,'assets/f1-2026/references/index.json'),'utf8')).images.filter(r=>r.team===team&&((team==='ferrari'&&r.file==='sf26-launch-01.webp')||(team==='mclaren'&&r.file==='mcl40-launch-right-front-three-quarter.webp'))).map(r=>{const file='assets/f1-2026/references/'+team+'/'+r.file;assert.equal(sha(fs.readFileSync(path.join(root,file))),r.sha256,'Reference image hash mismatch');return{file,sha256:r.sha256,source_page:r.source_page};});
  const report={version:'v3-baseline-paint',status:'UNINSTALLED PBR art trial; requires same-light native/Chrome comparison',team,inputManifest,inputManifestSha256:sha(inputBytes),recipe:'tools/prepare-f1-materials.mjs',recipeSha256:sha(fs.readFileSync(import.meta.filename)),source:path.relative(root,source).replaceAll('\\','/'),sourceSha256:sha(asset.bytes),output:out,outputSha256:sha(result),originalAlbedoSha256:sha(albedo),originalBinaryPrefixSha256:sha(asset.bin),originalBinaryPrefixPreserved:true,meshCount:doc.meshes.length,primitiveCountsUnchanged:true,bodyRoughnessFactor:bodyRoughness,wheelRoughnessFactor:1,paintBaselinePreserved:true,clearcoatExtensionAdded:false,effective8bitRoughness:Object.fromEntries(names.map(name=>[name,Math.round(classes[name].roughness/factorFor(name)*255)/255*factorFor(name)])),referenceImages:references,mask:{size,channelMeaning:{R:'unused (zero; no clearcoat extension)',G:'roughness, multiplied by per-material body/wheel factor',B:'metallic'},sha256:sha(imageBytes),classPixelCountsBeforePadding:coverage,conflictingClassPixels:conflicts.reduce((s,n)=>s+n,0),conflictPolicy:'retain rougher/conservative substrate: rubber > trim > carbon > rim > paint'},classes,meshes:meshReports,classificationRules:{body:'vertex-connected source islands + 4 UV color samples per triangle; painted islands with >45% red/orange or >50% light albedo, otherwise local paint vote; ambiguous dark low cockpit surfaces get rough trim, remainder carbon',wheels:'geometric radial distance in local wheel frame; radius <68% of catalog radius is rim/hub, outer surface rubber; original colour/lettering does not choose metallicity',uvOrigin:'glTF image top-left; numeric PNG uses original TEXCOORD_0 unchanged'},limits:['No new measured material values; all scalars are art parameters.','Dark paint/carbon/interior classification is conservative heuristic and may need reviewed masks.','UV collisions and triangle-sized class boundaries require visual inspection; magenta debug pixels mark conflicting classes.','No source albedo, brand marking, geometry, index, normal, UV, hierarchy or existing halo material changed.','No renderer performance or final physical appearance acceptance established.']};fs.writeFileSync(path.join(outDir,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({team,output:out,sha256:report.outputSha256,coverage,conflicts:report.mask.conflictingClassPixels,meshes:meshReports.map(m=>({node:m.node,classes:m.classesByTriangleCentroid}))}));
}
for(const team of process.argv.slice(2).length?process.argv.slice(2):['ferrari','mclaren'])pilot(team);
