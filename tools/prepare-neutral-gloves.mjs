// Local, reversible correction of two raised dorsal badges in the preserved static grip.
// No Blender, network, source overwrite, texture painting, decimation or topology changes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sourcePath='assets/driver-pov/derived/driver-left-glove.glb';
const original=fs.readFileSync(path.join(root,sourcePath));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
assert.equal(sha(original),'875d8de19c30be6d6402be00d80f4c4435e92729bd5487860e12c457f2cf3c07','Preserved grip version differs; re-identify badges before processing');
const jsonLength=original.readUInt32LE(12),doc=JSON.parse(original.toString('utf8',20,20+jsonLength)),binaryOffset=28+jsonLength;
const primitive=doc.meshes[0].primitives[0];
function read(index){
 const a=doc.accessors[index],v=doc.bufferViews[a.bufferView],n={VEC3:3,VEC2:2,SCALAR:1}[a.type],bytes=a.componentType===5126?4:2;
 return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,k)=>{
  const offset=binaryOffset+(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||n*bytes)+k*bytes;
  return bytes===4?original.readFloatLE(offset):original.readUInt16LE(offset);
 }));
}
const positions=read(primitive.attributes.POSITION),normals=read(primitive.attributes.NORMAL),uvs=read(primitive.attributes.TEXCOORD_0),indices=read(primitive.indices).flat();
const before=positions.map(p=>p.slice()),beforeNormals=normals.map(p=>p.slice());
// Measured on the pinned source: orthographic view looking +X, 3900px/metre,
// screen=(375+Z*3900, 600-Y*3900). The masks surround the shield and Shell relief,
// include only the dorsal sheet (X < -12 mm), and exclude palms, fingers and cuff.
const patches=[
 {name:'dorsal-shield',pixels:[[414,218],[647,292],[609,426],[426,471],[396,352],[405,266]],center:[.065,.036]},
 {name:'dorsal-shell',pixels:[[315,422],[503,417],[536,500],[489,587],[424,610],[319,558],[300,486]],center:[.025,.010]},
].map(p=>({...p,polygon:p.pixels.map(([x,y])=>[(x-375)/3900,(600-y)/3900])}));
function inside(p,polygon){
 let hit=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j];
  if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
 }
 return hit;
}
function edgeDistance(p,polygon){
 let minimum=Infinity;
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],u=b.map((x,k)=>x-a[k]);
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*u[0]+(p[1]-a[1])*u[1])/(u[0]*u[0]+u[1]*u[1])));
  minimum=Math.min(minimum,Math.hypot(p[0]-a[0]-t*u[0],p[1]-a[1]-t*u[1]));
 }
 return minimum;
}
function solve(matrix){
 for(let i=0;i<6;i++){
  let pivot=i;for(let j=i+1;j<6;j++)if(Math.abs(matrix[j][i])>Math.abs(matrix[pivot][i]))pivot=j;
  [matrix[i],matrix[pivot]]=[matrix[pivot],matrix[i]];
  const divisor=matrix[i][i];assert(Math.abs(divisor)>1e-8,'Badge collar fit is singular');
  for(let k=i;k<=6;k++)matrix[i][k]/=divisor;
  for(let j=0;j<6;j++)if(j!==i){const factor=matrix[j][i];for(let k=i;k<=6;k++)matrix[j][k]-=factor*matrix[i][k];}
 }
 return matrix.map(row=>row[6]);
}
const changed=new Set(),normalTargets=new Map(),patchReports=[];
for(const patch of patches){
 const selected=before.map((p,i)=>p[0]<-.012&&inside([p[2],p[1]],patch.polygon)?i:-1).filter(i=>i>=0);
 const features=p=>{const y=(p[1]-patch.center[0])/.025,z=(p[2]-patch.center[1])/.025;return[1,y,z,y*y,y*z,z*z];};
 // Fit the surrounding cloth, not the raised badge interior. A 5mm smoothstep collar
 // leaves the boundary untouched and restores the low-frequency cloth underneath.
 const collar=selected.filter(i=>edgeDistance([before[i][2],before[i][1]],patch.polygon)<.004);
 assert(collar.length>40&&selected.length>200,'Badge selection differs');
 const matrix=Array.from({length:6},()=>Array(7).fill(0));
 for(const i of collar){const f=features(before[i]);for(let j=0;j<6;j++){for(let k=0;k<6;k++)matrix[j][k]+=f[j]*f[k];matrix[j][6]+=f[j]*before[i][0];}}
 const coefficients=solve(matrix);
 let maxMove=0;
 for(const i of selected){
  const p=before[i],t=Math.min(1,edgeDistance([p[2],p[1]],patch.polygon)/.005),blend=t*t*(3-2*t);
  const target=features(p).reduce((sum,f,j)=>sum+f*coefficients[j],0),x=p[0]+.95*blend*(target-p[0]);
  maxMove=Math.max(maxMove,Math.abs(x-p[0]));positions[i][0]=x;changed.add(i);
  const f=features(p),dy=(coefficients[1]+2*coefficients[3]*f[1]+coefficients[4]*f[2])/.025,
   dz=(coefficients[2]+coefficients[4]*f[1]+2*coefficients[5]*f[2])/.025;
  const length=Math.hypot(1,dy,dz),normal=[-1/length,dy/length,dz/length];
  // Use the reconstructed cloth normals over the remaining sub-millimetre relief.
  // Keeping 5% position variation prevents collapse of near-vertical source badge edges.
  normalTargets.set(i,{normal,blend});
 }
 patchReports.push({name:patch.name,polygon_yz:patch.polygon,selected_vertices:selected.length,collar_vertices:collar.length,max_displacement_mm:maxMove*1000,coefficients});
}
const cross=(a,b,c)=>{const u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]);return[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];};
const normalAffected=new Set(changed),sums=positions.map(()=>[0,0,0]);
let normalRotations=0,minAreaRatio=Infinity;
for(let k=0;k<indices.length;k+=3){
 const ids=indices.slice(k,k+3),n=cross(...ids.map(i=>positions[i]));
 ids.forEach(i=>n.forEach((x,j)=>sums[i][j]+=x));
 if(ids.some(i=>changed.has(i))){
  ids.forEach(i=>normalAffected.add(i));
  const old=cross(...ids.map(i=>before[i]));
  if(old.reduce((sum,x,j)=>sum+x*n[j],0)<0)normalRotations++;
  assert.equal(n[0],old[0],'Dorsal projection winding changed');
  minAreaRatio=Math.min(minAreaRatio,Math.hypot(...n)/Math.hypot(...old));
 }
}
for(const i of normalAffected){const length=Math.hypot(...sums[i]);assert(length>0);normals[i]=sums[i].map(x=>x/length);}
for(const [i,{normal,blend}] of normalTargets){
 const mixed=normal.map((x,k)=>beforeNormals[i][k]*(1-blend)+x*blend),length=Math.hypot(...mixed);
 assert(length>0);normals[i]=mixed.map(x=>x/length);
}
let maxMove=0;
for(let i=0;i<positions.length;i++){
 assert.equal(positions[i][1],before[i][1]);assert.equal(positions[i][2],before[i][2]);
 if(!changed.has(i))assert.deepEqual(positions[i],before[i]);
 maxMove=Math.max(maxMove,Math.abs(positions[i][0]-before[i][0]));
}
assert(maxMove<.008,'Unexpected displacement outside shallow dorsal badge');
assert(minAreaRatio>.025,'Badge edit collapses source triangles');
const grip=JSON.parse(fs.readFileSync(path.join(root,'assets/driver-pov/source/grip-centreline.json')));
function clearance(points){
 let minimum=Infinity;
 for(const point of points){const p=[point[0]-.015,point[1]-.110,point[2]-.210];
  for(let j=0;j<grip.points.length-1;j++){
   const a=grip.points[j],b=grip.points[j+1],u=b.map((x,k)=>x-a[k]);
   const t=Math.max(0,Math.min(1,u.reduce((sum,x,k)=>sum+(p[k]-a[k])*x,0)/u.reduce((sum,x)=>sum+x*x,0)));
   minimum=Math.min(minimum,Math.hypot(...p.map((x,k)=>x-a[k]-t*u[k])));
  }
 }
 return(minimum-grip.radius)*1000;
}
const minimumClearance=clearance(positions);assert(minimumClearance>=1.4,'Neutral derivative violates sampled grip clearance');
// The neutral export shares the original UVs/topology but contains no Ferrari colour atlas.
// Runtime borrows the original material and selects this geometry for non-Ferrari teams.
const binaryLength=doc.bufferViews[4].byteOffset,binary=Buffer.from(original.subarray(binaryOffset,binaryOffset+binaryLength));
for(const [accessor,values] of [[primitive.attributes.POSITION,positions],[primitive.attributes.NORMAL,normals]]){
 const a=doc.accessors[accessor],v=doc.bufferViews[a.bufferView];
 for(let i=0;i<values.length;i++)for(let k=0;k<3;k++)binary.writeFloatLE(values[i][k],(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||12)+k*4);
}
doc.bufferViews=doc.bufferViews.slice(0,4);doc.buffers[0].byteLength=binary.length;
delete doc.images;delete doc.textures;delete doc.samplers;delete doc.materials[0].pbrMetallicRoughness.baseColorTexture;
doc.nodes[0].name='driver_left_glove_neutral_dorsal';
const json=Buffer.from(JSON.stringify(doc)),jsonPadding=(4-json.length%4)%4,binPadding=(4-binary.length%4)%4;
const jsonData=Buffer.concat([json,Buffer.alloc(jsonPadding,32)]),binData=Buffer.concat([binary,Buffer.alloc(binPadding)]);
const header=Buffer.alloc(12);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jsonData.length+binData.length,8);
const jheader=Buffer.alloc(8);jheader.writeUInt32LE(jsonData.length);jheader.write('JSON',4);
const bheader=Buffer.alloc(8);bheader.writeUInt32LE(binData.length);bheader.write('BIN\0',4);
const output=Buffer.concat([header,jheader,jsonData,bheader,binData]);
const directory=path.join(root,'assets/f1-2026/neutral-gloves');fs.mkdirSync(directory,{recursive:true});
fs.writeFileSync(path.join(directory,'source-original.glb'),original);
fs.writeFileSync(path.join(directory,'neutral-driver-hand.glb'),output);
fs.writeFileSync(path.join(root,'vendor/neutral-driver-hands.js'),'// Local dorsal-badge correction; source and measured invariants: assets/f1-2026/neutral-gloves/manifest.json.\nwindow.NEUTRAL_DRIVER_HAND_GLB="'+output.toString('base64')+'";\n');
const report={schema_version:1,status:'Local geometric correction; actual-engine appearance still requires review',new_tripo_credits:0,
 source:{path:sourcePath,preserved:'source-original.glb',sha256:sha(original)},derivative:{path:'neutral-driver-hand.glb',sha256:sha(output),bytes:output.length,vertices:positions.length,triangles:indices.length/3},
 method:'Pinned-source dorsal masks; quadratic surface fit from surrounding cloth; 5mm smoothstep feather; 95% local X relief reduction plus reconstructed cloth normals. No topology, UV, palm, finger or cuff edit.',
 patches:patchReports,checks:{changed_positions:changed.size,normal_neighborhood:normalAffected.size,unchanged_positions:positions.length-changed.size,max_displacement_mm:maxMove*1000,projection_winding_changes:0,face_normal_rotations_over_90:normalRotations,min_affected_triangle_area_ratio:minAreaRatio,minimum_sampled_grip_clearance_mm:minimumClearance,source_unchanged:true},
 limits:['Rigid posed grip; no new anatomy or finger animation.','Dorsal shield/Shell relief is reduced 95% and its normals replaced with cloth. The retained 5% prevents skinny badge side faces collapsing. Source cuff lettering/other surface flaws remain.','The right hand is still a mirrored copy.','Vertex clearance and orientation checks do not prove continuous triangle collision freedom.']};
