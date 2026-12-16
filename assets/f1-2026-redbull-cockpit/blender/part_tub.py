"""PART B - RB22 cockpit tub: inner walls, side padding, rolled rim + shoulder deck, front bulkhead/cowl,
front surround deck, front padded lip (run via build.py, RB22_PARTS=halo,tub).

REPLACES (object names kept; the game does not reference them by name). Old triangles in brackets:
  RB22_inside_carbon_wall_left/right       [10]   flat quad strips
  RB22_removable_side_padding_left/right  [648]   plain 8-point tubes
  RB22_body_shoulder_edge_left/right      [648]   tube on the outer shoulder edge
  RB22_outer_blue_shoulder_left/right       [8]   flat strips
  RB22_padding_lip                        [648]   front pad
  RB22_forward_black_bulkhead              [16]   flat plane
  RB22_navy_front_deck                    [112]   8x9 grid
  RB22_floor / RB22_seat                          UNCHANGED (never visible from the driver camera)
WITH (all indexed, smooth-shaded, modifiers not used, no animation):
  walls      curved inner skin with a 5 mm longitudinal moulding step, bulging 7 mm, carbon-weave UVs in
             world scale (28 mm tile = 4 tows of 7 mm).
  pads       superellipse moulded foam pads (rear headrest 52 mm, tapering to 44 mm), three 3 mm panel
             seams (x = -0.32, -0.05, 0.22), rounded ends. Same inner extent as the old pads (eye clearance).
  rim/deck   RB22_outer_blue_shoulder = painted navy rolled cockpit rim (r 17.5 mm, carbon inner return)
             blending into a cambered shoulder deck; RB22_body_shoulder_edge = rolled outer edge (r 16.5 mm).
  bulkhead   dished carbon panel with a raised instrument cowl (22 mm) and two panel grooves, carbon UVs.
  deck       RB22_navy_front_deck = crowned painted deck with rolled rear/side edges (paint band) and the
             original central crest; the x = 1.07 front row matches the old mesh.
  lip        padded front rim (arched, bevelled) in the pad fabric.
MATERIALS (+3): RB22_tub_carbon (1 JPEG, 1024^2, repeat), RB22_tub_fabric (charcoal, rough 0.8, sheen),
             RB22_tub_paint (navy, rough 0.3). Old Material_4 becomes unused (not exported).
TEXTURE: blender/textures/rb22_tub_carbon_weave.jpg, generated procedurally here with numpy (2/2 twill).
Deterministic and idempotent: the part rebuilds everything from the freshly imported source each run.
"""
import math
import os
import bisect
import numpy as np
import bpy
from mathutils import Vector

TILE = 0.022        # one carbon tile in metres (4 tows x 5.5 mm)


