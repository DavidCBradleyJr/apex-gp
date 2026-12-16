// Browser check of the distance LOD in a real race (Playwright + Swiftshader; slow, about 90 s).
//   python3 -m http.server 8773 --bind 127.0.0.1   (project root), then   node test/car-lod-browser-test.js [port]
// Covers: far cars drop to the low body and come back, with hysteresis (no flip inside the band); wheels keep rolling at low detail;
// shadows are off for low-detail cars; the player's car never has a LOD; the ghost gets one; destroy() frees all geometry.
const { chromium } = require('playwright');
const port = process.argv[2] || 8773;
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  let failed = 0; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) failed++; };
  const frames = (n = 2) => page.evaluate(n => new Promise(r => { let k = 0; const f = () => ++k >= n ? r() : requestAnimationFrame(f); requestAnimationFrame(f); }), n);
  await page.goto(`http://127.0.0.1:${port}/src/play.html?quality=2&team=mclaren`);
  await page.waitForFunction(() => typeof game !== 'undefined' && game.state, null, { timeout: 30000 });
  await page.evaluate(() => { game.begin({ mode: 'race', laps: 3, skill: 'pro' }); game.state.phase = 'run'; game.state.armed = false; });
  await page.waitForFunction(() => game.race && game.lodLevels().opponents.length === 5 && game.lodLevels().opponents.every(l => l >= 0), null, { timeout: 120000, polling: 1000 });
  await page.evaluate(() => { game.sim.step = () => {}; game.race.step = () => {}; const p = game.race.player.sim; p.vx = p.vz = 0; game.camera(0);
    game.race.cars.filter(c => c.ai).forEach((c, i) => { c.sim.placeAt(p.s + 300 + 40 * i, 0); c.sim.vx = c.sim.vz = 0; }); }); // park the rest of the field far away
  const car = (o) => page.evaluate(o => { const p = game.race.player.sim, c = game.race.cars.filter(c => c.ai)[0]; c.sim.placeAt(p.s + o, 3.5); }, o);
  const lvl = async () => (await page.evaluate(() => game.lodLevels().opponents[0]));
  await frames(3);
  const th = await page.evaluate(() => game.lodLevels()), mid = (th.near + th.far) / 2, CAM = 7.4; // the chase camera trails the player by 7.4 m
  console.log(`thresholds: back to full below ${th.near.toFixed(1)} m, to low above ${th.far.toFixed(1)} m (camera fov ${th.fov.toFixed(1)})`);
  const lo = th.near * 0.7, hi = th.far * 1.15;
  for (const [d, expect] of [[lo, 0], [mid, 0], [hi, 1], [mid, 1], [hi, 1], [lo, 0], [mid, 0]]) { await car(d - CAM); await frames(3); const l = await lvl(); check(l === expect, `opponent ${d.toFixed(0)} m from the camera: level ${l}, expected ${expect}`); }
  // low detail: smaller geometry, no shadow, wheels still roll and steer
  await car(hi - CAM); await frames(3);
  const low = await page.evaluate(() => {
    const g = game.scene.getObjectByName('opponent-' + game.race.cars.filter(c => c.ai)[0].code), c = game.race.cars.filter(c => c.ai)[0], tri = { body: 0, shadow: 0 }, wheels = [];
    g.traverse(o => { if (o.isMesh && o.name === 'body') { tri.body = o.geometry.index.count / 3; } if (o.isMesh && o.castShadow) tri.shadow++; if (o.userData.wheel !== undefined) wheels.push(o); });
    c.sim.vx = 60 * Math.cos(c.sim.psi); c.sim.vz = 60 * Math.sin(c.sim.psi); c.sim.roadAngle = 0.2;
    return { tri, wheels: wheels.length, spin0: wheels.map(w => w.children[0].rotation.z) };
  });
  await frames(3);
  const after = await page.evaluate(() => { const g = game.scene.getObjectByName('opponent-' + game.race.cars.filter(c => c.ai)[0].code), w = []; g.traverse(o => { if (o.userData.wheel !== undefined) w.push(o); }); return { spin: w.map(x => x.children[0].rotation.z), steer: w.map(x => [x.userData.wheel, x.rotation.y]) }; });
  check(low.tri.body > 0 && low.tri.body < 5000, `low body triangles ${low.tri.body}`);
  check(low.tri.shadow === 0, 'low-detail car casts no shadows');
  check(low.wheels === 4 && after.spin.every((s, i) => s !== low.spin0[i]), 'all four wheels still roll at low detail');
  check(after.steer.every(([w, y]) => w < 2 ? Math.abs(y) > 0 : y === 0), 'front wheels still steer at low detail');
  const player = await page.evaluate(() => { let n = 0; game.scene.getObjectByName('player-car').traverse(o => { if (o.isMesh && o.name === 'body') n = o.geometry.index.count / 3; }); return n; });
  check(player > 30000, `player body stays full detail (${player} triangles)`);
  const freed = async (what) => { await page.evaluate(() => game.destroy()); const m = await page.evaluate(() => ({ g: game.renderer.info.memory.geometries, t: game.renderer.info.memory.textures }));
    check(m.g <= 13 && m.t <= 16, `destroy() after ${what} leaves ${m.g} geometries, ${m.t} textures (13 / 16 is the baseline without LOD)`); };
  await freed('a race with LOD cars');
  // ghost: two autopilot laps in time trial, then move the player far from the ghost
  await page.goto(`http://127.0.0.1:${port}/src/play.html?quality=2&team=mclaren`);
  await page.waitForFunction(() => typeof game !== 'undefined' && game.state, null, { timeout: 30000 });
  await page.waitForFunction(() => latestTelemetry && latestTelemetry.ready, null, { timeout: 120000, polling: 1000 });
  await page.evaluate(() => {
    game.begin({}); game.state.phase = 'run'; game.state.armed = false; const sim = game.sim;
    for (let n = 0; sim.lapsDone.length < 1 && n < 240 * 900; n++) sim.step(1 / 240, ApexGP.autopilot(sim, 8, 0.9));
    for (let n = 0; sim.t - sim.lapStart < 12 && n < 240 * 900; n++) sim.step(1 / 240, ApexGP.autopilot(sim, 8, 0.9));
    sim.step = () => {};
  });
  await frames(4);
  check((await page.evaluate(() => game.lodLevels().ghost)) === 0, 'ghost has a LOD handle and starts at full detail beside the player');
  await page.evaluate(() => { game.sim.placeAt(game.sim.s + 250, 0); game.sim.vx = game.sim.vz = 0; });
  await frames(4);
  check((await page.evaluate(() => game.lodLevels().ghost)) === 1, 'ghost drops to low detail when far from the camera');
  await freed('a ghost');
  check(errors.length === 0, 'no page errors ' + errors.join('; '));
  await browser.close();
  console.log(failed ? failed + ' FAILED' : 'car LOD browser check OK');
  process.exit(failed ? 1 : 0);
})();
