import assert from 'node:assert/strict';
import {replaceAudiMelbourneNoseAtlas} from './f1-audi-melbourne-nose-scope.mjs';

export const audiOuterHaloSupport='audi_r26_melbourne_halo_and_mirror_art';

function binary(bytes) {
  const at=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(at+4),0x004e4942);
  assert.equal(bytes.length,at+8+bytes.readUInt32LE(at));
  return bytes.subarray(at+8);
}

function png(doc,bin,index,dimensions){
  const image=doc.images[index],view=doc.bufferViews[image.bufferView];
  assert.equal(image.mimeType,'image/png');
  const bytes=bin.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  assert.equal(bytes.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],dimensions);
  return bytes;
}

export function validateAudiOuterHalo(before,after){
  const base=before.doc,next=after.doc,old=binary(before.data),bin=binary(after.data);
  const body=png(next,bin,1,[2048,2048]);
  const expected=structuredClone(base);
  const expectedBin=replaceAudiMelbourneNoseAtlas(expected,old,'exterior',body);
  assert(bin.subarray(0,expectedBin.length).equals(expectedBin),'Audi outer halo must preserve all original data outside the atlas');
  const restored=structuredClone(next);
  const added={nodes:1,meshes:1,materials:1,textures:1,images:1,samplers:1,accessors:4,bufferViews:5};
  for(const [field,count] of Object.entries(added)){
    assert.equal(next[field].length,(base[field]?.length??0)+count);
    if(!base[field])delete restored[field];
    else restored[field].length=base[field].length;
  }
  const root=restored.nodes.find(n=>n.name==='Audi_R26_PROTOTYPE');
  assert.equal(root.children.pop(),base.nodes.length);
  restored.buffers[0].byteLength=expected.buffers[0].byteLength;
  assert.deepEqual(restored,expected,'Audi outer halo may only append its exact static paint support');
  const name=audiOuterHaloSupport,id=base.meshes.length;
  assert.deepEqual(next.nodes.at(-1),{name,mesh:id,extras:{carBody:true}});
  const accessors=base.accessors.length;
  assert.deepEqual(next.meshes.at(-1),{name,primitives:[{attributes:{
    POSITION:accessors,NORMAL:accessors+1,TEXCOORD_0:accessors+2},indices:accessors+3,material:base.materials.length}]});
  const material=next.materials.at(-1),texture=next.textures.at(-1);
  assert.equal(material.alphaMode,'MASK');
  assert.equal(material.alphaCutoff,.48);
  assert.equal(material.pbrMetallicRoughness.baseColorTexture.index,base.textures.length);
  assert.equal(texture.source,base.images.length);
  assert.equal(texture.sampler,base.samplers?.length??0);
  for(const {byteOffset} of next.bufferViews.slice(base.bufferViews.length))assert(byteOffset>=expectedBin.length);
  return {body,artwork:png(next,bin,base.images.length,[2048,256])};
}
