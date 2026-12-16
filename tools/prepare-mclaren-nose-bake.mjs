// Numeric, source-atlas color continuation for the isolated MCL40 decal.
// No reference-photo pixels are accepted here. Vector letters are composited last.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
export function sourceAtlas(file){
  const b=fs.readFileSync(file),n=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+n)),bin=b.subarray(n+28,n+28+b.readUInt32LE(n+20));
  const primitive=doc.meshes[doc.nodes.find(n=>n.name==='body').mesh].primitives[0],texture=doc.textures[doc.materials[primitive.material].pbrMetallicRoughness.baseColorTexture.index],image=doc.images[texture.source],view=doc.bufferViews[image.bufferView];
  return{doc,bin,primitive,image:bin.subarray(view.byteOffset||0,(view.byteOffset||0)+view.byteLength),mimeType:image.mimeType,sampler:doc.samplers[texture.sampler]||{}};
}
export function bakeEdge({source,layout,width,height,base,decals,atlas,atlasWidth,atlasHeight}){
  assert.equal(base.length,width*height*4);assert.equal(decals.length,base.length);assert.equal(atlas.length,atlasWidth*atlasHeight*4);
  const {doc,bin,primitive,sampler}=sourceAtlas(source),r=layout.registration,[ix,iy,iw,ih]=r.viewBox,sx=r.metresPerPhotoPixelX,sz=r.metresPerPhotoPixelZ;
  const xmin=r.rearModelX+(ix-r.rearPhotoX)*sx,xmax=r.rearModelX+(ix+iw-r.rearPhotoX)*sx,zmin=(iy-r.centrePhotoY)*sz,zmax=(iy+ih-r.centrePhotoY)*sz;
  function values(id){const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3}[a.type],w=a.componentType===5123?2:4;assert(n&&!a.sparse);return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,k)=>{const p=(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||w*n)+k*w;return a.componentType===5126?bin.readFloatLE(p):w===2?bin.readUInt16LE(p):bin.readUInt32LE(p)}));}
  const P=values(primitive.attributes.POSITION),UV=values(primitive.attributes.TEXCOORD_0),I=values(primitive.indices).flat(),cells=new Map(),grid=[128,64],step=[(xmax-xmin)/128,(zmax-zmin)/64],cell=(x,z)=>[Math.max(0,Math.min(127,Math.floor((x-xmin)/step[0]))),Math.max(0,Math.min(63,Math.floor((z-zmin)/step[1])))];
  for(let f=0;f<I.length;f+=3){const ids=I.slice(f,f+3),q=ids.map(i=>P[i]),lo=[0,2].map(k=>Math.min(...q.map(p=>p[k]))),hi=[0,2].map(k=>Math.max(...q.map(p=>p[k])));if(hi[0]<xmin||lo[0]>xmax||hi[1]<zmin||lo[1]>zmax)continue;const[a,b,c]=q,d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-12)continue;const item={ids,q,d},u=cell(...lo),v=cell(...hi);for(let x=u[0];x<=v[0];x++)for(let z=u[1];z<=v[1];z++){const k=x+128*z;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);}}
  function projected(x,z){const k=cell(x,z);let h=-Infinity,uv=null;for(const{ids,q:[a,b,c],d}of cells.get(k[0]+128*k[1])||[]){const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d,w=1-u-v;if(Math.min(u,v,w)<-1e-7)continue;const y=u*a[1]+v*b[1]+w*c[1];if(y>h){h=y;uv=[0,1].map(k=>u*UV[ids[0]][k]+v*UV[ids[1]][k]+w*UV[ids[2]][k]);}}return uv;}
  function texel(x,y,k){const wrap=(p,n,mode)=>mode===33071?Math.max(0,Math.min(n-1,p)):((p%n)+n)%n;return atlas[(wrap(y,atlasHeight,sampler.wrapT)*atlasWidth+wrap(x,atlasWidth,sampler.wrapS))*4+k];}
  function color(uv){const x=uv[0]*atlasWidth-.5,y=uv[1]*atlasHeight-.5,a=Math.floor(x),b=Math.floor(y),tx=x-a,ty=y-b;return[0,1,2].map(k=>(texel(a,b,k)*(1-tx)+texel(a+1,b,k)*tx)*(1-ty)+(texel(a,b+1,k)*(1-tx)+texel(a+1,b+1,k)*tx)*ty);}
  const paintSamples=[[],[],[]];for(let v=1870;v<=1970;v+=4)for(let u=2700;u<=3410;u+=4){const sample=projected(r.rearModelX+(u-r.rearPhotoX)*sx,(v-r.centrePhotoY)*sz);if(!sample)continue;const c=color(sample);if(c[0]>150&&c[1]>45&&c[1]<210&&c[2]<100&&c[0]>c[1]*1.2)c.forEach((n,k)=>paintSamples[k].push(n));}assert(paintSamples[0].length>50,'Papaya source sample insufficient');const sourcePapaya=paintSamples.map(a=>Math.round(a.sort((x,y)=>x-y)[Math.floor(a.length/2)]));
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);},out=Buffer.alloc(base.length),edge=layout.edgeBake;let sampled=0,missing=0,protectedInk=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const at=(y*width+x)*4,u=ix+(x+.5)*iw/width,v=iy+(y+.5)*ih/height;
    // A bounded smooth COLOR mix, not alpha blending or a blur of letters.
    let weight=smooth(...edge.rearPhotoX,u)*(1-smooth(...edge.frontPhotoX,u))*(1-smooth(...edge.transverseDistance,Math.abs(v-r.centrePhotoY))),a=decals[at+3]/255;
    let rgb=sourcePapaya.slice(),alpha=base[at+3];if(u<2470&&Math.abs(v-r.centrePhotoY)<30)weight=0;
    if(weight<1){const uv=projected(r.rearModelX+(u-r.rearPhotoX)*sx,(v-r.centrePhotoY)*sz);if(uv){const old=color(uv);rgb=rgb.map((c,k)=>c*weight+old[k]*(1-weight));sampled++;}else{alpha=0;missing++;}}
    if(a>0)protectedInk++;
    // All letter pixels retain their exact sharp raster colors, even over the mix.
    for(let k=0;k<3;k++)out[at+k]=Math.round(rgb[k]*(1-a)+decals[at+k]*a);out[at+3]=Math.round(alpha*(1-a)+255*a);
  }
  return{rgba:out,metrics:{source:'Original GLB embedded JPEG only; zero reference-photo pixels',sampling:'Topmost original body UV, bilinear JPEG sample; default glTF repeat/clamp wrapping',sourcePapayaRGB:sourcePapaya,sourcePapayaSamples:paintSamples[0].length,rearPhotoX:edge.rearPhotoX,frontPhotoX:edge.frontPhotoX,transverseDistance:edge.transverseDistance,sampledTexels:sampled,noSourceTexelsMadeTransparent:missing,sharpVectorTexelsCompositedLast:protectedInk,limits:['Baked atlas lighting and RGB/mipmap filtering can leave small seam differences.','The generated body does not share exact launch panel boundaries. This is a bounded artistic albedo transition, not a verified paint layout.']}};
}
export function encodePNG(rgba,width,height){
  const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;}),crc=b=>{let c=0xffffffff;for(const n of b)c=table[(c^n)&255]^(c>>>8);return(c^0xffffffff)>>>0;};
  const chunk=(type,data)=>{const tag=Buffer.from(type),b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);tag.copy(b,4);data.copy(b,8);b.writeUInt32BE(crc(Buffer.concat([tag,data])),data.length+8);return b;};
  const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(height,4);h[8]=8;h[9]=6;const raw=Buffer.alloc((width*4+1)*height);for(let y=0;y<height;y++)rgba.copy(raw,y*(width*4+1)+1,y*width*4,(y+1)*width*4);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
