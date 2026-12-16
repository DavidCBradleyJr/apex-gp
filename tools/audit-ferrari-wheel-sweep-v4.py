"""Read-only V4 Blender sweep helper, intended for the existing Blender MCP.

Load with runpy.run_path(helper_path), then call its audit(sceneName, 0, 12).
No import/export/save/model/file writes. Only the requested scene's time and the
active scene change temporarily; both frame/subframe and scene restore finally.
73 angles at 5 degrees plus the negative-clip zero supplement = 74 samples.
BVH triangle-surface intersections are finite samples, not motion/volume proof.

API: https://docs.blender.org/api/main/mathutils.bvhtree.html
     https://docs.blender.org/api/5.1/bpy.types.Scene.html#bpy.types.Scene.frame_set
"""
from collections import Counter, defaultdict
from fractions import Fraction
from hashlib import sha256
from itertools import permutations, product
from math import floor
from pathlib import Path
import json
import re
import struct

PILOT_SHA256 = "8ae51049b2710ad1eb41bc7a4c5dca3b880573a701650dd88fa98113d9c66d70"
PROJECT = Path(__file__).resolve().parent.parent
HELPER_SHA256 = sha256(Path(__file__).read_bytes()).hexdigest()
PILOT_PATH = PROJECT / "assets/f1-2026/wheel-refinement/geometry-pilot/v4/ferrari-driver-geometry-pilot.glb"
GAME_PATH = PROJECT / "src/game.js"


def sample_plan():
    plan = []
    for angle in range(-180, 181, 5):
        frame = (Fraction(193) + Fraction(-angle * 48, 180)
                 if angle < 0 else Fraction(97) + Fraction(angle * 48, 180))
        integer = floor(frame)
        plan.append(dict(index=len(plan), angle_degrees=angle,
                         branch="negative" if angle < 0 else "positive",
                         frame=float(frame), frame_integer=integer,
                         subframe=float(frame - integer)))
    plan.append(dict(index=len(plan), angle_degrees=0,
                     branch="negative-zero-supplement", frame=193.0,
                     frame_integer=193, subframe=0.0))
    return plan


def _signature(points, scale=100000):
    return tuple(sorted(tuple(round(float(x) * scale) for x in p) for p in points))


def _centroid_key(points):
    return ("center",) + tuple(round(sum(float(p[k]) for p in points) / 3 * 10000)
                                for k in range(3))