# ------------------------------------------------------------------ helpers
def lin(hexstr):
    c = [int(hexstr[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c] + [1.0]


def lerp(a, b, t):
    return a + (b - a) * t


def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


class Curve:
    """Cardinal cubic Hermite through (x, v...) rows."""
    def __init__(self, rows):
        self.x = [r[0] for r in rows]
        self.v = [np.array(r[1:], float) for r in rows]
        n = len(rows)
        self.m = []
        for i in range(n):
            a, b = max(i - 1, 0), min(i + 1, n - 1)
            self.m.append((self.v[b] - self.v[a]) / (self.x[b] - self.x[a]))

    def __call__(self, x):
        xs = self.x
        x = min(max(x, xs[0]), xs[-1])
        i = min(max(bisect.bisect_right(xs, x) - 1, 0), len(xs) - 2)
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        t2, t3 = t * t, t * t * t
        v = ((2 * t3 - 3 * t2 + 1) * self.v[i] + (t3 - 2 * t2 + t) * h * self.m[i]
             + (-2 * t3 + 3 * t2) * self.v[i + 1] + (t3 - t2) * h * self.m[i + 1])
        return [float(q) for q in v]


# opening geometry read from the original meshes (left side, y > 0)
RIM = Curve([(-0.55, 0.320, 0.878), (-0.23, 0.309, 0.857), (0.18, 0.286, 0.794),
             (0.46, 0.276, 0.758), (0.65, 0.270, 0.746), (0.697, 0.267, 0.728)])
OUTER = Curve([(-0.55, 0.431, 0.852), (-0.23, 0.419, 0.841), (0.18, 0.386, 0.798),
               (0.46, 0.367, 0.785), (0.65, 0.323, 0.760)])
WALL_BOT = Curve([(-0.55, 0.304), (-0.23, 0.294), (0.18, 0.272), (0.46, 0.262), (0.65, 0.224), (0.783, 0.222)])
BULK_X0, BULK_X1, BULK_ZT, BULK_ZB = 0.697, 0.783, 0.728, 0.338
X_REAR, X_FRONT = -0.55, 0.65


class Mesh:
    def __init__(self, uv=False):
        self.P, self.UV, self.F, self.M = [], [], [], []
        self.uv = uv

    def v(self, p, uv=(0.0, 0.0)):
        self.P.append((float(p[0]), float(p[1]), float(p[2])))
        self.UV.append((float(uv[0]), float(uv[1])))
        return len(self.P) - 1

    def _normal(self, idx):
        n = Vector()
        for k in range(len(idx)):
            a, b = Vector(self.P[idx[k]]), Vector(self.P[idx[(k + 1) % len(idx)]])
            n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
        return n

    def f(self, idx, mat=0, want=None):
        idx = list(idx)
        if want is not None and self._normal(idx).dot(want) < 0:
            idx.reverse()
        self.F.append(idx)
        self.M.append(mat)

    def orient_range(self, a, b, want):
        s = Vector()
        for i in range(a, b):
            s += self._normal(self.F[i])
        if s.dot(want) < 0:
            for i in range(a, b):
                self.F[i].reverse()

    def grid(self, pts, uvs=None, mat=lambda i, j: 0, closed=False):
        """pts[i][j]; quads (i,j)-(i,j+1)-(i+1,j+1)-(i+1,j). Returns face range."""
        ids = [[self.v(p, uvs[i][j] if uvs else (0, 0)) for j, p in enumerate(row)] for i, row in enumerate(pts)]
        a = len(self.F)
        for i in range(len(ids) - 1):
            n = len(ids[i])
            for j in range(n if closed else n - 1):
                j2 = (j + 1) % n
                self.f([ids[i][j], ids[i][j2], ids[i + 1][j2], ids[i + 1][j]], mat(i, j))
        return a, len(self.F), ids

    def mirrored(self):
        m = Mesh(self.uv)
        m.P = [(x, -y, z) for x, y, z in self.P]
        m.UV = list(self.UV)
        m.F = [list(reversed(f)) for f in self.F]
        m.M = list(self.M)
        return m


def tube(mesh, rings, mat=0, cap_first=True, cap_last=True, uvs=None):
    """closed rings (list of lists of 3-tuples). Outward by ring centroid."""
    cen = [sum((Vector(p) for p in r), Vector()) / len(r) for r in rings]
    ids = [[mesh.v(p, uvs[i][j] if uvs else (0, 0)) for j, p in enumerate(r)] for i, r in enumerate(rings)]
    n = len(rings[0])
    for i in range(len(rings) - 1):
        c = (cen[i] + cen[i + 1]) / 2
        for j in range(n):
            j2 = (j + 1) % n
            q = [ids[i][j], ids[i][j2], ids[i + 1][j2], ids[i + 1][j]]
            qc = sum((Vector(mesh.P[k]) for k in q), Vector()) / 4
            mesh.f(q, mat, want=qc - c)
    for first, ring_i, other in ((cap_first, 0, 1), (cap_last, len(rings) - 1, len(rings) - 2)):
        if first:
            away = cen[ring_i] - cen[other]
            ctr = mesh.v(cen[ring_i])
            for j in range(n):
                mesh.f([ids[ring_i][j], ids[ring_i][(j + 1) % n], ctr], mat, want=away)


def superellipse(m, n):
    out = []
    for k in range(m):
        t = 2 * math.pi * k / m
        c, s = math.cos(t), math.sin(t)
        out.append((math.copysign(abs(c) ** (2 / n), c), math.copysign(abs(s) ** (2 / n), s)))
    return out


# ------------------------------------------------------------------ materials / texture
def make_weave(path):
    N, T = 1024, 256
    yy, xx = np.mgrid[0:N, 0:N]
    i, j = xx // T, yy // T
    fx, fy = (xx % T) / T, (yy % T) / T
    warp = ((i + j) % 4) < 2                       # 2/2 twill: vertical tow on top
    rng = np.random.default_rng(22)
    phase = rng.random((4, 4))
    def cyl(f):
        return np.sin(np.pi * np.clip(f, 0, 1)) ** 0.55
    def ends(f):                                   # tow dips under its neighbour at each end
        return 1 - 0.38 * (1 - smooth(f, 0.0, 0.2)) - 0.38 * (1 - smooth(1 - f, 0.0, 0.2))
    def smooth(f, a, b):
        t = np.clip((f - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)
    ph = phase[j % 4, i % 4]
    fib_w = 0.5 + 0.5 * np.sin(2 * np.pi * (fx * 26 + ph * 6))     # fibres of a vertical tow vary across x
    fib_f = 0.5 + 0.5 * np.sin(2 * np.pi * (fy * 26 + ph * 6))
    wa = cyl(fx) * (0.84 + 0.16 * fib_w) * ends(fy)
    we = cyl(fy) * (0.84 + 0.16 * fib_f) * ends(fx)
    shade = np.where(warp, wa, we)
    base = np.where(warp, 27.0, 17.0)               # sRGB 0-255, near-black carbon, low-contrast twill
    lum = 8 + (base - 8) * shade
    img = np.stack([lum * 0.97, lum * 0.99, lum * 1.05], axis=-1) / 255.0
    rgba = np.concatenate([img, np.ones((N, N, 1))], axis=-1)[::-1]  # image rows go bottom-up
    os.makedirs(os.path.dirname(path), exist_ok=True)
    old = bpy.data.images.get("rb22_tub_carbon_weave.jpg")
    if old:
        bpy.data.images.remove(old)
    im = bpy.data.images.new("rb22_tub_carbon_weave.jpg", N, N, alpha=False)
    im.pixels.foreach_set(rgba.astype(np.float32).ravel())
    im.filepath_raw = path
    im.file_format = "JPEG"
    im.save()
    bpy.data.images.remove(im)
    return bpy.data.images.load(path)


def get_mat(name):
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m


def make_materials(ctx):
    img = make_weave(os.path.join(ctx["base"], "blender", "textures", "rb22_tub_carbon_weave.jpg"))
    img.colorspace_settings.name = "sRGB"
    carbon = get_mat("RB22_tub_carbon")
    nt = carbon.node_tree
    b = nt.nodes["Principled BSDF"]
    for n in list(nt.nodes):
        if n.type == "TEX_IMAGE":
            nt.nodes.remove(n)
    tx = nt.nodes.new("ShaderNodeTexImage")
    tx.image = img
    tx.interpolation = "Linear"
    tx.extension = "REPEAT"
    nt.links.new(tx.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.38
    b.inputs["Metallic"].default_value = 0.0

    fab = get_mat("RB22_tub_fabric")
    b = fab.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin("#2b2d33")
    b.inputs["Roughness"].default_value = 0.8
    b.inputs["Metallic"].default_value = 0.0
    for key, val in (("Sheen Weight", 0.25), ("Sheen Roughness", 0.5), ("Sheen Tint", lin("#5a5c63"))):
        if key in b.inputs:
            b.inputs[key].default_value = val

    paint = get_mat("RB22_tub_paint")
    b = paint.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin("#14257a")
    b.inputs["Roughness"].default_value = 0.30
    b.inputs["Metallic"].default_value = 0.15
    return carbon, fab, paint


# ------------------------------------------------------------------ parts (left side unless noted)
T_WALL = [0, .03, .07, .12, .2, .28, .34, .385, .42, .455, .5, .58, .68, .78, .87, .94, 1.0]
XS_WALL = [round(-0.55 + 0.075 * k, 4) for k in range(17)] + [0.675, 0.697, 0.72, 0.745, 0.765, 0.78, 0.783]


def build_wall():
    m = Mesh(uv=True)
    pts, uvs = [], []
    for x in XS_WALL:
        if x <= BULK_X0:
            yt, zt = RIM(x)
            zt -= 0.002
        else:
            f = (x - BULK_X0) / (BULK_X1 - BULK_X0)
            yt, zt = lerp(0.267, 0.222, f), lerp(BULK_ZT, 0.34, f)
        yb, zb = WALL_BOT(x)[0], 0.335
        ring, uv, s = [], [], 0.0
        for t in T_WALL:
            y = lerp(yt, yb, t) - 0.007 * math.sin(math.pi * t) - 0.005 * math.exp(-((t - 0.42) / 0.03) ** 2)
            z = lerp(zt, zb, t)
            p = (x, y, z)
            if ring:
                s += (Vector(p) - Vector(ring[-1])).length
            ring.append(p)
            uv.append((x / TILE, s / TILE))
        pts.append(ring)
        uvs.append(uv)
    a, b, _ = m.grid(pts, uvs)
    m.orient_range(a, b, Vector((0, -1, 0)))
    return m


PAD_A = Curve([(-0.55, 0.026), (-0.25, 0.026), (0.2, 0.022), (0.65, 0.022)])
PAD_B = Curve([(-0.55, 0.026), (-0.25, 0.025), (0.2, 0.022), (0.65, 0.022)])
SEAMS = [-0.32, -0.05, 0.22]


def build_pad():
    m = Mesh()
    base = superellipse(16, 3.0)
    xs = [round(-0.55 + 0.06 * k, 4) for k in range(21)] + [0.65]
    xs = [x for x in xs if all(abs(x - s) > 0.012 for s in SEAMS)]
    for s in SEAMS:
        xs += [s + d for d in (-0.008, -0.004, 0.0, 0.004, 0.008)]
    xs = sorted(set(round(x, 5) for x in xs))
    rings = []

    def ring_at(x, scale):
        yin, zt = RIM(x)
        a, bh = PAD_A(x)[0], PAD_B(x)[0]
        g = 1 - 0.12 * sum(math.exp(-((x - s) / 0.0035) ** 2) for s in SEAMS)
        yc = yin - 0.026 + a
        return [(x, yc + a * g * scale * ux, zt + bh * g * scale * uy) for ux, uy in base]
    # rounded rear end, body, rounded front end
    rings = [[(X_REAR + d, p[1], p[2]) for p in ring_at(X_REAR, sc)] for d, sc in ((-0.014, 0.42), (-0.007, 0.78))]
    rings += [ring_at(x, 1.0) for x in xs]
    rings += [[(X_FRONT + d, p[1], p[2]) for p in ring_at(X_FRONT, sc)] for d, sc in ((0.007, 0.8), (0.014, 0.45))]
    tube(m, rings)
    return m


def build_rim_deck():
    """painted rolled rim (carbon inner return) + cambered shoulder deck. profile index -> material."""
    m = Mesh()
    R = 0.0175
    arc = [225, 205, 185, 165, 150, 125, 100, 75, 50, 25, 5, -15]
    pts = []
    xs = [round(-0.55 + 0.05 * k, 4) for k in range(25)]
    for x in xs:
        yin, zt = RIM(x)
        yo, zo = OUTER(x)
        cy, cz = yin + 0.020, zt
        ring = [(x, yin - 0.001, zt - 0.014)]
        for ph in arc:
            r = math.radians(ph)
            ring.append((x, cy + R * math.cos(r), cz + R * math.sin(r)))
        q = ring[-1]
        ey = max(yo - 0.016, q[1] + 0.006)
        ez = zo - 0.004
        for s in (0.25, 0.5, 0.75, 1.0):
            ring.append((x, lerp(q[1], ey, s), lerp(q[2], ez, s) + 0.003 * math.sin(math.pi * s)))
        pts.append(ring)
    # profile segment k (between ring points k and k+1): 0..4 carbon return, then paint
    a, b, _ = m.grid(pts, mat=lambda i, j: 1 if j <= 4 else 0)
    m.orient_range(a, b, Vector((0, 0, 1)))
    return m


def build_edge():
    m = Mesh()
    base = superellipse(12, 2.0)
    xs = [round(-0.55 + 0.05 * k, 4) for k in range(25)]

    def ring_at(x, sc):
        yo, zo = OUTER(x)
        cy, cz = yo - 0.010, zo - 0.004
        return [(x, cy + 0.0165 * sc * ux, cz + 0.0165 * sc * uy) for ux, uy in base]
    rings = [[(X_REAR - 0.012, p[1], p[2]) for p in ring_at(X_REAR, 0.5)], [(X_REAR - 0.005, p[1], p[2]) for p in ring_at(X_REAR, 0.85)]]
    rings += [ring_at(x, 1.0) for x in xs]
    rings += [[(X_FRONT + 0.006, p[1], p[2]) for p in ring_at(X_FRONT, 0.8)], [(X_FRONT + 0.012, p[1], p[2]) for p in ring_at(X_FRONT, 0.4)]]
    tube(m, rings)
    return m


def build_bulkhead():
    m = Mesh(uv=True)
    n = Vector((-0.977, 0.0, -0.215))
    zs = [0.0, 0.015, 0.03, 0.06, 0.1, 0.14, 0.2, 0.26, 0.31, 0.36, 0.40, 0.44, 0.5, 0.55, 0.61, 0.67, 0.73, 0.79, 0.85, 0.9, 0.95, 1.0]
    # extra rows resolve two 3 mm panel grooves at heights z = 0.44 and 0.385
    L = math.hypot(BULK_X1 - BULK_X0, BULK_ZT - BULK_ZB)
    def row_for_z(z):
        return (BULK_ZT - z) / (BULK_ZT - BULK_ZB)
    extra = [row_for_z(z0 + d) for z0 in (0.44, 0.385) for d in (-0.008, -0.004, 0.0, 0.004, 0.008)]
    bs = sorted(set([round(v, 5) for v in zs + extra if 0 <= v <= 1]))
    ncol = 21
    pts, uvs = [], []
    for bb in bs:
        x0, z0 = lerp(BULK_X0, BULK_X1, bb), lerp(BULK_ZT, BULK_ZB, bb)
        hw = lerp(0.267, 0.222, bb) + 0.012
        row, uv = [], []
        for k in range(ncol):
            u = -1 + 2 * k / (ncol - 1)
            y = hw * u
            q = (abs(y) / 0.13) ** 4 + (((z0 - 0.59) / 0.115)) ** 4
            bump = 0.022 * smoothstep(1.6, 0.8, q)
            groove = -0.003 * sum(math.exp(-((z0 - zg) / 0.003) ** 2) for zg in (0.44, 0.385))
            dish = 0.010 * (1 - u * u) * math.sin(math.pi * bb)
            d = bump + groove + dish
            p = Vector((x0, y, z0)) + n * d
            row.append((p.x, p.y, p.z))
            uv.append((y / TILE, bb * L / TILE))
        pts.append(row)
        uvs.append(uv)
    a, b, _ = m.grid(pts, uvs)
    m.orient_range(a, b, n)
    return m


# --- front deck
DZC = Curve([(0.65, 0.825), (0.71, 0.811), (0.77, 0.795), (0.83, 0.778), (0.89, 0.758), (0.95, 0.736), (1.01, 0.712), (1.07, 0.687)])
DZE = Curve([(0.65, 0.746), (0.71, 0.738), (0.77, 0.728), (0.83, 0.717), (0.89, 0.704), (0.95, 0.688), (1.01, 0.670), (1.07, 0.651)])
DW = Curve([(0.64, 0.27), (0.70, 0.26), (0.76, 0.25), (0.825, 0.24), (0.886, 0.23), (0.947, 0.22), (1.009, 0.21), (1.07, 0.2)])


def deck_z(x, y):
    zc, ze, w = DZC(x)[0], DZE(x)[0], DW(x)[0]
    cr = max(0.0, 0.075 * (x - 0.65))
    zb = zc - cr
    ay = abs(y)
    return zb - (zb - ze) * min(ay / w, 1.0) ** 2.3 + cr * math.exp(-(y / 0.04) ** 2)


def turtle(a0, a1, r, steps):
    """offsets (forward, down) along an arc turning from angle a0 to a1 (radians), radius r."""
    out, px, pz = [], 0.0, 0.0
    seg = r * abs(a1 - a0) / steps
    for k in range(1, steps + 1):
        al = lerp(a0, a1, k / steps)
        px += seg * math.cos(al)
        pz += seg * math.sin(al)
        out.append((px, pz))
    return out


def build_deck():
    m = Mesh()
    cols = [-1, -.85, -.7, -.55, -.4, -.28, -.18, -.1, -.04, 0, .04, .1, .18, .28, .4, .55, .7, .85, 1]
    xs = [0.645, 0.69, 0.745, 0.80, 0.86, 0.93, 1.0, 1.04, 1.07]
    rc = turtle(math.radians(11), math.radians(-80), 0.015, 3)   # rear rolled edge, (rearward, up)
    row_defs = [(xs[0], rc[2]), (xs[0], rc[1]), (xs[0], rc[0])] + [(x, None) for x in xs]
    pts = []
    for x, off in row_defs:
        w = DW(x)[0]
        slope = (deck_z(x, w) - deck_z(x, w - 0.01)) / 0.01
        sc = turtle(math.atan(slope), math.radians(-80), 0.012, 3)   # side rolled edge, (outward, up)
        left = [(x, -(w + ox), deck_z(x, w) + oz) for ox, oz in reversed(sc)]
        main = [(x, w * c, deck_z(x, w * c)) for c in cols]
        right = [(x, w + ox, deck_z(x, w) + oz) for ox, oz in sc]
        row = left + main + right
        if off is not None:
            row = [(p[0] - off[0], p[1], p[2] + off[1]) for p in row]
        pts.append(row)
    nl = 3

    def mat(i, j):
        curl = i < 3
        side = j < nl or j >= len(pts[0]) - 1 - nl
        return 1 if (curl or side) else 0
    a, b, _ = m.grid(pts, mat=mat)
    m.orient_range(a, b, Vector((0, 0, 1)))
    return m


def build_lip():
    m = Mesh()
    base = superellipse(12, 2.6)
    ys = [-0.272 + 0.034 * k for k in range(17)]
    rings = []

    def ring_at(y, sc):
        zc = deck_z(0.645, y) + 0.002
        return [(0.637 + 0.018 * sc * ux, y, zc + 0.014 * sc * uy) for ux, uy in base]
    rings.append([(p[0], p[1] - 0.014, p[2]) for p in ring_at(ys[0], 0.4)])
    rings.append([(p[0], p[1] - 0.006, p[2]) for p in ring_at(ys[0], 0.8)])
    rings += [ring_at(y, 1.0) for y in ys]
    rings.append([(p[0], p[1] + 0.006, p[2]) for p in ring_at(ys[-1], 0.8)])
    rings.append([(p[0], p[1] + 0.014, p[2]) for p in ring_at(ys[-1], 0.4)])
    tube(m, rings)
    return m


# ------------------------------------------------------------------ scene plumbing
def replace(name, mesh, mats):
    old = bpy.data.objects[name]
    cols = list(old.users_collection) or [bpy.context.scene.collection]
    oldme = old.data
    tris_old = sum(len(p.vertices) - 2 for p in oldme.polygons)
    bpy.data.objects.remove(old, do_unlink=True)
    if oldme.users == 0:
        bpy.data.meshes.remove(oldme)
    # drop degenerate faces / duplicate corner vertices
    faces, fm = [], []
    for f, mi in zip(mesh.F, mesh.M):
        g = []
        for k in f:
            if not g or (Vector(mesh.P[k]) - Vector(mesh.P[g[-1]])).length > 1e-7:
                g.append(k)
        if len(g) > 1 and (Vector(mesh.P[g[0]]) - Vector(mesh.P[g[-1]])).length <= 1e-7:
            g.pop()
        if len(g) < 3:
            continue
        if mesh._normal(g).length < 1e-9:
            continue
        faces.append(g)
        fm.append(mi)
    me = bpy.data.meshes.new(name)
    me.from_pydata(mesh.P, [], faces)
    for m in mats:
        me.materials.append(m)
    for poly, mi in zip(me.polygons, fm):
        poly.material_index = mi
        poly.use_smooth = True
    if mesh.uv:
        layer = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            for li in poly.loop_indices:
                layer.data[li].uv = mesh.UV[me.loops[li].vertex_index]
    me.validate(verbose=False)
    me.update()
    ob = bpy.data.objects.new(name, me)
    for c in cols:
        c.objects.link(ob)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    return tris_old, tris


def apply(ctx):
    carbon, fabric, paint = make_materials(ctx)
    old_mats = {n: bpy.data.materials.get(n) for n in ("Material_4",)}
    log = {}
    plan = [
        ("RB22_inside_carbon_wall_%s", build_wall, [carbon], True),
        ("RB22_removable_side_padding_%s", build_pad, [fabric], True),
        ("RB22_outer_blue_shoulder_%s", build_rim_deck, [paint, carbon], True),
        ("RB22_body_shoulder_edge_%s", build_edge, [bpy.data.materials["Material_3"]], True),
    ]
    for pattern, fn, mats, sym in plan:
        left = fn()
        right = left.mirrored()
        for side, mesh in (("left", left), ("right", right)):
            o, n = replace(pattern % side, mesh, mats)
            log.setdefault(pattern % "*", [0, 0])
            log[pattern % "*"][0] += o
            log[pattern % "*"][1] += n
    single = [
        ("RB22_forward_black_bulkhead", build_bulkhead, [carbon]),
        ("RB22_navy_front_deck", build_deck, [bpy.data.materials["Material_6"], paint]),
        ("RB22_padding_lip", build_lip, [fabric]),
    ]
    for name, fn, mats in single:
        o, n = replace(name, fn(), mats)
        log[name] = [o, n]
    for n, mt in old_mats.items():
        if mt is not None and mt.users == 0:
            bpy.data.materials.remove(mt)
    return {"removed_new": log, "old_tris": sum(v[0] for v in log.values()), "new_tris": sum(v[1] for v in log.values())}
