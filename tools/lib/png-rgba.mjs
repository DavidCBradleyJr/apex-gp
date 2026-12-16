// Deterministic local texture processing. No visible texel or alpha is repainted.
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
const table=Array.from({length:256},(_,i)=>{let n=i;for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc(bytes){let n=0xffffffff;for(const b of bytes)n=table[(n^b)&255]^(n>>>8);return(n^0xffffffff)>>>0;}
const paeth=(a,b,c)=>{const p=a+b-c,A=Math.abs(p-a),B=Math.abs(p-b),C=Math.abs(p-c);return A<=B&&A<=C?a:B<=C?b:c;};
function predictor(filter,a,b,c){return filter===0?0:filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):paeth(a,b,c);}
export function decodeRgba8Png(bytes){
 assert(Buffer.isBuffer(bytes)&&bytes.subarray(0,8).equals(signature),'PNG signature');
 let width,height,ended=false;const parts=[],metadataChunks=[];
 for(let at=8;at<bytes.length;){
  assert(at+12<=bytes.length,'Truncated PNG chunk');const n=bytes.readUInt32BE(at),type=bytes.toString('ascii',at+4,at+8);assert(at+12+n<=bytes.length,'Truncated PNG payload');const data=bytes.subarray(at+8,at+8+n);
  assert.equal(crc(bytes.subarray(at+4,at+8+n)),bytes.readUInt32BE(at+8+n),'PNG CRC '+type);
  if(type==='IHDR'){assert.equal(at,8);assert.equal(n,13);width=data.readUInt32BE();height=data.readUInt32BE(4);assert(width>0&&height>0&&width*height<=32*1024*1024,'Bounded texture dimensions');assert.deepEqual([...data.subarray(8)],[8,6,0,0,0],'Only noninterlaced8bit RGBA');}
  else if(type==='IDAT')parts.push(data);
  else if(type==='IEND'){assert.equal(n,0);ended=true;assert.equal(at+12,bytes.length,'Trailing PNG bytes');}
  else {assert(!['acTL','fcTL','fdAT'].includes(type),'Animated PNG unsupported');assert(type[0]===type[0].toLowerCase()||type==='PLTE','Unknown critical PNG chunk');metadataChunks.push({type,data:Buffer.from(data)});}
  at+=n+12;
 }
 assert(ended&&width&&height&&parts.length,'PNG structure');
 const stride=width*4,raw=zlib.inflateSync(Buffer.concat(parts),{maxOutputLength:(stride+1)*height});assert.equal(raw.length,(stride+1)*height);const pixels=Buffer.alloc(width*height*4);
 for(let y=0;y<height;y++){const f=raw[y*(stride+1)];assert(f<=4,'PNG filter');for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=4?pixels[i-4]:0,b=y?pixels[i-stride]:0,c=x>=4&&y?pixels[i-stride-4]:0;pixels[i]=(raw[y*(stride+1)+1+x]+predictor(f,a,b,c))&255;}}
 return{width,height,pixels,metadataChunks};
}
export function encodeRgba8Png({width,height,pixels,metadataChunks=[]}){
 assert(Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&pixels.length===width*height*4);const stride=width*4,raw=Buffer.alloc((stride+1)*height);
 for(let y=0;y<height;y++){
  let best,bestScore=Infinity,bestFilter=0;
  for(let f=0;f<5;f++){const row=Buffer.alloc(stride);let score=0;for(let x=0;x<stride;x++){const i=y*stride+x,a=x>=4?pixels[i-4]:0,b=y?pixels[i-stride]:0,c=x>=4&&y?pixels[i-stride-4]:0,v=(pixels[i]-predictor(f,a,b,c))&255;row[x]=v;score+=Math.min(v,256-v);}if(score<bestScore){best=row;bestScore=score;bestFilter=f;}}
  raw[y*(stride+1)]=bestFilter;best.copy(raw,y*(stride+1)+1);
 }
 const chunk=(type,data)=>{const tag=Buffer.from(type,'ascii'),h=Buffer.alloc(4),c=Buffer.alloc(4);h.writeUInt32BE(data.length);c.writeUInt32BE(crc(Buffer.concat([tag,data])));return Buffer.concat([h,tag,data,c]);};
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6;
 for(const m of metadataChunks)assert(/^[A-Za-z]{4}$/.test(m.type)&&!['IHDR','IDAT','IEND','acTL','fcTL','fdAT'].includes(m.type));
 return Buffer.concat([signature,chunk('IHDR',ihdr),...metadataChunks.map(m=>chunk(m.type,m.data)),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
export function bleedTransparentRgb(pixels,width,height){
 assert(pixels.length===width*height*4);const count=width*height,owner=new Int32Array(count).fill(-1),queue=new Int32Array(count),result=Buffer.from(pixels);let tail=0,head=0,changed=0,transparent=0;
 // MASK0.5-visible texels are reliable color seeds. Only alpha-zero RGB changes;
 // all antialiased nonzero-alpha texels remain byte exact.
 for(let i=0;i<count;i++){if(pixels[i*4+3]>=128){owner[i]=i;queue[tail++]=i;}if(pixels[i*4+3]===0)transparent++;}
 assert(tail>0,'Texture needs a MASK-visible color seed');
 while(head<tail){const i=queue[head++],x=i%width,y=Math.floor(i/width);for(const j of [x?i-1:-1,x+1<width?i+1:-1,y?i-width:-1,y+1<height?i+width:-1]){if(j<0||owner[j]>=0)continue;owner[j]=owner[i];queue[tail++]=j;if(pixels[j*4+3]===0){const from=owner[j]*4,to=j*4;let different=false;for(let k=0;k<3;k++){different||=result[to+k]!==pixels[from+k];result[to+k]=pixels[from+k];}if(different)changed++;}}}
 assert.equal(tail,count);return{pixels:result,statistics:{transparentTexels:transparent,changedTransparentRgbTexels:changed,alphaChanged:0,nonzeroAlphaRgbaChanged:0,seedAlphaAtLeast:128,metric:'Nearest4neighbor Manhattan distance, deterministic row-major seed ties'}};
}
