// One explicit reviewed transition, not a general cockpit-profile override API.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

export const reviewedFerrariLcdPolicy=Object.freeze({
  policy:'ferrari-wheel-v4-lcd-x-v1',lcdX:-.04105,
  sourceDriverSha256:'44cc20a10643a9effe1f2d3395294a7e0e3862bc1166c6ed947d70f4c5c89b1e',
  driverSha256:'8ae51049b2710ad1eb41bc7a4c5dca3b880573a701650dd88fa98113d9c66d70',
  beforeProfileSha256:'fe521bbef94245306ea891c15863e0f7ada2283b8d0ece359614d216bc7d73fc',
  afterProfileSha256:'b3e73e2fbd6ad8c7e56eee97eb2eabbc2a8b3dc328b86b3b94155214812f4f9c'
});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function canonical(v){
  if(Array.isArray(v))return v.map(canonical);
  if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
  assert(v===null||['string','boolean','number'].includes(typeof v),'Profile must contain JSON values');
  if(typeof v==='number')assert(Number.isFinite(v),'Profile number must be finite');return v;
}
export const povProfile=pov=>{const{car,driver,profileOverride,...profile}=pov;return structuredClone(profile);};
export const povProfileSha256=profile=>sha(JSON.stringify(canonical(profile)));
const keys=(value,expected,label)=>{assert(value&&typeof value==='object'&&!Array.isArray(value),label+' object required');assert.deepEqual(Object.keys(value).sort(),[...expected].sort(),label+' fields');};

export function applyReviewedPovProfiles({root,assets,catalog,manifest,resolve,readModel}){
  const policy=reviewedFerrariLcdPolicy;
  for(const[id,car]of Object.entries(catalog)){
    const actual=car.pov,pinned=manifest?.cars?.[id]?.pov;
    const declared=!!pinned&&Object.hasOwn(pinned,'profileOverride');
    if(id!=='ferrari'){assert(!declared&&!actual?.profileOverride,'Reviewed profile override is Ferrari-only');continue;}
    if(!actual){assert(!declared,'Reviewed profile override requires source POV');continue;}
    if(!declared){
      assert(!Object.hasOwn(actual,'profileOverride'),'Undeclared reviewed profile override');
      for(const p of [actual,pinned].filter(Boolean)){
        assert.equal(povProfileSha256(povProfile(p)),policy.beforeProfileSha256,'Ferrari POV source profile changed: undeclared drift');
        assert.notEqual(p.driver.sha256,policy.driverSha256,'Reviewed V4 driver requires explicit LCD profile override');
      }
      continue;
    }
    const change=pinned.profileOverride;
    keys(change,['schema','policy','lcdX','sourceDriverSha256','driverSha256','before','after'],'Reviewed profile override');
    assert.equal(change.schema,1,'Reviewed profile schema');
    for(const k of ['policy','lcdX','sourceDriverSha256','driverSha256'])assert.equal(change[k],policy[k],'Reviewed profile policy mismatch: '+k);
    const derivative=pinned.driver?.localDerivative;
    assert(derivative,'Reviewed profile override requires driver localDerivative');
    assert.equal(pinned.driver.sha256,policy.driverSha256,'Reviewed profile target driver mismatch');
    assert.equal(derivative.sourceSha256,policy.sourceDriverSha256,'Reviewed profile source driver mismatch');
    assert(Array.isArray(derivative.inputs)&&derivative.inputs.length<=32,'Reviewed profile driver inputs must be bounded');
    const readProfile=(pin,label)=>{
      keys(pin,['file','sha256'],label);assert(/^[a-f0-9]{64}$/.test(pin.sha256),label+' SHA-256 required');
      const file=resolve(assets,pin.file,label);assert(fs.statSync(file).size<=65536,label+' exceeds64KiB');
      assert(derivative.inputs.some(p=>p&&typeof p.file==='string'&&path.resolve(root,p.file)===file&&p.sha256===pin.sha256),label+' must be a pinned driver input');
      const bytes=fs.readFileSync(file);assert.equal(sha(bytes),pin.sha256,label+' SHA-256 mismatch');
      return{file,profile:JSON.parse(bytes.toString('utf8'))};
    };
    const before=readProfile(change.before,'Reviewed before profile'),after=readProfile(change.after,'Reviewed after profile');
    assert.notEqual(before.file,after.file,'Reviewed profiles must be separate artifacts');
    assert.equal(povProfileSha256(before.profile),policy.beforeProfileSha256,'Reviewed before profile identity mismatch');
    assert.equal(povProfileSha256(after.profile),policy.afterProfileSha256,'Reviewed after profile identity mismatch');
    const expected=structuredClone(before.profile);
    expected.surfaces.lcd.positions=expected.surfaces.lcd.positions.map((v,i)=>i%3===0?policy.lcdX:v);
    assert.deepEqual(after.profile,expected,'Reviewed profile may change only LCD position X');
    assert.deepEqual(povProfile(pinned),after.profile,'Manifest differs from reviewed after profile');
    if(actual.driver.sha256===policy.sourceDriverSha256)assert.deepEqual(povProfile(actual),before.profile,'Source driver requires reviewed before profile');
    else{assert.equal(actual.driver.sha256,policy.driverSha256,'Reviewed profile rejects third driver version');assert.deepEqual(povProfile(actual),after.profile,'Reviewed driver requires reviewed after profile');}
    // Both preserved source and target bytes are mandatory even in runtime fallback.
    readModel(resolve(assets,derivative.sourceFile,'Reviewed profile original driver'),policy.sourceDriverSha256);
    readModel(resolve(assets,derivative.file,'Reviewed profile target driver'),policy.driverSha256);
    // Match the ledger's runtime field order even if the declaration's manifest
    // or profile JSON used another key order. Values remain exact pinned data.
    const normalized=canonical(after.profile);
    car.pov={...Object.fromEntries(['eye','look','wheelHub','rakeZ','fov'].map(k=>[k,structuredClone(normalized[k])])),
      car:actual.car,driver:actual.driver,surfaces:structuredClone(normalized.surfaces),profileOverride:canonical(change)};
  }
}
