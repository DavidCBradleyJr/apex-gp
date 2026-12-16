// Fixed source/artifact scope plus staged or current installed metadata. No writes.
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import vm from 'node:vm';import {execFileSync} from 'node:child_process';
import {load} from '../assets/f1-2026/audi-rings-livery-study/source/helpers/glb.mjs';import {decodeRgba8Png} from '../assets/f1-2026/audi-rings-livery-study/source/helpers/png-rgba.mjs';
import {prepareF1Package} from '../tools/prepare-f1-package.mjs';import {dir,root,study,sourceSha,targetSha,sourceFile,targetFile,sha,protectedState} from '../assets/f1-2026/audi-rings-installation/contract.mjs';
import {baselineManifest as cache14Manifest, carryAudiHistoricalInputs, audiHistoricalInputs, baseManifestSha, nextModel as cadillacNoseModel} from '../assets/f1-2026/cadillac-nose-installation/contract.mjs';
const revolutSuccessor='ef757ab1c1b7a35c1d584d794f4cffcfd5e03f82ffc8d898fa2ca1ee0bf895a6';
const bpSuccessor='e17d36023f97f064a533a4814386fa75938e0f3c722b1f57876116a85d34c93c';
function atlasDelta(before,after,image){
 const view=before.doc.images[1].bufferView,restored=structuredClone(after.doc);
 restored.bufferViews[view]=before.doc.bufferViews[view];
 restored.buffers[0]=before.doc.buffers[0];
 assert.deepEqual(restored,before.doc,'Only the opaque body atlas view may change');
 for(const index of [0,2])assert(image(after,index).equals(image(before,index)));
 const original=decodeRgba8Png(image(before,1)),result=decodeRgba8Png(image(after,1));
 assert.deepEqual([original.width,original.height,result.width,result.height],[2048,2048,2048,2048]);
 const changed=new Set();
 for(let i=0;i<result.pixels.length;i+=4){
  assert.equal(result.pixels[i+3],original.pixels[i+3]);
  if(result.pixels.readUInt32LE(i)!==original.pixels.readUInt32LE(i))changed.add(i/4);
 }
 return changed;
}
export function verifyAudiRings({mode='installed'}={}){
 assert(['candidate','staged','installed'].includes(mode));const protectedBefore=protectedState(),before=load(root+'/assets/f1-2026/'+sourceFile),after=load(root+'/assets/f1-2026/'+targetFile);assert.equal(sha(before.bytes),sourceSha);assert.equal(sha(after.bytes),targetSha);assert.equal(before.bytes.length,2200972);assert.equal(after.bytes.length,5112796);assert(after.bin.subarray(0,before.bin.length).equals(before.bin));assert.equal(before.bin.length,2195376);assert.equal(after.doc.meshes.length,7);assert.equal(after.doc.meshes.reduce((n,m)=>n+m.primitives.reduce((n,p)=>n+after.doc.accessors[p.indices].count/3,0),0),47901);
 for(const key of['materials','images','textures','samplers','accessors','bufferViews'])assert.deepEqual(after.doc[key].slice(0,before.doc[key].length),before.doc[key],key+' original descriptor prefix');
 assert.equal(after.doc.nodes.length,before.doc.nodes.length+2);const rootName='Audi_R26_PROTOTYPE';assert.deepEqual(after.doc.nodes.find(n=>n.name===rootName).children,[...before.doc.nodes.find(n=>n.name===rootName).children,before.doc.nodes.length,before.doc.nodes.length+1]);
 const normalized=structuredClone(after.doc);normalized.meshes[0].primitives[0].material=0;for(const key of['materials','images','textures','samplers','accessors','bufferViews','meshes','nodes'])normalized[key]=normalized[key].slice(0,before.doc[key].length);normalized.nodes.find(n=>n.name===rootName).children=before.doc.nodes.find(n=>n.name===rootName).children;normalized.buffers[0].byteLength=before.doc.buffers[0].byteLength;assert.deepEqual(normalized,before.doc,'Only declared appendages and body-material binding differ');
 for(let i=1;i<5;i++){assert.deepEqual(after.doc.meshes[i],before.doc.meshes[i]);assert.equal(after.doc.meshes[i].primitives[0].material,0);}assert.equal(after.doc.meshes[0].primitives[0].material,1);const body=structuredClone(after.doc.materials[1]);body.name=before.doc.materials[0].name;body.pbrMetallicRoughness.baseColorTexture.index=0;assert.deepEqual(body,before.doc.materials[0]);
 const image=(model,index)=>{const i=model.doc.images[index],v=model.doc.bufferViews[i.bufferView];return model.bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);};assert(image(after,0).equals(image(before,0)));assert(image(after,1).equals(fs.readFileSync(root+'/'+study+'/artwork/audi-upper-ring-local-clean-albedo.png')));assert(image(after,2).equals(fs.readFileSync(root+'/'+study+'/artwork/audi-rings-orange-padded.png')));
 const original=decodeRgba8Png(fs.readFileSync(root+'/'+study+'/source/source-atlas-decoded.png')),clean=decodeRgba8Png(image(after,1)),scope=JSON.parse(fs.readFileSync(root+'/'+study+'/pilot-report.json'));let changed=0,alphaChanges=0;const actual=[];for(let i=0;i<original.pixels.length;i+=4){if(original.pixels[i+3]!==clean.pixels[i+3])alphaChanges++;if([0,1,2].some(k=>original.pixels[i+k]!==clean.pixels[i+k])){changed++;actual.push(i/4);}}assert.equal(changed,1467);assert.equal(alphaChanges,0);assert.deepEqual(actual,scope.cleanup.changedPixelIds);
 const names=['audi_upper_cover_rings_left','audi_upper_cover_rings_right'];for(const name of names){const n=after.doc.nodes.find(n=>n.name===name);assert.equal(n.extras.carBody,true);const p=after.doc.meshes[n.mesh].primitives[0],m=after.doc.materials[p.material];assert.equal(p.material,2);assert.equal(m.alphaMode,'BLEND');assert.equal(after.doc.textures[m.pbrMetallicRoughness.baseColorTexture.index].source,2);}assert.equal(after.doc.textures[after.doc.materials[1].pbrMetallicRoughness.baseColorTexture.index].source,1);
 const master=fs.readFileSync(root+'/'+study+'/artwork/Partner_Audi.svg','utf8'),wrapper=fs.readFileSync(root+'/'+study+'/artwork/audi-rings-orange-wrapper.svg','utf8');assert.equal(master.match(/<path[^>]*id="Audi_Rings"[^>]*d="([^"]+)"/)[1],wrapper.match(/<path[^>]*d="([^"]+)"/)[1]);
 const replay=execFileSync(process.execPath,[dir+'/reproduce-model.mjs'],{cwd:root,encoding:'utf8',maxBuffer:2e6});assert(replay.includes('PASS Audi source/official-rings recipe and frozen scope'));
 let stagedCatalogSha256,installedSha256,interceptedWrites=0;
 if (mode === 'staged') {
  // Replay the original cache14 inputs from its frozen snapshots.
  const stagedBytes = fs.readFileSync(dir + '/package-manifest-staged.json');
  assert.equal(sha(stagedBytes), baseManifestSha);
  const manifest = JSON.parse(stagedBytes);
  const currentManifest = path.resolve(root, 'assets/f1-2026/package-manifest.json');
  const outputDir = path.resolve(root, 'vendor/f1-models');
  const read = fs.readFileSync, write = fs.writeFileSync, mkdir = fs.mkdirSync;
  const aliases = new Map([...audiHistoricalInputs].map(([file, snapshot]) =>
   [path.resolve(root, file), path.resolve(root, snapshot)]));
  let catalog;
  try {
   fs.readFileSync = (file, ...args) => {
    const absolute = path.resolve(String(file));
    if (absolute !== currentManifest) return read(aliases.get(absolute) ?? file, ...args);
    const encoding = typeof args[0] === 'string' ? args[0] : args[0]?.encoding;
    return encoding ? stagedBytes.toString(encoding) : stagedBytes;
   };
   fs.mkdirSync = file => { assert.equal(path.resolve(String(file)), outputDir); assert(fs.existsSync(file)); };
   fs.writeFileSync = (file, data) => {
    const destination = path.resolve(String(file));
    const bytes = Buffer.from(data);
    if (destination === path.resolve(root, 'vendor/f1-cars.js')) catalog = bytes;
    else {
     assert.equal(path.dirname(destination), outputDir);
     const name = path.basename(destination);
     const expected = name === 'audi.glb' ? after.bytes : name === 'cadillac.glb'
       ? read(path.join(root, 'assets/f1-2026', manifest.cars.cadillac.localDerivative.file)) : read(destination);
     assert(bytes.equals(expected), 'Unexpected replay model bytes: ' + name);
    }
    interceptedWrites++;
   };
   const result = prepareF1Package(root);
   assert.equal(result.files, 13);
   assert.equal(result.bytes, 82218840);
  } finally { fs.readFileSync = read; fs.writeFileSync = write; fs.mkdirSync = mkdir; }
  assert(catalog);
  stagedCatalogSha256 = sha(catalog);
  assert.equal(stagedCatalogSha256, '039cd7f454a88b5e5828b15515b1a1630e7c2c98e193862cbcb12401ae26f0bd');
 }else if(mode==='installed'){
  const manifest=JSON.parse(fs.readFileSync(root+'/assets/f1-2026/package-manifest.json'));
  const audi=manifest.cars.audi;
  let installed=after;
  if([revolutSuccessor,bpSuccessor].includes(audi.sha256)){
   const bp=audi.sha256===bpSuccessor;
   const release=bp?'cache27-audi-bp-installation':'cache25-audi-revolut-installation';
   const stage=JSON.parse(fs.readFileSync(root+'/assets/f1-2026/'+release+'/package-manifest-staged.json'));
   const {fittedCockpit,...exterior}=audi;
   assert.deepEqual(exterior,stage.cars.audi,'Exact Audi successor exterior declaration');
   if(fittedCockpit)assert.equal(fittedCockpit.exteriorSha256,exterior.sha256);
   assert.deepEqual(audi.paintSupports,{...cache14Manifest().cars.audi.paintSupports,modelSha256:audi.sha256});
   installed=load(root+'/assets/f1-2026/'+audi.localDerivative.file);
   assert.equal(sha(installed.bytes),audi.sha256);
   const revolut=bp?load(root+'/assets/f1-2026/'+audi.localDerivative.sourceFile):installed;
   assert.equal(sha(revolut.bytes),revolutSuccessor);
   assert(revolut.bin.subarray(0,after.bin.length).equals(after.bin));
   const revolutPixels=atlasDelta(after,revolut,image);
   assert.equal(revolutPixels.size,11_415);
   if(bp){
    const start=revolut.doc.bufferViews[revolut.doc.images[1].bufferView].byteOffset;
    assert.equal(start,5_104_212);
    assert(installed.bin.subarray(0,start).equals(revolut.bin.subarray(0,start)));
    const bpPixels=atlasDelta(revolut,installed,image);
    assert.equal(bpPixels.size,6069);
    for(const pixel of bpPixels)assert(!revolutPixels.has(pixel),'BP overwrote a reviewed Revolut pixel');
   }
  } else if (manifest.cars.cadillac.sha256 === cadillacNoseModel) {
   const expected=cache14Manifest();
   assert.deepEqual(manifest.cars.audi,carryAudiHistoricalInputs(expected.cars.audi),'Exact Audi model, declaration and byte-identical historical input paths');
  } else {
   assert.deepEqual(manifest.cars.audi, cache14Manifest().cars.audi, 'Exact installed Audi entry from cache14');
   for (const id of ['mclaren','ferrari','redbull','cadillac']) assert.deepEqual(manifest.cars[id].paintSupports, cache14Manifest().cars[id].paintSupports);
  }
  installedSha256=sha(installed.bytes);
  assert.equal(installedSha256,audi.sha256);
  const catalog=fs.readFileSync(root+'/vendor/f1-cars.js'),context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js'}}};vm.runInNewContext(catalog.toString(),context);const entry=context.window.APEX_TEAM_CARS.audi;
  if(audi.fittedCockpit){
   const {part}=audi.fittedCockpit;
   assert.equal(entry.fittedCockpit.part.url,'http://127.0.0.1/vendor/f1-models/'+part.file+'?v='+part.sha256.slice(0,12));
   delete entry.fittedCockpit.part.url;
   for(const base of ['vendor','docs/vendor','design/project/vendor']){
    assert.equal(sha(fs.readFileSync(root+'/'+base+'/f1-models/'+part.file)),part.sha256);
   }
  }
  for(const key of Object.keys(audi))assert.equal(JSON.stringify(entry[key]),JSON.stringify(audi[key]),'Current Audi catalog '+key);assert.equal(entry.url,'http://127.0.0.1/vendor/f1-models/audi.glb?v='+installedSha256.slice(0,12));for(const base of['vendor','docs/vendor','design/project/vendor']){assert(fs.readFileSync(root+'/'+base+'/f1-models/audi.glb').equals(installed.bytes));assert(fs.readFileSync(root+'/'+base+'/f1-cars.js').equals(catalog));}
 }
 assert.deepEqual(protectedState(),protectedBefore,'Read-only asset test changed installed files');return{status:'PASS dedicated Audi source/body-material/official-rings/pixel/UV scope',mode,sourceSha256:sourceSha,targetSha256:targetSha,...(installedSha256?{installedSha256}:{}),sourceBinPrefixBytes:2195376,meshes:7,triangles:47901,changedRgbTexels:1467,alphaChanges,bilinearUnrelatedOwners:0,frozenProducerWritesIntercepted:3,builderWritesIntercepted:interceptedWrites,...(stagedCatalogSha256?{stagedCatalogSha256}:{}),expectedPackageBytes:82218840,duplicateGlbs:0,liveFilesChanged:0,scope:'Bounded ring correction and explicit metadata; actual-game/cache14/full-car acceptance remain separate'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(import.meta.filename))console.log(JSON.stringify(verifyAudiRings({mode:process.argv.includes('--candidate')?'candidate':process.argv.includes('--staged')?'staged':'installed'})));
