"""Original dressing meshes for Bellhollow, matched to the stylized village kit.

The domestic furniture (cabinet, hearth, beds, both households, the herb clusters)
is original geometry in this file. Re-run it to regenerate dress.glb and the manifest.

Blender Z is up. Exported glTF is Y-up, so a Blender size (X, Y, Z) is stored
as Three.js (X, Z, Y): width, height, depth. Every piece is built sitting on Z = 0
and then centered, so the loader can drop it on a floor by its height.

  blender --background --python tools/dress_kit.py
"""

import json
import math
import os
import struct

import bmesh
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "models", "dress.glb")
MANIFEST = os.path.join(ROOT, "src", "data", "dressManifest.ts")

RECORDS = []


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def new_mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0, clip=False, image=None):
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
    tint = tree.nodes.new("ShaderNodeRGB")
    tint.outputs[0].default_value = (*color, 1)
    attr = tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    if image is not None:
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        tree.links.new(tex.outputs["Color"], mix.inputs["A"])
        if clip:
            tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    else:
        tree.links.new(tint.outputs[0], mix.inputs["A"])
    tree.links.new(attr.outputs["Color"], mix.inputs["B"])
    tree.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    if clip:
        if hasattr(mat, "blend_method"):
            mat.blend_method = "CLIP"
        if hasattr(mat, "alpha_threshold"):
            mat.alpha_threshold = 0.45
    elif alpha < 0.999 and hasattr(mat, "blend_method"):
        mat.blend_method = "BLEND"
    return mat


def blade_image():
    img = bpy.data.images.new("grass_blade", 32, 64, alpha=True)
    pixels = [0.0] * (32 * 64 * 4)
    for y in range(64):
        t = y / 63.0
        half = max(1, int(round(1 + (1.0 - t) * 7)))
        for x in range(16 - half, 16 + half):
            if x < 0 or x > 31:
                continue
            i = (y * 32 + x) * 4
            pixels[i] = 0.18 + 0.08 * (1 - t)
            pixels[i + 1] = 0.32 + 0.38 * t
            pixels[i + 2] = 0.12
            pixels[i + 3] = 1.0
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def _quad_dress(bm, a, b, c, d):
    bm.faces.new((bm.verts.new(a), bm.verts.new(b), bm.verts.new(c), bm.verts.new(d)))


def add_box(bm, center, size):
    geom = bmesh.ops.create_cube(bm, size=1)
    verts = geom["verts"]
    for vert in verts:
        vert.co.x = vert.co.x * size[0] + center[0]
        vert.co.y = vert.co.y * size[1] + center[1]
        vert.co.z = vert.co.z * size[2] + center[2]
    return verts


def vary(bm, amount, seed):
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            n = 0.5 + 0.5 * math.sin(co.x * 13.1 + co.y * 7.7 + co.z * 5.3 + seed)
            span = max(amount, 0.22) if amount > 0 else 0.0
            f = 1.0 - span * (1.0 - n)
            loop[layer] = (f, f * 0.97, f * 0.93, 1.0)


def mesh_of(name, bm, material, smooth=False, grain=0.1, seed=0.0):
    vary(bm, grain, seed)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for poly in me.polygons:
            poly.use_smooth = True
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


def keep(asset, objects):
    dims = center_group(objects)
    # Blender (X, Y, Z-up) -> Three (width, height, depth) = (X, Z, Y)
    size = [round(dims[0], 3), round(dims[2], 3), round(dims[1], 3)]
    RECORDS.append((asset, [ob.name for ob in objects], size))
    print("dress", asset, size)


def cone(bm, r1, r2, depth, z, segs=12):
    geom = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth)
    for vert in geom["verts"]:
        vert.co.z += z
    return geom["verts"]


def sphere(bm, radius, center, segs=10, rings=6, sx=1, sy=1, sz=1):
    geom = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for vert in geom["verts"]:
        vert.co.x = vert.co.x * sx + center[0]
        vert.co.y = vert.co.y * sy + center[1]
        vert.co.z = vert.co.z * sz + center[2]
    return geom["verts"]


