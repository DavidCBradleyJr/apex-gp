import assert from 'node:assert/strict';

export const mclarenWingSources = {
  exterior:{
    body:'body', root:'McLaren_MCL40_PROTOTYPE',
    ranges:[[20723,21477],[21990,22749],[23893,24187],[28234,29552],[30491,31900],[32877,33015],
      [33155,33278],[33359,33483],[33607,33723],[34044,34144],[34237,34320],[34575,34576]],
  },
  cockpit:{
    body:'MCL40_exterior_nose_and_front_wing',
    ranges:[[2985,3739],[4143,4902],[4902,5196],[5196,6514],[6514,7923],[7923,8061],
      [8061,8184],[8184,8308],[8308,8424],[8424,8524],[8524,8607],[8673,8674]],
  },
};
export const mclarenFrontWingPrefix = 'mclaren_mcl40_front_';

function binary(data) {
  const at=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(data.length,at+8+data.readUInt32LE(at));
  return data.subarray(at+8);
}
function indices(doc,bin,id) {
  const accessor=doc.accessors[id], view=doc.bufferViews[accessor.bufferView];
  const size={5123:2,5125:4}[accessor.componentType], stride=view.byteStride??size;
  assert(size&&accessor.type==='SCALAR'&&view.buffer===0&&!accessor.sparse&&!accessor.normalized);
  const offset=(view.byteOffset??0)+(accessor.byteOffset??0);
  assert(accessor.count%3===0&&stride>=size);
  assert(offset+(accessor.count-1)*stride+size<=(view.byteOffset??0)+view.byteLength);
  assert((view.byteOffset??0)+view.byteLength<=bin.length);
  return Array.from({length:accessor.count},(_,i)=>bin.readUIntLE(offset+i*stride,size));
}
export function mclarenWingRootId(doc,kind) {
  const id=kind==='exterior'?doc.nodes.findIndex(node=>node.name===mclarenWingSources.exterior.root):
    doc.scenes[doc.scene??0].nodes[0];
  assert(doc.nodes[id]?.children?.length>0);
  return id;
}

export function validateMclarenFrontAero(before,after,kind) {
  const {doc:old}=before, {doc:current}=after;
  const a=binary(before.data), b=binary(after.data);
  assert(b.subarray(0,a.length).equals(a),'McLaren front wing changed its preserved binary prefix');
  const {body,ranges}=mclarenWingSources[kind];
  const meshId=old.nodes.find(node=>node.name===body).mesh;
  const original=old.meshes[meshId].primitives[0].indices, replacement=current.meshes[meshId].primitives[0].indices;
  assert.equal(replacement,old.accessors.length);
  const stock=indices(old,a,original);
  const kept=stock.filter((_,i)=>!ranges.some(([start,end])=>i>=3*start&&i<3*end));
  assert.equal((stock.length-kept.length)/3,5219);
  assert.deepEqual(indices(current,b,replacement),kept,'McLaren wing must retain all other triangle indices in order');

  const added=current.nodes.slice(old.nodes.length), meshes=current.meshes.slice(old.meshes.length);
  assert(added.length>10&&meshes.length===added.length);
  assert.equal(new Set(current.nodes.map(node=>node.name)).size-new Set(old.nodes.map(node=>node.name)).size,added.length);
  const rootId=mclarenWingRootId(old,kind), root=current.nodes[rootId];
  assert.deepEqual(root.children,[...old.nodes[rootId].children,...added.map((_,i)=>old.nodes.length+i)]);
  const flaps=[];
  for(const [i,node] of added.entries()) {
    assert(node.name.startsWith(mclarenFrontWingPrefix)&&node.mesh===old.meshes.length+i);
    const mesh=meshes[i];
    assert.equal(mesh.name,node.name);
    assert.equal(mesh.primitives.length,1);
    const [primitive]=mesh.primitives;
    assert(primitive.indices>replacement&&primitive.material>=old.materials.length);
    assert(Object.values(primitive.attributes).every(id=>id>replacement));
    const extras=kind==='cockpit'?{carBody:true,mclarenCockpitForward:true}:{carBody:true};
    const axis=node.extras?.frontAeroAxis;
    if(axis) {
      assert(axis.length===3&&Math.abs(Math.hypot(...axis)-1)<1e-7);
      assert(node.translation?.length===3&&node.translation.every(Number.isFinite));
      flaps.push(node.name);
    }
    assert.deepEqual(node,{name:node.name,mesh:node.mesh,extras:{...extras,...(axis?{frontAeroAxis:axis}:{})},
      ...(axis?{translation:node.translation}:{})});
  }
  assert.deepEqual(flaps.toSorted(),['middle_left','middle_right','upper_left','upper_right']
    .map(name=>mclarenFrontWingPrefix+'flap_'+name));

  const projected=structuredClone(current);
  projected.nodes[rootId].children=old.nodes[rootId].children;
  projected.meshes[meshId].primitives[0].indices=original;
  for(const key of ['accessors','bufferViews','images','materials','meshes','nodes','samplers','textures']) {
    if (old[key]===undefined) delete projected[key];
    else projected[key]=projected[key].slice(0,old[key].length);
  }
  assert(projected.buffers[0].byteLength>a.length);
  projected.buffers[0].byteLength=old.buffers[0].byteLength;
  assert.deepEqual(projected,old,'McLaren front wing may only replace its donor surfaces and append aero parts');
}
