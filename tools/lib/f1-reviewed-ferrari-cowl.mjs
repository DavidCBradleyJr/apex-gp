// These two painted exports supersede the same installed Ferrari cowl in both views.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const source = 'ferrari-cowl-refinement/source/';
const reviewed = {
  exterior: {
    hash: '9a7aac1ff82b734c14083348052912de44fe142418f7d01592d4ed285379a80c',
    previousFile: source + 'ferrari-exterior-1ed4b841-immutable.glb',
    previousHash: '1ed4b841d0ec2347b939a087552034a028159c310813f8cd28fe507fcc732717',
    originalHash: 'a6454ea5dca7aae456bd23e6ecde06912a20f4eb6da23aa94e6d1e42f8d0ba7b',
    atlasHash: '3062053eab0781e95eb1b11d1b35fd00b8d2ba78d776f50232eb064688d486ab',
    atlasBytes: 2966518,
  },
  pov: {
    hash: '7c8d40583c355e1033c08c7810a5062f77b564a515a51ccfd7b569b577336aaa',
    previousFile: source + 'ferrari-pov-2572406a-immutable.glb',
    previousHash: '2572406aad273faa46ea31fb48422806f36e11941fbc1192a4b03c3ba4205d4c',
    originalHash: 'aaa8a3dba4832a872d79315cef1b5fe2e98b8b82ad31f1b2455190bafed040ef',
    atlasHash: '8280d81b3e21e0a14ca8e4c8530f2c0a375ead6bc90823a5e419c54f5ec819f5',
    atlasBytes: 2967555,
  },
};

const frontWing = {
  exterior: {
    hash: 'f7b90cfd7c64742a09ce0ce5b347ca84f0c64e31ddb09acbe5f092cd5a5a36c1',
    paintedFile: 'ferrari-installed-cowl-paint-study/sf26-exterior-forward-cowl-paint.glb',
  },
  pov: {
    hash: '2eaef820c94d6555dae4a885045e84536b51ba065cf1370a11ab28101b9c41a4',
    paintedFile: 'ferrari-installed-cowl-paint-study/sf26-pov-forward-cowl-paint.glb',
  },
};

const roadWheels = {
  exterior: {
    hash: 'f551cdecf4c50fcf03c7ffcedc1692f1eb8f18639bb37cb764cca8656e954f1f',
    wingFile: 'ferrari-sf26-front-aero-study/sf26-front-aero-exterior.glb',
  },
  pov: {
    hash: '98b361278790bc631849b909e1767b87fb76f747e12053958e93eff406ff6850',
    wingFile: 'ferrari-sf26-front-aero-study/sf26-front-aero-pov.glb',
  },
};

const frontSuspension = {
  exterior: {
    hash: '346d6ae107ce5157a9ab66406b2336a05126718676825d3ab1f8ce5b8d6bc1dc',
    wheelFile: 'ferrari-sf26-road-wheel-study/sf26-road-wheels-exterior.glb',
  },
  pov: {
    hash: 'f832a5de13cc2e96d0c2d782ac1030de2b9ca9a5f3ff1d5d9e1d8ce16427cd13',
    wheelFile: 'ferrari-sf26-road-wheel-study/sf26-road-wheels-pov.glb',
  },
};

const rearWing = {
  exterior: {
    hash: '68535f5026991d13555e07b692cbd107cc9d22526bd27456d27c34b0aae731e3',
    suspensionFile: 'ferrari-sf26-front-suspension-study/sf26-front-suspension-exterior.glb',
  },
  pov: {
    hash: 'f8cca03f9090bc2695c7d381ffd8a6d6904045ad8d62ae98391122a2e24e33da',
    suspensionFile: 'ferrari-sf26-front-suspension-study/sf26-front-suspension-pov.glb',
  },
};

const flanks = {
  exterior: {
    hash:'c28434495ec3bb7361a4f289200d49fd546b81994137d53fca91d869950393a9',
    rearFile:'ferrari-sf26-melbourne-rear-wing-study/sf26-melbourne-rear-wing-exterior.glb',
    atlas:'f87b097575d6f130bc024f68a181b72ee5a48db52fd1252243ea72d0791bc5d2',
  },
  pov: {
    hash:'405ccedfb80b06c0f1a6026a004c37f9581933adcd1a9b40d98646a93addf26a',
    rearFile:'ferrari-sf26-melbourne-rear-wing-study/sf26-melbourne-rear-wing-pov.glb',
    atlas:'b7e02c98fb2cee1f0df074d8fbd5421592247fa6207af1199fe14fb1fbbe76e2',
  },
};

const cover = {
  exterior: {
    hash:'354abfaef0a9dc06a20637a6d02afcda93984d9c2087c7dacb453d0bd2a51cbf',
    flankFile:'ferrari-sf26-melbourne-flanks-study/sf26-melbourne-flanks-exterior.glb',
    atlas:'555ca354f514e52e6bd0af39399ea7ee280e0e309a927a4701b304670a08828e',
  },
  pov: {
    hash:'2ec4fb6f5e5d638aefc4c2cc46fe86522e6ed475a0ca1eb85f5071b4ef8f176a',
    flankFile:'ferrari-sf26-melbourne-flanks-study/sf26-melbourne-flanks-pov.glb',
    atlas:'e4462ac4333a23ba2a667cc7b0a540b468e711bdfa5eaa765fa1b9baaa02c9a4',
  },
};

