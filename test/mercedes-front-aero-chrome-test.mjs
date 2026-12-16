import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {connect} from './chrome-cdp.mjs';
import {reviewedAstonRearAero} from '../tools/lib/f1-reviewed-aston-rear-aero.mjs';
import {astonRearGroup} from '../tools/lib/f1-aston-rear-aero-scope.mjs';
import {reviewedFerrariCowlPaint} from '../tools/lib/f1-reviewed-ferrari-cowl.mjs';
import {reviewedCadillacFrontAero} from '../tools/lib/f1-reviewed-cadillac-front-aero.mjs';
import {reviewedAudiFrontAero} from '../tools/lib/f1-reviewed-audi-front-aero.mjs';
import {audiRearGroup} from '../tools/lib/f1-audi-rear-wing-scope.mjs';

const origin = new URL(process.env.APEX_TEST_ORIGIN || 'http://127.0.0.1:8779');
assert.equal(origin.hostname, '127.0.0.1');
const fittings = {
  mercedes:{folder:'mercedes-w17-front-wing-study',prefix:'mercedes_w17_front_',
    fixed:['mainplane','middle','flap_center','endplate_left','endplate_right','flap_bearing_inner_-1','flap_bearing_outer_1']},
  haas:{folder:'haas-vf26-forward-aero-study',prefix:'haas_vf26_front_',
    fixed:['mainplane','fixed_middle_bridge','fixed_upper_bridge','endplate_left','endplate_right',
      'fixed_adjuster_housing','bearing_middle_inner_left','bearing_upper_outer_right']},
  ferrari:{folder:'ferrari-sf26-front-aero-study'},
  mclaren:{folder:'mclaren-mcl40-front-aero-study'},
  aston:{folder:'aston-amr26-front-aero-study',rear:'aston_wing_upper_flap'},
  cadillac:{folder:'cadillac-mac26-melbourne-front-wing-study',rear:'cadillac_mac26_rear_flap'},
  audi:{folder:'audi-r26-melbourne-front-wing-study'},
  williams:{folder:'williams-fw48-melbourne-front-wing-study',prefix:'williams_fw48_melbourne_front_',
    fixed:['mainplane','middle_left','middle_right','endplate_left','endplate_right','diveplane_left','diveplane_right',
      'actuator_fairing_right','adjuster_tip_left','adjuster_tip_right','outer_bearing_right']},
  redbull:{folder:'redbull-rb22-front-aero-study',prefix:'redbull_rb22_front_',
    fixed:['mainplane','fixed_middle_bridge','fixed_upper_root_left','endplate_left','endplate_right',
      'fixed_adjuster_housing','bearing_middle_inner_left','bearing_upper_outer_right']},
};
const team = Object.keys(fittings).find(team=>process.argv.includes('--'+team)) ?? 'mercedes';
const fitting = fittings[team];
const study = 'assets/f1-2026/'+fitting.folder+'/';
assert.match(fs.realpathSync.native(study), /^d:[\\/]/i);
const source = JSON.parse(fs.readFileSync(study+'report.json'));
const manifest = JSON.parse(fs.readFileSync('assets/f1-2026/package-manifest.json'));
const car = manifest.cars[team];
const cockpitPart = car.fittedCockpit?.part ?? car.pov.car;
const rear = team==='aston' ? reviewedAstonRearAero(manifest) : null;
const ferrari = team==='ferrari' ? reviewedFerrariCowlPaint(manifest) : null;
const cadillac = team==='cadillac' ? reviewedCadillacFrontAero(manifest) : null;
const audi = team==='audi' ? reviewedAudiFrontAero(manifest) : null;
const ferrariRear = !!ferrari?.exterior.rearWing;
const rearName = ferrariRear ? 'ferrari_sf26_rear_flaps' : rear ? astonRearGroup : audi?.rear ? audiRearGroup : fitting.rear;
assert.equal(audi?.exterior ?? cadillac?.exterior ?? ferrari?.exterior.frontWing?.hash ?? rear?.previousExterior.sha256 ?? car.sha256,source.outputs.exterior.sha256);
assert.equal(audi?.cockpit ?? cadillac?.cockpit ?? ferrari?.pov.frontWing?.hash ?? rear?.finish?.previousCockpit.sha256 ?? cockpitPart.sha256,source.outputs.cockpit.sha256);
const reference = {
  exterior:car.sha256, cockpit:cockpitPart.sha256,
  game:createHash('sha256').update(fs.readFileSync('src/game.js')).digest('hex'),
};
const closed = 0, straight = Math.PI / 18;
const c = await connect();
const output = path.resolve(process.env.APEX_TEST_OUTPUT || path.join(study,'evidence/installed-aero'));
assert.match(output,/^d:[\\/]/i);
fs.mkdirSync(output,{recursive:true});
const record = {status:'PASS', team, hashes:reference, samples:{}, images:{}};
const hinges = source.flapHinges ?? source.actuators.map(({name,...hinge})=>({node:name,...hinge}));
const fixedNames = fitting.fixed?.map(name=>fitting.prefix+name) ?? (source.mountContacts?.map(({name})=>name) ?? source.staticContacts.map(({part})=>part));

