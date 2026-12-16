// Uninstalled RB22 launch nose artwork. Existing image/vector sources are never edited.
// node tools/prepare-redbull-nose-artwork.mjs [--rasterize]
// Rasterization requires the dedicated local test Chrome described in test/chrome-cdp.mjs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {sourceAtlas,bakeEdge,encodePNG} from './prepare-redbull-edge-bake.mjs';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'assets/f1-2026/redbull-refinement');
const art=path.join(dir,'artwork/v2');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const sourceFile=path.join(dir,'source/redbull-original.glb'),sourceSha256='10381235cb0613dc2150b2b85053cfb8023a19fc011f039b254ecd71f56dee53';
assert.equal(sha(fs.readFileSync(sourceFile)),sourceSha256,'Immutable original RB22 source is required');
const catalog=JSON.parse(fs.readFileSync(path.join(dir,'sources/catalog.json'),'utf8'));
for(const entry of catalog.entries)assert.equal(sha(fs.readFileSync(path.join(dir,entry.file))),entry.sha256);
fs.mkdirSync(art,{recursive:true});
const layout={
  status:'Uninstalled v2, approximate launch nose layout and bounded atlas-color continuation; not a complete RB22 reconstruction',
  driverVariant:'Max Verstappen number 3, verified in launch01/03/05 and the official launch article. The number is an authored polygon interpretation of the launch01 fin numeral; no direct Max top-nose view is claimed.',
  sourceView:'assets/f1-2026/references/redbull/redbull-launch-02.webp',
  corroboratingDetail:'assets/f1-2026/references/redbull/redbull-launch-04.webp',
  registration:{sourcePhotoDimensions:[3200,1800],frontAxlePhotoX:951,rearAxlePhotoX:2387,centrePhotoY:900,frontAxleModelX:1.7,rearAxleModelX:-1.7,noseTipPhotoX:475,noseTipModelX:2.65,noseRearPhotoX:1240,noseRearModelX:.95,metresPerPhotoPixelX:1.7/765,metresPerPhotoPixelZ:.0023,viewBox:[450,780,940,240],uncertainty:'Manual image readings approximately ±15px; the nose uses separate tip/rear anchors because generated source nose length differs from the launch photo. This registers livery only and moves no source geometry.'},
  edgeBake:{rearPhotoX:[1208,1360],transverseDistance:[76,112],yellowTransitionPhotoX:668,note:'Only base RGB transitions toward the original atlas after Oracle and outside the vector ink. MASK remains .5. No reference-photo pixels or letter blur.'},
  palette:{blue:'#073195',darkBlue:'#08205f',yellow:'#f6c300',red:'#e9091b',white:'#ffffff',note:'Artistic albedo approximations under event lighting; not measured paint values. No metallic or gloss change.'},
  logos:[
    ['oracle',1184,900,140,18.2],['tag-heuer',1082,900,96,83.18],
    ['visa',880,900,61,19.72],['gate',856,900,62,16.11],['at-t',831,900,66,21.56],
    ['avatrade',799,900,62,23.59],['maui-jim',769,900,62,25.65],['carlyle',746,900,60,7.45],
    ['neat',726,900,60,17.19],['pirelli',705,900,60,12.84],['mobil-1',687,900,64,13.72],
    ['ford-racing',500,900,41,20.41]
  ].map(([name,x,y,width,height])=>({name,x,y,width,height,rotation:90})),
  number:{centre:[951,900],circleRadius:58,numberBounds:[922,861,58,78],note:'Red/white angular 3 from fin reference, placed inside the launch-nose white circle seen on Hadjar6. Variant placement remains an inference.'},
  limits:['Logo order/relative placement are manually read from launch02 and confirmed by launch04. Exact typography of number3 and the nose-specific placement are not verified by a direct Max3 overhead.','The official generic sponsor SVGs may differ subtly from car-specific lockups.','Small blue-on-blue checker motifs and flank bull artwork are not reconstructed in this bounded central-panel pilot.','Original generated livery remains outside the added surface.']
};
fs.writeFileSync(path.join(art,'layout.json'),JSON.stringify(layout,null,2)+'\n');
// The numeral is deliberately an editable authored polygon, not a substitute font
// or a claim to official vector artwork. Its white outer keyline follows launch01.
const number='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -5 110 110"><path fill="#e9091b" stroke="#fff" stroke-width="7" stroke-linejoin="miter" d="M12 0H92L79 27H98L64 100H0L13 73H42L50 55H34L46 29H65L70 18H4Z"/></svg>';
fs.writeFileSync(path.join(art,'max-3-authored.svg'),number+'\n');
function embedded(name,x,y,w,h,{blue=false,tag=false}={}){
  const entry=catalog.entries.find(e=>e.name===name);assert(entry,name);
  let data=fs.readFileSync(path.join(dir,entry.file),'utf8').replace(/<\?xml[^>]*>/,'');
  if(blue)data=data.replace(/#fff\b/gi,'#164998');
  // The car uses the Maui signature without the generic website tagline.
  // Crop only in this composition; the source SVG bytes remain untouched.
  if(name==='maui-jim')data=data.replace('viewBox="0 0 53.18 30.65"','viewBox="0 0 53.18 22"');
  const vb=data.match(/viewBox="([^"]+)"/)[1];
  const bg=tag?'<path fill="#17814b" d="M1.37 1.3H37.09V12.87H1.37Z"/><path fill="#e5272e" d="M1.37 14.12H37.09V21.44L19.24 31.84 1.37 21.43Z"/>':'';
  if(tag)data=data.replace(/(<g id="Website">)/,`$1${bg}`);
  // Separate data URLs keep original CSS class names from leaking across logos.
  const backing=blue?`<ellipse cx="0" cy="${-h/2+207/594.9*h}" rx="${552/1195*w}" ry="${207/594.9*h}" fill="#fff"/>`:'';
  return `<g transform="translate(${x} ${y}) rotate(90)">${backing}<image x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" href="data:image/svg+xml;base64,${Buffer.from(data).toString('base64')}" data-source-viewbox="${vb}"/></g>`;
}
const header=`<svg xmlns="http://www.w3.org/2000/svg" width="4700" height="1200" viewBox="450 780 940 240">
<title>Uninstalled RB22 Max3 central nose livery pilot</title>
<desc>Public official team sponsor vectors; approximate launch placement/Max3. Base RGB gets a bounded numeric original-atlas edge continuation in the final PNG. Original source GLB is unchanged.</desc>`;
const background=`<defs><linearGradient id="navy" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#08205f"/><stop offset=".5" stop-color="#073195"/><stop offset="1" stop-color="#08205f"/></linearGradient></defs>
<path fill="url(#navy)" d="M450 780H1390V1020H450Z"/>
<path fill="#f6c300" d="M450 780H668V1020H450Z"/>`;
const graphics=`${layout.logos.map(l=>embedded(l.name,l.x,l.y,l.width,l.height,{blue:l.name==='ford-racing',tag:l.name==='tag-heuer'})).join('\n')}
<circle cx="951" cy="900" r="58" fill="none" stroke="#fff" stroke-width="2.4"/>
<g transform="translate(951 900) rotate(90)"><image x="-39" y="-39" width="78" height="78" href="data:image/svg+xml;base64,${Buffer.from(number).toString('base64')}"/></g>`;
const baseSVG=header+background+'</svg>\n',decalsSVG=header+graphics+'</svg>\n',svg=header+background+graphics+'</svg>\n';
const file=path.join(art,'rb22-max3-nose.svg');fs.writeFileSync(file,svg);
fs.writeFileSync(path.join(art,'base.svg'),baseSVG);fs.writeFileSync(path.join(art,'decals.svg'),decalsSVG);
let edgeMetrics=null;
if(process.argv.includes('--rasterize')){
  const {connect}=await import('../test/chrome-cdp.mjs');const c=await connect();
  try{
    await c.call('Page.navigate',{url:'about:blank'});
    const original=sourceAtlas(sourceFile);
    const urls=[baseSVG,decalsSVG].map(s=>'data:image/svg+xml;base64,'+Buffer.from(s).toString('base64'));urls.push('data:'+original.mimeType+';base64,'+original.image.toString('base64'));
    const images=await c.evaluate(`(async()=>{const result=[];for(const url of ${JSON.stringify(urls)}){const i=new Image();i.src=url;await i.decode();const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const g=c.getContext('2d');g.drawImage(i,0,0);const data=g.getImageData(0,0,c.width,c.height).data;let text='';for(let j=0;j<data.length;j+=32768)text+=String.fromCharCode(...data.subarray(j,j+32768));result.push({width:c.width,height:c.height,rgba:btoa(text)});}return result})()`);
    const baked=bakeEdge({source:sourceFile,layout,width:4700,height:1200,base:Buffer.from(images[0].rgba,'base64'),decals:Buffer.from(images[1].rgba,'base64'),atlas:Buffer.from(images[2].rgba,'base64'),atlasWidth:images[2].width,atlasHeight:images[2].height});edgeMetrics={...baked.metrics,sourceSha256,atlasSha256:sha(original.image)};
    fs.writeFileSync(path.join(art,'rb22-max3-nose.png'),encodePNG(baked.rgba,4700,1200));
    fs.writeFileSync(path.join(art,'edge-bake.json'),JSON.stringify(edgeMetrics,null,2)+'\n');
  }finally{await c.close();}
}
fs.writeFileSync(path.join(art,'provenance.json'),JSON.stringify({status:'Uninstalled v2 art pilot',composer:'tools/prepare-redbull-nose-artwork.mjs',composerSha256:sha(fs.readFileSync(import.meta.filename)),edgeBaker:{file:'tools/prepare-redbull-edge-bake.mjs',sha256:sha(fs.readFileSync(path.join(root,'tools/prepare-redbull-edge-bake.mjs')))},svg:{file:'artwork/v2/rb22-max3-nose.svg',sha256:sha(Buffer.from(svg))},sourceCatalogSha256:sha(fs.readFileSync(path.join(dir,'sources/catalog.json'))),number:{file:'artwork/v2/max-3-authored.svg',method:'Manual, editable polygon interpretation of the Max3 fin shape in official launch01. No font substitution; not an official number vector.'},raster:fs.existsSync(path.join(art,'rb22-max3-nose.png'))?{file:'artwork/v2/rb22-max3-nose.png',sha256:sha(fs.readFileSync(path.join(art,'rb22-max3-nose.png'))),dimensions:[4700,1200],renderer:'Dedicated local Chrome SVG decode; numeric original-atlas color continuation; sharp vector layer composited last'}:null,sourceVectorsUnchanged:true,installed:false},null,2)+'\n');
console.log(JSON.stringify({svg:path.relative(root,file),rasterized:process.argv.includes('--rasterize'),logos:layout.logos.length}));
