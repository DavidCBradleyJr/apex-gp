// Installed production renderer/garage only. No model, engine or material edits.
import fs from 'node:fs';import assert from 'node:assert/strict';import crypto from 'node:crypto';
import {connect} from './chrome-cdp.mjs';import{readGlb}from '../assets/f1-2026/cowl-cut-boundary-study/glb.mjs';
import {audiOuterHaloSupport} from '../tools/lib/f1-audi-outer-halo-scope.mjs';
import {cadillacFlankSupport} from '../tools/lib/f1-cadillac-melbourne-flank-scope.mjs';
import {cadillacRightSideSupport} from '../tools/lib/f1-cadillac-melbourne-right-side-scope.mjs';
const team=process.argv.find(a=>a.startsWith('--team='))?.slice(7)||'cadillac';
assert(['cadillac', 'audi'].includes(team), 'Only reviewed paint-support installations');
const numberName = 'cadillac_nose_11_reference_trace_decal';
const letteringName = 'cadillac_mac26_melbourne_nose_lettering';
const flankNames = ['cadillac_right_official_crest_decal', 'cadillac_right_twg_official_path_decal'];
const audiNames = ['audi_upper_cover_rings_left', 'audi_upper_cover_rings_right'];
const audiBpLivery = {
  team: 'audi', names: audiNames, materials: 1, textures: 1,
  bodyAtlas: '23c2104722c60d930b7736bc470425b304f86225b63672889279fe85da52d163',
  ringsAtlas: '60bf17b49fb26310d89afc5112e818fecb2c80000c549c412f6e0864b7f74b6d'
};
const cadillacMelbourneNose = {
  team: 'cadillac', names: [...flankNames, numberName, letteringName], materials: 4, textures: 4,
  bodyAtlas: '41ba87deb885dbf5e0df467f42475e41aa1f23b46589ed8c3821ac57fbfcd099'
};
const cadillacMelbourneFlanks={
  ...cadillacMelbourneNose,names:[...cadillacMelbourneNose.names,cadillacFlankSupport],
  materials:5,textures:5,sourceFrontWheels:true,
  bodyAtlas:'8a90b0b3af7c1c41f7fc58f33a0e60d0b25119afae712bece3609f00fc9d79b2',
  flankAtlas:'8b9a0315634d7ae363d2d19bc2164a809ccdd0ab8d696e3403967b12e56e44e1',
};
const audiMelbourneLivery = {
  ...audiBpLivery,bodyAtlas:'7324a699f9dab8971ffbdf96e68bc0f947187be4d536a963319522d69e1a026b',
};
const reviewedModels = {
  '5f79787fddb9ed0110699456c403aa269a2057972eb96d1422639877559ff33b': cadillacMelbourneNose,
  '00c462d3c3e92c3d4b0abf1598afe37fdc27309d0c7cd4fcf293e5858f04061a': {...cadillacMelbourneNose,sourceFrontWheels:true},
  'c2c1bbc618cd4f5555cbbcdd865f352e43281104ea420769b1a67052f1e32a78': cadillacMelbourneFlanks,
  '433733e7cb462d4a131aa64b69400119bff117b3eccd65000da7220d9f2fdd8e': {
    ...cadillacMelbourneFlanks,rightSideAtlas:'86906fdb2a584e22a3c74703a745e20bc922b8a87cb6b0750ab2eb53692adb0a',
  },
  '9cee774f28d04e36155b2d13078f0ca2d217d3ec77d0ca9e49cfb5a05cc664b2': {
    team: 'cadillac', names: [...flankNames, numberName], materials: 3, textures: 3
  },
  '23f20bc59e7d1afa6ba7e1553815d63ee44bb99c9e04eb3df5b4f97d277a1441': {
    team: 'cadillac', names: [...flankNames, numberName], materials: 3, textures: 3
  },
  '2c5e8eb3c6224d04cf0e88d3e439eba1c96a9265a53ee37c175ea9e637b46732': {team: 'cadillac', names: flankNames, materials: 2, textures: 2},
  '4e62f5383ea4f485f0dd1fd2780f69fed0bc928f173a16514e635cb47424b0c8': {
    team: 'cadillac', names: [...flankNames, numberName], materials: 3, textures: 3
  },
  '446b95c11c210d9cfdef33d01a9d8483321a5a7fb430f6384608c95d79ce7493': {team: 'audi', names: audiNames, materials: 1, textures: 1},
  'ef757ab1c1b7a35c1d584d794f4cffcfd5e03f82ffc8d898fa2ca1ee0bf895a6': {
    team: 'audi', names: audiNames, materials: 1, textures: 1,
    bodyAtlas: '112bb3d1321a8cde41be398f9c71275ee8dcd348cb1aced88043c60cd8098c16',
    ringsAtlas: '60bf17b49fb26310d89afc5112e818fecb2c80000c549c412f6e0864b7f74b6d'
  },
  'e17d36023f97f064a533a4814386fa75938e0f3c722b1f57876116a85d34c93c': audiBpLivery,
  'c212932e73eb0d010c9641e365d0c5cdf2d4e6fa47c0ae6d46dea15501e98f94': audiBpLivery,
  'fb155527e34b049a6445d143152100bc3454606ce4f16f442102c6a6637a5e08': audiMelbourneLivery,
  '7453feab681bfc2d97be118e75ef1a27c688c6cf716726fb798ce45b6a97b317': audiMelbourneLivery,
  'e1f05349b220d7bf6a27ee47ab70363c9780385ed701ae6ff09ca2f04c3417ae': {...audiMelbourneLivery,sourceFrontWheels:true},
  'ff04e7fa1e811e2c32e58a743958b16cbe1ee2d9e50afbbfe20945a2e1f858b8': {...audiMelbourneLivery,
    bodyAtlas:'5ff336caee289468068af71704fe7d3beea8cfa2938d7a1bf8248297946a44c0',sourceFrontWheels:true},
  '6b7cdf3ee046f8dd0f70d6af1ff5bdd605305e5e9338e5439d45e7bd32316024': {...audiMelbourneLivery,
    names:[...audiNames,audiOuterHaloSupport],materials:2,textures:2,sourceFrontWheels:true,
    bodyAtlas:'fee140026849e4fe49ad740e76a0d7a5857244d5c2fc73359a01d04a7776d080',
    haloAtlas:'2dc3d4488d66b6535f3914f09c712246deef488887cce777321836d9ce3e8d17'},
};
const out=process.env.APEX_ACTOR_OUT||'.preview/current-paint-actors/'+team;fs.mkdirSync(out,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex'),hash=p=>sha(fs.readFileSync(p));
const manifest=JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json')),cache=fs.readFileSync('src/play.html','utf8').match(/team-garage-\d+/)[0];
const model = manifest.cars[team].sha256;
const fixed = reviewedModels[model];
assert.equal(fixed?.team, team, 'Exact reviewed actor model required');
const names = fixed.names;
const hasNumber = names.includes(numberName);
const hasOuterHalo = names.includes(audiOuterHaloSupport);
const maskNames = [numberName,letteringName,audiOuterHaloSupport,cadillacFlankSupport];
if(fixed.rightSideAtlas)maskNames.push(cadillacRightSideSupport);
if (hasNumber) assert(Number(cache.split('-').at(-1)) >= 15, 'Cadillac number requires cache 15 or later');
const pins = {model, engine: hash('src/game.js'), catalog: hash('vendor/f1-cars.js'), manifest: hash('assets/f1-2026/package-manifest.json')};
const paths=['assets/f1-2026/package-manifest.json','src/game.js','docs/game.js','design/project/game.js','src/index.html','src/play.html','docs/index.html','design/project/Main.dc.html'];
for(const base of ['vendor','docs/vendor','design/project/vendor']){paths.push(base+'/f1-cars.js');for(const car of Object.values(manifest.cars))for(const p of [car,...(car.pov?[car.pov.car,car.pov.driver]:[]),...(car.fittedCockpit?[car.fittedCockpit.part]:[])])paths.push(base+'/f1-models/'+p.file);}
const before=Object.fromEntries(paths.sort().map(p=>[p,hash(p)]));
assert.equal(manifest.cars[team].paintSupports.modelSha256, pins.model);
assert.deepEqual(manifest.cars[team].paintSupports.nodes, [...names].sort());
assert.equal(hash('vendor/f1-models/'+team+'.glb'),pins.model);
const g = readGlb('vendor/f1-models/' + team + '.glb', pins.model);
function sourceTexture(material) {
  const texture=g.doc.textures[material.pbrMetallicRoughness.baseColorTexture.index];
  const image=g.doc.images[texture.source],view=g.doc.bufferViews[image.bufferView];
  const start=view.byteOffset??0;
  return g.bin.subarray(start,start+view.byteLength);
}
const bodyMaterial=g.doc.materials[g.mesh('body').primitive.material];
if(fixed.bodyAtlas){
  const bytes=sourceTexture(bodyMaterial);
  assert.equal(sha(bytes),fixed.bodyAtlas);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[2048,2048]);
}
const decalSources = names.map(name => {
  const mesh = g.mesh(name);
  const material = g.doc.materials[mesh.primitive.material];
  const bytes = sourceTexture(material);
  if(fixed.ringsAtlas&&audiNames.includes(name))assert.equal(sha(bytes),fixed.ringsAtlas);
  assert.equal(material.alphaMode, maskNames.includes(name) ? 'MASK' : 'BLEND', name);
  if(name===audiOuterHaloSupport)assert.equal(sha(bytes),fixed.haloAtlas);
  if(name===cadillacFlankSupport){assert.equal(sha(bytes),fixed.flankAtlas);assert.equal(material.alphaCutoff,0.38);}
  if(name===cadillacRightSideSupport&&fixed.rightSideAtlas){
    assert.equal(sha(bytes),fixed.rightSideAtlas);
    assert.equal(material.alphaCutoff,0.35);
  }
  if (name === numberName) {
    assert.equal(mesh.I.length / 3, 132);
    assert.equal(material.alphaCutoff, 0.5);
  }
  return {name, triangles: mesh.I.length / 3, material, textureSha256: sha(bytes), textureBytes: bytes.length};
});
const sourcesByName = new Map(decalSources.map(source => [source.name, source]));
const originalNames = ['body', 'tyre_front_left', 'tyre_front_right', 'tyre_rear_left', 'tyre_rear_right'];
const originalTriangles = new Map(originalNames.map(name => {
  const node = g.doc.nodes.find(node => node.name === name);
  const primitives = g.doc.meshes[node.mesh].primitives;
  assert.equal(primitives.length, 1, name);
  return [name, g.doc.accessors[primitives[0].indices].count / 3];
}));
const report={status:'RUNNING',testSha256:sha(fs.readFileSync(import.meta.filename)),team,cache,startedAt:new Date().toISOString(),pins,decalSources,fixtures:{actors:'Production engine owns all loaded, cloned, posed and ghost meshes; no injected GLB or material replacement.',ai:'Synchronous race.cars[0].team='+team+' immediately after begin(race), before first RAF/buildOpponents; position first AI14m ahead of player,4.5m right of centre for separation from the default field. This covers the AI render path, not production default grid selection.',ghost:'Two-sample synthetic bestRec n2,t[0,100], fixed x/z/psi,v/thr/brk,lapTime100; lap1,nonrace,paused,ghost enabled. Production makeGhost/ghostPose creates the model; current explicit catalog policy hides each declared paint-only leaf. Original body/wheels retain the mapless ghost material.',inspectionCamera:'Player orbit uses production poseCam. AI and ghost inspection temporarily adjusts only the camera inside actual composer world render and restores it after; actor transforms/materials/shadows are not changed.'},checks:[],samples:[],garage:[],ownership:[]};
let stage='setup',c=await connect(),garage;
const check=(value,label,kind='runtime')=>{if(!value){const e=Error(label);e.kind=kind;throw e;}report.checks.push(label);};
const screenshot=async(client,file)=>{fs.writeFileSync(out+'/'+file,Buffer.from((await client.call('Page.captureScreenshot',{format:'png'})).data,'base64'));};
const snapshot=()=>fs.writeFileSync(out+'/running-receipt.json',JSON.stringify({...report,stage},null,2)+'\n');
// The observer is installed only in a disposable test context. It wraps actual
// renderer calls and object callbacks, preserving each original callback.
const observer=`window.cadTest={frames:0,last:null,focus:null,resources:[],draws:[],shadowDraws:[],owners:new WeakMap(),active:false};
window.cadVisible=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true};
window.cadMeshState=(o,camera)=>{const m=o.material,t=m.map,p=o.geometry.attributes.position,n=o.geometry.attributes.normal,index=o.geometry.index,v=new THREE.Vector3(),normal=new THREE.Vector3(),eye=camera.getWorldPosition(new THREE.Vector3()),bounds=[Infinity,Infinity,-Infinity,-Infinity];let facing=0;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);normal.fromBufferAttribute(n,i).transformDirection(o.matrixWorld);if(normal.dot(eye.clone().sub(v))>0)facing++;v.project(camera);bounds[0]=Math.min(bounds[0],v.x);bounds[1]=Math.min(bounds[1],v.y);bounds[2]=Math.max(bounds[2],v.x);bounds[3]=Math.max(bounds[3],v.y);}const centre=new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).applyMatrix4(camera.matrixWorldInverse);return{name:o.name,uuid:o.uuid,geometry:o.geometry.uuid,triangles:index.count/3,carBody:o.userData.carBody===true,paintSupport:o.userData.paintSupport===true,visible:cadVisible(o),facingVertices:facing,ndcBounds:bounds,inViewport:bounds[0]<1&&bounds[2]>-1&&bounds[1]<1&&bounds[3]>-1,frustumIntersects:new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)).intersectsObject(o),renderOrder:o.renderOrder,viewDepth:centre.z,castShadow:o.castShadow,receiveShadow:o.receiveShadow,material:{uuid:m.uuid,name:m.name,type:m.type,transparent:m.transparent,opacity:m.opacity,alphaTest:m.alphaTest,depthTest:m.depthTest,depthWrite:m.depthWrite,side:m.side,blending:m.blending,color:m.color.toArray()},texture:t?{uuid:t.uuid,width:t.image?.width,height:t.image?.height,encoding:t.encoding,minFilter:t.minFilter,magFilter:t.magFilter,generateMipmaps:t.generateMipmaps,wrapS:t.wrapS,wrapT:t.wrapT,flipY:t.flipY}:null};};
window.cadActors=()=>game.scene.children.filter(o=>o.name==='player-car'||o.name==='ghost-car'||o.name.startsWith('opponent-'));
window.cadWatchResources=label=>{const car=game.scene.getObjectByName('player-car'),set=new Set(),rows=[];car.traverse(o=>{if(!${JSON.stringify(names)}.includes(o.name))return;for(const[type,object]of[['geometry',o.geometry],['material',o.material],['texture',o.material.map]])if(object&&!set.has(object)){set.add(object);const row={label,type,uuid:object.uuid,disposals:0};object.addEventListener('dispose',()=>row.disposals++);cadTest.resources.push(row);rows.push(row);}});return rows;};
const hooked = new WeakSet(), originalRender = game.renderer.render;
const renderBufferDirect = game.renderer.renderBufferDirect;
game.renderer.renderBufferDirect = function(camera, scene, geometry, material, mesh, group) {
  const actor = cadTest.owners.get(mesh);
  if (cadTest.active && scene === null && actor && ${JSON.stringify(names)}.includes(mesh.name)) {
    cadTest.shadowDraws.push({actor, mesh: mesh.name, material: material.type, alphaTest: material.alphaTest,
      map: material.map?.uuid ?? null, target: this.getRenderTarget()?.width ?? null});
  }
  return renderBufferDirect.call(this, camera, scene, geometry, material, mesh, group);
};
game.renderer.render=function(scene,camera){const target=this.getRenderTarget(),world=scene===game.scene&&(!target||target.width===this.domElement.width&&target.height===this.domElement.height);if(!world)return originalRender.call(this,scene,camera);const saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov};
 if(cadTest.focus){const actor=scene.getObjectByName(cadTest.focus.name);if(actor){actor.updateMatrixWorld(true);const centre=actor.getWorldPosition(new THREE.Vector3()),eye=new THREE.Vector3(...cadTest.focus.offset).applyQuaternion(actor.getWorldQuaternion(new THREE.Quaternion())).add(centre);camera.position.copy(eye);camera.fov=cadTest.focus.fov||42;camera.lookAt(centre.x,centre.y+.55,centre.z);camera.updateMatrixWorld(true);camera.updateProjectionMatrix();}}
 cadTest.active=true;cadTest.draws=[];cadTest.shadowDraws=[];for(const actor of cadActors())actor.traverse(o=>{if(!o.isMesh||hooked.has(o))return;hooked.add(o);cadTest.owners.set(o,actor.name);const old=o.onBeforeRender;o.onBeforeRender=function(...args){old.apply(this,args);if(cadTest.active&&args[0]===game.renderer&&args[1]===game.scene)cadTest.draws.push({actor:actor.name,mesh:o.name,material:o.material.uuid,renderOrder:o.renderOrder});};});
 const result=originalRender.call(this,scene,camera);cadTest.frames++;const actors=cadActors().map(actor=>{const decals=[],originalMeshes=[];actor.traverse(o=>{if(o.isMesh&&${JSON.stringify(originalNames)}.includes(o.name)){const m=o.material;originalMeshes.push({name:o.name,uuid:o.uuid,geometry:o.geometry.uuid,triangles:o.geometry.index.count/3,visible:cadVisible(o),material:m.uuid,map:m.map?.uuid??null,transparent:m.transparent,castShadow:o.castShadow,receiveShadow:o.receiveShadow});}if(o.isMesh&&${JSON.stringify(names)}.includes(o.name))decals.push(cadMeshState(o,camera));});return{name:actor.name,team:actor.userData.modelTeam,modelSha:actor.children.find(o=>o.userData.modelSha)?.userData.modelSha,visible:cadVisible(actor),position:actor.position.toArray(),quaternion:actor.quaternion.toArray(),insideDirectionalShadow:scene.children.filter(l=>l.isDirectionalLight&&l.castShadow).some(l=>new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(l.shadow.camera.projectionMatrix,l.shadow.camera.matrixWorldInverse)).containsPoint(actor.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.55,0)))),decals,originalMeshes};});const lights=scene.children.filter(o=>o.isDirectionalLight).map(o=>({castShadow:o.castShadow,mapSize:o.shadow.mapSize.toArray(),hasMap:!!o.shadow.map,normalBias:o.shadow.normalBias,bias:o.shadow.bias,visible:o.visible}));cadTest.last={frame:cadTest.frames,team:game.scene.getObjectByName('player-car').userData.modelTeam,quality:game.state.quality,cam:game.state.camMode,phase:game.state.phase,composerWorld:!!target,renderTarget:target?{width:target.width,height:target.height}:null,shadowEnabled:this.shadowMap.enabled,shadowType:this.shadowMap.type,lights,actors,drawOrder:cadTest.draws.slice(),shadowDraws:cadTest.shadowDraws.slice(),focus:cadTest.focus,camera:{position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov},glError:this.getContext().getError()};cadTest.active=false;
 if(cadTest.focus){camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);camera.fov=saved.fov;camera.updateMatrixWorld(true);camera.updateProjectionMatrix();}return result;};`;
