import assert from 'node:assert/strict';

export const audiHaloName='R26_two_tone_halo';
export const audiWheelBrow='R26_brushed_brow';
export const audiMirrorShells=['left','right'].flatMap(side=>
  ['stalk','case'].map(part=>'R26_mirror_'+part+'_'+side));

const binary=bytes=>{
  const at=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(at+4),0x004e4942);
  assert.equal(bytes.length,at+8+bytes.readUInt32LE(at));
  return bytes.subarray(at+8);
};

function points(doc,bin,id){
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
  assert.equal(a.type,'VEC3');
  assert.equal(a.componentType,5126);
  const stride=v.byteStride??12,offset=(v.byteOffset??0)+(a.byteOffset??0);
  return Array.from({length:a.count},(_,i)=>[0,4,8].map(c=>bin.readFloatLE(offset+i*stride+c)));
}

export function validateAudiCockpitFinish(before,after) {
  const base=before.doc,next=after.doc,old=binary(before.data),bin=binary(after.data);
  assert(bin.length>old.length&&bin.subarray(0,old.length).equals(old),'Audi cockpit finish preserves its complete source BIN');
  const projected=structuredClone(next);
  const replacementAccessors=new Set(),paintMaterials=new Set();
  for(const name of [audiHaloName,...audiMirrorShells]){
    const {mesh}=base.nodes.find(node=>node.name===name);
    assert.equal(base.meshes[mesh].primitives.length,1);
    assert.equal(next.meshes[mesh].primitives.length,1);
    const [prior]=base.meshes[mesh].primitives,[target]=next.meshes[mesh].primitives;
    const isHalo=name===audiHaloName;
    const position=points(next,bin,target.attributes.POSITION);
    const normal=points(next,bin,target.attributes.NORMAL);
    assert(normal.length===position.length&&normal.every(p=>Math.abs(Math.hypot(...p)-1)<1e-5));
    for(const p of position)assert(p.every(Number.isFinite));
    assert(target.material>=base.materials.length&&target.material<next.materials.length);
    paintMaterials.add(target.material);
    if(isHalo){
      const org=points(base,old,prior.attributes.POSITION);
      assert.deepEqual(target,{attributes:{POSITION:target.attributes.POSITION,NORMAL:target.attributes.NORMAL,
        TEXCOORD_0:prior.attributes.TEXCOORD_0},indices:prior.indices,material:target.material});
      assert.equal(position.length,org.length);
      assert(position.every((p,i)=>Math.hypot(...p.map((c,k)=>c-org[i][k]))<.013));
      assert.deepEqual(position.slice(0,42),org.slice(0,42));
      assert.deepEqual(position.slice(-42),org.slice(-42));
    } else {
      const {POSITION,NORMAL,COLOR_0}=target.attributes;
      assert.deepEqual(target,{attributes:{POSITION,NORMAL,COLOR_0},material:target.material,indices:target.indices});
      const ranges=name.includes('_case_')?[[.738,.795],[.814,.880],[.335,.513]]:
        [[.597,.79],[.734,.851],[.286,.406]];
      assert(position.every(([x,y,z])=>[x,y,Math.abs(z)].every((v,i)=>v>=ranges[i][0]&&v<=ranges[i][1])),name);
      assert(Math.sign(position[0][2])===(name.endsWith('_left')?-1:1));
      replacementAccessors.add(COLOR_0);
      replacementAccessors.add(target.indices);
    }
    replacementAccessors.add(target.attributes.POSITION);
    replacementAccessors.add(target.attributes.NORMAL);
    projected.meshes[mesh].primitives[0]=prior;
  }
  const {mesh:brow}=base.nodes.find(node=>node.name===audiWheelBrow);
  const [priorBrow]=base.meshes[brow].primitives,[nextBrow]=next.meshes[brow].primitives;
  assert.deepEqual(nextBrow,{...priorBrow,material:base.materials.length+3});
  projected.meshes[brow].primitives[0]=priorBrow;
  assert.equal(paintMaterials.size,3);
  assert.equal(next.materials.length,base.materials.length+4);
  assert.equal(next.accessors.length,base.accessors.length+replacementAccessors.size);
  assert.equal(next.images.length,base.images.length+1);
  assert.equal(next.textures.length,base.textures.length+1);
  assert.equal(next.samplers.length,(base.samplers?.length??0)+1);
  for(const id of replacementAccessors){
    assert(id>=base.accessors.length);
    assert(next.bufferViews[next.accessors[id].bufferView].byteOffset>=old.length);
  }
  assert(next.bufferViews[next.images.at(-1).bufferView].byteOffset>=old.length);
  for(const key of ['accessors','bufferViews','images','materials','samplers','textures']){
    if(base[key]===undefined)delete projected[key];
    else projected[key]=projected[key].slice(0,base[key].length);
  }
  projected.buffers[0].byteLength=base.buffers[0].byteLength;
  assert.deepEqual(projected,base,'Only the named Audi cockpit trim and wheel brow may change');
}
