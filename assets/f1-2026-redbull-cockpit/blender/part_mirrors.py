"""PART C - RB22 wing mirrors: housings, rubber bezels, aerofoil stalks (run via build.py, RB22_PARTS=halo,tub,mirrors).

REPLACES (object names kept; the game does not reference them by name). Old triangles in brackets, per side:
  RB22_mirror_case_left/right          [92]   blocky box behind the glass
  RB22_rubber_mirror_frame_left/right  [192]  flat bars straddling the glass plane (they hid ~9% of the glass)
  RB22_mirror_wing_support_left/right  [288]  plain 20 mm round tube struts
UNCHANGED, ABSOLUTELY: RB22_live_mirror_left/right (geometry, UVs, transform, name, extras, material). The part only
READS their eight vertices to derive the glass outline and plane.
WITH (all indexed, smooth-shaded, no modifiers, deterministic, left built then mirrored in y for the right):
  case    smooth teardrop pod, 11 rings x 32: a dished rear rim face (carbon) around the bezel, a rounded rim crest,
          then an ellipsoid-like taper to a nose that sweeps inboard/down (plan-view teardrop). Outer shell navy paint
          (RB22_tub_paint), rear rim face + underside carbon (RB22_tub_carbon, world-scale planar UVs, 28 mm tile).
          Everything sits >= 1.6 mm BEHIND the glass plane, so it can never overlap or z-fight the glass.
  frame   thin rounded rubber bezel (Material_2) built from rings that follow the glass outline offset along its
          normals: inner lip 0.6 mm outside the glass edge and 1.6 mm behind the plane, crest 1.5 mm proud at 3.5 mm
          out (parallax at the 31 degree view angle keeps the glass edge unoccluded), rolling back into the pod rim.
          A 32-triangle backing plate behind the glass hides the hollow pod.
  stalk   aerofoil-section strut (3:1 flattened ellipse, sharpened outboard trailing edge, 29 x 9.8 mm), same start
          point and path as the old tube, flaring into fillets at the tub end and the pod end (navy paint).
MATERIALS: none added (reuses Material_2, RB22_tub_paint, RB22_tub_carbon). No new textures.
TRIANGLES: see ctx result / verifier (net about +1.7k).
"""
import math
import bpy
from mathutils import Vector

LIVE = "RB22_live_mirror_left"
TILE = 0.022
N_RING = 32
N_STALK = 14


# ------------------------------------------------------------------ small mesh container
class M:
    def __init__(self):
        self.P, self.F, self.Mt = [], [], []

    def v(self, p):
        self.P.append((float(p[0]), float(p[1]), float(p[2])))
        return len(self.P) - 1

    def normal(self, idx):
        n = Vector()
        for k in range(len(idx)):
            a, b = Vector(self.P[idx[k]]), Vector(self.P[idx[(k + 1) % len(idx)]])
            n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
        return n

    def face(self, idx, mat=0, want=None):
        idx = list(idx)
        if want is not None and self.normal(idx).dot(Vector(want)) < 0:
            idx.reverse()
        self.F.append(idx)
        self.M_append(mat)

    def M_append(self, mat):
        self.Mt.append(mat)

    def loft(self, rings, mat=lambda i, j: 0):
        """closed rings of 3-tuples; returns vertex ids and the face index range."""
        ids = [[self.v(p) for p in r] for r in rings]
        a = len(self.F)
        for i in range(len(ids) - 1):
            n = len(ids[i])
            for j in range(n):
                j2 = (j + 1) % n
                self.F.append([ids[i][j], ids[i][j2], ids[i + 1][j2], ids[i + 1][j]])
                self.Mt.append(mat(i, j))
        return ids, a

    def fan(self, ids_ring, centre, want, mat=0, reuse=False):
        """cap a ring with a centre vertex (ring vertices are duplicated so the cap keeps a hard edge)."""
        vs = [self.v(self.P[k]) for k in ids_ring] if not reuse else list(ids_ring)
        c = self.v(centre)
        for k in range(len(vs)):
            self.face([vs[k], vs[(k + 1) % len(vs)], c], mat, want)

    def flip_all_unless(self, face_index, want):
        if self.normal(self.F[face_index]).dot(Vector(want)) < 0:
            for f in self.F:
                f.reverse()

    def mirrored(self):
        m = M()
        m.P = [(x, -y, z) for x, y, z in self.P]
        m.F = [list(reversed(f)) for f in self.F]
        m.Mt = list(self.Mt)
        return m


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ glass outline -> ring sampler
def read_glass():
    me = bpy.data.objects[LIVE].data
    gx = sum(v.co.x for v in me.vertices) / len(me.vertices)
    pts = [Vector((v.co.y, v.co.z)) for v in me.vertices]
    c = sum(pts, Vector((0, 0))) / len(pts)
    pts.sort(key=lambda p: math.atan2(p.y - c.y, p.x - c.x))   # CCW in (y, z); deterministic
    return gx, c, pts


