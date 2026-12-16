// Permanent RB22 installed geometry/alpha-padding gate; Node only, no browser.
// node test/redbull-nose-test.mjs (after root installation)
// node test/redbull-nose-test.mjs --pilot (isolated padded artifact)
// Four interior probes per triangle are finite; no full car/shape accuracy claim.
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';import zlib from 'node:zlib';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const dir='assets/f1-2026/redbull-refinement',pilot=process.argv.includes('--pilot'),report=JSON.parse(fs.readFileSync(dir+'/alpha-padded/report.json'));
const PADDED_SHA='19532a5ce4ffd19c4040ac33fd55b1b06f5a8aec59692821a3cd1d0185090281',PNG_SHA='732980973444cc6aae0483d3c7974a6577738315d85da93979f2428fb8a7e7bf';
assert.equal(report.output.sha256,PADDED_SHA);assert.equal(report.texture.sha256,PNG_SHA);
function load(file){const bytes=fs.readFileSync(file),n=bytes.readUInt32LE(12);assert.equal(bytes.readUInt32LE(8),bytes.length);return{bytes,doc:JSON.parse(bytes.toString('utf8',20,20+n)),bin:bytes.subarray(28+n,28+n+bytes.readUInt32LE(20+n))};}
function values(a,i){const d=a.doc.accessors[i],v=a.doc.bufferViews[d.bufferView],n={SCALAR:1,VEC2:2,VEC3:3}[d.type],w=d.componentType===5123?2:4;assert(!d.sparse&&n);return Array.from({length:d.count},(_,i)=>Array.from({length:n},(_,k)=>{const p=(v.byteOffset||0)+(d.byteOffset||0)+i*(v.byteStride||w*n)+k*w;return d.componentType===5126?a.bin.readFloatLE(p):w===2?a.bin.readUInt16LE(p):a.bin.readUInt32LE(p);}));}
function rgbaImage(bytes){const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);assert.equal(bytes[24],8);assert.equal(bytes[25],6);assert.equal(bytes[28],0);const chunks=[];for(let i=8;i<bytes.length;){const n=bytes.readUInt32BE(i);if(bytes.toString('ascii',i+4,i+8)==='IDAT')chunks.push(bytes.subarray(i+8,i+8+n));i+=12+n;}const raw=zlib.inflateSync(Buffer.concat(chunks)),stride=w*4,pixels=Buffer.alloc(stride*h),paeth=(a,b,c)=>{const p=a+b-c,A=Math.abs(p-a),B=Math.abs(p-b),C=Math.abs(p-c);return A<=B&&A<=C?a:B<=C?b:c;};assert.equal(raw.length,(stride+1)*h);for(let y=0;y<h;y++){const filter=raw[y*(stride+1)];assert(filter<=4);for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=4?pixels[i-4]:0,u=y?pixels[i-stride]:0,c=x>=4&&y?pixels[i-stride-4]:0;pixels[i]=(raw[y*(stride+1)+1+x]+[0,a,u,Math.floor((a+u)/2),paeth(a,u,c)][filter])&255;}}
 return{width:w,height:h,pixels};
}
function alphaImage(bytes){const{width:w,height:h,pixels}=rgbaImage(bytes);
 return uv=>{const x=Math.max(0,Math.min(w-1,uv[0]*w-.5)),y=Math.max(0,Math.min(h-1,uv[1]*h-.5)),a=Math.floor(x),b=Math.floor(y),c=Math.min(w-1,a+1),d=Math.min(h-1,b+1),tx=x-a,ty=y-b,get=(x,y)=>pixels[(y*w+x)*4+3];return((get(a,b)*(1-tx)+get(c,b)*tx)*(1-ty)+(get(a,d)*(1-tx)+get(c,d)*tx)*ty)/255;};
}
const source=load(dir+'/source/redbull-original.glb');assert.equal(sha(source.bytes),'10381235cb0613dc2150b2b85053cfb8023a19fc011f039b254ecd71f56dee53');
const target=load(dir+'/alpha-padded/redbull-nose-padded.glb');
assert.equal(sha(target.bytes),PADDED_SHA);
if(!pilot){
 const car=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json')).cars.redbull;
 const live=load('vendor/f1-models/redbull.glb');
 assert.equal(sha(live.bytes),car.sha256);
 for(const dest of ['docs/vendor','design/project/vendor'])
   assert(fs.readFileSync(dest+'/f1-models/redbull.glb').equals(live.bytes),'Installed copy differs '+dest);
 assert(live.bin.subarray(0,target.bin.length).equals(target.bin),'Installed model changed reviewed nose binary');
 const name='redbull_nose_vector_livery_pilot';
 const frozen=target.doc.nodes.find(node=>node.name===name),installed=live.doc.nodes.filter(node=>node.name===name);
 assert.deepEqual(installed,[frozen]);
 assert.deepEqual(live.doc.meshes[frozen.mesh],target.doc.meshes[frozen.mesh]);
 const material=target.doc.meshes[frozen.mesh].primitives[0].material;
 assert.deepEqual(live.doc.materials[material],target.doc.materials[material]);
 assert.equal(car.paintSupports.modelSha256,car.sha256);
 assert(car.paintSupports.nodes.includes(name));
}
assert.equal(sha(fs.readFileSync('tools/lib/project-top-livery.mjs')),'9bc45ca9961367c3666b005e7433edb4b38c087c72faf8cc0f3ca95019794761','Pinned projector changed during pilot');
assert(target.bin.subarray(0,source.bin.length).equals(source.bin),'Original binary prefix changed');
for(const key of ['meshes','accessors','materials','bufferViews','images','textures','samplers'])assert.deepEqual(target.doc[key].slice(0,source.doc[key].length),source.doc[key],'Original '+key+' changed');
assert.equal(target.doc.meshes.length,6);assert.equal(target.doc.nodes.length,source.doc.nodes.length+1);assert.equal(target.doc.accessors.length,source.doc.accessors.length+4);assert.equal(target.doc.materials.length,source.doc.materials.length+1);
const rootIndex=source.doc.nodes.findIndex(n=>n.name==='RedBull_RB22_PROTOTYPE'),noseIndex=source.doc.nodes.length;
source.doc.nodes.forEach((n,i)=>assert.deepEqual(target.doc.nodes[i],i===rootIndex?{...n,children:[...n.children,noseIndex]}:n,'Original node changed'));
const nose=target.doc.nodes[noseIndex];assert.equal(nose.name,'redbull_nose_vector_livery_pilot');assert.equal(nose.extras.carBody,true);assert.equal(nose.mesh,source.doc.meshes.length);
const primitive=target.doc.meshes[nose.mesh].primitives[0],material=target.doc.materials[primitive.material];assert.equal(target.doc.meshes[nose.mesh].primitives.length,1);assert.equal(material.alphaMode,'MASK');assert.equal(material.alphaCutoff,.5);assert.equal(material.doubleSided,false);
const texture=target.doc.textures[material.pbrMetallicRoughness.baseColorTexture.index],image=target.doc.images[texture.source],view=target.doc.bufferViews[image.bufferView],png=target.bin.subarray(view.byteOffset,view.byteOffset+view.byteLength);assert(png.equals(fs.readFileSync(dir+'/alpha-padded/redbull-nose-padded.png')));assert.equal(sha(png),PNG_SHA);const alpha=alphaImage(png);
// Independent two-pass Manhattan transform and alpha/RGB comparisons follow.
const prepad=load(dir+'/rb22-max3-nose-v2-2048-pilot.glb');assert.equal(sha(prepad.bytes),'ee27b791107991eeb6c6346cfad45e91c7136aacaf8023b5fb59c2fde3dfee7d');
for(const key of ['nodes','meshes','accessors','materials','images','textures','samplers','scenes'])assert.deepEqual(target.doc[key],prepad.doc[key],'Padding changed '+key);
assert.deepEqual(target.doc.bufferViews.slice(0,-1),prepad.doc.bufferViews.slice(0,-1));assert.deepEqual(target.doc.bufferViews.at(-1),{...prepad.doc.bufferViews.at(-1),byteLength:png.length});
assert(target.bin.subarray(0,view.byteOffset).equals(prepad.bin.subarray(0,view.byteOffset)),'Pre-PNG binary changed');
const oldView=prepad.doc.bufferViews.at(-1),oldPng=prepad.bin.subarray(oldView.byteOffset,oldView.byteOffset+oldView.byteLength);assert.equal(sha(oldPng),'40edbeb5a14cbfa489679f9488ca4a4531f16f85516301f55ce35fdabf69f32c');
const raw=rgbaImage(oldPng),next=rgbaImage(png);assert.equal(raw.width,2048);assert.equal(raw.height,523);assert.equal(next.width,raw.width);assert.equal(next.height,raw.height);
// Different algorithm from the production FIFO bleed: two raster sweeps compute
// exact unobstructed L1 distance and the lowest row-major seed on distance ties.
// Seeds match MASK0.5 coverage (alpha>=128); nonzero-alpha pixels are immutable.
const count=raw.width*raw.height,inf=0x3fffffff,distance=new Uint32Array(count).fill(inf),owner=new Int32Array(count).fill(-1);
for(let i=0;i<count;i++)if(raw.pixels[i*4+3]>=128){distance[i]=0;owner[i]=i;}
function visit(i,j){if(owner[j]<0)return;const d=distance[j]+1;if(d<distance[i]||(d===distance[i]&&owner[j]<owner[i])){distance[i]=d;owner[i]=owner[j];}}
for(let y=0;y<raw.height;y++)for(let x=0;x<raw.width;x++){const i=y*raw.width+x;if(x)visit(i,i-1);if(y)visit(i,i-raw.width);}
for(let y=raw.height-1;y>=0;y--)for(let x=raw.width-1;x>=0;x--){const i=y*raw.width+x;if(x+1<raw.width)visit(i,i+1);if(y+1<raw.height)visit(i,i+raw.width);}
function validatePixels(after){let transparent=0,nonzero=0,changed=0,maxDistance=0;for(let i=0;i<count;i++){const at=i*4;assert.equal(after[at+3],raw.pixels[at+3],'Alpha changed at '+i);if(raw.pixels[at+3]>0){assert(after.subarray(at,at+4).equals(raw.pixels.subarray(at,at+4)),'Nonzero-alpha RGBA changed at '+i);nonzero++;}else{transparent++;assert(owner[i]>=0&&distance[i]<inf,'No nearest visible seed');const from=owner[i]*4;assert(raw.pixels[from+3]>=128);for(let k=0;k<3;k++)assert.equal(after[at+k],raw.pixels[from+k],'Transparent RGB differs from independently nearest visible seed at '+i);if(!after.subarray(at,at+3).equals(raw.pixels.subarray(at,at+3)))changed++;maxDistance=Math.max(maxDistance,distance[i]);}}return{totalPixels:count,alphaPixelsCompared:count,nonzeroAlphaRgbaExact:nonzero,transparentNearestSeedRgbExact:transparent,changedTransparentRgbTexels:changed,maxSeedDistancePixels:maxDistance,seedAlphaAtLeast:128,method:'Independent two-pass Manhattan distance/row-major tie transform; production uses FIFO flood'};}
const pixelAudit=validatePixels(next.pixels);assert.equal(pixelAudit.transparentNearestSeedRgbExact,114925);assert.equal(pixelAudit.nonzeroAlphaRgbaExact,956179);
// Ensure the actual-pixel gate rejects each forbidden mutation class.
const zero=raw.pixels.findIndex((v,i)=>i%4===3&&v===0)-3,visible=raw.pixels.findIndex((v,i)=>i%4===3&&v>0)-3;
let corrupted=Buffer.from(next.pixels);corrupted[zero+3]=1;assert.throws(()=>validatePixels(corrupted),/Alpha changed/);
corrupted=Buffer.from(next.pixels);corrupted[visible]^=1;assert.throws(()=>validatePixels(corrupted),/Nonzero-alpha/);
corrupted=Buffer.from(next.pixels);corrupted[zero]^=1;assert.throws(()=>validatePixels(corrupted),/nearest visible seed/);

