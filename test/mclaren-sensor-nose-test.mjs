// Reviewed front-F sensor / 26-face cap preservation. No renderer or model writes.
// --candidate checks the frozen proposal before installation; default also checks live copies/catalog.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {verifyMcLarenArtworkTransition,MCLAREN_ART_TARGET_HASH,MCLAREN_ART_PNG_HASH} from './mclaren-art-v3-test.mjs';

const candidate = process.argv.includes('--candidate');
const directory = 'assets/f1-2026/mclaren-nose-refinement/sensor-nose-v1';
const sourceHash = 'cc360e4eabb18eb15a30ad115f70c190eb4c66dcc3a9c41484ccdebe4600ebb8';
const targetHash = '84fe3458c1982882c1eaf19b742f4dbbeb293d6480ab6f182ad53f8063bd43ba';
const materialSourceHash = '71ece7a7ac54dc51a78351a8a125e0056421072b094e6b4e61980620d97147e3';
const pngHash = '215553d3b0bed7d972cb3c53eeb84263ea1bb3cdb57cc6eeb3efcb7f57dc7945';
const removedIds = [19384, ...Array.from({length:5}, (_, i) => 19387+i), 19393,
  ...Array.from({length:19}, (_, i) => 19396+i)];
const collarIds = [19381,19383,19385,19392,19395];
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function load(file, expectedHash) {
  const bytes = fs.readFileSync(file);
  assert.equal(sha(bytes), expectedHash, file+' hash');
  assert.equal(bytes.toString('ascii',0,4), 'glTF');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const jsonLength = bytes.readUInt32LE(12);
  assert.equal(bytes.toString('ascii',16,20), 'JSON');
  const binLength = bytes.readUInt32LE(20+jsonLength);
  assert.equal(bytes.toString('ascii',24+jsonLength,28+jsonLength), 'BIN\0');
  assert.equal(28+jsonLength+binLength, bytes.length);
  const doc = JSON.parse(bytes.toString('utf8',20,20+jsonLength));
  assert.equal(doc.buffers.length,1);
  assert(doc.buffers[0].byteLength <= binLength && binLength-doc.buffers[0].byteLength < 4);
  return {bytes,doc,bin:bytes.subarray(28+jsonLength)};
}
function values(asset, index) {
  const a=asset.doc.accessors[index], v=asset.doc.bufferViews[a.bufferView];
  const components={SCALAR:1,VEC2:2,VEC3:3}[a.type], width={5123:2,5125:4,5126:4}[a.componentType];
  assert(components && width && !a.sparse && !a.normalized && v.buffer===0);
  const stride=v.byteStride || components*width, offset=(v.byteOffset||0)+(a.byteOffset||0);
  assert(stride>=components*width && offset>=0 && a.count>0);
  assert(offset+(a.count-1)*stride+components*width <= (v.byteOffset||0)+v.byteLength);
  assert((v.byteOffset||0)+v.byteLength<=asset.bin.length);
  return Array.from({length:a.count}, (_, i) => Array.from({length:components}, (_, k) => {
    const p=offset+i*stride+k*width;
    return a.componentType===5126 ? asset.bin.readFloatLE(p) :
      width===2 ? asset.bin.readUInt16LE(p) : asset.bin.readUInt32LE(p);
  }));
}
const source = load(directory+'/source/mclaren-original.glb', sourceHash);
const original = load('assets/f1-2026/material-sources/mclaren-71ece7a7ac54.glb',materialSourceHash);
const runtimeFile=candidate ? directory+'/mcl40-sensor-nose-pilot.glb' : 'vendor/f1-models/mclaren.glb';
const runtimeBytes=fs.readFileSync(runtimeFile),artSuccessor=!candidate&&sha(runtimeBytes)===MCLAREN_ART_TARGET_HASH;
// The only later accepted target changes one authored PNG. Verify that exact
// transition before applying every original CC -> 84fe geometry assertion below.
if(artSuccessor)verifyMcLarenArtworkTransition({targetFile:runtimeFile,checkInstalled:true});
const current = load(artSuccessor ? directory+'/mcl40-sensor-nose-pilot.glb' : runtimeFile,targetHash);
const installedTargetHash=artSuccessor?MCLAREN_ART_TARGET_HASH:targetHash;
assert.equal(current.bytes.length,3864352);
assert.equal(source.bin.length,2831160);
assert(current.bin.subarray(0,source.bin.length).equals(source.bin),'Exact material-v3 BIN prefix');

// Establish the retained v3 intermediate separately from the original material input.
assert(source.bin.subarray(0,original.bin.length).equals(original.bin),'Original geometry/UV/albedo bytes');
const withoutMaterials = doc => doc.meshes.map(mesh => ({...mesh,
  primitives:mesh.primitives.map(({material,...primitive}) => primitive)}));