fs.writeFileSync(path.join(directory,'manifest.json'),JSON.stringify(report,null,2)+'\n');
// Deterministic code-native orthographic diagnostics, using the original source normals
// outside the correction neighborhood. These are geometry views, not a game acceptance claim.
function crc(buffer){let value=0xffffffff;for(const byte of buffer){value^=byte;for(let j=0;j<8;j++)value=value&1?0xedb88320^(value>>>1):value>>>1;}return(value^0xffffffff)>>>0;}
function chunk(type,data){const t=Buffer.from(type),out=Buffer.alloc(data.length+12);out.writeUInt32BE(data.length);t.copy(out,4);data.copy(out,8);out.writeUInt32BE(crc(Buffer.concat([t,data])),out.length-4);return out;}
function render(name,p,n,mark=false){
 const W=750,H=1050,rgba=Buffer.alloc(W*H*4,255),depth=new Float64Array(W*H).fill(Infinity),xy=p.map(v=>[375+v[2]*3900,600-v[1]*3900]);
 for(let i=0;i<W*H;i++){rgba[i*4]=20;rgba[i*4+1]=24;rgba[i*4+2]=30;}
 for(let k=0;k<indices.length;k+=3){
  const ids=indices.slice(k,k+3),v=ids.map(i=>xy[i]),[a,b,c]=v,det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(det)<1e-8)continue;
  const lo=[Math.max(0,Math.floor(Math.min(...v.map(p=>p[0])))),Math.max(0,Math.floor(Math.min(...v.map(p=>p[1]))))],hi=[Math.min(W-1,Math.ceil(Math.max(...v.map(p=>p[0])))),Math.min(H-1,Math.ceil(Math.max(...v.map(p=>p[1]))))];
  for(let y=lo[1];y<=hi[1];y++)for(let x=lo[0];x<=hi[0];x++){
   const l=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/det,m=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/det,o=1-l-m;if(Math.min(l,m,o)<0)continue;
   const z=l*p[ids[0]][0]+m*p[ids[1]][0]+o*p[ids[2]][0],j=y*W+x;if(z>=depth[j])continue;depth[j]=z;
   const normal=[0,1,2].map(k=>l*n[ids[0]][k]+m*n[ids[1]][k]+o*n[ids[2]][k]);
   const shade=Math.min(235,Math.max(30,55+180*Math.max(0,-normal[0]*.80+normal[1]*.35+normal[2]*.35)));
   const color=mark&&ids.some(i=>changed.has(i))?[230,shade*.35,50]:[shade,shade,shade];for(let v=0;v<3;v++)rgba[j*4+v]=Math.round(color[v]);
  }
 }
 const hdr=Buffer.alloc(13);hdr.writeUInt32BE(W);hdr.writeUInt32BE(H,4);hdr[8]=8;hdr[9]=6;
 const rows=Buffer.alloc((W*4+1)*H);for(let y=0;y<H;y++)rgba.copy(rows,y*(W*4+1)+1,y*W*4,(y+1)*W*4);
 fs.writeFileSync(path.join(directory,name),Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',zlib.deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]));
}
render('source-geometry.png',before,beforeNormals);render('mask-geometry.png',before,beforeNormals,true);render('neutral-geometry.png',positions,normals);
console.log(JSON.stringify(report.checks));
