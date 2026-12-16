// Checks the shipped distance-LOD geometry (tools/make-car-lod.py) against each team's full model: node names, triangle
// budget, valid indices / UVs / normals, same bounds, and that the LOD files stay small. node test/car-lod-test.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../vendor/f1-models');
const TEAMS = ['mclaren', 'ferrari', 'redbull', 'mercedes', 'aston', 'alpine', 'williams', 'racingbulls', 'haas', 'audi', 'cadillac'];
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3 }, CT = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array };
function read(file) {
  const d = fs.readFileSync(file), jl = d.readUInt32LE(12), doc = JSON.parse(d.slice(20, 20 + jl).toString()), bin = d.slice(28 + jl);
  const acc = (i) => { const a = doc.accessors[i], v = doc.bufferViews[a.bufferView], T = CT[a.componentType], n = a.count * NC[a.type], off = (v.byteOffset || 0) + (a.byteOffset || 0);
    return new T(bin.buffer.slice(bin.byteOffset + off, bin.byteOffset + off + n * T.BYTES_PER_ELEMENT)); };
  const meshes = {};
  for (const node of doc.nodes) if (node.mesh !== undefined) { const p = doc.meshes[node.mesh].primitives[0]; meshes[node.name] = { pos: acc(p.attributes.POSITION), nrm: acc(p.attributes.NORMAL), uv: acc(p.attributes.TEXCOORD_0), idx: acc(p.indices), mat: p.material }; }
  return { doc, meshes };
}
const bounds = (pos) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], pos[i]); hi[i % 3] = Math.max(hi[i % 3], pos[i]); } return { lo, hi }; };
let failures = 0, bytes = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.log('FAIL', msg); } };
for (const team of TEAMS) {
  const full = read(path.join(dir, team + '.glb')), lod = read(path.join(dir, team + '-lod.glb'));
  bytes += fs.statSync(path.join(dir, team + '-lod.glb')).size;
  let triFull = 0, triLod = 0;
  check(Object.keys(lod.meshes).sort().join() === Object.keys(full.meshes).sort().join(), team + ': mesh names differ');
  check(lod.doc.materials === undefined && lod.doc.textures === undefined && lod.doc.images === undefined, team + ': LOD must not carry materials/textures');
  for (const name in full.meshes) {
    const f = full.meshes[name], l = lod.meshes[name]; if (!l) continue;
    triFull += f.idx.length / 3; triLod += l.idx.length / 3;
    const nv = l.pos.length / 3;
    check(l.idx.length >= 36 && l.idx.length % 3 === 0, team + ' ' + name + ': index count');
    check(l.idx.every(i => i < nv), team + ' ' + name + ': index out of range');
    check([...l.pos, ...l.nrm, ...l.uv].every(Number.isFinite), team + ' ' + name + ': non-finite attribute');
    let uvIn = true; for (let i = 0; i < l.uv.length; i++) { const v = l.uv[i]; if (v < -0.01 || v > 1.01) uvIn = false; }
    check(uvIn, team + ' ' + name + ': UV outside atlas');
    if (name === 'body') {
      const bf = bounds(f.pos), bl = bounds(l.pos), size = Math.max(...bf.hi.map((h, i) => h - bf.lo[i]));
      check(bl.lo.every((v, i) => Math.abs(v - bf.lo[i]) < size * 0.03) && bl.hi.every((v, i) => Math.abs(v - bf.hi[i]) < size * 0.03), team + ' body: bounds drifted');
    } else { // tyres are re-meshed as coarse drums: radius within 5% and width within 15% of the original
      const rad = (p) => { let r = 0, w = 0; for (let i = 0; i < p.length; i += 3) { r = Math.max(r, Math.hypot(p[i], p[i + 1])); w = Math.max(w, Math.abs(p[i + 2])); } return [r, w]; };
      const [rf, wf] = rad(f.pos), [rl, wl] = rad(l.pos);
      check(Math.abs(rl / rf - 1) < 0.05 && Math.abs(wl / wf - 1) < 0.15, team + ' ' + name + ': tyre size drifted ' + (rl / rf).toFixed(3) + ' ' + (wl / wf).toFixed(3));
    }
  }
  const ratio = triLod / triFull;
  check(ratio <= 0.15 && ratio >= 0.05, team + ': triangle ratio ' + ratio.toFixed(3));
  console.log(team.padEnd(12), triFull, '->', triLod, 'tris', (100 * ratio).toFixed(1) + '%');
}
check(bytes < 3.2e6, 'LOD files total ' + bytes + ' bytes');
console.log(failures ? failures + ' FAILED' : 'car LOD data OK', (bytes / 1e6).toFixed(2) + ' MB');
process.exit(failures ? 1 : 0);
