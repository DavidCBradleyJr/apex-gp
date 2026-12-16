// Fixed reviewed Cadillac source/paint/decal scope, plus exact current copies.
import fs from 'node:fs';import assert from 'node:assert/strict';import {execFileSync}from'node:child_process';import vm from'node:vm';
import{load,sha}from'../assets/f1-2026/wheel-assembly-study/glb.mjs';import{dir,root,sourceSha,targetSha,verifyManifest,createManifest}from'../assets/f1-2026/cadillac-livery-installation/contract.mjs';
import{validatePaintSupportDeclaration}from'../tools/lib/f1-paint-supports.mjs';
import {nextModel, previousFile, read, declaration} from '../assets/f1-2026/cadillac-nose-installation/contract.mjs';
const staged=process.argv.includes('--staged'),manifest=JSON.parse(fs.readFileSync(staged?dir+'/package-manifest-staged.json':root+'/assets/f1-2026/package-manifest.json'));
const installedSuccessor=!staged&&manifest.cars.cadillac.sha256===nextModel;
if(staged)verifyManifest(manifest);else if(installedSuccessor){
 const current=manifest.cars.cadillac;
 assert.equal(current.localDerivative.sourceSha256,targetSha);
 assert.equal(current.localDerivative.sourceFile,previousFile.slice('assets/f1-2026/'.length));
 assert.equal(sha(read(previousFile)),targetSha);
 assert.deepEqual(current.paintSupports,declaration);
}else{
 const current=structuredClone(manifest.cars.cadillac),paint=current.paintSupports;delete current.paintSupports;
 assert.deepEqual(current,createManifest().cars.cadillac,'Exact reviewed Cadillac artifact/recipe scope remains installed');
 if(paint!==undefined)assert.deepEqual(validatePaintSupportDeclaration(paint,targetSha),{schema:1,policy:'paint-support-ghost-v1',modelSha256:targetSha,nodes:['cadillac_right_official_crest_decal','cadillac_right_twg_official_path_decal']});
}
const before=load(dir+'/source/cadillac-before-livery.glb'),after=load(dir+'/models/cadillac-launch-livery-reviewed.glb');assert.equal(sha(before.bytes),sourceSha);assert.equal(sha(after.bytes),targetSha);assert(after.bin.subarray(0,before.bin.length).equals(before.bin));
for(const key of ['materials','images','textures','samplers','accessors','bufferViews'])assert.deepEqual(after.doc[key].slice(0,before.doc[key].length),before.doc[key],key+' source descriptor prefix');
for(let i=1;i<=4;i++)assert.deepEqual(after.doc.meshes[i],before.doc.meshes[i]);assert.equal(after.doc.meshes.length,7);
const body=after.doc.meshes[0].primitives[0],P=after.values(body.attributes.POSITION),C=after.values(body.attributes.COLOR_0),I=after.values(body.indices).flat();assert.equal(I.length/3,37520);assert.equal(I.length/3-before.doc.accessors[before.doc.meshes[0].primitives[0].indices].count/3,210);
let negative=0,floor=0;for(let i=0;i<I.length;i+=3){const ids=I.slice(i,i+3),dark=ids.some(i=>C[i][0]!==1);if(dark&&ids.some(i=>P[i][2]<0))negative++;if(dark&&ids.some(i=>P[i][1]<=.19))floor++;}assert.equal(negative,0);assert.equal(floor,0);
const decals=after.doc.nodes.filter(n=>/cadillac_right_.*decal/.test(n.name||''));assert.equal(decals.length,2);for(const node of decals){assert.equal(node.extras.carBody,true);const p=after.doc.meshes[node.mesh].primitives[0];assert(after.values(p.attributes.POSITION).every(v=>v[2]>0&&v[1]>.19));assert.equal(after.doc.materials[p.material].alphaMode,'BLEND');}
for(const file of ['verify-centre-split.mjs','verify-final.mjs','verify-source-layers.mjs'])execFileSync(process.execPath,[root+'/assets/f1-2026/cadillac-launch-livery-study/'+file,'--check'],{cwd:root,maxBuffer:2e6});
if(!staged&&!installedSuccessor){const context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js'}}};vm.runInNewContext(fs.readFileSync(root+'/vendor/f1-cars.js','utf8'),context);const entry=context.window.APEX_TEAM_CARS.cadillac;for(const key of Object.keys(manifest.cars.cadillac))assert.equal(JSON.stringify(entry[key]),JSON.stringify(manifest.cars.cadillac[key]));assert.equal(entry.url,'http://127.0.0.1/vendor/f1-models/cadillac.glb?v='+targetSha.slice(0,12));for(const base of ['vendor','docs/vendor','design/project/vendor']){assert(fs.readFileSync(root+'/'+base+'/f1-models/cadillac.glb').equals(after.bytes));assert(fs.readFileSync(root+'/'+base+'/f1-cars.js').equals(fs.readFileSync(root+'/vendor/f1-cars.js')))}}
console.log(JSON.stringify({status:'PASS dedicated Cadillac reviewed source/surface/paint/decal gate',mode:staged?'staged':'installed',sourceSha256:sourceSha,targetSha256:targetSha,splitSourceFaces:105,extraBodyTriangles:210,darkNegativeTriangles:negative,darkFloorTriangles:floor,decals:2,meshes:7,triangles:50850,scope:'Exact bounded launch-livery correction, not complete car accuracy or actual-game BLEND acceptance'}));
