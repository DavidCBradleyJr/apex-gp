"""PART A - RB22 halo hoop + centre pylon (run via build.py, RB22_PARTS=halo).

REPLACES (object names are kept; the game does not reference them by name):
  RB22_blue_halo_with_carbon_underside  1,680 tris  round 88 mm tube, vertex-colour blue/carbon
  RB22_dark_halo_pillar                   552 tris  38 mm round rod
  RB22_blue_halo_fairing                  552 tris  32 mm round rod
WITH (all indexed, smooth-shaded, no modifiers, no UV/vertex-colour/texture):
  RB22_blue_halo_with_carbon_underside  hoop, same centreline (read back from the old mesh, Catmull-Rom
        resampled: 18 mm segments where it is in view, 45 mm behind the driver), 20-point teardrop section
        96 x 68 mm (1.41:1), widening to ~1.5x fore-aft with a +10% height bulge at the front junction.
        Two material slots: 0 paint (top/outer), 1 carbon (underside + driver-facing inner face).
  RB22_dark_halo_pillar                 blade pylon, 28 mm wide x ~100 mm deep, tapering, flaring into the
        hoop (top) and the chassis (base). Carbon material.
  RB22_blue_halo_fairing                painted junction cover (paint material) on the upper ~45% of the
        pylon, cuff-blended into it, buried in the hoop.
MATERIALS: +2 new (RB22_halo_paint #0e1631 rough 0.45, RB22_halo_carbon #121418 rough 0.35); old
        Material_38 becomes unused (not exported) -> net +1. No new textures.
TRIANGLES: see the verifier (net about +1.4k).
"""
import math
import bpy
import bmesh
from mathutils import Vector

HOOP, PYLON, COVER = "RB22_blue_halo_with_carbon_underside", "RB22_dark_halo_pillar", "RB22_blue_halo_fairing"

# --- parameters ---------------------------------------------------------------------------
M_HOOP = 20
A_HOOP, B_HOOP = 0.048, 0.034            # half width (fore-aft, plan-normal) x half height
STEP_NEAR, STEP_FAR = 0.018, 0.045
M_BLADE = 16
PYL_BASE = Vector((0.895, 0.0, 0.690))
PYL_TOP = Vector((0.672, 0.0, 1.108))    # inside the hoop (hoop centre z ~1.107)
W_MID = 0.028                            # blade width seen from the driver
CARBON_THETA0 = math.atan2(-0.8, 0.6)


