// One reviewed McLaren asset/presentation transition; not an open catalog option.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import assert from 'node:assert/strict';
export const reviewedMclarenWheelPolicy=Object.freeze({schema:1,policy:'mclaren-complete-wheels-dry-v1',modelSha256:'39686dd19a6fb4bb93eba9b59fa435b66b06829870619a293a63bf8787637c6a',maskPngSha256:'86f7c0463f12d60a635b2a75f4427efed86a9a24864768e4bcd4d34819b7b28f',suspensionProfile:'mclaren-inferred-source-hub-v1',aiCompound:'own-sim',wetCockpit:'shared-proxies'});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
export function applyReviewedWheelPresentation({root,assets,catalog,manifest,resolve,readModel}){
  for(const [id,car]of Object.entries(catalog)){
    const pin=manifest?.cars?.[id],declared=pin&&Object.hasOwn(pin,'wheelPresentation');
    if(!declared){assert(!Object.hasOwn(car,'wheelPresentation'),id+' undeclared wheel presentation');assert.notEqual(car.sha256,reviewedMclarenWheelPolicy.modelSha256,'Reviewed complete wheels require explicit presentation');continue;}
    assert.equal(id,'mclaren','Reviewed wheel presentation is McLaren-only');assert.deepEqual(pin.wheelPresentation,reviewedMclarenWheelPolicy,'Reviewed wheel presentation fields/values differ');
    if(Object.hasOwn(car,'wheelPresentation'))assert.deepEqual(car.wheelPresentation,reviewedMclarenWheelPolicy,'Source wheel presentation differs');
    assert.equal(car.sha256,reviewedMclarenWheelPolicy.modelSha256,'Reviewed wheel target differs');assert.equal(car.meshCount,13,'Reviewed wheel mesh count');assert.equal(car.triangles,78351,'Reviewed wheel triangle count');
    const d=pin.localDerivative;assert(d,'Reviewed wheels require localDerivative');assert.equal(d.sourceSha256,'50cdd1c7872fb4110ac66737522f4a287872f6ef296b1b851dc211e0e90227c2','Reviewed wheel preserved source');
    assert(d.inputs?.some(p=>p.sha256==='dd9dfbe40cd8240fa776da212bbbd80c036743900c14f396c04d536d3988264c'&&p.file.endsWith('.glb')),'Reviewed wheel geometry source input missing');
    assert(d.inputs?.some(p=>p.sha256===reviewedMclarenWheelPolicy.maskPngSha256&&p.file.endsWith('.png')),'Reviewed print-mask input missing');
    const model=readModel(resolve(assets,d.file,'Reviewed wheel artifact'),car.sha256),doc=model.doc;
    const materialIds=doc.materials.flatMap((m,i)=>m.name==='MCL40_COATED_MAGNESIUM_AND_DARK_RUBBER_STUDY'?[i]:[]);assert.equal(materialIds.length,1,'Reviewed wheel material');const material=doc.materials[materialIds[0]];assert.equal(material.occlusionTexture,undefined,'Mask R must not be AO');assert.deepEqual(material.pbrMetallicRoughness.baseColorFactor,[1,1,1,1],'Reviewed wheel base colour factor');
    const image=doc.images[doc.textures[material.pbrMetallicRoughness.metallicRoughnessTexture.index].source],view=doc.bufferViews[image.bufferView],binStart=28+model.data.readUInt32LE(12),png=model.data.subarray(binStart+(view.byteOffset||0),binStart+(view.byteOffset||0)+view.byteLength);assert.equal(sha(png),reviewedMclarenWheelPolicy.maskPngSha256,'Reviewed embedded print mask');
    const policyFile='tools/lib/f1-reviewed-wheel-presentation.mjs',policyInput=d.inputs?.find(p=>p.file===policyFile);assert(policyInput,'Reviewed policy implementation must be a pinned input');assert.equal(sha(fs.readFileSync(path.join(root,policyFile))),policyInput.sha256,'Reviewed wheel policy input changed');
    car.wheelPresentation=structuredClone(reviewedMclarenWheelPolicy);
  }
}
