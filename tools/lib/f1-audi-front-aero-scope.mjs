import assert from 'node:assert/strict';

const ranges={exterior:[27008,31072],cockpit:[4121,8185]};
const prefix='audi_r26_front_';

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
function attachments(doc,kind) {
  const ids=kind==='exterior'?doc.nodes.find(node=>node.name==='Audi_R26_PROTOTYPE')?.children:
    doc.scenes[doc.scene??0]?.nodes;
  assert(ids?.length>0);
  return ids;
}

export function validateAudiFrontAero(before,after,kind) {
  const {doc:old}=before, {doc:current}=after;
  const a=binary(before.data), b=binary(after.data);
  assert(b.subarray(0,a.length).equals(a),'Audi front wing changed its preserved binary prefix');
  const body=kind==='exterior'?'body':'R26_original_forward_body';
  const meshId=old.nodes.find(node=>node.name===body).mesh;
  const original=old.meshes[meshId].primitives[0].indices, replacement=current.meshes[meshId].primitives[0].indices;
  assert.equal(replacement,old.accessors.length);
  const stock=indices(old,a,original);
  const [start,end]=ranges[kind],kept=stock.slice(0,start*3).concat(stock.slice(end*3));
  assert.equal((stock.length-kept.length)/3,4064);
  assert.deepEqual(indices(current,b,replacement),kept,'Audi wing must retain all other triangle indices in order');

  const added=current.nodes.slice(old.nodes.length), meshes=current.meshes.slice(old.meshes.length);
  assert(added.length===27&&meshes.length===added.length);
  assert.equal(new Set(current.nodes.map(node=>node.name)).size-new Set(old.nodes.map(node=>node.name)).size,added.length);
  assert.deepEqual(attachments(current,kind),[...attachments(old,kind),...added.map((_,i)=>old.nodes.length+i)]);
  const flaps=[];
  for(const [i,node] of added.entries()) {
    assert(node.name.startsWith(prefix)&&node.mesh===old.meshes.length+i);
    const mesh=meshes[i];
    assert.equal(mesh.name,node.name);
    assert.equal(mesh.primitives.length,1);
    const [primitive]=mesh.primitives;
    assert(primitive.indices>replacement&&primitive.material>=old.materials.length);
    assert(Object.values(primitive.attributes).every(id=>id>replacement));
    const extras={carBody:true};
    const axis=node.extras?.frontAeroAxis;
    if(axis) {
      assert(axis.length===3&&Math.abs(Math.hypot(...axis)-1)<1e-7);
      assert(node.translation?.length===3&&node.translation.every(Number.isFinite));
      flaps.push(node.name);
    }
    assert.deepEqual(node,{name:node.name,mesh:node.mesh,extras:{...extras,...(axis?{frontAeroAxis:axis}:{})},
      ...(axis?{translation:node.translation}:{})});
  }
  assert.deepEqual(flaps.toSorted(),['left','right'].map(name=>prefix+'flap_'+name));

  const projected=structuredClone(current);
  const addedAttachments=attachments(projected,kind);
  addedAttachments.splice(addedAttachments.length-added.length,added.length);
  projected.meshes[meshId].primitives[0].indices=original;
  for(const key of ['accessors','bufferViews','images','materials','meshes','nodes','samplers','textures']) {
    if (old[key]===undefined) delete projected[key];
    else projected[key]=projected[key].slice(0,old[key].length);
  }
  assert(projected.buffers[0].byteLength>a.length);
  projected.buffers[0].byteLength=old.buffers[0].byteLength;
  assert.deepEqual(projected,old,'Audi front wing may only replace its donor surfaces and append aero parts');
}
