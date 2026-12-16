#!/usr/bin/env node
// Verifies a Red Bull RB22 fitted-cockpit GLB against the contract enforced by
// src/game.js bindFittedCockpit() and tools/prepare-f1-package.mjs.
// Usage: node tools/verify-redbull-pov.mjs <file.glb> [--compare <other.glb>] [--original <glb>] [--production <production.json>]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dir = path.join(root, 'assets/f1-2026-redbull-cockpit');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : null; };
const comparePath = opt('--compare');
const originalPath = opt('--original') || path.join(dir, 'source/redbull-pov-fit-original.glb');
const productionPath = opt('--production') || path.join(dir, 'production.json');
const file = args[0];
if (!file) { console.error('usage: verify-redbull-pov.mjs <file.glb> [--compare other.glb]'); process.exit(2); }

const PROFILE = { hub: 'RB22_steering_hub', wheel: 'RB22_steering_wheel', wheelHub: [0.52, 0.758, 0], rakeZ: -0.28,
  roles: ['driver-display', 'rear-left', 'rear-right'],
  flaps: ['redbull_rb22_front_flap_middle_left', 'redbull_rb22_front_flap_middle_right', 'redbull_rb22_front_flap_upper_left', 'redbull_rb22_front_flap_upper_right'],
  required: ['RB22_original_forward_body', 'RB22_original_nose_livery'] };

function parseGlb(p) {
  const buf = fs.readFileSync(p);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw Error('not a GLB: ' + p);
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8')); else if (type === 0x004e4942) bin = data;
    off += 8 + len;
  }
  return { buf, json, bin };
}
function imageSize(bytes) {
  if (bytes.length > 24 && bytes.readUInt32BE(0) === 0x89504e47) return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i < bytes.length) {
      if (bytes[i] !== 0xff) { i++; continue; }
      const m = bytes[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)];
      i += 2 + bytes.readUInt16BE(i + 2);
    }
  }
  return null;
}
function summarize(p) {
  const { buf, json: j, bin } = parseGlb(p);
  const nodes = j.nodes || [], meshes = j.meshes || [], acc = j.accessors || [];
  let renderPrimitives = 0, triangles = 0; const nonIndexed = [], attrs = new Set();
  for (const m of meshes) for (const prim of m.primitives) {
    renderPrimitives++;
    Object.keys(prim.attributes).forEach(a => attrs.add(a));
    if (prim.indices === undefined) nonIndexed.push(m.name ?? '?'); else triangles += acc[prim.indices].count / 3;
  }
  const images = (j.images || []).map(im => {
    const bv = im.bufferView !== undefined ? j.bufferViews[im.bufferView] : null;
    const bytes = bv && bin ? bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength) : null;
    return { name: im.name ?? null, mimeType: im.mimeType ?? null, bytes: bytes?.length ?? null, size: bytes ? imageSize(bytes) : null, embedded: !!bv };
  });
  const extras = {};
  nodes.forEach(n => { if (n.extras && Object.keys(n.extras).length) extras[n.name] = n.extras; });
  const matExtras = {}; (j.materials || []).forEach((m, i) => { if (m.extras) matExtras[m.name ?? '#' + i] = m.extras; });
  const sceneExtras = {}; if (j.scenes?.[0]?.extras) sceneExtras.scene = j.scenes[0].extras; if (j.extras) sceneExtras.asset = j.extras;
  return { j, nodes, meshes, summary: {
    file: p, sha256: crypto.createHash('sha256').update(buf).digest('hex'), bytes: buf.length,
    nodeCount: nodes.length, meshes: meshes.length, renderPrimitives, triangles, nonIndexedPrimitives: nonIndexed,
    materials: (j.materials || []).length, images, textures: (j.textures || []).length,
    vertexAttributes: [...attrs].sort(), animations: (j.animations || []).length, skins: (j.skins || []).length,
    extensionsUsed: j.extensionsUsed || [], extensionsRequired: j.extensionsRequired || [], generator: j.asset?.generator,
    nodeNames: nodes.map(n => n.name), extras, materialExtras: matExtras, sceneExtras } };
}

