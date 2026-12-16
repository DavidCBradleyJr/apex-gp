// Fixed reviewed 84fe -> artwork V3 delta, actual GLB and embedded-pixel checks.
// --candidate does not require installation. This module has no file writes.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {decodeRgba8Png} from '../tools/lib/png-rgba.mjs';
import {reviewedMclarenFrontAero} from '../tools/lib/f1-reviewed-mclaren-front-aero.mjs';
import {validateMclarenFrontAero} from '../tools/lib/f1-mclaren-front-aero-scope.mjs';

export const MCLAREN_ART_SOURCE_HASH='84fe3458c1982882c1eaf19b742f4dbbeb293d6480ab6f182ad53f8063bd43ba';
export const MCLAREN_ART_TARGET_HASH='50cdd1c7872fb4110ac66737522f4a287872f6ef296b1b851dc211e0e90227c2';
export const MCLAREN_ART_PNG_HASH='b5da85ebbb15f20737afcd1e5e18429010da275e32f56d8241d30a215b9aa4d4';
const directory='assets/f1-2026/mclaren-nose-refinement/artwork-v3-candidate';
const originalPngHash='215553d3b0bed7d972cb3c53eeb84263ea1bb3cdb57cc6eeb3efcb7f57dc7945';
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');

function load(file,pin){
 const bytes=fs.readFileSync(file);assert.equal(sha(bytes),pin,file+' fixed hash');
 assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
 const chunks=[];let offset=12;
 while(offset<bytes.length){
  assert(offset+8<=bytes.length);const length=bytes.readUInt32LE(offset),type=bytes.readUInt32LE(offset+4);
  assert.equal(length%4,0);assert(offset+8+length<=bytes.length);
  chunks.push({type,bytes:bytes.subarray(offset+8,offset+8+length)});offset+=8+length;
 }
 assert.equal(offset,bytes.length);assert.equal(chunks.length,2);assert.equal(chunks[0].type,0x4e4f534a);assert.equal(chunks[1].type,0x004e4942);
 const doc=JSON.parse(chunks[0].bytes.toString('utf8')),bin=chunks[1].bytes;
 assert.equal(doc.asset.version,'2.0');assert.equal(doc.buffers.length,1);assert(!doc.buffers[0].uri);
 const length=doc.buffers[0].byteLength;assert(Number.isInteger(length)&&length>0&&length<=bin.length&&bin.length-length<4);
 assert(bin.subarray(length).every(value=>value===0),'Zero BIN alignment padding');
 return {bytes,doc,bin};
}
function image(asset,index){
 const descriptor=asset.doc.images[index];assert.equal(descriptor.mimeType,'image/png');assert(!descriptor.uri);
 const view=asset.doc.bufferViews[descriptor.bufferView];assert.equal(view.buffer,0);
 const start=view.byteOffset||0;assert(Number.isInteger(start)&&Number.isInteger(view.byteLength)&&start>=0&&view.byteLength>0);
 assert(start+view.byteLength<=asset.doc.buffers[0].byteLength);
 return asset.bin.subarray(start,start+view.byteLength);
}

