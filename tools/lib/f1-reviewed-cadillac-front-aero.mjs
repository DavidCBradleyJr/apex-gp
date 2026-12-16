import assert from 'node:assert/strict';

const approved={
  exterior:'9cee774f28d04e36155b2d13078f0ca2d217d3ec77d0ca9e49cfb5a05cc664b2',
  cockpit:'45be10e8f4a895addd69155d1ee3cb403bba57c287fb1f2c6d6f9d5bfa1129cd',
  previousExterior:{
    file:'cadillac-rear-wing-study/cadillac-mac26-bahrain-rear-wing.glb',
    sha256:'23f20bc59e7d1afa6ba7e1553815d63ee44bb99c9e04eb3df5b4f97d277a1441',
  },
  previousCockpit:{
    file:'cadillac-mac26-cockpit-study/cadillac-mac26-cockpit.glb',
    sha256:'964b3d59ab16e6fad94296d1cb7c1ab28ff893a63da436bde7a6a453783a4e06',
  },
};

const nose={
  exterior:'5f79787fddb9ed0110699456c403aa269a2057972eb96d1422639877559ff33b',
  cockpit:'412e2a16c308e8d07f628fab183f4fa6c895a91053d423103f3cad92b18aa45e',
  atlas:'41ba87deb885dbf5e0df467f42475e41aa1f23b46589ed8c3821ac57fbfcd099',
  exteriorFile:'cadillac-mac26-melbourne-front-wing-study/mac26-melbourne-front-wing-exterior.glb',
  cockpitFile:'cadillac-mac26-melbourne-front-wing-study/mac26-melbourne-front-wing-cockpit.glb',
};

const roadWheels={
  exterior:'00c462d3c3e92c3d4b0abf1598afe37fdc27309d0c7cd4fcf293e5858f04061a',
  cockpit:nose.cockpit,
  previousExterior:'cadillac-mac26-melbourne-nose-study/mac26-melbourne-nose-exterior.glb',
};

const flanks={
  exterior:'c2c1bbc618cd4f5555cbbcdd865f352e43281104ea420769b1a67052f1e32a78',
  cockpit:'061e75c150c0b7ea40258e7eaf8950fdcff7b46b260eecdde44b3f5af39d1b67',
  bodyAtlas:'8a90b0b3af7c1c41f7fc58f33a0e60d0b25119afae712bece3609f00fc9d79b2',
  artAtlas:'8b9a0315634d7ae363d2d19bc2164a809ccdd0ab8d696e3403967b12e56e44e1',
  previousExterior:{
    file:'cadillac-mac26-melbourne-road-wheel-study/mac26-melbourne-road-wheels-exterior.glb',
    sha256:roadWheels.exterior,
  },
  previousCockpit:{
    file:'cadillac-mac26-melbourne-nose-study/mac26-melbourne-nose-cockpit.glb',
    sha256:nose.cockpit,
  },
};

const rightSide={
  exterior:'433733e7cb462d4a131aa64b69400119bff117b3eccd65000da7220d9f2fdd8e',
  cockpit:flanks.cockpit,
  atlas:'86906fdb2a584e22a3c74703a745e20bc922b8a87cb6b0750ab2eb53692adb0a',
  previousExterior:{
    file:'cadillac-mac26-melbourne-flank-study/mac26-melbourne-flanks-exterior.glb',
    sha256:flanks.exterior,
  },
};

const cockpitFinish={
  exterior:rightSide.exterior,
  cockpit:'b6a2f9c7af9af9e782f2b5571e551b07b451adb1babb26bb63220971bdf32ee3',
  atlas:'403c403654b528c00479d673bd4101b874b979bb9dd1048ec24829324a7592a2',
  previousCockpit:{
    file:'cadillac-mac26-melbourne-flank-study/mac26-melbourne-flanks-cockpit.glb',
    sha256:flanks.cockpit,
  },
};

