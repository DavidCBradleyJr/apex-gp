import assert from 'node:assert/strict';

const approved = {
  exterior:'c212932e73eb0d010c9641e365d0c5cdf2d4e6fa47c0ae6d46dea15501e98f94',
  cockpit:'63b0a5dece642670e8acf4a3e5643614dd3f5ce9cb0769d0de1b9f9006b6f13a',
  previousExterior:{
    file:'audi-bp-engine-cover-study/audi-r26-bp-engine-cover-pilot.glb',
    sha256:'e17d36023f97f064a533a4814386fa75938e0f3c722b1f57876116a85d34c93c',
  },
  previousCockpit:{
    file:'audi-r26-cockpit-study/audi-r26-cockpit.glb',
    sha256:'7e45bc85a4ce9372171ad3d21546f4c138ce9bab9e08421d8997f50031905d45',
  },
};

const nose = {
  exterior:'fb155527e34b049a6445d143152100bc3454606ce4f16f442102c6a6637a5e08',
  cockpit:'13504d4bde4c3d9f3a1589a539a227ff7720c5deba3b4d69e3eb8e4393449290',
  atlas:'7324a699f9dab8971ffbdf96e68bc0f947187be4d536a963319522d69e1a026b',
  exteriorFile:'audi-r26-melbourne-front-wing-study/r26-melbourne-front-wing-exterior.glb',
  cockpitFile:'audi-r26-melbourne-front-wing-study/r26-melbourne-front-wing-cockpit.glb',
};

const rear = {
  exterior:'7453feab681bfc2d97be118e75ef1a27c688c6cf716726fb798ce45b6a97b317',
  cockpit:nose.cockpit,
  previousExterior:{
    file:'audi-r26-melbourne-nose-study/r26-melbourne-nose-exterior.glb',
    sha256:nose.exterior,
  },
};

const roadWheels = {
  exterior:'e1f05349b220d7bf6a27ee47ab70363c9780385ed701ae6ff09ca2f04c3417ae',
  cockpit:nose.cockpit,
  previousExterior:{
    file:'audi-r26-melbourne-rear-wing-study/r26-melbourne-rear-wing-exterior.glb',
    sha256:rear.exterior,
  },
};

const flanks = {
  exterior:'ff04e7fa1e811e2c32e58a743958b16cbe1ee2d9e50afbbfe20945a2e1f858b8',
  cockpit:'d6b48cc05d6d237a200e2a8a59ad2e2ca76986b4f6a14e5e24a0506069eea958',
  atlas:'5ff336caee289468068af71704fe7d3beea8cfa2938d7a1bf8248297946a44c0',
  previousExterior:{
    file:'audi-r26-melbourne-road-wheel-study/r26-melbourne-road-wheels-exterior.glb',
    sha256:roadWheels.exterior,
  },
  previousCockpit:{
    file:'audi-r26-melbourne-nose-study/r26-melbourne-nose-cockpit.glb',
    sha256:nose.cockpit,
  },
};

const profile = {
  eye:[0,.913,0],look:[5,.402,0],fov:61,wheelHub:[.52,.758,0],rakeZ:-.28,rigDelta:[0,0,0],
  presentation:'r26-articulated-v1',forwardContext:'r26-source-front-v1',
};

const cockpitFinish = {
  exterior:flanks.exterior,
  cockpit:'35bb8275f72da9d2d1669fc876ae8f68a1f8955121f3152dce6ba7a35df37ae0',
  previousCockpit:{
    file:'audi-r26-melbourne-flank-study/r26-melbourne-flanks-cockpit.glb',
    sha256:flanks.cockpit,
  },
};

const outerHalo = {
  exterior:'6b7cdf3ee046f8dd0f70d6af1ff5bdd605305e5e9338e5439d45e7bd32316024',
  cockpit:'4c5c6a5c7038fbfb34a2f20b2cee2eadb7851d37eb98cfa289f09c14c7135094',
  bodyAtlas:'fee140026849e4fe49ad740e76a0d7a5857244d5c2fc73359a01d04a7776d080',
  artAtlas:'2dc3d4488d66b6535f3914f09c712246deef488887cce777321836d9ce3e8d17',
  coamingAtlas:'25f4b40a2307dd95740cd517007a03b65bda56935dd8d970a2fae0d03ce2e432',
  previousExterior:{
    file:'audi-r26-melbourne-flank-study/r26-melbourne-flanks-exterior.glb',
    sha256:flanks.exterior,
  },
  previousCockpit:{
    file:'audi-r26-melbourne-cockpit-finish-study/r26-melbourne-cockpit-finish.glb',
    sha256:cockpitFinish.cockpit,
  },
};

export function reviewedAudiFrontAero(manifest) {
  const car=manifest?.cars?.audi, fit=car?.fittedCockpit;
  const hasOuter=car?.sha256===outerHalo.exterior||fit?.part?.sha256===outerHalo.cockpit;
  const hasFinish=hasOuter||fit?.part?.sha256===cockpitFinish.cockpit;
  const hasFlanks=hasFinish||car?.sha256===flanks.exterior||fit?.part?.sha256===flanks.cockpit;
  const hasRoadWheels=hasFlanks||car?.sha256===roadWheels.exterior;
  const hasRear=hasRoadWheels||car?.sha256===rear.exterior;
  const painted=hasRear||car?.sha256===nose.exterior||fit?.part?.sha256===nose.cockpit;
  const active=hasOuter?outerHalo:hasFinish?cockpitFinish:hasFlanks?flanks:hasRoadWheels?roadWheels:hasRear?rear:painted?nose:approved;
  if(car?.sha256!==active.exterior&&fit?.part?.sha256!==active.cockpit)return null;
  const pairRequired='Both reviewed Audi front aero models are required';
  assert.equal(car.sha256,active.exterior,pairRequired);
  assert.equal(fit?.part?.sha256,active.cockpit,pairRequired);
  const {part,exteriorSha256,...retained}=fit;
  assert.equal(exteriorSha256,active.exterior,'Audi cockpit must bind the reviewed exterior');
  assert.deepEqual(retained,profile,'Audi front aero must preserve the cockpit presentation');
  const inputs=[approved.previousExterior,approved.previousCockpit];
  if(painted)inputs.push({file:nose.exteriorFile,sha256:approved.exterior},{file:nose.cockpitFile,sha256:approved.cockpit});
  if(hasRear)inputs.push(rear.previousExterior);
  if(hasRoadWheels)inputs.push(roadWheels.previousExterior);
  if(hasFlanks)inputs.push(flanks.previousExterior,flanks.previousCockpit);
  if(hasFinish)inputs.push(cockpitFinish.previousCockpit);
  if(hasOuter)inputs.push(outerHalo.previousExterior,outerHalo.previousCockpit);
  for(const {file,sha256} of inputs) {
    assert(car.localDerivative?.inputs?.some(input=>input.file==='assets/f1-2026/'+file&&input.sha256===sha256),
      'Audi front aero must pin both previous installed models');
  }
  return {...approved,active,nose:painted?nose:null,rear:hasRear?rear:null,roadWheels:hasRoadWheels?roadWheels:null,
    flanks:hasFlanks?flanks:null,cockpitFinish:hasFinish?cockpitFinish:null,outerHalo:hasOuter?outerHalo:null};
}
