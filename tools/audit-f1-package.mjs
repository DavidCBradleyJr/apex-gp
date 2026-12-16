// Read-only mesh measurement of preserved runtime files; no realism verdict is inferred.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {projectRoot as root} from './prepare-f1-package.mjs';
const require=createRequire(import.meta.url),T=require('../vendor/three.min.js');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/f1-2026/package-manifest.json')));
const report={scope:'Vertex measurements and runtime structure. Each position accessor counts once per placed node, including when primitives share it.',coordinates:'glTF metres: +X forward, +Y up, +Z left',teams:[]};
for(const [id,entry] of Object.entries(manifest.cars)) {
  const data=fs.readFileSync(path.join(root,'vendor/f1-models',entry.file));
  const sha256=crypto.createHash('sha256').update(data).digest('hex');assert.equal(sha256,entry.sha256);
  const size=data.readUInt32LE(12),doc=JSON.parse(data.toString('utf8',20,20+size));
  const binaryOffset=20+size+8,bounds=new T.Box3(),p=new T.Vector3();let vertices=0;
  function walk(index,parent) {
    const node=doc.nodes[index],local=new T.Matrix4();
    if(node.matrix)local.fromArray(node.matrix);else local.compose(new T.Vector3(...(node.translation||[0,0,0])),new T.Quaternion(...(node.rotation||[0,0,0,1])),new T.Vector3(...(node.scale||[1,1,1])));
    const world=new T.Matrix4().multiplyMatrices(parent,local);
    const primitives=node.mesh===undefined?[]:doc.meshes[node.mesh].primitives;
    const positions=new Set(primitives.map(primitive=>primitive.attributes.POSITION));
    for(const accessor of positions) {
      const a=doc.accessors[accessor],view=doc.bufferViews[a.bufferView];assert.equal(a.type,'VEC3');assert.equal(a.componentType,5126);
      const start=binaryOffset+(view.byteOffset||0)+(a.byteOffset||0),stride=view.byteStride||12;
      for(let i=0;i<a.count;i++){const o=start+i*stride;p.set(data.readFloatLE(o),data.readFloatLE(o+4),data.readFloatLE(o+8)).applyMatrix4(world);assert(p.toArray().every(Number.isFinite));bounds.expandByPoint(p);vertices++;}
    }
    for(const child of node.children||[])walk(child,world);
  }
  for(const n of doc.scenes[doc.scene||0].nodes)walk(n,new T.Matrix4());
  const dims=bounds.getSize(new T.Vector3()).toArray(),w=entry.wheels;
  report.teams.push({id,sha256,triangles:entry.triangles,vertices,dimensions_m:{length:dims[0],height:dims[1],width:dims[2]},wheelbase_m:(w[0].position[0]+w[1].position[0]-w[2].position[0]-w[3].position[0])/2,front_track_m:Math.abs(w[0].position[2]-w[1].position[2]),rear_track_m:Math.abs(w[2].position[2]-w[3].position[2]),meshes:doc.meshes.length,render_primitives:doc.meshes.reduce((n,mesh)=>n+mesh.primitives.length,0),animations:doc.animations?.length||0,skins:doc.skins?.length||0,morph_targets:doc.meshes.reduce((n,m)=>n+m.primitives.reduce((n,p)=>n+(p.targets?.length||0),0),0),movable_nodes:doc.nodes.filter(n=>n.extras?.wheel!==undefined).map(n=>n.name),dedicated_pov:!!(entry.pov||entry.fittedCockpit)});
}
const destination=path.join(root,'assets/f1-2026/evidence/runtime-structure.json');fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report.teams.map(t=>({id:t.id,...t.dimensions_m,wheelbase:t.wheelbase_m})),null,2));
