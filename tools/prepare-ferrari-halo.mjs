// Transfer the preserved Ferrari POV halo to the exterior without changing wheels,
// retained body vertices/UVs/normals, or embedded image bytes. No network or generation.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const source=path.join(root,'assets/f1-2026/source/ferrari-exterior-original.glb');
if(!fs.existsSync(source)) {
 const bytes=fs.readFileSync(path.join(root,'vendor/f1-models/ferrari.glb'));
 assert.equal(sha(bytes),'a6454ea5dca7aae456bd23e6ecde06912a20f4eb6da23aa94e6d1e42f8d0ba7b');
 fs.mkdirSync(path.dirname(source),{recursive:true});fs.writeFileSync(source,bytes);
}
function read(file,hash){
 const bytes=fs.readFileSync(file);assert.equal(sha(bytes),hash);assert.equal(bytes.toString('ascii',0,4),'glTF');
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+length));
 return {bytes,doc,bin:bytes.subarray(28+length,28+length+bytes.readUInt32LE(20+length))};
}
const original=read(source,'a6454ea5dca7aae456bd23e6ecde06912a20f4eb6da23aa94e6d1e42f8d0ba7b');
const pov=read(path.join(root,'assets/f1-2026/source/ferrari-pov-car-original.glb'),'aaa8a3dba4832a872d79315cef1b5fe2e98b8b82ad31f1b2455190bafed040ef');
function accessor(asset,index){
 const a=asset.doc.accessors[index],v=asset.doc.bufferViews[a.bufferView];assert(!a.sparse);
 const count={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
 const size={5123:2,5125:4,5126:4}[a.componentType];assert(count&&size);
 const base=(v.byteOffset||0)+(a.byteOffset||0),stride=v.byteStride||count*size;
 return Array.from({length:a.count},(_,i)=>Array.from({length:count},(_,j)=>{
  const offset=base+i*stride+j*size;
  return a.componentType===5126?asset.bin.readFloatLE(offset):a.componentType===5123?asset.bin.readUInt16LE(offset):asset.bin.readUInt32LE(offset);
 }));
}
const body=asset=>asset.doc.meshes[asset.doc.nodes.find(n=>n.name==='body').mesh].primitives[0];
function triangles(asset,primitive){
 const positions=accessor(asset,primitive.attributes.POSITION),uv=accessor(asset,primitive.attributes.TEXCOORD_0),index=accessor(asset,primitive.indices).flat();
 const corner=i=>[...positions[i],...uv[i]].map(v=>Math.round(v*1e6)).join(',');
 return {positions,index,keys:Array.from({length:index.length/3},(_,t)=>[0,1,2].map(k=>corner(index[t*3+k])).sort().join('|'))};
}
const before=triangles(original,body(original));
// Do not transfer the POV body: it includes 1,970 different cockpit triangles.
// This independently measured original island was rendered in isolation and visually
// identified as the coarse generated halo. Only these exact original triangles leave.
const candidate=JSON.parse(fs.readFileSync(path.join(root,'assets/f1-2026/evidence/ferrari-exterior-repair/original-halo-island.json'),'utf8'));
const removed=candidate.triangleIds,removalSet=new Set(removed),kept=[],removedPoints=[];
assert.equal(removed.length,1104);assert.equal(removalSet.size,1104);
assert.deepEqual(removed,Array.from({length:1104},(_,i)=>15914+i));
const idBytes=Buffer.alloc(removed.length*4);removed.forEach((v,i)=>idBytes.writeUInt32LE(v,i*4));
assert.equal(sha(idBytes),'1c5e391ecdc292f91437da0f826eb4cd13863df9ff90805a01de4fd26ab9f0e1');
assert.equal(sha(Buffer.from(JSON.stringify(removed))),'7178d1e6f762a005edcf28024b999ad44acb690c38a72aba0fa74a700034f714');
for(let i=0;i<before.keys.length;i++){
 if(!removalSet.has(i))kept.push(...before.index.slice(i*3,i*3+3));
 else for(const vertex of before.index.slice(i*3,i*3+3))removedPoints.push(before.positions[vertex]);
}
assert.equal(kept.length/3,41385);
const removedBounds={min:[0,1,2].map(a=>Math.min(...removedPoints.map(p=>p[a]))),max:[0,1,2].map(a=>Math.max(...removedPoints.map(p=>p[a])))};
assert(removedBounds.min[1]>.6&&removedBounds.max[1]<1.2,'Removed component is outside cockpit halo region');
const doc=structuredClone(original.doc),chunks=[original.bin];let length=original.bin.length;
function appendView(bytes,extra={}){
 const pad=(4-length%4)%4;if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}
 const index=doc.bufferViews.length;doc.bufferViews.push({...extra,buffer:0,byteOffset:length,byteLength:bytes.length});
 chunks.push(bytes);length+=bytes.length;return index;
}
const oldIndices=doc.accessors[body(original).indices],width=oldIndices.componentType===5123?2:4,indexBytes=Buffer.alloc(kept.length*width);
kept.forEach((value,i)=>width===2?indexBytes.writeUInt16LE(value,i*2):indexBytes.writeUInt32LE(value,i*4));
doc.meshes[0].primitives[0].indices=doc.accessors.length;
doc.accessors.push({bufferView:appendView(indexBytes,{target:34963}),componentType:oldIndices.componentType,count:kept.length,type:'SCALAR',min:[kept.reduce((a,b)=>Math.min(a,b),Infinity)],max:[kept.reduce((a,b)=>Math.max(a,b),-Infinity)]});
const viewMap=new Map(),accessorMap=new Map(),materialMap=new Map();
function copyAccessor(index){
 if(accessorMap.has(index))return accessorMap.get(index);
 const a=structuredClone(pov.doc.accessors[index]),v=pov.doc.bufferViews[a.bufferView];
 if(!viewMap.has(a.bufferView))viewMap.set(a.bufferView,appendView(pov.bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength),Object.fromEntries(Object.entries(v).filter(([k])=>!['buffer','byteOffset','byteLength'].includes(k)))));
 a.bufferView=viewMap.get(a.bufferView);const next=doc.accessors.length;doc.accessors.push(a);accessorMap.set(index,next);return next;
}
const haloNode=pov.doc.nodes.find(n=>n.name==='ferrari_halo_reference_trial');
assert(Object.keys(haloNode).every(k=>['name','mesh'].includes(k)),'Halo requires transform transfer');
const halo=pov.doc.meshes[haloNode.mesh];assert.equal(halo.primitives.length,2);
const rootNode=doc.nodes.find(n=>n.name==='Ferrari_SF26_PROTOTYPE');let added=0;
for(const [part,p] of halo.primitives.entries()){
 const primitive=structuredClone(p);primitive.attributes=Object.fromEntries(Object.entries(p.attributes).map(([k,a])=>[k,copyAccessor(a)]));primitive.indices=copyAccessor(p.indices);
 if(!materialMap.has(p.material)){
  const material=structuredClone(pov.doc.materials[p.material]);assert(!JSON.stringify(material).includes('Texture'),'Halo unexpectedly needs image mapping');
  materialMap.set(p.material,doc.materials.length);doc.materials.push(material);
 }
 primitive.material=materialMap.get(p.material);const mesh=doc.meshes.length;
 doc.meshes.push({name:'Ferrari exterior halo '+part,primitives:[primitive]});
 rootNode.children.push(doc.nodes.length);doc.nodes.push({name:part===0?'ferrari_exterior_halo_carbon':'ferrari_exterior_halo_centre',mesh,extras:{carBody:true,source:'Preserved POV halo local transfer'}});
 added+=doc.accessors[primitive.indices].count/3;
}
assert.equal(added,7302);doc.buffers[0].byteLength=length;
doc.asset.extras={...(doc.asset.extras||{}),localDerivative:'Ferrari halo replacement; retained body and wheels preserved; art acceptance incomplete'};
let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
let binary=Buffer.concat(chunks);binary=Buffer.concat([binary,Buffer.alloc((4-binary.length%4)%4)]);
const header=Buffer.alloc(20);header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+binary.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
const binHeader=Buffer.alloc(8);binHeader.writeUInt32LE(binary.length);binHeader.writeUInt32LE(0x004e4942,4);
const output=path.join(root,'assets/f1-2026/derivatives/ferrari-halo-exterior.glb');fs.mkdirSync(path.dirname(output),{recursive:true});
const result=Buffer.concat([header,json,binHeader,binary]);fs.writeFileSync(output,result);
const report={scope:'Local halo correction only; no final Ferrari body/livery accuracy acceptance',original:sha(original.bytes),povSource:sha(pov.bytes),output:sha(result),bytes:result.length,retainedBodyTriangles:kept.length/3,removedGeneratedHaloTriangles:removed.length,removedBounds,addedHaloTriangles:added,triangles:47888-removed.length+added,meshes:doc.meshes.length,guarantees:['All original position/normal/UV accessor bytes retained','All wheel nodes, meshes and accessors retained','All original embedded texture bytes retained','Only the independently isolated 1,104 original halo triangle IDs removed; remaining triangle order and index values unchanged','POV body is not transferred; source file unchanged']};
const evidence=path.join(root,'assets/f1-2026/evidence/ferrari-exterior-repair');fs.mkdirSync(evidence,{recursive:true});fs.writeFileSync(path.join(evidence,'halo-transfer.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