assert.deepEqual(withoutMaterials(source.doc),withoutMaterials(original.doc),'v3 source geometry');
assert.deepEqual(source.doc.nodes,original.doc.nodes,'v3 source pivots/frames');
assert.deepEqual(source.doc.accessors,original.doc.accessors,'v3 source accessor preservation');

const body=source.doc.meshes[0].primitives[0];
const sourceIndices=values(source,body.indices).flat();
assert.equal(sourceIndices.length/3,39028);
assert.equal(new Set(removedIds).size,26);
const removed=new Set(removedIds), retained=Array.from({length:39028},(_,i)=>i).filter(i=>!removed.has(i));
const currentBody=current.doc.meshes[0].primitives[0];
const currentIndices=values(current,currentBody.indices).flat();
assert.equal(currentIndices.length/3,39002);
assert.deepEqual(currentIndices,retained.flatMap(i=>sourceIndices.slice(i*3,i*3+3)),
  'Only the fixed 26 IDs are removed, with original order preserved');
for(const id of collarIds) assert(retained.includes(id),'Retained collar '+id);

const expectedBody=structuredClone(source.doc.meshes[0]);
expectedBody.primitives[0].indices=currentBody.indices;
assert.deepEqual(current.doc.meshes[0],expectedBody,'Original body descriptor except active index');
for(let i=1;i<5;i++) assert.deepEqual(current.doc.meshes[i],source.doc.meshes[i],'Original wheel mesh '+i);
for(const key of ['accessors','bufferViews','materials','images','textures','samplers'])
  assert.deepEqual(current.doc[key].slice(0,source.doc[key].length),source.doc[key],'Original '+key);
for(const key of ['scenes','scene','animations','skins','extensions','extensionsUsed','extensionsRequired','asset'])
  assert.deepEqual(current.doc[key],source.doc[key],'Original '+key);

assert.equal(current.doc.meshes.length,8);
assert.equal(current.doc.nodes.length,source.doc.nodes.length+3);
const rootIndex=source.doc.nodes.findIndex(n=>n.name==='McLaren_MCL40_PROTOTYPE');
assert(rootIndex>=0);
for(const [i,node] of source.doc.nodes.entries()) {
  const expected=i===rootIndex ? {...node,children:[...node.children,
    source.doc.nodes.length,source.doc.nodes.length+1,source.doc.nodes.length+2]} : node;
  assert.deepEqual(current.doc.nodes[i],expected,'Original node/pivot '+i);
}
const specifications=[['mclaren_clean_nose_cap_pilot',6],['mclaren_front_F_sensor_pilot',168],
  ['mclaren_clean_nose_vector_livery_pilot',1096]];
const added=specifications.map(([name,triangles],i)=>{
  const node=current.doc.nodes[source.doc.nodes.length+i];
  assert.equal(node.name,name);
  assert.equal(node.mesh,5+i);
  assert.equal(node.extras.carBody,true);
  assert.equal(node.extras.wheel,undefined);
  assert(!node.translation && !node.rotation && !node.scale && !node.matrix);
  const mesh=current.doc.meshes[node.mesh];assert.equal(mesh.primitives.length,1);
  const primitive=mesh.primitives[0],p=values(current,primitive.attributes.POSITION),
    n=values(current,primitive.attributes.NORMAL),uv=values(current,primitive.attributes.TEXCOORD_0),
    indices=values(current,primitive.indices).flat();
  assert.equal(indices.length/3,triangles);
  assert.equal(p.length,n.length);assert.equal(p.length,uv.length);
  for(const q of [...p,...n,...uv])assert(q.every(Number.isFinite),name+' finite attributes');
  for(const normal of n)assert(Math.abs(Math.hypot(...normal)-1)<1e-5,name+' unit normals');
  let minimumArea=Infinity;
  for(let j=0;j<indices.length;j+=3){
    const ids=indices.slice(j,j+3);assert(ids.every(k=>Number.isInteger(k)&&k>=0&&k<p.length));
    const [a,b,c]=ids.map(k=>p[k]),u=b.map((v,k)=>v-a[k]),v=c.map((x,k)=>x-a[k]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const area=Math.hypot(...cross)/2;minimumArea=Math.min(minimumArea,area);
    assert(area>=1e-12,name+' nondegenerate final Float32 triangles');
    for(const k of ids)assert(cross.reduce((sum,x,axis)=>sum+x*n[k][axis],0)>=-1e-12,name+' normals agree with winding');
  }
  return {name,primitive,p,n,uv,indices,minimumArea};
});
const triangles=current.doc.meshes.reduce((sum,mesh)=>sum+mesh.primitives.reduce((s,p)=>s+current.doc.accessors[p.indices].count/3,0),0);
assert.equal(triangles,47442);

// Independently recover the selected island's source boundary, including welded seams.
const sourcePositions=values(source,body.attributes.POSITION);
const pointKey=p=>p.map(x=>Math.round(x*1e6)).join(',');
const edgeKey=(a,b)=>[a,b].sort().join(':');
const countEdges=(positions,indices)=>{
  const edges=new Map();
  for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
    const key=edgeKey(pointKey(positions[indices[i+j]]),pointKey(positions[indices[i+(j+1)%3]]));
    edges.set(key,(edges.get(key)||0)+1);
  }
  return edges;
};
const sourceEdges=countEdges(sourcePositions,removedIds.flatMap(i=>sourceIndices.slice(i*3,i*3+3)));
const cap=added[0],capEdges=countEdges(cap.p,cap.indices);
const boundary=edges=>[...edges].filter(([,count])=>count===1).map(([key])=>key).sort();
assert.equal(boundary(sourceEdges).length,6);
assert.deepEqual(boundary(capEdges),boundary(sourceEdges),'Same six source cap-boundary edges');
assert([...capEdges.values()].every(n=>n===1||n===2),'No cap nonmanifold edge');
const sourceSelectedPoints=new Set(removedIds.flatMap(i=>sourceIndices.slice(i*3,i*3+3)).map(i=>sourcePositions[i].join(',')));
const boundaryPointKeys=new Set(boundary(sourceEdges).flatMap(key=>key.split(':')));
for(const p of cap.p.filter(p=>boundaryPointKeys.has(pointKey(p))))
  assert(sourceSelectedPoints.has(p.join(',')),'Cap boundary position exactly retained');

