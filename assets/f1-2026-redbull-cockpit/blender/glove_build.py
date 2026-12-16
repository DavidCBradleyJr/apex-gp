"""Clean the Tripo right-hand grip glove into a runtime cockpit glove.

CLI:  "D:\\Program Files\\Blender\\blender.exe" -b --python assets/f1-2026-redbull-cockpit/blender/glove_build.py
Env:  GLOVE_SRC (input glb), GLOVE_OUT (runtime glb, default out/rb22-glove-right.glb), GLOVE_TRIS (target, default 5200),
      GLOVE_TEX (colour size, default 1024), GLOVE_NORMAL (normal size, default 512), GLOVE_RENDER (optional preview png).

Steps: import (Blender decodes the meshopt GLB) -> fit the bar cylinder from the grey texels' normals -> delete every
triangle inside that cylinder (bar + caps) and every skin-coloured triangle (cuff disc) -> weld, drop loose fragments,
cap the cuff opening -> decimate a copy to ~5k triangles, unwrap it, bake colour + normal from the full-detail mesh ->
neutral grey luminance texture (the game tints it per team) -> re-orient so the bar axis is +Y, centred on the bar,
scaled to metres (bar radius 17.5 mm) -> export GLB (JPEG textures).  Writes <out>.json with the measured numbers.
Local frame (glTF, Y up): +Y = grip axis (towards the cuff side), +Z = radial direction from the axis to the cuff,
+X = Y x Z.  Tripo called it a right hand, but in the game frame it fits the driver-left grip unmirrored; the driver-right grip uses scale.x = -1.
"""
import os, sys, json, math, hashlib
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    HERE = "D:/Projects/apex-gp-blender/assets/f1-2026-redbull-cockpit/blender"
BASE = os.path.dirname(HERE)
SRC = os.environ.get("GLOVE_SRC", os.path.join(BASE, "tripo", "glove-right-grip-v1", "rb22-glove-right-grip-v1.glb"))
OUT = os.environ.get("GLOVE_OUT", os.path.join(BASE, "out", "rb22-glove-right.glb"))
TARGET_TRIS = int(os.environ.get("GLOVE_TRIS", "5200"))
TEX = int(os.environ.get("GLOVE_TEX", "1024"))
NTEX = int(os.environ.get("GLOVE_NORMAL", "512"))
BAR_RADIUS_M = 0.0175   # 35 mm bar -> the runtime scale; the game rescales to its own grip radius
WORK = os.path.join(os.path.dirname(OUT), "glove-work")
os.makedirs(WORK, exist_ok=True)
info = {}

bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
hi = [o for o in bpy.data.objects if o.type == "MESH"][0]
hi.name = "glove_high"
me = hi.data
info["sourceTriangles"] = len(me.polygons)

# ---- colour class per triangle (from the base colour texture at the triangle's UV centroid) --------------------------
img = next(i for i in bpy.data.images if "basecolor" in i.name)
w, h = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, :3]
me.calc_loop_triangles()
nt = len(me.loop_triangles)
tri_v = np.empty(nt * 3, dtype=np.int32); me.loop_triangles.foreach_get("vertices", tri_v); tri_v = tri_v.reshape(-1, 3)
tri_l = np.empty(nt * 3, dtype=np.int32); me.loop_triangles.foreach_get("loops", tri_l); tri_l = tri_l.reshape(-1, 3)
uv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers[0].data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)
tuv = uv[tri_l].mean(1)
c = px[np.clip((tuv[:, 1] * h).astype(int), 0, h - 1), np.clip((tuv[:, 0] * w).astype(int), 0, w - 1)]
mx, mn = c.max(1), c.min(1)
sat = (mx - mn) / np.maximum(mx, 1e-5)
grey = (sat < 0.12) & (mx > 0.35)
skin = (c[:, 0] > c[:, 2] * 1.15) & (c[:, 0] > c[:, 1]) & (sat > 0.12)
co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3).astype(np.float64)
nrm = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get("normal", nrm); nrm = nrm.reshape(-1, 3).astype(np.float64)
cen = co[tri_v].mean(1)
info["greyTriangles"], info["skinTriangles"] = int(grey.sum()), int(skin.sum())

# ---- fit the bar cylinder: grey vertices on the protruding end; cylinder normals are perpendicular to the axis -----
gv = np.unique(tri_v[grey].ravel())
far = co[gv][:, 1] < co[gv][:, 1].min() + 0.2 * (co[:, 1].max() - co[:, 1].min())   # the bar end sticking out of the fist
P, N = co[gv][far], nrm[gv][far]
ax = np.array([0.3, 0.95, 0.05])
for _ in range(20):
    ok = np.abs(N @ ax) < 0.15
    ev, evec = np.linalg.eigh(N[ok].T @ N[ok]); ax = evec[:, 0]
    if ax[1] < 0: ax = -ax