const near = (a, b, e = 1e-8) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= e);
function contract(S, prod, orig) {
  const { j, nodes, meshes } = S, s = S.summary, checks = [];
  const add = (name, ok, detail) => checks.push({ name, result: ok ? 'PASS' : 'FAIL', ...(detail !== undefined ? { detail } : {}) });
  const idx = (name) => nodes.findIndex(n => n.name === name);
  const hubI = idx(PROFILE.hub), wheelI = idx(PROFILE.wheel), hub = nodes[hubI], wheel = nodes[wheelI];
  add('hub and wheel nodes exist', !!hub && !!wheel);
  add('wheel is child of hub', !!hub && hub.children?.includes(wheelI));
  const q = [0, 0, Math.sin(PROFILE.rakeZ / 2), Math.cos(PROFILE.rakeZ / 2)];
  add('hub translation == wheelHub (1e-8)', !!hub && near(hub.translation ?? [0, 0, 0], PROFILE.wheelHub), hub?.translation);
  add('hub rotation.z == rakeZ -0.28 (1e-8 on angle)', !!hub && (() => { const r = hub.rotation ?? [0, 0, 0, 1]; return Math.abs(2 * Math.asin(r[2]) - PROFILE.rakeZ) <= 1e-8 && Math.abs(r[0]) < 1e-9 && Math.abs(r[1]) < 1e-9; })(), hub?.rotation);
  add('hub rotation quaternion exact (prepare-f1-package deepEqual)', !!hub && near(hub.rotation ?? [0, 0, 0, 1], q, 1e-12), hub?.rotation);
  add('wheel scale == [1,1,1]', !!wheel && near(wheel.scale ?? [1, 1, 1], [1, 1, 1]));
  add('no animations', s.animations === 0); add('no skins', s.skins === 0);
  add('all primitives indexed', s.nonIndexedPrimitives.length === 0, s.nonIndexedPrimitives.slice(0, 5));
  add('extensionsRequired empty (no Draco/etc)', s.extensionsRequired.length === 0 && !s.extensionsUsed.includes('KHR_draco_mesh_compression'), s.extensionsUsed);
  const roles = nodes.filter(n => n.extras?.liveSurface).map(n => n.extras.liveSurface).sort();
  add('liveSurface roles exactly once', JSON.stringify(roles) === JSON.stringify(PROFILE.roles), roles);
  add('liveSurface meshes have TEXCOORD_0 + indices', nodes.filter(n => n.extras?.liveSurface).every(n => n.mesh !== undefined && meshes[n.mesh].primitives.every(p => p.attributes.TEXCOORD_0 !== undefined && p.indices !== undefined)));
  const lamps = nodes.filter((n, i) => hub && nodes[wheelI]?.children?.includes(i) && Number.isInteger(n.extras?.shiftLamp));
  const origLamps = orig ? orig.nodes.filter(n => Number.isInteger(n.extras?.shiftLamp)).length : 0;
  add('shift lamp count == original (' + origLamps + ')', lamps.length === origLamps, lamps.length);
  add('face_carbon_recessed present under wheel', nodes.some(n => n.name === 'face_carbon_recessed' || n.name === 'RB22_face_carbon_recessed') ||  false);
  for (const f of PROFILE.flaps) {
    const n = nodes.find(x => x.name === f);
    const ax = n?.extras?.frontAeroAxis;
    add('flap ' + f + ' mesh + unit frontAeroAxis', !!n && n.mesh !== undefined && Array.isArray(ax) && Math.abs(ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2 - 1) <= 1e-6);
  }
  for (const nm of PROFILE.required) add('node ' + nm + ' has mesh', nodes.some(n => n.name === nm && n.mesh !== undefined));
  add('node names unique', new Set(s.nodeNames).size === s.nodeNames.length);
  if (orig) add('info: original vs this (budgets enforced below, not equality)', true, { originalRenderPrimitives: orig.summary.renderPrimitives, originalTriangles: orig.summary.triangles, originalMaterials: orig.summary.materials, originalBytes: orig.summary.bytes, renderPrimitives: s.renderPrimitives, triangles: s.triangles, deltaTriangles: s.triangles - orig.summary.triangles });
  const b = prod?.budgets;
  if (b) {
    add('budget triangles <= ' + b.maxTriangles, s.triangles <= b.maxTriangles);
    add('budget bytes <= ' + b.maxBytes, s.bytes <= b.maxBytes, s.bytes);
    add('budget materials <= ' + b.maxMaterials, s.materials <= b.maxMaterials, s.materials);
    const big = s.images.filter(im => im.size && Math.max(...im.size) > b.maxTextureSize);
    add('budget texture size <= ' + b.maxTextureSize, big.length === 0, big.map(i => i.size));
    if (orig) add('new textures <= ' + b.maxNewTextures, s.images.length - orig.summary.images.length <= b.maxNewTextures, s.images.length - orig.summary.images.length);
  }
  return checks;
}
const stable = (o) => JSON.stringify(o, Object.keys(o).sort());
function compare(A, B) {
  const na = new Set(A.summary.nodeNames), nb = new Set(B.summary.nodeNames);
  const onlyA = [...na].filter(x => !nb.has(x)), onlyB = [...nb].filter(x => !na.has(x));
  const extraDiff = [];
  for (const k of new Set([...Object.keys(A.summary.extras), ...Object.keys(B.summary.extras)])) {
    const a = A.summary.extras[k], b = B.summary.extras[k];
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      const numericClose = a && b && Object.keys(a).every(key => Array.isArray(a[key]) && Array.isArray(b[key]) ? a[key].every((v, i) => Math.abs(v - b[key][i]) < 1e-6) : a[key] === b?.[key]) && Object.keys(a).length === Object.keys(b).length;
      extraDiff.push({ node: k, a, b, equalWithin1e6: !!numericClose });
    }
  }
  const delta = {}; for (const k of ['bytes', 'nodeCount', 'meshes', 'renderPrimitives', 'triangles', 'materials', 'textures', 'animations', 'skins']) delta[k] = { a: A.summary[k], b: B.summary[k] };
  return { nodesOnlyInA: onlyA, nodesOnlyInB: onlyB, extrasDifferences: extraDiff, counts: delta,
    imagesA: A.summary.images.map(i => i.size?.join('x')), imagesB: B.summary.images.map(i => i.size?.join('x')),
    extensionsA: A.summary.extensionsUsed, extensionsB: B.summary.extensionsUsed, attrsA: A.summary.vertexAttributes, attrsB: B.summary.vertexAttributes };
}

const prod = fs.existsSync(productionPath) ? JSON.parse(fs.readFileSync(productionPath, 'utf8')) : null;
const orig = fs.existsSync(originalPath) ? summarize(originalPath) : null;
const S = summarize(file);
const checks = contract(S, prod, orig);
const out = { ...S.summary, nodeNames: undefined, nodeNameCount: S.summary.nodeNames.length, nodeNames: S.summary.nodeNames, checks, failed: checks.filter(c => c.result === 'FAIL').length };
if (comparePath) out.compare = compare(S, summarize(comparePath));
console.log(JSON.stringify(out, null, 2));
process.exit(out.failed ? 1 : 0);
