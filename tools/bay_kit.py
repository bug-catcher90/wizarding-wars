"""Assembled wall bay for Bellhollow. Original geometry, game scale.

Blender Z is up. The room-facing side is Blender -Y, which is +Z in Three
after a Y-up export. A yaw of 0 therefore presents the bay into a room from
a north wall, and the same yaw used for the plaster modules turns it onto
the other three walls. Pieces are centered, so the loader seats them by height.

The door leaf stays in the village kit and pivots on its own hinge. This file
builds the frame, the glazed casement, the shutter, and the wall plates that
share that frame's origin. Anchors are written into bayManifest.ts.

  blender --background --python tools/bay_kit.py
"""

import json
import math
import os

import bmesh
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "models", "bay.glb")
MANIFEST = os.path.join(ROOT, "src", "data", "bayManifest.ts")

RECORDS = []

# Measured on the imported plaster doorway and the closed leaf.
# The wall hole stays ~1.30 m to 2.05 m, then arches shut by 2.55 m.
# The leaf stays ~1.09 m until 2.05 m and is only 0.32 m at 2.30 m.
DOOR_OPENING = 1.30
DOOR_LEAF = 1.12
DOOR_LEAF_TOP = 0.34
WIN_OPENING = 1.20
WIN_CLEAR = 1.10


# Body of the frame, then an elliptical head. The inner arch is inside the
# leaf (0.34 m at 2.30 m) and the outer arch is outside the plaster hole.
DOOR_SPRING = 2.02
DOOR_INNER_HALF = 0.44
DOOR_INNER_RISE = 0.24
DOOR_OUTER_HALF = 0.78
DOOR_OUTER_RISE = 0.62


def door_inner_half(z):
    if z <= DOOR_SPRING:
        return 0.50
    t = (z - DOOR_SPRING) / DOOR_INNER_RISE
    if t >= 1.0:
        return 0.0
    return DOOR_INNER_HALF * math.sqrt(max(0.0, 1.0 - t * t))


def door_outer_half(z):
    if z <= DOOR_SPRING:
        return DOOR_OUTER_HALF
    t = (z - DOOR_SPRING) / DOOR_OUTER_RISE
    if t >= 1.0:
        return 0.0
    return DOOR_OUTER_HALF * math.sqrt(max(0.0, 1.0 - t * t))


DOOR_BANDS = []
DOOR_CLEAR = []
_z = 0.0
while _z < DOOR_SPRING + DOOR_OUTER_RISE - 1e-6:
    _z1 = min(DOOR_SPRING + DOOR_OUTER_RISE, _z + 0.1)
    DOOR_BANDS.append((_z, round(_z1, 3)))
    DOOR_CLEAR.append(round(door_inner_half((_z + _z1) * 0.5) * 2.0, 3))
    _z = _z1


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def new_mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emit
    if emit > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    tint = tree.nodes.new("ShaderNodeRGB")
    tint.outputs[0].default_value = (*color, 1)
    attr = tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    tree.links.new(tint.outputs[0], mix.inputs["A"])
    tree.links.new(attr.outputs["Color"], mix.inputs["B"])
    tree.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    return mat


def add_box(bm, center, size):
    geom = bmesh.ops.create_cube(bm, size=1)
    for vert in geom["verts"]:
        vert.co.x = vert.co.x * size[0] + center[0]
        vert.co.y = vert.co.y * size[1] + center[1]
        vert.co.z = vert.co.z * size[2] + center[2]


def vary(bm, amount, seed):
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            n = 0.5 + 0.5 * math.sin(co.x * 13.1 + co.y * 7.7 + co.z * 5.3 + seed)
            span = max(amount, 0.18) if amount > 0 else 0.0
            f = 1.0 - span * (1.0 - n)
            loop[layer] = (f, f * 0.97, f * 0.93, 1.0)