ok = np.abs(N @ ax) < 0.15
a1 = np.cross(ax, [0, 0, 1.0]); a1 /= np.linalg.norm(a1); a2 = np.cross(ax, a1)
x, y = P[ok] @ a1, P[ok] @ a2
sol = np.linalg.lstsq(np.c_[2 * x, 2 * y, np.ones(len(x))], x * x + y * y, rcond=None)[0]
bar_r = float(np.sqrt(sol[2] + sol[0] ** 2 + sol[1] ** 2))
bar_c = sol[0] * a1 + sol[1] * a2 + ax * (P[ok] @ ax).mean()
resid = np.abs(np.hypot(x - sol[0], y - sol[1]) - bar_r)
info["barFit"] = {"axis": ax.round(5).tolist(), "radiusSourceUnits": bar_r, "residualMedian": float(np.median(resid)), "verts": int(ok.sum())}

# cuff disc: skin-coloured vertices at the +Y end; plane from PCA, radius from the farthest vertex
sv = np.unique(tri_v[skin].ravel()); sv = sv[co[sv][:, 1] > co[:, 1].max() - 0.12]
disc_c = co[sv].mean(0); disc_n = np.linalg.svd(co[sv] - disc_c)[2][2]
disc_r = float(np.linalg.norm(co[sv] - disc_c, axis=1).max())
info["cuffDisc"] = {"centre": disc_c.round(4).tolist(), "radius": disc_r, "verts": int(len(sv))}

# ---- delete the bar (every triangle inside the cylinder) and the skin disc (skin-coloured triangles) ----------------
d = co - bar_c
rad = np.linalg.norm(d - np.outer(d @ ax, ax), axis=1)
inside_v = rad < bar_r * 1.04
kill = inside_v[tri_v].all(1) | skin
# triangles of the loop-triangle list -> polygons (Tripo mesh is all triangles, polygon index == tri index)
assert len(me.polygons) == nt
bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(kill)[0]], context="FACES")
info["removedTriangles"] = int(kill.sum())
bm.to_mesh(me); bm.free()

# ---- weld, drop loose fragments, cap the cuff -----------------------------------------------------------------------
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.verts.ensure_lookup_table()
comp, seen = [], set()
for v in bm.verts:
    if v.index in seen: continue
    stack, part = [v], []
    seen.add(v.index)
    while stack:
        a = stack.pop(); part.append(a)
        for e in a.link_edges:
            b = e.other_vert(a)
            if b.index not in seen: seen.add(b.index); stack.append(b)
    comp.append(part)
comp.sort(key=len, reverse=True)
main = len(comp[0])
drop = [v for part in comp[1:] if len(part) < 0.02 * main for v in part]   # keep real glove pieces, drop crumbs
bmesh.ops.delete(bm, geom=drop, context="VERTS")
info["looseParts"] = [len(p) for p in comp[:8]]; info["droppedFragmentVerts"] = len(drop)

# cuff opening: boundary edges lying on the removed disc -> fan cap pushed slightly inward
bm.edges.ensure_lookup_table()
dc, dn = Vector(disc_c), Vector(disc_n)
def on_disc(v):
    q = v.co - dc
    return abs(q.dot(dn)) < 0.04 and (q - dn * q.dot(dn)).length < disc_r * 1.5
cuff_loop = [e for e in bm.edges if e.is_boundary and all(on_disc(v) for v in e.verts)]
info["cuffLoopEdges"] = len(cuff_loop)
cv = {v for e in cuff_loop for v in e.verts}
cuff_c = sum((v.co for v in cv), Vector()) / len(cv)
body_c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
inward = (body_c - cuff_c).normalized()
tip = bm.verts.new(cuff_c + inward * 0.03)
uvl = bm.loops.layers.uv.active
rim_uv = {v.index: v.link_loops[0][uvl].uv.copy() for v in cv}     # cuff-band texel next to each rim vertex (dark inner lining)
tip_uv = sum(rim_uv.values(), Vector((0, 0))) / len(rim_uv)
for e in cuff_loop:
    a, b = e.verts
    try: f = bm.faces.new((a, b, tip))
    except ValueError: continue
    for lp in f.loops: lp[uvl].uv = tip_uv if lp.vert is tip else rim_uv[lp.vert.index]
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(me); bm.free()
info["cuffCentre"] = list(cuff_c)
for p in me.polygons: p.use_smooth = True

