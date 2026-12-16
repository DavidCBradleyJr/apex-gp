// Replay the frozen reviewed McLaren producer without replacing any output.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
const project=path.resolve(import.meta.dirname,'..');
const directory='assets/f1-2026/mclaren-nose-refinement/sensor-nose-v1';
const recipe='tools/prepare-mclaren-sensor-nose.mjs';
const recipeSha='9796e57c63799b094c6fc1118ccbfddc0d8dd0538fa419221749c0520017d52a';
const source=directory+'/source/mclaren-original.glb';
const sourceSha='cc360e4eabb18eb15a30ad115f70c190eb4c66dcc3a9c41484ccdebe4600ebb8';
const target=directory+'/mcl40-sensor-nose-pilot.glb';
const targetSha='84fe3458c1982882c1eaf19b742f4dbbeb293d6480ab6f182ad53f8063bd43ba';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const absolute=file=>path.resolve(project,file);
const native=file=>file instanceof URL?fileURLToPath(file):Buffer.isBuffer(file)?file.toString():String(file);

export async function reproduceMcLarenSensor(){
 const read=fs.readFileSync,write=fs.writeFileSync,mkdir=fs.mkdirSync,log=console.log;
 const inputs=new Map(),outputs=[],logs=[];
 const record=(file,bytes)=>{const relative=path.relative(project,file).replaceAll('\\','/');assert(!relative.startsWith('../')&&!path.isAbsolute(relative),'Recipe read outside project');inputs.set(relative,{file:relative,sha256:sha(bytes)});};
 for(const [file,pin] of [[source,sourceSha],[recipe,recipeSha],[target,targetSha]])assert.equal(sha(read(absolute(file))),pin,file);
 for(const file of [recipe,'tools/lib/project-mclaren-sensor-study.mjs'])record(absolute(file),read(absolute(file)));
 try{
  console.log=(...args)=>logs.push(args.map(String).join(' '));
  fs.readFileSync=(file,...options)=>{const resolved=path.resolve(native(file)),bytes=read(resolved);record(resolved,bytes);return options.length?read(resolved,...options):bytes;};
  fs.writeFileSync=(file,data)=>{
   const resolved=path.resolve(native(file)),relative=path.relative(absolute(directory),resolved);
   assert(relative&&!relative.startsWith('..'+path.sep)&&!path.isAbsolute(relative),'Unexpected producer output');
   const bytes=Buffer.from(data);assert(bytes.equals(read(resolved)),'Frozen output mismatch: '+relative);
   outputs.push({file:path.relative(project,resolved).replaceAll('\\','/'),sha256:sha(bytes),bytes:bytes.length});
  };
  fs.mkdirSync=file=>{assert(fs.statSync(file).isDirectory(),'Replay uses existing directories only');};
  await import(pathToFileURL(absolute(recipe)).href);
 }finally{fs.readFileSync=read;fs.writeFileSync=write;fs.mkdirSync=mkdir;console.log=log;}
 assert.equal(outputs.filter(o=>o.file===target&&o.sha256===targetSha).length,1);
 const generated=new Set(outputs.map(o=>o.file));
 return {status:'PASS frozen McLaren producer replay; all writes intercepted',source:{file:source,sha256:sourceSha},target:{file:target,sha256:targetSha},recipe:{file:recipe,sha256:recipeSha},inputs:[...inputs.values()].filter(p=>!generated.has(p.file)),comparedOutputs:outputs,capturedLogs:logs.length,scope:'Producer uses the preserved cc360 source directly; no live-model read redirection, historical guard patch or frozen artifact write.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const result=await reproduceMcLarenSensor();
 if(process.argv.includes('--record'))fs.writeFileSync(absolute(directory+'/installation/reproduction.json'),JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({status:result.status,inputs:result.inputs.length,outputs:result.comparedOutputs.length,target:result.target.sha256}));
}
