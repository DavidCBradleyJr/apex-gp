// Surface-conforming authored decal projection. Immutable source bytes are retained.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
export function projectTopLivery(options) {
const {root,source:base,sourcePin:pin,output,evidence}=options;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const bytes=fs.readFileSync(path.join(root,base));assert.equal(sha(bytes),pin);
const jl=bytes.readUInt32LE(12),original=JSON.parse(bytes.toString('utf8',20,20+jl)),doc=structuredClone(original);
const bin=bytes.subarray(jl+28,jl+28+bytes.readUInt32LE(jl+20));
function values(i){const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],n={VEC2:2,VEC3:3,SCALAR:1}[a.type],size={5123:2,5125:4,5126:4}[a.componentType];assert(n&&size&&!a.sparse);return Array.from({length:a.count},(_,j)=>Array.from({length:n},(_,k)=>{const p=(v.byteOffset||0)+(a.byteOffset||0)+j*(v.byteStride||n*size)+k*size;return a.componentType===5126?bin.readFloatLE(p):a.componentType===5125?bin.readUInt32LE(p):bin.readUInt16LE(p);}));}
const body=doc.nodes.find(n=>n.name===(options.bodyNode||'body'));assert(body&&body.mesh!==undefined,'Named source body is required');
const primitive=doc.meshes[body.mesh].primitives[0],pos=values(primitive.attributes.POSITION),normals=values(primitive.attributes.NORMAL),indices=values(primitive.indices).flat();
// Photographic axle registration, NOT an assertion of actual wheelbase. Scaling
// is deliberately identical to the independently documented silhouette study.
const registration={rearImageX:760,frontImageX:2307,rearModelX:-1.7,frontModelX:1.7,centreImageY:917,viewBox:[2025,790,850,260],surfaceOffsetM:0.0007,offsetDirection:'Uniform model +Y; original projected X/Z and source seam positions remain identical',uncertainty:'Axle readings ±25px; perspective unsolved. Match decal placement visually before any installation.'};
const scale=3.4/(2307-760),imageXZ=p=>[760+(p[0]+1.7)/scale,917+p[2]/scale];
const xmin=-1.7+(2025-760)*scale,xmax=-1.7+(2875-760)*scale,zmin=(790-917)*scale,zmax=(1050-917)*scale;
const box={xmin,xmax,zmin,zmax};
// Top-surface test prevents applying paint to the floor or front-wing surface
// below the nose. Spatial bins contain every original body triangle in the box.
const cells=new Map(),grid=[128,64],step=[(xmax-xmin)/grid[0],(zmax-zmin)/grid[1]];
const cell=(x,z)=>[Math.max(0,Math.min(grid[0]-1,Math.floor((x-xmin)/step[0]))),Math.max(0,Math.min(grid[1]-1,Math.floor((z-zmin)/step[1])))];
const faces=[];
for(let f=0;f<indices.length/3;f++){
 const p=indices.slice(f*3,f*3+3).map(i=>pos[i]),min=[0,1,2].map(k=>Math.min(...p.map(v=>v[k]))),max=[0,1,2].map(k=>Math.max(...p.map(v=>v[k])));
 if(max[0]<xmin||min[0]>xmax||max[2]<zmin||min[2]>zmax)continue;
 const a=cell(min[0],min[2]),b=cell(max[0],max[2]),entry={id:f,p,min,max};faces.push(entry);
 for(let x=a[0];x<=b[0];x++)for(let z=a[1];z<=b[1];z++){const key=x+grid[0]*z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(entry);}
}
// Clip only appended geometry. Original body triangle stream stays byte exact.
function clipPlane(poly,plane){const result=[],d=v=>plane[0]*v.p[0]+plane[1]*v.p[2]+plane[2];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=d(a),db=d(b);if(da>=0)result.push(a);if((da>=0)!==(db>=0)){const t=da/(da-db);result.push({p:a.p.map((v,k)=>v+(b.p[k]-v)*t),n:a.n.map((v,k)=>v+(b.n[k]-v)*t)});}}return result;}
const area=poly=>Math.abs(poly.reduce((s,a,i)=>{const b=poly[(i+1)%poly.length];return s+a.p[0]*b.p[2]-b.p[0]*a.p[2];},0))/2;
// A convex occluder is the intersection of its projected triangle and the
// half-plane where its height exceeds the candidate plane. Subtracting it by
// successive half-planes leaves disjoint convex fragments, never hidden strips.
function subtract(poly,planes){let overlap=poly;for(const plane of planes){overlap=clipPlane(overlap,plane);if(overlap.length<3||area(overlap)<1e-11)return[poly];}const outside=[];let inside=poly;for(const plane of planes){const piece=clipPlane(inside,plane.map(x=>-x));if(piece.length>=3&&area(piece)>1e-11)outside.push(piece);inside=clipPlane(inside,plane);if(inside.length<3||area(inside)<1e-11)break;}return outside;}
function heightPlane([a,b,c]){const x1=b[0]-a[0],z1=b[2]-a[2],y1=b[1]-a[1],x2=c[0]-a[0],z2=c[2]-a[2],y2=c[1]-a[1],den=x1*z2-x2*z1;if(Math.abs(den)<1e-12)return null;const x=(y1*z2-y2*z1)/den,z=(x1*y2-x2*y1)/den;return[x,z,a[1]-x*a[0]-z*a[2]];}
for(const f of faces)f.height=heightPlane(f.p);
const vertices=[],normal=[],uv=[],tri=[],selected=[];let rejectedUnderSurface=0,clippedFragments=0,droppedCollapsedTriangles=0,upwardWindingRepairs=0,flatNormalRepairs=0;
for(const entry of faces){
 const ids=indices.slice(entry.id*3,entry.id*3+3),centre=[0,1,2].map(k=>entry.p.reduce((s,p)=>s+p[k]/3,0)),ny=ids.reduce((s,i)=>s+normals[i][1]/3,0);
 if(centre[1]<.12||ny<.22)continue;
 if(!entry.height)continue;
 let polygon=ids.map(i=>({p:pos[i],n:normals[i]}));for(const plane of[[1,0,-xmin],[-1,0,xmax],[0,1,-zmin],[0,-1,zmax]])polygon=clipPlane(polygon,plane);
 if(polygon.length<3||area(polygon)<1e-11)continue;
 let fragments=[polygon];const nearby=new Set(),a=cell(entry.min[0],entry.min[2]),b=cell(entry.max[0],entry.max[2]);
 for(let x=a[0];x<=b[0];x++)for(let z=a[1];z<=b[1];z++)for(const face of cells.get(x+grid[0]*z)||[])nearby.add(face);
 for(const other of nearby){
  if(other===entry||!other.height||other.max[0]<entry.min[0]||other.min[0]>entry.max[0]||other.max[2]<entry.min[2]||other.min[2]>entry.max[2])continue;
  const delta=other.height.map((v,k)=>v-entry.height[k]);delta[2]-=.00005;
  if(!fragments.some(p=>p.some(v=>delta[0]*v.p[0]+delta[1]*v.p[2]+delta[2]>0)))continue;
  const [p,q,r]=other.p,orientation=Math.sign((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]));
  const planes=other.p.map((v,i)=>{const w=other.p[(i+1)%3],dx=w[0]-v[0],dz=w[2]-v[2];return[-dz*orientation,dx*orientation,(dz*v[0]-dx*v[2])*orientation];});planes.push(delta);
  fragments=fragments.flatMap(piece=>subtract(piece,planes));if(!fragments.length)break;
 }
 if(!fragments.length){rejectedUnderSurface++;continue;}selected.push(entry.id);clippedFragments+=fragments.length;
 for(const polygon of fragments){
  const cleaned=polygon.filter((v,i)=>Math.hypot(...v.p.map((x,k)=>x-polygon[(i+polygon.length-1)%polygon.length].p[k]))>1e-8);
  for(let j=1;j<cleaned.length-1;j++){
   let points=[cleaned[0],cleaned[j],cleaned[j+1]].map(v=>({...v,exported:[Math.fround(v.p[0]),Math.fround(v.p[1]+registration.surfaceOffsetM),Math.fround(v.p[2])]}));const a=points[1].exported.map((x,k)=>x-points[0].exported[k]),b=points[2].exported.map((x,k)=>x-points[0].exported[k]);let face=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],size=Math.hypot(...face);
   if(size/2<1e-12||Math.abs(face[1])/2<1e-12){droppedCollapsedTriangles++;continue;}
   if(face[1]<0){[points[1],points[2]]=[points[2],points[1]];face=face.map(x=>-x);upwardWindingRepairs++;}
   face=face.map(x=>x/size);const repair=points.some(v=>v.n.reduce((s,x,k)=>s+x*face[k],0)<=0);if(repair)flatNormalRepairs++;
   for(const v of points){const length=Math.hypot(...v.n)||1,n=repair?face:v.n.map(x=>x/length),im=imageXZ(v.p);tri.push(vertices.length/3);vertices.push(...v.exported);normal.push(...n);uv.push((im[0]-2025)/850,(im[1]-790)/260);}
  }
 }
}
assert(selected.length>100&&tri.length>300,'No credible top-nose surface selected');
let length=bin.length;const chunks=[];
function append(data,target){const pad=(4-length%4)%4;if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}const view=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,...(target?{target}:{})});chunks.push(data);length+=data.length;return view;}
function attribute(data,n,type){const buffer=Buffer.alloc(data.length*4);data.forEach((v,i)=>buffer.writeFloatLE(v,i*4));const view=append(buffer,34962),index=doc.accessors.length,count=data.length/n;doc.accessors.push({bufferView:view,componentType:5126,count,type,...(type==='VEC3'?{min:[0,1,2].map(k=>Math.min(...data.filter((_,i)=>i%3===k))),max:[0,1,2].map(k=>Math.max(...data.filter((_,i)=>i%3===k)))}:{})});return index;}
const attrs={POSITION:attribute(vertices,3,'VEC3'),NORMAL:attribute(normal,3,'VEC3'),TEXCOORD_0:attribute(uv,2,'VEC2')};
const ib=Buffer.alloc(tri.length*4);tri.forEach((v,i)=>ib.writeUInt32LE(v,i*4));const iv=append(ib,34963),ia=doc.accessors.length;doc.accessors.push({bufferView:iv,componentType:5125,count:tri.length,type:'SCALAR',min:[0],max:[vertices.length/3-1]});
const mat=doc.materials.length;doc.materials.push({name:options.materialName||'SF26_NOSE_VECTOR_LIVERY_PILOT',doubleSided:false,alphaMode:'MASK',alphaCutoff:.5,pbrMetallicRoughness:{baseColorFactor:[.72,.012,.025,1],roughnessFactor:.9,metallicFactor:0},extras:{pilot:'Uninstalled reference-projected vectors; geometry below is unchanged'}});
const argument=process.argv.indexOf('--texture');let texture=null;
if(argument>=0){const file=process.argv[argument+1];assert(file);const data=fs.readFileSync(path.resolve(root,file));assert(data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));const image=doc.images.length;doc.images.push({bufferView:append(data),mimeType:'image/png',name:'SF26_AUTHORED_NOSE_VECTORS'});const sampler=doc.samplers.length;doc.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071});const index=doc.textures.length;doc.textures.push({source:image,sampler});doc.materials[mat].pbrMetallicRoughness.baseColorTexture={index};doc.materials[mat].pbrMetallicRoughness.baseColorFactor=[1,1,1,1];texture={file:path.relative(root,path.resolve(root,file)).replaceAll('\\','/'),sha256:sha(data),bytes:data.length,dimensions:[data.readUInt32BE(16),data.readUInt32BE(20)]};}
const mesh=doc.meshes.length;doc.meshes.push({name:options.meshName||'SF26_NOSE_PROJECTED_SURFACE_PILOT',primitives:[{attributes:attrs,indices:ia,material:mat}]});
const node=doc.nodes.length;doc.nodes.push({name:options.nodeName||'ferrari_nose_vector_livery_pilot',mesh,extras:{carBody:true,scope:'Top nose decals only; source shape not accepted'}});doc.nodes.find(n=>n.name===(options.carRoot||'Ferrari_SF26_PROTOTYPE')).children.push(node);
doc.buffers[0].byteLength=length;
const binary=Buffer.concat([bin,...chunks]);assert(binary.subarray(0,bin.length).equals(bin));assert.deepEqual(doc.meshes.slice(0,original.meshes.length),original.meshes);assert.deepEqual(doc.accessors.slice(0,original.accessors.length),original.accessors);assert.deepEqual(doc.materials.slice(0,original.materials.length),original.materials);
const j=Buffer.from(JSON.stringify(doc)),jp=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]),bp=Buffer.concat([binary,Buffer.alloc((4-binary.length%4)%4)]),h=Buffer.alloc(28);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+jp.length+bp.length,8);h.writeUInt32LE(jp.length,12);h.write('JSON',16);h.writeUInt32LE(bp.length,20);h.write('BIN\0',24);const result=Buffer.concat([h.subarray(0,20),jp,h.subarray(20),bp]);
fs.mkdirSync(path.join(root,evidence),{recursive:true});fs.writeFileSync(path.join(root,output),result);fs.writeFileSync(path.join(root,evidence,'source-triangle-ids.json'),JSON.stringify(selected)+'\n');
const report={status:texture?'Textured decal geometry pilot; appearance not yet accepted':'Untextured geometry selection pilot; not installed',source:{file:base,sha256:pin},output:{file:output,sha256:sha(result),bytes:result.length},registration,box,selection:'Exact projected subtraction of source-body occluders above candidate plane by >50 micrometres',alpha:'MASK cutoff0.5: depth writing and alpha-tested shadows',selectedOriginalTriangles:selected.length,addedTriangles:tri.length/3,addedVertices:vertices.length/3,rejectedUnderSurface,clippedFragments,droppedCollapsedTriangles,upwardWindingRepairs,flatNormalRepairs,texture,invariants:{sourceBinaryPrefixExact:true,allOriginalMeshAccessorsMaterialsUnchanged:true,sourceVerticesMoved:0,sourceTrianglesDeleted:0,installedRuntimeChanged:false},limits:['Photographic registration is approximate; perspective and exact physical dimensions are not solved.','A 0.7mm projected duplicate surface is added; check all angles for lifted edges and sorting artifacts.','Original livery outside this top-nose patch remains generated and inaccurate.','The base red and finish are artistic estimates, not a paint specification.','No complete Ferrari appearance accepted.']};
fs.writeFileSync(path.join(root,evidence,'pilot-report.json'),JSON.stringify(report,null,2)+'\n');return report;
}
