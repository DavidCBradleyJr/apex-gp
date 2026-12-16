// Bounded local material pilot. Never changes installed driver, positions, normals,
// grip contact, source UV0, bones, skin weights, node hierarchy or animation bytes.
// Run first without arguments, render the authored SVG with render-faceplate.html,
// then rerun with --texture assets/f1-2026/wheel-refinement/faceplate.png.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),out=path.join(root,'assets/f1-2026/wheel-refinement');
fs.mkdirSync(out,{recursive:true});
const sha=buffer=>crypto.createHash('sha256').update(buffer).digest('hex');
const sourcePath='vendor/f1-models/ferrari-pov-driver.glb',source=fs.readFileSync(path.join(root,sourcePath));
const sourcePin='44cc20a10643a9effe1f2d3395294a7e0e3862bc1166c6ed947d70f4c5c89b1e';assert.equal(sha(source),sourcePin,'Installed source differs: requalify selection before processing');
const layoutBytes=fs.readFileSync(path.join(out,'layout.json')),layout=JSON.parse(layoutBytes);
assert.equal(sha(fs.readFileSync(path.join(root,layout.source.file))),layout.source.sha256,'Pinned observation photograph differs');
const sourceJsonLength=source.readUInt32LE(12),originalDoc=JSON.parse(source.toString('utf8',20,20+sourceJsonLength)),doc=structuredClone(originalDoc);
const sourceBinaryOffset=28+sourceJsonLength,sourceBinaryLength=source.readUInt32LE(20+sourceJsonLength),originalBinary=source.subarray(sourceBinaryOffset,sourceBinaryOffset+sourceBinaryLength);
const wheelNode=doc.nodes.find(n=>n.name==='ferrari_wheel_rigid');assert(wheelNode&&wheelNode.mesh===3);
const wheelMesh=doc.meshes[wheelNode.mesh],originalPrimitive=wheelMesh.primitives[0];assert.equal(wheelMesh.primitives.length,1);
const originalAccessorCount=doc.accessors.length,originalViewCount=doc.bufferViews.length;
function accessorBytes(index){const a=doc.accessors[index],v=doc.bufferViews[a.bufferView],sizes={5121:1,5123:2,5125:4,5126:4},components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};return originalBinary.subarray((v.byteOffset||0)+(a.byteOffset||0),(v.byteOffset||0)+(a.byteOffset||0)+a.count*sizes[a.componentType]*components[a.type]);}
function floats(index,components){const buffer=accessorBytes(index);return Array.from({length:buffer.length/(4*components)},(_,i)=>Array.from({length:components},(_,k)=>buffer.readFloatLE(i*components*4+k*4)));}
const positions=floats(originalPrimitive.attributes.POSITION,3),normals=floats(originalPrimitive.attributes.NORMAL,3),indexBytes=accessorBytes(originalPrimitive.indices),indices=Array.from({length:indexBytes.length/2},(_,i)=>indexBytes.readUInt16LE(i*2));
assert.equal(positions.length,30758);assert.equal(indices.length/3,47383);
const meshCount=doc.meshes.length,skinCount=doc.skins.length,boneCount=doc.skins.reduce((sum,s)=>sum+s.joints.length,0),clipCount=doc.animations.length;
assert.deepEqual([meshCount,skinCount,boneCount,clipCount],[5,4,238,1]);
// Existing live-LCD registration from the preserved runtime profile. This is an
// inferred/generated wheel opening, not a measured SF-26 steering-wheel dimension.
const registration={lcd_left_z:-.040,lcd_right_z:.040,lcd_top_y:.057,lcd_bottom_y:.005,
 atlas_left_z:-.145,atlas_right_z:.145,atlas_top_y:.105,atlas_bottom_y:-.085};