const paint=added[2],paintMaterial=current.doc.materials[paint.primitive.material];
assert.equal(paintMaterial.alphaMode,'MASK');assert.equal(paintMaterial.alphaCutoff,.5);
assert.equal(paintMaterial.doubleSided,false);
const image=current.doc.images[current.doc.textures[paintMaterial.pbrMetallicRoughness.baseColorTexture.index].source];
assert.equal(image.mimeType,'image/png');
const imageView=current.doc.bufferViews[image.bufferView],png=current.bin.subarray(imageView.byteOffset||0,(imageView.byteOffset||0)+imageView.byteLength);
assert.equal(sha(png),pngHash);assert(png.equals(fs.readFileSync(directory+'/artwork/mcl40-nose-padded.png')));
assert.equal(png.readUInt32BE(16),2048);assert.equal(png.readUInt32BE(20),625);

if(!candidate){
  const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
  const entry=manifest.cars.mclaren,d=entry.localDerivative;
  assert.equal(entry.sha256,installedTargetHash);assert.equal(entry.meshCount,8);assert.equal(entry.triangles,47442);
  assert.equal(entry.root,'McLaren_MCL40_PROTOTYPE');assert.equal(d.sourceSha256,artSuccessor?targetHash:sourceHash);
  assert.equal(sha(fs.readFileSync('assets/f1-2026/'+d.sourceFile)),artSuccessor?targetHash:sourceHash);
  assert(fs.readFileSync('assets/f1-2026/'+d.file).equals(runtimeBytes));
  assert(d.inputs.some(p=>p.sha256===materialSourceHash && p.file.endsWith('.glb')),'Original material source remains an explicit input');
  assert.equal(sha(fs.readFileSync(d.recipe)),d.recipeSha256);
  for(const input of d.inputs)assert.equal(sha(fs.readFileSync(input.file)),input.sha256,input.file);
  const context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js'}}};
  vm.runInNewContext(fs.readFileSync('vendor/f1-cars.js','utf8'),context);
  const catalog=context.window.APEX_TEAM_CARS.mclaren;
  for(const key of ['file','sha256','root','triangles','wheels','meshCount','localDerivative'])
    assert.equal(JSON.stringify(catalog[key]),JSON.stringify(entry[key]),'Catalog '+key);
  assert.equal(catalog.url,'http://127.0.0.1/vendor/f1-models/mclaren.glb?v='+installedTargetHash.slice(0,12));
  for(const destination of ['docs/vendor','design/project/vendor']){
    assert(fs.readFileSync(destination+'/f1-models/mclaren.glb').equals(runtimeBytes),destination+' model');
    assert(fs.readFileSync(destination+'/f1-cars.js').equals(fs.readFileSync('vendor/f1-cars.js')),destination+' catalog');
  }
}
console.log(JSON.stringify({status:'PASS',mode:candidate?'frozen candidate':'installed copies and catalog',
  sourceSha256:sourceHash,targetSha256:installedTargetHash,preservedShapeSha256:targetHash,artworkSuccessorVerified:artSuccessor,meshCount:8,triangles,removedOriginalIds:removedIds,
  retainedBodyTriangles:39002,capBoundaryEdges:6,originalBinPrefixBytes:source.bin.length,
  pngSha256:artSuccessor?MCLAREN_ART_PNG_HASH:pngHash,preservedShapePngSha256:pngHash,newParts:added.map(({name,minimumArea})=>({name,minimumArea})),
  scope:'Front F-sensor identity/local cap/top-nose legibility only; dimensions, continuous clearance and complete-car accuracy unqualified'}));
