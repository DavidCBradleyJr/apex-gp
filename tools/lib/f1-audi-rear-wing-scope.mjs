import assert from 'node:assert/strict';

export const audiRearGroup='audi_r26_melbourne_rear_flaps';
export const audiRearRanges=[[26429,26730],[29918,31577],[31894,32157],[32157,32310]];
export const isAudiRearFace=face=>audiRearRanges.some(([first,end])=>face>=first&&face<end);

function binary(data){
  const at=20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(data.length,at+8+data.readUInt32LE(at));
  return data.subarray(at+8);
}

function indexValues(doc,bin,id){
  const accessor=doc.accessors[id],view=doc.bufferViews[accessor.bufferView];
  const size={5123:2,5125:4}[accessor.componentType],stride=view.byteStride??size;
  const offset=(view.byteOffset??0)+(accessor.byteOffset??0);
  assert(size&&accessor.type==='SCALAR'&&view.buffer===0&&!accessor.sparse&&!accessor.normalized);
  assert(accessor.count%3===0&&stride>=size);
  assert(offset+(accessor.count-1)*stride+size<=(view.byteOffset??0)+view.byteLength);
  assert((view.byteOffset??0)+view.byteLength<=bin.length);
  return Array.from({length:accessor.count},(_,i)=>bin.readUIntLE(offset+i*stride,size));
}

function top(doc){
  const root=doc.nodes.find(node=>node.name==='Audi_R26_PROTOTYPE');
  const body=doc.nodes.find(node=>node.name==='body');
  assert(root.children.includes(doc.nodes.indexOf(body)));
  return {root,body};
}

export function validateAudiRearWing(before,after){
  const {doc:old}=before,{doc:current}=after;
  const a=binary(before.data),b=binary(after.data);
  assert(b.subarray(0,a.length).equals(a),'Audi rear wing changed preserved binary data');
  const prior=top(old),newRoot=top(current).root;
  const oldBody=old.meshes[prior.body.mesh].primitives[0],newBody=current.meshes[prior.body.mesh].primitives[0];
  const indices=indexValues(old,a,oldBody.indices),kept=indices.filter((_,i)=>!isAudiRearFace(Math.floor(i/3)));
  assert.equal((indices.length-kept.length)/3,2376);
  assert.equal(newBody.indices,old.accessors.length);
  assert.deepEqual(indexValues(current,b,newBody.indices),kept,'Audi rear wing must preserve the retained body triangle order');

  const added=current.nodes.slice(old.nodes.length),newMeshes=current.meshes.slice(old.meshes.length);
  const group=current.nodes.at(-1);
  assert(added.length===23&&newMeshes.length===22&&group.name===audiRearGroup);
  const movers=['middle','upper','link_0','link_1','link_2'].map(name=>'audi_r26_melbourne_rear_'+name);
  const children=[],fixed=[];
  for(const [i,node] of added.slice(0,-1).entries()){
    assert.match(node.name,/^audi_r26_melbourne_rear_/);
    assert.deepEqual(node,{name:node.name,mesh:old.meshes.length+i,extras:{carBody:true}});
    const mesh=newMeshes[i];
    assert.equal(mesh.name,node.name);
    assert.equal(mesh.primitives.length,1);
    const [primitive]=mesh.primitives;
    assert(primitive.indices>newBody.indices&&primitive.material>=old.materials.length);
    assert(Object.values(primitive.attributes).every(id=>id>newBody.indices));
    (movers.includes(node.name)?children:fixed).push(old.nodes.length+i);
  }
  assert.deepEqual(children.map(index=>current.nodes[index].name),movers);
  assert.deepEqual(group,{name:audiRearGroup,translation:[-2.242,.871,0].map(Math.fround),children,extras:{rearAeroAxis:[0,0,1]}});
  assert.equal(new Set(added.map(node=>node.name)).size,added.length);
  assert.deepEqual(newRoot.children,[...prior.root.children,...fixed,current.nodes.length-1]);

  const projected=structuredClone(current);
  const projectedRoot=top(projected).root;
  projectedRoot.children=projectedRoot.children.slice(0,prior.root.children.length);
  projected.meshes[prior.body.mesh].primitives[0].indices=oldBody.indices;
  for(const key of ['accessors','bufferViews','images','materials','meshes','nodes','samplers','textures']){
    if(old[key]===undefined)delete projected[key];
    else projected[key]=projected[key].slice(0,old[key].length);
  }
  projected.buffers[0].byteLength=old.buffers[0].byteLength;
  assert.deepEqual(projected,old,'Audi wing may only replace the detached donor surfaces and append rear parts');
}
