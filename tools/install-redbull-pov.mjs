#!/usr/bin/env node
// Installs a built Red Bull RB22 fitted-cockpit GLB into the game.
// Usage: node tools/install-redbull-pov.mjs [built.glb] [--skip-build]
//   default GLB: assets/f1-2026-redbull-cockpit/out/redbull-pov-fit.glb
// Steps: verify -> copy to vendor/f1-models -> update every pin (exactly-once text
// replacement) -> regenerate vendor/f1-cars.js with the package tool (+ --check) -> ./build.sh.
// Re-running with the already-installed GLB is safe (hash pins stay, counts are rewritten).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const skipBuild = args.includes('--skip-build');
const built = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(root, 'assets/f1-2026-redbull-cockpit/out/redbull-pov-fit.glb'));
const rel = (p) => path.relative(root, p).replaceAll('\\', '/');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const changed = [];
const fail = (m) => { console.error('INSTALL FAILED: ' + m); process.exit(1); };
const run = (cmd, argv, label) => {
  console.log('\n> ' + label);
  const r = spawnSync(cmd, argv, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) fail(label + ' exited ' + r.status);
};

// ---- GLB facts (same counting rules as tools/prepare-f1-package.mjs)
function glbFacts(buf) {
  if (buf.toString('ascii', 0, 4) !== 'glTF' || buf.readUInt32LE(8) !== buf.length) fail('not a valid GLB: ' + built);
  const doc = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
  const prims = doc.meshes.flatMap((m) => m.primitives);
  return { meshes: doc.meshes.length, renderPrimitives: prims.length,
    triangles: prims.reduce((n, p) => n + doc.accessors[p.indices].count / 3, 0), bytes: buf.length };
}

if (!fs.existsSync(built)) fail('GLB not found: ' + built);
const data = fs.readFileSync(built);
const facts = glbFacts(data);
const newSha = sha(data);

// ---- (a) verify
run(process.execPath, [path.join(root, 'tools/verify-redbull-pov.mjs'), built], 'verify-redbull-pov');

// ---- old hash: the file about to be overwritten, cross-checked against the manifest pin
const vendorGlb = path.join(root, 'vendor/f1-models/redbull-pov-fit.glb');
const manifestPath = path.join(root, 'assets/f1-2026/package-manifest.json');
const manifestText = fs.readFileSync(manifestPath, 'utf8');
const manifest = JSON.parse(manifestText);
const part = manifest.cars?.redbull?.fittedCockpit?.part;
if (!part) fail('redbull fittedCockpit.part missing in package-manifest.json');
const oldSha = fs.existsSync(vendorGlb) ? sha(fs.readFileSync(vendorGlb)) : part.sha256;
if (oldSha !== part.sha256 && newSha !== part.sha256) {
  console.warn(`note: vendor GLB (${oldSha.slice(0, 12)}) differs from manifest pin (${part.sha256.slice(0, 12)}); replacing the pinned hash.`);
}
const pinnedOld = part.sha256;
console.log(`old pinned sha ${pinnedOld}\nnew sha        ${newSha}`);

// ---- text pin replacement, exactly once
function replaceOnce(file, from, to, label) {
  const p = path.join(root, file);
  const text = fs.readFileSync(p, 'utf8');
  const n = text.split(from).length - 1;
  if (n !== 1) fail(`${file}: expected exactly one "${label}" pin, found ${n}`);
  if (from === to) return;
  fs.writeFileSync(p, text.replace(from, () => to));
  if (!changed.includes(file)) changed.push(file);
}
if (pinnedOld !== newSha) {
  replaceOnce('tools/prepare-f1-package.mjs', `assert.equal(part.sha256,'${pinnedOld}')`, `assert.equal(part.sha256,'${newSha}')`, 'part.sha256 assert');
  replaceOnce('src/game.js', `'${pinnedOld}'`, `'${newSha}'`, 'flap-animation hash');
}

// ---- package manifest (targeted edit of the part block; refuse if reformatting would churn the file)
if (JSON.stringify(manifest, null, 2) + '\n' !== manifestText) fail('package-manifest.json is not canonical JSON; refusing to rewrite it');
// The package tool reads the cockpit from part.sourceFile inside assets/f1-2026 and checks its hash,
// so the built GLB is stored there as a NEW file (the original rb22-front-aero-cockpit.glb is left untouched).
const sourceRel = 'redbull-rb22-front-aero-study/rb22-pov-blender.glb';
const sourceAbs = path.join(root, 'assets/f1-2026', sourceRel);
fs.writeFileSync(sourceAbs, data);
Object.assign(part, { meshes: facts.meshes, renderPrimitives: facts.renderPrimitives, triangles: facts.triangles,
  sha256: newSha, bytes: facts.bytes, sourceFile: sourceRel });
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
changed.push('assets/f1-2026/package-manifest.json (gitignored, local)', 'assets/f1-2026/' + sourceRel + ' (gitignored, new)');

// ---- (b) copy the GLB into the runtime folder
fs.copyFileSync(built, vendorGlb);
changed.push('vendor/f1-models/redbull-pov-fit.glb');

// ---- (d) regenerate vendor/f1-cars.js, then check
const tool = path.join(root, 'tools/prepare-f1-package.mjs');
run(process.execPath, [tool], 'prepare-f1-package (regenerates vendor/f1-cars.js)');
run(process.execPath, [tool, '--check'], 'prepare-f1-package --check');
changed.push('vendor/f1-cars.js');

// ---- (e) build docs/ and design/project/
if (!skipBuild) {
  run('bash', ['./build.sh'], 'build.sh');
  changed.push('docs/ and design/project/ (build output: vendor/f1-cars.js, f1-models/redbull-pov-fit.glb)');
}

console.log('\n=== Red Bull cockpit installed ===');
console.log(`sha256 ${newSha}\nmeshes ${facts.meshes}  primitives ${facts.renderPrimitives}  triangles ${facts.triangles}  bytes ${facts.bytes}`);
console.log('Files changed:\n  ' + [...new Set(changed)].join('\n  '));
console.log('\nNot bumped: ?v=team-garage-NN query strings (see README note in report); the GLB URL is already versioned by its hash in f1-cars.js.');
