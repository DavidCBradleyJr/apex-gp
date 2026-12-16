// Isolated, deterministic, code-authored 2026 slick-tyre study. Never installs.
// node tools/prepare-f1-tyres.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const project=path.resolve(import.meta.dirname,'..'),root=path.join(project,'assets/f1-2026/tyre-refinement');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const checking=process.argv.includes('--check');function write(file,bytes){if(checking)assert(fs.readFileSync(file).equals(Buffer.from(bytes)),'Reproduction mismatch: '+file);else fs.writeFileSync(file,bytes);}
const pirelliBytes=fs.readFileSync(path.join(root,'artwork/pirelli-official-source.svg'));
assert.equal(sha(pirelliBytes),'7b5f41a2afeb9a24390c868b837b3fd2c7861bc6357e6f3516e73d6845c926c1');
const pzeroBytes=fs.readFileSync(path.join(root,'artwork/p-zero-approximate-outline.svg'));
const sourcePaths=svg=>[...svg.matchAll(/<path\b([^>]+)>?/g)].map(m=>({d:m[1].match(/\bd="([^"]+)"/)?.[1],fill:m[1].match(/\bfill="([^"]+)"/)?.[1]})).filter(p=>p.d);
const pirelliPaths=sourcePaths(pirelliBytes.toString()).filter(p=>p.fill==='#E73024').map(p=>p.d);
assert(pirelliPaths.length>=7,'Missing official Pirelli mark geometry');
const pzeroPaths=sourcePaths(pzeroBytes.toString()).map(p=>p.d);

