// Isolated fixture tests for a reviewed nested POV-car append; no production writes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {prepareF1Package,projectRoot} from '../tools/prepare-f1-package.mjs';
import {povProfile,povProfileSha256,reviewedFerrariLcdPolicy} from '../tools/lib/f1-reviewed-pov-profile.mjs';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const base=path.join(projectRoot,'.preview');fs.mkdirSync(base,{recursive:true});
const root=fs.mkdtempSync(path.join(base,'pov-package-fixture-'));
const write=(file,data)=>{const p=path.join(root,file);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,data);};
const read=file=>fs.readFileSync(path.join(root,file));
const seed=JSON.parse(fs.readFileSync(path.join(projectRoot,'assets/f1-2026/package-manifest.json')));
// This fixture authors an original toy driver, not the reviewed V4 wheel. Keep
// its camera/live surfaces on the immutable before profile after live adoption.
const livePov=seed.cars.ferrari.pov;
const beforeBytes=livePov.profileOverride?fs.readFileSync(path.join(projectRoot,'assets/f1-2026',livePov.profileOverride.before.file)):null;
if(beforeBytes)assert.equal(hash(beforeBytes),livePov.profileOverride.before.sha256);
const originalProfile=beforeBytes?JSON.parse(beforeBytes):povProfile(livePov);
assert.equal(povProfileSha256(originalProfile),reviewedFerrariLcdPolicy.beforeProfileSha256);
function shape(generator){
  return {asset:{version:'2.0',generator},buffers:[{byteLength:80}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:36},{buffer:0,byteOffset:72,byteLength:6}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]},{bufferView:1,componentType:5126,count:3,type:'VEC3'},{bufferView:2,componentType:5123,count:3,type:'SCALAR'}],materials:[{name:'source material'}],meshes:[],nodes:[],scenes:[{nodes:[]}],scene:0};
}
function geometry(){const b=Buffer.alloc(80);[0,0,0,1,0,0,0,1,0].forEach((v,i)=>b.writeFloatLE(v,i*4));for(let i=0;i<3;i++)b.writeFloatLE(1,36+i*12+8);[0,1,2].forEach((v,i)=>b.writeUInt16LE(v,72+i*2));return b;}
const primitive=()=>({attributes:{POSITION:0,NORMAL:1},indices:2,material:0});
function glb(doc,bin=geometry()){
  const j=Buffer.from(JSON.stringify(doc)),jp=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]),h=Buffer.alloc(20),bh=Buffer.alloc(8);
  h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+jp.length+bin.length,8);h.writeUInt32LE(jp.length,12);h.write('JSON',16);bh.writeUInt32LE(bin.length);bh.write('BIN\0',4);return Buffer.concat([h,jp,bh,bin]);
}
function exterior(id,c){
  const d=shape(id+' source');for(let i=0;i<5;i++)d.meshes.push({primitives:[primitive()]});d.nodes.push({name:'body',mesh:0});
  for(let i=0;i<4;i++){const n=d.nodes.length;d.nodes.push({name:'tyre_'+i,mesh:i+1},{name:'spin_'+i,children:[n]},{name:'steer_'+i,children:[n+1],translation:c.wheels[i].position,extras:{wheel:i}});}
  d.nodes.push({name:c.root,children:[0,3,6,9,12]});d.scenes[0].nodes=[13];return glb(d);
}
function povCar(rootName,variant='original'){
  const d=shape('POV car '+variant);for(let i=0;i<7;i++)d.meshes.push({primitives:[primitive()]});
  d.nodes.push({name:'ferrari_cockpit_lining_trial',mesh:0},{name:'body',mesh:1},{name:'ferrari_halo_reference_trial',mesh:2});
  for(const [i,w]of ['front_left','front_right','rear_left','rear_right'].entries()){const n=d.nodes.length;d.nodes.push({name:'tyre_'+w,mesh:3+i},{name:'wheel_'+w+'_spin',children:[n]},{name:'wheel_'+w+'_steer',children:[n+1]});}
  d.nodes.push({name:rootName,children:[1,2,5,8,11,14]},{name:'ROOT'});d.scenes[0].nodes=[0,15];return d;
}
function povDriver(){
  const d=shape('POV driver original');for(let i=0;i<5;i++)d.meshes.push({primitives:[primitive()]});
  for(let i=0;i<238;i++)d.nodes.push({name:'joint_'+i});let start=0;d.skins=[];
  for(const [i,count]of [60,60,59,59].entries()){d.skins.push({joints:Array.from({length:count},(_,j)=>start+j)});start+=count;d.nodes.push({name:'skin_'+i,mesh:[0,1,2,4][i],skin:i});}
  d.nodes.push({name:'ferrari_wheel_rigid',mesh:3});d.scenes[0].nodes=[238,239,240,241,242];d.animations=[{name:'Scene',channels:[],samplers:[]}];return d;
}
const manifest={schema:1,cars:{}},ledger={teams:[]};
for(const[id,source]of Object.entries(seed.cars)){
  const car=manifest.cars[id]={file:id+'.glb',sha256:'',root:id+'_fixture',triangles:5,wheels:structuredClone(source.wheels),meshCount:5};
  const bytes=exterior(id,car);car.sha256=hash(bytes);write('vendor/f1-models/'+car.file,bytes);write('assets/f1-2026/source/'+car.file,bytes);
  ledger.teams.push({id,runtime_prototype:{file:'source/'+car.file,sha256:car.sha256,root_name:car.root,triangle_count:5,meshes:5,pivots:car.wheels.map((w,index)=>({index,pivot_game:w.position,diameter:w.radius*2,width:w.width}))}});
}
const sourceDoc=povCar(manifest.cars.ferrari.root),driverDoc=povDriver(),sourceBytes=glb(sourceDoc),driverBytes=glb(driverDoc);
const {surfaces:originalSurfaces,...originalCamera}=structuredClone(originalProfile);
const pov=manifest.cars.ferrari.pov={...originalCamera,car:{file:'ferrari-pov-car.glb',sha256:hash(sourceBytes),triangles:7,meshCount:7},driver:{file:'ferrari-pov-driver.glb',sha256:hash(driverBytes),triangles:5,meshCount:5},surfaces:originalSurfaces};
assert(!Object.hasOwn(pov,'profileOverride'),'Synthetic original fixture must not inherit the live reviewed transition');
write('vendor/f1-models/'+pov.car.file,sourceBytes);write('vendor/f1-models/'+pov.driver.file,driverBytes);
write('assets/f1-2026/source/pov-original.glb',sourceBytes);write('assets/f1-2026/source/driver-original.glb',driverBytes);
write('tools/pov-recipe.mjs','// fixture-only reviewed append\n');write('assets/f1-2026/source/art.json','{"version":1}');
const derivativeDoc=structuredClone(sourceDoc);derivativeDoc.materials.push({name:'nose MASK',alphaMode:'MASK',alphaCutoff:.5});derivativeDoc.meshes.push({primitives:[{...primitive(),material:1}]});derivativeDoc.nodes[15].children.push(17);derivativeDoc.nodes.push({name:'nose',mesh:7,extras:{carBody:true}});
const derivative=glb(derivativeDoc),pinned={...pov.car,sha256:hash(derivative),triangles:8,meshCount:8,localDerivative:{file:'derivatives/pov-nose.glb',sourceFile:'source/pov-original.glb',sourceSha256:pov.car.sha256,recipe:'tools/pov-recipe.mjs',recipeSha256:hash(read('tools/pov-recipe.mjs')),inputs:[{file:'assets/f1-2026/source/art.json',sha256:hash(read('assets/f1-2026/source/art.json'))}]}};
write('assets/f1-2026/derivatives/pov-nose.glb',derivative);
const save=()=>write('assets/f1-2026/package-manifest.json',JSON.stringify(manifest));
function sourceLedger(carDoc=sourceDoc,carBytes=sourceBytes,{driver=driverBytes,profile={}}={}){
  const l=structuredClone(ledger),team=l.teams.find(t=>t.id==='ferrari');write('assets/f1-2026/source/ledger-pov.glb',carBytes);write('assets/f1-2026/source/ledger-driver.glb',driver);
  team.pov_runtime_trial={...structuredClone(pov),...profile,car:{file:'source/ledger-pov.glb',sha256:hash(carBytes),triangles:carDoc.meshes.length,meshes:carDoc.meshes.length},driver:{file:'source/ledger-driver.glb',sha256:hash(driver),triangles:5,meshes:5,bones:238},surfaces:'surfaces.json'};
  write('assets/f1-2026/surfaces.json',JSON.stringify({...pov.surfaces,car_sha256:hash(carBytes),driver_sha256:hash(driver)}));write('assets/f1-2026/production.json',JSON.stringify(l));
}
const catalog=()=>{const ctx={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js'}}};vm.runInNewContext(read('vendor/f1-cars.js').toString(),ctx);return ctx.window.APEX_TEAM_CARS;};
const checks=[],pass=s=>checks.push(s);
function sameCatalog(expected){const actual=read('vendor/f1-cars.js');if(!actual.equals(expected)){let i=0;while(actual[i]===expected[i])i++;assert.fail('Catalog differs at '+i+' expected '+expected.toString('utf8',Math.max(0,i-45),i+100)+' actual '+actual.toString('utf8',Math.max(0,i-45),i+100));}}
function failure(label,prepare,pattern){const before=read('vendor/f1-cars.js'),car=read('vendor/f1-models/ferrari-pov-car.glb'),driver=read('vendor/f1-models/ferrari-pov-driver.glb');prepare();assert.throws(()=>prepareF1Package(root),pattern);assert(read('vendor/f1-cars.js').equals(before));assert(read('vendor/f1-models/ferrari-pov-car.glb').equals(car));assert(read('vendor/f1-models/ferrari-pov-driver.glb').equals(driver));pass(label);}
try{
  save();prepareF1Package(root);prepareF1Package(root,{check:true});const beforeUrl=catalog().ferrari.pov.car.url;pass('Original seven-mesh POV and five-mesh driver validate');
  manifest.cars.ferrari.pov.car=structuredClone(pinned);save();assert.throws(()=>prepareF1Package(root,{check:true}),/installed runtime differs/);pass('Staged nested derivative fails check before installation');
  prepareF1Package(root);prepareF1Package(root,{check:true});assert(read('vendor/f1-models/ferrari-pov-car.glb').equals(derivative));assert(read('vendor/f1-models/ferrari-pov-driver.glb').equals(driverBytes));const entry=catalog().ferrari.pov.car;assert.notEqual(entry.url,beforeUrl);assert.equal(new URL(entry.url).searchParams.get('v'),pinned.sha256.slice(0,12));pass('Fallback installs reviewed eight-mesh POV, versions URL and preserves driver');
  const fallback=read('vendor/f1-cars.js');sourceLedger();save();prepareF1Package(root);prepareF1Package(root,{check:true});sameCatalog(fallback);pass('Recovered original POV ledger validates before override and yields identical catalog');
  sourceLedger(derivativeDoc,derivative);save();prepareF1Package(root);prepareF1Package(root,{check:true});sameCatalog(fallback);pass('Ledger already naming reviewed POV derivative is accepted');
  failure('Corrupt immutable original fails despite valid installed derivative',()=>{write('assets/f1-2026/source/pov-original.glb','corrupt');save();},/SHA-256 mismatch/);write('assets/f1-2026/source/pov-original.glb',sourceBytes);
  const thirdDoc=povCar(manifest.cars.ferrari.root,'unreviewed third'),third=glb(thirdDoc);
  failure('Valid unreviewed third POV ledger cannot receive override',()=>{sourceLedger(thirdDoc,third);save();},/neither original source nor reviewed derivative/);
  failure('Nested artwork input hashes are enforced',()=>{sourceLedger();write('assets/f1-2026/source/art.json','{"version":2}');save();},/derivative input SHA-256 mismatch/);write('assets/f1-2026/source/art.json','{"version":1}');
  failure('Nested recipe hash is enforced',()=>{write('tools/pov-recipe.mjs','changed recipe');save();},/recipe SHA-256 mismatch/);write('tools/pov-recipe.mjs','// fixture-only reviewed append\n');
  const resetPin=()=>{manifest.cars.ferrari.pov.car=structuredClone(pinned);write('assets/f1-2026/derivatives/pov-nose.glb',derivative);sourceLedger();save();};
  failure('Nested derivative requires explicit meshCount',()=>{resetPin();delete manifest.cars.ferrari.pov.car.meshCount;save();},/explicit meshCount/);resetPin();
  for(const [label,mutate,pattern]of [
    ['Untagged added POV mesh is rejected',d=>delete d.nodes[17].extras,/extra static mesh must be tagged/],
    ['Original POV mesh descriptors cannot change',d=>d.meshes[0].name='changed source',/changed original meshes/],
    ['Original POV node fields cannot change',d=>d.nodes[1].translation=[1,0,0],/changed original node/],
    ['Static POV append cannot introduce animation',d=>d.animations=[{name:'unreviewed motion',channels:[],samplers:[]}],/changed original animations/],
    ['Embedded source buffer cannot redirect to external bytes',d=>d.buffers[0].uri='other.glb',/changed original buffer metadata/],
    ['Added POV artwork must use MASK',d=>d.materials[1].alphaMode='BLEND',/must use MASK/]
  ]){failure(label,()=>{resetPin();const d=structuredClone(derivativeDoc);mutate(d);const bytes=glb(d);write('assets/f1-2026/derivatives/pov-nose.glb',bytes);manifest.cars.ferrari.pov.car.sha256=hash(bytes);save();},pattern);}
  failure('Original POV binary prefix cannot change',()=>{resetPin();const bin=geometry();bin[0]^=1;const bytes=glb(derivativeDoc,bin);write('assets/f1-2026/derivatives/pov-nose.glb',bytes);manifest.cars.ferrari.pov.car.sha256=hash(bytes);save();},/binary prefix changed/);
  failure('Recovered source cannot omit cockpit lining',()=>{resetPin();const d=structuredClone(sourceDoc);d.nodes[0].name='missing_lining';sourceLedger(d,glb(d));save();},/required node/);
  failure('Override cannot conceal a changed source eye profile',()=>{resetPin();sourceLedger(sourceDoc,sourceBytes,{profile:{eye:[1,2,3]}});save();},/source profile changed/);
  failure('Unreviewed companion driver cannot change',()=>{resetPin();const d=structuredClone(driverDoc);d.asset.generator='third driver';sourceLedger(sourceDoc,sourceBytes,{driver:glb(d)});save();},/companion part changed/);
  failure('Four-skin driver contract is retained',()=>{resetPin();const d=structuredClone(driverDoc);d.skins.pop();sourceLedger(sourceDoc,sourceBytes,{driver:glb(d)});save();});
  failure('238-joint driver contract is retained',()=>{resetPin();const d=structuredClone(driverDoc);d.skins[0].joints.pop();sourceLedger(sourceDoc,sourceBytes,{driver:glb(d)});save();});
  failure('Driver rigid-wheel requirement is retained',()=>{resetPin();const d=structuredClone(driverDoc);d.nodes[242].name='missing_wheel';sourceLedger(sourceDoc,sourceBytes,{driver:glb(d)});save();},/rigid wheel/);
  failure('Nested input traversal is rejected',()=>{resetPin();manifest.cars.ferrari.pov.car.localDerivative.inputs=[{file:'../outside.json',sha256:'0'.repeat(64)}];save();},/must remain inside its root/);
  failure('Nested input list is bounded',()=>{resetPin();manifest.cars.ferrari.pov.car.localDerivative.inputs=Array.from({length:33},()=>pinned.localDerivative.inputs[0]);save();},/bounded list/);
  resetPin();prepareF1Package(root);prepareF1Package(root,{check:true});pass('Recovered valid state remains deterministic after all rejection fixtures');
  console.log('F1 POV overrides PASS '+JSON.stringify(checks));
}finally{const resolved=path.resolve(root);assert(resolved.startsWith(path.resolve(base)+path.sep));assert(path.basename(resolved).startsWith('pov-package-fixture-'));fs.rmSync(resolved,{recursive:true,force:true});}
