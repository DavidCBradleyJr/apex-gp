import assert from 'node:assert/strict';

function binary(bytes) {
  const at=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(at+4),0x004e4942);
  assert.equal(bytes.length,at+8+bytes.readUInt32LE(at));
  return bytes.subarray(at+8);
}

const wordEnd=value=>value+(4-value%4)%4;
const imageIndex=kind=>kind==='exterior'?1:0;
function bounds(doc,viewId){
  const view=doc.bufferViews[viewId];
  assert(view.buffer===0&&view.byteOffset%4===0&&view.byteLength>0);
  const end=wordEnd(view.byteOffset+view.byteLength);
  for(const [i,other] of doc.bufferViews.entries()){
    if(i===viewId)continue;
    const offset=other.byteOffset??0;
    assert(offset>=end||offset+other.byteLength<=view.byteOffset);
  }
  return {start:view.byteOffset,end};
}

function resizeAtlas(doc,viewId,byteLength){
  const {start,end}=bounds(doc,viewId);
  const nextEnd=wordEnd(start+byteLength),delta=nextEnd-end;
  doc.bufferViews[viewId].byteLength=byteLength;
  for(const [i,view] of doc.bufferViews.entries()){
    if(i!==viewId&&view.byteOffset>=end)view.byteOffset+=delta;
  }
  doc.buffers[0].byteLength+=delta;
  return {start,end,nextEnd};
}

export function replaceAudiMelbourneNoseAtlas(doc,bin,kind,atlas){
  const view=doc.images[imageIndex(kind)].bufferView;
  const length=doc.buffers[0].byteLength;
  const {start,end,nextEnd}=resizeAtlas(doc,view,atlas.length);
  assert(end<=length);
  const padding=Buffer.alloc(nextEnd-start-atlas.length);
  return Buffer.concat([bin.subarray(0,start),atlas,padding,bin.subarray(end,length)]);
}

export function validateAudiMelbourneNose(before,after,kind) {
  const {doc:base}=before,{doc:next}=after;
  const preserved=binary(before.data), updated=binary(after.data);
  const originalImage=base.images[imageIndex(kind)];
  assert.equal(originalImage.mimeType,'image/png');
  const viewId=originalImage.bufferView, view=next.bufferViews[viewId];
  assert(view?.byteLength>=24&&view.byteOffset+view.byteLength<=updated.length);
  const newAtlas=updated.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  assert.equal(newAtlas.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([newAtlas.readUInt32BE(16),newAtlas.readUInt32BE(20)],[2048,2048]);
  const projected=structuredClone(base);
  const {start,end,nextEnd}=resizeAtlas(projected,viewId,newAtlas.length);
  assert.deepEqual(next,projected,'Audi nose may only replace its body atlas');
  assert(updated.subarray(0,start).equals(preserved.subarray(0,start)));
  assert(updated.subarray(start+newAtlas.length,nextEnd).every(value=>value===0));
  assert(updated.subarray(nextEnd).equals(preserved.subarray(end)));
  return newAtlas;
}
