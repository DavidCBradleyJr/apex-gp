// Race AI on every circuit x skill x seed. Run: node test/race-ai-circuits.js [seeds] [laps]   (GAME=path to compare another engine)
const path = require('path');
global.THREE = require(path.join(__dirname, '../vendor/three.min.js'));
if (process.env.AIX) globalThis.AIX = JSON.parse(process.env.AIX);
const G = require(process.env.GAME ? path.resolve(process.env.GAME) : path.join(__dirname, '../src/game.js'));
const { buildTrack, Sim, Race, TRACKS } = G;
const DT = 1 / 240, SEEDS = +process.argv[2] || 3, LAPS = +process.argv[3] || 2, SKILLS = ['rookie', 'pro', 'elite'];
function race(def, skill, sd) {
  let seed = sd; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tr = buildTrack(def), r = new Race(tr, new Sim(tr, {}), { laps: LAPS, skill, rnd });
  Object.assign(r.player, { pace: r.cars[0].pace * 1.03, power: 1 });
  let t = 0, contacts = 0, passes = 0, prev = r.order.map(c => c.code).join();
  while (!r.cars.every(c => c.finished) && t < 600) {
    for (const c of r.cars) c.sim.impact = 0;
    r.step(DT, r.player.finished ? null : r.drive(r.player)); t += DT;
    for (const c of r.cars) if (c.sim.impact > 1) contacts++;
    const now = r.order.map(c => c.code).join(); if (now !== prev) { passes++; prev = now; }
  }
  return { ok: r.cars.every(c => c.finished) && r.over, contacts, passes, rec: r.cars.reduce((n, c) => n + (c.recovered || 0), 0), pos: r.player.pos };
}
module.exports = { race };
if (require.main === module) {
  const t0 = Date.now(), ids = process.env.TRACK ? process.env.TRACK.split(',') : TRACKS.map(d => d.id);
  console.log('circuit skill: contacts(avg/max) recoveries(sum) overtakes(avg) fails  [seeds ' + SEEDS + ', laps ' + LAPS + ']');
  for (const def of TRACKS.filter(d => ids.includes(d.id))) for (const sk of SKILLS) {
    const rs = []; for (let i = 0; i < SEEDS; i++) rs.push(race(def, sk, 11 + 7 * i));
    const avg = k => (rs.reduce((n, x) => n + x[k], 0) / rs.length).toFixed(0);
    console.log(def.id.padEnd(12), sk.padEnd(7), 'contacts', avg('contacts').padStart(4), '/', String(Math.max(...rs.map(x => x.contacts))).padStart(4), ' rec', rs.reduce((n, x) => n + x.rec, 0), ' passes', avg('passes').padStart(3), ' fails', rs.filter(x => !x.ok).length, ' pos', rs.map(x => x.pos).join(','));
  }
  console.log('time', ((Date.now() - t0) / 1000).toFixed(0) + 's');
}
