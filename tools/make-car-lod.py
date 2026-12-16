"""Build a low-detail body + tyre set for each team model (distance LOD).

Reads vendor/f1-models/<team>.glb, simplifies the 'body' and four 'tyre_*' meshes with meshoptimizer's
attribute-aware edge collapse (UVs and normals are weighted, so the team's atlas still maps correctly) and writes
vendor/f1-models/<team>-lod.glb: geometry only, one node per mesh named like the source, no material or texture
(the engine reuses the full model's material, so nothing is duplicated). Needs `pip install meshoptimizer numpy`.

    python3 tools/make-car-lod.py            # every team
    python3 tools/make-car-lod.py mclaren    # one team
Environment: LOD_BODY (target body triangles, default 4000), LOD_TYRE (per tyre, default 480).
"""
import json, os, struct, sys
from pathlib import Path
import numpy as np
import ctypes
import meshoptimizer as mo

# the pip wrapper leaves meshopt_simplifyWithAttributes without argtypes (a float target_error then fails), so call it directly
_c = ctypes
_f = mo._loader.lib.meshopt_simplifyWithAttributes
_f.restype = _c.c_size_t
_f.argtypes = [_c.c_void_p, _c.c_void_p, _c.c_size_t, _c.c_void_p, _c.c_size_t, _c.c_size_t, _c.c_void_p, _c.c_size_t, _c.c_void_p, _c.c_size_t,
               _c.c_void_p, _c.c_size_t, _c.c_float, _c.c_uint, _c.c_void_p]

root = Path(__file__).resolve().parents[1]
models = root / 'vendor/f1-models'
BODY_TRIS = int(os.environ.get('LOD_BODY', 4000))
TYRE_TRIS = int(os.environ.get('LOD_TYRE', 480))
TEAMS = ['mclaren', 'ferrari', 'redbull', 'mercedes', 'aston', 'alpine', 'williams', 'racingbulls', 'haas', 'audi', 'cadillac']
CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}

def read_glb(path):
    d = path.read_bytes()
    assert d[:4] == b'glTF'
    jl = struct.unpack_from('<I', d, 12)[0]
    doc = json.loads(d[20:20 + jl])
    bl = struct.unpack_from('<I', d, 20 + jl)[0]
    return doc, d[28 + jl:28 + jl + bl]

def accessor(doc, blob, i):
    a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]
    n = a['count'] * NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    out = np.frombuffer(blob, CT[a['componentType']], n, off)
    return out.reshape(a['count'], NC[a['type']]) if NC[a['type']] > 1 else out

def simplify(pos, nrm, uv, idx, target_tris, prune):
    """-> (pos, nrm, uv, idx) of the simplified mesh, compacted."""
    idx = idx.astype(np.uint32)
    attrs = np.ascontiguousarray(np.hstack([nrm, uv]).astype(np.float32))
    weights = np.array([0.5, 0.5, 0.5, 4.0, 4.0], dtype=np.float32)  # normals count a little, UVs a lot (texture swim)
    pos = np.ascontiguousarray(pos, dtype=np.float32)
    dst = np.zeros(idx.size, dtype=np.uint32)
    err = ctypes.c_float(0)
    n = _f(dst.ctypes.data, idx.ctypes.data, idx.size, pos.ctypes.data, len(pos), 12, attrs.ctypes.data, 20, weights.ctypes.data, 5, None,
           target_tris * 3, 1.0, mo.SIMPLIFY_PRUNE if prune else 0, ctypes.addressof(err))  # prune (drop tiny islands) is for the body only: it empties a tyre
    dst = dst[:n]
    used, inv = np.unique(dst, return_inverse=True)
    return pos[used].astype(np.float32), nrm[used].astype(np.float32), uv[used].astype(np.float32), inv.astype(np.uint32), err.value

def write_glb(path, meshes):
    """meshes: [(name, pos, nrm, uv, idx)] -> one node per mesh, no materials."""
    blob = bytearray(); views = []; accs = []; prims = []; nodes = []
    def add(arr, target, count, typ, ctype, extra=None):
        while len(blob) % 4: blob.append(0)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes, 'target': target})
        blob.extend(arr.tobytes())
        a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': count, 'type': typ}
        if extra: a.update(extra)
        accs.append(a); return len(accs) - 1
    for k, (name, p, n, u, ix) in enumerate(meshes):
        ap = add(p, 34962, len(p), 'VEC3', 5126, {'min': p.min(0).tolist(), 'max': p.max(0).tolist()})
        an = add(n, 34962, len(n), 'VEC3', 5126)
        au = add(u, 34962, len(u), 'VEC2', 5126)
        ai = add(ix.astype(np.uint16 if len(p) < 65536 else np.uint32), 34963, len(ix), 'SCALAR', 5123 if len(p) < 65536 else 5125)
        prims.append({'name': name, 'primitives': [{'attributes': {'POSITION': ap, 'NORMAL': an, 'TEXCOORD_0': au}, 'indices': ai}]})
        nodes.append({'name': name, 'mesh': k})
    doc = {'asset': {'version': '2.0', 'generator': 'tools/make-car-lod.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
           'nodes': nodes, 'meshes': prims, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(doc, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    while len(blob) % 4: blob.append(0)
    out = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(blob)) + b'BIN\0' + bytes(blob)
    path.write_bytes(out)

def build(team):
    doc, blob = read_glb(models / (team + '.glb'))
    out = []; total_in = total_out = 0
    for node in doc['nodes']:
        if 'mesh' not in node: continue
        name = node['name']; assert name == 'body' or name.startswith('tyre_'), name
        prim = doc['meshes'][node['mesh']]['primitives'][0]; at = prim['attributes']
        pos, nrm, uv, idx = (accessor(doc, blob, at['POSITION']), accessor(doc, blob, at['NORMAL']), accessor(doc, blob, at['TEXCOORD_0']), accessor(doc, blob, prim['indices']))
        tris = len(idx) // 3
        p, n, u, ix, err = simplify(pos, nrm, uv, idx, BODY_TRIS if name == 'body' else TYRE_TRIS, name == 'body')
        assert len(ix) >= 12, (team, name, 'simplified to nothing')
        out.append((name, p, n, u, ix)); total_in += tris; total_out += len(ix) // 3
        print(f'  {team:12s} {name:18s} {tris:6d} -> {len(ix) // 3:5d} tris  err {err:.4f}')
    path = models / (team + '-lod.glb'); write_glb(path, out)
    print(f'{team}: {total_in} -> {total_out} tris ({100 * total_out / total_in:.1f}%), {path.stat().st_size} bytes')
    return path.stat().st_size

if __name__ == '__main__':
    teams = sys.argv[1:] or TEAMS
    print('total bytes', sum(build(t) for t in teams))
