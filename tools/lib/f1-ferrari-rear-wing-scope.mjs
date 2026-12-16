import assert from 'node:assert/strict';

const rootName = 'Ferrari_SF26_PROTOTYPE';
const prefix = 'ferrari_sf26_rear_';
const fixedNames = ['mainplane','middle_tip_left','middle_tip_right','upper_tip_left','upper_tip_right',
  'journal_left','journal_right','endplate_left','endplate_right','pylon_left','pylon_right','lens_left','lens_right'];
const movingNames = ['middle','upper','link_0','link_1','link_2'];

export function ferrariWingRoot(doc) {
  const [root,...other] = doc.nodes.filter(node=>node.name===rootName);
  assert(root?.children && !other.length && !root.translation && !root.scale && !root.rotation && !root.matrix);
  return root;
}

export function ferrariRearWingBody(doc) {
  const [node,...other] = ferrariWingRoot(doc).children.map(id=>doc.nodes[id]).filter(node=>node.name==='body');
  assert(node?.mesh!==undefined && !other.length && !node.translation && !node.rotation && !node.scale && !node.matrix);
  const mesh = doc.meshes[node.mesh];
  assert.equal(mesh.primitives.length,1);
  return mesh.primitives[0];
}

export function isFerrariRearWingFace(face) {
  return face < 3573 || (face >= 13873 && face < 15277);
}

function binary(data) {
  const header = 20 + data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(header+4),0x004e4942);
  assert.equal(data.length,header+8+data.readUInt32LE(header));
  return data.subarray(header+8);
}

function indices(doc, bytes, id) {
  const accessor = doc.accessors[id], view = doc.bufferViews[accessor.bufferView];
  assert.equal(accessor.type,'SCALAR');
  const size = {5123:2,5125:4}[accessor.componentType];
  assert(size && !view.byteStride && !accessor.sparse);
  const start = (view.byteOffset??0) + (accessor.byteOffset??0);
  return Array.from({length:accessor.count},(_,i)=>bytes.readUIntLE(start+i*size,size));
}

export function validateFerrariRearWing(before,after) {
  const base = before.doc, next = after.doc;
  const original = binary(before.data), output = binary(after.data);
  assert(output.subarray(0,original.length).equals(original),'Ferrari rear wing changed original BIN data');
  const donor = ferrariRearWingBody(base), successor = ferrariRearWingBody(next);
  assert(successor.indices>=base.accessors.length);
  const sourceFaces = indices(base,original,donor.indices);
  const retained = sourceFaces.filter((_,i)=>!isFerrariRearWingFace(Math.floor(i/3)));
  assert.equal(sourceFaces.length-retained.length,4977*3);
  assert.deepEqual(indices(next,output,successor.indices),retained,'The retained Ferrari body faces must keep their exact indices and order');

  const added = next.nodes.slice(base.nodes.length);
  assert.equal(added.length,fixedNames.length+movingNames.length+1);
  assert.equal(next.meshes.length-base.meshes.length,added.length-1);
  const ids = Object.fromEntries(added.map((node,i)=>[node.name,base.nodes.length+i]));
  assert.equal(Object.keys(ids).length,added.length);
  for (const [i,node] of added.slice(0,-1).entries()) {
    const index = base.meshes.length+i, mesh = next.meshes[index];
    assert.deepEqual(node,{name:node.name,mesh:index,extras:{carBody:true}});
    assert.equal(mesh.name,node.name);
    assert.equal(mesh.primitives.length,1);
    const [primitive] = mesh.primitives;
    assert(primitive.indices>=base.accessors.length && primitive.material>=base.materials.length && primitive.mode===4);
    assert(Object.values(primitive.attributes).every(id=>id>=base.accessors.length));
  }
  const fixed = fixedNames.map(name=>ids[prefix+name]), moving = movingNames.map(name=>ids[prefix+name]);
  assert([...fixed,...moving].every(Number.isInteger));
  const group = added.at(-1), groupId = next.nodes.length-1;
  assert(group.translation?.length===3 && group.translation.every(Number.isFinite) && group.translation[2]===0);
  assert.deepEqual(group,{name:prefix+'flaps',translation:group.translation,children:moving,extras:{rearAeroAxis:[0,0,1]}});
  assert.deepEqual(ferrariWingRoot(next).children,[...ferrariWingRoot(base).children,...fixed,groupId]);

  const projected = structuredClone(next);
  ferrariWingRoot(projected).children = ferrariWingRoot(base).children;
  ferrariRearWingBody(projected).indices = donor.indices;
  for(const key of ['nodes','meshes','accessors','bufferViews','images','samplers','textures','materials'])
    projected[key]=projected[key].slice(0,base[key].length);
  assert(projected.buffers[0].byteLength>original.length);
  projected.buffers[0].byteLength=base.buffers[0].byteLength;
  assert.deepEqual(projected,base,'Only the scoped Ferrari rear assembly may change');
}
