import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import {
  baseManifestSha, declaration, directory, modelBytes, nextFile, nextModel,
  originalFile, originalModel, previousFile, previousModel, read, root, sha,
  study, verifyManifest,
} from '../assets/f1-2026/cadillac-nose-installation/contract.mjs';

const installed = !process.argv.includes('--staged');
const manifestBytes = read(installed ? 'assets/f1-2026/package-manifest.json'
  : 'assets/f1-2026/cadillac-nose-installation/package-manifest-staged.json');
assert.notEqual(sha(manifestBytes), baseManifestSha);
const manifest = JSON.parse(manifestBytes);
if (!installed) verifyManifest(manifest);
const entry = manifest.cars.cadillac;
assert.equal(entry.sha256, nextModel);
assert.equal(entry.meshCount, 8);
assert.equal(entry.triangles, 50982);
assert.deepEqual(entry.paintSupports, declaration);
assert.equal(entry.localDerivative.sourceSha256, previousModel);
assert.equal(entry.localDerivative.sourceFile, previousFile.slice('assets/f1-2026/'.length));
assert.equal(entry.localDerivative.file, nextFile.slice('assets/f1-2026/'.length));
assert.deepEqual(entry.localDerivative.inputs.find(input => input.sha256 === originalModel),
  {file: originalFile, sha256: originalModel});
assert.equal(sha(read(originalFile)), originalModel);
assert.equal(sha(read(previousFile)), previousModel);
const target = read(nextFile);
assert.equal(target.length, modelBytes);
assert.equal(sha(target), nextModel);

const report = JSON.parse(execFileSync(process.execPath, [study + '/verify.mjs', '--check'],
  {cwd: root, encoding: 'utf8'}));
const expected = {
  sourceSha256: previousModel,
  targetSha256: nextModel,
  sourceBinPrefixBytes: 4980156,
  changedColors: 1809,
  affectedBodyFaces: 2716,
  forbiddenChangedFaces: 0,
  numberTriangles: 132,
  activeAlphaTexels: 287648,
  unsupportedWrittenAlphaTexels: 0,
  opposedWinding: 0,
  zeroArea: 0,
};
for (const [key, value] of Object.entries(expected)) assert.equal(report[key], value, key);
execFileSync(process.execPath, [directory + '/reproduce-model.mjs'], {cwd: root});

if (installed) {
  const catalog = read('vendor/f1-cars.js');
  const context = {window: {}, URL, document: {currentScript: {src: 'http://127.0.0.1/vendor/f1-cars.js'}}};
  vm.runInNewContext(catalog.toString(), context);
  const actual = JSON.parse(JSON.stringify(context.window.APEX_TEAM_CARS.cadillac));
  assert.equal(actual.url, 'http://127.0.0.1/vendor/f1-models/cadillac.glb?v=' + nextModel.slice(0, 12));
  delete actual.url;
  if (entry.fittedCockpit) {
    const {part}=entry.fittedCockpit;
    assert.equal(actual.fittedCockpit.part.url, 'http://127.0.0.1/vendor/f1-models/' + part.file + '?v=' + part.sha256.slice(0,12));
    delete actual.fittedCockpit.part.url;
    for (const base of ['vendor','docs/vendor','design/project/vendor']) {
      assert.equal(sha(read(base + '/f1-models/' + part.file)), part.sha256);
    }
  }
  assert.deepEqual(actual, entry);
  for (const base of ['vendor', 'docs/vendor', 'design/project/vendor']) {
    assert(read(base + '/f1-models/cadillac.glb').equals(target));
    assert(read(base + '/f1-cars.js').equals(catalog));
  }
}
console.log(JSON.stringify({status: 'PASS Cadillac nose scope and metadata', installed, ...expected}));
