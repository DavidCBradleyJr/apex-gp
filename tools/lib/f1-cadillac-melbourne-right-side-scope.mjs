import assert from 'node:assert/strict';

export const cadillacRightSideSupport='cadillac_right_twg_official_path_decal';

function binary({data}) {
  const start=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(start+4),0x004e4942);
  assert.equal(data.length,start+8+data.readUInt32LE(start));
  return data.subarray(start+8);
}

export function validateCadillacRightSide(before,after) {
  const prior=before.doc,next=after.doc,bin=binary(after),original=binary(before);
  assert(bin.subarray(0,original.length).equals(original),'Cadillac right side must preserve the original binary');
  const node=prior.nodes.find(n=>n.name===cadillacRightSideSupport);
  assert(node?.extras?.carBody===true);
  const {mesh}=node,old=prior.meshes[mesh].primitives[0];
  assert.equal(prior.meshes[mesh].primitives.length,1);
  assert.equal(prior.materials[old.material].alphaMode,'BLEND');
  const start=prior.accessors.length;
  assert.deepEqual(next.meshes[mesh].primitives,[{attributes:{POSITION:start,NORMAL:start+1,TEXCOORD_0:start+2},
    indices:start+3,material:prior.materials.length}]);
  const restored=structuredClone(next);
  for(const [key,count] of Object.entries({images:1,samplers:1,textures:1,materials:1,bufferViews:5,accessors:4})){
    assert.equal(restored[key].length,prior[key].length+count);
    restored[key].length=prior[key].length;
  }
  restored.buffers[0].byteLength=prior.buffers[0].byteLength;
  restored.meshes[mesh].primitives[0]=old;
  assert.deepEqual(restored,prior,'Only the historical right TWG leaf may be rebound');
  const [positions,normals,uv,indices]=next.accessors.slice(start);
  assert.deepEqual(positions.count,normals.count);
  assert.deepEqual(positions.count,uv.count);
  assert.deepEqual(positions.count,indices.count);
  assert(positions.min[0]>=-1.57&&positions.max[0]<=.68&&positions.min[2]>.05,'Paint support must be on the right side');
  const material=next.materials.at(-1),texture=next.textures.at(-1),image=next.images.at(-1);
  assert.equal(material.alphaMode,'MASK');
  assert.equal(material.alphaCutoff,.35);
  assert.equal(material.pbrMetallicRoughness.baseColorTexture.index,prior.textures.length);
  assert.deepEqual(texture,{source:prior.images.length,sampler:prior.samplers.length});
  assert.equal(image.mimeType,'image/png');
  assert.equal(image.bufferView,prior.bufferViews.length);
  for(const view of next.bufferViews.slice(prior.bufferViews.length))assert(view.byteOffset>=original.length);
  const {byteOffset,byteLength}=next.bufferViews[image.bufferView];
  const png=bin.subarray(byteOffset,byteOffset+byteLength);
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1536,416]);
  return png;
}
