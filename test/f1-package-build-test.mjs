// Package integrity regression: corruption and a present-but-invalid source ledger must fail closed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import crypto from 'node:crypto';
import {prepareF1Package,projectRoot} from '../tools/prepare-f1-package.mjs';
import {reviewedFerrariCowlPaint} from '../tools/lib/f1-reviewed-ferrari-cowl.mjs';
import {reviewedAstonFrontAero} from '../tools/lib/f1-reviewed-aston-front-aero.mjs';
import {reviewedCadillacFrontAero} from '../tools/lib/f1-reviewed-cadillac-front-aero.mjs';
import {reviewedAudiFrontAero} from '../tools/lib/f1-reviewed-audi-front-aero.mjs';
import {reviewedMclarenFrontAero} from '../tools/lib/f1-reviewed-mclaren-front-aero.mjs';
import {reviewedWilliamsFrontAero} from '../tools/lib/f1-williams-front-aero-scope.mjs';
import {povProfileSha256,reviewedFerrariLcdPolicy} from '../tools/lib/f1-reviewed-pov-profile.mjs';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const packageParts=car=>[car,...(car.pov?[car.pov.car,car.pov.driver]:[]),...(car.fittedCockpit?[car.fittedCockpit.part]:[])];
const root=fs.mkdtempSync(path.join(os.tmpdir(),'apex-f1-package-'));
try {
  const assets=path.join(root,'assets/f1-2026'),models=path.join(root,'vendor/f1-models');
  fs.mkdirSync(assets,{recursive:true});fs.mkdirSync(models,{recursive:true});
  const manifest=JSON.parse(fs.readFileSync(path.join(projectRoot,'assets/f1-2026/package-manifest.json')));
  fs.writeFileSync(path.join(assets,'package-manifest.json'),JSON.stringify(manifest));
  for(const file of fs.readdirSync(path.join(projectRoot,'vendor/f1-models')))fs.copyFileSync(path.join(projectRoot,'vendor/f1-models',file),path.join(models,file));
  // A reviewed local derivative is authoritative only with its artifact,
  // immutable baseline and recipe present in this isolated fixture as well.
  const copyRelative=relative=>{const target=path.join(root,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(projectRoot,relative),target);};
  for(const car of Object.values(manifest.cars))for(const part of packageParts(car))if(part.localDerivative) {
    const d=part.localDerivative;
    for(const file of [d.file,d.sourceFile])copyRelative(path.join('assets/f1-2026',file));
    copyRelative(d.recipe);
    for(const input of d.inputs||[])copyRelative(input.file);
  }
  const fits=Object.values(manifest.cars).flatMap(car=>car.fittedCockpit?[car.fittedCockpit]:[]);
  for(const fit of fits)for(const file of [fit.part.sourceFile,fit.sleeveRuleFile].filter(Boolean))copyRelative(path.join('assets/f1-2026',file));
  const first=prepareF1Package(root);assert.equal(first.files,13+fits.length);assert.match(first.source,/original source ledger unavailable/);
  const catalog=fs.readFileSync(path.join(root,'vendor/f1-cars.js'));
  const context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js?v=test-release'}}};
  vm.runInNewContext(catalog.toString(),context);
  for(const car of Object.values(context.window.APEX_TEAM_CARS))for(const part of packageParts(car)) {
    assert.equal(part.url,'http://127.0.0.1/vendor/f1-models/'+part.file+'?v='+part.sha256.slice(0,12),'Asset URL must version the exact model bytes');
  }
  prepareF1Package(root);assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Deterministic catalog');
  for(const fit of fits) {
    const rule=path.join(assets,fit.sleeveRuleFile||fit.part.sourceFile),bytes=fs.readFileSync(rule);
    try {
      fs.appendFileSync(rule,' ');
      assert.throws(()=>prepareF1Package(root),fit.sleeveRuleFile?/fitted cockpit rule hash/:/SHA-256 mismatch/);
      assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Failed cockpit package changed the catalog');
    } finally { fs.writeFileSync(rule,bytes); }
  }
  const baseline=Object.values(manifest.cars).find(car=>!car.localDerivative)??manifest.cars.mercedes;
  const file=baseline.localDerivative?path.join(assets,baseline.localDerivative.file):path.join(models,baseline.file);
  const data=fs.readFileSync(file),corrupt=Buffer.from(data);corrupt[corrupt.length-1]^=1;fs.writeFileSync(file,corrupt);
  assert.throws(()=>prepareF1Package(root),/SHA-256 mismatch/);assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Failure changed catalog');
  fs.writeFileSync(file,data);fs.writeFileSync(path.join(assets,'production.json'),'invalid JSON');
  assert.throws(()=>prepareF1Package(root),SyntaxError,'Invalid source ledger must not fall back');
  const teams=Object.entries(manifest.cars).map(([id,c])=>{
    const team={id,runtime_prototype:{file:'models/'+c.file,sha256:c.sha256,root_name:c.root,triangle_count:c.triangles,...(c.meshCount===undefined?{}:{meshCount:c.meshCount}),pivots:c.wheels.map((w,index)=>({index,pivot_game:w.position,diameter:w.radius*2,width:w.width}))}};
    if(c.pov){
      team.pov_runtime_trial={...c.pov,surfaces:'surfaces.json'};
      for(const kind of ['car','driver'])team.pov_runtime_trial[kind]={...c.pov[kind],file:'models/'+c.pov[kind].file,meshes:c.pov[kind].meshCount??(kind==='car'?7:5),...(kind==='driver'?{bones:238}:{})};
      fs.writeFileSync(path.join(assets,'surfaces.json'),JSON.stringify({...c.pov.surfaces,car_sha256:c.pov.car.sha256,driver_sha256:c.pov.driver.sha256}));
    }
    return team;
  });
  fs.cpSync(models,path.join(assets,'models'),{recursive:true});
  fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
  const source=prepareF1Package(root);assert.equal(source.source,'source ledger');
  assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Source and fallback catalog differ');
  const earlySources = {
    mercedes:'4f17c61768a26e1fe80a156b2a0a558362bf692fcf410452e6c0ef9624fcc2c6',
    haas:'bf2ed150a8221fb7e6ab7eb418800901cf8ddff08bea44171edac295a6fc5812',
    redbull:'10381235cb0613dc2150b2b85053cfb8023a19fc011f039b254ecd71f56dee53',
  };
  for(const [id,stockSha256] of Object.entries(earlySources)) {
    const derivative=manifest.cars[id].localDerivative;
    if(!derivative)continue;
    const team=teams.find(row=>row.id===id),runtime=team.runtime_prototype;
    const {sourceFile,sourceSha256,inputs=[]}=derivative;
    const original=inputs.find(input=>input.sha256===stockSha256);
    const sources=[{file:sourceFile,sha256:sourceSha256}];
    if(original) sources.push({file:path.relative('assets/f1-2026',original.file),sha256:original.sha256});
    for(const {file,sha256} of sources) {
      const bytes=fs.readFileSync(path.join(assets,file));
      assert.equal(hash(bytes),sha256);
      const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
      const triangle_count=doc.meshes.flatMap(mesh=>mesh.primitives).reduce((sum,p)=>sum+doc.accessors[p.indices].count/3,0);
      team.runtime_prototype={...runtime,file,sha256,triangle_count};
      delete team.runtime_prototype.meshCount;
      fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source,'source ledger');
      prepareF1Package(root,{check:true});
      assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Recovered '+id+' catalog differs');
    }
    team.runtime_prototype=runtime;
    fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
  }
  // A live reviewed wheel must also remain reproducible from a recovered
  // original-driver/before-profile ledger, not merely an already-reviewed one.
  const reviewed=manifest.cars.ferrari.pov.profileOverride;
  if(reviewed){
    const beforeBytes=fs.readFileSync(path.join(assets,reviewed.before.file));
    assert.equal(hash(beforeBytes),reviewed.before.sha256);
    const before=JSON.parse(beforeBytes);
    assert.equal(povProfileSha256(before),reviewedFerrariLcdPolicy.beforeProfileSha256);
    const derivative=manifest.cars.ferrari.pov.driver.localDerivative;
    const original=fs.readFileSync(path.join(assets,derivative.sourceFile));
    assert.equal(hash(original),reviewedFerrariLcdPolicy.sourceDriverSha256);
    const doc=JSON.parse(original.toString('utf8',20,20+original.readUInt32LE(12)));
    const trial=teams.find(t=>t.id==='ferrari').pov_runtime_trial;
    const {surfaces,...camera}=before;
    Object.assign(trial,camera);delete trial.profileOverride;
    trial.driver={file:derivative.sourceFile,sha256:derivative.sourceSha256,
      triangles:doc.meshes.reduce((n,m)=>n+m.primitives.reduce((n,p)=>n+doc.accessors[p.indices].count/3,0),0),
      meshes:doc.meshes.length,bones:doc.skins.reduce((n,s)=>n+s.joints.length,0)};
    assert.equal(trial.driver.meshes,5);assert.equal(trial.driver.bones,238);
    fs.writeFileSync(path.join(assets,'surfaces.json'),JSON.stringify({...surfaces,car_sha256:trial.car.sha256,driver_sha256:trial.driver.sha256}));
    fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
    assert.equal(prepareF1Package(root).source,'source ledger');prepareF1Package(root,{check:true});
    assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Recovered original driver/profile and reviewed ledger catalogs differ');
  }
  // The two fixed McLaren successors must accept validated historical ledgers,
  // including default mesh metadata for the eight-mesh 84fe intermediate.
  const mclarenFrontHash='84fe3458c1982882c1eaf19b742f4dbbeb293d6480ab6f182ad53f8063bd43ba';
  const mclarenArtHash='50cdd1c7872fb4110ac66737522f4a287872f6ef296b1b851dc211e0e90227c2';
  const mclarenAero=reviewedMclarenFrontAero(manifest);
  const mclarenWheelsReviewed=!!mclarenAero||manifest.cars.mclaren.sha256==='39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a';
  const mclarenArtworkReviewed=manifest.cars.mclaren.sha256===mclarenArtHash;
  const mclarenReviewed=manifest.cars.mclaren.sha256===mclarenFrontHash||mclarenArtworkReviewed||mclarenWheelsReviewed;
  if(mclarenReviewed){
    const originalHash='71ece7a7ac54dc51a78351a8a125e0056421072b094e6b4e61980620d97147e3';
    const intermediateHash='cc360e4eabb18eb15a30ad115f70c190eb4c66dcc3a9c41484ccdebe4600ebb8';
    const derivative=manifest.cars.mclaren.localDerivative;
    assert.equal(derivative.sourceSha256,mclarenWheelsReviewed?mclarenArtHash:mclarenArtworkReviewed?mclarenFrontHash:intermediateHash);
    const originals=derivative.inputs.filter(p=>p.sha256===originalHash&&p.file.endsWith('.glb'));
    assert.equal(originals.length,1,'Exactly one pinned original material-source GLB');
    const prefix='assets/f1-2026/';assert(originals[0].file.startsWith(prefix));
    const fixedInput=sha256=>{
      const matches=derivative.inputs.filter(p=>p.sha256===sha256&&p.file.endsWith('.glb'));
      assert(matches.length>0,'Pinned fixed intermediate GLB required: '+sha256);
      assert(matches[0].file.startsWith(prefix));return matches[0].file.slice(prefix.length);
    };
    const cases=[{name:'original material source',file:originals[0].file.slice(prefix.length),sha256:originalHash,meshes:5,triangles:46198},
      {name:'v3 intermediate',file:(mclarenArtworkReviewed||mclarenWheelsReviewed)?fixedInput(intermediateHash):derivative.sourceFile,sha256:intermediateHash,meshes:5,triangles:46198}];
    if(mclarenArtworkReviewed||mclarenWheelsReviewed){
      // This explicit input is required for legacy mesh-count inference, even
      // though the same 84fe file is also the image-only derivative baseline.
      fixedInput(mclarenFrontHash);
      cases.push({name:'front-sensor intermediate',file:mclarenWheelsReviewed?fixedInput(mclarenFrontHash):derivative.sourceFile,sha256:mclarenFrontHash,meshes:8,triangles:47442});
    }
    if(mclarenWheelsReviewed)for(const [name,sha256,meshes,triangles]of[
      ['artwork50',mclarenArtHash,8,47442],
      ['complete wheels','d4a8b21a0c4130dcc5d9e50b6b46fe67eac362a866d0cf2188642eb2428c1dec',8,74368],
      ['corner cleanup','10765494ef0b9a375463a2b4154c2761f6da3467394f360701a7e361508733e9',10,78135],
      ['coherent junction','dd9dfbe40cd8240fa776da212bbbd80c036743900c14f396c04d536d3988264c',13,78351]
    ])cases.push({name,file:fixedInput(sha256),sha256,meshes,triangles});
    if(mclarenAero) {
      const {sha256,meshCount:meshes,triangles}=mclarenAero.previousExterior;
      cases.push({name:'previous complete wheels',file:fixedInput(sha256),sha256,meshes,triangles});
    }
    const team=teams.find(t=>t.id==='mclaren'),runtime=structuredClone(team.runtime_prototype);
    for(const sourceCase of cases){
      const bytes=fs.readFileSync(path.join(assets,sourceCase.file));assert.equal(hash(bytes),sourceCase.sha256);
      const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
      const triangles=doc.meshes.reduce((n,m)=>n+m.primitives.reduce((s,p)=>s+doc.accessors[p.indices].count/3,0),0);
      assert.equal(doc.meshes.length,sourceCase.meshes);assert.equal(triangles,sourceCase.triangles);
      team.runtime_prototype={...runtime,file:sourceCase.file,sha256:sourceCase.sha256,triangle_count:triangles};
      // Do not inherit the current declaration: exercise the old five-mesh
      // default and the pinned-input eight-mesh inference separately.
      delete team.runtime_prototype.meshCount;
      fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source,'source ledger');prepareF1Package(root,{check:true});
      assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Recovered McLaren '+sourceCase.name+' catalog differs');
    }
    team.runtime_prototype=runtime;
    fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
    if(mclarenAero) {
      const manifestFile=path.join(assets,'package-manifest.json'),exactManifest=fs.readFileSync(manifestFile);
      try {
        for(const kind of ['exterior','cockpit','source']) {
          const modified=structuredClone(manifest), car=modified.cars.mclaren;
          if(kind==='exterior')car.sha256=mclarenAero.previousExterior.sha256;
          if(kind==='cockpit')car.fittedCockpit.part.sha256=mclarenAero.previousCockpit.sha256;
          if(kind==='source')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==mclarenAero.previousCockpit.sha256);
          fs.writeFileSync(manifestFile,JSON.stringify(modified));
          assert.throws(()=>prepareF1Package(root),/Both reviewed McLaren|pin both previous installed models/);
          assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))));
        }
      } finally {fs.writeFileSync(manifestFile,exactManifest);}
    }
  }
  const ferrariCowl = reviewedFerrariCowlPaint(manifest);
  if (ferrariCowl) {
    const team=teams.find(row=>row.id==='ferrari'),trial=team.pov_runtime_trial;
    const exterior=team.runtime_prototype,car=trial.car;
    const surfacesPath=path.join(assets,trial.surfaces),surfaces=JSON.parse(fs.readFileSync(surfacesPath));
    const ferrari=manifest.cars.ferrari;
    function route(file,sha256) {
      const bytes=fs.readFileSync(path.join(assets,file));
      assert.equal(hash(bytes),sha256);
      const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
      const triangles=doc.meshes.reduce((n,mesh)=>n+mesh.primitives.reduce((m,p)=>m+doc.accessors[p.indices].count/3,0),0);
      return {file,sha256,meshes:doc.meshes.length,triangles};
    }
    const pinned=[ferrari.localDerivative,ferrari.pov.car.localDerivative];
    const specs=[ferrariCowl.exterior,ferrariCowl.pov];
    const routes = [
      specs.map((_,i)=>route(pinned[i].sourceFile,pinned[i].sourceSha256)),
      specs.map(spec=>route(spec.previousFile,spec.previousHash)),
    ];
    if (ferrariCowl.exterior.frontWing) routes.push(specs.map(spec=>route(spec.frontWing.paintedFile,spec.hash)));
    if (ferrariCowl.exterior.roadWheels) routes.push(specs.map(spec=>route(spec.roadWheels.wingFile,spec.frontWing.hash)));
    if (ferrariCowl.exterior.frontSuspension) routes.push(specs.map(spec=>route(spec.frontSuspension.wheelFile,spec.roadWheels.hash)));
    if (ferrariCowl.exterior.rearWing) routes.push(specs.map(spec=>route(spec.rearWing.suspensionFile,spec.frontSuspension.hash)));
    if (ferrariCowl.exterior.flanks) routes.push(specs.map(spec=>route(spec.flanks.rearFile,spec.rearWing.hash)));
    if (ferrariCowl.exterior.cover) routes.push(specs.map(spec=>route(spec.cover.flankFile,spec.flanks.hash)));
    for (const pair of routes) {
      const [body,pov]=pair;
      team.runtime_prototype={...exterior,file:body.file,sha256:body.sha256,triangle_count:body.triangles};
      delete team.runtime_prototype.meshCount;
      trial.car=pov;
      fs.writeFileSync(surfacesPath,JSON.stringify({...surfaces,car_sha256:pov.sha256}));
      fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source,'source ledger');
      prepareF1Package(root,{check:true});
      assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Recovered paired Ferrari catalog differs');
    }
    team.runtime_prototype=exterior;
    trial.car=car;
    fs.writeFileSync(surfacesPath,JSON.stringify(surfaces));
    fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
    const manifestFile=path.join(assets,'package-manifest.json'),originalManifest=fs.readFileSync(manifestFile);
    try {
      const corruptions=['exterior','pov','missing-source'];
      if (ferrariCowl.pov.frontWing) corruptions.push('missing-painted');
      if (ferrariCowl.pov.roadWheels) corruptions.push('missing-wing');
      if (ferrariCowl.pov.frontSuspension) corruptions.push('missing-wheels');
      if (ferrariCowl.pov.rearWing) corruptions.push('missing-suspension');
      if (ferrariCowl.pov.flanks) corruptions.push('missing-rear');
      if (ferrariCowl.pov.cover) corruptions.push('missing-flanks');
      for(const type of corruptions) {
        const rejected=structuredClone(manifest),f=rejected.cars.ferrari;
        if(type==='exterior')f.sha256=ferrariCowl.exterior.flanks?.hash??ferrariCowl.exterior.rearWing?.hash??ferrariCowl.exterior.frontSuspension?.hash??ferrariCowl.exterior.roadWheels?.hash??ferrariCowl.exterior.frontWing?.hash??ferrariCowl.exterior.previousHash;
        if(type==='pov')f.pov.car.sha256=ferrariCowl.pov.flanks?.hash??ferrariCowl.pov.rearWing?.hash??ferrariCowl.pov.frontSuspension?.hash??ferrariCowl.pov.roadWheels?.hash??ferrariCowl.pov.frontWing?.hash??ferrariCowl.pov.previousHash;
        if(type==='missing-source')f.pov.car.localDerivative.inputs=f.pov.car.localDerivative.inputs
          .filter(input=>input.sha256!==ferrariCowl.pov.previousHash);
        if(type==='missing-painted')f.pov.car.localDerivative.inputs=f.pov.car.localDerivative.inputs
          .filter(input=>input.sha256!==ferrariCowl.pov.hash);
        if(type==='missing-wing')f.pov.car.localDerivative.inputs=f.pov.car.localDerivative.inputs
          .filter(input=>input.sha256!==ferrariCowl.pov.frontWing.hash);
        if(type==='missing-wheels')f.pov.car.localDerivative.inputs=f.pov.car.localDerivative.inputs
          .filter(input=>input.sha256!==ferrariCowl.pov.roadWheels.hash);
        if(type==='missing-suspension')f.pov.car.localDerivative.inputs=f.pov.car.localDerivative.inputs
          .filter(input=>input.sha256!==ferrariCowl.pov.frontSuspension.hash);
        if(type==='missing-rear')f.pov.car.localDerivative.inputs=f.pov.car.localDerivative.inputs
          .filter(input=>input.sha256!==ferrariCowl.pov.rearWing.hash);
        if(type==='missing-flanks')f.pov.car.localDerivative.inputs=f.pov.car.localDerivative.inputs
          .filter(input=>input.sha256!==ferrariCowl.pov.flanks.hash);
        fs.writeFileSync(manifestFile,JSON.stringify(rejected));
        assert.throws(()=>prepareF1Package(root),/Both reviewed Ferrari|pin (?:its|their) previously installed (?:(?:painted|aero|wheel|suspension|rear wing|flank) )?source/);
        assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Rejected cowl pair changed the installed catalog');
      }
    } finally { fs.writeFileSync(manifestFile,originalManifest); }
  }
  const racingBulls = manifest.cars.racingbulls;
  const tyreUpdate = 'e8e793777a0cfe85d37a6bbd702583ba1a6cddaa050d849a387dc2cd9f1b1258';
  if (racingBulls.sha256 === tyreUpdate) {
    const team = teams.find(row => row.id === 'racingbulls');
    const current = team.runtime_prototype;
    const derivative = racingBulls.localDerivative;
    const original = derivative.inputs.find(input => input.file.endsWith('/vcarb03-before-c4b236.glb'));
    assert(original);
    const sources = [
      [derivative.sourceFile, derivative.sourceSha256],
      [path.relative(assets, path.join(root, original.file)), original.sha256],
    ];
    assert.deepEqual(sources.map(([,sha]) => sha.slice(0,6)), ['c09e4d','c4b236']);
    for (const [file,sha256] of sources) {
      const bytes = fs.readFileSync(path.join(assets,file));
      assert.equal(hash(bytes),sha256);
      const doc = JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
      assert.equal(doc.meshes.length,5);
      assert.equal(doc.meshes.flatMap(mesh=>mesh.primitives).length,5);
      team.runtime_prototype = {...current,file,sha256};
      delete team.runtime_prototype.meshCount;
      fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source,'source ledger');
      prepareF1Package(root,{check:true});
      assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Recovered VCARB 03 catalog differs: '+sha256);
    }
    team.runtime_prototype = current;
  }
  const cadillac = manifest.cars.cadillac;
  const priorCadillac = '2c5e8eb3c6224d04cf0e88d3e439eba1c96a9265a53ee37c175ea9e637b46732';
  const reviewedCadillacNose = '4e62f5383ea4f485f0dd1fd2780f69fed0bc928f173a16514e635cb47424b0c8';
  const originalCadillac = '9c619b0eb2a65a6e7dcc48da509f687e28b9f3f2033ecace4398964a9da833a5';
  const reviewedCadillacWing = '23f20bc59e7d1afa6ba7e1553815d63ee44bb99c9e04eb3df5b4f97d277a1441';
  const cadillacAero = reviewedCadillacFrontAero(manifest);
  if (cadillacAero || [priorCadillac, reviewedCadillacNose, reviewedCadillacWing].includes(cadillac.sha256)) {
    const derivative = cadillac.localDerivative;
    const team = teams.find(entry => entry.id === 'cadillac');
    const current = structuredClone(team.runtime_prototype);
    const routes = [[originalCadillac, 5, 49968]];
    if (cadillac.sha256 !== priorCadillac) routes.push([priorCadillac, 7, 50850]);
    if (cadillacAero || cadillac.sha256 === reviewedCadillacWing) routes.push([reviewedCadillacNose, 8, 50982]);
    if (cadillacAero) {
      routes.push([reviewedCadillacWing, 21, 57786]);
      if(cadillacAero.nose)routes.push([cadillacAero.exterior,50,65199]);
      if(cadillacAero.roadWheels)routes.push([cadillacAero.nose.exterior,51,65349]);
      if(cadillacAero.flanks)routes.push([cadillacAero.flanks.previousExterior.sha256,51,88449]);
      if(cadillacAero.rightSide)routes.push([cadillacAero.rightSide.previousExterior.sha256,52,90009]);
      const halfPair=structuredClone(manifest);
      halfPair.cars.cadillac.fittedCockpit.part.sha256=cadillacAero.nose?cadillacAero.cockpit:cadillacAero.previousCockpit.sha256;
      assert.throws(()=>reviewedCadillacFrontAero(halfPair),/Both reviewed Cadillac front aero models/);
      if(cadillacAero.flanks){
        const mismatched=structuredClone(manifest);
        mismatched.cars.cadillac.sha256=cadillacAero.flanks.previousExterior.sha256;
        assert.throws(()=>reviewedCadillacFrontAero(mismatched),/Both reviewed Cadillac front aero models/);
        mismatched.cars.cadillac.sha256=cadillac.sha256;
        mismatched.cars.cadillac.fittedCockpit.exteriorSha256=cadillacAero.flanks.previousExterior.sha256;
        assert.throws(()=>reviewedCadillacFrontAero(mismatched),/bind the reviewed exterior/);
        mismatched.cars.cadillac.fittedCockpit.exteriorSha256=cadillac.sha256;
        mismatched.cars.cadillac.localDerivative.inputs=mismatched.cars.cadillac.localDerivative.inputs
          .filter(input=>input.sha256!==cadillacAero.flanks.previousCockpit.sha256);
        assert.throws(()=>reviewedCadillacFrontAero(mismatched),/pin both previous installed models/);
      }
      if(cadillacAero.rightSide){
        const missing=structuredClone(manifest);
        missing.cars.cadillac.localDerivative.inputs=missing.cars.cadillac.localDerivative.inputs
          .filter(input=>input.sha256!==cadillacAero.rightSide.previousExterior.sha256);
        assert.throws(()=>reviewedCadillacFrontAero(missing),/pin both previous installed models/);
      }
      if(cadillacAero.cockpitFinish){
        const missing=structuredClone(manifest);
        missing.cars.cadillac.localDerivative.inputs=missing.cars.cadillac.localDerivative.inputs
          .filter(input=>input.sha256!==cadillacAero.cockpitFinish.previousCockpit.sha256);
        assert.throws(()=>reviewedCadillacFrontAero(missing),/pin both previous installed models/);
      }
      if(cadillacAero.wheelFinish){
        const missing=structuredClone(manifest);
        missing.cars.cadillac.fittedCockpit.shiftLampCount=15;
        assert.throws(()=>reviewedCadillacFrontAero(missing),/shift-light count/);
        missing.cars.cadillac.fittedCockpit.shiftLampCount=16;
        missing.cars.cadillac.localDerivative.inputs=missing.cars.cadillac.localDerivative.inputs
          .filter(input=>input.sha256!==cadillacAero.wheelFinish.previousCockpit.sha256);
        assert.throws(()=>reviewedCadillacFrontAero(missing),/pin both previous installed models/);
      }
    }
    for (const [sha256, meshCount, triangleCount] of routes) {
      const modelPath = sha256 === derivative.sourceSha256 ? derivative.sourceFile
        : path.relative(assets, path.join(root, derivative.inputs.find(input => input.sha256 === sha256 && input.file.endsWith('.glb')).file));
      const bytes = fs.readFileSync(path.join(assets, modelPath));
      assert.equal(hash(bytes), sha256);
      const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
      assert.equal(doc.meshes.length, meshCount);
      team.runtime_prototype = {...current, file: modelPath, sha256, triangle_count: triangleCount};
      delete team.runtime_prototype.meshCount;
      fs.writeFileSync(path.join(assets, 'production.json'), JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source, 'source ledger');
      prepareF1Package(root, {check: true});
      assert(catalog.equals(fs.readFileSync(path.join(root, 'vendor/f1-cars.js'))), 'Recovered Cadillac catalog differs: ' + sha256);
    }
    team.runtime_prototype = current;
  }
  const aston = manifest.cars.aston;
  const astonAero = reviewedAstonFrontAero(manifest);
  const astonSidepods = 'd7fb469d2a4a0354e02bfa314654e40f900a05e47ba8f87f32e3e0da45222c83';
  const astonWing = 'c3b5ed4a3b1c5b98e5ae9268a04c18f2529decfe13784d7b3867a55b9cf79533';
  const astonOriginal = 'b8d3e523eac78ba2fb7ea1bc3c6220ae95ecf4efa9b6c86857860a85e4a888d4';
  if ([astonSidepods,astonWing].includes(aston.sha256)) {
    const derivative = aston.localDerivative;
    const team = teams.find(entry => entry.id === 'aston');
    const runtime = team.runtime_prototype;
    const originals = aston.sha256===astonWing ? [astonSidepods,astonOriginal] : [astonOriginal];
    for (const sha256 of originals) {
      const file = sha256===derivative.sourceSha256 ? derivative.sourceFile
        : derivative.inputs.find(input=>input.sha256===sha256 && input.file.endsWith('.glb'))?.file.replace(/^assets\/f1-2026\//,'');
      assert(file, 'Missing original Aston model ' + sha256);
      team.runtime_prototype = {...runtime, file, sha256, triangle_count:50340};
      delete team.runtime_prototype.meshCount;
      fs.writeFileSync(path.join(assets, 'production.json'), JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source, 'source ledger');
      prepareF1Package(root, {check: true});
      assert(catalog.equals(fs.readFileSync(path.join(root, 'vendor/f1-cars.js'))), 'Recovered Aston catalog differs: '+sha256);
    }
    team.runtime_prototype = runtime;
  }
  if(astonAero) {
    const team=teams.find(row=>row.id==='aston'), runtime=team.runtime_prototype;
    const manifestFile=path.join(assets,'package-manifest.json'), exactManifest=fs.readFileSync(manifestFile);
    try {
      const predecessor=astonAero.previousExterior;
      const replays=[predecessor,{file:aston.localDerivative.sourceFile,sha256:aston.localDerivative.sourceSha256}];
      if(astonAero.rear)replays.push(astonAero.rear.previousExterior);
      const finish=astonAero.rear?.finish;
      if(finish)replays.push(finish.previousExterior);
      const nose=finish?.nose;
      if(nose)replays.push(nose.previousExterior);
      const wheels=nose?.wheels;
      if(wheels)replays.push(wheels.previousExterior);
      for(const model of replays) {
        const bytes=fs.readFileSync(path.join(assets,model.file));
        const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
        const triangleCount=doc.meshes.flatMap(mesh=>mesh.primitives).reduce((n,p)=>n+doc.accessors[p.indices].count/3,0);
        team.runtime_prototype={...runtime,file:model.file,sha256:model.sha256,triangle_count:triangleCount};
        delete team.runtime_prototype.meshCount;
        fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
        assert.equal(prepareF1Package(root).source,'source ledger');
        prepareF1Package(root,{check:true});
        assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Recovered Aston front aero catalog differs');
      }
      const rejected=['exterior','cockpit','source','camera'];
      if(astonAero.rear)rejected.push('rearSource','rearBinding');
      if(finish)rejected.push('finishExterior','finishCockpit');
      if(nose)rejected.push('noseExterior','noseCockpit');
      if(wheels)rejected.push('wheelSource');
      for(const kind of rejected) {
        const modified=structuredClone(manifest), car=modified.cars.aston;
        if(kind==='exterior')car.sha256=predecessor.sha256;
        if(kind==='cockpit')car.fittedCockpit.part.sha256=astonAero.previousCockpit.sha256;
        if(kind==='source')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==astonAero.previousCockpit.sha256);
        if(kind==='camera')car.fittedCockpit.fov=55;
        if(kind==='rearSource')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==astonAero.rear.previousExterior.sha256);
        if(kind==='rearBinding')car.fittedCockpit.exteriorSha256=astonAero.rear.previousExterior.sha256;
        if(kind==='finishExterior')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==finish.previousExterior.sha256);
        if(kind==='finishCockpit')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==finish.previousCockpit.sha256);
        if(kind==='noseExterior')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==nose.previousExterior.sha256);
        if(kind==='noseCockpit')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==nose.previousCockpit.sha256);
        if(kind==='wheelSource')car.localDerivative.inputs=car.localDerivative.inputs.filter(input=>input.sha256!==wheels.previousExterior.sha256);
        fs.writeFileSync(manifestFile,JSON.stringify(modified));
        assert.throws(()=>prepareF1Package(root),/Both reviewed Aston Martin|pin both previous installed models|preserve the cockpit presentation|must pin the installed front aero|must bind the reviewed rear exterior|must pin both reviewed finish sources|must pin both reviewed nose sources|must pin the Aston Martin nose exterior/);
        assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))));
      }
    } finally {
      fs.writeFileSync(manifestFile,exactManifest);
      team.runtime_prototype=runtime;
      fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
    }
  }
  const williams = manifest.cars.williams;
  const williamsFlanks = '55e420e00b0bfabe1807a1122b93a0d9eb9868814d90a6047158c3e24d59ffeb';
  const williamsAero = reviewedWilliamsFrontAero(manifest);
  if (williamsAero || williams.sha256 === williamsFlanks) {
    const derivative = williams.localDerivative;
    const team = teams.find(entry => entry.id === 'williams');
    const runtime = team.runtime_prototype;
    assert.equal(derivative.sourceSha256, 'c120d76e126ccae72dd22b1c0ecb1bc33834a3cda7331bef7838ca233376324f');
    const sourceVersions = [{file:derivative.sourceFile,sha256:derivative.sourceSha256}];
    if (williamsAero) sourceVersions.push(williamsAero.prior.exterior);
    for (const old of sourceVersions) {
      team.runtime_prototype = {...runtime, ...old, triangle_count:47544};
      delete team.runtime_prototype.meshCount;
      fs.writeFileSync(path.join(assets, 'production.json'), JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source, 'source ledger');
      prepareF1Package(root, {check: true});
      assert(catalog.equals(fs.readFileSync(path.join(root, 'vendor/f1-cars.js'))), 'Recovered Williams catalog differs');
    }
    team.runtime_prototype = runtime;
    if (williamsAero) {
      const file = path.join(assets, 'package-manifest.json');
      const original = fs.readFileSync(file);
      try {
        for (const kind of ['cockpit','exterior']) {
          const mixed = JSON.parse(original);
          const car = mixed.cars.williams;
          const part = kind === 'cockpit' ? car.fittedCockpit.part : car;
          part.sha256 = williamsAero.prior[kind].sha256;
          fs.writeFileSync(file, JSON.stringify(mixed));
          assert.throws(() => prepareF1Package(root), /Williams requires the reviewed exterior and cockpit pair/);
          assert(catalog.equals(fs.readFileSync(path.join(root, 'vendor/f1-cars.js'))));
        }
      } finally {
        fs.writeFileSync(file, original);
      }
    }
  }
  const alpine = manifest.cars.alpine;
  const alpineSidepods = '7fa8a3d1cd39aa50492625969c088ae6a3170ff6925ba641694e527641b458b1';
  if (alpine.sha256 === alpineSidepods) {
    const derivative = alpine.localDerivative;
    const team = teams.find(entry => entry.id === 'alpine');
    const runtime = team.runtime_prototype;
    assert.equal(derivative.sourceSha256, '4e8df40da2f2152e97bfb5e22996d196d3edd0d334286acc261caca19817563a');
    team.runtime_prototype = {...runtime, file: derivative.sourceFile, sha256: derivative.sourceSha256};
    delete team.runtime_prototype.meshCount;
    fs.writeFileSync(path.join(assets, 'production.json'), JSON.stringify({teams}));
    assert.equal(prepareF1Package(root).source, 'source ledger');
    prepareF1Package(root, {check: true});
    assert(catalog.equals(fs.readFileSync(path.join(root, 'vendor/f1-cars.js'))), 'Recovered Alpine 4e8d catalog differs');
    team.runtime_prototype = runtime;
  }
  const audi=manifest.cars.audi;
  const audiOriginal='173160badc8ca37d243fa0069e94f1e654595aebb82cf751c29329b8d22a2721';
  const audiRings='446b95c11c210d9cfdef33d01a9d8483321a5a7fb430f6384608c95d79ce7493';
  const audiSidepods='ef757ab1c1b7a35c1d584d794f4cffcfd5e03f82ffc8d898fa2ca1ee0bf895a6';
  const audiBp='e17d36023f97f064a533a4814386fa75938e0f3c722b1f57876116a85d34c93c';
  const audiAero=reviewedAudiFrontAero(manifest);
  const audiSources=[];
  if(audiAero||[audiBp,audiSidepods,audiRings].includes(audi.sha256))audiSources.push([audiOriginal,5,47744]);
  if(audiAero||[audiBp,audiSidepods].includes(audi.sha256))audiSources.push([audiRings,7,47901]);
  if(audiAero||audi.sha256===audiBp)audiSources.push([audiSidepods,7,47901]);
  if(audiAero){
    audiSources.push([audiBp,7,47901]);
    if(audiAero.nose)audiSources.push([audiAero.exterior,34,55391]);
    if(audiAero.rear)audiSources.push([audiAero.rear.previousExterior.sha256,34,55391]);
    if(audiAero.roadWheels)audiSources.push([audiAero.roadWheels.previousExterior.sha256,56,69201]);
    if(audiAero.flanks)audiSources.push([audiAero.flanks.previousExterior.sha256,56,94063]);
    if(audiAero.outerHalo)audiSources.push([audiAero.outerHalo.previousExterior.sha256,56,94063]);
    for(const keepExterior of [true,false]){
      const halfPair=structuredClone(manifest);
      if(keepExterior)halfPair.cars.audi.fittedCockpit.part.sha256=audiAero.nose?audiAero.cockpit:audiAero.previousCockpit.sha256;
      else halfPair.cars.audi.sha256=audiAero.nose?audiAero.exterior:audiAero.previousExterior.sha256;
      assert.throws(()=>reviewedAudiFrontAero(halfPair),/Both reviewed Audi front aero models/);
    }
    if(audiAero.rear){
      const oldBinding=structuredClone(manifest);
      oldBinding.cars.audi.fittedCockpit.exteriorSha256=(audiAero.outerHalo??audiAero.flanks??audiAero.roadWheels??audiAero.rear).previousExterior.sha256;
      assert.throws(()=>reviewedAudiFrontAero(oldBinding),/Audi cockpit must bind the reviewed exterior/);
    }
    if(audiAero.flanks)for(const old of [audiAero.flanks.previousExterior,audiAero.flanks.previousCockpit,
      ...(audiAero.cockpitFinish?[audiAero.cockpitFinish.previousCockpit]:[]),
      ...(audiAero.outerHalo?[audiAero.outerHalo.previousExterior,audiAero.outerHalo.previousCockpit]:[])]){
      const missing=structuredClone(manifest),derivative=missing.cars.audi.localDerivative;
      derivative.inputs=derivative.inputs.filter(input=>input.sha256!==old.sha256);
      assert.throws(()=>reviewedAudiFrontAero(missing),/must pin both previous installed models/);
    }
  }
  if(audiSources.length){
    const d=audi.localDerivative,team=teams.find(t=>t.id==='audi'),runtime=structuredClone(team.runtime_prototype);
    for(const [sha256,meshes,triangles] of audiSources){
      const archived=d.inputs.find(input=>input.sha256===sha256&&input.file.endsWith('.glb'));
      const file=sha256===d.sourceSha256?d.sourceFile:archived?.file.replace(/^assets\/f1-2026\//,'');
      assert(file,'Missing archived Audi ledger model '+sha256);
      const bytes=fs.readFileSync(path.join(assets,file));
      assert.equal(hash(bytes),sha256);
      const doc=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
      assert.equal(doc.meshes.length,meshes);
      team.runtime_prototype={...runtime,file,sha256,triangle_count:triangles};
      delete team.runtime_prototype.meshCount;
      fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
      assert.equal(prepareF1Package(root).source,'source ledger');
      prepareF1Package(root,{check:true});
      assert(catalog.equals(fs.readFileSync(path.join(root,'vendor/f1-cars.js'))),'Recovered Audi ledger or final paint declaration differs '+sha256);
    }
    team.runtime_prototype=runtime;
  }
  teams[0].runtime_prototype.sha256='0'.repeat(64);fs.writeFileSync(path.join(assets,'production.json'),JSON.stringify({teams}));
  assert.throws(()=>prepareF1Package(root),/SHA-256 mismatch/,'Broken source must not use valid fallback');
  console.log('F1 packager PASS: deterministic runtime fallback, '+(reviewed?'reviewed and recovered original driver/profile ledger routes':'original ledger route')+(mclarenReviewed?', recovered McLaren original/v3'+(mclarenArtworkReviewed?'/front-sensor':'')+' intermediate ledger routes':'')+(cadillac.localDerivative?', recovered Cadillac original and reviewed intermediate ledger routes':'')+(audiAero?', recovered '+audiSources.length+' earlier Audi ledgers and half-pair rejection':audiSources.length===3?', recovered Audi original, ring-bake and Revolut ledgers':audiSources.length===2?', recovered Audi original and ring-bake ledgers with final paint declarations':audiSources.length?', recovered Audi original ledger with final paint declarations':'')+([astonSidepods,astonWing].includes(aston.sha256)?', recovered Aston original ledger routes':'')+(williamsAero?', recovered Williams original and prior flank ledgers and half-pair rejection':williams.sha256===williamsFlanks?', recovered Williams c120 ledger':'')+(alpine.sha256===alpineSidepods?', recovered Alpine 4e8d ledger':'')+(racingBulls.sha256===tyreUpdate?', recovered Racing Bulls original and VISA artwork ledgers':'')+(ferrariCowl?', paired Ferrari original and previous installed ledgers and half-pair rejection':'')+', corruption rejection, no silent downgrade.');
} finally { assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert(path.basename(root).startsWith('apex-f1-package-'));fs.rmSync(root,{recursive:true,force:true}); }
