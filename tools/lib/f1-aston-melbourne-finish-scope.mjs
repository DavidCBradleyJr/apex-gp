import assert from 'node:assert/strict';
import {astonRearRoot} from './f1-aston-rear-aero-scope.mjs';

export const astonBodyAtlasIndex = 1;
export const astonRearLampLenses = ['left','right','centre'].map(side=>'aston_amr26_rear_lamp_'+side);
export const astonRearLampHousings = astonRearLampLenses.map(name=>name+'_housing');

function binary(bytes) {
  const at=20+bytes.readUInt32LE(12);
  assert.equal(bytes.readUInt32LE(at+4),0x004e4942);
  assert.equal(bytes.length,at+8+bytes.readUInt32LE(at));
  return bytes.subarray(at+8);
}

export function validateAstonMelbourneFinish(before,after,kind) {
  const {doc:base}=before, {doc:next}=after;
  const original=binary(before.data), updated=binary(after.data);
  assert(updated.subarray(0,original.length).equals(original),'Aston Martin finish changed preserved binary data');
  const currentImage=next.images[astonBodyAtlasIndex], previousImage=base.images[astonBodyAtlasIndex];
  assert.equal(previousImage.mimeType,'image/png');
  assert.deepEqual(currentImage,{...previousImage,bufferView:base.bufferViews.length});
  const view=next.bufferViews[currentImage.bufferView];
  assert(view?.buffer===0&&view.byteOffset>=original.length&&view.byteLength>0&&
    view.byteOffset+view.byteLength<=updated.length,'Aston Martin body atlas must be a new in-range buffer view');
  const atlas=updated.subarray(view.byteOffset,view.byteOffset+view.byteLength);
  assert.deepEqual([atlas.readUInt32BE(16),atlas.readUInt32BE(20)],[2048,2048]);

  const projected=structuredClone(next);
  projected.images[astonBodyAtlasIndex]=previousImage;
  if(kind==='exterior') {
    const newNodes=next.nodes.slice(base.nodes.length), newMeshes=next.meshes.slice(base.meshes.length);
    assert(newNodes.length===newMeshes.length&&newNodes.length===2*astonRearLampLenses.length);
    assert.deepEqual(newNodes.map(node=>node.name).toSorted(),[...astonRearLampLenses,...astonRearLampHousings].toSorted());
    assert.equal(next.materials.length,base.materials.length+2,'Aston Martin rear lamps require two shared source finishes');
    for(const [i,node] of newNodes.entries()) {
      assert.deepEqual(node,{name:node.name,mesh:base.meshes.length+i,extras:{carBody:true}});
      const mesh=newMeshes[i];
      assert.equal(mesh.name,node.name);
      assert.equal(mesh.primitives.length,1);
      const [primitive]=mesh.primitives, material=base.materials.length+Number(astonRearLampLenses.includes(node.name));
      assert(primitive.mode===4&&primitive.indices>=base.accessors.length);
      assert.equal(primitive.material,material);
      assert.deepEqual(Object.keys(primitive.attributes).sort(),['NORMAL','POSITION']);
      assert(Object.values(primitive.attributes).every(index=>index>=base.accessors.length));
    }
    assert.deepEqual(astonRearRoot(next).children,[
      ...astonRearRoot(base).children,...newNodes.map((_,i)=>base.nodes.length+i),
    ]);
    astonRearRoot(projected).children=astonRearRoot(base).children;
    for(const key of ['nodes','meshes','accessors','materials'])projected[key]=projected[key].slice(0,base[key].length);
  } else {
    assert.equal(kind,'cockpit');
    assert.equal(next.bufferViews.length,base.bufferViews.length+1,'Aston Martin cockpit permits one new body atlas only');
  }
  projected.bufferViews=projected.bufferViews.slice(0,base.bufferViews.length);
  assert(projected.buffers[0].byteLength>original.length);
  projected.buffers[0].byteLength=base.buffers[0].byteLength;
  assert.deepEqual(projected,base,'Aston Martin finish may only replace its body atlas and append rear lamp geometry');
  return atlas;
}