def mesh_of(name, bm, material, grain=0.08, seed=0.0):
    vary(bm, grain, seed)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bounds(objects):
    mn = [1e9, 1e9, 1e9]
    mx = [-1e9, -1e9, -1e9]
    for obj in objects:
        for vert in obj.data.vertices:
            co = obj.matrix_world @ vert.co
            for i in range(3):
                mn[i] = min(mn[i], co[i])
                mx[i] = max(mx[i], co[i])
    return mn, mx


def center_group(objects):
    mn, mx = bounds(objects)
    delta = [-(mn[i] + mx[i]) * 0.5 for i in range(3)]
    for obj in objects:
        for vert in obj.data.vertices:
            vert.co.x += delta[0]
            vert.co.y += delta[1]
            vert.co.z += delta[2]
        obj.data.update()
    mn, mx = bounds(objects)
    return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]]


def keep(asset, objects, kind):
    dims = center_group(objects)
    size = [round(dims[0], 3), round(dims[2], 3), round(dims[1], 3)]
    RECORDS.append((asset, [ob.name for ob in objects], size, kind))
    print("bay", asset, size, kind)


def _quad(bm, a, b, c, d):
    bm.faces.new((bm.verts.new(a), bm.verts.new(b), bm.verts.new(c), bm.verts.new(d)))


def _shell(bm, samples, depth):
    """Sloped frame between (z, outer half, inner half) rings. Inner half 0 is solid."""
    y0 = -depth * 0.5
    y1 = depth * 0.5

    def seg(z0, oh0, ih0, z1, oh1, ih1):
        if ih0 < 0.012 and ih1 < 0.012:
            _quad(bm, (-oh0, y0, z0), (oh0, y0, z0), (oh1, y0, z1), (-oh1, y0, z1))
            _quad(bm, (-oh1, y1, z1), (oh1, y1, z1), (oh0, y1, z0), (-oh0, y1, z0))
            _quad(bm, (-oh0, y0, z0), (-oh1, y0, z1), (-oh1, y1, z1), (-oh0, y1, z0))
            _quad(bm, (oh0, y1, z0), (oh1, y1, z1), (oh1, y0, z1), (oh0, y0, z0))
            return
        ih0 = max(ih0, 0.01)
        ih1 = max(ih1, 0.01)
        _quad(bm, (-oh0, y0, z0), (-ih0, y0, z0), (-ih1, y0, z1), (-oh1, y0, z1))
        _quad(bm, (ih0, y0, z0), (oh0, y0, z0), (oh1, y0, z1), (ih1, y0, z1))
        _quad(bm, (-oh1, y1, z1), (-ih1, y1, z1), (-ih0, y1, z0), (-oh0, y1, z0))
        _quad(bm, (ih1, y1, z1), (oh1, y1, z1), (oh0, y1, z0), (ih0, y1, z0))
        _quad(bm, (-oh0, y0, z0), (-oh1, y0, z1), (-oh1, y1, z1), (-oh0, y1, z0))
        _quad(bm, (oh1, y0, z1), (oh0, y0, z0), (oh0, y1, z0), (oh1, y1, z1))
        _quad(bm, (-ih1, y0, z1), (-ih0, y0, z0), (-ih0, y1, z0), (-ih1, y1, z1))
        _quad(bm, (ih0, y0, z0), (ih1, y0, z1), (ih1, y1, z1), (ih0, y1, z0))

    for i in range(len(samples) - 1):
        z0, oh0, ih0 = samples[i]
        z1, oh1, ih1 = samples[i + 1]
        seg(z0, oh0, ih0, z1, oh1, ih1)
    z0, oh0, ih0 = samples[0]
    if ih0 < 0.012:
        _quad(bm, (-oh0, y0, z0), (oh0, y0, z0), (oh0, y1, z0), (-oh0, y1, z0))
    else:
        _quad(bm, (-oh0, y0, z0), (-ih0, y0, z0), (-ih0, y1, z0), (-oh0, y1, z0))
        _quad(bm, (ih0, y0, z0), (oh0, y0, z0), (oh0, y1, z0), (ih0, y1, z0))
    z, oh, ih = samples[-1]
    if ih < 0.012:
        _quad(bm, (-oh, y0, z), (-oh, y1, z), (oh, y1, z), (oh, y0, z))
    else:
        _quad(bm, (-oh, y1, z), (-ih, y1, z), (-ih, y0, z), (-oh, y0, z))
        _quad(bm, (ih, y1, z), (oh, y1, z), (oh, y0, z), (ih, y0, z))
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-4)


