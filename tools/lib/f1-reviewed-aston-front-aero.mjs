import assert from 'node:assert/strict';
import { reviewedAstonRearAero } from './f1-reviewed-aston-rear-aero.mjs';

const approved = {
  "exterior": "215ac486615d5ec74e159366d80dc9fe07e905c84e5383bb230b04c7e725381c",
  "cockpit": "95c056f92197ee8431741ab285285fc6d258a914a154e4506d967bfb03d062fc",
  "previousExterior": {
    "file": "aston-endplate-livery-study/aston-bahrain-endplate-projected-pilot.glb",
    "sha256": "336bdbfb38ea68def86e729f471f4220d5e2be497b3746684a196cf9349bfb11",
    "triangles": 57566,
    "meshCount": 18
  },
  "previousCockpit": {
    "file": "aston-amr26-cockpit-study/aston-amr26-cockpit.glb",
    "sha256": "f0c20ea3c37129e31eedac8580fe608190f5f5c18e5698cac59f2e8fe353460e"
  }
};
const previousProfile = {
  "eye": [
    0,
    0.91,
    0
  ],
  "look": [
    5,
    0.411,
    0
  ],
  "fov": 61,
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
  "wheelScale": [
    1,
    0.7991296438278239,
    0.7991296438278239
  ],
  "risingElbowDegrees": -4,
  "presentation": "amr26-articulated-v1",
  "forwardContext": "amr26-source-front-v1"
};

export function reviewedAstonFrontAero(manifest) {
  const car=manifest?.cars?.aston, fit=car?.fittedCockpit;
  const rear=reviewedAstonRearAero(manifest);
  const active=rear?.active??{exterior:approved.exterior,cockpit:approved.cockpit};
  if(car?.sha256!==active.exterior&&fit?.part?.sha256!==active.cockpit)return null;
  assert.equal(car.sha256,active.exterior,'Both reviewed Aston Martin front aero models are required');
  assert.equal(fit?.part?.sha256,active.cockpit,'Both reviewed Aston Martin front aero models are required');
  assert.equal(fit.exteriorSha256,active.exterior,'Aston Martin cockpit must bind the reviewed exterior');
  const {part,exteriorSha256,...profile}=fit;
  assert.deepEqual(profile,previousProfile,'Aston Martin aero must preserve the cockpit presentation');
  for(const {file,sha256} of [approved.previousExterior,approved.previousCockpit]) {
    assert(car.localDerivative?.inputs?.some(input=>input.file==='assets/f1-2026/'+file&&input.sha256===sha256),
      'Aston Martin front aero must pin both previous installed models');
  }
  return {...approved,rear,active};
}
