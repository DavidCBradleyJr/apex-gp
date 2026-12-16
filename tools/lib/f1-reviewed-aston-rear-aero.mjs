import assert from 'node:assert/strict';
import { reviewedAstonMelbourneFinish } from './f1-reviewed-aston-melbourne-finish.mjs';

const approved = {
  exterior:'5cc40d28c35d6eb769ededa2517c906579c8fade94ea106a491a5d9a92d22393',
  cockpit:'95c056f92197ee8431741ab285285fc6d258a914a154e4506d967bfb03d062fc',
  previousExterior:{
    file:'aston-amr26-front-aero-study/amr26-melbourne-front-aero-exterior.glb',
    sha256:'215ac486615d5ec74e159366d80dc9fe07e905c84e5383bb230b04c7e725381c',
    meshCount:50,
    triangles:66532,
  },
};

export function reviewedAstonRearAero(manifest) {
  const car=manifest?.cars?.aston, fit=car?.fittedCockpit;
  const finish=reviewedAstonMelbourneFinish(manifest);
  const active=finish?.active??{exterior:approved.exterior,cockpit:approved.cockpit};
  if(car?.sha256!==active.exterior)return null;
  assert.equal(fit?.part?.sha256,active.cockpit,'Both reviewed Aston Martin exterior and fitted cockpit are required');
  assert.equal(fit.exteriorSha256,active.exterior,'Aston Martin cockpit must bind the reviewed rear exterior');
  const predecessor=approved.previousExterior;
  assert(car.localDerivative?.inputs?.some(pin=>pin.file==='assets/f1-2026/'+predecessor.file&&pin.sha256===predecessor.sha256),
    'Aston Martin rear wing must pin the installed front aero exterior');
  return {...approved,finish,active};
}