def door_frame(prefix, trim, iron, depth=0.48):
    """Straight jambs and a smooth arched head. The head stays outside the plaster hole and inside the leaf."""
    bm = bmesh.new()
    jamb = DOOR_OUTER_HALF - 0.50
    cx = 0.50 + jamb * 0.5
    add_box(bm, (-cx, 0, DOOR_SPRING * 0.5), (jamb, depth, DOOR_SPRING))
    add_box(bm, (cx, 0, DOOR_SPRING * 0.5), (jamb, depth, DOOR_SPRING))
    samples = []
    z = DOOR_SPRING
    crown = DOOR_SPRING + DOOR_OUTER_RISE
    while z < crown - 1e-6:
        samples.append((z, door_outer_half(z), door_inner_half(z)))
        z = min(crown, z + 0.035)
    samples.append((crown, 0.02, 0.0))
    _shell(bm, samples, depth)
    add_box(bm, (-0.51, -0.10, 1.00), (0.035, 0.055, 1.96))
    add_box(bm, (0.51, -0.10, 1.00), (0.035, 0.055, 1.96))
    add_box(bm, (0, -0.10, 2.00), (1.02, 0.055, 0.045))
    add_box(bm, (0, 0.0, 0.03), (1.40, depth + 0.02, 0.06))
    frame = mesh_of(f"{prefix}__frame", bm, trim, grain=0.08, seed=1)
    bm = bmesh.new()
    for hinge_z in (0.38, 1.12, 1.82):
        add_box(bm, (-0.62, -0.02, hinge_z), (0.09, 0.07, 0.15))
        add_box(bm, (-0.70, -0.02, hinge_z), (0.04, 0.045, 0.055))
    add_box(bm, (0.56, -0.08, 1.05), (0.055, 0.07, 0.13))
    add_box(bm, (0.52, -0.13, 1.05), (0.03, 0.035, 0.06))
    hardware = mesh_of(f"{prefix}__iron", bm, iron, grain=0.02, seed=3)
    keep(prefix, [frame, hardware], "door")