// Only the M/L/H/V/C/Z commands actually used by the two saved path sources.
// Their original coordinates are retained; cubic edges are sampled numerically.
function contours(d){
  const tokens=d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g);let i=0,cmd,p=[0,0],start=[0,0],out=[],line=[];
  const add=q=>{p=q;line.push(q);},number=()=>Number(tokens[i++]);
  const close=()=>{if(line.length>2){if(Math.hypot(line.at(-1)[0]-line[0][0],line.at(-1)[1]-line[0][1])<1e-8)line.pop();out.push(line);}line=[];};
  while(i<tokens.length){if(/^[a-zA-Z]$/.test(tokens[i]))cmd=tokens[i++];const absolute=cmd===cmd.toUpperCase(),kind=cmd.toUpperCase(),xy=()=>{const a=number(),b=number();return absolute?[a,b]:[p[0]+a,p[1]+b];};
    if(kind==='M'){close();add(xy());start=p.slice();cmd=absolute?'L':'l';}
    else if(kind==='L')add(xy());else if(kind==='H'){const x=number();add([absolute?x:p[0]+x,p[1]]);}else if(kind==='V'){const y=number();add([p[0],absolute?y:p[1]+y]);}
    else if(kind==='C'){const a=p.slice(),b=xy(),c=xy(),end=xy();for(let n=1;n<=12;n++){const t=n/12,u=1-t;add([u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*end[0],u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*end[1]]);}}
    else if(kind==='Z'){p=start.slice();close();cmd=undefined;}
    else throw Error('Unsupported vector command '+cmd);
  }close();return out;
}
// A polar SVG atlas preserves the exact saved Pirelli outline source and keeps
// the P ZERO approximation visibly editable. Subdivide straight vector edges
// before polar mapping so long bars follow a continuous circular baseline.
function vectorMark(paths,box,angle,span,low,high){return paths.map(d=>'<path fill="#fff" fill-rule="evenodd" d="'+contours(d).map(loop=>{const sampled=[];for(let i=0;i<loop.length;i++){const a=loop[i],b=loop[(i+1)%loop.length],steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.2));for(let j=0;j<steps;j++){const t=j/steps,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,theta=angle-((x-box[0])/box[2]-.5)*span,r=high-(y-box[1])/box[3]*(high-low);sampled.push([512+r*Math.cos(theta)/.72*1024,512-r*Math.sin(theta)/.72*1024]);}}return sampled.map((p,i)=>(i?'L':'M')+p.map(v=>v.toFixed(4)).join(' ')).join(' ')+'Z';}).join(' ')+'"/>').join('');}
let atlas='<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><title>Authored 2026 slick sidewall pilot, Hard white</title><desc>Exact source Pirelli outline; approximate P ZERO and approximate chequer geometry from official 2026 release image. No font or photo pixels. Polar positioning inferred, not print CAD.</desc>';
atlas+=vectorMark(pirelliPaths,[10.584,8.02637,101.586,22.01563],Math.PI/2,.74,.282,.328)+vectorMark(pzeroPaths,[0,0,254,42],Math.PI*1.5,.90,.284,.326);
function patch(a,b,low,high,lowEnd=low){const points=[];for(let i=0;i<=8;i++){const t=a+(b-a)*i/8;points.push([512+high*Math.cos(t)/.72*1024,512-high*Math.sin(t)/.72*1024]);}for(let i=8;i>=0;i--){const t=a+(b-a)*i/8;const r=low+(lowEnd-low)*i/8;points.push([512+r*Math.cos(t)/.72*1024,512-r*Math.sin(t)/.72*1024]);}return '<path fill="#fff" d="'+points.map((p,i)=>(i?'L':'M')+p.map(v=>v.toFixed(4)).join(' ')).join(' ')+'Z"/>';}
for(const half of [0,Math.PI]){const start=138*Math.PI/180+half,step=5*Math.PI/180;for(let row=0;row<2;row++)for(let c=0;c<6;c++)if((row+c)%2===0)atlas+=patch(start+c*step,start+(c+1)*step,.286+row*.019,.286+(row+1)*.019);const a=168*Math.PI/180+half,b=232*Math.PI/180+half;for(let j=0;j<16;j++){const t=a+(b-a)*j/16,u=a+(b-a)*(j+1)/16;const low=.310+.014*Math.max(0,(j-14)/2),lowEnd=.310+.014*Math.max(0,(j+1-14)/2);atlas+=patch(t,u,low,.324,lowEnd);if([0,4,8,12,15].includes(j))atlas+=patch(t,u,.286,.300);}}
atlas+='</svg>\n';const atlasFile=path.join(root,'artwork/sidewall-hard-atlas.svg');write(atlasFile,Buffer.from(atlas));
if(process.argv.includes('--artwork-only')){console.log('Wrote '+atlasFile);process.exit(0);}
const atlasPng=fs.readFileSync(path.join(root,'artwork/sidewall-hard-atlas.png'));assert.equal(atlasPng.readUInt32BE(16),1024);assert.equal(atlasPng.readUInt32BE(20),1024);const rasterRecord=JSON.parse(fs.readFileSync(path.join(root,'artwork/sidewall-atlas-raster.json')));assert.equal(rasterRecord.svgSha256,sha(Buffer.from(atlas)),'Stale atlas raster input');assert.equal(rasterRecord.pngSha256,sha(atlasPng),'Stale atlas raster output');
function bucket(){return{p:[],n:[],i:[]};}
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function triangle(b,p,n,desiredSide){if(desiredSide){const f=cross(p[1].map((v,k)=>v-p[0][k]),p[2].map((v,k)=>v-p[0][k]));if(f[2]*desiredSide<0){[p[1],p[2]]=[p[2],p[1]];[n[1],n[2]]=[n[2],n[1]];}}const start=b.p.length/3;p.forEach(v=>b.p.push(...v));n.forEach(v=>b.n.push(...v));b.i.push(start,start+1,start+2);}
function profile(R,W){const B=.2286;return[[B,-.44*W],[.238,-.48*W],[.258,-.5*W],[.292,-.496*W],[.318,-.49*W],[R-.02,-.47*W],[R-.008,-.44*W],[R-.002,-.39*W],[R,-.30*W],[R,0],[R,.30*W],[R-.002,.39*W],[R-.008,.44*W],[R-.02,.47*W],[.318,.49*W],[.292,.496*W],[.258,.5*W],[.238,.48*W],[B,.44*W],[B,0]];}
function makeTyre(name,R,W){
  const points=profile(R,W),segments=96,tread=bucket(),wall=bucket(),marks=bucket(),pieces=[];
  for(let j=0;j<points.length;j++)for(let i=0;i<segments;i++){
    const next=(j+1)%points.length,a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
    const point=(j,t)=>[points[j][0]*Math.cos(t),points[j][0]*Math.sin(t),points[j][1]];
    const normal=(j,t)=>{const before=points[(j+points.length-1)%points.length],after=points[(j+1)%points.length],dr=after[0]-before[0],dz=after[1]-before[1],l=Math.hypot(dr,dz);return[dz*Math.cos(t)/l,dz*Math.sin(t)/l,-dr/l];};
    const p=[point(j,a),point(j,b),point(next,a),point(next,b)],n=[normal(j,a),normal(j,b),normal(next,a),normal(next,b)],dest=j>=6&&j<=11?tread:wall;
    triangle(dest,[p[0],p[1],p[2]],[n[0],n[1],n[2]]);triangle(dest,[p[1],p[3],p[2]],[n[1],n[3],n[2]]);
  }

  // Copy actual sidewall triangles to a conforming MASK print layer. The PNG
  // is rasterized only from our editable vector atlas; no photograph pixels.
  marks.uv=[];
  for(let i=0;i<wall.i.length;i+=3){const ids=wall.i.slice(i,i+3),p=ids.map(j=>wall.p.slice(j*3,j*3+3)),n=ids.map(j=>wall.n.slice(j*3,j*3+3)),r=p.map(v=>Math.hypot(v[0],v[1]));
    const side=p.every(v=>v[2]>0)?1:p.every(v=>v[2]<0)?-1:0;
    if(!side||r.some(r=>r<.258-1e-8||r>R-.02+1e-8))continue;
    const first=marks.p.length/3;
    for(let k=0;k<3;k++){const lift=.0003*Math.min(1,Math.max(0,(r[k]-.258)/.015));marks.p.push(...p[k].map((v,j)=>v+n[k][j]*lift));marks.n.push(...n[k]);marks.uv.push(.5+side*p[k][0]/.72,.5-p[k][1]/.72);}
    marks.i.push(first,first+1,first+2);
  }
  pieces.push({role:'compound-color-vector-atlas',method:'Actual copied rubber face positions/normals with 0..0.3mm normal lift, double outward sides, linear XY UV',triangles:marks.i.length/3});
  const count=(tread.i.length+wall.i.length+marks.i.length)/3;assert(count>=4000&&count<=6000,'Tyre triangle budget '+count);
  return{name,R,W,points,tread,wall,marks,pieces,triangles:count};
}
function glb(tyre){const d={asset:{version:'2.0',generator:'Apex local procedural tyre study; uninstalled'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:tyre.name,children:[1,2],extras:{pilot:true,installed:false,nominalDiameterM:tyre.R*2,nominalWidthM:tyre.W,nominalBeadDiameterM:.4572,axle:'local Z',profile:'inferred from manufacturer imagery, not measured CAD',wheelCenter:'open; no rim/hub/brake supplied'}},{name:'smooth_rubber_body',mesh:0},{name:'compound_color_sidewall_marks',mesh:1,extras:{compoundTintRole:true,defaultCompound:'hard',pieces:tyre.pieces}}],materials:[{name:'rubber_tread_art_parameter',pbrMetallicRoughness:{baseColorFactor:[.014,.014,.015,1],metallicFactor:0,roughnessFactor:.83}},{name:'rubber_sidewall_art_parameter',pbrMetallicRoughness:{baseColorFactor:[.011,.012,.013,1],metallicFactor:0,roughnessFactor:.77}},{name:'COMPOUND_TINT_HARD_WHITE',pbrMetallicRoughness:{baseColorFactor:[.85,.85,.85,1],metallicFactor:0,roughnessFactor:.72,baseColorTexture:{index:0}},alphaMode:'MASK',alphaCutoff:.5,extras:{role:'compoundTint',hard:[.85,.85,.85,1],medium:[1,.7,.02,1],soft:[.8,.02,.025,1],tints:'presentation values, not measured manufacturer color'}}],buffers:[{byteLength:0}],bufferViews:[],accessors:[],meshes:[],images:[],textures:[{sampler:0,source:0}],samplers:[{magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071}]};let length=0,chunks=[];
  function append(data,target){const pad=(4-length%4)%4;if(pad){chunks.push(Buffer.alloc(pad));length+=pad;}const i=d.bufferViews.length;d.bufferViews.push({buffer:0,byteOffset:length,byteLength:data.length,target});chunks.push(data);length+=data.length;return i;}
  function attr(data,n){const b=Buffer.alloc(data.length*4);data.forEach((v,i)=>b.writeFloatLE(v,i*4));const i=d.accessors.length;d.accessors.push({bufferView:append(b,34962),componentType:5126,count:data.length/n,type:n===2?'VEC2':'VEC3',min:Array.from({length:n},(_,k)=>Math.min(...data.filter((_,i)=>i%n===k))),max:Array.from({length:n},(_,k)=>Math.max(...data.filter((_,i)=>i%n===k)))});return i;}
  function primitive(b,material){const p=attr(b.p,3),n=attr(b.n,3),data=Buffer.alloc(b.i.length*2);b.i.forEach((v,i)=>data.writeUInt16LE(v,i*2));const index=d.accessors.length;d.accessors.push({bufferView:append(data,34963),componentType:5123,count:b.i.length,type:'SCALAR',min:[0],max:[b.p.length/3-1]});return{attributes:{POSITION:p,NORMAL:n,...(b.uv?{TEXCOORD_0:attr(b.uv,2)}:{})},indices:index,material};}
  d.meshes.push({name:'lathed_rubber',primitives:[primitive(tyre.tread,0),primitive(tyre.wall,1)]},{name:'code_native_vector_markings',primitives:[primitive(tyre.marks,2)]});d.images.push({name:'authored_vector_sidewall_atlas_not_photo',bufferView:append(atlasPng),mimeType:'image/png'});d.buffers[0].byteLength=length;const j=Buffer.from(JSON.stringify(d)),jp=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]),bin=Buffer.concat(chunks),bp=Buffer.concat([bin,Buffer.alloc((4-bin.length%4)%4)]),h=Buffer.alloc(20),bh=Buffer.alloc(8);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+jp.length+bp.length,8);h.writeUInt32LE(jp.length,12);h.write('JSON',16);bh.writeUInt32LE(bp.length);bh.write('BIN\0',4);return Buffer.concat([h,jp,bh,bp]);}
