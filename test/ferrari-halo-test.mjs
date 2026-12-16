// Independent preservation gate for the installed local Ferrari halo correction.
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import { historicalFerrariModel, verifyInstalledFerrariMaterial } from '../assets/f1-2026/ferrari-installed-cowl-paint-study/material-contract.mjs';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function load(file){const bytes=fs.readFileSync(file),size=bytes.readUInt32LE(12);return{bytes,doc:JSON.parse(bytes.toString('utf8',20,20+size)),bin:bytes.subarray(28+size,28+size+bytes.readUInt32LE(20+size))};}
function read(a,index){const x=a.doc.accessors[index],v=a.doc.bufferViews[x.bufferView],n={SCALAR:1,VEC2:2,VEC3:3}[x.type],width=x.componentType===5123?2:4,values=[];for(let i=0;i<x.count;i++)for(let j=0;j<n;j++){const p=(v.byteOffset||0)+(x.byteOffset||0)+i*(v.byteStride||n*width)+j*width;values.push(x.componentType===5126?a.bin.readFloatLE(p):width===2?a.bin.readUInt16LE(p):a.bin.readUInt32LE(p));}return values;}
const original=load('assets/f1-2026/source/ferrari-exterior-original.glb'),current=load(historicalFerrariModel('exterior')),pov=load('assets/f1-2026/source/ferrari-pov-car-original.glb');
const halo=load('assets/f1-2026/material-sources/ferrari-7ea8e98d2b05.glb');
assert.equal(hash(original.bytes),'a6454ea5dca7aae456bd23e6ecde06912a20f4eb6da23aa94e6d1e42f8d0ba7b');
assert.equal(hash(pov.bytes),'aaa8a3dba4832a872d79315cef1b5fe2e98b8b82ad31f1b2455190bafed040ef');
assert.equal(hash(halo.bytes),'7ea8e98d2b05f00e70051b4c50746d4aae90ce43265a21749106464c4d531fda');
assert.equal(hash(current.bytes),'1ed4b841d0ec2347b939a087552034a028159c310813f8cd28fe507fcc732717');
assert(current.bin.subarray(0,halo.bin.length).equals(halo.bin),'Material pass changed halo-stage binary geometry/UV/image bytes');
assert.deepEqual(current.doc.accessors.slice(0,halo.doc.accessors.length),halo.doc.accessors,'Material/nose pass changed halo-stage accessors');
const materialStage=load('assets/f1-2026/material-sources/ferrari-material-v3-11a79dcd07eb.glb');assert.equal(hash(materialStage.bytes),'11a79dcd07eb97dc68e798d7d47676a5d27e52c3b087390f153b5c664148cd21');
assert(current.bin.subarray(0,materialStage.bin.length).equals(materialStage.bin),'Nose layer changed material-stage binary');
const sourceRoot=materialStage.doc.nodes.findIndex(n=>n.name==='Ferrari_SF26_PROTOTYPE');
materialStage.doc.nodes.forEach((n,i)=>assert.deepEqual(current.doc.nodes[i],i===sourceRoot?{...n,children:[...n.children,materialStage.doc.nodes.length]}:n,'Nose changed retained node'));
const topology=d=>d.meshes.map(m=>({...m,primitives:m.primitives.map(({material,...p})=>p)}));
assert.deepEqual(topology(current.doc).slice(0,halo.doc.meshes.length),topology(halo.doc),'Material/nose pass changed retained mesh topology');
assert.deepEqual(current.doc.meshes.slice(0,materialStage.doc.meshes.length),materialStage.doc.meshes,'Nose changed material mesh bindings');
assert(current.bin.subarray(0,original.bin.length).equals(original.bin),'Original geometry/normal/UV/image bytes changed');
for(const key of ['images','textures','samplers'])assert.deepEqual(current.doc[key].slice(0,original.doc[key].length),original.doc[key]);
for(let i=1;i<=12;i++)assert.deepEqual(current.doc.nodes[i],original.doc.nodes[i],'Wheel hierarchy changed');
for(let i=1;i<=4;i++)assert.deepEqual(topology(current.doc)[i],topology(original.doc)[i],'Wheel geometry changed');
const oldBody=original.doc.meshes[0].primitives[0],newBody=current.doc.meshes[0].primitives[0];
assert.deepEqual(newBody.attributes,oldBody.attributes);assert.equal(newBody.material,oldBody.material);
const expected=read(original,oldBody.indices).filter((_,i)=>Math.floor(i/3)<15914||Math.floor(i/3)>17017);
assert.equal(expected.length/3,41385);assert.deepEqual(read(current,newBody.indices),expected,'Retained body triangle sequence changed');
const haloSource=pov.doc.meshes[pov.doc.nodes.find(n=>n.name==='ferrari_halo_reference_trial').mesh];
const names=['ferrari_exterior_halo_carbon','ferrari_exterior_halo_centre'];
for(const [part,name] of names.entries()){
 const node=current.doc.nodes.find(n=>n.name===name);assert.equal(node.extras.carBody,true);assert.equal(node.skin,undefined);
 const target=current.doc.meshes[node.mesh].primitives[0],source=haloSource.primitives[part];
 assert.deepEqual(Object.keys(target.attributes),Object.keys(source.attributes));
 for(const key of Object.keys(source.attributes))assert.deepEqual(read(current,target.attributes[key]),read(pov,source.attributes[key]),'Halo '+key+' changed');
 assert.deepEqual(read(current,target.indices),read(pov,source.indices));
 assert.deepEqual(current.doc.materials[target.material],pov.doc.materials[source.material]);
}
assert.equal(current.doc.meshes.length,8);assert.equal(current.doc.nodes.length,materialStage.doc.nodes.length+1);assert.equal(current.doc.nodes.at(-1).name,'ferrari_nose_vector_livery_pilot');
assert.equal(current.doc.meshes.reduce((n,m)=>n+m.primitives.reduce((n,p)=>n+current.doc.accessors[p.indices].count/3,0),0),56087);
verifyInstalledFerrariMaterial('exterior');
console.log('Ferrari halo PASS: exactly 1104 old halo triangles replaced; 41385 body triangles, wheels, UVs and image bytes retained; both new halo parts match preserved POV source.');