const width=2048,height=1344,H=layout.projection.image_to_face_uv_homography;
function imageUv([x,y]){const w=H[6]*x+H[7]*y+H[8];return[(H[0]*x+H[1]*y+H[2])/w,(H[3]*x+H[4]*y+H[5])/w];}
function faceToYZ([u,v]){return[registration.lcd_top_y-v*(registration.lcd_top_y-registration.lcd_bottom_y),registration.lcd_left_z+u*(registration.lcd_right_z-registration.lcd_left_z)];}
function yzToAtlas(y,z){return[(z-registration.atlas_left_z)/(registration.atlas_right_z-registration.atlas_left_z),(registration.atlas_top_y-y)/(registration.atlas_top_y-registration.atlas_bottom_y)];}
function pixelToSvg(point){const[y,z]=faceToYZ(imageUv(point)),[u,v]=yzToAtlas(y,z);return[u*width,v*height];}
const n=value=>Number(value.toFixed(3)),escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function ellipse(center,radii){const c=pixelToSvg(center),left=pixelToSvg([center[0]-radii[0],center[1]]),right=pixelToSvg([center[0]+radii[0],center[1]]),top=pixelToSvg([center[0],center[1]-radii[1]]),bottom=pixelToSvg([center[0],center[1]+radii[1]]);return{cx:n(c[0]),cy:n(c[1]),rx:n(Math.abs(right[0]-left[0])/2),ry:n(Math.abs(bottom[1]-top[1])/2)};}
function ellipseTag(e,attributes){return `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" ${attributes}/>`;}
let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><title>Authored reference-led SF-26 wheel faceplate pilot</title><desc>Code-native vector art from layout.json; no photographic pixels. Only confirmed observed text is drawn. Control functions, unreadable symbols and full dial sequences are not invented. Registration follows the existing generated LCD opening and is not a physical measurement.</desc><defs><pattern id="quiet-carbon" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#111315"/><path d="M-8 8L8-8M0 16L16 0M8 24L24 8" stroke="#232629" stroke-width="3" opacity=".32"/><path d="M-4 12L12-4M4 20L20 4" stroke="#090b0c" stroke-width="2" opacity=".5"/></pattern></defs><rect width="${width}" height="${height}" fill="url(#quiet-carbon)"/>`;
// Black LCD surface remains behind the game's separate live dashboard overlay.
const lcd=layout.shapes.lcd.outer_bezel_quad_px.map(pixelToSvg);svg+=`<polygon points="${lcd.map(p=>p.map(n).join(',')).join(' ')}" fill="#030405" stroke="#25292c" stroke-width="6"/>`;
const darkLenses=pixelToSvg([1497,1062]),endLenses=pixelToSvg([1710,1062]);
// The exact lens count cannot be established: show a continuous dark strip, not invented individual LEDs.
svg+=`<path d="M${n(darkLenses[0])},${n(darkLenses[1])}L${n(endLenses[0])},${n(endLenses[1])}" fill="none" stroke="#080a0b" stroke-width="16" stroke-linecap="round"/>`;
const multicolor={B01:['#ddddce','#3d66a6','#418537','#d3bb47','#a74532'],B02:['#e0decd','#d2c048','#a9532e','#3f7a43','#46618c'],B03:['#ddddce','#3d8239','#a94332','#d0bd4c']};
const controlsInAtlas=[];
for(const control of layout.controls){
 const e=ellipse(control.center_px,control.cap_or_visible_dial_radii_px),outer=ellipse(control.center_px,control.outer_guard_or_surround_radii_px);
 controlsInAtlas.push({id:control.id,center_image_px:control.center_px,ellipse_atlas_px:e,confirmed_text:control.face_text.accepted});
 svg+=`<g id="${control.id}">${ellipseTag(outer,'fill="#080a0b" stroke="#454a4b" stroke-width="3"')}`;
 if(control.kind==='rotary-selector'){
  const colors=multicolor[control.id],segments=colors.length;
  // Observed color families only: broad, unnumbered sectors. Their exact boundaries
  // and complete sequences remain unqualified in the source observation ledger.
  for(let i=0;i<segments;i++){
   const a=-Math.PI/2+i/segments*Math.PI*2,b=-Math.PI/2+(i+1)/segments*Math.PI*2;
   const p=[e.cx+e.rx*Math.cos(a),e.cy+e.ry*Math.sin(a)],q=[e.cx+e.rx*Math.cos(b),e.cy+e.ry*Math.sin(b)];
   svg+=`<path d="M${e.cx},${e.cy}L${n(p[0])},${n(p[1])}A${e.rx},${e.ry} 0 0 1 ${n(q[0])},${n(q[1])}Z" fill="${colors[i]}" stroke="#1b1e1e" stroke-width="2"/>`;
  }
  svg+=ellipseTag({...e,rx:n(e.rx*.5),ry:n(e.ry*.78)},'fill="#222522" stroke="#555a53" stroke-width="3"');
  svg+=`<path d="M${e.cx},${n(e.cy-e.ry*.67)}v${n(e.ry*.45)}" stroke="#b7baae" stroke-width="4" stroke-linecap="round"/>`;
 }else{
  svg+=ellipseTag(e,`fill="${control.color.display_swatch_estimate}" stroke="#73796e" stroke-width="2"`);
  if(control.kind.includes('roller')){
   for(let j=-2;j<=2;j++){const x=e.cx+j*e.rx*.27;svg+=`<path d="M${n(x)},${n(e.cy-e.ry*.7)}v${n(e.ry*1.4)}" stroke="#383c35" stroke-width="3"/>`;}
  }
 }
 if(control.face_text.accepted){
  const size=Math.min(e.ry*1.2,e.rx*2.4/Math.max(1,control.face_text.accepted.length));
  svg+=`<text x="${e.cx}" y="${n(e.cy+size*.34)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${n(size)}" font-weight="700" fill="${control.id==='R05'?'#f0eee8':'#111611'}">${escape(control.face_text.accepted)}</text>`;
 }
 svg+='</g>';
}
for(const feature of layout.ambiguous_round_features){const e=ellipse(feature.center_px,feature.radii_px);svg+=`<g id="${feature.id}">${ellipseTag({...e,rx:e.rx+3,ry:e.ry+3},'fill="#090c09" stroke="#333c32" stroke-width="2"')}${ellipseTag(e,'fill="#184e23" stroke="#47774a" stroke-width="2"')}</g>`;}
for(const label of layout.labels.filter(label=>label.text!==null)){
 const [x1,y1,x2,y2]=label.bbox_px,p=pixelToSvg([(x1+x2)/2,(y1+y2)/2]),top=pixelToSvg([x1,y1]),bottom=pixelToSvg([x2,y2]);
 const size=Math.min(Math.abs(bottom[1]-top[1])*.76,Math.abs(bottom[0]-top[0])*1.65/label.text.length);
 if(label.text==='RACE'){
  const quad=[[x1,y1],[x2,y1],[x2,y2],[x1,y2]].map(pixelToSvg);
  svg+=`<polygon points="${quad.map(p=>p.map(n).join(',')).join(' ')}" fill="#d5d6c9" stroke="#363a35" stroke-width="2"/>`;
 }
 svg+=`<text id="${label.id}" x="${n(p[0])}" y="${n(p[1]+size*.34)}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${n(size)}" font-weight="700" fill="${label.text==='RACE'?'#111511':'#d8dbd5'}">${escape(label.text)}</text>`;
}
svg+='</svg>\n';fs.writeFileSync(path.join(out,'faceplate.svg'),svg);
fs.writeFileSync(path.join(out,'render-faceplate.html'),`<!doctype html><html><meta charset="utf-8"><title>Authored SF-26 faceplate pilot render</title><style>body{margin:0;background:#171b20;color:white;font:15px system-ui}canvas{display:block;width:min(100vw,1024px);height:auto}p{margin:12px}</style><p id="status">Rasterizing authored SVG only…</p><canvas width="${width}" height="${height}"></canvas><script>(async()=>{let url;try{const response=await fetch('faceplate.svg');if(!response.ok)throw Error('SVG HTTP '+response.status);const text=await response.text();url=URL.createObjectURL(new Blob([text],{type:'image/svg+xml'}));const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('SVG decode failed'));image.src=url;});const canvas=document.querySelector('canvas');canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);window.faceplatePngDataUrl=canvas.toDataURL('image/png');document.body.dataset.ready='true';document.querySelector('#status').textContent='Ready: authored SVG → ${width}×${height} PNG. No photo pixels.';}catch(error){document.body.dataset.ready='fail';window.faceplateRenderError=error.message;document.querySelector('#status').textContent=error.message;}finally{if(url)URL.revokeObjectURL(url);}})();</script></html>\n`);
// Material assignment alone partitions the fixed triangle stream. Neither side
// of a shared edge changes position, so the hand-grip contact remains identical.
const partitions={frontplate:[],grips:[],backside:[]},triangleIds={frontplate:[],grips:[],backside:[]};
for(let k=0;k<indices.length;k+=3){
 const ids=indices.slice(k,k+3),center=[0,1,2].map(j=>ids.reduce((sum,i)=>sum+positions[i][j],0)/3),nx=ids.reduce((sum,i)=>sum+normals[i][0],0)/3;
 const grip=Math.abs(center[2])>.107||(Math.abs(center[2])>.078&&center[1]<-.005);
 const kind=grip?'grips':center[0]<-.012&&nx<.15?'frontplate':'backside';
 partitions[kind].push(...ids);triangleIds[kind].push(k/3);
}
assert.equal(Object.values(partitions).reduce((sum,p)=>sum+p.length,0),indices.length);
assert.equal(new Set(Object.values(triangleIds).flat()).size,47383);
for(const values of Object.values(partitions))assert(values.length>0);
let binaryLength=originalBinary.length;const appended=[];
function append(bytes,target){
 const padding=(4-binaryLength%4)%4;if(padding){appended.push(Buffer.alloc(padding));binaryLength+=padding;}
 const index=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:binaryLength,byteLength:bytes.length,...(target?{target}:{})});appended.push(bytes);binaryLength+=bytes.length;return index;
}
const uv1=Buffer.alloc(positions.length*8);for(let i=0;i<positions.length;i++){const[u,v]=yzToAtlas(positions[i][1],positions[i][2]);uv1.writeFloatLE(u,i*8);uv1.writeFloatLE(v,i*8+4);}
const uvView=append(uv1,34962),uvAccessor=doc.accessors.length;
doc.accessors.push({bufferView:uvView,componentType:5126,count:positions.length,type:'VEC2'});
const frontMaterialIndex=doc.materials.length;
doc.materials.push({name:'SF26_REFERENCE_FACEPLATE_PILOT',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.26,.26,.26,1],metallicFactor:.06,roughnessFactor:.68},extras:{apexUvSet:1,pilot:'Authored reference-led SVG; no source geometry change'}});
doc.materials.push({name:'SF26_NEUTRAL_RUBBER_GRIPS_PILOT',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.09,.105,.10,1],metallicFactor:0,roughnessFactor:.94},extras:{contactGeometry:'Source byte-exact; material only'}});
doc.materials.push({name:'SF26_DARK_CARBON_BACK_PILOT',doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[.012,.015,.017,1],metallicFactor:.04,roughnessFactor:.74}});
const textureArgument=process.argv.indexOf('--texture');let texture=null;
if(textureArgument!==-1){
 const filename=process.argv[textureArgument+1];assert(filename,'--texture requires an authored PNG path');
 const texturePath=path.resolve(root,filename),data=fs.readFileSync(texturePath);
 assert(data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'Faceplate texture must be PNG');
 assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[width,height],'Rasterize the complete authored SVG at its native size');
 const imageView=append(data),imageIndex=doc.images.length;doc.images.push({bufferView:imageView,mimeType:'image/png',name:'Authored_SF26_reference_faceplate'});
 doc.samplers||=[];const samplerIndex=doc.samplers.length;doc.samplers.push({magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071});
 const textureIndex=doc.textures.length;doc.textures.push({source:imageIndex,sampler:samplerIndex});
 doc.materials[frontMaterialIndex].pbrMetallicRoughness.baseColorFactor=[1,1,1,1];
 doc.materials[frontMaterialIndex].pbrMetallicRoughness.baseColorTexture={index:textureIndex,texCoord:1};
 texture={file:path.relative(root,texturePath).replaceAll('\\','/'),sha256:sha(data),bytes:data.length,dimensions_px:[width,height],scope:'Frontplate primitive only; TEXCOORD_1'};
}
wheelMesh.primitives=[];
for(const [part,materialOffset] of [['frontplate',0],['grips',1],['backside',2]]){
 const values=partitions[part],data=Buffer.alloc(values.length*2);values.forEach((value,i)=>data.writeUInt16LE(value,i*2));
 const view=append(data,34963),accessor=doc.accessors.length;doc.accessors.push({bufferView:view,componentType:5123,count:values.length,type:'SCALAR',min:[Math.min(...values)],max:[Math.max(...values)]});
 wheelMesh.primitives.push({attributes:{...originalPrimitive.attributes,TEXCOORD_1:uvAccessor},indices:accessor,material:frontMaterialIndex+materialOffset,extras:{sourceTrianglePartition:part}});
}
doc.buffers[0].byteLength=binaryLength;
const binary=Buffer.concat([originalBinary,...appended]);assert.equal(binary.length,binaryLength);
assert(binary.subarray(0,originalBinary.length).equals(originalBinary),'Source BIN prefix was modified');
assert.deepEqual(doc.accessors.slice(0,originalAccessorCount),originalDoc.accessors);assert.deepEqual(doc.bufferViews.slice(0,originalViewCount),originalDoc.bufferViews);
assert.deepEqual(doc.nodes,originalDoc.nodes);assert.deepEqual(doc.skins,originalDoc.skins);assert.deepEqual(doc.animations,originalDoc.animations);
for(let i=0;i<doc.meshes.length;i++)if(i!==3)assert.deepEqual(doc.meshes[i],originalDoc.meshes[i]);
const json=Buffer.from(JSON.stringify(doc)),jp=(4-json.length%4)%4,bp=(4-binary.length%4)%4,jsonData=Buffer.concat([json,Buffer.alloc(jp,32)]),binData=Buffer.concat([binary,Buffer.alloc(bp)]);
const header=Buffer.alloc(12);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+jsonData.length+binData.length,8);
const jheader=Buffer.alloc(8);jheader.writeUInt32LE(jsonData.length);jheader.write('JSON',4);const bheader=Buffer.alloc(8);bheader.writeUInt32LE(binData.length);bheader.write('BIN\0',4);
const pilot=Buffer.concat([header,jheader,jsonData,bheader,binData]),pilotPath='assets/f1-2026/wheel-refinement/ferrari-driver-faceplate-pilot.glb';fs.writeFileSync(path.join(root,pilotPath),pilot);
assert.equal(sha(fs.readFileSync(path.join(root,sourcePath))),sourcePin,'Installed driver changed');
const report={schema_version:1,status:texture?'Textured material/UV pilot; actual-engine/native appearance and partitions require review':'Valid material/UV pilot; authored SVG awaits PNG render and embedding',new_tripo_credits:0,
 source:{file:sourcePath,sha256:sourcePin,bytes:source.length,original_bin_bytes:originalBinary.length,original_bin_sha256:sha(originalBinary)},observation:{layout_sha256:sha(layoutBytes),photo:layout.source.file,photo_sha256:layout.source.sha256},
 output:{file:pilotPath,sha256:sha(pilot),bytes:pilot.length,new_bin_offset:28+jsonData.length,original_bin_prefix_preserved:true},artwork:{file:'assets/f1-2026/wheel-refinement/faceplate.svg',sha256:sha(Buffer.from(svg)),canvas_px:[width,height],photo_pixels_used:false,confirmed_text_only:true,unreadable_labels_blank:true,lower_dial_color_sector_boundaries:'Approximate display-only sectors; not an exact boundary trace',header_wordmark:'Literal readable UniCredit word rendered in generic Arial; not a vector logo replica'},texture,
 registration,partition_rule:'grips if |triangle centroid Z|>107mm or (|Z|>78mm and Y<-5mm); otherwise frontplate if centroid X<-12mm and mean vertex normal X<0.15; remaining triangles backside. Material-only heuristic, not accepted component segmentation.',
 partitions:Object.fromEntries(Object.entries(partitions).map(([name,values])=>[name,{triangles:values.length/3,indices:values.length,source_triangle_ids_sha256:sha(Buffer.from(JSON.stringify(triangleIds[name])))}])),
 invariants:{wheel_triangles:indices.length/3,glTF_meshes:meshCount,skins:skinCount,bones:boneCount,clips:clipCount,positions_moved:0,added_triangles:0,deleted_triangles:0,source_attribute_accessor_definitions_unchanged:true,original_BIN_prefix_byte_exact:true,nodes_skins_animation_JSON_unchanged:true,all_original_UV0_retained:true,grip_contact_geometry_unchanged:true,installed_driver_unchanged:true},
 runtime_compatibility:{front_material_extras:{apexUvSet:1},three_r147:'Bundled GLTFLoader ignores baseColorTexture.texCoord=1. Alias only this material primitive geometry uv to uv2 after parsing; original GLB UV0 remains intact. r147-preview-hook.js provides a bounded helper.',blender:'Native glTF importer can use TEXCOORD_1 directly.'},
 limitations:['Material and texture pilot only; existing generated relief, silhouette, control placement and topology remain.','A flat projection maps onto nonflat generated surfaces; cap/label alignment needs actual rendered review.','Grip/front/back triangle classification is a geometric heuristic; its visual seams require review.','Existing generated LCD registration differs from the photograph; no measured wheel dimensions or physical accuracy claimed.','Header text can clip against the existing mesh upper edge; do not add geometry without separate review.','The live dashboard remains separate; photograph shows an inactive screen.','No anatomy, hand clearance, collision or articulation acceptance is newly claimed.']};
fs.writeFileSync(path.join(out,'pilot-manifest.json'),JSON.stringify(report,null,2)+'\n');
fs.writeFileSync(path.join(out,'triangle-partitions.json'),JSON.stringify({source_sha256:sourcePin,total_source_triangles:47383,partitions:triangleIds})+'\n');
fs.writeFileSync(path.join(out,'controls-atlas.json'),JSON.stringify({registration,canvas_px:[width,height],controls:controlsInAtlas},null,2)+'\n');
fs.writeFileSync(path.join(out,'r147-preview-hook.js'),`// Preview-only compatibility for Three r147. Does not alter original GLB UV0 bytes.\nfunction applyFerrariFaceplateUv(root){let count=0;root.traverse(o=>{if(o.isMesh&&o.material&&o.material.userData.apexUvSet===1){const uv=o.geometry.getAttribute('uv2');if(!uv)throw Error('Faceplate UV1 missing');o.geometry.setAttribute('uv',uv);o.material.needsUpdate=true;count++;}});return count;}\n`);
console.log(JSON.stringify({pilot:pilotPath,texture:!!texture,source_bin_preserved:true,wheel_triangles:47383,partitions:report.partitions,render_page:'assets/f1-2026/wheel-refinement/render-faceplate.html'}));