def window_bay(prefix, trim, sill_mat, iron, depth=0.46, crown=2.86, flat=False, outer_half=0.73):
    """Casement, solid head over the plaster arch, sill proud of both faces.

    The top storey sits under a roof whose underside is about 2.37 m above
    that floor, so its head stops there. Lower storeys use the full arch.
    """
    clear_half = WIN_CLEAR * 0.5
    spring = 2.16
    rise = crown - spring
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.015), (0.03, 0.03, 0.03))
    jamb = outer_half - clear_half
    cx = clear_half + jamb * 0.5
    add_box(bm, (-cx, 0, (1.18 + spring) * 0.5), (jamb, depth, spring - 1.18))
    add_box(bm, (cx, 0, (1.18 + spring) * 0.5), (jamb, depth, spring - 1.18))
    add_box(bm, (0, 0, 1.26), (WIN_CLEAR, depth, 0.08))
    add_box(bm, (0, 0, 2.10), (WIN_CLEAR + 0.06, depth, 0.12))
    add_box(bm, (0, 0, 1.68), (0.055, depth * 0.72, 0.78))
    samples = []
    z = spring - 0.02
    while z < spring + rise - 1e-6:
        if flat:
            oh = outer_half if z < crown - 0.04 else outer_half * 0.9
        else:
            t = max(0.0, (z - spring) / rise)
            oh = outer_half * math.sqrt(max(0.0, 1.0 - t * t))
        samples.append((z, max(oh, 0.02), 0.0))
        z += 0.04
    samples.append((crown, 0.02, 0.0))
    _shell(bm, samples, depth)
    wood = mesh_of(f"{prefix}__frame", bm, trim, grain=0.08, seed=2)
    bm = bmesh.new()
    for x in (-0.27, 0.27):
        for pane_z in (1.46, 1.74, 1.98):
            add_box(bm, (x, -0.02, pane_z), (0.56, 0.016, 0.32))
    glass = mesh_of(f"{prefix}__glass", bm, trim, grain=0)
    glass.data.materials.clear()
    bm = bmesh.new()
    for rail in (1.60, 1.86):
        add_box(bm, (0, -0.035, rail), (1.04, 0.012, 0.016))
    add_box(bm, (0, -0.035, 1.68), (0.016, 0.012, 0.72))
    lead = mesh_of(f"{prefix}__lead", bm, iron, grain=0.02, seed=4)
    bm = bmesh.new()
    add_box(bm, (0, 0.06, 1.14), (1.62, 0.50, 0.08))
    add_box(bm, (0, 0.18, 1.08), (1.50, 0.22, 0.045))
    sill = mesh_of(f"{prefix}__sill", bm, sill_mat, grain=0.08, seed=5)
    keep(prefix, [wood, glass, lead, sill], "window")


def assign_glass(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)