def _canonical(path):
    data = Path(path).read_bytes()
    assert sha256(data).hexdigest() == PILOT_SHA256, "Frozen V4 model hash mismatch"
    length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + length])
    binary = memoryview(data)[28 + length:]
    cache = {}

    def accessor(index):
        if index not in cache:
            a = doc["accessors"][index]
            view = doc["bufferViews"][a["bufferView"]]
            n = {"SCALAR": 1, "VEC3": 3}[a["type"]]
            code, size = {5126: ("f", 4), 5123: ("H", 2), 5125: ("I", 4)}[a["componentType"]]
            offset = view.get("byteOffset", 0) + a.get("byteOffset", 0)
            stride = view.get("byteStride", n * size)
            cache[index] = [struct.unpack_from("<" + code * n, binary, offset + j * stride)
                            for j in range(a["count"])]
        return cache[index]

    by_signature, coarse = defaultdict(list), defaultdict(list)
    count, excluded = 0, 0
    for primitive in doc["meshes"][3]["primitives"]:
        material = doc["materials"][primitive["material"]]["name"]
        indices = [v[0] for v in accessor(primitive["indices"])]
        if material.startswith("SF26_SOURCE_EXACT"):
            excluded += len(indices) // 3
            continue
        positions = accessor(primitive["attributes"]["POSITION"])
        owners = {}
        for r in primitive["extras"]["authoredPartRanges"]:
            for i in range(r["triangle_start"], r["triangle_start"] + r["triangle_count"]):
                owners[i] = r["id"]
        for i in range(len(indices) // 3):
            points = tuple(positions[j] for j in indices[i * 3:i * 3 + 3])
            record = dict(part=owners[i], material=material,
                          primitive_triangle=i, points=points)
            by_signature[_signature(points)].append(record)
            coarse[_signature(points, 10000)].append(record)
            coarse[_centroid_key(points)].append(record)
            count += 1
    assert count == 13562 and excluded == 5530, "Unexpected V4 authored/grip triangle count"
    return by_signature, coarse, count, excluded


def _basis_point(point, basis):
    axes, signs = basis
    return tuple(float(point[axes[i]]) * signs[i] for i in range(3))


def _find_basis(triangles, canonical):
    indices = sorted(set(round(i * (len(triangles) - 1) / 31) for i in range(32)))
    sample = [triangles[i]["local"] for i in indices]
    scores = []
    for axes in permutations(range(3)):
        for signs in product((-1, 1), repeat=3):
            basis = axes, signs
            hits = sum(_signature([_basis_point(p, basis) for p in tri]) in canonical for tri in sample)
            scores.append((hits, basis))
    scores.sort(reverse=True)
    assert scores[0][0] >= len(sample) * .90, "Cannot match imported wheel basis to frozen V4 geometry"
    assert scores[0][0] > scores[1][0], "Imported wheel basis is ambiguous"
    return scores[0][1], dict(matched_sample_triangles=scores[0][0], sample_triangles=len(sample))


def _same_triangle(a, b):
    # A 10um signature is only a lookup; final attribution verifies <=3um
    # vertex correspondence, independent of polygon ordering/winding.
    tolerance2 = .000003 ** 2
    return any(all(sum((a[i][k] - b[j][k]) ** 2 for k in range(3)) <= tolerance2
                   for i, j in enumerate(order)) for order in permutations(range(3)))


def _part_for(points, canonical, coarse):
    candidates = canonical.get(_signature(points), ())
    matches = [r for r in candidates if _same_triangle(points, r["points"])]
    if not matches:
        matches = [r for r in coarse.get(_signature(points, 10000), ())
                   if _same_triangle(points, r["points"])]
    if not matches:
        # Independent vertices may straddle different rounding cells after a
        # float32 world/inverse transform. Neighbor centroid lookup is only a
        # fallback; exact <=3um vertex correspondence still decides identity.
        _, x, y, z = _centroid_key(points)
        for dx, dy, dz in product((-1, 0, 1), repeat=3):
            matches.extend(r for r in coarse.get(("center", x+dx, y+dy, z+dz), ())
                           if _same_triangle(points, r["points"]))
    assert matches, "Evaluated wheel triangle does not match pinned V4 geometry"
    owners = {(r["part"], r["material"]) for r in matches}
    assert len(owners) == 1, "Part attribution is geometrically ambiguous"
    return next(iter(owners))


def _wheel_objects(scene):
    wheels, roots = [], {}
    for obj in scene.objects:
        ancestor, root = obj, None
        while ancestor:
            if ancestor.name.startswith("ferrari_wheel_rigid"):
                root = ancestor  # Highest matching ancestor, including split primitives.
            ancestor = ancestor.parent
        if root and obj.type == "MESH":
            wheels.append(obj)
            roots[root.as_pointer()] = root
    assert wheels and len(roots) == 1, "Need one imported V4 rigid wheel hierarchy"
    return wheels, next(iter(roots.values()))


def audit(sceneName, startIndex=0, count=12, pilotPath=None):
    import bpy
    from mathutils.bvhtree import BVHTree

    assert isinstance(startIndex, int) and startIndex >= 0
    assert isinstance(count, int) and count > 0
    plan = sample_plan()
    selected = plan[startIndex:startIndex + count]
    assert selected, "Chunk starts outside the 74-sample plan"
    game = GAME_PATH.read_bytes()
    mapping = (r"const\s+frame\s*=\s*pov\.angle\s*>=\s*0\s*\?\s*97\s*\+\s*"
               r"pov\.angle\s*/\s*Math\.PI\s*\*\s*48\s*:\s*193\s*-\s*"
               r"pov\.angle\s*/\s*Math\.PI\s*\*\s*48")
    assert re.search(mapping, game.decode("utf8")), "Runtime steering frame mapping changed"
    assert re.search(r"mixer\.setTime\(frame\s*/\s*24\)", game.decode("utf8")), "Runtime clip FPS changed"
    canonical, coarse, expected_faces, expected_grips = _canonical(pilotPath or PILOT_PATH)
    scene = bpy.data.scenes[sceneName]
    window = bpy.context.window
    assert window, "A Blender window/context is required"
    fps = scene.render.fps / scene.render.fps_base
    assert abs(fps - 24) < 1e-7, "Import the audit scene at24fps to match runtime frame/24"
    previous_scene = window.scene
    original_frame, original_subframe = scene.frame_current, scene.frame_subframe
    samples, basis_receipt = [], None
    part_cache, topology = None, None
    try:
        window.scene = scene
        wheels, wheel_root = _wheel_objects(scene)
        gloves = [o for o in scene.objects if o.type == "MESH" and "glove_trial" in o.name.lower()]
        assert len(gloves) == 2, "Both imported source gloves are required"
        for entry in selected:
            scene.frame_set(entry["frame_integer"], subframe=entry["subframe"])
            bpy.context.view_layer.update()
            depsgraph = bpy.context.evaluated_depsgraph_get()
            root_inverse = wheel_root.evaluated_get(depsgraph).matrix_world.inverted()
            vertices, faces, triangles = [], [], []
            excluded = 0
            current_topology = []
            for wheel in wheels:
                evaluated = wheel.evaluated_get(depsgraph)
                mesh = evaluated.to_mesh()
                try:
                    mesh.calc_loop_triangles()
                    offset = len(vertices)
                    world = [evaluated.matrix_world @ v.co for v in mesh.vertices]
                    vertices.extend(world)
                    current_topology.append((wheel.name, len(mesh.vertices), len(mesh.loop_triangles)))
                    for tri in mesh.loop_triangles:
                        material = mesh.materials[mesh.polygons[tri.polygon_index].material_index]
                        assert material is not None, "Missing wheel material"
                        if material.name.startswith("SF26_SOURCE_EXACT"):
                            excluded += 1
                            continue
                        ids = tuple(tri.vertices)
                        faces.append(tuple(offset + i for i in ids))
                        triangles.append(dict(local=tuple(root_inverse @ world[i] for i in ids),
                                              object=wheel.name, source_polygon=tri.polygon_index))
                finally:
                    evaluated.to_mesh_clear()
            assert len(faces) == expected_faces and excluded == expected_grips
            if part_cache is None:
                basis, basis_receipt = _find_basis(triangles, canonical)
                basis_receipt["gltf_axes_from_imported_wheel_local"] = dict(axes=list(basis[0]), signs=list(basis[1]))
                part_cache = [_part_for([_basis_point(p, basis) for p in t["local"]], canonical, coarse)
                              for t in triangles]
                topology = current_topology
            assert current_topology == topology, "Wheel topology changed across sampled frames"
            wheel_tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True, epsilon=0.0)
            hands = []
            for glove in gloves:
                evaluated = glove.evaluated_get(depsgraph)
                mesh = evaluated.to_mesh()
                try:
                    mesh.calc_loop_triangles()
                    points = [evaluated.matrix_world @ v.co for v in mesh.vertices]
                    hand_faces = [tuple(t.vertices) for t in mesh.loop_triangles]
                    hand_tree = BVHTree.FromPolygons(points, hand_faces, all_triangles=True, epsilon=0.0)
                    pairs = wheel_tree.overlap(hand_tree)
                    counts, wheel_hits, hand_hits = Counter(), defaultdict(set), defaultdict(set)
                    for wi, hi in pairs:
                        part, material = part_cache[wi]
                        counts[part] += 1
                        wheel_hits[part].add(wi)
                        hand_hits[part].add(hi)
                    witnesses = [dict(wheel_face=wi, glove_face=hi, part=part_cache[wi][0],
                                      material=part_cache[wi][1],
                                      wheel_world=[list(vertices[i]) for i in faces[wi]],
                                      glove_world=[list(points[i]) for i in hand_faces[hi]])
                                 for wi, hi in pairs[:5]]
                    hands.append(dict(glove=glove.name, intersecting_triangle_pairs=len(pairs),
                                      authored_wheel_faces_hit=len({w for w, _ in pairs}),
                                      per_part={p: dict(triangle_pairs=n, wheel_faces=len(wheel_hits[p]),
                                                        glove_faces=len(hand_hits[p])) for p, n in counts.items()},
                                      witnesses=witnesses))
                finally:
                    evaluated.to_mesh_clear()
            samples.append(dict(**entry, authored_wheel_triangles=len(faces),
                                excluded_exact_grip_triangles=excluded, hands=hands))
    finally:
        try:
            scene.frame_set(original_frame, subframe=original_subframe)
        finally:
            window.scene = previous_scene
            bpy.context.view_layer.update()
    return dict(scope="Finite5degree BVH triangle-surface intersections; not continuous motion or volume proof",
                helper_sha256=HELPER_SHA256, pilot_sha256=PILOT_SHA256,
                runtime_source_sha256=sha256(game).hexdigest(),
                mapping="positive97+angle*48/180; negative193+(-angle)*48/180;0negative193supplement",
                plan_angle_count=73, supplemental_samples=1, total_plan_samples=len(plan),
                chunk_start=startIndex, chunk_count=len(samples), next_index=startIndex + len(samples),
                scene=sceneName, scene_fps=fps, part_attribution="FrozenGLB triangle geometry match<=3um, not material/order guess",
                basis=basis_receipt, samples=samples,
                active_scene_preserved=window.scene.name == previous_scene.name,
                target_frame_preserved=(scene.frame_current == original_frame and abs(scene.frame_subframe-original_subframe)<1e-7),
                original_target_frame=original_frame, original_target_subframe=original_subframe)