function probe(movers,fixed,rearFlap) {
  window.readWing = name => {
    const group = game.scene.getObjectByName(name);
    if (!group?.getObjectByName(movers[0])) return null;
    const read = id => {
      const mesh = group.getObjectByName(id);
      return {id, uuid:mesh.uuid, pivot:mesh.position.toArray(), axis:mesh.userData.frontAeroAxis,
        q:mesh.quaternion.toArray(), angle:2*Math.acos(Math.min(1,Math.abs(mesh.quaternion.w))),
        casts:mesh.castShadow, receives:mesh.receiveShadow, visible:mesh.visible};
    };
    return {visible:group.visible, sha:group.userData.carSha || group.children.find(child=>child.userData.modelSha)?.userData.modelSha,
      movers:movers.map(read), fixed:fixed.map(read),
      rearAngle:rearFlap ? group.getObjectByName(rearFlap)?.rotation.z : undefined,
      noseDecal:(group.getObjectByName('mclaren_clean_nose_vector_livery_pilot') || group.getObjectByName('mclaren_clean_nose_vector_livery_pilot_pov') || group.getObjectByName('redbull_nose_vector_livery_pilot') || group.getObjectByName('ferrari_nose_vector_livery_pilot') || group.getObjectByName('ferrari_pov_nose_vector_livery') || group.getObjectByName('cadillac_nose_11_reference_trace_decal') || group.getObjectByName('MAC26_original_nose_number'))?.visible,
      cadillacLettering:group.getObjectByName('cadillac_mac26_melbourne_nose_lettering')?.visible,
      cadillacFlanks:group.getObjectByName('cadillac_mac26_melbourne_flank_art')?.visible,
      driver:group.getObjectByName('team-driver-hub')?.getObjectByName('ferrari_wheel_rigid') ? group.userData.driverSha : undefined,
      tyreMaterials:['front_left','front_right','rear_left','rear_right'].map(part=>group.getObjectByName('tyre_'+part)?.material?.name)};
  };
  window.frontWingFrames = [];
  const draw = game.renderer.render.bind(game.renderer);
  game.renderer.render = (scene,camera) => {
    const result = draw(scene,camera);
    const visiblePlayer = scene === game.scene && window.readWing('player-car');
    if (visiblePlayer && frontWingFrames.length < 320) {
      frontWingFrames.push({angle:visiblePlayer.movers[0].angle, open:game.sim.drsOpen, error:game.renderer.getContext().getError()});
    }
    return result;
  };
  return true;
}

const evaluateGesture = async expression => {
  const result = await c.call('Runtime.evaluate',{expression,userGesture:true});
  assert(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));
};
const key = code => evaluateGesture('game.key('+JSON.stringify(code)+',true);game.key('+JSON.stringify(code)+',false)');
const player = 'player-car';
const pov = 'team-pov-'+team;