# ---- low-poly copy ---------------------------------------------------------------------------------------------------
lo = hi.copy(); lo.data = hi.data.copy(); lo.name = "glove_low"
bpy.context.scene.collection.objects.link(lo)
while lo.data.uv_layers: lo.data.uv_layers.remove(lo.data.uv_layers[0])
lo.data.materials.clear()
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = lo; lo.select_set(True)
ratio = TARGET_TRIS / len(lo.data.polygons)
mod = lo.modifiers.new("dec", "DECIMATE"); mod.decimate_type = "COLLAPSE"; mod.ratio = ratio; mod.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier="dec")
for _ in range(2):   # converge on the target
    n = len(lo.data.polygons)
    if abs(n - TARGET_TRIS) < 150: break
    mod = lo.modifiers.new("dec", "DECIMATE"); mod.decimate_type = "COLLAPSE"; mod.ratio = TARGET_TRIS / n; mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier="dec")
for p in lo.data.polygons: p.use_smooth = True
lo.data.uv_layers.new(name="UVMap")
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, area_weight=0.6)
bpy.ops.object.mode_set(mode="OBJECT")
info["lowTriangles"] = len(lo.data.polygons)

# ---- bake colour and normal from the full-detail mesh ----------------------------------------------------------------
sc = bpy.context.scene
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 8
sc.cycles.use_denoising = False
bake_mat = bpy.data.materials.new("bake"); bake_mat.use_nodes = True
lo.data.materials.append(bake_mat)

def bake(kind, size, name):
    im = bpy.data.images.new(name, size, size, float_buffer=True)
    nt_ = bake_mat.node_tree
    for n in list(nt_.nodes):
        if n.type == "TEX_IMAGE": nt_.nodes.remove(n)
    tn = nt_.nodes.new("ShaderNodeTexImage"); tn.image = im
    nt_.nodes.active = tn
    bpy.ops.object.select_all(action="DESELECT")
    hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    kw = dict(type=kind, use_selected_to_active=True, cage_extrusion=0.02, max_ray_distance=0.06, margin=6, margin_type="EXTEND",
              use_clear=True, target="IMAGE_TEXTURES")
    if kind == "DIFFUSE":
        kw.update(pass_filter={"COLOR"})
    else:
        kw.update(normal_space="TANGENT")
    bpy.ops.object.bake(**kw)
    return im

col_img = bake("DIFFUSE", TEX, "bake_col")
nor_img = bake("NORMAL", NTEX, "bake_nor")

def to_np(im):
    return np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], 4)

def save8(arr_rgb, size, path, name, quality=88):
    im = bpy.data.images.new(name, size, size, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    rgba = np.ones((size, size, 4), dtype=np.float32); rgba[:, :, :3] = np.clip(arr_rgb, 0, 1)
    im.pixels.foreach_set(rgba.ravel())
    im.filepath_raw = path; im.file_format = "JPEG"
    sc.render.image_settings.file_format = "JPEG"; sc.render.image_settings.quality = quality
    im.save(quality=quality)
    return im

def srgb(x):
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(np.maximum(x, 0), 1 / 2.4) - 0.055)

cl = to_np(col_img)[:, :, :3]
lum = cl @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)       # linear luminance: seams, knit, grip patches survive
cover = lum > 1e-4
norm = float(np.percentile(lum[cover], 92))
grey_lin = np.clip(lum / norm * 0.88, 0, 1)                           # p92 of the glove -> 0.88 so a tint keeps its own brightness
grey_srgb = srgb(grey_lin)
col_path = os.path.join(WORK, "glove_color.jpg"); nor_path = os.path.join(WORK, "glove_normal.jpg")
col_out = save8(np.repeat(grey_srgb[:, :, None], 3, 2), TEX, col_path, "glove_color", 60)
nr = to_np(nor_img)[:, :, :3]                                          # tangent-space, already encoded 0..1
nor_out = save8(nr, NTEX, nor_path, "glove_normal", 82)
info["greyNorm"] = norm

# ---- final object: orient, centre, scale ----------------------------------------------------------------------------
# axis points towards the cuff side; radial = perpendicular part of (cuff centre - bar axis point nearest the palm centre)
ax_v = Vector(ax)
cuff_v = Vector(cuff_c)
if (cuff_v - Vector(bar_c)).dot(ax_v) < 0: ax_v = -ax_v
verts = np.array([v.co[:] for v in lo.data.vertices], dtype=np.float64)
palm_c = verts.mean(0)
origin = Vector(bar_c) + ax_v * ((Vector(palm_c) - Vector(bar_c)).dot(ax_v))
rv = cuff_v - origin; rv -= ax_v * rv.dot(ax_v); rv.normalize()
xv = ax_v.cross(rv)
# source -> new Blender coords (x', y', z') = (p.X, p.(-radial), p.axis); exporter maps Blender z' -> glTF Y (axis), -y' -> glTF Z (radial)
rot = Matrix(((xv.x, xv.y, xv.z), (-rv.x, -rv.y, -rv.z), (ax_v.x, ax_v.y, ax_v.z))).to_4x4()
s = BAR_RADIUS_M / bar_r
M = Matrix.Scale(s, 4) @ rot @ Matrix.Translation(-origin)
lo.data.transform(M)
lo.data.update()
lo.data.materials.clear()
mat = bpy.data.materials.new("rb22_glove"); mat.use_nodes = True
nt_ = mat.node_tree
for n in list(nt_.nodes):
    if n.type != "OUTPUT_MATERIAL": nt_.nodes.remove(n)