const wheelFinish={
  exterior:rightSide.exterior,
  cockpit:'d5ec9b953c0adf7b96b8ba7128c17a708dd28047230ec154de5a245624275381',
  shiftLampCount:16,
  atlases:[
    '2a1cab1ed3248b63f49543d31460dd7e35867b95a361d1676b4a9cfccf42f25e',
    '632399d51d144ae4d4e297a975d50d33db3df0873a00f8fb586cc0a482bd981f',
    '92873b102a147db8004c7810a657f8f6eb042fdf344e5bf283f9a1bf6e3ba7bb',
  ],
  previousCockpit:{
    file:'cadillac-mac26-melbourne-cockpit-finish-study/mac26-melbourne-cockpit-finish.glb',
    sha256:cockpitFinish.cockpit,
  },
};

const profile={
  eye:[0,.912,0],look:[5,.411,0],fov:61,wheelHub:[.52,.758,0],rakeZ:-.28,rigDelta:[0,0,0],
  presentation:'mac26-articulated-v1',forwardContext:'mac26-source-front-v1',
};

export function reviewedCadillacFrontAero(manifest) {
  const car=manifest?.cars?.cadillac,fit=car?.fittedCockpit;
  const hasWheelFinish=fit?.part?.sha256===wheelFinish.cockpit;
  const hasCockpitFinish=hasWheelFinish||fit?.part?.sha256===cockpitFinish.cockpit;
  const hasRightSide=hasCockpitFinish||car?.sha256===rightSide.exterior;
  const hasFlanks=hasRightSide||car?.sha256===flanks.exterior||fit?.part?.sha256===flanks.cockpit;
  const hasRoadWheels=hasFlanks||car?.sha256===roadWheels.exterior;
  const painted=hasRoadWheels||car?.sha256===nose.exterior||fit?.part?.sha256===nose.cockpit;
  const active=hasWheelFinish?wheelFinish:hasCockpitFinish?cockpitFinish:hasRightSide?rightSide:hasFlanks?flanks:hasRoadWheels?roadWheels:painted?nose:approved;
  if(car?.sha256!==active.exterior&&fit?.part?.sha256!==active.cockpit)return null;
  assert.equal(car.sha256,active.exterior,'Both reviewed Cadillac front aero models are required');
  assert.equal(fit?.part?.sha256,active.cockpit,'Both reviewed Cadillac front aero models are required');
  const {part,exteriorSha256,shiftLampCount,...retained}=fit;
  assert.equal(exteriorSha256,active.exterior,'Cadillac cockpit must bind the reviewed exterior');
  assert.equal(shiftLampCount,active.shiftLampCount,'Cadillac cockpit shift-light count must match its reviewed model');
  assert.deepEqual(retained,profile,'Cadillac front aero must preserve the cockpit presentation');
  const inputs=[approved.previousExterior,approved.previousCockpit];
  if(painted)inputs.push({file:nose.exteriorFile,sha256:approved.exterior},{file:nose.cockpitFile,sha256:approved.cockpit});
  if(hasRoadWheels)inputs.push({file:roadWheels.previousExterior,sha256:nose.exterior});
  if(hasFlanks)inputs.push(flanks.previousExterior,flanks.previousCockpit);
  if(hasRightSide)inputs.push(rightSide.previousExterior);
  if(hasCockpitFinish)inputs.push(cockpitFinish.previousCockpit);
  if(hasWheelFinish)inputs.push(wheelFinish.previousCockpit);
  for(const {file,sha256} of inputs){
    assert(car.localDerivative?.inputs?.some(input=>input.file==='assets/f1-2026/'+file&&input.sha256===sha256),
      'Cadillac front aero must pin both previous installed models');
  }
  return {...approved,active,nose:painted?nose:null,roadWheels:hasRoadWheels?roadWheels:null,flanks:hasFlanks?flanks:null,
    rightSide:hasRightSide?rightSide:null,cockpitFinish:hasCockpitFinish?cockpitFinish:null,wheelFinish:hasWheelFinish?wheelFinish:null};
}