const waitFrame=async()=>{const frame=(await c.evaluate('cadTest.frames'))+3;await c.until('cadTest.frames>='+frame,60000);};
const inspectable = decal => decal?.facingVertices > 0 && decal.frustumIntersects && decal.submittedInWorld;
const requireFacing = (actor, expectedNames, view) => {
  for (const name of expectedNames) check(inspectable(actor.decals.find(decal => decal.name === name)),
    name + ' faces the camera and is submitted in ' + view, 'setup');
};
const rightNames = team === 'audi' ? [audiNames[1]] : flankNames;
const frontNames = new Set(['tyre_front_left', 'tyre_front_right']);
function checkDecalMaterial(decal, material, file) {
  const expected = sourcesByName.get(decal.name).material;
  const mask = expected.alphaMode === 'MASK';
  check(decal.texture?.width > 0 && material.depthTest, 'mapped decal with depth test: ' + decal.name + ' ' + file);
  check(material.transparent === !mask && material.depthWrite === mask && material.alphaTest === (expected.alphaCutoff ?? 0),
    expected.alphaMode + ' alpha/depth state: ' + decal.name + ' ' + file);
}
function checkResources(rows, disposals, stage) {
  const counts = Object.fromEntries(['geometry', 'material', 'texture'].map(type => [type, rows.filter(row => row.type === type).length]));
  check(counts.geometry === names.length && counts.material === fixed.materials && counts.texture === fixed.textures,
    'distinct decal geometry/material/texture counts: ' + stage);
  check(new Set(rows.map(row => row.uuid)).size === rows.length && rows.every(row => row.disposals === disposals),
    'distinct decal GPU resources each disposed ' + disposals + ' times: ' + stage);
}
const capture = async (file, actorName = 'player-car', view = 'normal') => {
  await waitFrame();
  const sample = await c.evaluate('cadTest.last');
  const actor = sample.actors.find(a => a.name === actorName);
  const player = sample.actors.find(a => a.name === 'player-car');
  check(sample.quality === 2 && sample.composerWorld, 'quality 2 composer world: ' + file);
  check(sample.shadowEnabled && sample.lights.some(l => l.castShadow && l.hasMap && l.mapSize[0] === 2048),
    'enabled directional shadow map 2048: ' + file);
  check(sample.glError === 0, 'GL0: ' + file);
  check(actor?.visible && actor.team === team && actor.modelSha === pins.model, 'exact reviewed actor visible: ' + file);
  check(JSON.stringify(actor.decals.map(d => d.name).sort()) === JSON.stringify([...names].sort()),
    'all and only reviewed decal leaves exist: ' + file);
  const ghost = view === 'ghost', cockpit = view === 'cockpit';
  if (cockpit) check(sample.cam === 2, 'actual cockpit camera: ' + file);
  const drew = mesh => sample.drawOrder.some(draw => draw.actor === actorName && draw.mesh === mesh);
  const shadowed = mesh => sample.shadowDraws.some(draw => draw.actor === actorName && draw.mesh === mesh);
  if (fixed.bodyAtlas && !ghost) {
    const body = await c.evaluate(`(()=>{const m=game.scene.getObjectByName(${JSON.stringify(actorName)}).getObjectByName('body').material;return {name:m.name,width:m.map?.image.width,height:m.map?.image.height,opaque:!m.transparent,depthWrite:m.depthWrite};})()`);
    check(body.name === bodyMaterial.name && body.width === 2048 && body.height === 2048 && body.opaque && body.depthWrite,
      'active opaque 2048 body atlas: ' + file);
    sample.bodyAtlas = {...body, sourceSha256:fixed.bodyAtlas};
  }
  for (const decal of actor.decals) {
    check(decal.paintSupport && decal.carBody && decal.triangles === sourcesByName.get(decal.name).triangles,
      'catalog-qualified carBody leaf and source triangle count: ' + decal.name + ' ' + file);
    decal.submittedInWorld = drew(decal.name);
    if (ghost) {
      check(!decal.visible && !decal.submittedInWorld && !shadowed(decal.name),
        'ghost paint leaf hidden from world and shadow: ' + decal.name + ' ' + file);
      check(!decal.texture && decal.material.transparent && !decal.castShadow && !decal.receiveShadow,
        'ghost material with no shadow: ' + decal.name + ' ' + file);
      continue;
    }
    checkDecalMaterial(decal, decal.material, file);
    check(decal.castShadow && decal.receiveShadow, 'production decal shadow flags: ' + decal.name + ' ' + file);
    if (cockpit) check(!decal.visible && !decal.submittedInWorld && !shadowed(decal.name),
      'exterior decal stays out of the cockpit world and shadow passes: ' + decal.name + ' ' + file);
    else check(decal.visible && (decal.submittedInWorld || !decal.frustumIntersects),
      'normal decal visible and submitted when in the camera frustum: ' + decal.name + ' ' + file);
  }
  check(actor.originalMeshes.length === originalNames.length, 'original body and four wheels exist: ' + file);
  for (const mesh of actor.originalMeshes) {
    check(mesh.triangles === originalTriangles.get(mesh.name), 'original source triangles: ' + mesh.name + ' ' + file);
    const corresponding = player.originalMeshes.find(part => part.name === mesh.name);
    check(mesh.geometry === corresponding?.geometry, 'original geometry shared by actor and player: ' + mesh.name + ' ' + file);
    if (ghost) {
      check(mesh.visible && drew(mesh.name), 'original ghost mesh draws: ' + mesh.name + ' ' + file);
      check(!mesh.map && mesh.transparent && !mesh.castShadow && !mesh.receiveShadow,
        'original ghost mesh mapless with no shadows: ' + mesh.name + ' ' + file);
    } else {
      const expectedVisible = !cockpit || (mesh.name !== 'body' && (fixed.sourceFrontWheels || !frontNames.has(mesh.name)));
      check(mesh.visible === expectedVisible && (expectedVisible || !drew(mesh.name)),
        'original body/wheel camera visibility: ' + mesh.name + ' ' + file);
      const independentCompound = fixed.sourceFrontWheels && mesh.name !== 'body' && actor !== player;
      const materialMatches = independentCompound ? mesh.material !== corresponding?.material : mesh.material === corresponding?.material;
      check(mesh.map && mesh.map === corresponding?.map && !mesh.transparent && mesh.castShadow && mesh.receiveShadow && materialMatches,
        'original mapped body/wheel material and shadow flags: ' + mesh.name + ' ' + file);
    }
  }
  if (ghost) {
    const ghostMaterial = actor.originalMeshes[0].material;
    check(actor.originalMeshes.every(mesh => mesh.material === ghostMaterial) && actor.decals.every(decal => decal.material.uuid === ghostMaterial),
      'a single mapless ghost material covers the original model: ' + file);
  }
  await screenshot(c, file);
  report.samples.push({file, actorName, view, ...sample});
  snapshot();
  return actor;
};
try{
 await c.call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
 await c.call('Page.navigate',{url:'http://127.0.0.1:8779/src/play.html?team='+team+'&track=virel&pose=steer&quality=2&cam=0&d=0&line=off'});await c.until('typeof game!=="undefined"&&latestTelemetry?.ready',60000);await c.call('Runtime.evaluate',{expression:'game.mute(true);game.key("F24",false)',userGesture:true});
 report.served=await c.evaluate(`(async()=>{const hash=async url=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await(await fetch(url)).arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');return{model:await hash(APEX_TEAM_CARS[${JSON.stringify(team)}].url),engine:await hash('/src/game.js'),catalog:await hash('/vendor/f1-cars.js'),entry:APEX_TEAM_CARS[${JSON.stringify(team)}]}})()`);for(const key of ['model','engine','catalog'])check(report.served[key]===pins[key],'served '+key+' exact pin','setup');await c.evaluate(observer);await c.evaluate('game.graphics(2);game.state.phase="paused";game.state.lineMode=0;document.querySelector("#hud").hidden=true');
 stage='player views';await c.evaluate('cadWatchResources("initial-player");');
 for(const pose of [{name:'chase',cam:0},{name:'orbit-right-front',a:.65},{name:'orbit-left-front',a:-.65},{name:'orbit-right-rear',a:2.5},{name:'orbit-left-rear',a:-2.5},{name:'orbit-right-close',a:1.5707963267948966,r:4.2,h:1.5},{name:'orbit-right-rear-close',a:2.3,r:4.8,h:1.7},{name:'tcam',cam:1}]){await c.evaluate(`delete game.state.poseCam;game.camera(${pose.cam??0});${pose.a===undefined?'':`game.state.poseCam={a:${pose.a},r:${pose.r??7},h:${pose.h??2.5}};`}`);const actor=await capture('player-q2-'+pose.name+'.png');if(pose.name==='orbit-right-front'||pose.name==='orbit-right-close')requireFacing(actor,rightNames,pose.name);}
 if (team==='audi' && fixed.bodyAtlas) {
   await c.evaluate('game.state.poseCam={a:-Math.PI/2,r:4.2,h:1.5}');
   requireFacing(await capture('player-q2-orbit-left-close.png'), [audiNames[0]], 'left close player view');
 }
 if (hasNumber||hasOuterHalo) {
   await c.evaluate('game.state.poseCam={a:.18,r:4.6,h:3.8}');
   requireFacing(await capture('player-q2-nose-high.png'), [numberName,letteringName,audiOuterHaloSupport].filter(name=>names.includes(name)), 'high front player view');
   await c.evaluate('delete game.state.poseCam;game.camera(2)');
   await capture('player-q2-cockpit.png', 'player-car', 'cockpit');
   await c.evaluate('game.camera(0)');
 }
 stage='team swap ownership';await c.evaluate('game.team("ferrari");delete game.state.poseCam');await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="ferrari"',60000);await waitFrame();let resources=await c.evaluate('cadTest.resources.filter(r=>r.label==="initial-player")');checkResources(resources, 1, 'player team swap');report.ownership.push({stage:'Cadillac player/hidden ghost to Ferrari',resources});
 await c.evaluate('game.team('+JSON.stringify(team)+')');await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="'+team+'"',60000);await waitFrame();await c.evaluate('cadWatchResources("shared-ai")');
 stage='setup AI fixture';report.aiFixture=await c.evaluate(`(()=>{game.begin({mode:'race',time:38,laps:1,skill:'pro'});const before=game.race.cars.map(c=>({code:c.code,team:c.team,ai:c.ai}));game.race.cars[0].team=${JSON.stringify(team)};game.race.cars[0].sim.placeAt(game.sim.s+14,4.5);game.state.phase='paused';game.state.lineMode=0;game.camera(0);delete game.state.poseCam;return{before,after:game.race.cars.map(c=>({code:c.code,team:c.team,ai:c.ai})),opponentName:'opponent-'+game.race.cars[0].code};})()`);await c.until(`latestTelemetry?.ready&&game.scene.getObjectByName('${report.aiFixture.opponentName}')?.visible`,60000);
 stage='AI views';for(const side of [1,-1]){await c.evaluate(`cadTest.focus={name:${JSON.stringify(report.aiFixture.opponentName)},offset:[5.6,2.5,${side*5.2}],fov:42}`);await capture('ai-q2-'+(side>0?'right':'left')+'.png',report.aiFixture.opponentName);}
 await c.evaluate(`cadTest.focus={name:${JSON.stringify(report.aiFixture.opponentName)},offset:[0,1.4,5.3],fov:42}`);const aiClose=await capture('ai-q2-pure-right-close.png',report.aiFixture.opponentName);check(aiClose.insideDirectionalShadow,'AI centre inside actual directional shadow frustum');requireFacing(aiClose, rightNames, 'right close AI view');
 if(team==='audi'){await c.evaluate(`cadTest.focus={name:${JSON.stringify(report.aiFixture.opponentName)},offset:[0,1.4,-5.3],fov:42}`);const left=await capture('ai-q2-pure-left-close.png',report.aiFixture.opponentName);requireFacing(left, [audiNames[0]], 'left close AI view');}
 if (hasNumber) {
   await c.evaluate('cadTest.focus={name:'+JSON.stringify(report.aiFixture.opponentName)+',offset:[5.1,3.8,1.1],fov:42}');
   requireFacing(await capture('ai-q2-nose-high.png', report.aiFixture.opponentName), [numberName,letteringName].filter(name=>names.includes(name)), 'high front AI view');
 }
 await c.evaluate('cadTest.focus=null;game.team("ferrari")');await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="ferrari"',60000);await waitFrame();resources=await c.evaluate('cadTest.resources.filter(r=>r.label==="shared-ai")');checkResources(resources, 0, 'AI lease retains resources after player team swap');report.ownership.push({stage:'Cadillac AI retained while player switches to Ferrari',resources:structuredClone(resources)});
 await c.evaluate('game.begin({time:38});game.state.phase="paused"');await waitFrame();resources=await c.evaluate('cadTest.resources.filter(r=>r.label==="shared-ai")');checkResources(resources, 1, 'race end releases final AI lease');report.ownership.push({stage:'AI race ends with Ferrari player',resources});
 stage='setup ghost fixture';await c.evaluate('game.team('+JSON.stringify(team)+')');await c.until('latestTelemetry?.ready&&latestTelemetry.modelTeam==="'+team+'"',60000);await c.evaluate(`(()=>{game.begin({time:38,ghost:true});game.state.phase='paused';game.state.ghost=true;game.state.lineMode=0;game.sim.lap=1;game.sim.t=0;game.sim.lapStart=0;const psi=game.sim.psi,x=game.sim.x+Math.cos(psi)*12-Math.sin(psi)*4,z=game.sim.z+Math.sin(psi)*12+Math.cos(psi)*4;game.sim.bestRec={n:2,t:[0,100],x:[x,x],z:[z,z],psi:[psi,psi],v:[0,0],thr:[0,0],brk:[0,0],lapTime:100,sectors:[30,60,100],lap:1};game.sim.bestLap=100;cadWatchResources('ghost-final');})()`);await c.until('game.scene.getObjectByName("ghost-car")?.visible',60000);
 stage='ghost views';for(const side of [1,-1]){await c.evaluate(`cadTest.focus={name:'ghost-car',offset:[5.6,2.5,${side*5.2}],fov:42}`);await capture('ghost-q2-'+(side>0?'right':'left')+'.png','ghost-car','ghost');}
 if (hasNumber) {
   await c.evaluate("cadTest.focus={name:'ghost-car',offset:[5.1,3.8,1.1],fov:42}");
   await capture('ghost-q2-nose-high.png', 'ghost-car', 'ghost');
 }
 await c.evaluate('cadTest.focus=null;game.destroy()');resources=await c.evaluate('cadTest.resources.filter(r=>r.label==="ghost-final")');checkResources(resources, 1, 'destroy releases final player and ghost leases');report.ownership.push({stage:'player/ghost final destroy',resources});
 report.gameExceptions=c.events.filter(e=>e.method==='Runtime.exceptionThrown');report.gameConsoleErrors=c.events.filter(e=>e.method==='Runtime.consoleAPICalled'&&e.params.type==='error');check(!report.gameExceptions.length&&!report.gameConsoleErrors.length,'no game exceptions/console errors');await c.close();c=null;
 stage='setup real garage';garage=await connect();await garage.call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});await garage.call('Page.addScriptToEvaluateOnNewDocument',{source:`navigator.getGamepads=()=>[];localStorage.setItem('apexgp.rig.asked','1');localStorage.setItem('apexgp.settings.v1',JSON.stringify({team:${JSON.stringify(team)},gfx:'2',map:false}));`});await garage.call('Page.navigate',{url:'http://127.0.0.1:8779/docs/index.html?team='+team+''});await garage.until('!!window.ApexGP&&!!document.querySelector("#garageBtn")?.onclick',60000);
 await garage.evaluate(`for(const d of document.querySelectorAll('dialog[open]'))d.close();window.cadGarage={frames:0,last:null};const Original=THREE.WebGLRenderer;THREE.WebGLRenderer=function(...args){const r=new Original(...args),original=r.render.bind(r);if(args[0]?.canvas?.getAttribute('aria-label')?.startsWith('3D car preview'))r.render=(scene,camera)=>{window.cadGarage.scene=scene;const result=original(scene,camera),root=scene.getObjectByName(APEX_TEAM_CARS[${JSON.stringify(team)}].root),decals=[];if(root)root.traverse(o=>{if(${JSON.stringify(names)}.includes(o.name)){const m=o.material;decals.push({name:o.name,carBody:o.userData.carBody,visible:o.visible,castShadow:o.castShadow,receiveShadow:o.receiveShadow,renderOrder:o.renderOrder,transparent:m.transparent,alphaTest:m.alphaTest,depthWrite:m.depthWrite,depthTest:m.depthTest,texture:m.map?{width:m.map.image.width,height:m.map.image.height,encoding:m.map.encoding}:null});}});cadGarage.frames++;cadGarage.last={decals,shadowEnabled:r.shadowMap.enabled,lights:scene.children.filter(o=>o.isDirectionalLight).map(o=>({castShadow:o.castShadow,mapSize:o.shadow.mapSize.toArray(),hasMap:!!o.shadow.map})),camera:camera.position.toArray(),glError:r.getContext().getError()};return result;};return r;};THREE.WebGLRenderer.prototype=Original.prototype;document.querySelector('#garageBtn').click()`);await garage.until('document.querySelector(".agp-garage[open]")&&!document.querySelector(".agpg-confirm").disabled&&!!cadGarage.scene?.getObjectByName(APEX_TEAM_CARS['+JSON.stringify(team)+'].root)',60000);await garage.evaluate('if(document.querySelector(".agpg-spin").getAttribute("aria-pressed")==="true")document.querySelector(".agpg-spin").click()');
 await new Promise(resolve=>setTimeout(resolve,1300));
 const garageCapture=async(file,action)=>{const frame=await garage.evaluate('cadGarage.frames');await garage.evaluate(action);await garage.until('cadGarage.frames>'+frame,60000);const state=await garage.evaluate('cadGarage.last');check(JSON.stringify(state.decals.map(d=>d.name).sort())===JSON.stringify([...names].sort()),'all reviewed decals present in the actual garage: '+file);for(const decal of state.decals){check(decal.carBody&&decal.visible&&decal.castShadow&&decal.receiveShadow,'garage decal visibility and shadows: '+decal.name+' '+file);checkDecalMaterial(decal,decal,file);}check(state.shadowEnabled&&state.lights.some(l=>l.castShadow&&l.hasMap),'real garage directional shadows: '+file);check(state.glError===0,'garage GL0: '+file);await screenshot(garage,file);report.garage.push({file,...state});snapshot();};
 stage='garage views';await garageCapture('garage-orbit-right.png',`for(let i=0;i<10;i++)document.querySelector('canvas[aria-label^="3D car preview"]').dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowRight',bubbles:true}))`);await garageCapture('garage-orbit-left.png',`for(let i=0;i<14;i++)document.querySelector('canvas[aria-label^="3D car preview"]').dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowLeft',bubbles:true}))`);await garageCapture('garage-front.png',`document.querySelector('[data-view="front"]').click()`);await garageCapture('garage-rear.png',`document.querySelector('[data-view="rear"]').click()`);if(hasNumber)await garageCapture('garage-top.png',"document.querySelector('[data-view=top]').click()");await garage.evaluate('document.querySelector(".agpg-close").click()');report.garageExceptions=garage.events.filter(e=>e.method==='Runtime.exceptionThrown');check(!report.garageExceptions.length,'no garage exceptions');
 report.runtimeAfter=Object.fromEntries(Object.keys(before).map(p=>[p,sha(fs.readFileSync(p))]));check(JSON.stringify(report.runtimeAfter)===JSON.stringify(before),'all installation runtime pins unchanged');report.inspectablePaint = {};
 for (const actorName of ['player-car', report.aiFixture.opponentName]) {
   const samples = report.samples.filter(sample => sample.actorName === actorName && sample.view === 'normal');
   const namesSeen = new Set(samples.flatMap(sample => sample.actors.find(actor => actor.name === actorName).decals.filter(inspectable).map(decal => decal.name)));
   report.inspectablePaint[actorName] = [...namesSeen].sort();
   check(names.every(name => namesSeen.has(name)), 'each reviewed paint leaf inspectable on ' + actorName);
   for (const name of maskNames.filter(name=>names.includes(name))) {
     const shadow = samples.some(sample => {
       const decal = sample.actors.find(actor => actor.name === actorName).decals.find(decal => decal.name === name);
       return sample.shadowDraws.some(draw => draw.actor === actorName && draw.mesh === name &&
         draw.material === 'MeshDepthMaterial' && draw.alphaTest === sourcesByName.get(name).material.alphaCutoff &&
         draw.map === decal.texture.uuid && draw.target === 2048);
     });
     check(shadow, name + ' uses its alpha mask in an actual directional shadow draw: ' + actorName);
   }
 }
 report.status='PASS FUNCTIONAL COVERAGE / PNG VISUAL REVIEW REQUIRED';report.finishedAt=new Date().toISOString();report.visualLimits=['Inspect PNGs for bright rectangles, self-shadow and transparent ordering artifacts; GL0 and draw submission do not prove visual cleanliness.','The current catalog names the reviewed paint-only ghost leaves for this model; original body and wheels retain their geometry and mapless/no-shadow material. Historical cache12 A/B evidence remains separate.','AI and ghost positions/camera are declared fixtures, not a production grid-selection or recorded-lap test.'];fs.writeFileSync(out+'/receipt.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,gameCaptures:report.samples.length,garageCaptures:report.garage.length,checks:report.checks.length,pins}));
}catch(error){report.status='FAILED';report.stage=stage;report.error={message:String(error.stack||error),classification:error.kind??(stage.startsWith('setup')?'test setup':'unclassified: inspect evidence before assigning a production defect')};const client=garage??c;if(client){try{await screenshot(client,'failed-'+stage.replaceAll(/[^a-z0-9]+/gi,'-')+'-'+Date.now()+'.png');}catch{}report.exceptions=client.events.filter(e=>e.method==='Runtime.exceptionThrown');}fs.writeFileSync(out+'/failed-'+Date.now()+'.json',JSON.stringify(report,null,2)+'\n');throw error;
}finally{if(c)await c.close();if(garage)await garage.close();}
