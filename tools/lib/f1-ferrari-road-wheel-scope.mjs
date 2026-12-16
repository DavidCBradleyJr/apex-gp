import assert from 'node:assert/strict';

export const ferrariWheels = ['front_left','front_right','rear_left','rear_right'];
export const ferrariWheelMaterial = 'SF-26 BBS rims and Pirelli road tyres';

export function ferrariWheelLeaves(doc) {
  return ferrariWheels.map((corner,index)=>{
    const steer = doc.nodes.find(node=>node.name==='wheel_'+corner+'_steer');
    assert(steer?.children.length===1&&steer.translation?.length===3,corner);
    const spin = doc.nodes[steer.children[0]];
    assert.equal(spin.name,'wheel_'+corner+'_spin');
    assert.equal(spin.children.length,1);
    const tyre = doc.nodes[spin.children[0]];
    assert.equal(tyre.name,'tyre_'+corner);
    assert(Number.isInteger(tyre.mesh)&&!tyre.matrix&&!tyre.translation&&!tyre.rotation&&!tyre.scale);
    return {corner,index,steer,spin,tyre};
  });
}

function binaryChunk(data) {
  const at = 20 + data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(at+8+data.readUInt32LE(at),data.length);
  return data.subarray(at+8);
}

export function validateFerrariRoadWheels(before, after) {
  const old = before.doc, current = after.doc;
  const prior = binaryChunk(before.data), result = binaryChunk(after.data);
  assert(result.subarray(0,prior.length).equals(prior),'Ferrari road wheel source BIN prefix changed');
  assert.equal(current.meshes.length,old.meshes.length,'Ferrari wheel mesh count changed');
  const wheels = ferrariWheelLeaves(old);
  const material = current.materials[old.materials.length];
  assert.equal(material.name,ferrariWheelMaterial);
  assert.deepEqual(material.emissiveFactor,[0,0,0]);
  assert.equal(material.normalTexture.scale,0);
  assert.equal(material.occlusionTexture,undefined);
  const slots = [
    material.pbrMetallicRoughness.baseColorTexture.index,
    material.pbrMetallicRoughness.metallicRoughnessTexture.index,
    material.emissiveTexture.index,
    material.normalTexture.index,
  ];
  assert.deepEqual(slots,Array.from({length:4},(_,i)=>old.textures.length+i));
  assert.equal(current.materials.length,old.materials.length+1);
  assert.equal(current.textures.length,old.textures.length+4);
  assert.equal(current.images.length,old.images.length+4);
  assert.equal(current.samplers.length,old.samplers.length+1);
  for (const [i,slot] of slots.entries()) {
    const tex = current.textures[slot];
    assert.equal(tex.source,old.images.length+i);
    assert.equal(tex.sampler,old.samplers.length);
    const image = current.images[tex.source], view = current.bufferViews[image.bufferView];
    assert.equal(image.mimeType,'image/png');
    assert(view.byteOffset>=prior.length&&view.byteOffset+view.byteLength<=result.length);
  }

  const projected = structuredClone(current);
  for (const {tyre} of wheels) {
    const mesh = current.meshes[tyre.mesh];
    assert.equal(mesh.name,old.meshes[tyre.mesh].name);
    assert.equal(mesh.primitives.length,1);
    const [primitive] = mesh.primitives;
    assert.equal(primitive.material,old.materials.length);
    assert.equal(primitive.mode,4);
    assert.deepEqual(Object.keys(primitive.attributes).sort(),['NORMAL','POSITION','TEXCOORD_0']);
    const accessors = [primitive.indices,...Object.values(primitive.attributes)];
    assert(accessors.every(i=>i>=old.accessors.length&&i<current.accessors.length));
    projected.meshes[tyre.mesh] = old.meshes[tyre.mesh];
  }
  for (const key of ['accessors','bufferViews','materials','images','textures','samplers']) {
    projected[key] = projected[key].slice(0,old[key].length);
  }
  assert(projected.buffers[0].byteLength>prior.length);
  projected.buffers[0].byteLength = old.buffers[0].byteLength;
  assert.deepEqual(projected,old,'Ferrari road wheels may replace only the four wheel meshes and append one wheel material');
}