async function waitAngle(actor, angle, status) {
  const expression = 'readWing('+JSON.stringify(actor)+')';
  await c.until(expression+'?.movers.every(part=>Math.abs(part.angle-'+angle+')<1e-7)'+
    (status === undefined ? '' : '&& game.sim.drsOpen==='+status), 20000);
  const value = await c.evaluate(expression);
  assert.equal(value.sha, actor===pov ? reference.cockpit : reference.exterior);
  if(rearName&&(actor!==pov||ferrariRear))assert(Math.abs(value.rearAngle-angle)<1e-7,actor+' rear flap is out of sync');
  for (const [i,leaf] of value.movers.entries()) {
    const hinge = hinges[i];
    assert.equal(leaf.id,hinge.node);
    assert.deepEqual(leaf.axis,hinge.axis);
    assert.deepEqual(leaf.pivot,hinge.pivot);
    const expected = [...hinge.axis.map(n=>n*Math.sin(angle/2)),Math.cos(angle/2)];
    assert(leaf.q.every((v,k)=>Math.abs(v-expected[k])<1e-7));
  }
  return value;
}

async function capture(name) {
  const {data} = await c.call('Page.captureScreenshot',{format:'png'});
  const image = Buffer.from(data,'base64');
  assert(image.length > 20000);
  fs.writeFileSync(path.join(output,name+'.png'),image);
  record.images[name] = createHash('sha256').update(image).digest('hex');
}