def lin(hexstr):
    c = [int(hexstr[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c] + [1.0]


def get_mat(name, hexstr, rough, metal):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = lin(hexstr)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def read_centreline(obj, stride=13, per=12):
    me = obj.data
    pts = []
    for i in range(len(me.vertices) // stride):
        c = Vector()
        for j in range(per):
            c += me.vertices[i * stride + j].co
        pts.append(c / per)
    return pts


def catmull(p0, p1, p2, p3, t):
    t2, t3 = t * t, t * t * t
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)


def resample_half(pts):
    """pts: rear(+y) ... front centre ... ; half path from the front centre to the rear end, then mirrored."""
    n = len(pts)
    mid = n // 2                       # y == 0 control point
    half = pts[mid:]                   # centre -> rear(-y)
    ext = [half[0] + (half[0] - half[1])] + half + [half[-1] + (half[-1] - half[-2])]
    dense = []
    for i in range(1, len(ext) - 2):
        for k in range(60):
            dense.append(catmull(ext[i - 1], ext[i], ext[i + 1], ext[i + 2], k / 60.0))
    dense.append(half[-1])
    cum = [0.0]
    for a, b in zip(dense, dense[1:]):
        cum.append(cum[-1] + (b - a).length)
    out = [dense[0]]
    s, idx = 0.0, 0
    total = cum[-1]
    while True:
        x = out[-1].x
        step = STEP_FAR + (STEP_NEAR - STEP_FAR) * smoothstep(0.05, 0.30, x)
        s += step
        if s >= total - 0.5 * STEP_FAR:
            break
        while cum[idx + 1] < s:
            idx += 1
        f = (s - cum[idx]) / max(cum[idx + 1] - cum[idx], 1e-9)
        out.append(dense[idx].lerp(dense[idx + 1], f))
    out.append(dense[-1])
    return out  # centre -> rear(-y)


def loft(bm, rings, closed_cap_first=False, closed_cap_last=False, face_mat=None):
    """rings: list of lists of Vector (same length M). Returns list of faces. Caps use duplicated vertices."""
    M = len(rings[0])
    cen = [sum(r, Vector()) / M for r in rings]
    vr = [[bm.verts.new(p) for p in r] for r in rings]

    def face(vs, want, smooth):
        n = (vs[1].co - vs[0].co).cross(vs[-1].co - vs[0].co)
        if n.dot(want) < 0:
            vs = vs[::-1]
        f = bm.faces.new(vs)
        f.smooth = smooth
        return f
    for i in range(len(vr) - 1):
        for k in range(M):
            k2 = (k + 1) % M
            quad = [vr[i][k], vr[i][k2], vr[i + 1][k2], vr[i + 1][k]]
            want = sum((v.co for v in quad), Vector()) / 4 - (cen[i] + cen[i + 1]) / 2
            f = face(quad, want, True)
            if face_mat:
                f.material_index = face_mat(i, k)

    def cap(ring, away):
        vs = [bm.verts.new(p) for p in ring]
        c = bm.verts.new(sum(ring, Vector()) / M)
        for k in range(M):
            face([vs[k], vs[(k + 1) % M], c], away, False)
    if closed_cap_first:
        cap(rings[0], cen[0] - cen[1])
    if closed_cap_last:
        cap(rings[-1], cen[-1] - cen[-2])


def finish(bm, name, mats, old):
    cols = list(old.users_collection) or [bpy.context.scene.collection]
    oldmesh = old.data
    bpy.data.objects.remove(old, do_unlink=True)
    if oldmesh.users == 0:
        bpy.data.meshes.remove(oldmesh)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    for c in cols:
        c.objects.link(ob)
    return ob, me


def hoop_rings(path):
    rings, meta = [], []
    C = Vector((0.10, 0.0, 0.0))
    n = len(path)
    for i, p in enumerate(path):
        t = (path[min(i + 1, n - 1)] - path[max(i - 1, 0)]).normalized()
        nh = Vector((-t.y, t.x, 0.0)).normalized()
        if nh.dot(Vector((C.x - p.x, C.y - p.y, 0.0))) < 0:
            nh = -nh
        up = (Vector((0, 0, 1)) - t * t.z).normalized()
        g = math.exp(-(p.y / 0.11) ** 2)          # junction bulge, front centre only
        A = A_HOOP * (1 + 0.55 * g)
        B = B_HOOP * (1 + 0.10 * g)
        ring = []
        for k in range(M_HOOP):
            th = 2 * math.pi * k / M_HOOP
            c, s = math.cos(th), math.sin(th)
            outer = max(0.0, -c)
            a = A * c * (1 + 0.16 * outer)
            b = B * s * (1 - 0.28 * outer * outer)
            ring.append(p + nh * a + up * b)
        rings.append(ring)
    return rings


def build_hoop(old):
    ctrl = read_centreline(old)
    half = resample_half(ctrl)                       # centre -> rear(-y)
    mirror = [Vector((p.x, -p.y, p.z)) for p in half[1:]]
    path = list(reversed(mirror)) + half            # rear(+y) -> centre -> rear(-y)
    rings = hoop_rings(path)

    def carbon(i, k):
        th = 2 * math.pi * (k + 0.5) / M_HOOP
        return 1 if math.cos(th - CARBON_THETA0) > 0.15 else 0
    bm = bmesh.new()
    loft(bm, rings, True, True, carbon)
    return finish(bm, HOOP, [bpy.data.materials["RB22_halo_paint"], bpy.data.materials["RB22_halo_carbon"]], old)


S_RINGS = [0.0, 0.025, 0.06, 0.11, 0.17, 0.26, 0.38, 0.52, 0.64, 0.74, 0.81, 0.87, 0.92, 0.955, 0.985, 1.0]


def blade_ring(s, mscale_w=1.0, mscale_l=1.0):
    T = (PYL_TOP - PYL_BASE)
    L = T.length
    t = T / L
    d = Vector((-t.z, 0.0, t.x))          # perpendicular in the xz plane
    if d.x < 0:
        d = -d                            # points forward (+x)
    yv = Vector((0, 1, 0))
    centre = PYL_BASE + T * s
    depth = (0.108 - 0.030 * s) * 0.5     # half depth, tapering to the top
    width = W_MID + 0.008 * (1 - s)
    # chassis flare (base) and hoop flare (top)
    fb = smoothstep(0.17, 0.0, s)
    ft = smoothstep(0.74, 0.97, s)
    width *= 1 + 0.9 * fb + 0.75 * ft
    depth *= 1 + 0.22 * fb + 0.28 * ft
    if s >= 0.985:
        k = (s - 0.985) / 0.015
        width *= 1 - 0.55 * k
        depth *= 1 - 0.35 * k
    width *= mscale_w
    depth *= mscale_l
    ring = []
    for k in range(M_BLADE):
        th = 2 * math.pi * k / M_BLADE
        u, v = math.cos(th), math.sin(th)
        fwd = max(0.0, u)
        vv = v * (width * 0.5) * (1 - 0.55 * fwd ** 1.5)   # pointed leading edge, rounded eye-facing edge
        ring.append(centre + d * (u * depth + 0.12 * depth) + yv * vv)
    return ring


def build_pylon(old):
    rings = [blade_ring(s) for s in S_RINGS]
    bm = bmesh.new()
    loft(bm, rings, True, True)
    return finish(bm, PYLON, [bpy.data.materials["RB22_halo_carbon"]], old)


def build_cover(old):
    ss = [s for s in S_RINGS if s >= 0.50]
    rings = []
    for s in ss:
        m = 0.97 + 0.10 * smoothstep(0.50, 0.66, s)
        rings.append(blade_ring(s, m, 1 + 0.045 * smoothstep(0.50, 0.66, s)))
    bm = bmesh.new()
    loft(bm, rings, False, True)
    return finish(bm, COVER, [bpy.data.materials["RB22_halo_paint"]], old)


def apply(ctx):
    get_mat("RB22_halo_paint", "#0e1631", 0.45, 0.10)
    get_mat("RB22_halo_carbon", "#121418", 0.35, 0.0)
    old = {n: bpy.data.objects[n] for n in (HOOP, PYLON, COVER)}
    removed_tris = sum(len(p.vertices) - 2 for o in old.values() for p in o.data.polygons)
    oldmat = [s.material for s in old[HOOP].material_slots]
    h, hm = build_hoop(old[HOOP])
    p, pm = build_pylon(old[PYLON])
    c, cm = build_cover(old[COVER])
    for m in oldmat:
        if m and m.name == "Material_38" and m.users == 0:
            bpy.data.materials.remove(m)
    new_tris = sum(len(q.vertices) - 2 for me in (hm, pm, cm) for q in me.polygons)
    return {"removed_tris": removed_tris, "new_tris": new_tris,
            "hoop_tris": len(hm.polygons), "pylon_tris": len(pm.polygons), "cover_tris": len(cm.polygons)}
