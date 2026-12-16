import assert from 'node:assert/strict';
import { reviewedAstonMelbourneNose } from './f1-reviewed-aston-melbourne-nose.mjs';

const approved = {
  exterior:'4fc8010a07059374ab3e62aa7181e186975959fb992e61b4007697757853c44d',
  cockpit:'6bc733879236e7b03b41afac059a162dca73ca38e60c88c3c8f7c5170f888070',
  atlas:'c326c367f817acdcd408fedba5b3af60732e979dc4498b1d6402a52ca8559359',
  previousExterior:{
    file:'aston-amr26-melbourne-rear-wing-study/amr26-melbourne-rear-wing-exterior.glb',
    sha256:'5cc40d28c35d6eb769ededa2517c906579c8fade94ea106a491a5d9a92d22393',
    meshes:54,
    triangles:71246,
  },
  previousCockpit:{
    file:'aston-amr26-front-aero-study/amr26-melbourne-front-aero-cockpit.glb',
    sha256:'95c056f92197ee8431741ab285285fc6d258a914a154e4506d967bfb03d062fc',
  },
};

export function reviewedAstonMelbourneFinish(manifest) {
  const car=manifest?.cars?.aston, fit=car?.fittedCockpit;
  const nose=reviewedAstonMelbourneNose(manifest);
  const active=nose?.active??{exterior:approved.exterior,cockpit:approved.cockpit};
  if(car?.sha256!==active.exterior&&fit?.part?.sha256!==active.cockpit)return null;
  assert.equal(car?.sha256,active.exterior,'Both reviewed Aston Martin finish models are required');
  assert.equal(fit?.part?.sha256,active.cockpit,'Both reviewed Aston Martin finish models are required');
  assert.equal(fit.exteriorSha256,active.exterior,'Aston Martin cockpit must bind the reviewed rear exterior and finish');
  for(const {file,sha256} of [approved.previousExterior,approved.previousCockpit]) {
    assert(car.localDerivative?.inputs?.some(pin=>pin.file==='assets/f1-2026/'+file&&pin.sha256===sha256),
      'Aston Martin must pin both reviewed finish sources');
  }
  return {...approved,nose,active};
}