out_n = next(n for n in nt_.nodes if n.type == "OUTPUT_MATERIAL")
bsdf = nt_.nodes.new("ShaderNodeBsdfPrincipled"); bsdf.inputs["Roughness"].default_value = 0.88; bsdf.inputs["Metallic"].default_value = 0
nt_.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
tc = nt_.nodes.new("ShaderNodeTexImage"); tc.image = col_out
nt_.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
col_out.colorspace_settings.name = "sRGB"
tn = nt_.nodes.new("ShaderNodeTexImage"); tn.image = nor_out
nm = nt_.nodes.new("ShaderNodeNormalMap")
nt_.links.new(tn.outputs["Color"], nm.inputs["Color"]); nt_.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
mat.use_backface_culling = True
lo.data.materials.append(mat)
lo.name = "rb22_glove_right"; lo.data.name = "rb22_glove_right"

# measurements in the final frame (glTF axes: x, y=Blender z, z=-Blender y)
V = np.array([v.co[:] for v in lo.data.vertices])
gl = np.c_[V[:, 0], V[:, 2], -V[:, 1]]
cuff_new = M @ cuff_v
info["scaleToMetres"] = s
info["barRadiusMetres"] = BAR_RADIUS_M
info["boundsMetres"] = {"min": gl.min(0).round(4).tolist(), "max": gl.max(0).round(4).tolist()}
info["cuffCentre_gltf"] = [round(cuff_new.x, 4), round(cuff_new.z, 4), round(-cuff_new.y, 4)]
# hand length: fingertip (farthest vertex from the cuff) to the cuff centre
cg = np.array(info["cuffCentre_gltf"])
info["lengthCuffToFarthestM"] = float(np.linalg.norm(gl - cg, axis=1).max())

if os.environ.get("GLOVE_RENDER"):
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "TEXTURE"
    hi.hide_render = True
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = "ORTHO"; cam.data.ortho_scale = 0.42
    sc.render.resolution_x, sc.render.resolution_y = 1800, 600
    # three views tiled through three renders is overkill: one oblique view
    sc.render.resolution_x = sc.render.resolution_y = 900
    for name, loc in (("a", (0.4, -0.4, 0.25)), ("b", (-0.4, -0.4, 0.2)), ("c", (0, 0.4, 0.4))):
        cam.location = Vector(loc); cam.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = os.environ["GLOVE_RENDER"].replace(".png", "_" + name + ".png")
        bpy.ops.render.render(write_still=True)

# ---- export ---------------------------------------------------------------------------------------------------------
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
lo.select_set(True); bpy.context.view_layer.objects.active = lo
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_image_format="JPEG", export_jpeg_quality=70,
                          export_yup=True, export_apply=False, export_tangents=False, export_cameras=False, export_lights=False)
data = open(OUT, "rb").read()
info["bytes"] = len(data); info["sha256"] = hashlib.sha256(data).hexdigest()
info["triangles"] = len(lo.data.polygons); info["textureColor"] = TEX; info["textureNormal"] = NTEX
json.dump(info, open(OUT + ".json", "w"), indent=1)
print("GLOVE_BUILD", json.dumps(info))

# ---- runtime script for the game (same pattern as vendor/driver-hands.js) ----------------------------------------------
import base64
VENDOR = os.environ.get("GLOVE_VENDOR", os.path.join(os.path.dirname(os.path.dirname(BASE)), "vendor", "cockpit-gloves.js"))
meta = {"hand": "tripo-right-prompt; fits the driver-left grip unmirrored", "gripAxis": "+Y", "radialToCuff": "+Z", "barRadius": BAR_RADIUS_M, "cuffCentre": info["cuffCentre_gltf"],
        "triangles": info["triangles"], "bounds": info["boundsMetres"], "mirror": "the game puts it unmirrored on the -1 (driver left) rail and scale.x -1 on the +1 rail"}
with open(VENDOR, "w", newline="\n") as f:
    f.write("// Tripo right-hand race glove cleaned for the articulated cockpits. Built by assets/f1-2026-redbull-cockpit/blender/glove_build.py\n")
    f.write("window.COCKPIT_GLOVE_INFO=" + json.dumps(meta, separators=(",", ":")) + ";\n")
    f.write('window.COCKPIT_GLOVE_GLB="' + base64.b64encode(data).decode("ascii") + '";\n')
print("VENDOR", VENDOR, os.path.getsize(VENDOR))
