import assert from 'node:assert/strict';

const approved={
  active:{exterior:'0e1f04de12670dd9c7d02b82132e496e14d082f7e66d8320e8686d1ce4b8df03',cockpit:'e7ad9ef97ed3e4058525b3d48f0289af998049d27d8e4073ce5fa7088a987c5b'},
  previousExterior:{
    file:'aston-amr26-melbourne-nose-study/amr26-melbourne-nose-exterior.glb',
    sha256:'5b22b30988f9c42c5584c912a05f543e4e3d3f54c4e9552973ebeff62a68bc6a',
    meshes:60,triangles:72766,
  },
};

export function reviewedAstonMelbourneRoadWheels(manifest) {
  const car=manifest?.cars?.aston,fit=car?.fittedCockpit,{exterior,cockpit}=approved.active;
  if(car?.sha256!==exterior)return null;
  assert.equal(fit?.part?.sha256,cockpit,'Both reviewed Aston Martin road wheel and nose models are required');
  assert.equal(fit.exteriorSha256,exterior,'Aston Martin cockpit must bind the reviewed rear exterior and road wheels');
  const {file,sha256}=approved.previousExterior;
  assert(car.localDerivative?.inputs?.some(pin=>pin.file==='assets/f1-2026/'+file&&pin.sha256===sha256),
    'Aston Martin road wheels must pin the Aston Martin nose exterior');
  return approved;
}
