import assert from 'node:assert/strict';

function binary(bytes) {
  const at=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(at+4),0x004e4942);
  assert.equal(bytes.length,at+8+bytes.readUInt32LE(at));
  return bytes.subarray(at+8);
}

export function validateAstonMelbourneNose(before,after) {
  const {doc:base}=before,{doc:next}=after;
  const preserved=binary(before.data), updated=binary(after.data);
  assert(updated.subarray(0,preserved.length).equals(preserved),'Aston Martin nose changed preserved binary data');

  const originalImage=base.images[1], image=next.images[1];
  assert.equal(originalImage.mimeType,'image/png');
  assert.deepEqual(image,{...originalImage,bufferView:base.bufferViews.length});
  assert.equal(next.bufferViews.length,base.bufferViews.length+1);
  const view=next.bufferViews[image.bufferView];
  assert(view?.buffer===0&&view.byteOffset>=preserved.length&&view.byteLength>0&&
    view.byteOffset+view.byteLength<=updated.length);
  const newAtlas=updated.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  assert.deepEqual([newAtlas.readUInt32BE(16),newAtlas.readUInt32BE(20)],[2048,2048]);
  const projected=structuredClone(next);
  projected.images[1]=originalImage;
  projected.bufferViews.pop();
  projected.buffers[0].byteLength=base.buffers[0].byteLength;
  assert.deepEqual(projected,base,'Aston Martin nose may only replace the body atlas');
  return newAtlas;
}