export function verifyMcLarenArtworkTransition({targetFile=directory+'/mcl40-artwork-v3-candidate.glb',checkInstalled=false}={}){
 assert.equal(sha(fs.readFileSync('tools/lib/png-rgba.mjs')),'156c068277c5d8836756a1600365f4eb12001eac418112ba3fdda34746f013a3');
 const before=load(directory+'/source/mclaren-84fe-immutable.glb',MCLAREN_ART_SOURCE_HASH),after=load(targetFile,MCLAREN_ART_TARGET_HASH);
 assert.equal(before.bytes.length,3864352);assert.equal(after.bytes.length,4286236);
 assert.equal(before.bin.length,3853656);assert.equal(before.doc.buffers[0].byteLength,3853653);
 assert(after.bin.subarray(0,before.bin.length).equals(before.bin),'Entire old BIN including its three alignment bytes retained');
 assert.equal(before.doc.images[2].bufferView,35);assert.equal(after.doc.images[2].bufferView,36);
 assert.equal(before.doc.bufferViews.length,36);assert.equal(after.doc.bufferViews.length,37);
 const oldPng=image(before,2),newPng=image(after,2);
 assert.equal(sha(oldPng),originalPngHash);assert.equal(sha(newPng),MCLAREN_ART_PNG_HASH);assert.equal(newPng.length,421825);
 assert(newPng.equals(fs.readFileSync(directory+'/mcl40-nose-v3-padded.png')),'Exact frozen artwork PNG');
 assert.deepEqual(after.doc.bufferViews[36],{buffer:0,byteOffset:3853656,byteLength:421825});
 assert.equal(after.doc.buffers[0].byteLength,4275481);assert.equal(after.bin.length,4275484);
 assert(after.bin.equals(Buffer.concat([before.bin,newPng,Buffer.alloc(3)])),'Only new PNG and three zero alignment bytes appended');
 const normalized=structuredClone(after.doc);normalized.images[2].bufferView=35;normalized.bufferViews.pop();normalized.buffers[0].byteLength=3853653;
 assert.deepEqual(normalized,before.doc,'Only the three declared JSON changes; all geometry/UV/nodes/materials/scalars exact');
 const paint=after.doc.nodes.find(node=>node.name==='mclaren_clean_nose_vector_livery_pilot');assert.equal(paint?.extras?.carBody,true);
 const primitive=after.doc.meshes[paint.mesh].primitives[0],material=after.doc.materials[primitive.material];
 assert.equal(material.alphaMode,'MASK');assert.equal(material.alphaCutoff,.5);assert.equal(material.doubleSided,false);
 assert.equal(after.doc.textures[material.pbrMetallicRoughness.baseColorTexture.index].source,2);
 assert.equal(after.doc.textures.filter(texture=>texture.source===2).length,1,'One active authored image binding');
 assert.equal(after.doc.meshes.length,8);
 const triangles=after.doc.meshes.reduce((n,mesh)=>n+mesh.primitives.reduce((n,p)=>n+after.doc.accessors[p.indices].count/3,0),0);assert.equal(triangles,47442);
 const oldPixels=decodeRgba8Png(oldPng),newPixels=decodeRgba8Png(newPng);
 const supportBytes=fs.readFileSync(directory+'/source/additions-only.png');assert.equal(sha(supportBytes),'a1381610d2d7438d8a9887166d9236f772a42897c56cd836b8c98578a2bca852');
 const support=decodeRgba8Png(supportBytes);
 for(const png of [oldPixels,newPixels,support])assert.deepEqual([png.width,png.height],[2048,625]);
 let changed=0,alphaChanges=0,outsideChanges=0,nonOpaqueChanges=0,supportCount=0;
 const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
 for(let offset=0;offset<newPixels.pixels.length;offset+=4){
  const inside=support.pixels[offset+3]>0;if(inside)supportCount++;
  if(oldPixels.pixels[offset+3]!==newPixels.pixels[offset+3])alphaChanges++;
  if([0,1,2,3].some(k=>oldPixels.pixels[offset+k]!==newPixels.pixels[offset+k])){
   changed++;if(!inside)outsideChanges++;if(oldPixels.pixels[offset+3]!==255)nonOpaqueChanges++;
   const index=offset/4,x=index%2048,y=Math.floor(index/2048);
   assert(x>=1581&&x<=1802&&y>=229&&y<=395,'Changed pixel outside the fixed reviewed rectangle');
   bounds.minX=Math.min(bounds.minX,x);bounds.minY=Math.min(bounds.minY,y);bounds.maxX=Math.max(bounds.maxX,x);bounds.maxY=Math.max(bounds.maxY,y);
  }
 }
 assert.equal(changed,5934);assert.equal(supportCount,5934);assert.equal(alphaChanges,0);assert.equal(outsideChanges,0);assert.equal(nonOpaqueChanges,0);
 assert.deepEqual(bounds,{minX:1581,minY:229,maxX:1802,maxY:395});
 if(checkInstalled){
  const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json')),entry=manifest.cars.mclaren,d=entry.localDerivative;
  assert.equal(entry.sha256,MCLAREN_ART_TARGET_HASH);assert.equal(entry.meshCount,8);assert.equal(entry.triangles,47442);assert.equal(entry.root,'McLaren_MCL40_PROTOTYPE');
  assert.equal(d.sourceSha256,MCLAREN_ART_SOURCE_HASH);assert.equal(sha(fs.readFileSync('assets/f1-2026/'+d.sourceFile)),MCLAREN_ART_SOURCE_HASH);
  assert(fs.readFileSync('assets/f1-2026/'+d.file).equals(after.bytes),'Declared installed derivative');
  for(const source of ['71ece7a7ac54dc51a78351a8a125e0056421072b094e6b4e61980620d97147e3','cc360e4eabb18eb15a30ad115f70c190eb4c66dcc3a9c41484ccdebe4600ebb8',MCLAREN_ART_SOURCE_HASH])
   assert(d.inputs.some(pin=>pin.file.endsWith('.glb')&&pin.sha256===source),'Fixed original/intermediate source remains explicit: '+source);
  assert.equal(sha(fs.readFileSync(d.recipe)),d.recipeSha256);
  for(const input of d.inputs)assert.equal(sha(fs.readFileSync(input.file)),input.sha256,input.file);
  const context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js'}}};vm.runInNewContext(fs.readFileSync('vendor/f1-cars.js','utf8'),context);
  const catalog=context.window.APEX_TEAM_CARS.mclaren;
  for(const key of ['file','sha256','root','triangles','wheels','meshCount','localDerivative'])assert.equal(JSON.stringify(catalog[key]),JSON.stringify(entry[key]),'Catalog '+key);
  assert.equal(catalog.url,'http://127.0.0.1/vendor/f1-models/mclaren.glb?v='+MCLAREN_ART_TARGET_HASH.slice(0,12));
  for(const folder of ['vendor','docs/vendor','design/project/vendor']){
   assert(fs.readFileSync(folder+'/f1-models/mclaren.glb').equals(after.bytes),folder+' installed image-only target');
   assert(fs.readFileSync(folder+'/f1-cars.js').equals(fs.readFileSync('vendor/f1-cars.js')),folder+' catalog copy');
  }
 }
 return {status:'PASS',mode:checkInstalled?'installed copies/catalog':'frozen candidate',sourceSha256:MCLAREN_ART_SOURCE_HASH,targetSha256:MCLAREN_ART_TARGET_HASH,
  meshes:8,triangles,oldBinPrefixBytes:3853656,pngSha256:MCLAREN_ART_PNG_HASH,pixelsCompared:1280000,changedRgbaTexels:changed,alphaChanges,outsideChanges,previouslyNonOpaqueChanges:nonOpaqueChanges,changedBounds:bounds,
  scope:'Exact artwork-only delta and pixel support; logo variant/placement, source geometry and complete-car accuracy unqualified'};
}
export function verifyInstalledMcLarenArtwork(){
 const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
 const entry=manifest.cars.mclaren,aero=reviewedMclarenFrontAero(manifest);
 if(entry.sha256===MCLAREN_ART_TARGET_HASH)return verifyMcLarenArtworkTransition({targetFile:'vendor/f1-models/mclaren.glb',checkInstalled:true});
 const complete='39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a';
 assert.equal(entry.sha256,aero?.exterior??complete,'Explicit reviewed McLaren successor required');
 const art=verifyMcLarenArtworkTransition(),before=load(directory+'/mcl40-artwork-v3-candidate.glb',MCLAREN_ART_TARGET_HASH),after=load('vendor/f1-models/mclaren.glb',entry.sha256),d=entry.localDerivative;
 if(aero) {
   const wheels=load('assets/f1-2026/'+aero.previousExterior.file,complete);
   validateMclarenFrontAero({doc:wheels.doc,data:wheels.bytes},{doc:after.doc,data:after.bytes},'exterior');
 } else {assert.equal(entry.meshCount,13);assert.equal(entry.triangles,78351);}
 assert.equal(d.sourceSha256,MCLAREN_ART_TARGET_HASH);
 assert(fs.readFileSync('assets/f1-2026/'+d.sourceFile).equals(before.bytes),'Preserved artwork baseline');
 assert(fs.readFileSync('assets/f1-2026/'+d.file).equals(after.bytes),'Declared complete-wheel derivative');
 assert(after.bin.subarray(0,before.bin.length).equals(before.bin),'Complete-wheel successor retains the full artwork BIN');
 for(const name of ['mclaren_clean_nose_cap_pilot','mclaren_front_F_sensor_pilot','mclaren_clean_nose_vector_livery_pilot']){
  const a=before.doc.nodes.find(n=>n.name===name),b=after.doc.nodes.find(n=>n.name===name);assert.deepEqual(b,a,name+' node');
  const mesh=before.doc.meshes[a.mesh];assert.deepEqual(after.doc.meshes[b.mesh],mesh,name+' mesh');
  for(const p of mesh.primitives){for(const id of [p.indices,...Object.values(p.attributes)]){assert.deepEqual(after.doc.accessors[id],before.doc.accessors[id]);const view=before.doc.accessors[id].bufferView;assert.deepEqual(after.doc.bufferViews[view],before.doc.bufferViews[view]);}assert.deepEqual(after.doc.materials[p.material],before.doc.materials[p.material]);}
 }
 assert(image(after,2).equals(image(before,2)),'Active nose artwork image remains byte-exact');
 const node=after.doc.nodes.find(n=>n.name==='mclaren_clean_nose_vector_livery_pilot'),material=after.doc.materials[after.doc.meshes[node.mesh].primitives[0].material];assert.equal(after.doc.textures[material.pbrMetallicRoughness.baseColorTexture.index].source,2);
 assert.equal(sha(fs.readFileSync(d.recipe)),d.recipeSha256);for(const input of d.inputs)assert.equal(sha(fs.readFileSync(input.file)),input.sha256,input.file);
 const context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js'}}};vm.runInNewContext(fs.readFileSync('vendor/f1-cars.js','utf8'),context);const catalog=context.window.APEX_TEAM_CARS.mclaren;
 for(const key of ['file','sha256','root','triangles','wheels','meshCount','localDerivative','wheelPresentation'])assert.equal(JSON.stringify(catalog[key]),JSON.stringify(entry[key]),'Catalog '+key);
 assert.equal(catalog.url,'http://127.0.0.1/vendor/f1-models/mclaren.glb?v='+entry.sha256.slice(0,12));
 for(const folder of ['vendor','docs/vendor','design/project/vendor']){assert(fs.readFileSync(folder+'/f1-models/mclaren.glb').equals(after.bytes),folder+' reviewed successor');assert(fs.readFileSync(folder+'/f1-cars.js').equals(fs.readFileSync('vendor/f1-cars.js')),folder+' catalog copy');}
 return {...art,mode:'installed complete-wheel successor, exact retained nose artwork',installedModelSha256:entry.sha256,installedMeshes:entry.meshCount,installedTriangles:entry.triangles};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 console.log(JSON.stringify(process.argv.includes('--candidate')?verifyMcLarenArtworkTransition():verifyInstalledMcLarenArtwork()));
}
