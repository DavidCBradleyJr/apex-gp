import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {connect} from './chrome-cdp.mjs';
import {reviewedAstonRearAero} from '../tools/lib/f1-reviewed-aston-rear-aero.mjs';
import {astonRearGroup,astonRearMovers} from '../tools/lib/f1-aston-rear-aero-scope.mjs';
import {reviewedFerrariCowlPaint} from '../tools/lib/f1-reviewed-ferrari-cowl.mjs';
import {reviewedAudiFrontAero} from '../tools/lib/f1-reviewed-audi-front-aero.mjs';

// Uses the real source play entry in an isolated project Chrome context.
let origin = new URL(process.env.APEX_TEST_ORIGIN || 'http://127.0.0.1:8779');
assert(['127.0.0.1', 'localhost'].includes(origin.hostname));
const team = ['cadillac','ferrari','audi'].find(id=>process.argv.includes('--'+id)) ?? 'aston';
const output = path.resolve(process.env.APEX_TEST_OUTPUT || '.preview/' + team + '-active-aero');
assert.match(fs.realpathSync(process.cwd()), /^d:[\\/]/i);
assert.match(output, /^d:[\\/]/i);
fs.mkdirSync(output, {recursive: true});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const staged = process.argv.includes('--staged');
assert(!staged || team === 'aston', 'The detached stage fixture is for Aston Martin');
const checkpoint = 'assets/f1-2026/cache19-installation/';
const assetRoot = 'assets/f1-2026/';
const manifest = JSON.parse(fs.readFileSync(staged ? checkpoint + 'package-manifest-staged.json' : assetRoot + 'package-manifest.json'));
const model = manifest.cars[team];
const rear = !staged&&team==='aston'?reviewedAstonRearAero(manifest):null;
const ferrari = team==='ferrari' ? JSON.parse(fs.readFileSync(assetRoot+'ferrari-sf26-melbourne-rear-wing-study/report.json')) : null;
const audi = team==='audi' ? JSON.parse(fs.readFileSync(assetRoot+'audi-r26-melbourne-rear-wing-study/report.json')) : null;
const parts = team === 'cadillac' ? {
  leaf: 'cadillac_mac26_rear_flap', left: 'cadillac_mac26_rear_flap_fixed_left',
  right: 'cadillac_mac26_rear_flap_fixed_right', journal: 'cadillac_mac26_rear_pylon_left',
  main: 'cadillac_mac26_rear_mainplane', outer: ['cadillac_mac26_rear_endplate_left', 'cadillac_mac26_rear_endplate_right'],
  finish: 'MAC-26 black, aluminum and painted wing', atlas: [1024, 896],
} : {
  leaf: 'aston_wing_upper_flap', left: 'aston_wing_upper_flap_fixed_negative_z',
  right: 'aston_wing_upper_flap_fixed_positive_z', journal: 'aston_wing_upper_flap_fixed_journals',
  main: 'aston_wing_mainplane', outer: ['aston_endplate_outer_negative_z', 'aston_endplate_outer_positive_z'],
  finish: 'AMR26 Bahrain outside endplate paint', atlas: [2048, 512],
};
if(rear) {
  const report=JSON.parse(fs.readFileSync(assetRoot+'aston-amr26-melbourne-rear-wing-study/report.json'));
  assert.equal(report.output.sha256,rear.exterior);
  assert.equal(rear.active.exterior,model.sha256);
  assert.deepEqual(report.actuator.children,astonRearMovers);
  Object.assign(parts,{leaf:astonRearGroup,moving:astonRearMovers,fixed:report.sourceSeats.map(seat=>seat.part)});
}
if(ferrari) {
  assert.equal(ferrari.models.exterior.output.sha256,reviewedFerrariCowlPaint(manifest).exterior.rearWing.hash);
  const prefix='ferrari_sf26_rear_';
  Object.assign(parts,{leaf:ferrari.actuator.name,moving:ferrari.actuator.moving,
    fixed:ferrari.models.exterior.sourceJoints.map(({part})=>part),
    outer:['left','right'].map(side=>prefix+'endplate_'+side),
    finish:'SF-26 Melbourne rear graphics',atlas:[1024,768]});
}
if(audi) {
  assert.equal(audi.output.sha256,reviewedAudiFrontAero(manifest).rear.exterior);
  Object.assign(parts,{leaf:audi.actuator.name,moving:audi.actuator.moving,fixed:audi.seats.map(({part})=>part),
    outer:['left','right'].map(side=>'audi_r26_melbourne_rear_endplate_'+side),
    finish:'R26 Melbourne rear carbon',atlas:[undefined,undefined]});
}
const glb = fs.readFileSync(staged ? assetRoot + model.localDerivative.file : 'vendor/f1-models/' + team + '.glb');
const modelSha = sha(glb);
assert.equal(modelSha, model.sha256);
const gameScript = fs.readFileSync(staged ? checkpoint + 'game-staged.js' : 'src/game.js');
const catalogScript = fs.readFileSync(staged ? checkpoint + 'catalog-staged.js' : 'vendor/f1-cars.js');
const engine = sha(gameScript);
const catalog = sha(catalogScript);
const upstream = origin;
const replacements = new Map([
  ['/src/game.js', [gameScript, 'text/javascript']],
  ['/vendor/f1-cars.js', [catalogScript, 'text/javascript']],
  ['/vendor/f1-models/' + team + '.glb', [glb, 'model/gltf-binary']],
]);
const overlay = staged ? http.createServer((request, response) => {
  const url = new URL(request.url, upstream);
  const local = replacements.get(url.pathname);
  if (local) {
    response.writeHead(200, {'Content-Type': local[1], 'Cache-Control': 'no-store'});
    response.end(local[0]);
    return;
  }
  const target = new URL(upstream);
  target.pathname = url.pathname;
  target.search = url.search;
  http.get(target, reply => {
    response.writeHead(reply.statusCode, reply.headers);
    reply.pipe(response);
  }).on('error', () => { response.writeHead(502); response.end(); });
}) : null;
const fullyOpen = Math.PI / 18;
const near = (a, b) => assert(Math.abs(a - b) < 1e-8, 'Expected ' + b + ', got ' + a);
const c = await connect();
const samples = {};
const images = {};
const evaluateGesture = async expression => {
  const result = await c.call('Runtime.evaluate', {expression, userGesture: true});
  assert(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
};
const key = code => evaluateGesture('game.key(' + JSON.stringify(code) + ',true);game.key(' + JSON.stringify(code) + ',false)');
const read = actor => c.evaluate('aeroProbe.read(' + JSON.stringify(actor) + ')');
async function waitAngle(actor, angle, aero) {
  const id = JSON.stringify(actor);
  const condition = 'aeroProbe.read(' + id + ')';
  await c.until(condition + '?.leaf && Math.abs(' + condition + '.leaf.angle-' + angle + ')<1e-8' +
    (aero === undefined ? '' : ' && game.sim.drsOpen===' + aero), 20000);
  const state = await read(actor);
  assert.equal(state.sha, modelSha);
  near(state.leaf.angle, angle);
  if (parts.moving) for (const part of state.moving) {
    assert.equal(part.parent,parts.leaf);
    near(part.angle,0);
  }
  return state;
}
async function capture(name) {
  const {data} = await c.call('Page.captureScreenshot', {format: 'png'});
  const bytes = Buffer.from(data, 'base64');
  fs.writeFileSync(path.join(output, name + '.png'), bytes);
  images[name] = sha(bytes);
}
const probe = [
  'window.aeroProbe={frames:[],read(actor){',
  'const group=game.scene.getObjectByName(actor);',
  'const read=name=>{const o=group?.getObjectByName(name);return o&&{angle:o.rotation.z,parent:o.parent?.name,pos:o.position.toArray(),scale:o.scale.toArray(),uuid:o.uuid,visible:o.visible,cast:o.castShadow,receive:o.receiveShadow,material:o.material?.name,width:o.material?.map?.image?.width,height:o.material?.map?.image?.height,transparent:o.material?.transparent};};',
  'const parts='+JSON.stringify(parts)+';const leaf=read(parts.leaf);if(!leaf)return null;',
  'return {leaf,moving:(parts.moving||[parts.leaf]).map(read),fixed:(parts.fixed||[parts.left,parts.right,parts.journal,parts.main]).map(read),outer:parts.outer.map(read),sha:group.children[0].userData.modelSha,visible:group.visible};}};',
  'const renderAero=game.renderer.render.bind(game.renderer);',
  'game.renderer.render=(scene,camera)=>{const out=renderAero(scene,camera);if(scene===game.scene){const s=aeroProbe.read("player-car");if(s){aeroProbe.camera={position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov};aeroProbe.frames.push({angle:s.leaf.angle,open:game.sim.drsOpen,error:game.renderer.getContext().getError()});if(aeroProbe.frames.length>256)aeroProbe.frames.shift();}}return out;};',
].join('');
try {
  if (overlay) {
    await new Promise((resolve, reject) => {
      overlay.once('error', reject);
      overlay.listen(0, '127.0.0.1', resolve);
    });
    origin = new URL('http://127.0.0.1:' + overlay.address().port);
  }
  await c.call('Network.enable');
  await c.call('Network.setCacheDisabled', {cacheDisabled: true});
  await c.call('Emulation.setDeviceMetricsOverride', {width: team === 'cadillac' ? 850 : 1280, height: team === 'cadillac' ? 560 : 800, deviceScaleFactor: 1, mobile: false});
  await c.call('Page.addScriptToEvaluateOnNewDocument', {source: 'navigator.getGamepads=()=>[];'});
  await c.call('Page.navigate', {url: new URL('/src/play.html?team=' + team + '&track=virel&pose=steer&quality=2&cam=0&d=0&line=off', origin).href});
  await c.until('typeof game!=="undefined" && latestTelemetry?.ready', 60000);
  await c.evaluate(probe);
  const served = await c.evaluate('(async()=>{const hash=async url=>{const response=await fetch(url);if(!response.ok)throw Error(response.status);return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await response.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("");};return {model:await hash(APEX_TEAM_CARS['+JSON.stringify(team)+'].url),engine:await hash("/src/game.js"),catalog:await hash("/vendor/f1-cars.js")};})()');
  assert.deepEqual(served, {model: modelSha, engine, catalog});
  await evaluateGesture('game.mute(true);game.key("F24",false)');
  await c.evaluate('window.aeroZone=(()=>{const [a,b]=game.track.drs[0];return (a+((b-a+game.track.L)%game.track.L)/2)%game.track.L;})();game.sim.placeAt(aeroZone,0);game.state.poseCam={a:2.55,r:4.7,h:1.65};game.state.lineMode=0;document.querySelector("#hud").hidden=true;game.resume();');
  await c.until('game.sim.inDrsZone()&&game.state.quality===2&&aeroProbe.camera && Math.abs(aeroProbe.camera.fov-42)<=.05');
  samples.corner = await waitAngle('player-car', 0, false);
  assert(samples.corner.leaf.visible && samples.corner.moving.every(part=>part.visible&&part.cast&&part.receive));
  for (const leaf of samples.corner.fixed) {
    assert(leaf.visible && leaf.cast && leaf.receive);
    near(leaf.angle, 0);
  }
  samples.cornerCamera = await c.evaluate('aeroProbe.camera');
  await capture('player-corner');
  await key('KeyX');
  samples.straight = await waitAngle('player-car', fullyOpen, true);
  assert.deepEqual(samples.straight.fixed,samples.corner.fixed);
  if (parts.moving) assert.deepEqual(samples.straight.moving,samples.corner.moving);
  for (const name of ['pos', 'scale', 'uuid']) assert.deepEqual(samples.straight.leaf[name], samples.corner.leaf[name]);
  samples.straightCamera = await c.evaluate('aeroProbe.camera');
  assert.deepEqual(samples.straightCamera, samples.cornerCamera);
  await capture('player-straight');
  assert.notEqual(images['player-straight'], images['player-corner']);
  const animation = await c.evaluate('aeroProbe.frames.slice()');
  assert(animation.some(({angle, open}) => open && angle > 0 && angle < Math.PI / 18), 'Missing intermediate opening');
  assert(animation.every(({error}) => error === 0), 'WebGL error in opening');

  await evaluateGesture('game.key("ArrowDown",true)');
  samples.brake = await waitAngle('player-car', 0, false);
  await evaluateGesture('game.key("ArrowDown",false)');
  const checkEndplates = audi || ferrari || process.argv.includes('--endplates');
  function checkOuterFinish(state) {
    assert.equal(state.outer.length, 2);
    for (const part of state.outer) {
      assert(part.visible && part.cast && part.receive && !part.transparent);
      assert.equal(part.material, parts.finish);
      assert.deepEqual([part.width, part.height], parts.atlas);
    }
  }
  if (checkEndplates) {
    checkOuterFinish(samples.corner);
    await c.evaluate('game.state.poseCam.a=-2.55');
    await c.until('aeroProbe.camera.position[0]!=='+samples.cornerCamera.position[0]);
    samples.oppositeCamera = await c.evaluate('aeroProbe.camera');
    await capture('player-opposite-endplate');
  }
  // Choose the same team for the AI before its production instance is acquired. Player and AI
  // share the loaded geometry but use independent scene nodes and simulation states.
  // The archive serves one historical model. Use that model for every AI
  // slot so unrelated current models cannot block the archived race.
  const archivedGrid = staged ? 'for(const rival of game.race.cars)if(rival.ai)rival.team="aston";' : '';
  const actor = await c.evaluate('(()=>{game.begin({mode:"race",laps:1,skill:"pro"});const ai=game.race.cars[0];ai.team='+JSON.stringify(team)+';'+archivedGrid+'ai.sim.placeAt(aeroZone,4);game.sim.placeAt(aeroZone,-4);game.state.phase="paused";return "opponent-"+ai.code;})()');
  await c.until('latestTelemetry?.ready&&aeroProbe.read(' + JSON.stringify(actor) + ')?.visible', 60000);
  samples.aiCorner = await waitAngle(actor, 0);
  assert.notEqual(samples.aiCorner.leaf.uuid, samples.corner.leaf.uuid);
  // Drive the AI condition through its real sim state while the player is braked.
  await evaluateGesture('const ai=game.race.cars[0].sim;ai.vx=52*Math.cos(ai.psi);ai.vz=52*Math.sin(ai.psi);ai.speed=52;ai.gear=6;game.race.cars[0].react=0;game.race.t=2;game.key("ArrowDown",true);game.resume();');
  await c.until('game.race.cars[0].sim.drsOpen', 20000);
  samples.aiStraight = await waitAngle(actor, fullyOpen);
  if (checkEndplates) checkOuterFinish(samples.aiStraight);
  samples.playerDuringAi = await waitAngle('player-car', 0, false);
  await evaluateGesture('game.key("ArrowDown",false)');
  assert.deepEqual(samples.aiStraight.fixed,samples.aiCorner.fixed);
  if (parts.moving) assert.deepEqual(samples.aiStraight.moving,samples.aiCorner.moving);

  await c.evaluate('game.begin({ghost:true});game.state.phase="paused";game.state.ghost=true;game.sim.lap=1;const s=game.sim;s.bestRec={n:2,t:[0,100],x:[s.x+10,s.x+10],z:[s.z,s.z],psi:[s.psi,s.psi],v:[0,0],thr:[0,0],brk:[0,0],lapTime:100,sectors:[30,60,100],lap:1};');
  await c.until('aeroProbe.read("ghost-car")?.visible');
  samples.ghost = await waitAngle('ghost-car', 0);
  assert(samples.ghost.moving.every(part=>part.visible&&!part.cast&&!part.receive));
  if (checkEndplates) assert(samples.ghost.outer.every(part => part.visible && !part.cast && !part.width && part.transparent));
  assert.notEqual(samples.ghost.leaf.uuid, samples.corner.leaf.uuid);
  assert(c.events.every(event => event.method !== 'Runtime.exceptionThrown' &&
    !(event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error')),
    'Chrome reported an application error');
  const receipt = {status: 'PASS', team, staged, pins: served, animation, samples, images};
  fs.writeFileSync(path.join(output, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
  console.log('PASS ' + team + ' rear active aero, player/AI isolation, stationary mounts and closed ghost.');
} finally {
  try { await c.close(); } finally { overlay?.close(); }
}

