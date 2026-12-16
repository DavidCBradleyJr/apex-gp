// Installed v3 material-only preservation. No renderer or asset modifications.
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {reviewedFerrariCowlPaint} from '../tools/lib/f1-reviewed-ferrari-cowl.mjs';
import {reviewedMclarenFrontAero} from '../tools/lib/f1-reviewed-mclaren-front-aero.mjs';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function load(file){const bytes=fs.readFileSync(file),n=bytes.readUInt32LE(12);return{bytes,doc:JSON.parse(bytes.toString('utf8',20,20+n)),bin:bytes.subarray(28+n,28+n+bytes.readUInt32LE(20+n))};}
const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
const expected={ferrari:'11a79dcd07eb97dc68e798d7d47676a5d27e52c3b087390f153b5c664148cd21',mclaren:'cc360e4eabb18eb15a30ad115f70c190eb4c66dcc3a9c41484ccdebe4600ebb8'};
const geometry=d=>d.meshes.map(m=>({...m,primitives:m.primitives.map(({material,...p})=>p)}));
for(const team of Object.keys(expected)){
 const r=JSON.parse(fs.readFileSync('assets/f1-2026/evidence/material-pilot/'+team+'/report.json'));
 assert.equal(r.version,'v3-baseline-paint');assert.equal(r.outputSha256,expected[team]);
 const before=load(r.source),installed=load('vendor/f1-models/'+team+'.glb');let after=installed;
 if(team==='ferrari'){
   // Only the independently verified single appended nose layer may follow v3.
   execFileSync(process.execPath,['test/ferrari-nose-test.mjs'],{stdio:'pipe'});
   after=load('assets/f1-2026/material-sources/ferrari-material-v3-11a79dcd07eb.glb');
   assert(installed.bin.subarray(0,after.bin.length).equals(after.bin));
   const keys=['materials','accessors','images','textures','samplers'];
   // The invoked nose check verifies the full exact successor chain, including any reviewed reindex.
   if(!reviewedFerrariCowlPaint(manifest)?.exterior.frontWing)keys.unshift('meshes');
   for(const key of keys)assert.deepEqual(installed.doc[key].slice(0,after.doc[key].length),after.doc[key]);
 }
 if(team==='mclaren' && sha(installed.bytes)!==expected.mclaren){
   // Fixed 84fe geometry and its exact image-only 50cdd1c7 successor have
   // separate geometry/delta gates in the sensor test, with no circular child test;
   // material-v3 geometry assertions below still inspect its immutable cc base.
   if(reviewedMclarenFrontAero(manifest)){
     execFileSync(process.execPath,['test/mclaren-art-v3-test.mjs'],{stdio:'pipe'});
   }else if(sha(installed.bytes)==='39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a'){
     // The complete-wheel transition intentionally retopologizes body corners
     // and replaces wheel geometry. Its own exact DD9/mask gate covers that
     // scope; the immutable cc material baseline is still checked below.
     execFileSync(process.execPath,['assets/f1-2026/mclaren-wheel-installation/verify-model.mjs'],{stdio:'pipe'});
   }else execFileSync(process.execPath,['test/mclaren-sensor-nose-test.mjs'],{stdio:'pipe'});
   after=load('assets/f1-2026/mclaren-nose-refinement/sensor-nose-v1/source/mclaren-original.glb');
   assert(installed.bin.subarray(0,after.bin.length).equals(after.bin));
   for(const key of ['materials','accessors','images','textures','samplers'])assert.deepEqual(installed.doc[key].slice(0,after.doc[key].length),after.doc[key]);
 }
 assert.equal(sha(before.bytes),r.sourceSha256);assert.equal(sha(after.bytes),expected[team]);assert.equal(manifest.cars[team].sha256,sha(installed.bytes));
 assert(after.bin.subarray(0,before.bin.length).equals(before.bin),'Original geometry, indices, normals, UVs or albedo bytes changed');
 for(const key of ['accessors','nodes'])assert.deepEqual(after.doc[key],before.doc[key],team+' '+key);
 assert.deepEqual(geometry(after.doc),geometry(before.doc));
 for(const key of ['images','textures','samplers'])assert.deepEqual(after.doc[key].slice(0,before.doc[key].length),before.doc[key]);
 const body=after.doc.materials[0];assert.equal(body.pbrMetallicRoughness.roughnessFactor,before.doc.materials[0].pbrMetallicRoughness.roughnessFactor);assert(!body.extensions?.KHR_materials_clearcoat);
 assert.deepEqual(body.pbrMetallicRoughness.baseColorTexture,before.doc.materials[0].pbrMetallicRoughness.baseColorTexture);
 const texture=after.doc.textures[body.pbrMetallicRoughness.metallicRoughnessTexture.index],image=after.doc.images[texture.source],view=after.doc.bufferViews[image.bufferView];
 assert.equal(sha(after.bin.subarray(view.byteOffset,view.byteOffset+view.byteLength)),r.mask.sha256,'Numeric PBR mask differs from reviewed report');
 for(let i=1;i<before.doc.materials.length;i++)assert.deepEqual(after.doc.materials[i],before.doc.materials[i],'Existing halo material changed');
 for(const n of after.doc.nodes.filter(n=>n.name.startsWith('tyre_'))){const p=after.doc.meshes[n.mesh].primitives[0],m=after.doc.materials[p.material];assert.equal(m.pbrMetallicRoughness.roughnessFactor,1);assert(!m.extensions?.KHR_materials_clearcoat);assert.equal(m.pbrMetallicRoughness.metallicRoughnessTexture.index,body.pbrMetallicRoughness.metallicRoughnessTexture.index);}
 for(const dest of ['docs','design/project'])assert(fs.readFileSync(dest+'/vendor/f1-models/'+team+'.glb').equals(installed.bytes));
 for(const version of ['v1','v2']){const a=JSON.parse(fs.readFileSync('assets/f1-2026/evidence/material-pilot/'+team+'/'+version+'-archive.json'));for(const f of a.files)assert.equal(sha(fs.readFileSync(f.archived)),f.sha256,'Rejected archive changed');}
}
console.log('F1 materials PASS: immutable Ferrari/McLaren v3 fixtures retain source geometry/UV/albedo and exact baseline paint factor; installed reviewed nose successors, masks, wheel material bindings and rejected archives verified. Appearance acceptance remains scoped.');
