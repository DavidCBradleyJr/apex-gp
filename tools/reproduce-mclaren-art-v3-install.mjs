// Replay only the frozen 84fe -> 50cd image substitution; never rewrite it.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(import.meta.dirname,'..'),dir='assets/f1-2026/mclaren-nose-refinement/artwork-v3-candidate';
const source=dir+'/source/mclaren-84fe-immutable.glb',sourceSha='84fe3458c1982882c1eaf19b742f4dbbeb293d6480ab6f182ad53f8063bd43ba';
const target=dir+'/mcl40-artwork-v3-candidate.glb',targetSha='50cdd1c7872fb4110ac66737522f4a287872f6ef296b1b851dc211e0e90227c2';
const recipe=dir+'/prepare.mjs',recipeSha='34121cf9f650e2b1625cd9016ed5f48e3245988da908e260216658bd041566b8';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),absolute=p=>path.resolve(root,p);
export async function reproduceMcLarenArtV3(){
 const read=fs.readFileSync,write=fs.writeFileSync,log=console.log,inputs=new Map(),outputs=[];
 const record=(file,bytes)=>{const relative=path.relative(root,file).replaceAll('\\','/');assert(relative&&!relative.startsWith('../')&&!path.isAbsolute(relative));inputs.set(relative,{file:relative,sha256:sha(bytes)});};
 for(const[file,pin]of [[source,sourceSha],[target,targetSha],[recipe,recipeSha]])assert.equal(sha(read(absolute(file))),pin,file);
 record(absolute(recipe),read(absolute(recipe)));
 try{
  console.log=()=>{};
  fs.readFileSync=(file,...options)=>{const resolved=path.resolve(file instanceof URL?fileURLToPath(file):String(file)),bytes=read(resolved);record(resolved,bytes);return options.length?read(resolved,...options):bytes;};
  fs.writeFileSync=(file,data)=>{
   const resolved=path.resolve(String(file)),relative=path.relative(absolute(dir),resolved);
   assert(relative&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative),'Unexpected artwork output');
   const bytes=Buffer.from(data);assert(bytes.equals(read(resolved)),'Frozen artwork output differs: '+relative);
   outputs.push({file:path.relative(root,resolved).replaceAll('\\','/'),sha256:sha(bytes),bytes:bytes.length});
  };
  await import(pathToFileURL(absolute(recipe)).href);
 }finally{fs.readFileSync=read;fs.writeFileSync=write;console.log=log;}
 assert.equal(outputs.length,2);assert.equal(outputs.filter(p=>p.file===target&&p.sha256===targetSha).length,1);
 return{status:'PASS frozen artwork producer replay; all writes intercepted',source:{file:source,sha256:sourceSha},target:{file:target,sha256:targetSha},recipe:{file:recipe,sha256:recipeSha},inputs:[...inputs.values()],comparedOutputs:outputs,scope:'Exact 84fe to50cd PNG append/image redirect only; no live source reads or guard patching.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const report=await reproduceMcLarenArtV3();
 if(process.argv.includes('--record'))fs.writeFileSync(absolute('assets/f1-2026/mclaren-nose-refinement/artwork-v3-installation/reproduction.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,inputs:report.inputs.length,outputs:report.comparedOutputs.length,target:targetSha}));
}
