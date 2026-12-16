import assert from 'node:assert/strict';

export const astonRearPrefix = 'aston_amr26_melbourne_rear_';
export const astonRearGroup = astonRearPrefix+'flaps';
export const astonRearMovers = [astonRearPrefix+'second',astonRearPrefix+'third'];
export const previousAstonRearLeaves = [
  'aston_wing_mainplane',
  'aston_wing_upper_flap',
  'aston_wing_upper_flap_fixed_negative_z',
  'aston_wing_upper_flap_fixed_positive_z',
  'aston_wing_upper_flap_fixed_journals',
];

export function astonRearRoot(doc) {
  const root=doc.nodes.find(node=>node.name==='AstonMartin_AMR26_PROTOTYPE');
  assert(root?.children?.length>0,'Aston Martin rear wing root');
  return root;
}

export function withoutPreviousAstonRearWing(source) {
  const doc=structuredClone(source);
  assert(!doc.animations&&!doc.skins&&!doc.extensions);
  const root=astonRearRoot(doc);
  const removedNodes=new Set(previousAstonRearLeaves.map(name=>{
    const node=doc.nodes.findIndex(node=>node.name===name);
    assert(root.children.includes(node)&&doc.nodes[node].mesh!==undefined&&!doc.nodes[node].children,
      'Aston Martin original rear wing leaf '+name);
    return node;
  }));
  const removedMeshes=new Set([...removedNodes].map(id=>doc.nodes[id].mesh));
  assert.equal(removedMeshes.size,previousAstonRearLeaves.length);
  const retainedNodes=new Map(), retainedMeshes=new Map();
  root.children=root.children.filter(id=>!removedNodes.has(id));
  doc.nodes=doc.nodes.filter((_,i)=>!removedNodes.has(i)&&retainedNodes.set(i,retainedNodes.size));
  doc.meshes=doc.meshes.filter((_,i)=>!removedMeshes.has(i)&&retainedMeshes.set(i,retainedMeshes.size));
  const remap=(map,id)=>{
    assert(map.has(id),'Unexpected reference to a replaced Aston Martin wing mesh or node');
    return map.get(id);
  };
  for(const node of doc.nodes) {
    if(node.mesh!==undefined)node.mesh=remap(retainedMeshes,node.mesh);
    if(node.children)node.children=node.children.map(id=>remap(retainedNodes,id));
  }
  for(const scene of doc.scenes)scene.nodes=scene.nodes.map(id=>remap(retainedNodes,id));
  return doc;
}

function binary(data) {
  const at=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(data.length,at+8+data.readUInt32LE(at));
  return data.subarray(at+8);
}

export function validateAstonRearAero(before,after) {
  const base=withoutPreviousAstonRearWing(before.doc);
  const next=after.doc;
  const original=binary(before.data);
  assert(binary(after.data).subarray(0,original.length).equals(original),
    'Aston Martin rear wing changed preserved binary data');
  const addedNodes=next.nodes.slice(base.nodes.length), addedMeshes=next.meshes.slice(base.meshes.length);
  assert(addedMeshes.length>=8&&addedNodes.length===addedMeshes.length+1,
    'Aston Martin rear wing must add three elements, fixed end sections, support hardware and one actuator group');
  assert.equal(new Set(next.nodes.map(node=>node.name)).size-new Set(base.nodes.map(node=>node.name)).size,addedNodes.length);
  const fixed=[], moving=[];
  for(const [offset,node] of addedNodes.slice(0,-1).entries()) {
    assert(node.name.startsWith(astonRearPrefix)&&node.name!==astonRearGroup);
    const mesh=addedMeshes[offset];
    assert.deepEqual(node,{name:node.name,mesh:base.meshes.length+offset,extras:{carBody:true}});
    assert.equal(mesh.name,node.name);
    assert.equal(mesh.primitives.length,1);
    const [primitive]=mesh.primitives;
    assert(primitive.mode===4&&primitive.indices>=base.accessors.length&&primitive.material>=base.materials.length);
    assert(Object.values(primitive.attributes).every(id=>id>=base.accessors.length));
    (astonRearMovers.includes(node.name)?moving:fixed).push(base.nodes.length+offset);
  }
  assert.deepEqual(moving.map(id=>next.nodes[id].name),astonRearMovers);
  const group=addedNodes.at(-1),groupId=next.nodes.length-1;
  assert(group.translation?.length===3&&group.translation.every(Number.isFinite)&&group.translation[2]===0);
  assert.deepEqual(group,{name:astonRearGroup,translation:group.translation,children:moving,extras:{rearAeroAxis:[0,0,1]}});
  assert.deepEqual(astonRearRoot(next).children,[...astonRearRoot(base).children,...fixed,groupId]);

  const projected=structuredClone(next);
  astonRearRoot(projected).children=astonRearRoot(base).children;
  for(const key of ['nodes','meshes','accessors','bufferViews','images','samplers','textures','materials'])
    projected[key]=projected[key].slice(0,base[key].length);
  assert(projected.buffers[0].byteLength>original.length);
  projected.buffers[0].byteLength=base.buffers[0].byteLength;
  assert.deepEqual(projected,base,'Aston Martin rear wing may only replace the five reviewed rear leaves');
}
