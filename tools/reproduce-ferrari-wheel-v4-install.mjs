// Replay the frozen, reviewed recipe using its preserved original driver.
// All candidate writes are compared in memory; frozen artifacts are never replaced.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
const project=path.resolve(import.meta.dirname,'..');
const directory='assets/f1-2026/wheel-refinement/geometry-pilot/v4';
const installation=directory+'/installation';
const source=installation+'/source/ferrari-driver-44cc-immutable.glb';
const recipe='tools/prepare-ferrari-wheel-v4.mjs';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const sourceSha='44cc20a10643a9effe1f2d3395294a7e0e3862bc1166c6ed947d70f4c5c89b1e';
const targetSha='8ae51049b2710ad1eb41bc7a4c5dca3b880573a701650dd88fa98113d9c66d70';
const recipeSha='22968f759c7ccb84db19b819d07849d9e80b17d7abb99bc24eccbad2a1c9d4ad';
const absolute=file=>path.resolve(project,file);
const nativePath=file=>file instanceof URL?fileURLToPath(file):Buffer.isBuffer(file)?file.toString():String(file);
export async function reproduceWheelV4({verifySelectors=true}={}){
 const originalRead=fs.readFileSync,originalWrite=fs.writeFileSync,originalMkdir=fs.mkdirSync,originalLog=console.log,args=[...process.argv],inputs=new Map(),writes=[],logs=[];let generatingInputs;
 const read=file=>originalRead(absolute(file));
 assert.equal(sha(read(source)),sourceSha);assert.equal(sha(read(recipe)),recipeSha);
 assert.equal(sha(read(directory+'/ferrari-driver-geometry-pilot.glb')),targetSha);
 const record=(file,bytes)=>{const relative=path.relative(project,file).replaceAll('\\','/');if(!relative.startsWith('../')&&!path.isAbsolute(relative))inputs.set(relative,{file:relative,sha256:sha(bytes)});};
 for(const file of [source,recipe,directory+'/selector-geometry.mjs','vendor/three.min.js'])record(absolute(file),read(file));
 try{
  console.log=(...items)=>logs.push(items.map(v=>String(v)).join(' '));
  fs.readFileSync=(file,...options)=>{
   const requested=path.resolve(nativePath(file));
   const resolved=requested.toLowerCase()===absolute('vendor/f1-models/ferrari-pov-driver.glb').toLowerCase()?absolute(source):requested;
   const bytes=originalRead(resolved);record(resolved,bytes);
   return options.length?originalRead(resolved,...options):bytes;
  };
  fs.writeFileSync=(file,data)=>{
   const resolved=path.resolve(nativePath(file)),relative=path.relative(absolute(directory),resolved);
   assert(relative&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative),'Unexpected frozen-recipe output');
   const actual=Buffer.from(data),expected=originalRead(resolved);assert(actual.equals(expected),'Frozen output reproduction mismatch: '+relative);
   writes.push({file:path.relative(project,resolved).replaceAll('\\','/'),sha256:sha(actual),bytes:actual.length});
  };
  fs.mkdirSync=file=>{assert(fs.statSync(file).isDirectory(),'Recipe may use existing directories only');};
  await import(pathToFileURL(absolute(recipe)).href);
  assert.equal(writes.filter(w=>w.file.endsWith('ferrari-driver-geometry-pilot.glb')).length,1);
  assert.equal(writes.find(w=>w.file.endsWith('ferrari-driver-geometry-pilot.glb')).sha256,targetSha);
  generatingInputs=[...inputs.values()];
  if(verifySelectors)await import(pathToFileURL(absolute(directory+'/verify-selectors.mjs')).href);
 }finally{
  fs.readFileSync=originalRead;fs.writeFileSync=originalWrite;fs.mkdirSync=originalMkdir;console.log=originalLog;process.argv.splice(0,process.argv.length,...args);
 }
 // Verification-only reads do not become generating inputs. The frozen output
 // is pinned separately as the derivative target, not used to synthesize itself.
 const generated=new Set(writes.map(w=>w.file));
 const directInputs=generatingInputs.filter(p=>!generated.has(p.file));
 for(const file of [directory+'/verify-selectors.mjs',directory+'/frozen-previous-pilots.json'])directInputs.push({file,sha256:sha(originalRead(absolute(file)))});
 return {status:'PASS frozen recipe replay and exported selector gate; all writes intercepted',source:{file:source,sha256:sourceSha},targetSha256:targetSha,recipe:{file:recipe,sha256:recipeSha},inputs:directInputs,verificationOnlyInputs:[...inputs.values()].filter(p=>!directInputs.some(q=>q.file===p.file)&&!generated.has(p.file)),comparedOutputs:writes,capturedLogCount:logs.length,originalDriverReadRedirect:'Only historical vendor driver reads use the explicitly preserved44cc source; live runtime and frozen recipe bytes remain unchanged.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const result=await reproduceWheelV4();
 if(process.argv.includes('--record'))fs.writeFileSync(absolute(installation+'/reproduction.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({status:result.status,inputCount:result.inputs.length,comparedOutputs:result.comparedOutputs.length,target:result.targetSha256}));
}
