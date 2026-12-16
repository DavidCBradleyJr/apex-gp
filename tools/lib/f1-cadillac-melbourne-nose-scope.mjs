import assert from 'node:assert/strict';

function binary(data){
  const at=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(data.length,at+8+data.readUInt32LE(at));
  return data.subarray(at+8);
}

export function validateCadillacMelbourneNose(before,after,kind){
  const {doc:old}=before, {doc:current}=after;
  const previous=binary(before.data),stream=binary(after.data);
  assert(stream.subarray(0,previous.length).equals(previous),'Cadillac nose changes retained binary data');
  const name=kind==='exterior'?'body':'MAC26_original_forward_body';
  const mesh=old.nodes.find(node=>node.name===name).mesh;
  const [source]=old.meshes[mesh].primitives, [edited]=current.meshes[mesh].primitives;
  assert.equal(edited.material,old.materials.length);
  assert.equal(edited.attributes.COLOR_0,old.accessors.length);
  const parent=old.materials[source.material],copy=structuredClone(parent);
  const previousTexture=copy.pbrMetallicRoughness.baseColorTexture.index;
  copy.pbrMetallicRoughness.baseColorTexture.index=old.textures.length;
  assert.deepEqual(current.materials[old.materials.length],copy);
  assert.deepEqual(current.textures[old.textures.length],{...old.textures[previousTexture],source:old.images.length});
  assert.deepEqual(current.images[old.images.length],{mimeType:'image/png',name:'MAC-26 Melbourne nose body atlas',
    bufferView:old.bufferViews.length});
  const paint=current.bufferViews[old.bufferViews.length],colourView=current.bufferViews[old.bufferViews.length+1];
  assert.equal(paint.buffer,0);
  assert.equal(paint.byteOffset,previous.length);
  assert.equal(colourView.buffer,0);
  assert(colourView.byteOffset>=paint.byteOffset+paint.byteLength);
  assert.equal(colourView.byteOffset+colourView.byteLength,current.bufferViews[old.bufferViews.length+2].byteOffset);
  assert.equal(colourView.target,34962);
  const colour=current.accessors[edited.attributes.COLOR_0], was=old.accessors[source.attributes.COLOR_0];
  assert.equal(colour.componentType,5126);
  assert.equal(colour.type,'VEC3');
  assert.equal(colour.count,was.count);
  assert.equal(colour.bufferView,old.bufferViews.length+1);
  assert.equal(colourView.byteLength,12*colour.count);
  const projected=structuredClone(current);
  projected.meshes[mesh].primitives[0].material=source.material;
  projected.meshes[mesh].primitives[0].attributes.COLOR_0=source.attributes.COLOR_0;
  const nameOfLettering='cadillac_mac26_melbourne_nose_lettering';
  assert.deepEqual(projected.nodes.at(-1),{name:nameOfLettering,mesh:old.meshes.length,extras:{carBody:true}});
  const added=projected.meshes.at(-1);
  assert.deepEqual(added,{name:nameOfLettering,primitives:[{
    attributes:{POSITION:old.accessors.length+1,NORMAL:old.accessors.length+2,TEXCOORD_0:old.accessors.length+3},
    indices:old.accessors.length+4,material:old.materials.length+1,
  }]});
  const mask=projected.materials.at(-1);
  assert.equal(mask.alphaMode,'MASK');
  assert.equal(mask.pbrMetallicRoughness.baseColorTexture.index,old.textures.length+1);
  const anchor=kind==='exterior'?projected.nodes.find(node=>node.name==='Cadillac_MAC26_PROTOTYPE').children:
    projected.scenes[projected.scene??0].nodes;
  assert.equal(anchor.pop(),old.nodes.length);
  for(const [key,n] of Object.entries({materials:2,textures:2,images:2,bufferViews:7,accessors:5,meshes:1,nodes:1,samplers:1})){
    assert.equal(projected[key].length,old[key].length+n,key);
    projected[key].splice(old[key].length,n);
  }
  projected.buffers[0].byteLength=old.buffers[0].byteLength;
  assert.deepEqual(projected,old,'Cadillac nose must preserve geometry, suspension, wings and cockpit');
  return stream.subarray(paint.byteOffset,paint.byteOffset+paint.byteLength);
}