def build():
    reset()
    oak = new_mat("bay_oak", (0.45, 0.28, 0.14), 0.66)
    timber = new_mat("bay_timber", (0.55, 0.36, 0.18), 0.7)
    stone = new_mat("bay_stone", (0.55, 0.52, 0.46), 0.9)
    stone_dark = new_mat("bay_stone_dark", (0.32, 0.30, 0.27), 0.88)
    iron = new_mat("bay_iron", (0.28, 0.29, 0.31), 0.35, 0.7)
    glass = new_mat("bay_glass", (0.72, 0.86, 0.8), 0.08, 0.04, alpha=0.45)
    cloth = new_mat("bay_cloth", (0.40, 0.18, 0.16), 0.82)
    cloth_wet = new_mat("bay_wet", (0.22, 0.24, 0.32), 0.55)
    brass = new_mat("bay_brass", (0.62, 0.48, 0.22), 0.4, 0.55)

    door_frame("bay_door_oak", oak, iron)
    door_frame("bay_door_timber", timber, iron, depth=0.44)
    door_frame("bay_door_stone", stone, iron, depth=0.52)
    window_bay("bay_win_oak", oak, oak, iron)
    window_bay("bay_win_timber", timber, timber, iron, depth=0.40)
    window_bay("bay_win_stone", stone, stone_dark, iron, depth=0.52)
    # Thin enough to stay inside the wall, so the crown can pass the roof underside without entering the room.
    window_bay("bay_win_oak_low", oak, oak, iron, depth=0.34, crown=2.72, outer_half=0.80)
    window_bay("bay_win_timber_low", timber, timber, iron, depth=0.32, crown=2.72, outer_half=0.80)
    window_bay("bay_win_stone_low", stone, stone_dark, iron, depth=0.36, crown=2.72, outer_half=0.80)
    for obj in bpy.data.objects:
        if obj.name.endswith("__glass"):
            assign_glass(obj, glass)

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.60), (0.50, 0.055, 1.18))
    add_box(bm, (0, 0.01, 0.60), (0.42, 0.02, 0.04))
    add_box(bm, (0, 0.01, 0.95), (0.42, 0.02, 0.04))
    add_box(bm, (-0.23, 0, 0.35), (0.06, 0.07, 0.16))
    add_box(bm, (-0.23, 0, 0.85), (0.06, 0.07, 0.16))
    keep("bay_shutter", [mesh_of("bay_shutter__leaf", bm, oak, grain=0.1, seed=6)], "shutter")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.06), (1.0, 0.10, 0.12))
    keep("bay_sole", [mesh_of("bay_sole__plate", bm, oak, grain=0.08, seed=7)], "plate")

    bm = bmesh.new()
    add_box(bm, (0, 0, 1.45), (0.12, 0.10, 2.90))
    keep("bay_post", [mesh_of("bay_post__timber", bm, oak, grain=0.1, seed=8)], "post")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.16), (1.0, 0.18, 0.32))
    add_box(bm, (0, 0.02, 0.30), (1.0, 0.10, 0.04))
    keep("bay_plinth", [mesh_of("bay_plinth__stone", bm, stone, grain=0.06, seed=9)], "plinth")

    # Traveler's settle. Front faces Blender -Y.
    bm = bmesh.new()
    add_box(bm, (0, 0.02, 0.24), (1.52, 0.48, 0.08))
    add_box(bm, (0, 0.22, 0.62), (1.52, 0.08, 0.78))
    add_box(bm, (-0.70, 0, 0.42), (0.08, 0.50, 0.78))
    add_box(bm, (0.70, 0, 0.42), (0.08, 0.50, 0.78))
    add_box(bm, (-0.62, -0.16, 0.18), (0.08, 0.08, 0.36))
    add_box(bm, (0.62, -0.16, 0.18), (0.08, 0.08, 0.36))
    add_box(bm, (-0.62, 0.16, 0.18), (0.08, 0.08, 0.36))
    add_box(bm, (0.62, 0.16, 0.18), (0.08, 0.08, 0.36))
    keep("bay_settle", [mesh_of("bay_settle__wood", bm, oak, grain=0.1, seed=10)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.04), (0.62, 0.36, 0.05))
    add_box(bm, (0, 0, 0.08), (0.58, 0.32, 0.02))
    keep("bay_boots", [mesh_of("bay_boots__tray", bm, timber, grain=0.08, seed=11)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.07), (0.09, 0.09, 0.12))
    add_box(bm, (0.06, 0, 0.08), (0.03, 0.025, 0.07))
    keep("bay_tankard", [mesh_of("bay_tankard__clay", bm, stone_dark, grain=0.04, seed=12)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.10), (0.12, 0.12, 0.16))
    add_box(bm, (0, 0, 0.20), (0.08, 0.08, 0.05))
    add_box(bm, (0.07, 0, 0.14), (0.04, 0.03, 0.08))
    keep("bay_pitcher", [mesh_of("bay_pitcher__clay", bm, stone, grain=0.05, seed=13)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.015), (0.36, 0.26, 0.03))
    add_box(bm, (0.02, 0.01, 0.04), (0.30, 0.20, 0.008))
    keep("bay_ledger", [mesh_of("bay_ledger__paper", bm, new_mat("bay_paper", (0.82, 0.74, 0.58), 0.9), grain=0.04, seed=14)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0.10, 0.04), (0.16, 0.06, 0.16))
    add_box(bm, (0, -0.02, 0.0), (0.22, 0.04, 0.04))
    keep("bay_bracket", [mesh_of("bay_bracket__iron", bm, iron, grain=0.02, seed=15)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.08), (0.10, 0.03, 0.16))
    add_box(bm, (0.02, -0.04, 0.02), (0.015, 0.06, 0.015))
    add_box(bm, (0.02, -0.07, -0.02), (0.04, 0.015, 0.07))
    keep("bay_key", [mesh_of("bay_key__brass", bm, brass, grain=0.02, seed=16)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.08), (0.08, 0.08, 0.16))
    for i in range(4):
        add_box(bm, (0, 0, 0.20 + i * 0.16), (0.025, 0.025, 0.14))
    keep("bay_chain", [mesh_of("bay_chain__iron", bm, iron, grain=0.02, seed=17)], "furn")

    # A wet cloak is the dress cloak retinted. This one hangs heavier.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.55), (0.52, 0.07, 1.05))
    add_box(bm, (0.16, 0.02, 0.28), (0.16, 0.04, 0.42))
    add_box(bm, (-0.14, -0.01, 0.22), (0.14, 0.04, 0.36))
    keep("bay_wetcloak", [mesh_of("bay_wetcloak__cloth", bm, cloth_wet, grain=0.12, seed=18)], "furn")

    # Unused cloth handle keeps the import if the wet cloak is the only cloth.
    del cloth