def build():
    reset()
    wood = new_mat("dress_wood", (0.52, 0.33, 0.18), 0.68)
    wood_dark = new_mat("dress_wood_dark", (0.30, 0.18, 0.10), 0.62)
    stone = new_mat("dress_stone", (0.48, 0.44, 0.39), 0.92)
    stone_dark = new_mat("dress_stone_dark", (0.16, 0.14, 0.12), 0.9)
    stone_warm = new_mat("dress_stone_warm", (0.52, 0.36, 0.26), 0.88)
    cloth_red = new_mat("dress_cloth_red", (0.55, 0.16, 0.16), 0.82)
    cloth_green = new_mat("dress_cloth_green", (0.18, 0.36, 0.24), 0.84)
    cloth_cream = new_mat("dress_cloth_cream", (0.78, 0.68, 0.50), 0.8)
    cloth_blue = new_mat("dress_cloth_blue", (0.18, 0.28, 0.42), 0.82)
    metal = new_mat("dress_metal", (0.45, 0.46, 0.48), 0.38, 0.72)
    leaf = new_mat("dress_leaf", (0.22, 0.42, 0.18), 0.78)
    herb = new_mat("dress_herb", (0.40, 0.48, 0.18), 0.8)
    hay = new_mat("dress_hay", (0.72, 0.58, 0.22), 0.86)
    bread = new_mat("dress_bread", (0.74, 0.50, 0.24), 0.7)
    paper = new_mat("dress_paper", (0.86, 0.80, 0.66), 0.9)
    leather = new_mat("dress_leather", (0.36, 0.18, 0.10), 0.66)
    cork = new_mat("dress_cork", (0.55, 0.38, 0.20), 0.84)
    flame = new_mat("dress_flame", (1.0, 0.62, 0.22), 0.4, emit=3.2)
    ember = new_mat("dress_ember", (1.0, 0.32, 0.08), 0.5, emit=2.2)
    glass_g = new_mat("dress_glass_green", (0.25, 0.72, 0.42), 0.08, alpha=0.82)
    glass_a = new_mat("dress_glass_amber", (0.86, 0.55, 0.16), 0.1, alpha=0.84)
    glass_b = new_mat("dress_glass_blue", (0.28, 0.48, 0.78), 0.08, alpha=0.8)
    glass_c = new_mat("dress_glass_clear", (0.75, 0.88, 0.82), 0.06, alpha=0.55)
    grass = new_mat("dress_grass", (0.3, 0.5, 0.2), 0.8, clip=True, image=blade_image())

    # Counter. Long axis is X. Top sits at the full height.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.46), (2.05, 0.58, 0.84))
    add_box(bm, (0, 0, 0.92), (2.24, 0.68, 0.08))
    add_box(bm, (0, -0.02, 0.08), (1.9, 0.5, 0.08))
    body = mesh_of("counter__wood", bm, wood, grain=0.12, seed=1)
    bm = bmesh.new()
    for x in (-0.7, 0.0, 0.7):
        add_box(bm, (x, -0.30, 0.46), (0.62, 0.02, 0.62))
    panels = mesh_of("counter__panel", bm, wood_dark, grain=0.05, seed=2)
    keep("counter", [body, panels])

    # Chair. Back slats face Blender -Y. Seat is thick; the front stretcher leaves knee room.
    bm = bmesh.new()
    add_box(bm, (0, 0.0, 0.46), (0.42, 0.40, 0.055))
    for x in (-0.16, 0.16):
        add_box(bm, (x, 0.15, 0.22), (0.04, 0.04, 0.44))
        add_box(bm, (x, -0.15, 0.46), (0.04, 0.04, 0.92))
    add_box(bm, (0, 0.15, 0.10), (0.32, 0.03, 0.03))
    add_box(bm, (0, -0.15, 0.16), (0.32, 0.03, 0.03))
    add_box(bm, (0, -0.16, 0.92), (0.36, 0.035, 0.04))
    for x in (-0.10, 0.0, 0.10):
        add_box(bm, (x, -0.155, 0.74), (0.035, 0.025, 0.32))
    keep("chair", [mesh_of("chair", bm, wood, grain=0.14, seed=3)])

    # Stool.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.48), (0.36, 0.36, 0.05))
    for x in (-0.12, 0.12):
        for y in (-0.12, 0.12):
            add_box(bm, (x, y, 0.23), (0.045, 0.045, 0.46))
    keep("stool", [mesh_of("stool", bm, wood, grain=0.1, seed=4)])

    # Hearth. Opening on -Y. Individual stones, a deep dark firebox, soot on the hood.
    ember_soft = new_mat("dress_ember_soft", (0.85, 0.28, 0.08), 0.55, emit=0.45)
    soot = new_mat("dress_soot", (0.10, 0.09, 0.08), 0.95)
    bm = bmesh.new()
    # Raised hearth slab and staggered jamb stones.
    add_box(bm, (0, -0.02, 0.08), (1.62, 0.78, 0.16))
    courses = [
        (-0.68, 0.06, 0.28, 0.28, 0.55, 0.36),
        (-0.66, 0.08, 0.64, 0.30, 0.50, 0.34),
        (-0.70, 0.04, 1.00, 0.26, 0.58, 0.34),
        (-0.64, 0.10, 1.32, 0.32, 0.46, 0.22),
        (0.68, 0.04, 0.30, 0.30, 0.52, 0.38),
        (0.66, 0.10, 0.66, 0.28, 0.48, 0.32),
        (0.70, 0.02, 1.02, 0.26, 0.60, 0.36),
        (0.64, 0.08, 1.32, 0.34, 0.44, 0.20),
        (-0.28, 0.12, 1.28, 0.42, 0.36, 0.20),
        (0.16, 0.06, 1.30, 0.40, 0.40, 0.18),
        (0.0, 0.02, 1.46, 0.70, 0.28, 0.12),
    ]
    for block in courses:
        add_box(bm, block[:3], block[3:])
    # Log niche on the right, in front of the jamb.
    add_box(bm, (0.72, -0.22, 0.16), (0.22, 0.28, 0.18))
    hearth = mesh_of("hearth__masonry", bm, stone_warm, grain=0.14, seed=5)
    bm = bmesh.new()
    # Recessed firebox. The mouth is the -Y face; the back sits deeper in +Y.
    add_box(bm, (0, 0.10, 0.42), (0.72, 0.36, 0.46))
    add_box(bm, (0, 0.22, 0.62), (0.58, 0.16, 0.22))
    firebox = mesh_of("hearth__firebox", bm, stone_dark, grain=0.06, seed=6)
    bm = bmesh.new()
    add_box(bm, (0, -0.02, 1.18), (0.78, 0.22, 0.16))
    add_box(bm, (0, 0.02, 1.34), (0.46, 0.16, 0.10))
    hood = mesh_of("hearth__soot", bm, soot, grain=0.04, seed=8)
    bm = bmesh.new()
    add_box(bm, (0, -0.08, 1.08), (0.70, 0.03, 0.03))
    add_box(bm, (0.12, -0.06, 0.78), (0.03, 0.03, 0.48))
    add_box(bm, (0.12, -0.16, 0.52), (0.08, 0.08, 0.03))
    hook = mesh_of("hearth__iron", bm, metal, grain=0.03, seed=1)
    bm = bmesh.new()
    add_box(bm, (0, 0.0, 0.20), (0.22, 0.12, 0.03))
    coals = mesh_of("hearth__ember", bm, ember_soft, grain=0)
    bm = bmesh.new()
    add_box(bm, (0.70, -0.28, 0.10), (0.16, 0.08, 0.07))
    add_box(bm, (0.74, -0.30, 0.18), (0.18, 0.07, 0.06))
    add_box(bm, (0.68, -0.26, 0.25), (0.14, 0.07, 0.06))
    logs = mesh_of("hearth__logs", bm, wood_dark, grain=0.1, seed=4)
    keep("hearth", [hearth, firebox, hood, hook, coals, logs])

    # Bakery oven. Mouth on -Y.
    bm = bmesh.new()
    add_box(bm, (0, 0.04, 0.78), (1.28, 0.92, 1.42))
    add_box(bm, (0, 0.02, 1.58), (0.48, 0.48, 0.22))
    add_box(bm, (-0.52, -0.42, 0.16), (0.16, 0.16, 0.32))
    add_box(bm, (0.52, -0.42, 0.16), (0.16, 0.16, 0.32))
    oven = mesh_of("oven__stone", bm, stone_warm, grain=0.14, seed=7)
    bm = bmesh.new()
    add_box(bm, (0, -0.42, 0.58), (0.56, 0.08, 0.42))
    add_box(bm, (0, -0.46, 0.82), (0.7, 0.06, 0.08))
    mouth = mesh_of("oven__mouth", bm, stone_dark, grain=0.08, seed=2)
    bm = bmesh.new()
    add_box(bm, (0, -0.4, 0.48), (0.36, 0.04, 0.16))
    glow = mesh_of("oven__ember", bm, ember, grain=0)
    keep("oven", [oven, mouth, glow])

    # Anvil.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.16), (0.42, 0.28, 0.32))
    add_box(bm, (0, 0, 0.42), (0.22, 0.16, 0.22))
    add_box(bm, (0.05, 0, 0.62), (0.55, 0.22, 0.16))
    add_box(bm, (0.42, 0, 0.6), (0.28, 0.12, 0.1))
    keep("anvil", [mesh_of("anvil", bm, metal, smooth=True, grain=0.04, seed=8)])

    # Forge basin.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.45), (1.1, 0.7, 0.9))
    add_box(bm, (0, 0, 0.95), (0.7, 0.4, 0.12))
    basin = mesh_of("forge__stone", bm, stone, grain=0.05, seed=9)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.82), (0.55, 0.28, 0.06))
    coals = mesh_of("forge__ember", bm, ember, grain=0)
    keep("forge", [basin, coals])

    def bottle(name, glass, body_r, body_h, neck_h, cork_h=0.04):
        bm = bmesh.new()
        cone(bm, body_r, body_r * 0.92, body_h, body_h * 0.5, 12)
        cone(bm, body_r * 0.28, body_r * 0.22, neck_h, body_h + neck_h * 0.5, 8)
        glass_ob = mesh_of(name + "__glass", bm, glass, smooth=True, grain=0)
        bm = bmesh.new()
        cone(bm, body_r * 0.3, body_r * 0.32, cork_h, body_h + neck_h + cork_h * 0.4, 8)
        cork_ob = mesh_of(name + "__cork", bm, cork, grain=0.04, seed=3)
        keep(name, [glass_ob, cork_ob])

    bottle("bottle_a", glass_g, 0.09, 0.28, 0.12)
    bottle("bottle_b", glass_a, 0.11, 0.2, 0.05)
    bottle("bottle_c", glass_b, 0.055, 0.34, 0.1)
    bottle("bottle_d", glass_c, 0.13, 0.24, 0.07)

    # Closed book and a stack.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.03), (0.22, 0.32, 0.05))
    pages = mesh_of("book__paper", bm, paper, grain=0.04, seed=2)
    bm = bmesh.new()
    add_box(bm, (0, -0.15, 0.03), (0.23, 0.02, 0.055))
    spine = mesh_of("book__leather", bm, leather, grain=0.05, seed=1)
    keep("book", [pages, spine])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.035), (0.24, 0.34, 0.06))
    add_box(bm, (0.02, 0.02, 0.1), (0.2, 0.3, 0.05))
    add_box(bm, (-0.01, -0.01, 0.16), (0.22, 0.32, 0.045))
    stack_pages = mesh_of("books__paper", bm, paper, grain=0.05, seed=4)
    bm = bmesh.new()
    add_box(bm, (0, -0.16, 0.09), (0.25, 0.025, 0.18))
    stack_spine = mesh_of("books__leather", bm, leather, grain=0.04, seed=2)
    keep("books", [stack_pages, stack_spine])

    # Hanging herb bundle. The tie is the top, stems hang down, so the mesh
    # still rests on Z = 0 at the stem tips. Hang it by placing the floor at the beam.
    bm = bmesh.new()
    for i, x in enumerate((-0.04, 0.0, 0.04)):
        cone(bm, 0.012, 0.004, 0.42, 0.21, 5)
        sphere(bm, 0.05, (x, 0.0, 0.34 + (i % 2) * 0.03), 8, 5, 1.1, 0.7, 0.8)
    stems = mesh_of("herb__leaf", bm, herb, smooth=True, grain=0.08, seed=6)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.4), (0.1, 0.04, 0.03))
    tie = mesh_of("herb__cloth", bm, cloth_cream, grain=0)
    keep("herb_bundle", [stems, tie])

    # Mortar and pestle.
    bm = bmesh.new()
    cone(bm, 0.11, 0.14, 0.1, 0.06, 12)
    bowl = mesh_of("mortar__stone", bm, stone, smooth=True, grain=0.04, seed=2)
    bm = bmesh.new()
    cone(bm, 0.018, 0.028, 0.16, 0.14, 8)
    pestle = mesh_of("mortar__wood", bm, wood, grain=0.06, seed=1)
    keep("mortar", [bowl, pestle])

    # Bread and a peel tray.
    bm = bmesh.new()
    sphere(bm, 0.12, (0, 0, 0.08), 10, 6, 1.35, 0.8, 0.7)
    keep("bread", [mesh_of("bread", bm, bread, smooth=True, grain=0.06, seed=2)])

    bm = bmesh.new()
    add_box(bm, (0, 0.05, 0.02), (0.7, 0.42, 0.03))
    add_box(bm, (0, -0.28, 0.02), (0.12, 0.28, 0.025))
    tray = mesh_of("tray__wood", bm, wood, grain=0.1, seed=3)
    bm = bmesh.new()
    sphere(bm, 0.07, (-0.16, 0.05, 0.08), 8, 5, 1.3, 0.85, 0.65)
    sphere(bm, 0.07, (0.12, 0.08, 0.08), 8, 5, 1.2, 0.9, 0.7)
    loaves = mesh_of("tray__bread", bm, bread, smooth=True, grain=0.05, seed=4)
    keep("tray", [tray, loaves])

    # Candle and a three-branch stand.
    bm = bmesh.new()
    cone(bm, 0.025, 0.02, 0.14, 0.07, 8)
    wax = mesh_of("candle__cream", bm, cloth_cream, grain=0.03, seed=1)
    bm = bmesh.new()
    cone(bm, 0.012, 0.0, 0.05, 0.16, 6)
    tip = mesh_of("candle__flame", bm, flame, smooth=True, grain=0)
    keep("candle", [wax, tip])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.02), (0.28, 0.1, 0.03))
    add_box(bm, (0, 0, 0.1), (0.02, 0.02, 0.16))
    for x in (-0.1, 0.0, 0.1):
        cone(bm, 0.02, 0.016, 0.1, 0.2, 6)
    stand = mesh_of("candelabra__metal", bm, metal, grain=0.03, seed=2)
    bm = bmesh.new()
    for x in (-0.1, 0.0, 0.1):
        cone(bm, 0.01, 0.0, 0.045, 0.27, 5)
    flames = mesh_of("candelabra__flame", bm, flame, smooth=True, grain=0)
    keep("candelabra", [stand, flames])

    # Pew. Long axis X, with a back on -Y.
    bm = bmesh.new()
    add_box(bm, (0, 0.05, 0.46), (2.1, 0.36, 0.06))
    add_box(bm, (0, -0.12, 0.72), (2.1, 0.06, 0.5))
    for x in (-0.9, 0.9):
        add_box(bm, (x, 0.0, 0.24), (0.08, 0.36, 0.46))
    keep("pew", [mesh_of("pew", bm, wood_dark, grain=0.1, seed=5)])

    # Rug.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.012), (2.4, 1.6, 0.02))
    rug = mesh_of("rug__cloth", bm, cloth_red, grain=0.04, seed=1)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.02), (2.15, 1.35, 0.008))
    border = mesh_of("rug__trim", bm, cloth_cream, grain=0.03, seed=2)
    keep("rug", [rug, border])

    # Planter: pot plus a shrub, one piece.
    bm = bmesh.new()
    cone(bm, 0.18, 0.24, 0.28, 0.14, 10)
    pot = mesh_of("planter__stone", bm, stone, smooth=True, grain=0.05, seed=2)
    bm = bmesh.new()
    sphere(bm, 0.2, (0, 0, 0.42), 8, 5, 1.1, 1.0, 0.8)
    sphere(bm, 0.14, (0.1, 0.06, 0.5), 7, 4, 1, 1, 0.8)
    shrub = mesh_of("planter__leaf", bm, leaf, smooth=True, grain=0.1, seed=4)
    keep("planter", [pot, shrub])

    # Freestanding shrub.
    bm = bmesh.new()
    sphere(bm, 0.38, (0, 0, 0.36), 8, 5, 1.15, 1.0, 0.85)
    sphere(bm, 0.26, (0.22, 0.12, 0.42), 7, 4)
    sphere(bm, 0.22, (-0.18, -0.08, 0.34), 7, 4)
    keep("shrub", [mesh_of("shrub", bm, leaf, smooth=True, grain=0.12, seed=7)])

    # Grass card. Two crossed quads using the blade texture.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.28), (0.42, 0.02, 0.56))
    add_box(bm, (0, 0, 0.28), (0.02, 0.42, 0.56))
    keep("grass", [mesh_of("grass", bm, grass, grain=0)])

    # Reeds.
    bm = bmesh.new()
    for i in range(6):
        ang = i * 0.7
        x = math.sin(ang) * 0.08
        y = math.cos(ang) * 0.08
        add_box(bm, (x, y, 0.55), (0.03, 0.015, 1.1))
    keep("reed", [mesh_of("reed", bm, herb, grain=0.08, seed=3)])

    # Small flower.
    bm = bmesh.new()
    cone(bm, 0.012, 0.008, 0.22, 0.11, 5)
    stem = mesh_of("flower__leaf", bm, leaf, grain=0)
    bm = bmesh.new()
    sphere(bm, 0.05, (0, 0, 0.24), 6, 4)
    head = mesh_of("flower__cloth", bm, cloth_cream, smooth=True, grain=0)
    keep("flower", [stem, head])

    # Hay bale.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.32), (1.15, 0.7, 0.58))
    add_box(bm, (0, 0, 0.32), (1.18, 0.04, 0.08))
    keep("hay", [mesh_of("hay", bm, hay, grain=0.1, seed=4)])

    # Tool board.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.7), (0.9, 0.06, 1.3))
    board = mesh_of("tools__wood", bm, wood_dark, grain=0.08, seed=2)
    bm = bmesh.new()
    add_box(bm, (-0.2, -0.05, 0.85), (0.04, 0.04, 0.7))
    add_box(bm, (0.15, -0.05, 0.55), (0.28, 0.03, 0.04))
    add_box(bm, (0.22, -0.05, 1.0), (0.05, 0.04, 0.4))
    irons = mesh_of("tools__metal", bm, metal, grain=0.03, seed=1)
    keep("tools", [board, irons])

    # Crate of bottles, for a stall.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.16), (0.7, 0.48, 0.32))
    crate = mesh_of("goods__wood", bm, wood, grain=0.1, seed=2)
    bm = bmesh.new()
    for i, (x, y) in enumerate(((-0.16, -0.08), (0.0, -0.06), (0.16, -0.1), (-0.08, 0.1), (0.12, 0.1))):
        h = 0.18 + (i % 3) * 0.04
        cone(bm, 0.045, 0.04, h, 0.32 + h * 0.5, 8)
    bottles = mesh_of("goods__glass", bm, glass_g, smooth=True, grain=0)
    keep("goods", [crate, bottles])

    def sign(name, panel_mat, seed):
        bm = bmesh.new()
        add_box(bm, (0, 0, 0.62), (0.1, 0.1, 0.95))
        add_box(bm, (0, 0.28, 1.05), (0.1, 0.58, 0.08))
        add_box(bm, (0, 0.5, 0.58), (1.05, 0.08, 0.72))
        board = mesh_of(name + "__wood", bm, wood_dark, grain=0.12, seed=seed)
        bm = bmesh.new()
        add_box(bm, (0, 0.56, 0.58), (0.78, 0.03, 0.5))
        panel = mesh_of(name + "__panel", bm, panel_mat, grain=0.08, seed=seed + 1)
        keep(name, [board, panel])

    sign("sign_shop", cloth_cream, 1)
    sign("sign_inn", cloth_red, 2)
    sign("sign_apo", cloth_green, 3)
    sign("sign_bake", bread, 4)

    # Pebble cluster, for foundation edges.
    bm = bmesh.new()
    sphere(bm, 0.12, (0, 0, 0.06), 6, 4, 1.3, 1.0, 0.55)
    sphere(bm, 0.08, (0.14, 0.06, 0.04), 5, 3, 1.2, 0.9, 0.5)
    sphere(bm, 0.07, (-0.1, 0.05, 0.035), 5, 3, 1.1, 1.0, 0.45)
    keep("pebbles", [mesh_of("pebbles", bm, stone, smooth=True, grain=0.06, seed=3)])

    # Gear, for the mill.
    bm = bmesh.new()
    cone(bm, 0.08, 0.08, 0.12, 0.06, 10)
    hub = mesh_of("gear__hub", bm, wood, grain=0.06, seed=1)
    bm = bmesh.new()
    for i in range(6):
        ang = i * math.pi / 3
        add_box(bm, (math.cos(ang) * 0.28, math.sin(ang) * 0.28, 0.06), (0.22, 0.08, 0.06))
    teeth = mesh_of("gear__wood", bm, wood_dark, grain=0.08, seed=2)
    # The tooth boxes are axis-aligned, which is enough of a wheel at this distance.
    keep("gear", [hub, teeth])

    # Domestic kit. Original geometry, seated on Z = 0, then centered with the rest of the dress set.
    # Fronts face Blender -Y, which is +Z in Three, so yaw 0 presents the piece into a room from a north wall.
    madder = new_mat("dress_madder", (0.55, 0.16, 0.14), 0.72)
    ochre = new_mat("dress_ochre", (0.62, 0.42, 0.16), 0.7)
    paint_blue = new_mat("dress_paint_blue", (0.22, 0.34, 0.48), 0.55)
    clay = new_mat("dress_clay", (0.62, 0.56, 0.48), 0.82)

    bm = bmesh.new()
    add_box(bm, (0, 0.06, 0.4), (2.55, 0.4, 0.8))
    add_box(bm, (0, 0.04, 0.88), (2.55, 0.38, 0.14))
    add_box(bm, (-0.84, -0.08, 1.28), (0.05, 0.28, 0.66))
    add_box(bm, (0, -0.08, 1.28), (0.05, 0.28, 0.66))
    add_box(bm, (0.84, -0.08, 1.28), (0.05, 0.28, 0.66))
    add_box(bm, (0, 0.02, 1.64), (2.62, 0.46, 0.08))
    add_box(bm, (0, -0.02, 1.82), (2.48, 0.36, 0.05))
    cabinet = mesh_of("cabinet__wood", bm, wood, grain=0.12, seed=2)
    bm = bmesh.new()
    add_box(bm, (-0.64, -0.16, 0.4), (0.08, 0.03, 0.16))
    add_box(bm, (0.64, -0.16, 0.4), (0.08, 0.03, 0.16))
    add_box(bm, (0, -0.16, 0.88), (0.46, 0.03, 0.04))
    pulls = mesh_of("cabinet__iron", bm, metal, grain=0.04, seed=1)
    bm = bmesh.new()
    for i, x in enumerate((-0.9, -0.45, 0.0, 0.45, 0.9)):
        if i % 2 == 0:
            add_box(bm, (x, -0.16, 1.28), (0.12, 0.12, 0.2))
        else:
            sphere(bm, 0.09, (x, -0.14, 1.36), 8, 5)
        sphere(bm, 0.07, (x, -0.12, 1.78), 8, 5)
    jars = mesh_of("cabinet__glass", bm, glass_a, smooth=True, grain=0)
    keep("cabinet", [cabinet, pulls, jars])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.74), (1.4, 0.62, 0.06))
    add_box(bm, (-0.52, 0.02, 0.36), (0.32, 0.52, 0.72))
    add_box(bm, (0.52, 0.02, 0.36), (0.32, 0.52, 0.72))
    desk = mesh_of("desk__wood", bm, wood, grain=0.12, seed=3)
    bm = bmesh.new()
    add_box(bm, (-0.52, -0.26, 0.5), (0.16, 0.03, 0.03))
    add_box(bm, (0.52, -0.26, 0.22), (0.16, 0.03, 0.03))
    desk_iron = mesh_of("desk__iron", bm, metal, grain=0.04, seed=1)
    keep("desk", [desk, desk_iron])

    bm = bmesh.new()
    add_box(bm, (0, 0.86, 0.55), (1.08, 0.08, 0.95))
    add_box(bm, (0, -0.86, 0.28), (1.08, 0.08, 0.42))
    add_box(bm, (-0.5, 0, 0.22), (0.07, 1.68, 0.1))
    add_box(bm, (0.5, 0, 0.22), (0.07, 1.68, 0.1))
    for sx in (-0.46, 0.46):
        for sy in (-0.8, 0.8):
            add_box(bm, (sx, sy, 0.16), (0.08, 0.08, 0.32))
    frame = mesh_of("bedstead__wood", bm, wood_dark, grain=0.14, seed=4)
    bm = bmesh.new()
    add_box(bm, (0, -0.02, 0.36), (0.92, 1.55, 0.16))
    add_box(bm, (0, 0.2, 0.46), (0.84, 1.0, 0.08))
    mattress = mesh_of("bedstead__cloth", bm, cloth_cream, grain=0.06, seed=2)
    def quilt_sheet(name, y0, y1, z, amp, waves, mat, seed):
        mesh = bmesh.new()
        cols, rows = 8, 14
        grid = []
        for j in range(rows + 1):
            v = j / rows
            row = []
            for i in range(cols + 1):
                u = i / cols
                x = -0.46 + 0.92 * u
                y = y0 + (y1 - y0) * v
                fold = amp * math.sin(v * waves * math.pi) * math.sin(u * math.pi)
                row.append((x, y, z + fold))
            grid.append(row)
        for j in range(rows):
            for i in range(cols):
                _quad_dress(mesh, grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])
        return mesh_of(name, mesh, mat, grain=0.05, seed=seed)

    quilt = quilt_sheet("bedstead__quilt", -0.78, 0.15, 0.52, 0.02, 3.0, madder, 3)
    keep("bedstead", [frame, mattress, quilt])

    # Occupied guest bed. Same frame, a creased quilt turned down, pillow askew.
    bm = bmesh.new()
    add_box(bm, (0, 0.86, 0.58), (1.08, 0.08, 1.02))
    add_box(bm, (0, -0.86, 0.28), (1.08, 0.08, 0.42))
    add_box(bm, (-0.5, 0, 0.22), (0.07, 1.68, 0.1))
    add_box(bm, (0.5, 0, 0.22), (0.07, 1.68, 0.1))
    for sx in (-0.46, 0.46):
        for sy in (-0.8, 0.8):
            add_box(bm, (sx, sy, 0.16), (0.08, 0.08, 0.32))
    slept_frame = mesh_of("bed_slept__wood", bm, wood_dark, grain=0.14, seed=5)
    bm = bmesh.new()
    add_box(bm, (0, -0.02, 0.36), (0.92, 1.55, 0.16))
    add_box(bm, (0.08, 0.55, 0.50), (0.36, 0.28, 0.1))
    slept_mattress = mesh_of("bed_slept__cloth", bm, cloth_cream, grain=0.06, seed=2)
    slept_quilt = quilt_sheet("bed_slept__quilt", -0.7, 0.35, 0.50, 0.045, 5.0, madder, 6)
    keep("bed_slept", [slept_frame, slept_mattress, slept_quilt])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.74), (1.4, 0.56, 0.06))
    add_box(bm, (-0.62, 0, 0.36), (0.08, 0.5, 0.72))
    add_box(bm, (0.62, 0, 0.36), (0.08, 0.5, 0.72))
    add_box(bm, (0.42, 0.02, 0.28), (0.2, 0.4, 0.5))
    sew = mesh_of("sewbench__wood", bm, wood, grain=0.12, seed=5)
    bm = bmesh.new()
    add_box(bm, (-0.28, 0.02, 0.8), (0.36, 0.28, 0.08))
    add_box(bm, (-0.22, 0.04, 0.87), (0.24, 0.18, 0.05))
    folded = mesh_of("sewbench__cloth", bm, madder, grain=0.05, seed=2)
    bm = bmesh.new()
    add_box(bm, (0.18, 0.02, 0.82), (0.08, 0.08, 0.12))
    spool = mesh_of("sewbench__spool", bm, ochre, grain=0.04, seed=1)
    keep("sewbench", [sew, folded, spool])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.62), (0.58, 0.1, 0.95))
    add_box(bm, (0.16, 0.02, 0.22), (0.26, 0.06, 0.4))
    cloak = mesh_of("cloak__cloth", bm, madder, grain=0.08, seed=4)
    keep("cloak", [cloak])

    bm = bmesh.new()
    cone(bm, 0.07, 0.12, 0.05, 0.045, 14)
    cone(bm, 0.05, 0.09, 0.035, 0.055, 14)
    bowl = mesh_of("bowl__clay", bm, clay, smooth=True, grain=0.04, seed=2)
    keep("bowl", [bowl])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.1), (0.2, 0.16, 0.16))
    add_box(bm, (0.1, 0, 0.22), (0.04, 0.1, 0.14))
    kettle = mesh_of("kettle__iron", bm, metal, grain=0.05, seed=2)
    keep("kettle", [kettle])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.12), (0.28, 0.28, 0.18))
    add_box(bm, (0, 0, 0.26), (0.05, 0.05, 0.14))
    pot = mesh_of("pot__iron", bm, metal, grain=0.06, seed=3)
    keep("pot", [pot])

    # Trestle table. Thick top, splayed pegged ends, under-stretcher.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.72), (1.42, 0.78, 0.055))
    add_box(bm, (0, 0, 0.688), (1.36, 0.72, 0.02))
    for x, splay in ((-0.52, 1), (0.52, 1)):
        add_box(bm, (x - 0.04, 0, 0.36), (0.055, 0.08, 0.68))
        add_box(bm, (x + 0.04, 0, 0.36), (0.055, 0.08, 0.68))
        add_box(bm, (x, -0.28, 0.10), (0.08, 0.16, 0.08))
        add_box(bm, (x, 0.28, 0.10), (0.08, 0.16, 0.08))
        add_box(bm, (x, 0, 0.16), (0.06, 0.62, 0.045))
        # Pegs through the trestle.
        add_box(bm, (x, -0.05, 0.55), (0.09, 0.025, 0.025))
        add_box(bm, (x, 0.05, 0.48), (0.09, 0.025, 0.025))
    add_box(bm, (0, 0, 0.18), (0.92, 0.06, 0.05))
    dining = mesh_of("dining__wood", bm, wood_dark, grain=0.12, seed=6)
    keep("dining", [dining])

    bm = bmesh.new()
    add_box(bm, (0, 0.04, 0.68), (1.15, 0.4, 1.36))
    add_box(bm, (0, -0.14, 1.16), (1.2, 0.14, 0.06))
    dresser = mesh_of("dresser__wood", bm, paint_blue, grain=0.1, seed=4)
    bm = bmesh.new()
    for i, x in enumerate((-0.32, 0.0, 0.32)):
        add_box(bm, (x, -0.16, 1.28), (0.16, 0.16, 0.03))
        if i != 1:
            sphere(bm, 0.07, (x, -0.12, 0.55), 8, 5)
    crockery = mesh_of("dresser__clay", bm, clay, grain=0.06, seed=2)
    keep("dresser", [dresser, crockery])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.42), (1.7, 0.4, 0.08))
    add_box(bm, (0, 0.14, 0.72), (1.7, 0.06, 0.52))
    add_box(bm, (-0.78, 0, 0.36), (0.08, 0.34, 0.72))
    add_box(bm, (0.78, 0, 0.36), (0.08, 0.34, 0.72))
    wallbench = mesh_of("wallbench__wood", bm, wood, grain=0.12, seed=3)
    bm = bmesh.new()
    add_box(bm, (0.15, 0.02, 0.48), (0.46, 0.28, 0.04))
    cushion = mesh_of("wallbench__cloth", bm, ochre, grain=0.05, seed=1)
    keep("wallbench", [wallbench, cushion])

    bm = bmesh.new()
    add_box(bm, (-0.58, 0, 0.9), (0.08, 0.08, 1.8))
    add_box(bm, (0.58, 0, 0.9), (0.08, 0.08, 1.8))
    add_box(bm, (0, 0, 1.7), (1.3, 0.06, 0.08))
    screen = mesh_of("screen__wood", bm, wood, grain=0.12, seed=2)
    bm = bmesh.new()
    for x in (-0.36, -0.12, 0.12, 0.36):
        add_box(bm, (x, -0.02, 0.75), (0.18, 0.03, 1.25))
    curtain = mesh_of("screen__cloth", bm, cloth_green, grain=0.06, seed=2)
    keep("screen", [screen, curtain])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.05), (0.16, 0.1, 0.06))
    sphere(bm, 0.07, (0, 0, 0.12), 8, 5)
    toy = mesh_of("toy__wood", bm, ochre, grain=0.08, seed=1)
    keep("toy", [toy])

    bm = bmesh.new()
    add_box(bm, (-0.14, 0, 0.55), (0.24, 0.07, 0.95))
    add_box(bm, (0.16, 0, 0.42), (0.2, 0.06, 0.72))
    add_box(bm, (0, 0, 1.08), (0.55, 0.06, 0.05))
    coats = mesh_of("coats__cloth", bm, cloth_blue, grain=0.08, seed=3)
    keep("coats", [coats])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.22), (0.72, 0.42, 0.4))
    add_box(bm, (-0.08, 0, 0.46), (0.5, 0.36, 0.05))
    add_box(bm, (0.18, -0.02, 0.52), (0.22, 0.16, 0.04))
    chest = mesh_of("chest__wood", bm, wood_dark, grain=0.14, seed=5)
    bm = bmesh.new()
    add_box(bm, (0.12, -0.04, 0.5), (0.2, 0.16, 0.04))
    packed = mesh_of("chest__cloth", bm, cloth_blue, grain=0.05, seed=2)
    keep("chest", [chest, packed])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.62), (0.72, 0.06, 0.06))
    add_box(bm, (-0.22, 0, 0.42), (0.04, 0.04, 0.32))
    add_box(bm, (0.2, 0, 0.38), (0.04, 0.04, 0.36))
    pegs = mesh_of("pegs__wood", bm, wood, grain=0.1, seed=2)
    keep("pegs", [pegs])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.74), (0.58, 0.40, 0.045))
    for sx in (-0.22, 0.22):
        for sy in (-0.14, 0.14):
            add_box(bm, (sx, sy, 0.36), (0.045, 0.045, 0.70))
    add_box(bm, (0, 0, 0.16), (0.46, 0.035, 0.035))
    add_box(bm, (0.24, 0, 0.62), (0.03, 0.03, 0.22))
    add_box(bm, (0.24, 0.10, 0.72), (0.03, 0.16, 0.03))
    wash = mesh_of("washstand__wood", bm, wood, grain=0.1, seed=3)
    bm = bmesh.new()
    cone(bm, 0.06, 0.11, 0.045, 0.80, 12)
    cone(bm, 0.045, 0.085, 0.03, 0.81, 12)
    basin = mesh_of("washstand__clay", bm, clay, smooth=True, grain=0.04, seed=1)
    keep("washstand", [wash, basin])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.32), (0.62, 0.04, 0.48))
    add_box(bm, (0, 0, 0.32), (0.72, 0.02, 0.58))
    fade = mesh_of("patch__paper", bm, paper, grain=0.04, seed=1)
    bm = bmesh.new()
    add_box(bm, (0, 0.01, 0.58), (0.04, 0.04, 0.04))
    nail = mesh_of("patch__iron", bm, metal, grain=0.02, seed=1)
    keep("patch", [fade, nail])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.08), (0.1, 0.1, 0.16))
    add_box(bm, (0.16, 0.06, 0.32), (0.38, 0.22, 0.06))
    add_box(bm, (-0.14, -0.08, 0.4), (0.36, 0.2, 0.06))
    add_box(bm, (0.04, 0.12, 0.52), (0.32, 0.24, 0.06))
    add_box(bm, (-0.06, 0.02, 0.66), (0.28, 0.16, 0.05))
    add_box(bm, (0.1, -0.1, 0.58), (0.22, 0.18, 0.05))
    leaves = mesh_of("leafwide__leaf", bm, leaf, grain=0.06, seed=2)
    keep("leafwide", [leaves])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.5), (0.05, 0.05, 1.0))
    for z, w in ((0.42, 0.16), (0.62, 0.18), (0.82, 0.14), (1.0, 0.1)):
        add_box(bm, (0, 0, z), (w, w, 0.08))
    spike = mesh_of("bloom__stem", bm, leaf, grain=0.05, seed=1)
    bm = bmesh.new()
    for z, r in ((0.48, 0.07), (0.66, 0.08), (0.84, 0.07), (1.02, 0.05)):
        sphere(bm, r, (0, 0, z), 7, 5)
    flowers = mesh_of("bloom__flower", bm, madder, smooth=True, grain=0)
    keep("bloom", [spike, flowers])

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.32), (0.1, 0.1, 0.64))
    add_box(bm, (0.12, 0.04, 0.55), (0.22, 0.06, 0.06))
    add_box(bm, (-0.1, -0.05, 0.46), (0.18, 0.06, 0.06))
    add_box(bm, (0.02, 0.08, 0.68), (0.16, 0.05, 0.05))
    stem = mesh_of("woody__bark", bm, wood_dark, grain=0.12, seed=4)
    bm = bmesh.new()
    sphere(bm, 0.16, (0.16, 0.04, 0.62), 8, 6)
    sphere(bm, 0.14, (-0.1, -0.06, 0.54), 8, 6)
    sphere(bm, 0.13, (0.02, 0.06, 0.74), 8, 5)
    crown = mesh_of("woody__leaf", bm, leaf, smooth=True, grain=0.05, seed=2)
    keep("woody", [stem, crown])


    # Pillow.
    bm = bmesh.new()
    sphere(bm, 0.16, (0, 0, 0.08), 8, 5, 1.4, 0.9, 0.45)
    keep("pillow", [mesh_of("pillow", bm, cloth_cream, smooth=True, grain=0.05, seed=2)])