const P=values(target,primitive.attributes.POSITION),N=values(target,primitive.attributes.NORMAL),UV=values(target,primitive.attributes.TEXCOORD_0),I=values(target,primitive.indices).flat();assert.equal(P.length,4962);assert.equal(I.length/3,1654);assert.equal(N.length,P.length);assert.equal(UV.length,P.length);
const sourcePrimitive=source.doc.meshes[0].primitives[0],SP=values(source,sourcePrimitive.attributes.POSITION),SI=values(source,sourcePrimitive.indices).flat(),box={xmin:.6166666666666667,xmax:2.7055555555555557,zmin:-.276,zmax:.276},step=[(box.xmax-box.xmin)/128,(box.zmax-box.zmin)/64],cell=(x,z)=>[Math.max(0,Math.min(127,Math.floor((x-box.xmin)/step[0]))),Math.max(0,Math.min(63,Math.floor((z-box.zmin)/step[1])))],cells=new Map();
for(let f=0;f<SI.length/3;f++){const q=SI.slice(f*3,f*3+3).map(i=>SP[i]),min=[0,2].map(k=>Math.min(...q.map(p=>p[k]))),max=[0,2].map(k=>Math.max(...q.map(p=>p[k])));if(max[0]<box.xmin||min[0]>box.xmax||max[1]<box.zmin||min[1]>box.zmax)continue;const a=cell(...min),b=cell(...max);for(let x=a[0];x<=b[0];x++)for(let z=a[1];z<=b[1];z++){const key=x+128*z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(q);}}
function top(x,z){const k=cell(x,z);let h=-Infinity;for(const[a,b,c]of cells.get(k[0]+128*k[1])||[]){const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-12)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d,w=1-u-v;if(Math.min(u,v,w)<-1e-7)continue;h=Math.max(h,a[1]*u+b[1]*v+c[1]*w);}return h;}
let opaque=0,probes=0,minOpaqueClearance=Infinity,missingOpaqueSource=0,minArea=Infinity;
for(let f=0;f<I.length/3;f++){const ids=I.slice(f*3,f*3+3);assert(ids.every(i=>Number.isInteger(i)&&i>=0&&i<P.length));const q=ids.map(i=>P[i]),ab=q[1].map((v,k)=>v-q[0][k]),ac=q[2].map((v,k)=>v-q[0][k]),cross=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],area=Math.hypot(...cross)/2;minArea=Math.min(minArea,area);assert(area>=1e-12,'Collapsed exported triangle '+f);assert(cross[1]>0,'Non-upward exported triangle '+f);
 for(const i of ids){assert(P[i].every(Number.isFinite)&&N[i].every(Number.isFinite)&&UV[i].every(Number.isFinite));assert(Math.abs(Math.hypot(...N[i])-1)<1e-5);assert(cross.reduce((s,v,k)=>s+v*N[i][k],0)>=0,'Opposed normal '+f);assert(UV[i].every(v=>v>=-1e-6&&v<=1+1e-6));assert(Math.abs(P[i][0]-(box.xmax-UV[i][0]*(box.xmax-box.xmin)))<5e-7);assert(Math.abs(P[i][2]-(box.zmax-UV[i][1]*(box.zmax-box.zmin)))<5e-7);}
 for(const w of [[1/3,1/3,1/3],[.8,.1,.1],[.1,.8,.1],[.1,.1,.8]]){const p=[0,1,2].map(k=>ids.reduce((s,id,i)=>s+P[id][k]*w[i],0)),uv=[0,1].map(k=>ids.reduce((s,id,i)=>s+UV[id][k]*w[i],0)),h=top(p[0],p[2]);assert(h-p[1]<=.00005,'Occluded patch probe '+f);probes++;if(alpha(uv)>=.5){opaque++;if(!Number.isFinite(h))missingOpaqueSource++;else minOpaqueClearance=Math.min(minOpaqueClearance,p[1]-h);}}
}
assert.equal(missingOpaqueSource,0,'Opaque probe outside original source projection');
const triangles=target.doc.meshes.reduce((s,m)=>s+m.primitives.reduce((n,p)=>n+target.doc.accessors[p.indices].count/3,0),0);assert.equal(triangles,50306);
assert.equal(sha(fs.readFileSync(report.recipe.file)),report.recipe.sha256);for(const input of report.inputs)assert.equal(sha(fs.readFileSync(input.file)),input.sha256,'Recipe input changed '+input.file);
const audit={status:'PASS',mode:pilot?'isolated pilot':'installed',padding:pixelAudit,sourceSha256:sha(source.bytes),assetSha256:sha(target.bytes),sourceBinaryPrefixExact:true,sourceMeshAccessorsMaterialsImagesExact:true,originalNodesAndPivotsExact:true,onlyAppendedRootChild:true,runtimeCopiesChecked:!pilot,coreUnchanged:true,meshes:target.doc.meshes.length,triangles,addedTriangles:I.length/3,addedVertices:P.length,probes,opaqueProbes:opaque,minOpaqueClearanceM:minOpaqueClearance,minTriangleAreaM2:minArea,uvAxes:'Photo X decreases as model X increases; photo Y decreases as model Z increases. Correct winding/legible matched Chrome wordmarks.',maskCutoff:.5,limitations:['Finite four-point probes, not continuous clearance.','Approximate photographic anchors and authored number3.','Source nose-tip facets and other livery/shape errors remain.','No full vehicle accuracy claim.']};fs.writeFileSync(dir+'/alpha-padded/geometry-audit.json',JSON.stringify(audit,null,2)+'\n');console.log(JSON.stringify(audit,null,2));
