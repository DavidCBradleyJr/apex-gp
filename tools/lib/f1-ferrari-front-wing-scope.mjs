import assert from 'node:assert/strict';

const rootName = 'Ferrari_SF26_PROTOTYPE';
const prefix = 'ferrari_sf26_front_';

export const ferrariFrontWingRanges = {
  exterior: [[13614,15914],[24166,25630],[28215,28750],[30417,31421],[34212,34748],[38469,38702],[40053,40199]],
  pov: [[13614,15914],[24437,25901],[27837,28372],[30039,31043],[34158,34694],[38415,38648],[39999,40145]],
};

function binaryChunk(data) {
  const at = 20 + data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(at+8+data.readUInt32LE(at),data.length);
  return data.subarray(at+8);
}

function indices(doc, bin, slot) {
  const accessor = doc.accessors[slot], view = doc.bufferViews[accessor.bufferView];
  const size = {5123:2,5125:4}[accessor.componentType];
  const start = (view.byteOffset??0)+(accessor.byteOffset??0);
  const stride = view.byteStride??size;
  assert(size&&accessor.type==='SCALAR'&&!accessor.sparse&&!accessor.normalized&&view.buffer===0);
  assert(accessor.count%3===0&&stride>=size);
  assert(start+(accessor.count-1)*stride+size<=(view.byteOffset??0)+view.byteLength);
  assert((view.byteOffset??0)+view.byteLength<=bin.length);
  return Array.from({length:accessor.count},(_,i)=>bin.readUIntLE(start+i*stride,size));
}

export function validateFerrariFrontWing(before, after, kind) {
  const source = before.doc, candidate = after.doc;
  const a = binaryChunk(before.data), b = binaryChunk(after.data);
  assert(b.subarray(0,a.length).equals(a),'Ferrari front wing changed its cowl-paint binary prefix');
  const body = source.nodes.find(node=>node.name==='body');
  const oldIndices = source.meshes[body.mesh].primitives[0].indices;
  const newIndices = candidate.meshes[body.mesh].primitives[0].indices;
  assert.equal(newIndices,source.accessors.length,'Ferrari front wing may reindex only the body');
  const sourceIndices = indices(source,a,oldIndices);
  const retained = sourceIndices.filter((_,id)=>!ferrariFrontWingRanges[kind].some(([lo,hi])=>lo*3<=id&&id<hi*3));
  assert.equal((sourceIndices.length-retained.length)/3,6218);
  assert.deepEqual(indices(candidate,b,newIndices),retained,'Ferrari front wing must retain every other face in order');

  const newNodes = candidate.nodes.slice(source.nodes.length);
  const newMeshes = candidate.meshes.slice(source.meshes.length);
  assert(newNodes.length>7&&newNodes.length===newMeshes.length);
  assert.equal(new Set(candidate.nodes.map(node=>node.name)).size-
    new Set(source.nodes.map(node=>node.name)).size,newNodes.length,'Ferrari front wing leaf names must be distinct');
  const movers = [];
  for (const [index,node] of newNodes.entries()) {
    assert(node.name.startsWith(prefix)&&node.mesh===source.meshes.length+index);
    assert(!node.children&&!node.skin&&!node.matrix&&!node.rotation&&!node.scale);
    assert.equal(newMeshes[index].name,node.name);
    const [primitive] = newMeshes[index].primitives;
    assert.equal(newMeshes[index].primitives.length,1);
    assert(primitive.indices>newIndices&&primitive.material>=source.materials.length);
    assert(Object.values(primitive.attributes).every(slot=>slot>newIndices));
    if (node.extras?.frontAeroAxis) {
      const axis = node.extras.frontAeroAxis;
      assert.deepEqual(node.extras,{carBody:true,frontAeroAxis:axis});
      assert(axis.length===3&&Math.abs(Math.hypot(...axis)-1)<1e-7);
      assert(node.translation?.length===3&&node.translation.every(Number.isFinite));
      movers.push(node.name);
    } else {
      assert.deepEqual(node.extras,{carBody:true});
      assert.equal(node.translation,undefined);
    }
  }
  assert.deepEqual(movers.toSorted(),['middle_left','middle_right','upper_left','upper_right']
    .map(name=>prefix+'flap_'+name));

  const projected = structuredClone(candidate);
  const root = projected.nodes.find(node=>node.name===rootName);
  const oldRoot = source.nodes.find(node=>node.name===rootName);
  assert.deepEqual(root.children,[...oldRoot.children,...newNodes.map((_,i)=>source.nodes.length+i)]);
  root.children = oldRoot.children;
  projected.meshes[body.mesh].primitives[0].indices = oldIndices;
  const appended = ['accessors','bufferViews','images','materials','meshes','nodes','samplers','textures'];
  for (const key of appended) {
    if (source[key] === undefined) delete projected[key];
    else projected[key] = projected[key].slice(0,source[key].length);
  }
  assert(projected.buffers[0].byteLength>a.length);
  projected.buffers[0].byteLength = source.buffers[0].byteLength;
  assert.deepEqual(projected,source,'Ferrari front wing may only replace its surfaces and append its own leaves and finish');
}