def write_manifest():
    lines = [
        "/** Generated by tools/dress_kit.py. Sizes are meters in Three.js (width, height, depth). */",
        "export const DRESS_FILE = '/models/dress.glb'",
        "export type DressPart = { node: string; material: 'source' }",
        "export type DressAsset = {",
        "  id: string",
        "  node: string",
        "  size: [number, number, number]",
        "  material: 'source'",
        "  license: 'original'",
        "  collision: 'none'",
        "  parts: DressPart[]",
        "}",
        "export const DRESS: Record<string, DressAsset> = {",
    ]
    for asset, nodes, size in RECORDS:
        parts = ", ".join(f"{{ node: '{node}', material: 'source' }}" for node in nodes)
        lines.append(
            f"  {asset}: {{ id: '{asset}', node: '{nodes[0]}', size: [{size[0]}, {size[1]}, {size[2]}], material: 'source', license: 'original', collision: 'none', parts: [{parts}] }},"
        )
    lines.append("}")
    lines.append("")
    with open(MANIFEST, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


def main():
    build()
    # Drop anything that is not one of our meshes (cameras, lights).
    keep_names = {node for _, nodes, _ in RECORDS for node in nodes}
    for obj in list(bpy.data.objects):
        if obj.name not in keep_names:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    write_manifest()
    mask_grass(OUT)
    print("wrote", OUT)


def mask_grass(path):
    """Blender 5 exports a linked image alpha as BLEND. Grass cards need a cutoff."""
    data = open(path, "rb").read()
    magic, version, _length = struct.unpack_from("<III", data, 0)
    jlen, jtype = struct.unpack_from("<I4s", data, 12)
    document = json.loads(data[20 : 20 + jlen])
    rest = data[20 + jlen :]
    for material in document.get("materials", []):
        if material.get("name") == "dress_grass":
            material["alphaMode"] = "MASK"
            material["alphaCutoff"] = 0.4
    payload = json.dumps(document, separators=(",", ":")).encode()
    payload += b" " * ((4 - len(payload) % 4) % 4)
    total = 12 + 8 + len(payload) + len(rest)
    out = struct.pack("<III", magic, version, total)
    out += struct.pack("<I", len(payload)) + jtype + payload + rest
    open(path, "wb").write(out)


if __name__ == "__main__":
    main()
