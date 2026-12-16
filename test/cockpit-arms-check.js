// Headless cockpit arm check (needs playwright + a static server on PORT, default 8771, serving the repo root):
//   python3 -m http.server 8771 --bind 127.0.0.1 &  node test/cockpit-arms-check.js
// For wheel angles from -180 to 180 degrees it asserts that no sleeve vertex is within 0.15 m of the eye and,
// for |angle| <= 90, that rays from the eye to the dash face's centre and corners are not blocked by a sleeve.
const { chromium } = require('playwright');
const PORT = process.env.PORT || 8771;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.goto(`http://127.0.0.1:${PORT}/src/play.html?pose=steer&cam=2&q=0&d=0`);
  await p.waitForTimeout(40000);
  const res = [];
  for (const deg of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) {
    await p.evaluate(d => { game.sim.roadAngle = d / 180 * 0.32; }, deg);
    await p.waitForTimeout(2500);
    res.push(await p.evaluate(deg => {
      const rig = game.scene.getObjectByName('shared-cockpit');
      rig.updateMatrixWorld(true);
      const eye = rig.localToWorld(new THREE.Vector3(0.72, 0.92, 0));
      const sleeves = ['driver-sleeve-left', 'driver-sleeve-right'].map(n => game.scene.getObjectByName(n));
      let min = 1e9, face = null; const v = new THREE.Vector3();
      for (const s of sleeves) { const P = s.geometry.attributes.position; for (let i = 0; i < P.count; i++) min = Math.min(min, s.localToWorld(v.fromBufferAttribute(P, i)).distanceTo(eye)); }
      rig.traverse(o => { if (o.isMesh && o.geometry.type === 'PlaneGeometry') face = o; }); // the dash screen is the only plane in the rig
      face.updateMatrixWorld(true);
      let blocked = 0, total = 0;
      for (const [a, c] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const target = face.localToWorld(new THREE.Vector3(0, c * 0.035, a * 0.05)), dir = target.clone().sub(eye), dist = dir.length(); dir.normalize();
        total++; if (new THREE.Raycaster(eye, dir, 0, dist - 0.005).intersectObjects(sleeves, false).length) blocked++;
      }
      return { deg, min: +min.toFixed(3), blocked, total };
    }, deg));
  }
  await b.close();
  let ok = true;
  for (const r of res) {
    const bad = r.min < 0.15 || (Math.abs(r.deg) <= 90 && r.blocked > 0);
    if (bad) ok = false;
    console.log(`${String(r.deg).padStart(5)} deg  min arm-eye distance ${r.min} m  dash points blocked ${r.blocked}/${r.total}${bad ? '  FAIL' : ''}`);
  }
  if (!ok) process.exit(1);
  console.log('OK');
})();
