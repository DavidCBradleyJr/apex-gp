import assert from 'node:assert/strict';
import { reviewedAstonMelbourneRoadWheels } from './f1-reviewed-aston-melbourne-road-wheels.mjs';

const approved={
  active:{exterior:'5b22b30988f9c42c5584c912a05f543e4e3d3f54c4e9552973ebeff62a68bc6a',cockpit:'e7ad9ef97ed3e4058525b3d48f0289af998049d27d8e4073ce5fa7088a987c5b'},
  atlas:'d2717435e500d800c3d4a5c49ec24a655a16f3ffd592f2afe6f03d1dd8ac0065',
  previousExterior:{
    file:'aston-amr26-melbourne-finish-study/amr26-melbourne-finish-exterior.glb',
    sha256:'4fc8010a07059374ab3e62aa7181e186975959fb992e61b4007697757853c44d',
    meshes:60, triangles:72766,
  },
  previousCockpit:{
    file:'aston-amr26-melbourne-finish-study/amr26-melbourne-finish-cockpit.glb',
    sha256:'6bc733879236e7b03b41afac059a162dca73ca38e60c88c3c8f7c5170f888070',
  },
};

export function reviewedAstonMelbourneNose(manifest) {
  const car=manifest?.cars?.aston,fit=car?.fittedCockpit;
  const wheels=reviewedAstonMelbourneRoadWheels(manifest),active=wheels?.active??approved.active;
  const {exterior,cockpit}=active;
  if(car?.sha256!==exterior&&fit?.part?.sha256!==cockpit)return null;
  assert.equal(car?.sha256,exterior,'Both reviewed Aston Martin nose models are required');
  assert.equal(fit?.part?.sha256,cockpit,'Both reviewed Aston Martin nose models are required');
  assert.equal(fit.exteriorSha256,exterior,'Aston Martin cockpit must bind the reviewed rear exterior and nose');
  for(const {file,sha256} of [approved.previousExterior,approved.previousCockpit]) {
    assert(car.localDerivative?.inputs?.some(pin=>pin.file==='assets/f1-2026/'+file&&pin.sha256===sha256),
      'Aston Martin must pin both reviewed nose sources');
  }
  return {...approved,wheels,active};
}
