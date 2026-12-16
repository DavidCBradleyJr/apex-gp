import assert from 'node:assert/strict';
import {cutFrontSuspension} from '../../assets/f1-2026/ferrari-sf26-front-suspension-study/cut.mjs';

export const ferrariSuspensionRoot = 'Ferrari_SF26_PROTOTYPE';
export const ferrariSuspensionPrefix = 'ferrari_sf26_front_suspension_';

function binaryChunk(data) {
  const at = 20+data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at+4),0x004e4942);
  assert.equal(at+8+data.readUInt32LE(at),data.length);
  return data.subarray(at+8);
}

function reader({doc,data}) {
  const bin = binaryChunk(data);
  function values(id) {
    const a = doc.accessors[id], view = doc.bufferViews[a.bufferView];
    const components = {SCALAR:1,VEC2:2,VEC3:3}[a.type], size = {5123:2,5125:4,5126:4}[a.componentType];
    assert(components&&size&&view.buffer===0&&!a.sparse&&!a.normalized);
    const length = components*size, stride = view.byteStride??length;
    const start = (view.byteOffset??0)+(a.byteOffset??0), end = (view.byteOffset??0)+view.byteLength;
    assert(a.count>0&&stride>=length&&end<=bin.length&&start+(a.count-1)*stride+length<=end);
    return Array.from({length:a.count},(_,i)=>Array.from({length:components},(_,k)=>{
      const offset = start+i*stride+k*size;
      return a.componentType===5126?bin.readFloatLE(offset):bin.readUIntLE(offset,size);
    }));
  }
  return {
    doc,bin,values,
    mesh(name) {
      const node = doc.nodes.find(node=>node.name===name);
      assert.equal(doc.meshes[node.mesh].primitives.length,1);
      const [primitive] = doc.meshes[node.mesh].primitives;
      return {meshId:node.mesh,primitive,P:values(primitive.attributes.POSITION)};
    },
  };
}

export function validateFerrariFrontSuspension(before,after,kind) {
  const a = reader(before), b = reader(after), old = a.doc, current = b.doc;
  assert(b.bin.subarray(0,a.bin.length).equals(a.bin),'Ferrari suspension changed the original binary prefix');
  const scope = cutFrontSuspension(a,kind==='pov'?'cockpit':kind);
  assert.equal(scope.removed.length,1048);
  assert.equal(scope.split.length,178);
  const oldPrimitive = scope.body.primitive;
  const body = b.mesh('body').primitive;
  assert.equal(body.indices,old.accessors.length);
  assert.deepEqual(b.values(body.indices).flat(),scope.retained.flat(),'Ferrari suspension changed an unrelated body face');

  const root = current.nodes.find(node=>node.name===ferrariSuspensionRoot);
  const oldRoot = old.nodes.find(node=>node.name===ferrariSuspensionRoot);
  const added = current.nodes.slice(old.nodes.length);
  assert.equal(added.length,6);
  assert.deepEqual(root.children,[...oldRoot.children,...added.map((_,i)=>old.nodes.length+i)]);
  const names = [-1,1].flatMap(side=>['section','links','axle'].map(role=>
    ferrariSuspensionPrefix+(side<0?'left':'right')+'_'+role));
  assert.deepEqual(added.map(node=>node.name),names);
  for (const [index,node] of added.entries()) {
    assert.deepEqual(node,{name:names[index],mesh:old.meshes.length+index,extras:{carBody:true}});
    const mesh = current.meshes[node.mesh];
    assert.equal(mesh.name,node.name);
    assert.equal(mesh.primitives.length,1);
    const [primitive] = mesh.primitives;
    assert.equal(primitive.mode,4);
    assert(primitive.indices>body.indices&&Object.values(primitive.attributes).every(id=>id>body.indices));
    const role = index%3;
    assert.equal(primitive.material,role===0?oldPrimitive.material:old.materials.length+role-1);
    if (role===0) {
      const expected = scope.corners[Math.floor(index/3)].part;
      assert.deepEqual(b.values(primitive.attributes.POSITION),expected.points);
      assert.deepEqual(b.values(primitive.attributes.NORMAL),expected.normals.map(n=>n.map(Math.fround)));
      assert.deepEqual(b.values(primitive.attributes.TEXCOORD_0),expected.uv);
      assert.deepEqual(b.values(primitive.indices).flat(),expected.triangles.flat());
    } else {
      assert.deepEqual(Object.keys(primitive.attributes).sort(),['NORMAL','POSITION']);
    }
  }
  assert.equal(current.materials.length,old.materials.length+2);
  assert.deepEqual(current.materials.slice(old.materials.length).map(m=>m.name),
    ['SF-26 suspension carbon links','SF-26 inboard axle']);
  const projected = structuredClone(current);
  projected.nodes.find(node=>node.name===ferrariSuspensionRoot).children=oldRoot.children;
  projected.meshes[scope.body.meshId].primitives[0].indices=oldPrimitive.indices;
  for (const key of ['accessors','bufferViews','materials','meshes','nodes']) projected[key]=projected[key].slice(0,old[key].length);
  assert(projected.buffers[0].byteLength>a.bin.length);
  projected.buffers[0].byteLength=old.buffers[0].byteLength;
  assert.deepEqual(projected,old,'Ferrari suspension must preserve the source wheels, wings, cockpit and other geometry');
}
