// Validate the optional cockpit package without changing the eleven exterior imports.
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto'),assert=require('assert');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,name));
const hasSources=fs.existsSync(path.join(root,'assets/f1-2026/production.json'));
const team=hasSources?JSON.parse(read('assets/f1-2026/production.json')).teams.find(t=>t.id==='ferrari'):null;
const pinned=JSON.parse(read('assets/f1-2026/package-manifest.json')).cars.ferrari.pov;
const context={window:{},URL,document:{currentScript:{src:'http://127.0.0.1/vendor/f1-cars.js'}}};
vm.runInNewContext(read('vendor/f1-cars.js').toString(),context);
const cars=context.window.APEX_TEAM_CARS,pov=cars.ferrari.pov;
assert.strictEqual(Object.values(cars).filter(c=>c.pov).length,1);
assert.deepStrictEqual(Array.from(pov.eye),[.04,.94,0]);assert.deepStrictEqual(Array.from(pov.wheelHub),[.55,.66,0]);
assert.strictEqual(pov.rakeZ,-.28);assert.strictEqual(pov.fov,60);
if(pinned.profileOverride){
 const declaration=pinned.profileOverride,plain=value=>JSON.parse(JSON.stringify(value));
 assert.deepStrictEqual(plain(pov.profileOverride),declaration);
 const profiles={};
 for(const kind of ['before','after']){
  const bytes=read('assets/f1-2026/'+declaration[kind].file);
  assert.strictEqual(crypto.createHash('sha256').update(bytes).digest('hex'),declaration[kind].sha256);
  profiles[kind]=JSON.parse(bytes);
 }
 const expected=structuredClone(profiles.before);
 expected.surfaces.lcd.positions=expected.surfaces.lcd.positions.map((v,i)=>i%3===0?-.04105:v);
 assert.deepStrictEqual(profiles.after,expected,'Reviewed LCD transition must preserve every other profile field');
 const {car,driver,profileOverride,...actualProfile}=plain(pov);
 assert.deepStrictEqual(actualProfile,profiles.after,'Installed catalog must use the pinned reviewed after profile');
 assert.strictEqual(declaration.policy,'ferrari-wheel-v4-lcd-x-v1');
 assert.strictEqual(declaration.lcdX,-.04105);
 assert.strictEqual(declaration.sourceDriverSha256,'44cc20a10643a9effe1f2d3395294a7e0e3862bc1166c6ed947d70f4c5c89b1e');
 assert.strictEqual(declaration.driverSha256,'8ae51049b2710ad1eb41bc7a4c5dca3b880573a701650dd88fa98113d9c66d70');
 assert.strictEqual(driver.sha256,declaration.driverSha256);
 assert.strictEqual(pinned.driver.localDerivative.sourceSha256,declaration.sourceDriverSha256);
}
for(const kind of ['car','driver']){
 const entry=pov[kind],source=team?.pov_runtime_trial[kind],data=read('vendor/f1-models/'+entry.file);
 for(const key of ['file','sha256','triangles'])assert.strictEqual(entry[key],pinned[kind][key]);
 const derivative=pinned[kind].localDerivative;
 if(derivative){
  assert(data.equals(read('assets/f1-2026/'+derivative.file)));
  const original=read('assets/f1-2026/'+derivative.sourceFile);
  assert.strictEqual(crypto.createHash('sha256').update(original).digest('hex'),derivative.sourceSha256);
 }
 if(hasSources){
  const sourceData=read('assets/f1-2026/'+source.file);
  assert.strictEqual(crypto.createHash('sha256').update(sourceData).digest('hex'),source.sha256);
  if(!derivative||source.sha256===entry.sha256)assert(data.equals(sourceData));
  else assert([derivative.sourceSha256,...(derivative.inputs||[]).filter(i=>i.file.endsWith('.glb')).map(i=>i.sha256)].includes(source.sha256));
 }
 assert.strictEqual(crypto.createHash('sha256').update(data).digest('hex'),entry.sha256);
 assert.strictEqual(entry.url,'http://127.0.0.1/vendor/f1-models/'+entry.file+'?v='+entry.sha256.slice(0,12));
 const doc=JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
 assert.strictEqual(doc.meshes.length,entry.meshCount??(kind==='car'?7:5));
 assert.strictEqual(doc.meshes.reduce((n,m)=>n+m.primitives.reduce((n,p)=>n+doc.accessors[p.indices].count/3,0),0),entry.triangles);
 if(kind==='driver'){
  assert.strictEqual(doc.skins.length,4);assert.strictEqual(doc.skins.reduce((n,s)=>n+s.joints.length,0),238);
  assert.strictEqual(doc.animations.length,1);
 }else for(const name of ['body','ferrari_cockpit_lining_trial','ferrari_halo_reference_trial',...['front_left','front_right','rear_left','rear_right'].map(w=>'wheel_'+w+'_steer')])assert(doc.nodes.some(n=>n.name===name));
 for(const destination of ['docs','design/project'])assert(data.equals(read(destination+'/vendor/f1-models/'+entry.file)));
}
assert.strictEqual(pov.surfaces.mirrors.length,2);
for(const surface of [pov.surfaces.lcd,...pov.surfaces.mirrors]){
 assert(surface.positions.length/3===surface.uvs.length/2 && surface.positions.every(Number.isFinite));
 assert(surface.indices.every(i=>Number.isInteger(i)&&i>=0&&i<surface.positions.length/3));
 for(let i=0;i<surface.indices.length;i+=3){
  const [a,b,c]=surface.indices.slice(i,i+3).map(j=>surface.positions.slice(j*3,j*3+3));
  assert((b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1])<0,'front-facing overlay winding');
 }
}
assert(Math.max(...pov.surfaces.mirrors[0].uvs.filter((_,i)=>i%2===0))<=1);
assert(Math.max(...pov.surfaces.mirrors[1].uvs.filter((_,i)=>i%2===0))<=.5);
console.log('Ferrari POV package PASS: pinned trial assets, four skins, static hub profile and three live surfaces copied to both frontends. Original sources '+(hasSources?'checked.':'unavailable; no anatomy qualification.'));
