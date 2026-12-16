// Injected by ferrari-wheel-v4-integration-test.mjs into its disposable play tab.
// Preservation/function regression against the original driver, not anatomy evidence.
(()=>{
 const cfg=window.__ferrariWheelV4Config;
 const report=window.__ferrariWheelV4Integration={status:'RUNNING',checks:[],poses:[],capture:null};
 const check=(ok,message)=>{if(!ok)throw Error(message);};
 const frame=()=>new Promise(requestAnimationFrame),tick=async(n=2)=>{while(n--)await frame();};
 const wait=async(predicate,label,timeout=60000)=>{const end=performance.now()+timeout;while(!predicate()&&performance.now()<end)await frame();check(predicate(),label);};
 const ready=id=>wait(()=>latestTelemetry?.ready&&latestTelemetry.modelTeam===id,'Ready '+id);
 const root=()=>game.scene.getObjectByName('team-pov-ferrari');
 const sourceFetch=window.fetch,sourceRender=game.renderer.render,originalParse=THREE.GLTFLoader.prototype.parse;
 const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const pinned=async pin=>{const r=await sourceFetch('/'+pin.file);check(r.ok,'Load '+pin.file);const b=await r.arrayBuffer();check(await sha(b)===pin.sha256,'Pinned bytes differ: '+pin.file);return b;};
 const plain=v=>JSON.parse(JSON.stringify(v));
 const equal=(a,b,label)=>{
  const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;
  check(JSON.stringify(sort(a))===JSON.stringify(sort(b)),label);
 };
 const meshes=node=>{const result=[];node.traverse(o=>{if(o.isMesh&&o.name!=='team-driver-lcd')result.push(o);});return result;};
 const worldVisible=node=>{for(let o=node;o;o=o.parent)if(!o.visible)return false;return true;};
 const disposeReference=scene=>{
  if(!scene)return;const geometry=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set();
  scene.traverse(o=>{if(o.geometry)geometry.add(o.geometry);if(o.skeleton)skeletons.add(o.skeleton);for(const m of [].concat(o.material||[]))materials.add(m);});
  for(const m of materials)for(const v of Object.values(m))if(v?.isTexture)textures.add(v);
  for(const g of geometry)g.dispose();for(const s of skeletons)s.dispose();for(const m of materials)m.dispose();for(const t of textures){t.dispose();t.image?.close?.();}
 };
 let failMode='',hold=null,reference=null,referenceMixer=null,lateGame=null,lateDestroyed=false,lateCanvas=null,label=null,labelAfterRender=null;
 let renderChecks=0,mirrorFrames=0,mirrorNonblack=0,labelMainDraws=0;
 window.fetch=async(...args)=>{
  if(String(args[0]).includes('ferrari-pov-driver.glb')){
   if(hold)await hold.promise;
   if(failMode==='http')return new Response('Fixture unavailable',{status:503});
   if(failMode==='hash')return new Response('Fixture invalid model bytes',{status:200});
  }
  return sourceFetch(...args);
 };
 game.renderer.render=function(scene,camera){
  const target=this.getRenderTarget(),pov=root();
  if(!target&&pov?.visible){
   check(!game.scene.getObjectByName('shared-cockpit').visible,'Shared cockpit overlaps Ferrari POV');
   check(!game.scene.getObjectByName('player-car').getObjectByName('body').visible,'Exterior body overlaps Ferrari POV');
   game.scene.getObjectByName('player-car').traverse(o=>{if(o.userData.wheel!==undefined)check(o.visible,'Exterior road wheel hidden');});
   let duplicates=0;pov.traverse(o=>{if(o.userData.povRoadWheel){duplicates++;check(!o.visible,'Duplicate POV road wheel visible');}});
   check(duplicates===4,'Four POV road-wheel assemblies required');renderChecks++;
  }
  const result=sourceRender.call(this,scene,camera);
  if(target&&pov&&!pov.visible&&target.texture===pov.getObjectByName('team-mirror-left').material.map){
   mirrorFrames++;
   if(!mirrorNonblack){const pixels=new Uint8Array(target.width*target.height*4);this.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);for(let i=0;i<pixels.length;i++)if(i%4!==3&&pixels[i]>5)mirrorNonblack++;}
  }
  return result;
 };
 (async()=>{
  try{
   check(cfg,'Runner configuration required');game.mute(true);await ready('ferrari');await tick();
   // Hash the actual served source/catalog/manifest and separately parse44cc.
   for(const pin of cfg.servedPins)await pinned(pin);
   const source=await pinned(cfg.source),after=JSON.parse(new TextDecoder().decode(await pinned(cfg.after)));
   const component=JSON.parse(new TextDecoder().decode(await pinned(cfg.components)));
   const catalogPov=plain(APEX_TEAM_CARS.ferrari.pov);delete catalogPov.car.url;delete catalogPov.driver.url;
   equal(catalogPov,cfg.pov,'Catalog differs from runner-pinned manifest profile');
   const {car,driver,profileOverride,...profile}=plain(APEX_TEAM_CARS.ferrari.pov);equal(profile,after,'Actual profile is not the exact after snapshot');
   check(driver.sha256===cfg.target.sha256&&root().userData.driverSha===cfg.target.sha256,'Wrong adopted driver');
   check(component.source.sha256===cfg.source.sha256,'Grip evidence source differs');
   reference=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(source,'',resolve,reject));
   referenceMixer=new THREE.AnimationMixer(reference.scene);const action=referenceMixer.clipAction(reference.animations[0]);action.setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play();
   const hub=root().getObjectByName('team-driver-hub'),wheel=root().getObjectByName('ferrari_wheel_rigid'),sourceWheel=reference.scene.getObjectByName('ferrari_wheel_rigid');
   check(hub.position.distanceTo(new THREE.Vector3(...after.wheelHub))<1e-12&&Math.abs(hub.rotation.z-after.rakeZ)<1e-12,'Hub or rake changed');
   const wheelMeshes=meshes(wheel);check(wheel.isGroup&&wheelMeshes.length===9,'Adopted wheel must have nine primitives');
   const gripMeshes=wheelMeshes.filter(m=>m.geometry.userData.sourceGripSide);check(gripMeshes.length===2,'Exact grip primitive identities missing');
   const authored=wheelMeshes.filter(m=>!m.geometry.userData.sourceGripSide);check(authored.length===7,'Seven authored primitive groups required');
   const sourceIndex=sourceWheel.geometry.index.array,grips=[];
   for(const mesh of gripMeshes){
    const id=mesh.geometry.userData.sourceGripComponent,found=component.grip_candidates.find(g=>g.component_id===id);check(found,'Unrecognized exact grip component');
    const expected=found.source_triangle_ids.flatMap(t=>Array.from(sourceIndex.slice(t*3,t*3+3))),actual=mesh.geometry.index.array;
    check(expected.length===actual.length&&expected.every((v,i)=>v===actual[i]),'Grip triangle membership changed');
    const p=mesh.geometry.attributes.position,sp=sourceWheel.geometry.attributes.position;check(p.count===sp.count,'Grip source POSITION length changed');
    check(p.array.every((v,i)=>v===sp.array[i]),'Grip source positions changed');
    grips.push({mesh,id,side:mesh.geometry.userData.sourceGripSide,vertices:[...new Set(actual)],triangles:actual.length/3});
   }
   check(grips.reduce((n,g)=>n+g.triangles,0)===5530,'Exact source grip triangle count changed');
   label=authored.find(m=>m.geometry.userData.authoredPartRanges?.some(p=>p.id.endsWith('_confirmed_label')));check(label,'Label primitive missing');
   check(label.material.alphaTest===.5&&!label.material.transparent&&label.material.depthWrite&&label.material.map,'Label MASK.5/depth state differs');
   check(label.material.map.image.width===2048&&label.material.map.image.height===2048,'Label atlas dimensions changed');
   labelAfterRender=label.onAfterRender;label.onAfterRender=function(renderer,...args){if(!renderer.getRenderTarget())labelMainDraws++;return labelAfterRender?.call(this,renderer,...args);};
   const partNames=['ferrari_left_sleeve_trial','ferrari_right_sleeve_trial','ferrari_left_glove_trial','ferrari_right_glove_trial'];
   const pairs=partNames.map(name=>({name,actual:root().getObjectByName(name),expected:reference.scene.getObjectByName(name)}));
   for(const pair of pairs){check(pair.actual?.isSkinnedMesh&&pair.expected?.isSkinnedMesh,'Four preserved skinned parts required');check(pair.actual.geometry.attributes.position.count===pair.expected.geometry.attributes.position.count,'Skinned part vertex count differs');}
   const lcd=root().getObjectByName('team-driver-lcd'),leftMirror=root().getObjectByName('team-mirror-left'),rightMirror=root().getObjectByName('team-mirror-right');
   check(lcd.parent===wheel,'LCD must follow the actual wheel Group');check(leftMirror.material.map===rightMirror.material.map,'Mirrors must share the live target');
   // Surface inputs are driver-root coordinates at frame97; undo wheel transform
   // exactly as installation does, then inspect all actual exported vertices.
   action.reset().play();referenceMixer.setTime(97/24);reference.scene.updateMatrixWorld(true);
   const lcdInverse=sourceWheel.matrixWorld.clone().invert(),lp=lcd.geometry.attributes.position;
   check(lp.count===63,'Actual LCD must have63 vertices');let lcdError=0;
   for(let i=0;i<lp.count;i++){const expected=new THREE.Vector3(...after.surfaces.lcd.positions.slice(i*3,i*3+3)).applyMatrix4(lcdInverse);lcdError=Math.max(lcdError,expected.distanceTo(new THREE.Vector3().fromBufferAttribute(lp,i)));}
   check(lcdError<1e-8,'Actual LCD vertices differ from pinned profile-after');
   equal(Array.from(lcd.geometry.index.array),after.surfaces.lcd.indices,'Actual LCD indices changed');equal(Array.from(lcd.geometry.attributes.uv.array),after.surfaces.lcd.uvs.map(Math.fround),'Actual LCD UV changed');
   report.lcd={vertices:lp.count,maxPositionErrorM:lcdError,x:cfg.pov.profileOverride.lcdX};
   // Bone matrices are Float32. Evaluate both copies at the same distant track
   // coordinates rather than compare world-quantized skins with an origin rig.
   // This detached carrier is never inserted into the game's rendered scene.
   const referenceCarrier=new THREE.Group();referenceCarrier.matrixAutoUpdate=false;referenceCarrier.add(reference.scene);
   report.referenceConditioning='Detached original44cc uses a copy of the actual hub world transform before skeleton evaluation; both results are compared in hub coordinates.';
   const p=new THREE.Vector3(),q=new THREE.Vector3(),identity=new THREE.Matrix4();let maximumVertexError=0,maximumGripError=0,maximumTransformError=0,comparedVertices=0,comparedGripVertices=0;
   for(const angle of [0,90,-90,180,-180]){
    game.sim.roadAngle=angle/180*ApexGP.CAR.maxLock;await tick();game.scene.updateMatrixWorld(true);
    const f=angle>=0?97+angle*48/180:193+(-angle)*48/180;check(Math.abs(root().userData.steeringFrame-f)<1e-8,'Actual steering frame changed');
    referenceCarrier.matrix.copy(hub.matrixWorld);action.reset().play();referenceMixer.setTime(f/24);referenceCarrier.updateMatrixWorld(true);const inverse=hub.matrixWorld.clone().invert(),wheelInverse=wheel.matrixWorld.clone().invert(),parts=[];
    for(const pair of pairs){
     pair.actual.skeleton.update();pair.expected.skeleton.update();let error=0;const count=pair.actual.geometry.attributes.position.count;
     for(let i=0;i<count;i++){
      p.fromBufferAttribute(pair.actual.geometry.attributes.position,i);pair.actual.boneTransform(i,p);p.applyMatrix4(pair.actual.matrixWorld).applyMatrix4(inverse);
      q.fromBufferAttribute(pair.expected.geometry.attributes.position,i);pair.expected.boneTransform(i,q);q.applyMatrix4(pair.expected.matrixWorld).applyMatrix4(inverse);
      error=Math.max(error,p.distanceTo(q));
     }
     maximumVertexError=Math.max(maximumVertexError,error);comparedVertices+=count;parts.push({name:pair.name,vertices:count,maxErrorM:error});await frame();
    }
    let gripError=0;
    for(const grip of grips)for(const i of grip.vertices){p.fromBufferAttribute(grip.mesh.geometry.attributes.position,i).applyMatrix4(grip.mesh.matrixWorld).applyMatrix4(inverse);q.fromBufferAttribute(sourceWheel.geometry.attributes.position,i).applyMatrix4(sourceWheel.matrixWorld).applyMatrix4(inverse);gripError=Math.max(gripError,p.distanceTo(q));comparedGripVertices++;}
    maximumGripError=Math.max(maximumGripError,gripError);
    const actualWheel=new THREE.Matrix4().multiplyMatrices(inverse,wheel.matrixWorld),expectedWheel=new THREE.Matrix4().multiplyMatrices(inverse,sourceWheel.matrixWorld);let transformError=Math.max(...actualWheel.elements.map((v,i)=>Math.abs(v-expectedWheel.elements[i])));
    for(const mesh of authored){const local=new THREE.Matrix4().multiplyMatrices(wheelInverse,mesh.matrixWorld);transformError=Math.max(transformError,...local.elements.map((v,i)=>Math.abs(v-identity.elements[i])));}
    maximumTransformError=Math.max(maximumTransformError,transformError);
    report.poseInProgress={angle,frame:f,parts,maxGripErrorM:gripError,maxRigidTransformError:transformError};
    check(parts.every(part=>part.maxErrorM<1e-7)&&gripError<1e-7&&transformError<1e-9,'Preserved geometry/rigid transform mismatch');
    const draws=labelMainDraws;await tick();check(labelMainDraws>draws&&worldVisible(label),'MASK label primitive not drawn in main pass');
    check(game.renderer.getContext().getError()===0,'WebGL error at sampled pose');
    report.poses.push({angle,frame:f,parts,grips:grips.map(g=>({id:g.id,side:g.side,triangles:g.triangles,vertices:g.vertices.length})),maxGripErrorM:gripError,maxRigidTransformError:transformError,labelMainPassDraws:labelMainDraws,glError:0});
    report.capture={angle,frame:f};await wait(()=>report.capture===null,'Runner pose capture');
   }
   report.geometry={maximumVertexErrorM:maximumVertexError,comparedVertices,maximumGripErrorM:maximumGripError,comparedGripVertices,maximumTransformError,sourceGripTriangles:5530,authoredPrimitiveGroups:7};
   report.checks.push('Five sampled frames preserve every vertex of four skinned parts, exact grip membership and rigid authored transforms');
   const version=lcd.material.map.version;game.sim.gear=7;game.sim.rpm=12000;await tick(12);
   check(lcd.material.map.version>version,'Live LCD did not update');check(mirrorFrames>0&&mirrorNonblack>100,'Live mirror target did not render');check(renderChecks>0,'No main-pass overlap checks');
   report.live={lcdUpdates:lcd.material.map.version-version,mirrorFrames,mirrorNonblack,renderChecks,labelMainDraws};report.checks.push('63-vertex reviewed LCD, live dashboard, two live mirrors, visible MASK.5 labels and single road-wheel set');
   game.camera(0);await tick();check(!root().visible&&game.scene.getObjectByName('player-car').getObjectByName('body').visible,'POV leaked into chase');game.camera(1);await tick();check(!root().visible,'POV leaked into T-cam');game.camera(2);await tick();check(root().visible,'POV did not return');report.checks.push('Chase/T-cam/cockpit switching');
   const owned={geometry:new Set(),material:new Set(),texture:new Set(),skeleton:new Set()},shared=new Set([lcd.material.map,leftMirror.material.map]);
   root().traverse(o=>{if(o.geometry)owned.geometry.add(o.geometry);if(o.skeleton)owned.skeleton.add(o.skeleton);for(const m of [].concat(o.material||[]))owned.material.add(m);});
   for(const m of owned.material)for(const v of Object.values(m))if(v?.isTexture&&!shared.has(v))owned.texture.add(v);
   const disposed=[];for(const kind of ['geometry','material','texture'])for(const item of owned[kind]){const record={kind,count:0};item.addEventListener('dispose',()=>record.count++);disposed.push(record);}
   for(const item of owned.skeleton){const original=item.dispose.bind(item),record={kind:'skeleton',count:0};item.dispose=()=>{record.count++;original();};disposed.push(record);}
   game.team('mclaren');await ready('mclaren');await tick();check(!root()&&game.scene.getObjectByName('shared-cockpit').visible,'Fallback cockpit not restored');check(disposed.every(v=>v.count===1),'Swap disposal must occur once per owned resource');report.swapDisposal=Object.fromEntries(Object.entries(owned).map(([k,v])=>[k,v.size]));report.checks.push('Swap disposes each owned geometry/material/texture/skeleton exactly once');
   for(const mode of ['http','hash']){failMode=mode;game.team('ferrari');await wait(()=>latestTelemetry?.modelError.includes('cockpit'),'Visible '+mode+' failure');check(!latestTelemetry.ready&&!root(),'Failed cockpit attached or marked ready');game.team('mclaren');await ready('mclaren');}
   failMode='';game.team('ferrari');await ready('ferrari');report.checks.push('HTTP/hash failures are visible and retry recovers');
   game.team('mclaren');await ready('mclaren');let release;hold={promise:new Promise(r=>release=r)};game.team('ferrari');game.begin({});await tick(4);check(!latestTelemetry.ready&&game.state.lightsT===0,'Race lights advanced before cockpit ready');game.team('mclaren');hold=null;release();await ready('mclaren');await tick(6);check(!root(),'Obsolete load attached after team swap');report.checks.push('Race readiness waits; stale held request cannot attach');
   game.destroy();window.fetch=sourceFetch;
   let lateScene=null,deliver=null;
   THREE.GLTFLoader.prototype.parse=function(bytes,path,onLoad,onError){return originalParse.call(this,bytes,path,gltf=>{if(gltf.scene.getObjectByName('ferrari_wheel_rigid')){lateScene=gltf.scene;deliver=()=>onLoad(gltf);}else onLoad(gltf);},onError);};
   lateCanvas=document.createElement('canvas');lateCanvas.style.cssText='position:fixed;width:1px;height:1px';document.body.append(lateCanvas);lateGame=ApexGP.create(lateCanvas,{team:'ferrari',quality:0});lateGame.mute(true);await wait(()=>lateScene,'Late decoded driver');
   const lateGeometry=new Set(meshes(lateScene.getObjectByName('ferrari_wheel_rigid')).map(m=>m.geometry));check(lateGeometry.size===9,'Nine distinct late wheel primitive geometries required');const lateCounts=[];
   for(const geometry of lateGeometry){const record={count:0};geometry.addEventListener('dispose',()=>record.count++);lateCounts.push(record);}
   lateGame.destroy();lateDestroyed=true;THREE.GLTFLoader.prototype.parse=originalParse;deliver();await tick(4);check(lateCounts.every(v=>v.count===1)&&!lateGame.scene.getObjectByName('team-pov-ferrari'),'Late decoded wheel leaked or attached');report.lateDisposal={distinctWheelGeometries:lateGeometry.size,counts:lateCounts.map(v=>v.count)};report.checks.push('Destroy before decode callback disposes all nine wheel primitive geometries exactly once');
   report.status='PASS';
  }catch(error){report.status='FAIL';report.error=error.stack;console.error('V4 integration harness:',error);}
  finally{
   window.fetch=sourceFetch;game.renderer.render=sourceRender;THREE.GLTFLoader.prototype.parse=originalParse;
   if(label&&labelAfterRender)label.onAfterRender=labelAfterRender;
   if(referenceMixer){referenceMixer.stopAllAction();referenceMixer.uncacheRoot(reference.scene);}disposeReference(reference?.scene);
   if(lateGame&&!lateDestroyed)lateGame.destroy();lateCanvas?.remove();
   report.limits=['Preservation/function regression using a separately loaded original44cc and the same Three loader/mixer; not independent Blender ground truth.','Five finite steering frames only; no continuous collision, anatomy or full wheel-accuracy verdict.','MASK primitive draw and screenshots establish sampled rendering; no sustained frame-time or GPU benchmark.'];
  }
 })();
})();
