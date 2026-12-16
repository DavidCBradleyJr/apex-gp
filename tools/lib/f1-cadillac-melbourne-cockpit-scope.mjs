import assert from 'node:assert/strict';

export const cadillacCockpitRail='MAC26_asymmetric_halo';
export const cadillacCockpitStructure=[cadillacCockpitRail,'MAC26_central_halo_pillar','MAC26_central_pillar_front_fairing',
  'MAC26_mirror_case_left','MAC26_mirror_case_right','MAC26_mirror_inner_stalk_left','MAC26_mirror_inner_stalk_right'];
export const cadillacCockpitPaint=['MAC26_black_forward_deck','MAC26_shoulder_left','MAC26_shoulder_right'];
const sides=['left','right'];
export const cadillacCockpitIfs=sides.map(side=>'MAC26_mirror_ifs_'+side);

function bin({data}){
  const offset=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(offset+4),0x004e4942);
  assert.equal(data.length,offset+8+data.readUInt32LE(offset));
  return data.subarray(offset+8);
}

export function validateCadillacCockpitFinish(before,after){
  const original=before.doc,next=after.doc,retained=bin(before),data=bin(after);
  assert(data.subarray(0,retained.length).equals(retained),'Cadillac cockpit must preserve its binary prefix');
  const restored=structuredClone(next),newAccessor=original.accessors.length,newMaterial=original.materials.length;
  for(const [field,delta] of Object.entries({nodes:2,meshes:2,materials:6,images:1,textures:1,samplers:1,accessors:40,bufferViews:41})){
    assert.equal(next[field].length,(original[field]?.length??0)+delta,field);
    if(original[field])restored[field].length=original[field].length;
    else delete restored[field];
  }
  const attached=restored.scenes[restored.scene??0].nodes;
  assert.deepEqual(attached.splice(-2),[original.nodes.length,original.nodes.length+1]);
  const meshFor=(doc,name)=>doc.nodes.find(node=>node.name===name).mesh;
  const binding=(name)=>{
    const idx=meshFor(original,name),old=original.meshes[idx].primitives;
    assert.equal(old.length,1);
    assert.equal(next.meshes[idx].primitives.length,1);
    restored.meshes[idx].primitives=old;
    return [old[0],next.meshes[idx].primitives[0]];
  };
  const checkFresh=({attributes,indices,material},fields)=>{
    assert.deepEqual(Object.keys(attributes).sort(),[...fields].sort());
    for(const accessor of [...Object.values(attributes),indices])assert(accessor>=newAccessor&&accessor<next.accessors.length);
    const {count}=next.accessors[attributes.POSITION];
    for(const accessor of Object.values(attributes))assert.equal(next.accessors[accessor].count,count);
    assert(next.accessors[indices].count%3===0&&material>=newMaterial);
  };
  for(const part of cadillacCockpitStructure){
    const [,primitive]=binding(part),fields=['POSITION','NORMAL','COLOR_0'];
    if(part===cadillacCockpitRail)fields.push('TEXCOORD_0');
    checkFresh(primitive,fields);
    assert.equal(primitive.material,newMaterial+Number(part===cadillacCockpitRail));
  }
  for(const [i,part] of cadillacCockpitPaint.entries()){
    const [old,primitive]=binding(part),tex=primitive.attributes.TEXCOORD_0;
    assert(tex>=newAccessor&&next.accessors[tex].count===next.accessors[old.attributes.POSITION].count);
    assert.deepEqual(primitive,{...old,attributes:{...old.attributes,TEXCOORD_0:tex},material:newMaterial+2+i});
  }
  for(const [i,name] of cadillacCockpitIfs.entries()){
    assert.deepEqual(next.nodes[original.nodes.length+i],{name,mesh:original.meshes.length+i,extras:{carBody:true}});
    const mesh=next.meshes[original.meshes.length+i];
    assert.equal(mesh.name,name);
    assert.equal(mesh.primitives.length,1);
    checkFresh(mesh.primitives[0],['POSITION','NORMAL','TEXCOORD_0']);
    assert.equal(mesh.primitives[0].material,newMaterial+5);
  }
  const image=next.images.at(-1), texture=next.textures.at(-1);
  assert.deepEqual(texture,{source:original.images.length,sampler:original.samplers?.length??0});
  for(const m of next.materials.slice(newMaterial+1))assert.equal(m.pbrMetallicRoughness.baseColorTexture.index,original.textures.length);
  assert.equal(next.materials.at(-1).alphaMode,'MASK');
  assert.equal(next.materials.at(-1).alphaCutoff,.38);
  assert.equal(image.mimeType,'image/png');
  assert.equal(image.bufferView,original.bufferViews.length);
  const {byteOffset,byteLength}=next.bufferViews[image.bufferView];
  for(const view of next.bufferViews.slice(original.bufferViews.length))assert(view.byteOffset>=retained.length);
  const png=data.subarray(byteOffset,byteOffset+byteLength);
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1024,1024]);
  restored.buffers[0].byteLength=original.buffers[0].byteLength;
  assert.deepEqual(restored,original,'Cadillac cockpit revision may edit only the documented trim and mirror shells');
  return png;
}
