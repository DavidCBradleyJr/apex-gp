import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { connect } from './chrome-cdp.mjs';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { T, sleeveGeometry } from '../assets/f1-2026/mclaren-sleeve-sweep-study/native-fixture.mjs';
import { wheelFrame } from '../assets/f1-2026/mclaren-steering-handoff-study/motion.mjs';
import { handAt, fitHandRoute } from '../assets/f1-2026/mclaren-steering-handoff-study/regrasp.mjs';
import { writeSleeve } from '../assets/f1-2026/mclaren-sleeve-regrip-study/motion.mjs';

const profileEntry = JSON.parse(readFileSync(new URL('../assets/f1-2026/package-manifest.json',import.meta.url))).cars.mclaren;
const profile = { part: profileEntry.fittedCockpit.part };
const wingContext = profileEntry.fittedCockpit.forwardContext === 'mcl40-source-front-v1';
const target = wingContext ? 'mclaren-forward-cockpit-study' : 'mclaren-cockpit-integration';
const source = new URL('../assets/f1-2026/' + target + '/', import.meta.url);
const output = process.env.APEX_TEST_OUTPUT?pathToFileURL(resolve(process.env.APEX_TEST_OUTPUT)+sep):new URL('evidence/',source);
assert.match(realpathSync(source), /^d:[\\/]/i);
mkdirSync(output, { recursive: true });
const origin = new URL(process.env.APEX_TEST_ORIGIN || 'http://127.0.0.1:8779');
assert.equal(origin.hostname, '127.0.0.1');
const c = await connect();
const state = '!!cockpitTestGame.scene.getObjectByName("team-pov-mclaren")?.visible';
const accepted = [];
function points(array) {
  return Array.from({ length: 17 }, (_, i) => array[Math.floor(i * (array.length - 1) / 16)]);
}
// arms:'gloves': no sleeve, and the gloves stay seated on the grip (wheel-local pose of the angle-0 hand) at every steering angle.
function expected(angle, side) {
  const hand = handAt(T, 0, side);
  return { shown: hand.parts.map(part => points(part.geometry.attributes.position.array)), seat: hand.seat };
}
async function photo(name) {
  const { data } = await c.call('Page.captureScreenshot', { format: 'png' });
  writeFileSync(new URL(name + '.png', output), Buffer.from(data, 'base64'));
}
try {
  await c.call('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await c.call('Network.enable');
  await c.call('Page.addScriptToEvaluateOnNewDocument', { source: `
    navigator.getGamepads=()=>[];
    window.fitFetch = 'hold';
    const fetchReal = window.fetch.bind(window);
    window.fetch = (url, options) => {
      if (!new URL(url, location.href).pathname.endsWith('/mclaren-pov-fit.glb')) return fetchReal(url, options);
      if (window.fitFetch === 'fail') { window.fitFailed = true; return Promise.resolve(new Response('', { status:503 })); }
      if (window.fitFetch === 'hold') return new Promise((resolve,reject) => {
        window.loadFit = () => { window.fitFetch = 'allow'; resolve(fetchReal(url, options)); };
        options.signal.addEventListener('abort', () => reject(new DOMException('Obsolete cockpit','AbortError')), {once:true});
      });
      return fetchReal(url, options);
    };
  ` });
  await c.call('Page.navigate', { url: new URL('/test/cockpit-presentation.html', origin).href });
  await c.until("!!window.loadFit && /^McLaren cockpit ready/.test(document.querySelector('pre').textContent)", 35000);
  assert(await c.evaluate(`cockpitTestGame.scene.getObjectByName('shared-cockpit').visible &&
    !cockpitTestGame.scene.getObjectByName('team-pov-mclaren')`));
  await c.evaluate('loadFit();');
  await c.until(state, 35000);
  await c.evaluate(`
    document.querySelector('pre').hidden=true; document.querySelector('button').hidden=true;
    const g=cockpitTestGame, originalRender=g.renderer.render;
    function snapshot() {
      const model=g.scene.getObjectByName('team-pov-mclaren');
      const car=g.scene.getObjectByName('player-car');
      const rig=g.scene.getObjectByName('shared-cockpit');
      const blades=model?.getObjectByName('MCL40_cockpit_suspension');
      const road=[];
      car.traverse(o=>{if(o.userData.wheel!==undefined)road.push([o.userData.wheel,o.visible])});
      const proxies=rig.children.filter(o=>o.isGroup&&o.position.x>1.5&&o.position.y>.30&&o.position.y<.40);
      const bodies=[]; car.traverse(o=>{if(o.userData.carBody)bodies.push(o.visible)});
      const drawn=o=>{for(let x=o;x;x=x.parent)if(!x.visible)return false;return !!o;};
      const mirror=['left','right'].map(side=>model?.getObjectByName('team-mirror-'+side)?.material.map===g.cockpit.mirrorTarget.texture);
      const lcd=model?.getObjectByName('team-driver-lcd')?.material.map;
      const gloveNames=['left','right'];
      return { road, proxies:proxies.map(o=>[o.visible,o.position.toArray(),o.scale.toArray()]), bodies,
        blades:blades ? blades.geometry.attributes.position.count/3 : 0, aligned:blades?.userData.aligned,
        wing: !!model?.getObjectByName('MCL40_exterior_nose_and_front_wing'),
        stockHub:drawn(rig.getObjectByName('driver-hand-left')), stockSleeve:drawn(rig.getObjectByName('driver-sleeve-left')),
        poseVisible:!!model?.visible, poseSha:model?.userData.carSha,
        spin:model?.getObjectByName('MCL40_steering_wheel').rotation.x, mirror, lcd:[lcd?.image.width,lcd?.image.height,lcd?.version],
        sides:gloveNames.map(side=>{const glove=model?.getObjectByName('MCL40_glove_'+side);
          const sleeve=model?.getObjectByName('MCL40_sleeve_'+side);
          // The wrist-and-cuff tube gains an end cap (extra vertices appended after the 918 tube values); sample only the original tube.
          const take=(geo,name)=>{let a=geo.attributes.position.array;if(name==='wrist-and-cuff')a=a.slice(0,918);return Array.from({length:17},(_,i)=>a[Math.floor(i*(a.length-1)/16)])};
          return glove&&{seat:glove.userData.seat, sleeve:!!sleeve, shown:glove.children.map(part=>take(part.geometry,part.name))};
        }),
      };
    }
    window.readFrame=()=>new Promise(resolve=>window.measureFrame=resolve);
    g.renderer.render=function(s,cam){
      if(s===g.scene&&cam.isPerspectiveCamera&&cam.far>2500&&window.measureFrame){
        const finish=window.measureFrame;window.measureFrame=null;finish(snapshot());
      }
      return originalRender.call(this,s,cam);
    };
  `);
  const frame = () => c.evaluate('readFrame()');
  for (const degrees of [0, -180, -134, -117, -74, 74, 117, 134, 180]) {
    const angle = degrees / 180 * Math.PI;
    await c.evaluate('cockpitTestGame.sim.roadAngle=' + (degrees / 180) + '*ApexGP.CAR.maxLock;');
    const actual = await frame();
    assert.equal(actual.poseSha, profile.part.sha256);
    assert.equal(actual.poseVisible, true);
    assert(Math.abs(actual.spin - angle) < 1e-9);
    assert.equal(actual.road.length, 4);
    assert(actual.road.every(([, visible]) => visible));
    assert(actual.proxies.every(([visible]) => !visible));
    assert(actual.bodies.every(visible => !visible));
    assert.equal(actual.stockHub || actual.stockSleeve, false);
    assert.equal(actual.proxies.length,2);
    assert.equal(actual.aligned, wingContext ? undefined : true);
    assert.equal(actual.blades, wingContext ? 0 : 320);
    assert.equal(actual.wing, wingContext);
    assert.deepEqual(actual.mirror, [true, true]);
    assert.deepEqual(actual.lcd.slice(0, 2), [512, 266]);
    for (const [i, side] of [-1, 1].entries()) {
      const reference = expected(angle, side);
      const measured = actual.sides[i];
      assert.equal(measured.sleeve, false);
      assert.equal(measured.seat?.rail, reference.seat?.rail);
      assert(Math.abs((measured.seat?.station ?? 0) - (reference.seat?.station ?? 0)) < 1e-8);
      const points = measured.shown.flat(), target = reference.shown.flat();
      assert.equal(points.length, target.length);
      assert(points.every((n, j) => Math.abs(n - target[j]) < 2e-6));
    }
    accepted.push({ degrees, roads: actual.road, lcdVersion: actual.lcd[2], mirror: actual.mirror });
    if ([0, -180, 117, 180].includes(degrees)) await photo('dry-' + degrees);
  }
  const initial = await frame();
  await c.evaluate("cockpitTestGame.sim.gear=6;cockpitTestGame.sim.rpm=9300;");
  await new Promise(resolve => setTimeout(resolve, 200));
  assert((await frame()).lcd[2] > initial.lcd[2]);
  await c.evaluate("cockpitTestGame.graphics(2);cockpitTestGame.begin({wet:true});cockpitTestGame.pause();cockpitTestGame.camera(2);cockpitTestGame.sim.roadAngle=0;");
  const wet = await frame();
  assert.equal(wet.poseVisible, true);
  assert(wet.road.every(([id, visible]) => visible === (id >= 2)));
  assert.equal(wet.proxies.length,2);
  for (const [visible, position, scale] of wet.proxies) {
    assert(visible);
    if (wingContext) {
      const wheel = profileEntry.wheels[position[2] < 0 ? 1 : 0];
      assert.deepEqual(position,wheel.position);
      assert.deepEqual(scale,[wheel.radius/.373,wheel.radius/.373,wheel.width/.38]);
    } else {
      assert.equal(position[0],1.71);
      assert.equal(position[1],.373);
    }
  }
  assert.equal(wet.aligned, wingContext ? undefined : false);
  assert.equal(wet.wing,wingContext);
  await photo('wet-quality-2');
  for (const mode of [0, 1]) {
    await c.evaluate('cockpitTestGame.camera('+mode+');');
    const outside = await frame();
    assert.equal(outside.poseVisible || outside.stockHub || outside.stockSleeve, false);
    assert(outside.road.every(([, shown]) => shown) && outside.bodies.some(Boolean));
  }
  await c.evaluate(`
    cockpitTestGame.graphics(0);cockpitTestGame.camera(2);
    const actor=cockpitTestGame.scene.getObjectByName('MCL40_glove_left').children[0];
    actor.geometry.addEventListener('dispose',()=>window.oldSleeveDisposed=true);
    cockpitTestGame.team('mercedes');
  `);
  await c.until("window.oldSleeveDisposed===true && !cockpitTestGame.scene.getObjectByName('team-pov-mclaren') && !!cockpitTestGame.scene.getObjectByName('team-pov-mercedes')?.visible",35000);
  await c.evaluate("window.fitFetch='fail';cockpitTestGame.team('mclaren');");
  await c.until("window.fitFailed===true && !cockpitTestGame.scene.getObjectByName('team-pov-mclaren') && cockpitTestGame.scene.getObjectByName('shared-cockpit').visible",35000);
  const fallback = await frame();
  assert(!fallback.poseVisible && fallback.stockHub && fallback.stockSleeve);
  assert(fallback.proxies.every(([, position, scale]) => position[0] === 1.71 && scale.every(s=>s===1)));
  await c.evaluate("window.fitFetch='allow';cockpitTestGame.team('mercedes');cockpitTestGame.team('mclaren');");
  await c.until(state,35000);
  assert.equal((await frame()).poseSha,profile.part.sha256);
  const versioned = c.events.filter(event => event.method === 'Network.requestWillBeSent').some(event =>
    event.params.request.url.includes('mclaren-pov-fit.glb?v=' + profile.part.sha256.slice(0,12)));
  assert(versioned);
  const errors = c.events.filter(event => event.method === 'Runtime.exceptionThrown');
  assert.equal(errors.length, 0, JSON.stringify(errors));
  writeFileSync(new URL('installed-receipt.json', output), JSON.stringify({ part: profile.part.sha256,
    accepted, wet, heldLoadFallback: true, failedLoadRecovery: true, matchedVersionedRequest: versioned, errors }, null, 2) + '\n');
  console.log('McLaren installation verified at ' + accepted.length + ' actual-render poses, with wet, exterior and recovery checks.');
} finally {
  await c.close();
}
