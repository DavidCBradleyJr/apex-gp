"""Red Bull RB22 fitted-cockpit build: import original GLB -> run parts -> export GLB (+ .blend).

Command line:  "D:\\Program Files\\Blender\\blender.exe" -b --python assets/f1-2026-redbull-cockpit/blender/build.py
Via MCP:       exec(open(path).read(), {"__file__": path, "__name__": "__main__"})
Env overrides: RB22_OUT (output .glb path), RB22_PARTS (comma list, e.g. "halo,mirrors"), RB22_SOURCE (input .glb).
"""
import os, sys, json, struct, importlib.util
import bpy

# ---- configuration -------------------------------------------------------------
PARTS = []   # part file stems in blender/, run in this order, e.g. ["halo", "tub"] (or env RB22_PARTS) -> blender/part_<stem>.py exposing apply(ctx)
# exact node TRS copied back from the source GLB after export (Blender stores float32, game wants 1e-8)
EXACT_TRS_NODES = ["RB22_steering_hub", "RB22_steering_wheel"]
# --------------------------------------------------------------------------------

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # exec() without __file__
    HERE = os.environ.get("RB22_BLENDER_DIR", "D:/Projects/apex-gp-blender/assets/f1-2026-redbull-cockpit/blender")
BASE = os.path.dirname(HERE)  # assets/f1-2026-redbull-cockpit
SOURCE = os.environ.get("RB22_SOURCE", os.path.join(BASE, "source", "redbull-pov-fit-original.glb"))
OUT = os.environ.get("RB22_OUT", os.path.join(BASE, "out", "redbull-pov-fit.glb"))
if os.environ.get("RB22_PARTS"):
    PARTS = [p for p in os.environ["RB22_PARTS"].split(",") if p]


def _read_glb(path):
    data = open(path, "rb").read()
    jl, jt = struct.unpack_from("<II", data, 12)
    assert jt == 0x4E4F534A, "first chunk must be JSON"
    js = json.loads(data[20:20 + jl].decode("utf8"))
    rest = data[20 + jl:]
    return js, rest


def _write_glb(path, js, rest):
    blob = json.dumps(js, separators=(",", ":")).encode("utf8")
    blob += b" " * ((4 - len(blob) % 4) % 4)
    body = struct.pack("<II", len(blob), 0x4E4F534A) + blob + rest
    open(path, "wb").write(struct.pack("<III", 0x46546C67, 2, 12 + len(body)) + body)


def restore_exact_trs(out_path, source_path, names):
    """Blender round-trips TRS through float32; the game checks hub position/rotation to 1e-8."""
    src, _ = _read_glb(source_path)
    js, rest = _read_glb(out_path)
    src_nodes = {n.get("name"): n for n in src["nodes"]}
    fixed = []
    for n in js["nodes"]:
        s = src_nodes.get(n.get("name"))
        if n.get("name") in names and s is not None:
            for key in ("translation", "rotation", "scale"):
                if key in s:
                    n[key] = s[key]
                else:
                    n.pop(key, None)
            fixed.append(n["name"])
    _write_glb(out_path, js, rest)
    return fixed


def main():
    bpy.ops.wm.read_homefile(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    ctx = {"source": SOURCE, "out": OUT, "base": BASE, "parts": list(PARTS), "log": []}
    for stem in PARTS:
        path = os.path.join(HERE, "part_%s.py" % stem)
        spec = importlib.util.spec_from_file_location("rb22_part_" + stem, path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        ctx["log"].append({"part": stem, "result": mod.apply(ctx)})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with _full_context():
        _export()
    ctx["fixed_trs"] = restore_exact_trs(OUT, SOURCE, EXACT_TRS_NODES)
    blend = os.path.splitext(OUT)[0] + ".blend"
    bpy.ops.wm.save_as_mainfile(filepath=blend, copy=True)
    ctx["blend"] = blend
    return ctx


def _full_context():
    # The MCP exec context is restricted (no active_object); borrow the window's full context.
    import contextlib
    wm = bpy.context.window_manager
    if wm.windows and not hasattr(bpy.context, "active_object"):
        win = wm.windows[0]
        return bpy.context.temp_override(window=win, screen=win.screen, scene=win.scene, view_layer=win.view_layer)
    return contextlib.nullcontext()


def _export():
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_extras=True, export_yup=True, export_apply=False,
        export_materials="EXPORT", export_image_format="AUTO", export_keep_originals=False,
        export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_active_vertex_color_when_no_material=True,
        export_normals=True, export_texcoords=True, export_tangents=False, export_attributes=False,
        export_cameras=False, export_lights=False, export_animations=False, export_skins=False,
        export_morph=False, export_draco_mesh_compression_enable=False,
        export_meshopt_compression_enable=False, use_selection=False, use_visible=False, use_renderable=False,
        export_shared_accessors=False, export_gpu_instances=False)


build_result = main()
print("RB22 build:", json.dumps(build_result))
