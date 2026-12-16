/** Verify and package F1 runtimes. Source ledger takes precedence when available. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { applyReviewedPovProfiles } from './lib/f1-reviewed-pov-profile.mjs';
import { applyReviewedWheelPresentation } from './lib/f1-reviewed-wheel-presentation.mjs';
import { applyPaintSupports } from './lib/f1-paint-supports.mjs';
import { reviewedFerrariCowlPaint, validateFerrariCowlPaint } from './lib/f1-reviewed-ferrari-cowl.mjs';
import { validateFerrariFrontWing } from './lib/f1-ferrari-front-wing-scope.mjs';
import { validateFerrariRoadWheels } from './lib/f1-ferrari-road-wheel-scope.mjs';
import { validateFerrariFrontSuspension } from './lib/f1-ferrari-front-suspension-scope.mjs';
import { validateFerrariRearWing } from './lib/f1-ferrari-rear-wing-scope.mjs';
import { validateFerrariMelbourneFlanks } from './lib/f1-ferrari-melbourne-flank-scope.mjs';
import { reviewedMclarenFrontAero } from './lib/f1-reviewed-mclaren-front-aero.mjs';
import { validateMclarenFrontAero } from './lib/f1-mclaren-front-aero-scope.mjs';
import { reviewedAstonFrontAero } from './lib/f1-reviewed-aston-front-aero.mjs';
import { reviewedCadillacFrontAero } from './lib/f1-reviewed-cadillac-front-aero.mjs';
import { validateAstonFrontAero } from './lib/f1-aston-front-aero-scope.mjs';
import { validateCadillacFrontAero } from './lib/f1-cadillac-front-aero-scope.mjs';
import { validateCadillacMelbourneNose } from './lib/f1-cadillac-melbourne-nose-scope.mjs';
import { validateCadillacMelbourneFlanks } from './lib/f1-cadillac-melbourne-flank-scope.mjs';
import { validateCadillacRightSide } from './lib/f1-cadillac-melbourne-right-side-scope.mjs';
import { validateCadillacCockpitFinish } from './lib/f1-cadillac-melbourne-cockpit-scope.mjs';
import { validateCadillacBahrainWheel } from './lib/f1-cadillac-bahrain-wheel-scope.mjs';
import { validateCadillacMelbourneRoadWheels } from './lib/f1-cadillac-melbourne-road-wheel-scope.mjs';
import { reviewedAudiFrontAero } from './lib/f1-reviewed-audi-front-aero.mjs';
import { reviewedWilliamsFrontAero, validateWilliamsFrontAero } from './lib/f1-williams-front-aero-scope.mjs';
import { validateAudiFrontAero } from './lib/f1-audi-front-aero-scope.mjs';
import { validateAudiMelbourneNose } from './lib/f1-audi-melbourne-nose-scope.mjs';
import { validateAudiCockpitFinish } from './lib/f1-audi-cockpit-finish-scope.mjs';
import { validateAudiOuterHalo } from './lib/f1-audi-outer-halo-scope.mjs';
import { validateAudiCoaming } from '../assets/f1-2026/audi-r26-melbourne-coaming-study/scope.mjs';
import { validateAudiRearWing } from './lib/f1-audi-rear-wing-scope.mjs';
import { validateAudiMelbourneRoadWheels } from './lib/f1-audi-melbourne-road-wheel-scope.mjs';
import { validateAstonRearAero } from './lib/f1-aston-rear-aero-scope.mjs';
import { validateAstonMelbourneFinish } from './lib/f1-aston-melbourne-finish-scope.mjs';
import { validateAstonMelbourneNose } from './lib/f1-aston-melbourne-nose-scope.mjs';
import { validateAstonMelbourneRoadWheels } from './lib/f1-aston-melbourne-road-wheels-scope.mjs';
export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ids = ['mclaren','ferrari','redbull','mercedes','aston','alpine','williams','racingbulls','haas','audi','cadillac'];
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const json = filename => JSON.parse(fs.readFileSync(filename,'utf8'));
function readModel(filename, expectedHash) {
  const data=fs.readFileSync(filename);
  assert.equal(hash(data),expectedHash,filename+' SHA-256 mismatch');
  assert.equal(data.toString('ascii',0,4),'glTF'); assert.equal(data.readUInt32LE(4),2);
  assert.equal(data.readUInt32LE(8),data.length); assert.equal(data.readUInt32LE(16),0x4e4f534a);
  const size=data.readUInt32LE(12); assert(size>0 && size+20<=data.length);
  return {data,doc:JSON.parse(data.toString('utf8',20,20+size))};
}
function triangles(doc) {
  return doc.meshes.reduce((count,m)=>count+m.primitives.reduce((n,p)=>{
    assert(p.indices!==undefined && p.attributes.POSITION!==undefined && p.attributes.NORMAL!==undefined,'Indexed positions/normals required');
    if(doc.materials?.[p.material]?.pbrMetallicRoughness?.baseColorTexture)assert(p.attributes.TEXCOORD_0!==undefined,'Textured material requires UVs');
    assert.equal(p.mode??4,4); return n+doc.accessors[p.indices].count/3;
  },0),0);
}
function localPath(root,relative,label) {
  assert(typeof relative==='string'&&relative&&!path.isAbsolute(relative),label+' must be relative');
  const resolved=path.resolve(root,relative),rel=path.relative(root,resolved);
  assert(rel&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel),label+' must remain inside its root');
  const realRelative=path.relative(fs.realpathSync(root),fs.realpathSync(resolved));
  assert(realRelative&&!realRelative.startsWith('..'+path.sep)&&realRelative!=='..'&&!path.isAbsolute(realRelative),label+' symlink must remain inside its root');return resolved;
}
function validateExterior(id,car,doc) {
  const meshCount=car.meshCount??5;assert(Number.isInteger(meshCount)&&meshCount>=5, id+' explicit mesh count');
  assert.equal(doc.meshes.length,meshCount,id+' mesh count');assert(doc.nodes.some(n=>n.name===car.root));assert.equal(triangles(doc),car.triangles);
  const wheels=doc.nodes.filter(n=>n.extras?.wheel!==undefined).sort((a,b)=>a.extras.wheel-b.extras.wheel);
  assert.deepEqual(wheels.map(n=>n.extras.wheel),[0,1,2,3]);assert.equal(car.wheels.length,4);
  wheels.forEach((n,i)=>{assert(n.translation.every((v,a)=>Math.abs(v-car.wheels[i].position[a])<1e-5),id+' wheel pivot');assert(car.wheels[i].radius>.3&&car.wheels[i].radius<.4);assert(car.wheels[i].width>.2&&car.wheels[i].width<.5);});
  const wheelNodes=new Set();function visit(i){if(wheelNodes.has(i))return;wheelNodes.add(i);for(const c of doc.nodes[i].children||[])visit(c);}
  for(const w of wheels)visit(doc.nodes.indexOf(w));
  assert.equal(doc.nodes.filter(n=>n.name==='body'&&n.mesh!==undefined).length,1,id+' one body node');
  for(const [i,n] of doc.nodes.entries())if(n.mesh!==undefined&&n.name!=='body'&&!wheelNodes.has(i)) {
    assert.strictEqual(n.extras?.carBody,true,id+' extra static mesh must be tagged carBody: '+n.name);
    assert(n.extras?.wheel===undefined&&n.skin===undefined,id+' extra carBody part must be static');
  }
}
const legacyPovMeshes = kind => kind==='driver'?5:7;
function validatePovPart(id,kind,part,doc) {
  const label=id+' POV '+kind,meshCount=part.meshCount??legacyPovMeshes(kind);
  assert(Number.isInteger(meshCount)&&meshCount>=legacyPovMeshes(kind),label+' explicit mesh count');
  assert.equal(doc.meshes.length,meshCount,label+' mesh count');assert.equal(triangles(doc),part.triangles,label+' triangle count');
  if(kind==='driver') {
    assert.equal(doc.skins.length,4);assert.equal(doc.skins.reduce((n,s)=>n+s.joints.length,0),238);
    assert.equal(doc.nodes.filter(n=>n.skin!==undefined).length,4,label+' four skinned meshes');
    assert.equal(doc.nodes.filter(n=>n.name==='ferrari_wheel_rigid'&&n.mesh!==undefined).length,1,label+' rigid wheel');
    assert.equal(doc.animations.length,1);assert.equal(doc.animations[0].name,'Scene');
    return;
  }
  const fixed=['body','ferrari_cockpit_lining_trial','ferrari_halo_reference_trial'];
  const wheels=['front_left','front_right','rear_left','rear_right'].map(w=>'wheel_'+w+'_steer');
  for(const name of [...fixed,...wheels])assert.equal(doc.nodes.filter(n=>n.name===name).length,1,label+' required node: '+name);
  const wheelNodes=new Set();function visit(i){if(wheelNodes.has(i))return;wheelNodes.add(i);for(const c of doc.nodes[i].children||[])visit(c);}
  for(const name of wheels)visit(doc.nodes.findIndex(n=>n.name===name));
  for(const [i,n] of doc.nodes.entries())if(n.mesh!==undefined&&!fixed.includes(n.name)&&!wheelNodes.has(i)) {
    assert.strictEqual(n.extras?.carBody,true,label+' extra static mesh must be tagged carBody: '+n.name);
    assert(n.skin===undefined&&n.extras?.wheel===undefined,label+' added body part must be static');
  }
}
function derivativeInputs(root,label,d,pinnedHash) {
  const recipe=fs.readFileSync(localPath(root,d.recipe,'Derivative recipe'));
  if(d.recipeSha256)assert.equal(hash(recipe),d.recipeSha256,label+' recipe SHA-256 mismatch');
  const allowedSources=new Set([d.sourceSha256,pinnedHash]),seenInputs=new Set();
  assert(d.inputs===undefined||(Array.isArray(d.inputs)&&d.inputs.length<=32),label+' derivative inputs must be a bounded list');
  for(const input of d.inputs||[]) {
    assert(input&&/^[a-f0-9]{64}$/.test(input.sha256),label+' input SHA-256 required');
    const inputPath=localPath(root,input.file,'Derivative input');assert(!seenInputs.has(inputPath),label+' duplicate derivative input');seenInputs.add(inputPath);
    assert.equal(hash(fs.readFileSync(inputPath)),input.sha256,label+' derivative input SHA-256 mismatch: '+input.file);
    if(input.file.endsWith('.glb'))allowedSources.add(input.sha256);
  }
  return allowedSources;
}
function validateAppendedPovCar(original,current,rootName) {
  const a=original.doc,b=current.doc,label='POV car derivative';
  // This scoped override appends static artwork. It cannot silently replace the
  // original cockpit, road wheels, source texture, lining or halo.
  for(const key of ['meshes','accessors','bufferViews','materials','images','textures','samplers'])assert.deepEqual((b[key]||[]).slice(0,(a[key]||[]).length),a[key]||[],label+' changed original '+key);
  for(const key of ['skins','animations'])assert.deepEqual(b[key],a[key],label+' changed original '+key);
  assert.equal(b.buffers.length,a.buffers.length,label+' changed source buffers');
  a.buffers.forEach((buffer,i)=>{const {byteLength:before,...old}=buffer,{byteLength:after,...retained}=b.buffers[i];assert.deepEqual(retained,old,label+' changed original buffer metadata');assert(after>=before,label+' truncated source buffer');});
  assert.equal(b.meshes.length,a.meshes.length+1,label+' must append one mesh');
  assert.equal(b.nodes.length,a.nodes.length+1,label+' must append one node');
  let parents=0;
  a.nodes.forEach((node,i)=>{
    if(node.name!==rootName){assert.deepEqual(b.nodes[i],node,label+' changed original node');return;}
    parents++;const {children:oldChildren,...oldNode}=node,{children:newChildren,...newNode}=b.nodes[i];
    assert.deepEqual(newNode,oldNode,label+' changed root metadata');assert.deepEqual(newChildren, [...oldChildren,a.nodes.length],label+' root must append only the new node');
  });
  assert.equal(parents,1,label+' original root missing');assert.deepEqual(b.scenes,a.scenes,label+' changed original scenes');assert.equal(b.scene,a.scene);
  const added=b.nodes[a.nodes.length];assert.equal(added.mesh,a.meshes.length);assert.strictEqual(added.extras?.carBody,true);assert.equal(added.skin,undefined);
  for(const p of b.meshes[a.meshes.length].primitives){assert.equal(b.materials[p.material].alphaMode,'MASK',label+' added artwork must use MASK');assert(Number.isFinite(b.materials[p.material].alphaCutoff),label+' alpha cutoff required');}
  const binary=data=>{const at=20+data.readUInt32LE(12);assert.equal(data.readUInt32LE(at+4),0x004e4942);return data.subarray(at+8,at+8+data.readUInt32LE(at));};
  const sourceBin=binary(original.data),currentBin=binary(current.data);assert(currentBin.subarray(0,sourceBin.length).equals(sourceBin),label+' original binary prefix changed');
}
const compactCockpitPins = {
  haas: {
    prefix:'VF26', forwardContext:'vf26-source-front-v1',
    exterior:'ff504d9be166ea6c8d63777fe6f5bf96c0ea20b27fb62615274084e1179eb668',
    cockpit:'88a16112fab6484ab23cd33d82871820fd537b7d8b7cd2ed2121d12adb86052b',
  },
  alpine: {
    prefix:'A526', forwardContext:'a526-source-front-v1',
    exterior:'7fa8a3d1cd39aa50492625969c088ae6a3170ff6925ba641694e527641b458b1',
    cockpit:'ef44abc715babc878166e73386488017c3c0fe825b14d2cc4d261277c24676fb',
  },
  racingbulls: {
    prefix:'VCARB03', forwardContext:'vcarb03-source-front-v1',
    exterior:'e8e793777a0cfe85d37a6bbd702583ba1a6cddaa050d849a387dc2cd9f1b1258',
    cockpit:'90e7739cfdec71da541929600ab32026665c44efb095432da920f04f482c4208',
  },
};

function addFittedCockpits(assets,catalog,manifest,files,mclarenAero,astonAero,cadillacAero,audiAero,williamsAero) {
  for(const [id,entry] of Object.entries(manifest?.cars||{})) {
    const profile=entry.fittedCockpit;
    if(!profile)continue;
    const car=catalog[id],part=profile.part;
    const mclaren=id==='mclaren'&&profile.presentation==='mcl40-articulated-v1';
    const audi=id==='audi'&&profile.presentation==='r26-articulated-v1';
    const redbull=id==='redbull'&&profile.presentation==='rb22-articulated-v1';
    const cadillac=id==='cadillac'&&profile.presentation==='mac26-articulated-v1';
    const aston=id==='aston'&&profile.presentation==='amr26-articulated-v1';
    const williams=id==='williams'&&profile.presentation==='fw48-articulated-v1';
    const pin=compactCockpitPins[id];
    const compact=pin&&profile.presentation===pin.prefix.toLowerCase()+'-articulated-v1';
    assert((id==='mercedes'||mclaren||audi||redbull||cadillac||aston||williams||compact)&&car&&!car.pov,id+' unsupported fitted cockpit');
    assert.equal(car.sha256,profile.exteriorSha256,id+' fitted cockpit exterior');
    assert.equal(part.file,id+'-pov-fit.glb');
    const filename=localPath(assets,part.sourceFile,'Fitted cockpit source');
    const file={...readModel(filename,part.sha256),filename};
    const doc=file.doc;
    assert(!doc.skins&&!doc.animations,id+' fitted cockpit uses a rigid wheel');
    assert.equal(doc.meshes.length,part.meshes);
    assert.equal(doc.meshes.flatMap(mesh=>mesh.primitives).length,part.renderPrimitives);
    assert.equal(triangles(doc),part.triangles);
    for(const key of ['eye','look','wheelHub','rigDelta'])assert(profile[key].length===3&&profile[key].every(Number.isFinite),id+' fitted cockpit '+key);
    assert(profile.look[0]>profile.eye[0]&&profile.fov>30&&profile.fov<100&&Number.isFinite(profile.rakeZ));
    assert.deepEqual(doc.nodes.filter(n=>n.extras?.liveSurface).map(n=>n.extras.liveSurface).sort(),['driver-display','rear-left','rear-right']);
    const prefix=compact?pin.prefix:williams?'FW48':aston?'AMR26':cadillac?'MAC26':redbull?'RB22':audi?'R26':mclaren?'MCL40':null;
    const hub=doc.nodes.find(n=>n.name===(prefix?prefix+'_steering_hub':'W17_steering_hub'));
    const wheel=doc.nodes.findIndex(n=>n.name===(prefix?prefix+'_steering_wheel':'W17_DEDICATED_WHEEL_STUDY'));
    assert(hub&&wheel>=0&&hub.children.includes(wheel));
    assert.deepEqual(hub.translation,profile.wheelHub);
    assert.deepEqual(hub.rotation,[0,0,Math.sin(profile.rakeZ/2),Math.cos(profile.rakeZ/2)]);
    if(prefix) {
      assert.deepEqual(profile.rigDelta,[0,0,0]);
      assert(!profile.sleeveRule&&!profile.sleeveRuleFile&&!profile.sleeveRuleSha256);
    }
    const scale = doc.nodes[wheel].scale ?? [1,1,1];
    assert.deepEqual(scale,profile.wheelScale ?? [1,1,1]);
    if(!aston&&!williams&&!compact) {
      assert.equal(profile.wheelScale,undefined);
      assert.equal(profile.risingElbowDegrees,undefined);
    }
    const lamps=doc.nodes[wheel].children.map(index=>doc.nodes[index]).filter(n=>n.extras?.shiftLamp!==undefined);
    assert.equal(lamps.length,profile.shiftLampCount ?? 0);
    if(compact) {
      assert.equal(profile.forwardContext,pin.forwardContext);
      assert.equal(profile.exteriorSha256,pin.exterior);
      assert.equal(part.sha256,pin.cockpit);
      assert.deepEqual(profile.wheelHub,[.52,.758,0]);
      assert.equal(profile.rakeZ,-.28);
      assert.deepEqual(profile.wheelScale,[1,0.7991296438278239,0.7991296438278239]);
      assert.equal(profile.risingElbowDegrees,-4);
      assert.equal(profile.shiftLampCount,15);
      assert.deepEqual(lamps.map(n=>n.extras.shiftLamp),Array.from({length:15},(_,i)=>i));
      assert(doc.nodes.some(n=>n.name===pin.prefix+'_original_forward_body'&&n.mesh!==undefined));
    } else if(williams) {
      assert.equal(profile.forwardContext,'fw48-source-front-v1');
      assert.equal(profile.exteriorSha256,williamsAero?.exterior??'55e420e00b0bfabe1807a1122b93a0d9eb9868814d90a6047158c3e24d59ffeb');
      assert.equal(part.sha256,williamsAero?.cockpit??'ffbbfc3aa746fc46afeac2d79f66406d35dcc9d4d354066bdd0d3c19f12bcefa');
      if(williamsAero) {
        const {file:source,sha256}=williamsAero.prior.cockpit;
        validateWilliamsFrontAero(readModel(localPath(assets,source,'Previous Williams cockpit'),sha256),file,'cockpit');
      }
      assert.deepEqual(profile.wheelHub,[.52,.758,0]);
      assert.equal(profile.rakeZ,-.28);
      assert.deepEqual(profile.wheelScale,[1,0.7991296438278239,0.7991296438278239]);
      assert.equal(profile.risingElbowDegrees,-4);
      assert.equal(profile.shiftLampCount,18);
      assert.deepEqual(lamps.map(n=>n.extras.shiftLamp),Array.from({length:18},(_,i)=>i));
      assert(doc.nodes.some(n=>n.name==='FW48_original_forward_body'&&n.mesh!==undefined));
    } else if(aston) {
      assert.equal(profile.forwardContext,'amr26-source-front-v1');
      const finish=astonAero?.rear?.finish;
      assert.equal(profile.exteriorSha256,astonAero?.active.exterior??'336bdbfb38ea68def86e729f471f4220d5e2be497b3746684a196cf9349bfb11');
      assert.equal(part.sha256,astonAero?.active.cockpit??'f0c20ea3c37129e31eedac8580fe608190f5f5c18e5698cac59f2e8fe353460e');
      if(astonAero) {
        const previous=astonAero.previousCockpit;
        const old=readModel(localPath(assets,previous.file,'Previous Aston Martin fitted cockpit'),previous.sha256);
        const front=finish?readModel(localPath(assets,finish.previousCockpit.file,'Previous Aston Martin cockpit finish'),finish.previousCockpit.sha256):file;
        validateAstonFrontAero(old,front,'cockpit');
        if(finish) {
          const nose=finish.nose;
          const painted=nose?readModel(localPath(assets,nose.previousCockpit.file,'Previous Aston Martin cockpit nose'),nose.previousCockpit.sha256):file;
          assert.equal(hash(validateAstonMelbourneFinish(front,painted,'cockpit')),finish.atlas);
          if(nose)assert.equal(hash(validateAstonMelbourneNose(painted,file)),nose.atlas);
        }
      }
      assert.deepEqual(profile.wheelHub,[.52,.758,0]);
      assert.equal(profile.rakeZ,-.28);
      assert.deepEqual(profile.wheelScale,[1,0.7991296438278239,0.7991296438278239]);
      assert.equal(profile.risingElbowDegrees,-4);
      assert(doc.nodes.some(n=>n.name==='AMR26_original_forward_body'&&n.mesh!==undefined));
    } else if(cadillac) {
      assert.equal(profile.forwardContext,'mac26-source-front-v1');
      if(cadillacAero) {
        const previous=cadillacAero.previousCockpit;
        const old=readModel(localPath(assets,previous.file,'Previous Cadillac fitted cockpit'),previous.sha256);
        const {nose,flanks,cockpitFinish,wheelFinish}=cadillacAero;
        const wing=nose?readModel(localPath(assets,nose.cockpitFile,'Previous Cadillac wing cockpit'),cadillacAero.cockpit):file;
        validateCadillacFrontAero(old,wing,'cockpit');
        if(nose){
          const painted=flanks?readModel(localPath(assets,flanks.previousCockpit.file,'Previous Cadillac nose cockpit'),
            flanks.previousCockpit.sha256):file;
          assert.equal(hash(validateCadillacMelbourneNose(wing,painted,'cockpit')),nose.atlas);
          if(flanks){
            const lettered=cockpitFinish?readModel(localPath(assets,cockpitFinish.previousCockpit.file,'Previous Cadillac flank cockpit'),
              cockpitFinish.previousCockpit.sha256):file;
            const {body,artwork}=validateCadillacMelbourneFlanks(painted,lettered,'cockpit');
            assert.equal(hash(body),flanks.bodyAtlas);
            assert.equal(hash(artwork),flanks.artAtlas);
            if(cockpitFinish){
              const trimmed=wheelFinish?readModel(localPath(assets,wheelFinish.previousCockpit.file,'Previous Cadillac cockpit trim'),
                wheelFinish.previousCockpit.sha256):file;
              assert.equal(hash(validateCadillacCockpitFinish(lettered,trimmed)),cockpitFinish.atlas);
              if(wheelFinish){
                assert.deepEqual(validateCadillacBahrainWheel(trimmed,file).map(hash),wheelFinish.atlases);
                assert.deepEqual(lamps.map(node=>node.extras.shiftLamp),Array.from({length:wheelFinish.shiftLampCount},(_,i)=>i));
              }
            }
          }
        }
      } else {
        assert(['4e62f5383ea4f485f0dd1fd2780f69fed0bc928f173a16514e635cb47424b0c8','23f20bc59e7d1afa6ba7e1553815d63ee44bb99c9e04eb3df5b4f97d277a1441'].includes(profile.exteriorSha256),'MAC-26 source revision');
        assert.equal(part.sha256,'964b3d59ab16e6fad94296d1cb7c1ab28ff893a63da436bde7a6a453783a4e06');
      }
      assert.deepEqual(profile.wheelHub,[.52,.758,0]);
      assert.equal(profile.rakeZ,-.28);
      for(const name of ['MAC26_original_forward_body','MAC26_original_nose_number']) assert(doc.nodes.some(n=>n.name===name&&n.mesh!==undefined));
    } else if(redbull) {
      assert.equal(profile.forwardContext,'rb22-source-front-v1');
      assert.equal(profile.exteriorSha256,'9b637d5ebb22bfd2a0969d4000dd8923902aa739665f8bb24113c8ce1069aa41');
      assert.equal(part.sha256,'32b8f73c81765d8761abc2ddd0d8cf5ae8889fd37590f832c25bfd65eab50cba');
      assert.deepEqual(profile.wheelHub,[.52,.758,0]);
      assert.equal(profile.rakeZ,-.28);
      for(const name of ['RB22_original_forward_body','RB22_original_nose_livery']) assert(doc.nodes.some(n=>n.name===name&&n.mesh!==undefined));
    } else if(audi) {
      assert.equal(profile.forwardContext,'r26-source-front-v1');
      if(audiAero) {
        const {previousCockpit:previous,nose,flanks,cockpitFinish,outerHalo}=audiAero;
        const old=readModel(localPath(assets,previous.file,'Previous Audi fitted cockpit'),previous.sha256);
        const wing=nose?readModel(localPath(assets,nose.cockpitFile,'Previous Audi wing cockpit'),audiAero.cockpit):file;
        validateAudiFrontAero(old,wing,'cockpit');
        if(nose){
          const painted=flanks?readModel(localPath(assets,flanks.previousCockpit.file,'Previous Audi nose cockpit'),
            flanks.previousCockpit.sha256):file;
          assert.equal(hash(validateAudiMelbourneNose(wing,painted,'cockpit')),nose.atlas);
          if(flanks){
            const flankModel=cockpitFinish?readModel(localPath(assets,cockpitFinish.previousCockpit.file,'Previous Audi flank cockpit'),
              cockpitFinish.previousCockpit.sha256):file;
            assert.equal(hash(validateAudiMelbourneNose(painted,flankModel,'cockpit')),flanks.atlas);
            if(cockpitFinish){
              const finished=outerHalo?readModel(localPath(assets,outerHalo.previousCockpit.file,'Previous Audi cockpit finish'),
                outerHalo.previousCockpit.sha256):file;
              validateAudiCockpitFinish(flankModel,finished);
              if(outerHalo)assert.equal(hash(validateAudiCoaming(finished,file)),outerHalo.coamingAtlas);
            }
          }
        }
      } else {
        assert.equal(profile.exteriorSha256,'e17d36023f97f064a533a4814386fa75938e0f3c722b1f57876116a85d34c93c');
        assert.equal(part.sha256,'7e45bc85a4ce9372171ad3d21546f4c138ce9bab9e08421d8997f50031905d45');
      }
      assert.deepEqual(profile.wheelHub,[.52,.758,0]);
      assert.equal(profile.rakeZ,-.28);
      assert(doc.nodes.some(n=>n.name==='R26_original_forward_body'&&n.mesh!==undefined));
    } else if(mclaren) {
      const hasSourceFront=profile.forwardContext==='mcl40-source-front-v1';
      if(!hasSourceFront)assert.equal(profile.forwardContext,undefined);
      if(mclarenAero) {
        assert(hasSourceFront);
        assert.equal(part.sha256,mclarenAero.cockpit);
        const previous=mclarenAero.previousCockpit;
        const old=readModel(localPath(assets,previous.file,'Previous McLaren fitted cockpit'),previous.sha256);
        validateMclarenFrontAero(old,file,'cockpit');
      } else assert.equal(part.sha256,hasSourceFront?'48e022c87b553b907c59bd8a9fc55d22baaa34aa76843d72a4a6e5b02c47986a':
        '9fddcd6e318ddbf66d3220021573b7923b972bbaadc1d5296b5031a5ab349c5b');
      assert.equal(doc.nodes[wheel].children.length,11);
    } else {
      const rule=fs.readFileSync(localPath(assets,profile.sleeveRuleFile,'Fitted cockpit sleeve rule'));
      assert.equal(hash(rule),profile.sleeveRuleSha256,id+' fitted cockpit rule hash');
      assert.deepEqual(JSON.parse(rule),profile.sleeveRule);
    }
    assert(!files.has(part.file));
    files.set(part.file,file);
    car.fittedCockpit=structuredClone(profile);
  }
}
function validate(catalog,files) {
  assert.deepEqual(Object.keys(catalog).sort(),[...ids].sort());
  assert.equal(new Set(Object.values(catalog).map(c=>c.sha256)).size,11);
  for(const [id,car] of Object.entries(catalog)) {
    assert.equal(car.file,id+'.glb'); const {doc}=files.get(car.file);
    validateExterior(id,car,doc);
    if(!car.pov)continue; const pov=car.pov;
    for(const kind of ['car','driver']) {
      const part=pov[kind],{doc:d}=files.get(part.file);validatePovPart(id,kind,part,d);
    }
    assert.equal(pov.surfaces.mirrors.length,2);
    for(const s of [pov.surfaces.lcd,...pov.surfaces.mirrors]) {
      assert.equal(s.positions.length/3,s.uvs.length/2); assert(s.positions.every(Number.isFinite)&&s.uvs.every(Number.isFinite));
      assert(s.indices.every(i=>Number.isInteger(i)&&i>=0&&i<s.positions.length/3));
    }
  }
}
export function prepareF1Package(root=projectRoot,{check=false}={}) {
  const assets=path.join(root,'assets/f1-2026'),output=path.join(root,'vendor/f1-models');
  const files=new Map(); let catalog,source;
  const manifestPath=path.join(assets,'package-manifest.json'),manifest=fs.existsSync(manifestPath)?json(manifestPath):null;
  if(manifest)assert.equal(manifest.schema,1);
  const ferrariCowl=reviewedFerrariCowlPaint(manifest);
  const mclarenAero=reviewedMclarenFrontAero(manifest);
  const astonAero=reviewedAstonFrontAero(manifest);
  const cadillacAero=reviewedCadillacFrontAero(manifest);
  const audiAero=reviewedAudiFrontAero(manifest);
  const williamsAero=reviewedWilliamsFrontAero(manifest);
  const add=(filename,name,expectedHash)=>{
    assert.equal(path.basename(name),name); assert(!files.has(name)); files.set(name,{...readModel(filename,expectedHash),filename});
  };
  if(fs.existsSync(path.join(assets,'production.json'))) {
    source='source ledger'; catalog={};
    for(const team of json(path.join(assets,'production.json')).teams) {
      const m=team.runtime_prototype,pivots=[...m.pivots].sort((a,b)=>a.index-b.index);
      assert.deepEqual(pivots.map(p=>p.index),[0,1,2,3]); assert(!catalog[team.id]);
      const car=catalog[team.id]={file:team.id+'.glb',sha256:m.sha256,root:m.root_name,triangles:m.triangle_count,wheels:pivots.map(p=>({position:p.pivot_game,radius:p.diameter/2,width:p.width}))};
      const declaredMeshes=m.meshCount??m.mesh_count??m.meshes;
      if(declaredMeshes!==undefined)car.meshCount=declaredMeshes;
      else if(manifest?.cars[team.id]?.localDerivative&&m.sha256===manifest.cars[team.id].sha256)car.meshCount=manifest.cars[team.id].meshCount;
      add(path.join(assets,m.file),car.file,car.sha256);
      const derivative = manifest?.cars[team.id]?.localDerivative;
      const isReviewedSource = derivative?.sourceSha256 === car.sha256
        || derivative?.inputs?.some(input => input.sha256 === car.sha256 && input.file.endsWith('.glb'));
      if (car.meshCount === undefined && isReviewedSource) {
        car.meshCount = files.get(car.file).doc.meshes.length;
      }
      const trial=team.pov_runtime_trial;if(!trial)continue;
      const pov=car.pov=Object.fromEntries(['eye','look','wheelHub','rakeZ','fov'].map(k=>[k,trial[k]]));
      for(const kind of ['car','driver']) {
        const p=trial[kind],name=team.id+'-pov-'+kind+'.glb';pov[kind]={file:name,sha256:p.sha256,triangles:p.triangles};
        const expectedMeshes=p.meshCount??p.meshes;assert(Number.isInteger(expectedMeshes),'Source POV mesh count required');
        if(p.meshCount!==undefined||expectedMeshes!==legacyPovMeshes(kind)||manifest?.cars[team.id]?.pov?.[kind]?.meshCount!==undefined)pov[kind].meshCount=expectedMeshes;
        add(path.join(assets,p.file),name,p.sha256);assert.equal(files.get(name).doc.meshes.length,expectedMeshes);if(kind==='driver')assert.equal(p.bones,238);
      }
      const s=json(path.join(assets,trial.surfaces)); assert.equal(s.car_sha256,trial.car.sha256);assert.equal(s.driver_sha256,trial.driver.sha256);
      const surface=s=>Object.fromEntries(['positions','uvs','indices'].map(k=>[k,s[k]]));pov.surfaces={lcd:surface(s.lcd),mirrors:s.mirrors.map(surface)};
    }
  } else {
    source='pinned runtime package (original source ledger unavailable)';assert(manifest,'Runtime package manifest required');catalog=structuredClone(manifest.cars);
    for(const car of Object.values(catalog))for(const p of [car,...(car.pov?[car.pov.car,car.pov.driver]:[])])add(p.localDerivative?localPath(assets,p.localDerivative.file,'Derivative file'):path.join(output,p.file),p.file,p.sha256);
  }
  // A recovered source ledger is always validated before a reviewed local override.
  // Bad source hashes or metadata cannot be hidden by a good derivative.
  validate(catalog,files);
  // Resolve only the explicit pinned LCD transition before nested car/driver
  // equality checks; all source models were validated above and writes stay last.
  applyReviewedPovProfiles({root,assets,catalog,manifest,resolve:localPath,readModel});
  for(const [id,pinned] of Object.entries(manifest?.cars||{}))if(pinned.localDerivative) {
    const car=catalog[id],d=pinned.localDerivative;assert(car,id+' derivative has no source team');
    assert.equal(pinned.file,id+'.glb');assert(Number.isInteger(pinned.meshCount),id+' derivative requires explicit meshCount');
    assert.equal(car.root,pinned.root,id+' derivative root changed');assert.deepEqual(car.wheels,pinned.wheels,id+' derivative wheel metadata changed');
    assert.notEqual(pinned.sha256,d.sourceSha256,id+' derivative must differ from preserved source');
    const original=readModel(localPath(assets,d.sourceFile,'Derivative source file'),d.sourceSha256);
    validateExterior(id,{...pinned,triangles:triangles(original.doc),meshCount:original.doc.meshes.length},original.doc);
    const allowedSources=derivativeInputs(root,id,d,pinned.sha256);
    assert(allowedSources.has(car.sha256),id+' ledger runtime is neither original source nor reviewed derivative/intermediate');
    const filename=localPath(assets,d.file,'Derivative file'),file={...readModel(filename,pinned.sha256),filename};
    if(id==='williams'&&williamsAero) {
      const {file:previous,sha256}=williamsAero.prior.exterior;
      validateWilliamsFrontAero(readModel(localPath(assets,previous,'Previous Williams exterior'),sha256),file,'exterior');
    }
    if(id==='audi'&&audiAero) {
      const {previousExterior:previous,nose,rear,roadWheels,flanks,outerHalo}=audiAero;
      const old=readModel(localPath(assets,previous.file,'Previous Audi exterior'),previous.sha256);
      const wing=nose?readModel(localPath(assets,nose.exteriorFile,'Previous Audi front wing'),audiAero.exterior):file;
      validateAudiFrontAero(old,wing,'exterior');
      if(nose){
        const painted=rear?readModel(localPath(assets,rear.previousExterior.file,'Previous Audi nose exterior'),rear.previousExterior.sha256):file;
        assert.equal(hash(validateAudiMelbourneNose(wing,painted,'exterior')),nose.atlas);
        if(rear){
          const rearModel=roadWheels?readModel(localPath(assets,roadWheels.previousExterior.file,'Previous Audi rear wing'),
            roadWheels.previousExterior.sha256):file;
          validateAudiRearWing(painted,rearModel);
          if(roadWheels){
            const wheelModel=flanks?readModel(localPath(assets,flanks.previousExterior.file,'Previous Audi road wheels'),
              flanks.previousExterior.sha256):file;
            validateAudiMelbourneRoadWheels(rearModel,wheelModel);
            if(flanks){
              const flankModel=outerHalo?readModel(localPath(assets,outerHalo.previousExterior.file,'Previous Audi flank exterior'),
                outerHalo.previousExterior.sha256):file;
              assert.equal(hash(validateAudiMelbourneNose(wheelModel,flankModel,'exterior')),flanks.atlas);
              if(outerHalo){
                const {body,artwork}=validateAudiOuterHalo(flankModel,file);
                assert.equal(hash(body),outerHalo.bodyAtlas);
                assert.equal(hash(artwork),outerHalo.artAtlas);
              }
            }
          }
        }
      }
    }
    if(id==='cadillac'&&cadillacAero) {
      const previous=cadillacAero.previousExterior;
      const old=readModel(localPath(assets,previous.file,'Previous Cadillac exterior'),previous.sha256);
      const {nose,roadWheels,flanks,rightSide}=cadillacAero;
      const wing=nose?readModel(localPath(assets,nose.exteriorFile,'Previous Cadillac front wing'),cadillacAero.exterior):file;
      validateCadillacFrontAero(old,wing,'exterior');
      if(nose){
        const painted=roadWheels?readModel(localPath(assets,roadWheels.previousExterior,'Previous Cadillac nose'),nose.exterior):file;
        assert.equal(hash(validateCadillacMelbourneNose(wing,painted,'exterior')),nose.atlas);
        if(roadWheels){
          const wheeled=flanks?readModel(localPath(assets,flanks.previousExterior.file,'Previous Cadillac wheels'),
            flanks.previousExterior.sha256):file;
          validateCadillacMelbourneRoadWheels(painted,wheeled);
          if(flanks){
            const lettered=rightSide?readModel(localPath(assets,rightSide.previousExterior.file,'Previous Cadillac flank lettering'),
              rightSide.previousExterior.sha256):file;
            const {body,artwork}=validateCadillacMelbourneFlanks(wheeled,lettered,'exterior');
            assert.equal(hash(body),flanks.bodyAtlas);
            assert.equal(hash(artwork),flanks.artAtlas);
            if(rightSide)assert.equal(hash(validateCadillacRightSide(lettered,file)),rightSide.atlas);
          }
        }
      }
    }
    if(id==='mclaren'&&mclarenAero) {
      const previous=mclarenAero.previousExterior;
      const old=readModel(localPath(assets,previous.file,'Previous McLaren exterior'),previous.sha256);
      validateMclarenFrontAero(old,file,'exterior');
    }
    if(id==='aston'&&astonAero) {
      const previous=astonAero.previousExterior;
      const old=readModel(localPath(assets,previous.file,'Previous Aston Martin exterior'),previous.sha256);
      const rear=astonAero.rear;
      const front=rear?readModel(localPath(assets,rear.previousExterior.file,'Previous Aston Martin rear wing'),rear.previousExterior.sha256):file;
      validateAstonFrontAero(old,front,'exterior');
      if(rear) {
        const finish=rear.finish;
        const wing=finish?readModel(localPath(assets,finish.previousExterior.file,'Previous Aston Martin exterior finish'),finish.previousExterior.sha256):file;
        validateAstonRearAero(front,wing);
        if(finish) {
          const nose=finish.nose;
          const painted=nose?readModel(localPath(assets,nose.previousExterior.file,'Previous Aston Martin exterior nose'),nose.previousExterior.sha256):file;
          assert.equal(hash(validateAstonMelbourneFinish(wing,painted,'exterior')),finish.atlas);
          if(nose) {
            const wheels=nose.wheels;
            const noseModel=wheels?readModel(localPath(assets,wheels.previousExterior.file,'Previous Aston Martin road wheels'),wheels.previousExterior.sha256):file;
            assert.equal(hash(validateAstonMelbourneNose(painted,noseModel)),nose.atlas);
            if(wheels)validateAstonMelbourneRoadWheels(noseModel,file);
          }
        }
      }
    }
    if(id==='ferrari'&&ferrariCowl) {
      const spec=ferrariCowl.exterior;
      const previous=readModel(localPath(assets,spec.previousFile,'Previous Ferrari exterior'),spec.previousHash);
      const painted=spec.frontWing
        ? readModel(localPath(assets,spec.frontWing.paintedFile,'Painted Ferrari exterior'),spec.hash) : file;
      validateFerrariCowlPaint(previous,painted,spec);
      const wing=spec.roadWheels
        ? readModel(localPath(assets,spec.roadWheels.wingFile,'Previous Ferrari front wing'),spec.frontWing.hash) : file;
      if(spec.frontWing)validateFerrariFrontWing(painted,wing,'exterior');
      const wheel=spec.frontSuspension
        ? readModel(localPath(assets,spec.frontSuspension.wheelFile,'Previous Ferrari road wheels'),spec.roadWheels.hash) : file;
      if(spec.roadWheels)validateFerrariRoadWheels(wing,wheel);
      const suspension=spec.rearWing
        ? readModel(localPath(assets,spec.rearWing.suspensionFile,'Previous Ferrari suspension'),spec.frontSuspension.hash) : file;
      if(spec.frontSuspension)validateFerrariFrontSuspension(wheel,suspension,'exterior');
      const rear=spec.flanks
        ? readModel(localPath(assets,spec.flanks.rearFile,'Previous Ferrari rear wing'),spec.rearWing.hash) : file;
      if(spec.rearWing)validateFerrariRearWing(suspension,rear);
      const flanks=spec.cover
        ? readModel(localPath(assets,spec.cover.flankFile,'Previous Ferrari flanks'),spec.flanks.hash) : file;
      if(spec.flanks)assert.equal(hash(validateFerrariMelbourneFlanks(rear,flanks)),spec.flanks.atlas);
      if(spec.cover)assert.equal(hash(validateFerrariMelbourneFlanks(flanks,file)),spec.cover.atlas);
    }
    catalog[id]={...car,sha256:pinned.sha256,triangles:pinned.triangles,meshCount:pinned.meshCount,localDerivative:structuredClone(d)};
    files.set(pinned.file,file);
  }
  for(const [id,pinned] of Object.entries(manifest?.cars||{}))for(const kind of ['car','driver'])if(pinned.pov?.[kind]?.localDerivative) {
    const label=id+' POV '+kind,car=catalog[id],part=car?.pov?.[kind],pin=pinned.pov[kind],d=pin.localDerivative;
    assert(part,label+' derivative has no source part');assert.equal(pin.file,id+'-pov-'+kind+'.glb');
    assert(Number.isInteger(pin.meshCount),label+' derivative requires explicit meshCount');assert.notEqual(pin.sha256,d.sourceSha256,label+' derivative must differ from preserved source');
    assert(/^[a-f0-9]{64}$/.test(d.recipeSha256),label+' derivative recipe SHA-256 required');
    const original=readModel(localPath(assets,d.sourceFile,'Derivative source file'),d.sourceSha256);
    validatePovPart(id,kind,{...pin,triangles:triangles(original.doc),meshCount:original.doc.meshes.length},original.doc);
    const allowedSources=derivativeInputs(root,label,d,pin.sha256);assert(allowedSources.has(part.sha256),label+' ledger runtime is neither original source nor reviewed derivative/intermediate');
    for(const key of ['eye','look','wheelHub','rakeZ','fov','surfaces'])assert.deepEqual(car.pov[key],pinned.pov[key],label+' source profile changed: '+key);
    for(const other of ['car','driver'])if(other!==kind&&!pinned.pov[other].localDerivative)assert.equal(car.pov[other].sha256,pinned.pov[other].sha256,label+' unreviewed companion part changed');
    const filename=localPath(assets,d.file,'Derivative file'),file={...readModel(filename,pin.sha256),filename};
    validatePovPart(id,kind,pin,file.doc);
    if(kind==='car') {
      if(id==='ferrari'&&ferrariCowl) {
        const spec=ferrariCowl.pov;
        const previous=readModel(localPath(assets,spec.previousFile,'Previous Ferrari POV car'),spec.previousHash);
        validateAppendedPovCar(original,previous,car.root);
        const painted=spec.frontWing
          ? readModel(localPath(assets,spec.frontWing.paintedFile,'Painted Ferrari pov'),spec.hash) : file;
        validateFerrariCowlPaint(previous,painted,spec);
        const wing=spec.roadWheels
          ? readModel(localPath(assets,spec.roadWheels.wingFile,'Previous Ferrari front wing'),spec.frontWing.hash) : file;
        if(spec.frontWing)validateFerrariFrontWing(painted,wing,'pov');
        const wheel=spec.frontSuspension
          ? readModel(localPath(assets,spec.frontSuspension.wheelFile,'Previous Ferrari road wheels'),spec.roadWheels.hash) : file;
        if(spec.roadWheels)validateFerrariRoadWheels(wing,wheel);
        const suspension=spec.rearWing
          ? readModel(localPath(assets,spec.rearWing.suspensionFile,'Previous Ferrari POV suspension'),spec.frontSuspension.hash) : file;
        if(spec.frontSuspension)validateFerrariFrontSuspension(wheel,suspension,'pov');
        const rear=spec.flanks
          ? readModel(localPath(assets,spec.flanks.rearFile,'Previous Ferrari POV rear wing'),spec.rearWing.hash) : file;
        if(spec.rearWing)validateFerrariRearWing(suspension,rear);
        const flanks=spec.cover
          ? readModel(localPath(assets,spec.cover.flankFile,'Previous Ferrari POV flanks'),spec.flanks.hash) : file;
        if(spec.flanks)assert.equal(hash(validateFerrariMelbourneFlanks(rear,flanks)),spec.flanks.atlas);
        if(spec.cover)assert.equal(hash(validateFerrariMelbourneFlanks(flanks,file)),spec.cover.atlas);
      } else validateAppendedPovCar(original,file,car.root);
    }
    car.pov[kind]={...part,sha256:pin.sha256,triangles:pin.triangles,meshCount:pin.meshCount,localDerivative:structuredClone(d)};files.set(pin.file,file);
  }
  const wheelContext={root,assets,catalog,manifest,resolve:localPath,readModel};
  if(mclarenAero) {
    // The new wing keeps the reviewed wheel meshes and materials byte for byte.
    const {file,sha256,triangles,meshCount}=mclarenAero.previousExterior;
    const previous={...catalog.mclaren,sha256,triangles,meshCount};
    const pinned=manifest.cars.mclaren;
    const wheelPin={...pinned,sha256,triangles,meshCount,localDerivative:{...pinned.localDerivative,file}};
    applyReviewedWheelPresentation({...wheelContext,catalog:{...catalog,mclaren:previous},
      manifest:{...manifest,cars:{...manifest.cars,mclaren:wheelPin}}});
    catalog.mclaren.wheelPresentation=previous.wheelPresentation;
  } else applyReviewedWheelPresentation(wheelContext);
  applyPaintSupports({catalog,manifest,files});
  addFittedCockpits(assets,catalog,manifest,files,mclarenAero,astonAero,cadillacAero,audiAero,williamsAero);
  // Finish validation before replacing files. A failed original ledger never falls back.
  validate(catalog,files);
  // Keep the same canonical field order whether mesh metadata came from the
  // production ledger or was appended to a reviewed fallback manifest.
  catalog=Object.fromEntries(Object.entries(catalog).map(([id,car])=>{
    const {meshCount,localDerivative,...base}=car;
    return [id,{...base,...(meshCount===undefined?{}:{meshCount}),...(localDerivative===undefined?{}:{localDerivative})}];
  }));
  const fittedUrl=Object.values(catalog).some(car=>car.fittedCockpit)
    ? "    if (car.fittedCockpit) car.fittedCockpit.part.url = versioned(car.fittedCockpit.part);\n" : "";
  const script="// Generated by tools/prepare-f1-package.mjs from verified runtime exports.\n(function(root) {\n  const base = new URL('f1-models/', document.currentScript.src);\n  const cars = "+JSON.stringify(catalog)+";\n  for (const car of Object.values(cars)) {\n    const versioned = part => { const url = new URL(part.file, base); url.searchParams.set('v', part.sha256.slice(0,12)); return url.href; };\n    car.url = versioned(car);\n"+fittedUrl+"    if (car.pov) for (const part of [car.pov.car, car.pov.driver]) part.url = versioned(part);\n  }\n  root.APEX_TEAM_CARS = cars;\n})(window);\n";
  if(check) {
    for(const [name,file] of files)assert(fs.readFileSync(path.join(output,name)).equals(file.data),name+' installed runtime differs from verified package');
    assert.equal(fs.readFileSync(path.join(root,'vendor/f1-cars.js'),'utf8'),script,'Generated runtime catalog is stale; rebuild the package');
  }
  if(!check) {
    if(source==='source ledger')fs.writeFileSync(path.join(assets,'package-manifest.json'),JSON.stringify({schema:1,scope:'Runtime package generated from preserved source ledger; integrity is checked, visual and anatomical qualification remain separate.',cars:catalog},null,2)+'\n');
    fs.mkdirSync(output,{recursive:true});for(const [name,file] of files)if(path.resolve(file.filename)!==path.resolve(output,name))fs.writeFileSync(path.join(output,name),file.data);
    fs.writeFileSync(path.join(root,'vendor/f1-cars.js'),script);
  }
  const result={teams:Object.keys(catalog).length,files:files.size,bytes:[...files.values()].reduce((n,f)=>n+f.data.length,0),source};
  console.log('F1_PACKAGE_'+(check?'CHECKED':'READY'),JSON.stringify(result));return result;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))prepareF1Package(projectRoot,{check:process.argv.includes('--check')});
