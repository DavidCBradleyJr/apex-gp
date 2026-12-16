import assert from 'node:assert/strict';

const approved = {
  exterior: '7809f11cc57486539a1d319650eeb5ae8189b96c065c6f820a4e448023830741',
  cockpit: 'c4593d61fd203cef830cf123a568f0c78d227ef0af480bd7f3ae665c46aae9b3',
  previousExterior: {
    "file": "mclaren-wheel-installation/models/mclaren-reviewed-complete-wheels.glb",
    "sha256": "39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a",
    "triangles": 78351,
    "meshCount": 13
  },
  previousCockpit: {
    "file": "mclaren-forward-cockpit-study/mclaren-pov-fit.glb",
    "sha256": "48e022c87b553b907c59bd8a9fc55d22baaa34aa76843d72a4a6e5b02c47986a"
  },
};
const previousProfile = {
  "eye": [
    0,
    0.895,
    0
  ],
  "look": [
    5,
    0.4,
    0
  ],
  "fov": 60,
  "wheelHub": [
    0.52,
    0.758,
    0
  ],
  "rakeZ": -0.28,
  "rigDelta": [
    0,
    0,
    0
  ],
  "presentation": "mcl40-articulated-v1",
  "forwardContext": "mcl40-source-front-v1"
};

export function reviewedMclarenFrontAero(manifest) {
  const car=manifest?.cars?.mclaren, fit=car?.fittedCockpit;
  if(car?.sha256!==approved.exterior&&fit?.part?.sha256!==approved.cockpit)return null;
  assert.equal(car.sha256,approved.exterior,'Both reviewed McLaren front aero models are required');
  assert.equal(fit?.part?.sha256,approved.cockpit,'Both reviewed McLaren front aero models are required');
  assert.equal(fit.exteriorSha256,approved.exterior,'McLaren cockpit must bind the reviewed exterior');
  const {part,exteriorSha256,...profile}=fit;
  assert.deepEqual(profile,previousProfile,'McLaren aero must preserve the cockpit presentation');
  for(const {file,sha256} of [approved.previousExterior,approved.previousCockpit]) {
    assert(car.localDerivative?.inputs?.some(input=>input.file==='assets/f1-2026/'+file&&input.sha256===sha256),
      'McLaren front aero must pin both previous installed models');
  }
  return approved;
}