def sampler(pts, c):
    """N_RING samples on the outline polygon: (point, miter normal, polar angle about the centre)."""
    n = len(pts)
    enorm, seg = [], []
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        e = b - a
        L = e.length
        e /= L
        enorm.append(Vector((e.y, -e.x)))                     # outward for CCW
        seg.append(8 if L > 0.1 else (2 if L > 0.016 else 3))
    assert sum(seg) == N_RING, seg
    out = []
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        n0, n1 = enorm[i - 1], enorm[i]
        miter = (n0 + n1) / (1.0 + n0.dot(n1))
        for k in range(seg[i]):
            p = a.lerp(b, k / seg[i])
            out.append((p, miter if k == 0 else n1, math.atan2(p.y - c.y, p.x - c.x)))
    return out


def ring(samples, gx, c, d, xoff, w=0.0, ell=None):
    pts = []
    for p, nrm, phi in samples:
        q = p + nrm * d
        if w > 0.0:
            a, b, ne, dy, dz = ell
            cp, sp = math.cos(phi), math.sin(phi)
            r = (abs(cp / a) ** ne + abs(sp / b) ** ne) ** (-1.0 / ne)
            e = Vector((c.x + dy + r * cp, c.y + dz + r * sp))
            q = q * (1.0 - w) + e * w
        pts.append((gx + xoff, q.x, q.y))
    return pts


# (d, xoff) profile of the rubber bezel, from the inner wall to where it rolls into the pod rim
BEZEL = [(0.0006, 0.0045), (0.0006, 0.0016), (0.0018, -0.0006), (0.0035, -0.0015),
         (0.0055, -0.0006), (0.0072, 0.0018), (0.0085, 0.0050)]
# pod rings after the bezel: (d, xoff, w, (a, b, n, dy, dz)); a,b are half sizes of the superellipse
POD = [(0.0085, 0.0050, 0.0, None),
       (0.0085, 0.0042, 0.55, (0.0975, 0.0305, 3.4, 0.0, 0.0)),
       (0.0085, 0.0040, 1.0, (0.1025, 0.0322, 3.2, 0.0, 0.0)),
       (0.0085, 0.0075, 1.0, (0.1038, 0.0330, 3.0, 0.0, 0.0)),
       (0.0085, 0.0150, 1.0, (0.1040, 0.0330, 2.9, 0.0, 0.0)),
       (0.0085, 0.0300, 1.0, (0.1008, 0.0318, 2.7, -0.0020, -0.0010)),
       (0.0085, 0.0450, 1.0, (0.0925, 0.0287, 2.5, -0.0045, -0.0025)),
       (0.0085, 0.0580, 1.0, (0.0800, 0.0240, 2.3, -0.0075, -0.0040)),
       (0.0085, 0.0690, 1.0, (0.0630, 0.0178, 2.15, -0.0110, -0.0055)),
       (0.0085, 0.0775, 1.0, (0.0440, 0.0108, 2.05, -0.0150, -0.0065)),
       (0.0085, 0.0830, 1.0, (0.0210, 0.0048, 2.0, -0.0185, -0.0072))]
NOSE = (-0.0200, -0.0075, 0.0850)       # dy, dz, xoff of the nose fan centre


def build_frame(samples, gx, c):
    m = M()
    rings = [ring(samples, gx, c, d, x) for d, x in BEZEL]
    ids, a0 = m.loft(rings)
    # orientation: the crest segment at the top must face the driver (-x) and up
    top = max(range(N_RING), key=lambda j: rings[0][j][2])
    m.flip_all_unless(a0 + 3 * N_RING + top, (-1.0, 0.0, 0.2))
    m.fan(ids[0], tuple(sum((Vector(m.P[k]) for k in ids[0]), Vector()) / N_RING), (-1.0, 0.0, 0.0), 0)
    return m


def build_case(samples, gx, c):
    m = M()
    rings = [ring(samples, gx, c, d, x, w, e) for d, x, w, e in POD]
    ids, a0 = m.loft(rings, mat=lambda i, j: 1 if i <= 1 else 0)     # rim face = carbon
    top = max(range(N_RING), key=lambda j: rings[3][j][2])
    m.flip_all_unless(a0 + 3 * N_RING + top, (0.0, 0.0, 1.0))
    centre = (gx + NOSE[2], c.x + NOSE[0], c.y + NOSE[1])
    m.fan(ids[-1], centre, (1.0, 0.0, 0.0), 0)
    # underside carbon
    for k, f in enumerate(m.F):
        if m.normal(f).normalized().z < -0.5:
            m.Mt[k] = 1
    return m


