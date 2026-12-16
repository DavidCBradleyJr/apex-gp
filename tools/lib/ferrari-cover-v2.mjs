// V2-only helpers. No writes to reviewed V1, diagnostic or runtime files.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
export const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
export function readGLB(file){
 const bytes=fs.readFileSync(file),n=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+n)),bin=bytes.subarray(n+28,n+28+bytes.readUInt32LE(n+20));
 const raw=id=>{const v=doc.bufferViews[id];return bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);};
 const values=id=>{const a=doc.accessors[id],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],s={5121:1,5123:2,5125:4,5126:4}[a.componentType];return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,j)=>{const o=(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||n*s)+j*s;return a.componentType===5126?bin.readFloatLE(o):a.componentType===5125?bin.readUInt32LE(o):a.componentType===5123?bin.readUInt16LE(o):bin.readUInt8(o);}));};
 return{bytes,doc,bin,raw,values};
}
export function writer(doc,initial){
 let length=initial.length;const chunks=[];
 const buffer=(bytes,target)=>{const pad=(4-length%4)%4;if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}const id=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:bytes.length,...(target?{target}:{})});chunks.push(bytes);length+=bytes.length;return id;};
 const accessor=(values,type)=>{const n={SCALAR:1,VEC2:2,VEC3:3}[type],index=type==='SCALAR',bytes=Buffer.from((index?Uint32Array:Float32Array).from(values).buffer),view=buffer(bytes,index?34963:34962),id=doc.accessors.length,a={bufferView:view,componentType:index?5125:5126,count:values.length/n,type};if(type==='VEC3'){a.min=Array.from({length:3},(_,k)=>Math.min(...values.filter((_,i)=>i%3===k)));a.max=Array.from({length:3},(_,k)=>Math.max(...values.filter((_,i)=>i%3===k)));}doc.accessors.push(a);return id;};
 const finish=file=>{doc.buffers[0].byteLength=length;const json=Buffer.from(JSON.stringify(doc)),j=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),binary=Buffer.concat([initial,...chunks]),b=Buffer.concat([binary,Buffer.alloc((4-binary.length%4)%4)]),h=Buffer.alloc(28);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+b.length,8);h.writeUInt32LE(j.length,12);h.write('JSON',16);h.writeUInt32LE(b.length,20);h.write('BIN\0',24);const bytes=Buffer.concat([h.subarray(0,20),j,h.subarray(20),b]);fs.writeFileSync(file,bytes);return{sha256:sha(bytes),bytes:bytes.length};};
 return{buffer,accessor,finish};
}
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>a.map((v,k)=>v-b[k]),dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0),key=p=>p.map(x=>Math.round(x/1e-7)).join(','),area=t=>cross(sub(t[1],t[0]),sub(t[2],t[0]))/2;
export function inside(p,t,epsilon=1e-14){const a=cross(sub(t[1],t[0]),sub(p,t[0])),b=cross(sub(t[2],t[1]),sub(p,t[1])),c=cross(sub(t[0],t[2]),sub(p,t[2]));return a>=-epsilon&&b>=-epsilon&&c>=-epsilon;}
export function projectedUnion(triangles,THREE){
 const ts=triangles.map(t=>t.map(p=>[p[0],p[2]])).filter(t=>Math.abs(area(t))>1e-12).map(t=>area(t)>0?t:[t[0],t[2],t[1]]),edges=[];
 for(const t of ts)for(let j=0;j<3;j++)edges.push({a:t[j],b:t[(j+1)%3],cuts:[0,1]});
 for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
  const a=edges[i],b=edges[j],r=sub(a.b,a.a),s=sub(b.b,b.a),q=sub(b.a,a.a),den=cross(r,s);
  if(Math.abs(den)>1e-16){const t=cross(q,s)/den,u=cross(q,r)/den;if(t>=-1e-9&&t<=1+1e-9&&u>=-1e-9&&u<=1+1e-9){a.cuts.push(Math.max(0,Math.min(1,t)));b.cuts.push(Math.max(0,Math.min(1,u)));}}
  else if(Math.abs(cross(q,r))<1e-12){for(const p of[b.a,b.b]){const t=dot(sub(p,a.a),r)/dot(r,r);if(t>0&&t<1)a.cuts.push(t);}for(const p of[a.a,a.b]){const t=dot(sub(p,b.a),s)/dot(s,s);if(t>0&&t<1)b.cuts.push(t);}}
 }
 const vertices=[],vertexMap=new Map(),boundary=new Map(),vertex=p=>{const k=key(p);if(!vertexMap.has(k)){vertexMap.set(k,vertices.length);vertices.push(p);}return vertexMap.get(k);};
 for(const e of edges){const cuts=[...new Set(e.cuts.map(t=>Math.round(t*1e10)/1e10))].sort((a,b)=>a-b),d=sub(e.b,e.a);for(let i=1;i<cuts.length;i++){const a=e.a.map((v,k)=>v+d[k]*cuts[i-1]),b=e.a.map((v,k)=>v+d[k]*cuts[i]),v=sub(b,a),l=Math.hypot(...v);if(l<1e-8)continue;const m=a.map((v,k)=>(v+b[k])/2),eps=Math.min(1e-7,l*.01),left=[m[0]-v[1]/l*eps,m[1]+v[0]/l*eps],right=[m[0]+v[1]/l*eps,m[1]-v[0]/l*eps],il=ts.some(t=>inside(left,t)),ir=ts.some(t=>inside(right,t));if(il===ir)continue;const va=vertex(il?a:b),vb=vertex(il?b:a);if(va!==vb)boundary.set(va+':'+vb,{a:va,b:vb});}}
 const outgoing=new Map();for(const e of boundary.values()){if(!outgoing.has(e.a))outgoing.set(e.a,[]);outgoing.get(e.a).push(e);}const unused=new Set(boundary.keys()),loops=[],open=[];
 while(unused.size){const first=boundary.get(unused.values().next().value),loop=[first.a];let e=first;for(let guard=0;guard<=boundary.size;guard++){unused.delete(e.a+':'+e.b);if(e.b===first.a)break;loop.push(e.b);const candidates=(outgoing.get(e.b)||[]).filter(n=>unused.has(n.a+':'+n.b));if(!candidates.length){open.push(loop);break;}const p=vertices[e.a],q=vertices[e.b],reverse=Math.atan2(p[1]-q[1],p[0]-q[0]);candidates.sort((a,b)=>{const angle=v=>(reverse-Math.atan2(vertices[v.b][1]-q[1],vertices[v.b][0]-q[0])+Math.PI*2)%(Math.PI*2);return angle(a)-angle(b);});e=candidates[0];}if(e.b===first.a&&loop.length>=3)loops.push(loop);}
 assert.equal(open.length,0,'Projected approved footprint has unclosed boundary paths');
 const signed=l=>l.reduce((s,id,i)=>s+cross(vertices[id],vertices[l[(i+1)%l.length]]),0)/2,outers=loops.filter(l=>signed(l)>1e-12),holes=loops.filter(l=>signed(l)<-1e-12),parts=[];
 const pointInPolygon=(p,l)=>{let c=false;for(let i=0,j=l.length-1;i<l.length;j=i++){const a=vertices[l[i]],b=vertices[l[j]];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c;}return c;};
 for(const outer of outers){const hs=holes.filter(h=>pointInPolygon(vertices[h[0]],outer)),ids=[...outer,...hs.flat()],points=ids.map(i=>vertices[i]),faces=THREE.ShapeUtils.triangulateShape(outer.map(i=>new THREE.Vector2(...vertices[i])),hs.map(h=>h.map(i=>new THREE.Vector2(...vertices[i]))));parts.push({points,faces});}
 assert(parts.length,'No approved projected footprint triangles');return{parts,triangles:ts,stats:{inputTriangles:triangles.length,nonzeroProjectedTriangles:ts.length,inputProjectedAreaThresholdM2:1e-12,arrangementEndpointMergeToleranceM:1e-7,boundarySegments:boundary.size,outerLoops:outers.length,holeLoops:holes.length,openPaths:open.length,areaM2:loops.reduce((s,l)=>s+signed(l),0)}};
}
export function refine(points,faces,maxEdge=.012){
 for(let round=0;round<12;round++){
  const mids=new Map();for(const t of faces)for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],k=[a,b].sort((a,b)=>a-b).join(':');if(Math.hypot(...sub(points[a],points[b]))>maxEdge&&!mids.has(k)){mids.set(k,points.length);points.push(points[a].map((v,k)=>(v+points[b][k])/2));}}
  if(!mids.size)return{points,faces};const next=[];
  for(const t of faces){const m=t.map((a,j)=>mids.get([a,t[(j+1)%3]].sort((a,b)=>a-b).join(':'))),count=m.filter(v=>v!==undefined).length;
   if(!count){next.push(t);continue;}
   if(count===3){const[a,b,c]=t,[ab,bc,ca]=m;next.push([a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]);continue;}
   if(count===1){const j=m.findIndex(v=>v!==undefined),a=t[j],b=t[(j+1)%3],c=t[(j+2)%3];next.push([a,m[j],c],[m[j],b,c]);continue;}
   const j=m.findIndex((v,k)=>v!==undefined&&m[(k+1)%3]!==undefined),a=t[j],b=t[(j+1)%3],c=t[(j+2)%3],ab=m[j],bc=m[(j+1)%3];next.push([b,bc,ab]);
   if(Math.hypot(...sub(points[a],points[bc]))<Math.hypot(...sub(points[ab],points[c])))next.push([a,ab,bc],[a,bc,c]);else next.push([a,ab,c],[ab,bc,c]);
  }faces=next;
 }throw Error('Shoulder refinement exceeded bounded rounds');
}
export function edgeAnchors(p,index,removed,retained){
 const weld=new Map(),v=p.map(q=>{const k=q.join(',');if(!weld.has(k))weld.set(k,weld.size);return weld.get(k);}),edges=new Map();
 for(let id=0;id<index.length/3;id++){if(!removed.has(id)&&!retained.has(id))continue;const ids=index.slice(id*3,id*3+3);for(let j=0;j<3;j++){const a=ids[j],b=ids[(j+1)%3],k=[v[a],v[b]].sort((a,b)=>a-b).join(':');if(!edges.has(k))edges.set(k,{a:p[a],b:p[b],removed:[],retained:[]});edges.get(k)[removed.has(id)?'removed':'retained'].push(id);}}
 return[...edges.values()].filter(e=>e.removed.length&&e.retained.length);
}
export function shoulderSurface(sections,anchors){
 const field=(x,k)=>{let i=0;while(i<sections.length-2&&x>sections[i+1].x)i++;const a=sections[i],b=sections[i+1],t=Math.max(0,Math.min(1,(x-a.x)/(b.x-a.x)));return a[k]+(b[k]-a[k])*t;},nominal=(x,z)=>{const d=Math.abs(z)-field(x,'halfWidth');return field(x,'baseY')-.30*d-1.5*d*d;};
 return(x,z)=>{const target=nominal(x,z);let nearest=null;for(const e of anchors){const a=[e.a[0],e.a[2]],b=[e.b[0],e.b[2]],d=sub(b,a),t=Math.max(0,Math.min(1,dot(sub([x,z],a),d)/(dot(d,d)||1))),q=a.map((v,k)=>v+d[k]*t),distance=Math.hypot(x-q[0],z-q[1]),y=e.a[1]+(e.b[1]-e.a[1])*t;if(!nearest||distance<nearest.distance)nearest={distance,y,q};}if(!nearest||nearest.distance>=.014)return target;const t=1-nearest.distance/.014,w=t*t*(3-2*t);return target+(nearest.y-nominal(...nearest.q))*w;};
}
