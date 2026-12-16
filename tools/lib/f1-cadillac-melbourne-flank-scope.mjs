import assert from 'node:assert/strict';

export const cadillacFlankSupport='cadillac_mac26_melbourne_flank_art';
export const cadillacFlankImage={exterior:6,cockpit:4};

export function replaceCadillacBodyAtlas(doc,bin,kind,atlas) {
  const id=doc.images[cadillacFlankImage[kind]].bufferView,view=doc.bufferViews[id];
  assert.equal(view.buffer,0);
  assert.equal(view.byteOffset%4,0);
  const from=view.byteOffset,priorBytes=Math.ceil(view.byteLength/4)*4,nextBytes=Math.ceil(atlas.length/4)*4;
  const to=from+priorBytes,delta=nextBytes-priorBytes,oldLength=doc.buffers[0].byteLength;
  assert(to<=oldLength&&oldLength<=bin.length);
  for(const [i,other] of doc.bufferViews.entries()){
    if(i===id)continue;
    const offset=other.byteOffset??0;
    assert(offset>=to||offset+other.byteLength<=from);
    if(offset>=to)other.byteOffset+=delta;
  }
  doc.buffers[0].byteLength+=delta;
  view.byteLength=atlas.length;
  return Buffer.concat([bin.subarray(0,from),atlas,Buffer.alloc(nextBytes-atlas.length),bin.subarray(to,oldLength)]);
}

function binary(bytes){
  const at=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(at+4),0x004e4942);
  assert.equal(bytes.length,at+8+bytes.readUInt32LE(at));
  return bytes.subarray(at+8);
}

function imageBytes(doc,bin,index,dimensions) {
  const image=doc.images[index],view=doc.bufferViews[image.bufferView];
  const data=bin.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  assert.equal(image.mimeType,'image/png');
  assert.equal(data.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],dimensions);
  return data;
}

export function validateCadillacMelbourneFlanks(before,after,kind) {
  const base=before.doc,next=after.doc,bin=binary(after.data),prior=binary(before.data);
  const body=imageBytes(next,bin,cadillacFlankImage[kind],[2048,2048]);
  const expected=structuredClone(base),retained=replaceCadillacBodyAtlas(expected,prior,kind,body);
  assert(bin.subarray(0,retained.length).equals(retained),'Cadillac flanks preserve every byte outside the changed body atlas');
  const restored=structuredClone(next);
  for(const [field,count] of Object.entries({nodes:1,meshes:1,materials:1,textures:1,images:1,samplers:1,accessors:4,bufferViews:5})){
    assert.equal(next[field].length,(base[field]?.length??0)+count);
    if(base[field])restored[field].length=base[field].length;
    else delete restored[field];
  }
  const attachments=kind==='exterior'?restored.nodes.find(n=>n.name==='Cadillac_MAC26_PROTOTYPE').children:
    restored.scenes[restored.scene??0].nodes;
  assert.equal(attachments.pop(),base.nodes.length);
  restored.buffers[0].byteLength=expected.buffers[0].byteLength;
  assert.deepEqual(restored,expected,'Only the body atlas and one static paint support may change');
  assert.deepEqual(next.nodes.at(-1),{name:cadillacFlankSupport,mesh:base.meshes.length,extras:{carBody:true}});
  const a=base.accessors.length;
  assert.deepEqual(next.meshes.at(-1),{name:cadillacFlankSupport,primitives:[{
    attributes:{POSITION:a,NORMAL:a+1,TEXCOORD_0:a+2},indices:a+3,material:base.materials.length}]});
  const art=next.materials.at(-1),texture=next.textures.at(-1);
  assert.equal(art.alphaMode,'MASK');
  assert.equal(art.alphaCutoff,.38);
  assert.equal(art.pbrMetallicRoughness.baseColorTexture.index,base.textures.length);
  assert.deepEqual(texture,{source:base.images.length,sampler:base.samplers?.length??0});
  for(const {byteOffset} of next.bufferViews.slice(base.bufferViews.length))assert(byteOffset>=retained.length);
  return {body,artwork:imageBytes(next,bin,base.images.length,[2048,512])};
}