def build_stalk(path):
    m = M()
    t_list = [0.0, 0.02, 0.06, 0.12, 0.22, 0.38, 0.55, 0.72, 0.84, 0.92, 0.97, 1.0]
    cum = [0.0]
    for a, b in zip(path, path[1:]):
        cum.append(cum[-1] + (b - a).length)
    total = cum[-1]

    def at(s):
        d = s * total
        i = 0
        while i < len(path) - 2 and cum[i + 1] < d:
            i += 1
        f = (d - cum[i]) / (cum[i + 1] - cum[i])
        return path[i].lerp(path[i + 1], f)

    rings = []
    for s in t_list:
        e = 0.004 / total
        p = at(s)
        t = (at(min(s + e, 1.0)) - at(max(s - e, 0.0))).normalized()
        mm = (Vector((0, 1, 0)) - t * t.y).normalized()          # major axis: lateral, flat blade
        nn = t.cross(mm).normalized()
        fb = 1.0 - smoothstep(0.0, 0.16, s)
        fe = smoothstep(0.78, 0.97, s)
        A = 0.0145 * (1 + 0.40 * fb + 0.35 * fe)
        B = 0.0049 * (1 + 0.55 * fb + 0.45 * fe)
        r = []
        for k in range(N_STALK):
            th = 2 * math.pi * k / N_STALK
            cth, sth = math.cos(th), math.sin(th)
            b = B * sth * (1.0 - 0.45 * max(0.0, cth) ** 2)       # sharper outboard trailing edge
            r.append(tuple(p + mm * (A * cth) + nn * b))
        rings.append(r)
    ids, a0 = m.loft(rings)
    m.fan(ids[0], tuple(sum((Vector(q) for q in rings[0]), Vector()) / N_STALK), (-1, 0, 0), 0)
    m.fan(ids[-1], tuple(sum((Vector(q) for q in rings[-1]), Vector()) / N_STALK), (1, 0, 0), 0)
    # orientation by signed volume (closed mesh)
    vol = 0.0
    for f in m.F:
        for k in range(1, len(f) - 1):
            vol += Vector(m.P[f[0]]).dot(Vector(m.P[f[k]]).cross(Vector(m.P[f[k + 1]])))
    if vol < 0:
        for f in m.F:
            f.reverse()
    return m


def old_path():
    """Ring centres of the old round strut (13 rings, 13 vertices each, sorted by x) + a short buried extension."""
    me = bpy.data.objects["RB22_mirror_wing_support_left"].data
    vs = sorted((v.co.copy() for v in me.vertices), key=lambda v: (round(v.x, 6), v.y, v.z))
    n = len(vs) // 13
    path = [sum(vs[13 * i:13 * i + 13], Vector()) / 13 for i in range(n)]
    d = (path[-1] - path[-2]).normalized()
    path.append(path[-1] + d * 0.020)
    return path


# ------------------------------------------------------------------ scene plumbing
def lin_uv(m, faces_uv=True):
    """per-loop planar world-scale UVs from each face's dominant normal axis."""
    uvs = []
    for f in m.F:
        n = m.normal(f)
        ax = max(range(3), key=lambda i: abs(n[i]))
        loop = []
        for k in f:
            p = m.P[k]
            if ax == 0:
                loop.append((p[1] / TILE, p[2] / TILE))
            elif ax == 2:
                loop.append((p[0] / TILE, p[1] / TILE))
            else:
                loop.append((p[0] / TILE, p[2] / TILE))
        uvs.append(loop)
    return uvs


def replace(name, m, mats):
    old = bpy.data.objects[name]
    cols = list(old.users_collection) or [bpy.context.scene.collection]
    oldme = old.data
    tris_old = sum(len(p.vertices) - 2 for p in oldme.polygons)
    bpy.data.objects.remove(old, do_unlink=True)
    if oldme.users == 0:
        bpy.data.meshes.remove(oldme)
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.P, [], m.F)
    for mt in mats:
        me.materials.append(mt)
    uvs = lin_uv(m)
    layer = me.uv_layers.new(name="UVMap")
    for poly, mi, uv in zip(me.polygons, m.Mt, uvs):
        poly.material_index = mi
        poly.use_smooth = True
        for li, u in zip(poly.loop_indices, uv):
            layer.data[li].uv = u
    me.update()
    ob = bpy.data.objects.new(name, me)
    for c in cols:
        c.objects.link(ob)
    return tris_old, sum(len(p.vertices) - 2 for p in me.polygons)


def apply(ctx):
    rubber = bpy.data.materials["Material_2"]
    paint = bpy.data.materials["RB22_tub_paint"]
    carbon = bpy.data.materials["RB22_tub_carbon"]
    gx, c, pts = read_glass()
    samples = sampler(pts, c)
    builds = {
        "RB22_mirror_case_%s": (build_case(samples, gx, c), [paint, carbon]),
        "RB22_rubber_mirror_frame_%s": (build_frame(samples, gx, c), [rubber]),
        "RB22_mirror_wing_support_%s": (build_stalk(old_path()), [paint]),
    }
    log = {}
    for pattern, (left, mats) in builds.items():
        for side, mesh in (("left", left), ("right", left.mirrored())):
            o, n = replace(pattern % side, mesh, mats)
            k = pattern % "*"
            log.setdefault(k, [0, 0])
            log[k][0] += o
            log[k][1] += n
    return {"parts": log, "old_tris": sum(v[0] for v in log.values()), "new_tris": sum(v[1] for v in log.values())}
