import assert from 'node:assert/strict';

function binary(data) {
  const at=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(data.length,at+8+data.readUInt32LE(at));
  return data.subarray(at+8);
}

export function ferrariBody(doc) {
  const [body,...other]=doc.nodes.filter(node=>node.name==='body'&&node.mesh!==undefined);
  assert(body&&!other.length&&!body.translation&&!body.rotation&&!body.scale&&!body.matrix);
  assert.equal(doc.meshes[body.mesh].primitives.length,1);
  return doc.meshes[body.mesh].primitives[0];
}

export function validateFerrariMelbourneFlanks(before,after) {
  const {doc:base}=before,{doc:next}=after;
  const original=binary(before.data),updated=binary(after.data);
  assert(updated.subarray(0,original.length).equals(original),'Ferrari flank paint changed preserved binary data');
  const material=base.materials[ferrariBody(base).material];
  const image=base.textures[material.pbrMetallicRoughness.baseColorTexture.index].source;
  assert.equal(base.images[image].mimeType,'image/png');
  assert.equal(next.bufferViews.length,base.bufferViews.length+1);
  assert.deepEqual(next.images[image],{...base.images[image],bufferView:base.bufferViews.length});
  const view=next.bufferViews.at(-1),atlas=updated.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  assert.equal(view.buffer,0);
  assert.equal(view.byteOffset,original.length);
  assert(view.byteOffset+view.byteLength<=updated.length&&updated.slice(view.byteOffset+view.byteLength).length<4);
  assert.deepEqual([atlas.readUInt32BE(16),atlas.readUInt32BE(20)],[2048,2048]);
  const projected=structuredClone(next);
  projected.images[image]=base.images[image];
  projected.bufferViews.pop();
  projected.buffers[0].byteLength=base.buffers[0].byteLength;
  assert.deepEqual(projected,base,'Ferrari flank repaint may only change the guarded body atlas');
  return atlas;
}
