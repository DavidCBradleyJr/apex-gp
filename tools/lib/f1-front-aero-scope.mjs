import assert from 'node:assert/strict';

function binary(data) {
  const at = 20 + data.readUInt32LE(12);
  assert.equal(data.readUInt32LE(at + 4), 0x004e4942);
  assert.equal(data.length, at + 8 + data.readUInt32LE(at));
  return data.subarray(at + 8);
}

function indices(doc, bin, id) {
  const accessor = doc.accessors[id], view = doc.bufferViews[accessor.bufferView];
  const size = {5123:2,5125:4}[accessor.componentType], stride = view.byteStride ?? size;
  assert(size && accessor.type === 'SCALAR' && view.buffer === 0 && !accessor.sparse && !accessor.normalized);
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  assert(accessor.count % 3 === 0 && stride >= size);
  assert(offset + (accessor.count - 1) * stride + size <= (view.byteOffset ?? 0) + view.byteLength);
  assert((view.byteOffset ?? 0) + view.byteLength <= bin.length);
  return Array.from({length:accessor.count}, (_, i) => bin.readUIntLE(offset + i * stride, size));
}

export function validateFrontAeroScope(before, after, scope) {
  const {label, body, prefix, ranges, removed, addedMeshes, movers} = scope;
  const old = before.doc, current = after.doc;
  const a = binary(before.data), b = binary(after.data);
  assert(b.subarray(0, a.length).equals(a), label + ' changed its preserved binary prefix');
  const bodyId = old.nodes.findIndex(node => node.name === body);
  assert(bodyId >= 0);
  const meshId = old.nodes[bodyId].mesh;
  const original = old.meshes[meshId].primitives[0].indices, replacement = current.meshes[meshId].primitives[0].indices;
  assert.equal(replacement, old.accessors.length);
  const stock = indices(old, a, original);
  const kept = [];
  for (let start = 0, r = 0; r <= ranges.length; r++) {
    const [first, pastLast] = ranges[r] ?? [stock.length / 3, stock.length / 3];
    assert(first >= start && first <= pastLast && pastLast <= stock.length / 3);
    kept.push(...stock.slice(start * 3, first * 3));
    start = pastLast;
  }
  assert.equal((stock.length - kept.length) / 3, removed);
  assert.deepEqual(indices(current, b, replacement), kept, label + ' must retain all other triangle indices in order');

  const added = current.nodes.slice(old.nodes.length), meshes = current.meshes.slice(old.meshes.length);
  assert.equal(added.length, addedMeshes);
  assert.equal(meshes.length, added.length);
  assert.equal(new Set(current.nodes.map(node => node.name)).size - new Set(old.nodes.map(node => node.name)).size, added.length);
  const parentId = old.nodes.findIndex(node => node.children?.includes(bodyId));
  const attachments = doc => parentId >= 0 ? doc.nodes[parentId].children : doc.scenes[doc.scene ?? 0].nodes;
  assert.deepEqual(attachments(current), [...attachments(old), ...added.map((_, i) => old.nodes.length + i)]);
  const active = [];
  for (const [i, node] of added.entries()) {
    assert(node.name.startsWith(prefix) && node.mesh === old.meshes.length + i);
    const mesh = meshes[i];
    assert.equal(mesh.name, node.name);
    assert.equal(mesh.primitives.length, 1);
    const [primitive] = mesh.primitives;
    assert(primitive.indices > replacement && primitive.material >= old.materials.length);
    assert(Object.values(primitive.attributes).every(id => id > replacement));
    const axis = node.extras?.frontAeroAxis;
    if (axis) {
      assert(axis.length === 3 && Math.abs(Math.hypot(...axis) - 1) < 1e-7);
      assert(node.translation?.length === 3 && node.translation.every(Number.isFinite));
      active.push(node.name);
    }
    assert.deepEqual(node, {name:node.name, mesh:node.mesh, extras:{carBody:true, ...(axis ? {frontAeroAxis:axis} : {})},
      ...(axis ? {translation:node.translation} : {})});
  }
  assert.deepEqual(active.toSorted(), movers.map(name => prefix + name).sort());

  const projected = structuredClone(current);
  attachments(projected).splice(-added.length);
  projected.meshes[meshId].primitives[0].indices = original;
  for (const key of ['accessors','bufferViews','images','materials','meshes','nodes','samplers','textures']) {
    if (old[key] === undefined) delete projected[key];
    else projected[key] = projected[key].slice(0, old[key].length);
  }
  assert(projected.buffers[0].byteLength > a.length);
  projected.buffers[0].byteLength = old.buffers[0].byteLength;
  assert.deepEqual(projected, old, label + ' may only replace its donor surfaces and append aero parts');
}
