"""Read-only Blender surface check for an imported, separate wheel pilot scene.

Run through the existing Blender MCP execute_blender_code bridge. This does not
import/export models or save the user's .blend. Sampling is not a continuous or
volumetric hand-clearance proof. Exact retained grip faces are intentionally
excluded: their source contact is a separate qualification.
"""
import bpy
from mathutils.bvhtree import BVHTree


def audit_wheel_clearance(scene_name, frames=(97, 145, 193, 241)):
    scene = bpy.data.scenes[scene_name]
    previous = bpy.context.window.scene
    original_frame = scene.frame_current
    samples = []
    try:
        bpy.context.window.scene = scene
        wheels = []
        for obj in scene.objects:
            ancestor = obj
            while ancestor:
                if ancestor.name.startswith("ferrari_wheel_rigid"):
                    if obj.type == "MESH":
                        wheels.append(obj)
                    break
                ancestor = ancestor.parent
        assert wheels, "No imported rigid wheel meshes in the requested scene"
        gloves = [obj for obj in scene.objects if obj.type == "MESH" and "glove_trial" in obj.name]
        assert len(gloves) == 2, "Both imported source gloves are required"
        for frame in frames:
            scene.frame_set(frame)
            bpy.context.view_layer.update()
            depsgraph = bpy.context.evaluated_depsgraph_get()
            vertices, faces = [], []
            for wheel in wheels:
                evaluated = wheel.evaluated_get(depsgraph)
                mesh = evaluated.to_mesh()
                try:
                    offset = len(vertices)
                    vertices.extend(evaluated.matrix_world @ vertex.co for vertex in mesh.vertices)
                    faces.extend(
                        [offset + index for index in polygon.vertices]
                        for polygon in mesh.polygons
                        if not mesh.materials[polygon.material_index].name.startswith("SF26_SOURCE_EXACT")
                    )
                finally:
                    evaluated.to_mesh_clear()
            assert faces, "No authored geometry to check"
            wheel_tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
            hands = []
            for glove in gloves:
                evaluated = glove.evaluated_get(depsgraph)
                mesh = evaluated.to_mesh()
                try:
                    hand_tree = BVHTree.FromPolygons(
                        [evaluated.matrix_world @ vertex.co for vertex in mesh.vertices],
                        [list(polygon.vertices) for polygon in mesh.polygons],
                        all_triangles=True,
                    )
                    pairs = wheel_tree.overlap(hand_tree)
                    hands.append({
                        "glove": glove.name,
                        "intersecting_triangle_pairs": len(pairs),
                        "authored_wheel_faces_hit": len({wheel for wheel, _ in pairs}),
                    })
                finally:
                    evaluated.to_mesh_clear()
            samples.append({"frame": frame, "hands": hands})
    finally:
        scene.frame_set(original_frame)
        bpy.context.window.scene = previous
    return {
        "scope": "Sampled BVH surface intersections of authored wheel and evaluated source gloves; not continuous or volumetric clearance acceptance.",
        "scene": scene_name,
        "samples": samples,
        "active_scene_preserved": bpy.context.scene.name,
    }