def write_manifest():
    lines = [
        "/** Generated by tools/bay_kit.py. Sizes are meters in Three.js (width, height, depth). */",
        "export const BAY_FILE = '/models/bay.glb'",
        "export type BayPart = { node: string; material: 'source' | 'glass' }",
        "export type BayAsset = {",
        "  id: string",
        "  node: string",
        "  size: [number, number, number]",
        "  material: 'source'",
        "  license: 'original'",
        "  collision: 'none'",
        "  parts: BayPart[]",
        "}",
        "/** Clear widths the frame leaves at each height. The shut leaf is wider at the same height. */",
        "export const BAY_DOOR = {",
        f"  opening: {DOOR_OPENING},",
        f"  leaf: {DOOR_LEAF},",
        f"  leafAtArch: {DOOR_LEAF_TOP},",
        "  outer: 1.52,",
        "  bands: [",
    ]
    for (z0, z1), clear in zip(DOOR_BANDS, DOOR_CLEAR):
        lines.append(f"    {{ y0: {z0}, y1: {z1}, clear: {clear} }},")
    lines += [
        "  ],",
        "  hinge: { x: -0.66, z: [0.38, 1.12, 1.82] },",
        "  latch: { x: 0.66, y: 1.05 },",
        "}",
        "export const BAY_WINDOW = {",
        f"  opening: {WIN_OPENING},",
        "  outer: 1.46,",
        f"  clear: {WIN_CLEAR},",
        "  pane: [0.56, 0.32],"
        "  mullion: 0.055,",
        "  sillProjection: 0.46,",
        "}",
        "export const BAY: Record<string, BayAsset> = {",
    ]
    for asset, nodes, size, _kind in RECORDS:
        parts = []
        for node in nodes:
            mat = "glass" if node.endswith("__glass") else "source"
            parts.append(f"{{ node: '{node}', material: '{mat}' }}")
        joined = ", ".join(parts)
        lines.append(
            f"  {asset}: {{ id: '{asset}', node: '{nodes[0]}', size: [{size[0]}, {size[1]}, {size[2]}], material: 'source', license: 'original', collision: 'none', parts: [{joined}] }},"
        )
    lines.append("}")
    lines.append("")
    with open(MANIFEST, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


def main():
    build()
    keep_names = {node for _, nodes, _, _ in RECORDS for node in nodes}
    for obj in list(bpy.data.objects):
        if obj.name not in keep_names:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    write_manifest()
    # Force the glass material to blend. Some exporters drop alpha on a linked color.
    data = open(OUT, "rb").read()
    magic, version, _length = __import__("struct").unpack_from("<III", data, 0)
    import struct

    jlen, jtype = struct.unpack_from("<I4s", data, 12)
    document = json.loads(data[20 : 20 + jlen])
    rest = data[20 + jlen :]
    for material in document.get("materials", []):
        if material.get("name") == "bay_glass":
            material["alphaMode"] = "BLEND"
    payload = json.dumps(document, separators=(",", ":")).encode()
    payload += b" " * ((4 - len(payload) % 4) % 4)
    total = 12 + 8 + len(payload) + len(rest)
    out = struct.pack("<III", magic, version, total)
    out += struct.pack("<I", len(payload)) + jtype + payload + rest
    open(OUT, "wb").write(out)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