fs.mkdirSync(path.join(root,'models'),{recursive:true});const outputs=[];
for(const[name,R,W]of[['front',.3525,.280],['rear',.355,.375]]){const tyre=makeTyre('2026_'+name+'_slick_pilot',R,W),bytes=glb(tyre),file='models/'+name+'-hard-tyre-pilot.glb';write(path.join(root,file),bytes);outputs.push({file,sha256:sha(bytes),bytes:bytes.length,triangles:tyre.triangles,nominalDiameterM:R*2,nominalWidthM:W,nominalBeadDiameterM:.4572,profile:tyre.points,pieces:tyre.pieces});}
const report={status:'Isolated uninstalled v4 front/rear hard-slick tyre pilot; visual review required',recipe:'tools/prepare-f1-tyres.mjs',recipeSha256:sha(fs.readFileSync(import.meta.filename)),atlas:{svg:'artwork/sidewall-hard-atlas.svg',svgSha256:sha(Buffer.from(atlas)),png:'artwork/sidewall-hard-atlas.png',pngSha256:sha(atlasPng),dimensions:[1024,1024],rgbaUncompressedBytes:4194304,withFullMipChainApproxBytes:5592405,method:'Local Chrome canvas rasterization of our self-contained SVG; zero photographic pixels'},sourceVectors:[{file:'artwork/pirelli-official-source.svg',sha256:sha(pirelliBytes),kind:'Exact official Pirelli paths; original source bytes copied unchanged; paths polar-mapped to authored SVG atlas and rendered white'},{file:'artwork/p-zero-approximate-outline.svg',sha256:sha(pzeroBytes),kind:'Explicitly approximate manual outline from primary three-quarter image; no font or exact supplied-vector claim'}],outputs,limits:['Nominal slick sizes and 18-inch bead only are source-confirmed; detailed cross-section is inferred.','No manufacturer CAD, loaded contact patch, carcass deformation, team rim, brake or hub is provided.','Sidewall print positioning and chequer geometry are approximate hand-read reconstructions.','FSC/tree and tiny regulatory/moulded markings are omitted instead of invented.','All shading/compound color parameters are art estimates.','One locally rasterized vector-art PNG is embedded; zero photographic pixels. P ZERO and chequer placement remain approximate.','No current model, runtime, game, package catalog or pinned original asset is mutated.']};write(path.join(root,'pilot-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(outputs.map(o=>({file:o.file,sha256:o.sha256,bytes:o.bytes,triangles:o.triangles}))));
