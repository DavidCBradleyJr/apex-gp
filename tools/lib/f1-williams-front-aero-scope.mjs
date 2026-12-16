import assert from 'node:assert/strict';
import {validateFrontAeroScope} from './f1-front-aero-scope.mjs';

const prefix = 'williams_fw48_melbourne_front_';
const common = [[73,81],[83,96],[99,100],[103,104],[109,109],[111,113],[980,984],[986,992],
  [1078,1358],[1406,2018],[2020,2024],[2026,2026],[2028,2028],[2036,2037],[2040,2040],[2042,2042],
  [2044,2290],[2810,2810],[2812,2823]];
export const williamsWingCut = {exterior:[...common,[3278,4633],[9535,10633]], cockpit:[...common,[2950,4305],[4635,5733]]};

const prior = {
  exterior:{file:'williams-flank-livery-study/williams-launch-flanks.glb',
    sha256:'55e420e00b0bfabe1807a1122b93a0d9eb9868814d90a6047158c3e24d59ffeb'},
  cockpit:{file:'williams-fw48-cockpit-study/williams-fw48-cockpit.glb',
    sha256:'ffbbfc3aa746fc46afeac2d79f66406d35dcc9d4d354066bdd0d3c19f12bcefa'},
};
const approved = {
  exterior:'b401b89837085a2f639396148b0ba50446ffce72399980cd374197d5cc8f14e9',
  cockpit:'067655bbb5b8465f7966185d5713c511b3875c5c77bb53d4fd5f3a0dc583f832',
};

export function reviewedWilliamsFrontAero(manifest) {
  const car = manifest?.cars?.williams, fit = car?.fittedCockpit;
  if (car?.sha256 !== approved.exterior && fit?.part?.sha256 !== approved.cockpit) return null;
  assert.equal(car.sha256, approved.exterior, 'Williams requires the reviewed exterior and cockpit pair');
  assert.equal(fit?.part?.sha256, approved.cockpit, 'Williams requires the reviewed exterior and cockpit pair');
  assert.equal(fit.exteriorSha256, approved.exterior);
  const {part, exteriorSha256, ...presentation} = fit;
  assert.deepEqual(presentation, {
    eye:[0,.914,0], look:[5,.406,0], fov:61, wheelHub:[.52,.758,0], rakeZ:-.28, rigDelta:[0,0,0],
    wheelScale:[1,.7991296438278239,.7991296438278239], risingElbowDegrees:-4, shiftLampCount:18,
    presentation:'fw48-articulated-v1', forwardContext:'fw48-source-front-v1',
  });
  for (const source of Object.values(prior)) {
    assert(car.localDerivative?.inputs?.some(input => input.file === 'assets/f1-2026/' + source.file && input.sha256 === source.sha256),
      'Williams front aero must pin each prior installed model');
  }
  return {...approved, prior};
}

export function validateWilliamsFrontAero(before, after, kind) {
  validateFrontAeroScope(before, after, {
    label:'Williams front wing', body:kind === 'exterior' ? 'body' : 'FW48_original_forward_body', prefix,
    ranges:williamsWingCut[kind].map(([first, last]) => [first, last + 1]), removed:3663, addedMeshes:33,
    movers:['flap_left','flap_right'],
  });
}
