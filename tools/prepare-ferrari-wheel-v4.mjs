// Isolated V4 selector geometry study. Default: rebuild with paired local atlas.
// --artwork-only writes editable SVG/render HTML; no model or runtime install.
// Exact source grips/non-wheel rig preserved; approximate visible-front traces.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {selectorAtlas,selectorGeometry} from '../assets/f1-2026/wheel-refinement/geometry-pilot/v4/selector-geometry.mjs';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url),THREE=require(path.join(root,'vendor/three.min.js'));
const directory='assets/f1-2026/wheel-refinement/geometry-pilot/v4',out=path.join(root,directory);fs.mkdirSync(out,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),sourceFile='vendor/f1-models/ferrari-pov-driver.glb',source=fs.readFileSync(path.join(root,sourceFile)),sourcePin='44cc20a10643a9effe1f2d3395294a7e0e3862bc1166c6ed947d70f4c5c89b1e';
const inputPins=JSON.parse(fs.readFileSync(path.join(out,'input-pins.json')));for(const pin of [...inputPins.copiedInputs,...inputPins.newShapeInputs,inputPins.sourceV3,inputPins.sourceV3b,inputPins.sourceV3c])assert.equal(sha(fs.readFileSync(path.join(root,pin.file))),pin.sha256,'Frozen V3 input changed: '+pin.file);assert.equal(sha(fs.readFileSync(path.join(root,inputPins.sourceRecipe.archivedCopy))),inputPins.sourceRecipe.sha256);
assert.equal(sha(source),sourcePin,'Source changed; use the preserved original rather than an installed pilot');
const jsonLength=source.readUInt32LE(12),original=JSON.parse(source.toString('utf8',20,20+jsonLength)),doc=structuredClone(original),binOffset=28+jsonLength,binLength=source.readUInt32LE(20+jsonLength),sourceBin=source.subarray(binOffset,binOffset+binLength);
const layoutBytes=fs.readFileSync(path.join(root,'assets/f1-2026/wheel-refinement/geometry-pilot/v4/layout.json')),layout=JSON.parse(layoutBytes),componentBytes=fs.readFileSync(path.join(root,'assets/f1-2026/wheel-refinement/source-components.json')),components=JSON.parse(componentBytes);
assert.equal(components.source.sha256,sourcePin);assert.equal(sha(fs.readFileSync(path.join(root,layout.source.file))),layout.source.sha256);
const wheel=doc.nodes.find(n=>n.name==='ferrari_wheel_rigid');assert.equal(wheel.mesh,3);const oldPrimitive=original.meshes[3].primitives[0];
function bytesOf(index){const a=original.accessors[index],v=original.bufferViews[a.bufferView],n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type],s={5121:1,5123:2,5125:4,5126:4}[a.componentType],start=(v.byteOffset||0)+(a.byteOffset||0);assert(!v.byteStride);return sourceBin.subarray(start,start+a.count*n*s);}
const oldIndicesBytes=bytesOf(oldPrimitive.indices),oldIndices=Array.from({length:oldIndicesBytes.length/2},(_,i)=>oldIndicesBytes.readUInt16LE(i*2));
const sourcePositions=bytesOf(oldPrimitive.attributes.POSITION),sourceNormals=bytesOf(oldPrimitive.attributes.NORMAL),sourceUv=bytesOf(oldPrimitive.attributes.TEXCOORD_0);
const grips=components.grip_candidates.map(g=>({...g,indices:g.source_triangle_ids.flatMap(t=>oldIndices.slice(t*3,t*3+3))}));
assert.deepEqual(grips.map(g=>g.component_id).sort(),['E-100nm-002','E-100nm-006']);
const gripIds=new Set(grips.flatMap(g=>g.source_triangle_ids));assert.equal(gripIds.size,5530);
const artworkOnly=process.argv.includes('--artwork-only');if(!artworkOnly&&!process.argv.includes('--texture'))process.argv.push('--texture',directory+'/atlas.png');
const textureArgument=process.argv.indexOf('--texture');let texture=null,textureBytes=null;
if(textureArgument!==-1){const filename=process.argv[textureArgument+1];assert(filename,'--texture requires the authored atlas PNG');const f=path.resolve(root,filename);textureBytes=fs.readFileSync(f);assert(textureBytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));assert.deepEqual([textureBytes.readUInt32BE(16),textureBytes.readUInt32BE(20)],[2048,2048]);const raster=JSON.parse(fs.readFileSync(path.join(out,'atlas-raster.json')));assert.equal(sha(textureBytes),raster.pngSha256,'Stale V3c raster PNG');texture={file:path.relative(root,f).replaceAll('\\','/'),sha256:sha(textureBytes),bytes:textureBytes.length};}
const selectorStudy=JSON.parse(fs.readFileSync(path.join(out,'selector-shapes.json')));
const W=2048,H=2048,tiles={},tileEntries=[];
tiles.carbon={x:0,y:0,w:1024,h:1024};
for(const [i,name] of ['metal','rubber','black','back'].entries())tiles[name]={x:1024+i%4*256,y:Math.floor(i/4)*256,w:256,h:256};
let nextTile=0;function tile(name){if(tiles[name])return tiles[name];const t={x:(nextTile%8)*256,y:1024+Math.floor(nextTile/8)*256,w:256,h:256};assert(t.y+256<=H);nextTile++;tiles[name]=t;return t;}
for(const control of layout.controls)tile(control.id);for(const feature of layout.ambiguous_round_features)tile(feature.id);for(const label of layout.labels.filter(l=>l.text!==null))tile(label.id);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),num=x=>Number(x.toFixed(6));
let weave='';for(let y=0;y<4;y++)for(let x=0;x<4;x++){
 const horizontal=((x-y+4)%4)<2,px=x*4,py=y*4;
 weave+=`<rect x="${px}" y="${py}" width="4" height="4" fill="${horizontal?'#1b2228':'#10171c'}"/>`;
 for(const offset of [.8,1.8,2.8])weave+=horizontal?`<path d="M${px},${py+offset}h4" stroke="#242a30" stroke-width=".55" opacity=".8"/>`:`<path d="M${px+offset},${py}v4" stroke="#242a30" stroke-width=".55" opacity=".5"/>`;
 weave+=horizontal?`<path d="M${px},${py+3.7}h4" stroke="#0b0f12" stroke-width=".6"/>`:`<path d="M${px+3.7},${py}v4" stroke="#0b0f12" stroke-width=".6"/>`;
}
let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" viewBox="0 0 2048 2048"><title>Authored per-part SF-26 geometry-pilot v3 atlas</title><desc>No photo pixels. Each cap, roller, dial and confirmed label has its own UV0 tile. Uncertain cap symbols and full dial sequences remain blank. V2 uses a 16px two-over-two dark twill weave and the exact official header paths with a red symbol and white wordmark.</desc><defs><pattern id="carbon" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#0b0f12"/>${weave}</pattern></defs><rect x="0" y="0" width="1024" height="1024" fill="url(#carbon)"/>`;
const baseColors={metal:'#42494c',rubber:'#343a3b',black:'#020405',back:'#14191c'};
for(const [name,color] of Object.entries(baseColors)){const t=tiles[name];svg+=`<rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" fill="${color}"/>`;}
const dialColors={B01:['#d4d6ca','#42649b','#438039','#c6b643','#9c4234'],B02:['#d4d6ca','#cab548','#9f542f','#3d7645','#405e89'],B03:['#d4d6ca','#42823c','#a34734','#c7b64c']};
for(const c of layout.controls){const t=tiles[c.id],cx=t.x+128,cy=t.y+128;svg+=`<g id="tile-${c.id}"><rect x="${t.x}" y="${t.y}" width="256" height="256" fill="${c.color.display_swatch_estimate}"/>`;
 if(c.id==='B02'){svg+=selectorAtlas(selectorStudy,t);}
 else if(c.kind==='rotary-selector'){
  svg+=`<rect x="${t.x}" y="${t.y}" width="256" height="256" fill="#1b2020"/>`;
  const colors=c.id==='B01'?['#2551aa','#4e9c34','#d6c73e','#ba7d2c','#a42e29',...Array(7).fill('#dadbd3')]:c.id==='B03'?['#a2342c','#ba3c2c','#d0bb3b','#d3c542','#cec34e','#a9b641',...Array(6).fill('#489e38')]:['#d5d7ca','#c7ba40','#a15a2c','#9d302f','#a3ad34','#3c8e47','#3672a1','#54539d','#934e32','#b0ac36'];
  for(let i=0;i<colors.length;i++){const centerAngle=-Math.PI/2+i/colors.length*Math.PI*2,a=centerAngle-Math.PI/colors.length,b=centerAngle+Math.PI/colors.length,p=[cx+116*Math.cos(a),cy+116*Math.sin(a)],q=[cx+116*Math.cos(b),cy+116*Math.sin(b)];svg+=`<path d="M${cx},${cy}L${num(p[0])},${num(p[1])}A116 116 0 0 1 ${num(q[0])},${num(q[1])}Z" fill="${colors[i]}"/>`;}
  for(const digit of layout.v3_observation.selectorDigits[c.id]||[]){const a=-Math.PI/2+(digit-1)/12*Math.PI*2;svg+=`<text x="${num(cx+98*Math.cos(a))}" y="${num(cy+98*Math.sin(a)+9)}" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="28" fill="${c.id==='B01'&&digit===1?'#f3f3ec':'#10140e'}">${digit}</text>`;}
 }
 if(c.id==='L01'||c.id==='R03'){
  const trace=c.id==='L01'?'M25 76V25H40L62 54V25H77V76H62L40 48V76Z':'M25 76V25H61C84 25 85 56 62 58H41V76ZM41 38V46H60C68 46 68 38 60 38Z';
  svg+=`<svg x="${t.x+28}" y="${t.y+28}" width="200" height="200" viewBox="0 0 100 100"><path d="${trace}" fill="#0a100e" fill-rule="evenodd"/></svg>`;
 }else if(c.kind.includes('roller')){
  const vertical=c.kind==='vertical-thumb-roller',digits=c.id==='L06'?['2','1']:c.id==='R06'?['4','5']:[];
  const segments=vertical?2:6;for(let i=0;i<segments;i++){const fill=vertical?(i===0?'#dfc573':'#c1b962'):(i%3===0?'#111813':i%3===1?'#d2b75b':'#e0dfd1');svg+=`<rect x="${t.x+(vertical?0:i*256/segments)}" y="${t.y+(vertical?i*256/segments:0)}" width="${vertical?256:256/segments}" height="${vertical?256/segments:256}" fill="${fill}" stroke="#272d25" stroke-width="8"/>`;if(digits[i])svg+=`<text x="${t.x+128}" y="${t.y+i*128+90}" text-anchor="middle" font-family="Arial,sans-serif" font-size="72" fill="#2a2d21">${digits[i]}</text>`;}
 }else if(c.face_text.accepted){const size=c.face_text.accepted.length>2?55:88;svg+=`<text x="${cx}" y="${cy+size*.34}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="700" fill="${c.id==='R05'?'#f1efe9':'#111611'}">${esc(c.face_text.accepted)}</text>`;}
 svg+='</g>';
}
for(const f of layout.ambiguous_round_features){const t=tiles[f.id];svg+=`<rect x="${t.x}" y="${t.y}" width="256" height="256" fill="#285d31"/>`;}
const sponsorFile='assets/f1-2026/decals/ferrari/unicredit-official-white.svg',sponsor=fs.readFileSync(path.join(root,sponsorFile),'utf8'),sourceSponsorInner=sponsor.slice(sponsor.indexOf('>',sponsor.indexOf('<svg'))+1,sponsor.lastIndexOf('</svg>'));
// The first inner group contains exactly the two circular-symbol paths. Add only
// a group class/CSS colour: all original path elements (including d data) stay exact.
const sponsorInner=sourceSponsorInner.replace(/<g>/,'<g class="unicredit-symbol-red">')+'<style>.unicredit-symbol-red .st0{fill:#e32636;}</style>';
const sponsorPaths=[...sponsor.matchAll(/<path\b[^>]*>/g)].map(m=>m[0]);assert(sponsorPaths.length>3);
for(const label of layout.labels.filter(l=>l.text!==null)){
 const t=tiles[label.id];if(label.kind==='unreadable-legend'){svg+=`<rect x="${t.x}" y="${t.y}" width="256" height="256" fill="${label.color_swatch}"/>`;}else if(label.text==='UniCredit'){
  svg+=`<svg x="${t.x+8}" y="${t.y+100}" width="240" height="47" viewBox="0 0 452.6 87.8">${sponsorInner}</svg>`;
 }else{
  if(label.text==='RACE')svg+=`<rect x="${t.x+8}" y="${t.y+80}" width="240" height="96" rx="3" fill="#d5d7ca"/>`;
  const size=label.text.length>3?66:80;svg+=`<text x="${t.x+128}" y="${t.y+128+size*.34}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="700" fill="${['RACE','BOX','PS1'].includes(label.text)?'#101610':'#d8dcd6'}">${esc(label.text)}</text>`;
 }
}
svg+='</svg>\n';const oldAtlas=fs.readFileSync(path.join(out,'baseline-v3c-atlas.svg'),'utf8'),oldTile=oldAtlas.match(/<g id="tile-B02">[\s\S]*?<\/g>/)?.[0];assert(oldTile);const normalizedSvg=svg.replace(/<g id="tile-B02">[\s\S]*?<\/g>/,oldTile);assert.equal(normalizedSvg,oldAtlas,'Only B02 atlas group may differ');if(texture)assert.equal(sha(Buffer.from(svg)),JSON.parse(fs.readFileSync(path.join(out,'atlas-raster.json'))).svgSha256,'Stale V3c SVG/raster pairing');fs.writeFileSync(path.join(out,'atlas.svg'),svg);
fs.writeFileSync(path.join(out,'render-atlas.html'),`<!doctype html><html><meta charset="utf-8"><title>SF-26 geometry atlas render</title><style>body{margin:0;background:#27303a;color:white;font:14px system-ui}canvas{display:block;width:min(100vw,1024px);height:auto}p{padding:8px}</style><p id="status">Rasterizing authored part atlas…</p><canvas width="2048" height="2048"></canvas><script>(async()=>{let url;try{const r=await fetch('atlas.svg');if(!r.ok)throw Error('SVG HTTP '+r.status);url=URL.createObjectURL(new Blob([await r.text()],{type:'image/svg+xml'}));const i=new Image();await new Promise((resolve,reject)=>{i.onload=resolve;i.onerror=()=>reject(Error('SVG decode failed'));i.src=url;});const c=document.querySelector('canvas');c.getContext('2d').drawImage(i,0,0,2048,2048);window.wheelAtlasPngDataUrl=c.toDataURL('image/png');document.body.dataset.ready='true';document.querySelector('#status').textContent='Ready: authored2048×2048 atlasPNG; no photo pixels.';}catch(e){window.wheelAtlasError=e.message;document.body.dataset.ready='fail';document.querySelector('#status').textContent=e.message;}finally{if(url)URL.revokeObjectURL(url);}})();</script></html>\n`);
if(artworkOnly){console.log(JSON.stringify({file:directory+'/atlas.svg',sha256:sha(Buffer.from(svg)),changed:'Only B02 tile: approximate observed sectors and RACE/BOX/PS1 on actual dial face; header and other artwork exact'}));process.exit(0);}
const h=layout.projection.image_to_face_uv_homography;
function imageUv([x,y]){const w=h[6]*x+h[7]*y+h[8];return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w];}
function pixelYZ(p){const[u,v]=imageUv(p);return[.057-v*.052,-.040+u*.080];}
function controlDimensions(c){const[cy,cz]=pixelYZ(c.center_px),[rx,ry]=c.cap_or_visible_dial_radii_px||c.radii_px,left=pixelYZ([c.center_px[0]-rx,c.center_px[1]]),right=pixelYZ([c.center_px[0]+rx,c.center_px[1]]),top=pixelYZ([c.center_px[0],c.center_px[1]-ry]),bottom=pixelYZ([c.center_px[0],c.center_px[1]+ry]);return{cy,cz,ry:Math.abs(top[0]-bottom[0])/2,rz:Math.abs(right[1]-left[1])/2};}
function tileUv(name,u,v){const t=tiles[name],pad=3;return[(t.x+pad+u*(t.w-2*pad))/W,(t.y+pad+v*(t.h-2*pad))/H];}
const toLinear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
function rgb(hex){return[1,3,5].map(i=>toLinear(parseInt(hex.slice(i,i+2),16)/255));}
const materialSpec={carbon:{hex:'#0b0f12',rough:.52,metal:.06},back:{hex:'#14191c',rough:.78,metal:.03},metal:{hex:'#42494c',rough:.45,metal:.35},rubber:{hex:'#343a3b',rough:.94,metal:0},caps:{hex:'#ffffff',rough:.58,metal:.02},glass:{hex:'#020405',rough:.14,metal:0},labels:{hex:'#ffffff',rough:.72,metal:0}};
const groups=Object.fromEntries(Object.keys(materialSpec).map(name=>[name,{positions:[],normals:[],uvs:[],colors:[],indices:[],parts:[]}]));
const cross=(a,b,c)=>{const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);return[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];};
let activePart=null;const parts=[];
function begin(id,material,metadata={}){const g=groups[material];activePart={id,material,triangle_start:g.indices.length/3,metadata,bounds_min:[Infinity,Infinity,Infinity],bounds_max:[-Infinity,-Infinity,-Infinity]};}
function end(){const g=groups[activePart.material];activePart.triangle_count=g.indices.length/3-activePart.triangle_start;g.parts.push(activePart);parts.push(activePart);activePart=null;}
function triangle(a,b,c,ua,ub,uc,desired=null,color=null){
 const g=groups[activePart.material];let n=cross(a,b,c);if(desired&&n.reduce((s,x,i)=>s+x*desired[i],0)<0){[b,c]=[c,b];[ub,uc]=[uc,ub];n=n.map(x=>-x);}
 const length=Math.hypot(...n);if(length<1e-14)return;n=n.map(x=>x/length);const rgbValue=texture?[1,1,1]:color?rgb(color):rgb(materialSpec[activePart.material].hex);
 for(const [p,uv] of [[a,ua],[b,ub],[c,uc]]){const index=g.positions.length/3;g.positions.push(...p);g.normals.push(...n);g.uvs.push(...uv);g.colors.push(...rgbValue);g.indices.push(index);for(let i=0;i<3;i++){activePart.bounds_min[i]=Math.min(activePart.bounds_min[i],p[i]);activePart.bounds_max[i]=Math.max(activePart.bounds_max[i],p[i]);}}
}
function quad(a,b,c,d,uv,desired,color){triangle(a,b,c,uv[0],uv[1],uv[2],desired,color);triangle(a,c,d,uv[0],uv[2],uv[3],desired,color);}
const constantUv=name=>tileUv(name,.08,.08);
function plateUv(y,z){return tileUv('carbon',(z+.145)/.29,(.105-y)/.19);}
function box(id,x0,x1,y0,y1,z0,z1,material='carbon',tileName=material){
 begin(id,material,{inferred:true});const V=(x,y,z)=>[x,y,z],uv=[tileUv(tileName,0,0),tileUv(tileName,1,0),tileUv(tileName,1,1),tileUv(tileName,0,1)];
 quad(V(x0,y1,z0),V(x0,y1,z1),V(x0,y0,z1),V(x0,y0,z0),uv,[-1,0,0]);quad(V(x1,y1,z1),V(x1,y1,z0),V(x1,y0,z0),V(x1,y0,z1),uv,[1,0,0]);
 quad(V(x0,y1,z1),V(x0,y1,z0),V(x1,y1,z0),V(x1,y1,z1),uv,[0,1,0]);quad(V(x0,y0,z0),V(x0,y0,z1),V(x1,y0,z1),V(x1,y0,z0),uv,[0,-1,0]);
 quad(V(x0,y0,z0),V(x1,y0,z0),V(x1,y1,z0),V(x0,y1,z0),uv,[0,0,-1]);quad(V(x0,y1,z1),V(x1,y1,z1),V(x1,y0,z1),V(x0,y0,z1),uv,[0,0,1]);end();
}
const outlinePixels=[...layout.shapes.whole_wheel_outline.points_px.slice(0,20),[1904,1160],[1851,1154],[1802,1139],[1782,1155],[1798,1202],[1777,1252],[1762,1298],[1722,1302],[1468,1299],[1447,1290],[1420,1237],[1424,1199],[1445,1154],[1422,1138],[1370,1156],[1310,1160]];
const rawOutline=outlinePixels.map(pixelYZ).map(([y,z])=>{const sign=Math.sign(z),a=Math.abs(z);return[y,sign*(a>.08?.08+(a-.08)*1.38:a)];});
// Only round the upper/outer carbon contour. The two wing attachment endpoints,
// lower attachment necks, LCD and every control centre keep their v1 coordinates.
const upperCurve=new THREE.CatmullRomCurve3(rawOutline.slice(0,20).map(([y,z])=>new THREE.Vector3(z,y,0)),false,'catmullrom',.25);
const upperSpline=upperCurve.getPoints(76).map(p=>[p.y,p.x]);upperSpline[0]=rawOutline[0].slice();upperSpline[upperSpline.length-1]=rawOutline[19].slice();
const outline=[...upperSpline,...rawOutline.slice(20)];
const center=outline.reduce((s,p)=>s.map((x,k)=>x+p[k]/outline.length),[0,0]);
const inset=outline.map(p=>{const dy=p[0]-center[0],dz=p[1]-center[1],length=Math.hypot(dy,dz);return[p[0]-.0008*dy/length,p[1]-.0008*dz/length];});
const faceTriangles=THREE.ShapeUtils.triangulateShape(inset.map(([y,z])=>new THREE.Vector2(z,y)),[]);
begin('clean_carbon_faceplate','carbon',{front_x:-.040,back_x:-.034,thickness_m:.006,bevel_m:.0008,lcd_registration:'Existing Y/Z bounds; dimensions inferred',outer_wing_width_accommodation:'Only outer contour |Z|>80mm extended by38% of excess width to meet preserved source grip tops; controls retain ledger registration.'});
for(const [a,b,c] of faceTriangles){const ids=[a,b,c],front=ids.map(i=>[-.040,...inset[i]]),uv=ids.map(i=>plateUv(...inset[i]));triangle(...front,...uv,[-1,0,0]);}
for(let i=0;i<outline.length;i++){const j=(i+1)%outline.length,p=outline[i],q=outline[j],ip=inset[i],iq=inset[j],uv=[plateUv(...ip),plateUv(...iq),plateUv(...q),plateUv(...p)];quad([-.040,...ip],[-.040,...iq],[-.0392,...q],[-.0392,...p],uv,null);quad([-.0392,...p],[-.0392,...q],[-.0348,...q],[-.0348,...p],[plateUv(...p),plateUv(...q),plateUv(...q),plateUv(...p)],null);}
end();
begin('clean_backing_plate','back',{inferred:true});for(const [a,b,c] of faceTriangles){const ids=[a,b,c],points=ids.map(i=>[-.034,...inset[i]]),uv=ids.map(()=>constantUv('back'));triangle(...points,...uv,[1,0,0]);}
for(let i=0;i<outline.length;i++){const j=(i+1)%outline.length,p=outline[i],q=outline[j],ip=inset[i],iq=inset[j],uv=Array.from({length:4},()=>constantUv('back'));quad([-.0348,...p],[-.0348,...q],[-.034,...iq],[-.034,...ip],uv,null);}
end();
// Elliptical beveled discs: actual geometry for caps/collars, not projected paint.
function disc(id,cy,cz,ry,rz,front,depth,material,tileName,color=null,segments=40){
 begin(id,material,{center:[front,cy,cz],radii_yz:[ry,rz],depth_m:depth,inferred_depth:true});
 const back=front+depth,rings=[[front,.86],[front+.0006,1],[back-.0003,1],[back,.94]],point=(x,r,a)=>[x,cy+Math.cos(a)*ry*r,cz+Math.sin(a)*rz*r];
 const capUv=(r,a)=>tileUv(tileName,.5+Math.sin(a)*r*.46,.5-Math.cos(a)*r*.46),sideUv=constantUv(tileName);
 for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;triangle([front,cy,cz],point(front,.86,b),point(front,.86,a),tileUv(tileName,.5,.5),capUv(.86,b),capUv(.86,a),[-1,0,0],color);
  for(let j=0;j<rings.length-1;j++){const[x,r]=rings[j],[xx,rr]=rings[j+1];quad(point(x,r,a),point(x,r,b),point(xx,rr,b),point(xx,rr,a),[capUv(r,a),capUv(r,b),sideUv,sideUv],null,color);}
  triangle([back,cy,cz],point(back,.94,a),point(back,.94,b),sideUv,sideUv,sideUv,[1,0,0],color);
 }end();
}
disc('inferred_quick_release_hub',-.003,0,.018,.018,-.027,.065,'back','back',null,48);
box('LCD_glass',-.0408,-.0402,.005,.057,-.040,.040,'glass','black');
// Bezel bars leave the exact source LCD Y/Z area open for a future live surface.
box('LCD_bezel_top',-.041,-.036,.057,.060,-.043,.043,'metal','metal');box('LCD_bezel_bottom',-.041,-.036,.002,.005,-.043,.043,'metal','metal');
box('LCD_bezel_left',-.041,-.036,.005,.057,-.043,-.040,'metal','metal');box('LCD_bezel_right',-.041,-.036,.005,.057,.040,.043,'metal','metal');
// The reference does not establish an exact lens count: use one dark recessed strip.
{const box=layout.shapes.shift_light_strip.bbox_px,a=pixelYZ([box[0],box[1]]),b=pixelYZ([box[2],box[3]]);begin('reference_dark_lens_recess','glass',{observed_bbox_px:box,inferred_depth:true});quad([-.0411,a[0],a[1]],[-.0411,a[0],b[1]],[-.0411,b[0],b[1]],[-.0411,b[0],a[1]],Array.from({length:4},()=>constantUv('black')),[-1,0,0]);end();}
for(const [i,xy] of layout.shapes.shift_light_strip.centers_px.entries()){const [y,z]=pixelYZ(xy);disc('upper_dark_lens_'+i,y,z,.0019,.0018,-.0418,.001,'glass','black',null,20);}
for(const [i,yPixel] of [1090,1103,1116].entries()){const [y,z]=pixelYZ([1477,yPixel]);disc('left_edge_dark_lens_'+i,y,z,.0023,.0019,-.0418,.001,'glass','black',null,20);}
function roller(control,d){
 const horizontal=control.kind==='thumb-roller',axis=horizontal?'Z':'Y',length=horizontal?d.rz*2:d.ry*2,radius=horizontal?d.ry:d.rz,cx=-.0425;
 begin(control.id+'_roller','caps',{source_control:control.id,axis,inferred_depth:true,confirmed_text:control.face_text.accepted});
 const segments=48,point=(along,r,a)=>horizontal?[cx+r*Math.cos(a),d.cy+r*Math.sin(a),d.cz+along]:[cx+r*Math.cos(a),d.cy+along,d.cz+r*Math.sin(a)];
 for(let j=0;j<segments;j++){const a=j/segments*Math.PI*2,b=(j+1)/segments*Math.PI*2,ra=radius*(j%2?1:.94),rb=radius*((j+1)%2?1:.94);quad(point(-length/2,ra,a),point(length/2,ra,a),point(length/2,rb,b),point(-length/2,rb,b),horizontal?[tileUv(control.id,0,j/segments),tileUv(control.id,1,j/segments),tileUv(control.id,1,(j+1)/segments),tileUv(control.id,0,(j+1)/segments)]:[tileUv(control.id,1-j/segments,1),tileUv(control.id,1-j/segments,0),tileUv(control.id,1-(j+1)/segments,0),tileUv(control.id,1-(j+1)/segments,1)],null,control.color.display_swatch_estimate);}
 const uv=constantUv(control.id);for(const sign of [-1,1])for(let j=0;j<segments;j++){const a=j/segments*Math.PI*2,b=(j+1)/segments*Math.PI*2;triangle(point(sign*length/2,0,0),point(sign*length/2,radius,a),point(sign*length/2,radius,b),uv,uv,uv,horizontal?[0,0,sign]:[0,sign,0],control.color.display_swatch_estimate);}end();
 const gap=.0005,guard=.0012;
 if(horizontal){for(const sign of [-1,1])box(control.id+'_end_guard_'+sign,cx-radius-.0004,cx+radius+.001,d.cy-radius-guard,d.cy+radius+guard,d.cz+sign*length/2-gap-guard/2,d.cz+sign*length/2-gap+guard/2,'carbon','carbon');}
 else{for(const sign of [-1,1])box(control.id+'_end_guard_'+sign,cx-radius-.0004,cx+radius+.001,d.cy+sign*length/2-guard/2,d.cy+sign*length/2+guard/2,d.cz-radius-guard,d.cz+radius+guard,'carbon','carbon');}
}
const selectors=selectorGeometry({THREE,pixelYZ,tileUv,constantUv,tiles,begin,end,triangle,quad},selectorStudy);
for(const control of layout.controls){
 const d=controlDimensions(control);
 if(control.kind.includes('roller')){roller(control,d);continue;}
 disc(control.id+'_collar',d.cy,d.cz,d.ry+.0014,d.rz+.0014,-.0424,.0042,'metal','metal');
 const rotary=control.kind==='rotary-selector';if(control.id==='B02')selectors.centerFace(d);else disc(control.id+'_cap',d.cy,d.cz,d.ry,d.rz,-.0462,rotary?.0048:.0038,'caps',control.id,control.color.display_swatch_estimate,rotary?56:40);
 if(rotary){
  selectors.knob(control.id,d);
  if(control.id!=='B02')box(control.id+'_pointer',-.0513,-.0508,d.cy+d.ry*.21,d.cy+d.ry*.48,d.cz-.00045,d.cz+.00045,'metal','metal');
 }
}
for(const feature of layout.ambiguous_round_features){const d=controlDimensions(feature);disc(feature.id+'_nonemissive_lens',d.cy,d.cz,d.ry,d.rz,-.0423,.002,'caps',feature.id,'#285d31',32);}
for(const label of layout.labels.filter(l=>l.text!==null&&!['RACE','BOX','PS1'].includes(l.text))){
 const[x1,y1,x2,y2]=label.bbox_px,a=pixelYZ([x1,y1]),b=pixelYZ([x2,y2]);let y0=Math.min(a[0],b[0]),y1m=Math.max(a[0],b[0]),z0=Math.min(a[1],b[1]),z1=Math.max(a[1],b[1]);
 // Text tile has generous transparent margins; map its visible word to the measured box.
 if(label.text==='UniCredit'){const cy=(y0+y1m)/2,cz=(z0+z1)/2,visibleH=y1m-y0,visibleW=z1-z0;y0=cy-visibleH*256/47/2;y1m=cy+visibleH*256/47/2;z0=cz-visibleW*256/240/2;z1=cz+visibleW*256/240/2;}
 else if(label.kind!=='unreadable-legend'){const cy=(y0+y1m)/2,cz=(z0+z1)/2,visibleH=y1m-y0;y0=cy-visibleH*2.5/2;y1m=cy+visibleH*2.5/2;z0=cz-(z1-z0)*1.1/2;z1=cz+(z1-z0)*1.1/2;}
 begin(label.id+'_confirmed_label','labels',{text:label.text,observed_bbox_px:label.bbox_px,registration:'Per-part UV0; no planar texture projected onto unrelated control caps'});
 const labelX=['RACE','BOX','PS1'].includes(label.text)?-.0464:-.0403;
 quad([labelX,y1m,z0],[labelX,y1m,z1],[labelX,y0,z1],[labelX,y0,z0],[tileUv(label.id,0,0),tileUv(label.id,1,0),tileUv(label.id,1,1),tileUv(label.id,0,1)],[-1,0,0]);end();
}
// Append-only GLB authoring. All original source BIN bytes remain an exact prefix.
let binSize=sourceBin.length;const appended=[];function append(data,target){const pad=(4-binSize%4)%4;if(pad){appended.push(Buffer.alloc(pad));binSize+=pad;}const index=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:binSize,byteLength:data.length,...(target?{target}:{})});appended.push(data);binSize+=data.length;return index;}
function floatAccessor(values,type){assert(values.every(Number.isFinite));const data=Buffer.alloc(values.length*4);values.forEach((v,i)=>data.writeFloatLE(v,i*4));const view=append(data,34962),index=doc.accessors.length,n={VEC2:2,VEC3:3,VEC4:4}[type],min=Array(n).fill(Infinity),max=Array(n).fill(-Infinity);values.forEach((v,i)=>{min[i%n]=Math.min(min[i%n],v);max[i%n]=Math.max(max[i%n],v);});doc.accessors.push({bufferView:view,componentType:5126,count:values.length/n,type,min,max});return index;}
function indexAccessor(values){assert(Math.max(...values)<65536);const data=Buffer.alloc(values.length*2);values.forEach((v,i)=>data.writeUInt16LE(v,i*2));const view=append(data,34963),index=doc.accessors.length;doc.accessors.push({bufferView:view,componentType:5123,count:values.length,type:'SCALAR',min:[Math.min(...values)],max:[Math.max(...values)]});return index;}
let atlasTextureIndex=null;if(textureBytes){const view=append(textureBytes),imageIndex=doc.images.length;doc.images.push({bufferView:view,mimeType:'image/png',name:'SF26_Authored_Per_Part_UV0_Atlas'});doc.samplers||=[];const sampler=doc.samplers.length;doc.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071});atlasTextureIndex=doc.textures.length;doc.textures.push({source:imageIndex,sampler});}
const materialIndices={};for(const [name,spec] of Object.entries(materialSpec)){const index=doc.materials.length;materialIndices[name]=index;const pbr={baseColorFactor:[...(texture&&name==='glass'?rgb(spec.hex):[1,1,1]),name==='labels'&&!texture?0:1],metallicFactor:spec.metal,roughnessFactor:spec.rough};if(texture&&name!=='glass')pbr.baseColorTexture={index:atlasTextureIndex,texCoord:0};doc.materials.push({name:'SF26_GEOMETRY_PILOT_'+name.toUpperCase(),doubleSided:true,pbrMetallicRoughness:pbr,...(name==='labels'?{alphaMode:'MASK',alphaCutoff:.5}:{}),extras:{pilot:true,authoredUvSet:0,source:'Reference ledger; geometry/depth inferred'}});}
const gripMaterial=doc.materials.length;doc.materials.push({name:'SF26_SOURCE_EXACT_GRIPS_NEUTRAL_SCALAR',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.02,.025,.028,1],roughnessFactor:.94,metallicFactor:0},extras:{sourceGripTriangleSets:grips.map(g=>g.component_id),originalUv0Retained:true,reason:'Suppress source yellow-rim scraps while preserving exact grip geometry and attachments'}});
const primitives=[];for(const grip of grips)primitives.push({attributes:structuredClone(oldPrimitive.attributes),indices:indexAccessor(grip.indices),material:gripMaterial,extras:{sourceGripComponent:grip.component_id,sourceGripSide:grip.side,positionsByteExact:true}});
let authoredTriangles=0;for(const [name,g] of Object.entries(groups)){if(!g.indices.length)continue;const position=floatAccessor(g.positions,'VEC3'),normal=floatAccessor(g.normals,'VEC3'),uv0=floatAccessor(g.uvs,'VEC2'),color=floatAccessor(g.colors,'VEC3'),indices=indexAccessor(g.indices);primitives.push({attributes:{POSITION:position,NORMAL:normal,TEXCOORD_0:uv0,COLOR_0:color},indices,material:materialIndices[name],extras:{authoredPartRanges:g.parts.map(p=>({id:p.id,triangle_start:p.triangle_start,triangle_count:p.triangle_count}))}});authoredTriangles+=g.indices.length/3;}
doc.meshes[3]={name:'SF26_HARD_SURFACE_REFERENCE_WHEEL_PILOT',primitives};doc.buffers[0].byteLength=binSize;const binary=Buffer.concat([sourceBin,...appended]);assert(binary.subarray(0,sourceBin.length).equals(sourceBin));
assert.deepEqual(doc.nodes,original.nodes);assert.deepEqual(doc.skins,original.skins);assert.deepEqual(doc.animations,original.animations);assert.deepEqual(doc.accessors.slice(0,original.accessors.length),original.accessors);for(let i=0;i<doc.meshes.length;i++)if(i!==3)assert.deepEqual(doc.meshes[i],original.meshes[i]);
const json=Buffer.from(JSON.stringify(doc)),jsonData=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),binData=Buffer.concat([binary,Buffer.alloc((4-binary.length%4)%4)]),header=Buffer.alloc(12),jh=Buffer.alloc(8),bh=Buffer.alloc(8);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jsonData.length+binData.length,8);jh.writeUInt32LE(jsonData.length);jh.write('JSON',4);bh.writeUInt32LE(binData.length);bh.write('BIN\0',4);const pilot=Buffer.concat([header,jh,jsonData,bh,binData]),filename=directory+'/ferrari-driver-geometry-pilot.glb';fs.writeFileSync(path.join(root,filename),pilot);
assert.equal(sha(fs.readFileSync(path.join(root,sourceFile))),sourcePin);
const report={schema_version:1,status:texture?'Textured authored hard-surface pilot; not installed or appearance/contact accepted':'Untextured authored hard-surface pilot; atlas SVG awaits render and embedding',new_tripo_credits:0,source:{file:sourceFile,sha256:sourcePin,bin_bytes:sourceBin.length,bin_sha256:sha(sourceBin)},observation:{layout_sha256:sha(layoutBytes),source_components_sha256:sha(componentBytes),photo_sha256:layout.source.sha256},output:{file:filename,sha256:sha(pilot),bytes:pilot.length},atlas:{file:directory+'/atlas.svg',sha256:sha(Buffer.from(svg)),dimensions_px:[W,H],photo_pixels_used:false,per_part_UV0:true,tiles,texture},official_header_vector:{file:sponsorFile,sha256:sha(Buffer.from(sponsor)),path_elements:sponsorPaths.length,source_path_element_strings_preserved_exact:sponsorPaths.every(p=>svg.includes(p)),variant:'Official all-white mark; source photograph has a red symbol, so this variant still differs.'},grips:grips.map(g=>({side:g.side,id:g.component_id,source_triangles:g.source_triangle_ids.length,source_triangle_ids:g.source_triangle_ids,positions_normals_uv0_unchanged:true,material:'Neutral scalar gray; source UV0 retained',attachments:'Small original rim/screw/ferrule remnants remain; no large original colored cap retained.'})),geometry:{wheel_source_triangles:47383,source_grip_triangles:5530,removed_source_non_grip_triangles:41853,authored_triangles:authoredTriangles,total_wheel_triangles:5530+authoredTriangles,material_primitives:primitives.length,plate_front_x:-.040,plate_back_x:-.034,dimensions_and_depths:'Inferred from one image and existing generated LCD/contact constraints; not measured SF-26 CAD',lcd_bounds:{top_y:.057,bottom_y:.005,left_z:-.04,right_z:.04},live_lcd_suggested_front_x:-.04105,old_generated_face_controls_removed:true,old_false_center_emblem_removed:true,original_back_paddles_retained:false,backing_hub:'Simple inferred backing and hub; no claimed rear-paddle accuracy'},parts,invariants:{glTF_meshes:5,skins:4,bones:doc.skins.reduce((s,p)=>s+p.joints.length,0),clips:doc.animations.length,original_BIN_prefix_byte_exact:true,all_original_accessors_unchanged:true,source_grip_positions_moved:0,non_wheel_mesh_JSON_unchanged:true,node_skin_animation_JSON_unchanged:true,wheel_node_name_and_transform_unchanged:true,installed_driver_unchanged:true,UV1_runtime_hook_required:false},limitations:['This is an authored appearance/geometry pilot, not accurate measured SF-26 engineering geometry.','The original source grip geometry and small attachment remnants remain; exact grip preservation does not prove new control/plate clearances.','Outer wing contour accommodates the wider existing grip constraints; wheel/LCD proportions remain approximate.','Cap/rotary colors use observed color families; unknown markings and complete selector sequences remain blank.','Control depths, plate thickness, guards, dial knobs, backing and hub are inferred.','Shift-light lens count is unestablished; a dark strip is used without invented individual LEDs.','Existing live dashboard surface X must be fitted to the new glass before runtime integration.','Actual native/browser appearance, material joins, steering poses, new geometry/hand collision, back-side visibility and performance remain unqualified.']};
const v1Directory='assets/f1-2026/wheel-refinement/geometry-pilot/v1-preserved',v1Report=JSON.parse(fs.readFileSync(path.join(root,v1Directory,'report.json')));
const unchangedCenters=[];for(const oldPart of v1Report.parts){if(!oldPart.metadata.center)continue;const current=parts.find(p=>p.id===oldPart.id);assert(current,'V1 control missing: '+oldPart.id);assert.deepEqual(current.metadata.center,oldPart.metadata.center,'Control centre changed: '+oldPart.id);unchangedCenters.push({id:oldPart.id,center:current.metadata.center});}
report.version='hard-surface-geometry-v3';report.status=texture?'Textured v3 observed-control refinement pilot; not installed or appearance/contact accepted':'Untextured v3 pilot; atlas SVG awaits render and embedding';
report.material_profile={carbon_pattern_period_px:16,carbon_base_sRGB:'#0b0f12',carbon_thread_sRGB:'#242a30',carbon_roughness:.52,carbon_metallic:.06,source_grip_scalar_linear_rgb:[.02,.025,.028],source_grip_roughness:.94,header_symbol_sRGB:'#e32636',header_wordmark_sRGB:'#ffffff',header_color_measurement:'Observed color roles, not sampled colorimetry'};
report.official_header_vector.variant='Exact official path elements; only first symbol-group CSS is recolored red, while wordmark remains white. Color roles follow the launch photo; red hue is an estimate.';
report.official_header_vector.symbol_group='First nested group: exactly the two original circular-symbol paths; presentation CSS only, no path coordinate edits.';
report.geometry.upper_outline_spline={method:'Open CatmullRomCurve3, catmullrom type, tension0.25,76 intervals over original20 upper/outer contour control points',inferred:true,attachment_ends_yz:[rawOutline[0],rawOutline[19]],sampled_ends_yz:[upperSpline[0],upperSpline[upperSpline.length-1]],attachment_endpoint_movement_m:0,lower_attachment_neck_points_unchanged:rawOutline.slice(20),lcd_and_control_centers_moved:0};
report.comparison_to_v1={preserved_directory:v1Directory,v1_glb_sha256:v1Report.output.sha256,v1_recipe_sha256:sha(fs.readFileSync(path.join(root,v1Directory,'prepare-ferrari-wheel-geometry-v1.mjs'))),unchanged_3d_control_centers:unchangedCenters,source_grip_contact_triangles_unchanged:5530,changed:'Material profile, header symbol color, and inferred smoothing of upper/outer carbon outline only. No additional text or changes to LCD/control centres.'};
report.limitations.push('V2 outline rounding is an inferred shape adjustment, not a measurement; root native/Chrome comparison is still required before accepting it.');
report.v3_observation=layout.v3_observation;report.v2_source={file:'assets/f1-2026/wheel-refinement/geometry-pilot/v2/ferrari-driver-geometry-pilot.glb',sha256:'4c1693ce8253f9fbbba87367b6cb7463a062a65f93b42dfa5c4904ec292d545b',recipe_sha256:'bd17c0d09d18076c48f1123bc353f88d9231a278666d11039bb712b35c760345'};report.geometry.upper_lenses=layout.shapes.shift_light_strip;report.limitations=report.limitations.filter(x=>!x.startsWith('Shift-light lens count'));report.limitations.push('Sixteen manually observed upper lenses plus three visible left-edge lenses; exact engineering layout/right-edge stack remains unqualified. N/P contours and angular selector sectors are approximate manual interpretations. No complete-wheel/control-map acceptance.');
report.version='hard-surface-geometry-v4-selector-study';report.status='UNINSTALLED selector geometry and true-face sector study; native/camera/<=5degree sampled clearance pending';report.v4_selector_study={source_v3c:inputPins.sourceV3c,recipe_sha256:sha(fs.readFileSync(fileURLToPath(import.meta.url))),input_pins_sha256:sha(fs.readFileSync(path.join(out,'input-pins.json'))),shape_inputs:inputPins.newShapeInputs,changed:['Three manually traced selector profiles, B02 broad concave lobed crown and B01/B03 narrower distinct levers','Only B02 cap rebuilt to observed ring/tab outline with colored-sector UV registration','RACE/BOX/PS1 moved into B02 true face tile; free text quads and generic B02 pointer removed'],preserved:['5530 source grip triangles and non-wheel rig/bones/clip','All original control pivot YZ coordinates, LCD/plate/frame and other controls','B01/B03 pointers, all nonselector geometry/materials','Exact official UniCredit header paths; all atlas content outside B02 tile'],limits:['Manual source contours and sector boundaries are approximate; depths/back/surface finish inferred','No global physical scale or camera solution from the photograph','New parts need <=5degree sampled surface-clearance; finite samples are not a volume proof','Unseen words/numbers and rear geometry are not invented']};
delete report.comparison_to_v1;delete report.v2_source;report.v4_selector_study.remaining_label_material='Only LABELS changed to MASK cutoff0.5; other materialobjects exact toV3c';report.v4_selector_study.ink_fit_refinement=selectorStudy.B02face.inkFitRefinement;report.limitations=['Visible-front selector profiles, color-sector outlines and wording placement are approximate manual traces; source/crop and camera mapping are not measured CAD.','Depths, bevels, unseen backs and surface finish are inferred art parameters.','Original grip attachment remnants, full-wheel silhouette/LCD proportions and uncertain glyphs remain baseline limitations.','Unknown words/numbers, hidden controls and exact control functions are not invented.','Exact source grips and rig preservation do not prove new geometry/hand clearance.','New parts require <=5degree sampled surface-clearance; finite samples are not continuous motion or volume proof.','Fresh native/actual-game appearance and MASK text sorting remain subject to review.','The earlier width-scaled13.74mm result is an uncalibrated appearance diagnostic, not measured physical error.'];
fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(out,'parts.json'),JSON.stringify(parts,null,2)+'\n');fs.writeFileSync(path.join(out,'atlas-layout.json'),JSON.stringify({width:W,height:H,tiles,confirmed_text:layout.controls.map(c=>c.face_text.accepted).concat(layout.labels.map(l=>l.text)).filter(x=>x!==null)},null,2)+'\n');
console.log(JSON.stringify({file:filename,textured:!!texture,source_grips:5530,authored_triangles:authoredTriangles,total_wheel_triangles:5530+authoredTriangles,material_primitives:primitives.length,parts:parts.length,render_page:directory+'/render-atlas.html',original_BIN_prefix_preserved:true}));