try {
  await c.call('Network.enable');
  await c.call('Network.setCacheDisabled',{cacheDisabled:true});
  await c.call('Emulation.setDeviceMetricsOverride',{width:850,height:560,deviceScaleFactor:1,mobile:false});
  await c.call('Page.addScriptToEvaluateOnNewDocument',{source:'navigator.getGamepads=()=>[];'});
  await c.call('Page.navigate',{url:new URL('/src/play.html?team='+team+'&track=virel&pose=steer&quality=2&cam=0&d=0&line=off', origin).href});
  await c.until('typeof game!=="undefined" && latestTelemetry?.ready',60000);
  await c.evaluate('('+probe.toString()+')('+JSON.stringify(hinges.map(hinge=>hinge.node))+','+JSON.stringify(fixedNames)+','+JSON.stringify(rearName??null)+')');
  const served = await c.evaluate('(async()=>{const hash=async url=>{const res=await fetch(url);if(!res.ok)throw Error(res.status);return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await res.arrayBuffer())),n=>n.toString(16).padStart(2,"0")).join("");};const car=APEX_TEAM_CARS['+JSON.stringify(team)+'];return {exterior:await hash(car.url),cockpit:await hash((car.fittedCockpit?.part ?? car.pov.car).url),game:await hash("/src/game.js")};})()');
  assert.deepEqual(served,reference);
  await evaluateGesture('game.mute(true);game.key("F24",false)');
  await c.evaluate('window.frontWingZone=(()=>{const [a,b]=game.track.drs[0];return (a+((b-a+game.track.L)%game.track.L)/2)%game.track.L;})();game.sim.placeAt(frontWingZone,0);game.state.poseCam={a:.64,r:6.6,h:2.55};game.state.lineMode=0;document.querySelector("#hud").hidden=true;game.resume();');
  await c.until('game.sim.inDrsZone()&&game.state.quality===2');
  record.samples.corner = await waitAngle(player,closed,false);
  record.samples.cockpitCorner = await waitAngle(pov,closed);
  if (team === 'redbull') {
    assert.equal(record.samples.corner.noseDecal,true);
    assert.deepEqual(record.samples.corner.tyreMaterials,Array(4).fill('RB22 graphite rubber'));
  }
  if (team === 'mclaren') {
    assert.equal(record.samples.corner.noseDecal,true);
    assert.equal(record.samples.cockpitCorner.noseDecal,true);
    assert.deepEqual(record.samples.corner.tyreMaterials,Array(4).fill('MCL40_COATED_MAGNESIUM_AND_DARK_RUBBER_STUDY'));
  }
  if (team === 'ferrari') {
    assert.equal(record.samples.corner.noseDecal,true);
    assert.equal(record.samples.cockpitCorner.noseDecal,true);
    assert.equal(record.samples.cockpitCorner.driver,car.pov.driver.sha256);
  }
  if (team === 'cadillac') {
    assert.equal(record.samples.corner.noseDecal,true);
    assert.equal(record.samples.cockpitCorner.noseDecal,true);
    if(cadillac.nose){
      assert.equal(record.samples.corner.cadillacLettering,true);
      assert.equal(record.samples.cockpitCorner.cadillacLettering,true);
    }
    if(cadillac.flanks){
      assert.equal(record.samples.corner.cadillacFlanks,true);
      assert.equal(record.samples.cockpitCorner.cadillacFlanks,true);
    }
  }
  assert(record.samples.corner.movers.every(part=>part.casts&&part.receives&&part.visible));
  await capture('exterior-corner');
  await key('KeyX');
  record.samples.straight = await waitAngle(player,straight,true);
  record.samples.cockpitStraight = await waitAngle(pov,straight);
  assert.deepEqual(record.samples.corner.fixed,record.samples.straight.fixed);
  assert.deepEqual(record.samples.cockpitCorner.fixed,record.samples.cockpitStraight.fixed);
  await capture('exterior-straight');
  assert.notEqual(record.images['exterior-corner'],record.images['exterior-straight']);
  await c.evaluate('game.state.poseCam=null;game.camera(2)');
  await c.until('readWing('+JSON.stringify(pov)+')?.visible');
  await capture('cockpit-straight');
  await evaluateGesture('game.key("ArrowDown",true)');
  record.samples.braked = await waitAngle(player,closed,false);
  record.samples.cockpitBraked = await waitAngle(pov,closed);
  await capture('cockpit-corner');
  await evaluateGesture('game.key("ArrowDown",false)');
  record.animation = await c.evaluate('frontWingFrames.slice()');
  assert(record.animation.some(frame=>frame.open&&frame.angle>0&&frame.angle<straight));
  assert(record.animation.every(frame=>frame.error===0));

  const ai = await c.evaluate('(()=>{game.begin({mode:"race",laps:1,skill:"pro"});const ai=game.race.cars[0];ai.team='+JSON.stringify(team)+';ai.sim.placeAt(frontWingZone,4);game.sim.placeAt(frontWingZone,-4);game.state.phase="paused";return "opponent-"+ai.code;})()');
  await c.until('latestTelemetry?.ready && readWing('+JSON.stringify(ai)+')?.visible',60000);
  record.samples.aiCorner = await waitAngle(ai,closed);
  assert.notEqual(record.samples.aiCorner.movers[0].uuid,record.samples.corner.movers[0].uuid);
  await evaluateGesture('const ai=game.race.cars[0].sim;ai.vx=52*Math.cos(ai.psi);ai.vz=52*Math.sin(ai.psi);ai.speed=52;ai.gear=6;game.race.cars[0].react=0;game.race.t=2;game.key("ArrowDown",true);game.resume();');
  await c.until('game.race.cars[0].sim.drsOpen',20000);
  record.samples.aiStraight = await waitAngle(ai,straight);
  record.samples.playerDuringAi = await waitAngle(player,closed,false);
  assert.deepEqual(record.samples.aiCorner.fixed,record.samples.aiStraight.fixed);
  await evaluateGesture('game.key("ArrowDown",false)');

  await c.evaluate('game.begin({ghost:true});game.state.phase="paused";game.state.ghost=true;game.sim.lap=1;const s=game.sim;s.bestRec={n:2,t:[0,100],x:[s.x+10,s.x+10],z:[s.z,s.z],psi:[s.psi,s.psi],v:[0,0],thr:[0,0],brk:[0,0],lapTime:100,sectors:[30,60,100],lap:1};');
  await c.until('readWing("ghost-car")?.visible');
  record.samples.ghost = await waitAngle('ghost-car',closed);
  if (['redbull','ferrari','mclaren','cadillac'].includes(team)) assert.equal(record.samples.ghost.noseDecal,false);
  if(cadillac?.nose){
    assert.equal(record.samples.aiStraight.cadillacLettering,true);
    assert.equal(record.samples.ghost.cadillacLettering,false);
  }
  if(cadillac?.flanks){
    assert.equal(record.samples.aiStraight.cadillacFlanks,true);
    assert.equal(record.samples.ghost.cadillacFlanks,false);
  }
  assert(record.samples.ghost.movers.every(part=>part.visible&&!part.casts&&!part.receives));
  assert(c.events.every(event=>event.method!=='Runtime.exceptionThrown' &&
    !(event.method==='Runtime.consoleAPICalled'&&event.params.type==='error')));
  fs.writeFileSync(path.join(output,'receipt.json'),JSON.stringify(record,null,2)+'\n');
  console.log('PASS '+team+' front aero, driver-view sync, player and AI isolation, stationary mounts and closed ghost.');
} finally { await c.close(); }
