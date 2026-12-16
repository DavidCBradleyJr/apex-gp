// Fixture-only package integrity checks. No Chrome, Blender or production writes.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import vm from 'node:vm';
import {prepareF1Package,projectRoot} from '../tools/prepare-f1-package.mjs';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const base=path.join(projectRoot,'.preview');fs.mkdirSync(base,{recursive:true});
const root=fs.mkdtempSync(path.join(base,'package-fixture-')),assets=path.join(root,'assets/f1-2026');
const write=(file,data)=>{const target=path.join(root,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,data);};
const read=file=>fs.readFileSync(path.join(root,file));
const catalogValue=()=>{const context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js?v=fixture'}}};vm.runInNewContext(read('vendor/f1-cars.js').toString(),context);return context.window.APEX_TEAM_CARS;};
const seed=JSON.parse(fs.readFileSync(path.join(projectRoot,'assets/f1-2026/package-manifest.json'),'utf8'));
const checks=[];const pass=label=>checks.push(label);
function model(id,car,extra=0,{tag=true,variant='base'}={}){
  const doc={asset:{version:'2.0',generator:'package fixture '+id+' '+variant},buffers:[{byteLength:80}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:36},{buffer:0,byteOffset:72,byteLength:6}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]},{bufferView:1,componentType:5126,count:3,type:'VEC3'},{bufferView:2,componentType:5123,count:3,type:'SCALAR',min:[0],max:[2]}],meshes:[],nodes:[],scenes:[{nodes:[13]}],scene:0};
  for(let i=0;i<5+extra;i++)doc.meshes.push({primitives:[{attributes:{POSITION:0,NORMAL:1},indices:2}]});
  doc.nodes.push({name:'body',mesh:0});
  for(let i=0;i<4;i++){const start=doc.nodes.length;doc.nodes.push({name:'tyre_'+i,mesh:i+1},{name:'spin_'+i,children:[start]},{name:'wheel_'+i,translation:car.wheels[i].position,extras:{wheel:i},children:[start+1]});}
  doc.nodes.push({name:car.root,children:[0,3,6,9,12]});
  for(let i=0;i<extra;i++){doc.nodes[13].children.push(doc.nodes.length);doc.nodes.push({name:'halo_'+i,mesh:5+i,...(tag?{extras:{carBody:true}}:{})});}
  const bin=Buffer.alloc(80);[0,0,0,1,0,0,0,1,0].forEach((v,i)=>bin.writeFloatLE(v,i*4));for(let i=0;i<3;i++)bin.writeFloatLE(1,36+i*12+8);[0,1,2].forEach((v,i)=>bin.writeUInt16LE(v,72+i*2));
  const j=Buffer.from(JSON.stringify(doc));const json=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]),header=Buffer.alloc(20),bh=Buffer.alloc(8);header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);bh.writeUInt32LE(bin.length);bh.writeUInt32LE(0x004e4942,4);return Buffer.concat([header,json,bh,bin]);
}
const manifest={schema:1,cars:{}},ledger={teams:[]};
for(const [id,car] of Object.entries(seed.cars)){
  const c=manifest.cars[id]={file:id+'.glb',root:id+'_fixture',triangles:5,wheels:structuredClone(car.wheels)};
  const bytes=model(id,c);c.sha256=hash(bytes);write('vendor/f1-models/'+c.file,bytes);write('assets/f1-2026/source/'+c.file,bytes);
  ledger.teams.push({id,runtime_prototype:{file:'source/'+c.file,sha256:c.sha256,root_name:c.root,triangle_count:5,meshes:5,pivots:c.wheels.map((w,i)=>({index:i,pivot_game:w.position,diameter:w.radius*2,width:w.width}))}});
}
const save=()=>write('assets/f1-2026/package-manifest.json',JSON.stringify(manifest));
const source=structuredClone(manifest.cars.ferrari),derivative=model('ferrari',source,2);
write('tools/fixture-recipe.mjs','// Preserved fixture recipe\n');
write('assets/f1-2026/derivatives/ferrari.glb',derivative);
const pinned={...source,sha256:hash(derivative),triangles:7,meshCount:7,localDerivative:{file:'derivatives/ferrari.glb',sourceFile:'source/ferrari.glb',sourceSha256:source.sha256,recipe:'tools/fixture-recipe.mjs',recipeSha256:hash(read('tools/fixture-recipe.mjs'))}};
try{
  save();prepareF1Package(root);prepareF1Package(root,{check:true});pass('Baseline five-mesh package validates');
  const baselineUrl=catalogValue().ferrari.url;
  const catalog=read('vendor/f1-cars.js');write('vendor/f1-cars.js',catalog.toString().replace('"triangles":5','"triangles":6'));
  assert.throws(()=>prepareF1Package(root,{check:true}),/catalog is stale/);write('vendor/f1-cars.js',catalog);pass('--check rejects stale catalog metadata');
  manifest.cars.ferrari=structuredClone(pinned);save();
  assert.throws(()=>prepareF1Package(root,{check:true}),/installed runtime differs/);pass('Staged derivative is checked before installation');
  prepareF1Package(root);assert(read('vendor/f1-models/ferrari.glb').equals(derivative));prepareF1Package(root,{check:true});pass('Fallback manifest installs and verifies explicit seven-mesh derivative');
  const installed=catalogValue().ferrari;assert.equal(installed.file,source.file);assert.notEqual(installed.url,baselineUrl);assert.equal(new URL(installed.url).searchParams.get('v'),pinned.sha256.slice(0,12));pass('Replacing model bytes changes request URL while preserving the filename');
  const before=read('vendor/f1-cars.js'),bad=model('ferrari',source,2,{tag:false});
  write('assets/f1-2026/derivatives/ferrari.glb',bad);manifest.cars.ferrari.sha256=hash(bad);save();
  assert.throws(()=>prepareF1Package(root),/extra static mesh must be tagged/);assert(read('vendor/f1-cars.js').equals(before));assert(read('vendor/f1-models/ferrari.glb').equals(derivative));pass('Untagged added parts fail before any package replacement');
  write('assets/f1-2026/derivatives/ferrari.glb',derivative);manifest.cars.ferrari=structuredClone(pinned);delete manifest.cars.ferrari.meshCount;save();assert.throws(()=>prepareF1Package(root),/mesh count/);pass('Derivative needs explicit meshCount');
  manifest.cars.ferrari=structuredClone(pinned);save();
  write('assets/f1-2026/production.json',JSON.stringify(ledger));prepareF1Package(root);prepareF1Package(root,{check:true});pass('Recovered baseline ledger validates and retains reviewed override');
  const ferrari=ledger.teams.find(t=>t.id==='ferrari').runtime_prototype;
  Object.assign(ferrari,{file:pinned.localDerivative.file,sha256:pinned.sha256,triangle_count:7,meshes:7});write('assets/f1-2026/production.json',JSON.stringify(ledger));prepareF1Package(root);prepareF1Package(root,{check:true});pass('Ledger already naming derivative is accepted');
  const valid=structuredClone(ledger);
  const intermediate=model('ferrari',source,2,{variant:'reviewed intermediate'}),midFile='assets/f1-2026/source/intermediate.glb',metadata='assets/f1-2026/source/input-metadata.json';
  write(midFile,intermediate);write(metadata,'{"version":1}');
  const chain=structuredClone(pinned);chain.localDerivative.inputs=[{file:midFile,sha256:hash(intermediate)},{file:metadata,sha256:hash(read(metadata))}];manifest.cars.ferrari=chain;save();
  const midLedger=structuredClone(valid),midCar=midLedger.teams.find(t=>t.id==='ferrari').runtime_prototype;Object.assign(midCar,{file:'source/intermediate.glb',sha256:hash(intermediate)});delete midCar.meshes;write('assets/f1-2026/production.json',JSON.stringify(midLedger));prepareF1Package(root);prepareF1Package(root,{check:true});pass('Explicit pinned seven-mesh intermediate is accepted without weakening primary original hash');
  write(metadata,'{"version":2}');assert.throws(()=>prepareF1Package(root),/derivative input SHA-256 mismatch/);write(metadata,'{"version":1}');pass('Every additional input hash is enforced');
  const dataFile='assets/f1-2026/source/intermediate.data';write(dataFile,intermediate);manifest.cars.ferrari.localDerivative.inputs=[{file:dataFile,sha256:hash(intermediate)}];save();midCar.meshes=7;write('assets/f1-2026/production.json',JSON.stringify(midLedger));assert.throws(()=>prepareF1Package(root),/neither original source nor reviewed derivative/);pass('Non-GLB input hashes never authorize recovered model sources');
  manifest.cars.ferrari=structuredClone(pinned);manifest.cars.ferrari.localDerivative.inputs=[{file:'../outside.json',sha256:'0'.repeat(64)}];save();write('assets/f1-2026/production.json',JSON.stringify(valid));assert.throws(()=>prepareF1Package(root),/must remain inside its root/);pass('Additional input traversal is rejected');
  const outside=fs.mkdtempSync(path.join(base,'package-input-outside-')),link=path.join(root,'external-input');
  try {
    fs.writeFileSync(path.join(outside,'metadata.json'),'{}');fs.symlinkSync(outside,link,process.platform==='win32'?'junction':'dir');
    manifest.cars.ferrari=structuredClone(pinned);manifest.cars.ferrari.localDerivative.inputs=[{file:'external-input/metadata.json',sha256:hash(Buffer.from('{}'))}];save();assert.throws(()=>prepareF1Package(root),/symlink must remain inside its root/);pass('Symlinked inputs outside fixture root are rejected');
  } finally {if(fs.existsSync(link))fs.unlinkSync(link);assert(path.resolve(outside).startsWith(path.resolve(base)+path.sep));fs.rmSync(outside,{recursive:true,force:true});}
  manifest.cars.ferrari=structuredClone(pinned);save();
  const badRoot=structuredClone(valid);badRoot.teams.find(t=>t.id==='ferrari').runtime_prototype.root_name='wrong_source_root';write('assets/f1-2026/production.json',JSON.stringify(badRoot));assert.throws(()=>prepareF1Package(root));pass('Reviewed override cannot conceal an invalid ledger root');
  const badWheel=structuredClone(valid);badWheel.teams.find(t=>t.id==='ferrari').runtime_prototype.pivots[0].pivot_game[0]+=.01;write('assets/f1-2026/production.json',JSON.stringify(badWheel));assert.throws(()=>prepareF1Package(root),/wheel pivot/);pass('Reviewed override cannot conceal invalid source wheel metadata');
  const third=model('ferrari',source,0,{variant:'unreviewed'}),thirdLedger=structuredClone(valid);write('assets/f1-2026/source/third.glb',third);Object.assign(thirdLedger.teams.find(t=>t.id==='ferrari').runtime_prototype,{file:'source/third.glb',sha256:hash(third),triangle_count:5,meshes:5});write('assets/f1-2026/production.json',JSON.stringify(thirdLedger));assert.throws(()=>prepareF1Package(root),/neither original source nor reviewed derivative/);pass('A valid but unreviewed third ledger model cannot receive the override');
  ledger.teams[0].runtime_prototype.sha256='0'.repeat(64);write('assets/f1-2026/production.json',JSON.stringify(ledger));assert.throws(()=>prepareF1Package(root),/SHA-256 mismatch/);pass('Invalid recovered source ledger cannot fall back to valid runtime');
  write('assets/f1-2026/production.json',JSON.stringify(valid));write('assets/f1-2026/source/ferrari.glb',Buffer.from('bad original'));assert.throws(()=>prepareF1Package(root),/SHA-256 mismatch/);pass('Immutable derivative source bytes must match recorded original');
  console.log('F1 package overrides PASS '+JSON.stringify(checks));
}finally{
  const resolved=path.resolve(root);assert(resolved.startsWith(path.resolve(base)+path.sep));fs.rmSync(resolved,{recursive:true,force:true});
}