export function reviewedFerrariCowlPaint(manifest) {
  const exterior = manifest?.cars?.ferrari;
  const pov = exterior?.pov?.car;
  const paintedCover = exterior?.sha256 === cover.exterior.hash || pov?.sha256 === cover.pov.hash;
  const paintedFlanks = paintedCover || exterior?.sha256 === flanks.exterior.hash || pov?.sha256 === flanks.pov.hash;
  const rear = paintedFlanks || exterior?.sha256 === rearWing.exterior.hash || pov?.sha256 === rearWing.pov.hash;
  const suspension = rear || exterior?.sha256 === frontSuspension.exterior.hash || pov?.sha256 === frontSuspension.pov.hash;
  const wheels = suspension || exterior?.sha256 === roadWheels.exterior.hash || pov?.sha256 === roadWheels.pov.hash;
  const wing = wheels || exterior?.sha256 === frontWing.exterior.hash || pov?.sha256 === frontWing.pov.hash;
  if (!wing && exterior?.sha256 !== reviewed.exterior.hash && pov?.sha256 !== reviewed.pov.hash) return null;
  for (const [name, part] of [['exterior', exterior], ['pov', pov]]) {
    const spec = reviewed[name];
    const derivative = part?.localDerivative;
    const target = paintedCover ? cover[name].hash : paintedFlanks ? flanks[name].hash : rear ? rearWing[name].hash : suspension ? frontSuspension[name].hash :
      wheels ? roadWheels[name].hash : wing ? frontWing[name].hash : spec.hash;
    assert.equal(part?.sha256, target, 'Both reviewed Ferrari exterior and POV exports are required');
    assert.equal(derivative?.sourceSha256, spec.originalHash, 'Ferrari cowl paint must retain the original source');
    assert(derivative.inputs?.some(input => input.file === 'assets/f1-2026/' + spec.previousFile &&
      input.sha256 === spec.previousHash), 'Ferrari cowl paint must pin its previously installed source');
    if (wing) assert(derivative.inputs.some(input=>input.file==='assets/f1-2026/'+frontWing[name].paintedFile &&
      input.sha256===spec.hash), 'Ferrari front wing must pin its previously installed painted source');
    if (wheels) assert(derivative.inputs.some(input=>input.file==='assets/f1-2026/'+roadWheels[name].wingFile &&
      input.sha256===frontWing[name].hash), 'Ferrari road wheels must pin their previously installed aero source');
    if (suspension) assert(derivative.inputs.some(input=>input.file==='assets/f1-2026/'+frontSuspension[name].wheelFile &&
      input.sha256===roadWheels[name].hash), 'Ferrari suspension must pin its previously installed wheel source');
    if (rear) assert(derivative.inputs.some(input=>input.file==='assets/f1-2026/'+rearWing[name].suspensionFile &&
      input.sha256===frontSuspension[name].hash), 'Ferrari rear wing must pin its previously installed suspension source');
    if (paintedFlanks) assert(derivative.inputs.some(input=>input.file==='assets/f1-2026/'+flanks[name].rearFile &&
      input.sha256===rearWing[name].hash), 'Ferrari flanks must pin their previously installed rear wing source');
    if (paintedCover) assert(derivative.inputs.some(input=>input.file==='assets/f1-2026/'+cover[name].flankFile &&
      input.sha256===flanks[name].hash), 'Ferrari cover must pin its previously installed flank source');
  }
  return wing ? Object.fromEntries(Object.entries(reviewed).map(([kind,spec])=>
    [kind,{...spec,frontWing:frontWing[kind],...(wheels?{roadWheels:roadWheels[kind]}:{}),
      ...(suspension?{frontSuspension:frontSuspension[kind]}:{}),...(rear?{rearWing:rearWing[kind]}:{}),
      ...(paintedFlanks?{flanks:flanks[kind]}:{}),...(paintedCover?{cover:cover[kind]}:{})}])) : reviewed;
}

function binaryChunk(data) {
  const offset = 20 + data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(offset + 4), 0x004e4942);
  assert.equal(offset + 8 + data.readUInt32LE(offset), data.length);
  return data.subarray(offset + 8);
}

export function validateFerrariCowlPaint(previous, painted, spec) {
  const {doc} = previous;
  const original = binaryChunk(previous.data);
  const updated = binaryChunk(painted.data);
  const end = original.length + spec.atlasBytes;
  assert.equal(original.length % 4, 0);
  assert.equal(updated.length, Math.ceil(end / 4) * 4);
  assert(updated.subarray(0, original.length).equals(original), 'Ferrari cowl paint changed the original binary');
  assert(updated.subarray(end).every(byte => byte === 0));
  const atlas = updated.subarray(original.length, end);
  assert.equal(createHash('sha256').update(atlas).digest('hex'), spec.atlasHash, 'Ferrari cowl atlas SHA-256 differs');

  const bodies = doc.nodes.filter(node => node.name === 'body' && node.mesh !== undefined);
  assert.equal(bodies.length, 1);
  const expected = structuredClone(doc);
  const [body] = expected.meshes[bodies[0].mesh].primitives;
  assert.equal(expected.meshes[bodies[0].mesh].primitives.length, 1);
  const material = structuredClone(doc.materials[body.material]);
  const baseColor = material.pbrMetallicRoughness.baseColorTexture;
  const texture = doc.textures[baseColor.index];
  body.material = expected.materials.length;
  baseColor.index = expected.textures.length;
  material.name += ' (SF-26 cowl paint study)';
  expected.materials.push(material);
  expected.textures.push({...texture, source: expected.images.length});
  expected.images.push({
    name: 'SF-26 forward white deck and Peroni',
    mimeType: 'image/png',
    bufferView: expected.bufferViews.length,
  });
  expected.bufferViews.push({buffer: 0, byteLength: atlas.length, byteOffset: original.length});
  expected.buffers[0].byteLength = end;
  assert.deepEqual(painted.doc, expected, 'Ferrari cowl paint may change only the body albedo binding');
}
