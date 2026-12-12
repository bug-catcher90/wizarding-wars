"""Ollivanders — HL-inspired mid-poly Blender shell.

Street east, open west back, N/S party sides (spaced on map for now).
Hero: SE corner two-tier bow (lower larger, upper smaller) + mid timber fascia
with gold wand-shop lettering. Bent stone massing + steep irregular slate roof.

Footprint PLAN (−5..0 × 12..16.5, door E/W @ 13.6). Thin tall shop. Ground authored at 0.
"""

from __future__ import annotations

import math
import os
import random

import bmesh
import bpy
import mathutils
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SHOP_TS = os.path.join(ROOT, "src", "data", "shopAssembly.ts")
BLEND_OUT = os.path.join(ROOT, "tools", "sources", "bellhollow-ollivanders.blend")

STOREY = 3.125
THICK = 0.406
GROUND = 0.0
X0, Z0, X1, Z1 = -5.0, 12.0, 0.0, 16.5
DOOR_Z = 13.6
DOOR_HALF = 0.58
DOOR_H = 2.35
LOFT = GROUND + STOREY
WALL_TOP = GROUND + 2 * STOREY
LEFT_Z = DOOR_Z - 1.15
# SE corner bow center (street east + south party)
CORNER_X, CORNER_Z = X1, Z1
FASCIA_Y0 = LOFT - 0.28
FASCIA_Y1 = LOFT + 0.42


def _mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return new_mat(name, color, rough, metal, emit, alpha)


def _paint_white(ob):
    mesh = ob.data
    if not mesh.vertices:
        return
    bm = bmesh.new()
    bm.from_mesh(mesh)
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    white = (1.0, 1.0, 1.0, 1.0)
    for face in bm.faces:
        for loop in face.loops:
            loop[layer] = white
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def _obj_from_bm(name, bm, mat):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        mesh.materials.append(mat)
    _paint_white(ob)
    return ob


def _cube(name, loc, scale, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if mat:
        ob.data.materials.append(mat)
    _paint_white(ob)
    return ob


def _apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    for mod in list(ob.modifiers):
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            if mod.name in ob.modifiers:
                ob.modifiers.remove(mod)
    ob.select_set(False)


def _bevel(ob, width=0.02, segments=3, angle=30):
    mod = ob.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle)
    mod.harden_normals = True
    mod.use_clamp_overlap = True
    wn = ob.modifiers.new(name="WN", type="WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"
    wn.keep_sharp = True
    _apply_mods(ob)
    try:
        bpy.ops.object.shade_smooth()
    except Exception:
        for poly in ob.data.polygons:
            poly.use_smooth = True


def _boolean_diff(host, cutter):
    mod = host.modifiers.new(name="Bool", type="BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    _apply_mods(host)
    bpy.data.objects.remove(cutter, do_unlink=True)


def _join(objs, name, mat=None):
    objs = [ob for ob in objs if ob is not None]
    if not objs:
        raise RuntimeError(f"_join empty: {name}")
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        ob.select_set(False)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    if mat:
        if ob.data.materials:
            ob.data.materials[0] = mat
        else:
            ob.data.materials.append(mat)
    _paint_white(ob)
    return ob


def _add_box_bm(bm, cx, cy, cz, sx, sy, sz):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    for v in geom["verts"]:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + cz


def _add_cyl_bm(bm, cx, cy, cz, radius, depth, segs=8, yaw=0.0, pitch=0.0):
    geom = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segs, radius1=radius, radius2=radius, depth=depth
    )
    rot = mathutils.Euler((pitch, 0.0, yaw), "XYZ").to_matrix()
    for v in geom["verts"]:
        v.co = rot @ v.co
        v.co += Vector((cx, cy, cz))


def _bend_mesh(ob, amount=0.22, seed=7):
    """Wonky vernacular lean — walls bow out, no perfect straight lines."""
    rng = random.Random(seed)
    mesh = ob.data
    for v in mesh.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        h = min(1.0, max(0.0, (z - GROUND) / max(WALL_TOP, 0.1)))
        # Outward lean with height + horizontal wave
        lean = amount * h * h
        wave = amount * 0.55 * math.sin(y * 0.55 + seed) * math.sin(z * 0.4)
        # Push roughly away from plan center
        cx, cy = (X0 + X1) / 2, -((Z0 + Z1) / 2)
        dx, dy = x - cx, y - cy
        dist = math.hypot(dx, dy) + 1e-4
        nx, ny = dx / dist, dy / dist
        jitter = (rng.random() - 0.5) * amount * 0.25
        v.co.x += nx * (lean + wave) + jitter * 0.3
        v.co.y += ny * (lean + wave * 0.8) + jitter * 0.3
        # Slight vertical crook on eaves
        if z > WALL_TOP - 0.4:
            v.co.z += (rng.random() - 0.5) * 0.08
    mesh.update()


def _corner_point(radius, ang, cook=0.0):
    """θ=0 → +X street; θ=π/2 → +Z south. Blender Y = −game Z."""
    fx = CORNER_X + radius * math.cos(ang) + cook * math.cos(ang)
    fz = CORNER_Z + radius * math.sin(ang) + cook * math.sin(ang)
    return fx, fz


def _tier_bay(name, radius, y0, y1, segs, timber_m, glass_m, iron_m, rows, ang0, ang1):
    """Corner-wrapped cylindrical bay tier (single bmesh timber + glass)."""
    angs = [ang0 + i * (ang1 - ang0) / (segs - 1) for i in range(segs)]
    posts = []
    for i, ang in enumerate(angs):
        cook = 0.025 * math.sin(i * 1.6)
        fx, fz = _corner_point(radius, ang, cook)
        posts.append((fx, fz, ang))

    tbm = bmesh.new()
    for i, (fx, fz, ang) in enumerate(posts):
        rad = 0.05 if 0 < i < segs - 1 else 0.08
        _add_cyl_bm(tbm, fx, -fz, (y0 + y1) / 2, rad, (y1 - y0) - 0.1, segs=8, yaw=-ang)
    mid = (y0 + y1) * 0.5
    for rail_z, rad in ((y0 + 0.06, 0.045), (mid, 0.05), (y1 - 0.06, 0.042)):
        for i in range(len(posts) - 1):
            ax, az, _ = posts[i]
            bx, bz, _ = posts[i + 1]
            mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
            length = math.hypot(bx - ax, bz - az) + 0.04
            yaw = math.atan2(-(bz - az), bx - ax)
            _add_cyl_bm(tbm, mx, -mz, rail_z, rad, length, segs=6, pitch=math.pi / 2, yaw=yaw)
    # Sill / head
    sx = CORNER_X + radius * 0.55
    sz = CORNER_Z + radius * 0.55
    _add_box_bm(tbm, sx, -sz, y0 - 0.03, radius * 1.15, radius * 1.15, 0.11)
    _add_box_bm(tbm, sx, -sz, y1 + 0.04, radius * 1.2, radius * 1.2, 0.12)
    timber = _obj_from_bm(f"{name}_timber", tbm, timber_m)
    _bevel(timber, width=0.012, segments=3, angle=28)
    _paint_white(timber)

    gbm = bmesh.new()
    ibm = bmesh.new()
    for i in range(len(posts) - 1):
        ax, az, _ = posts[i]
        bx, bz, _ = posts[i + 1]
        mx = (ax + bx) * 0.5 + 0.04 * ((ax + bx) * 0.5 - CORNER_X) / max(radius, 0.1)
        mz = (az + bz) * 0.5 + 0.04 * ((az + bz) * 0.5 - CORNER_Z) / max(radius, 0.1)
        # Keep panes on the arc
        mx = (ax + bx) * 0.5
        mz = (az + bz) * 0.5
        # Push outward along corner radial
        ox = mx - CORNER_X
        oz = mz - CORNER_Z
        ol = math.hypot(ox, oz) + 1e-4
        mx += 0.05 * ox / ol
        mz += 0.05 * oz / ol
        pw = math.hypot(bx - ax, bz - az) * 0.68
        for r in range(rows):
            t0, t1 = r / rows, (r + 1) / rows
            py0 = y0 + 0.14 + (y1 - y0 - 0.28) * t0
            py1 = y0 + 0.14 + (y1 - y0 - 0.28) * t1
            ph = (py1 - py0) * 0.88
            _add_box_bm(gbm, mx, -mz, (py0 + py1) / 2, 0.032, pw, ph)
            _add_box_bm(ibm, mx + 0.01 * ox / ol, -mz, py0, 0.016, pw, 0.011)
    glass = _obj_from_bm(f"{name}_glass", gbm, glass_m)
    iron = _obj_from_bm(f"{name}_iron", ibm, iron_m)
    _paint_white(glass)
    _paint_white(iron)
    return timber, glass, iron


def _corner_two_tier_bow(timber_m, glass_m, iron_m, wood_m, slate_m):
    """SE corner hero: large lower bow, smaller upper bow, mid fascia between."""
    # Wrap past pure quarter so the bay reads as a corner cylinder from the street
    ang0, ang1 = -0.35, math.pi / 2 + 0.45
    # Clear size step: lower bay bigger, upper bay clearly smaller
    r_lo, r_hi = 1.65, 1.05
    y_lo0, y_lo1 = GROUND + 0.2, FASCIA_Y0 - 0.04
    y_hi0, y_hi1 = FASCIA_Y1 + 0.06, WALL_TOP - 0.45

    lo_t, lo_g, lo_i = _tier_bay(
        "olli_bow_lo", r_lo, y_lo0, y_lo1, 10, timber_m, glass_m, iron_m, rows=4, ang0=ang0, ang1=ang1
    )
    hi_t, hi_g, hi_i = _tier_bay(
        "olli_bow_hi", r_hi, y_hi0, y_hi1, 8, timber_m, glass_m, iron_m, rows=3, ang0=ang0 + 0.08, ang1=ang1 - 0.08
    )

    # Curved mid fascia on the corner (timber band between tiers)
    fbm = bmesh.new()
    segs = 12
    for i in range(segs):
        t0 = i / segs
        t1 = (i + 1) / segs
        a0 = ang0 + (ang1 - ang0) * t0
        a1 = ang0 + (ang1 - ang0) * t1
        r = (r_lo + r_hi) * 0.5 + 0.08
        ax, az = _corner_point(r, a0)
        bx, bz = _corner_point(r, a1)
        mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
        pw = math.hypot(bx - ax, bz - az) + 0.06
        _add_box_bm(fbm, mx, -mz, (FASCIA_Y0 + FASCIA_Y1) / 2, 0.22, pw, FASCIA_Y1 - FASCIA_Y0)
    corner_fascia = _obj_from_bm("olli_corner_fascia", fbm, timber_m)
    _bevel(corner_fascia, width=0.015, segments=2)

    # Slate hoods over each tier — set loc+rot before apply so rotation is local
    hoods = []
    for tag, r, y in (("lo", r_lo, y_lo1 + 0.12), ("hi", r_hi, y_hi1 + 0.18)):
        hx, hz = _corner_point(r * 0.7, math.pi / 4)
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(hx, -hz, y))
        hood = bpy.context.active_object
        hood.name = f"olli_bow_hood_{tag}"
        hood.scale = (r * 1.1, r * 1.1, 0.14)
        hood.rotation_euler = (0.0, math.radians(-10), math.radians(45))
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        hood.data.materials.append(slate_m)
        _paint_white(hood)
        _bevel(hood, width=0.02, segments=2)
        hoods.append(hood)

    stoop = _cube(
        "olli_bow_stoop",
        (CORNER_X + r_lo * 0.45, -(CORNER_Z + r_lo * 0.45), y_lo0 - 0.06),
        (r_lo * 0.9, r_lo * 0.9, 0.1),
        wood_m,
    )
    _bevel(stoop, width=0.02, segments=2)

    timber = _join([lo_t, hi_t, corner_fascia], "olli_bow_timber", timber_m)
    glass = _join([lo_g, hi_g], "olli_bow_glass", glass_m)
    iron = _join([lo_i, hi_i], "olli_bow_iron", iron_m)
    slate = _join(hoods, "olli_bow_slate", slate_m)
    return timber, glass, iron, slate, stoop


def _left_bay(timber_m, glass_m, iron_m, wood_m, slate_m):
    """Small north bay on the flat street face (not corner) + dormer above."""
    depth, half = 0.85, 0.62
    y0, y1 = GROUND + 0.3, GROUND + 2.35
    # Local arc on east face around LEFT_Z
    angs = [-0.7, -0.35, 0.0, 0.35, 0.7]
    posts = []
    for i, ang in enumerate(angs):
        fx = X1 + depth * (0.4 + 0.6 * math.cos(ang))
        fz = LEFT_Z + half * math.sin(ang)
        posts.append((fx, fz, ang))
    tbm = bmesh.new()
    for fx, fz, ang in posts:
        _add_cyl_bm(tbm, fx, -fz, (y0 + y1) / 2, 0.055, y1 - y0 - 0.12, segs=8, yaw=-ang * 0.3)
    for y in (y0, (y0 + y1) / 2, y1):
        for i in range(len(posts) - 1):
            ax, az, _ = posts[i]
            bx, bz, _ = posts[i + 1]
            mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
            length = math.hypot(bx - ax, bz - az) + 0.03
            yaw = math.atan2(-(bz - az), bx - ax)
            _add_cyl_bm(tbm, mx, -mz, y, 0.04, length, segs=6, pitch=math.pi / 2, yaw=yaw)
    _add_box_bm(tbm, X1 + depth * 0.45, -LEFT_Z, y0 - 0.03, depth * 0.8, half * 2.0, 0.1)
    _add_box_bm(tbm, X1 + depth * 0.45, -LEFT_Z, y1 + 0.04, depth * 0.85, half * 2.1, 0.1)
    timber = _obj_from_bm("olli_left_timber", tbm, timber_m)
    _bevel(timber, width=0.012, segments=2)

    gbm = bmesh.new()
    ibm = bmesh.new()
    for i in range(len(posts) - 1):
        ax, az, _ = posts[i]
        bx, bz, _ = posts[i + 1]
        mx, mz = (ax + bx) * 0.5 + 0.04, (az + bz) * 0.5
        pw = math.hypot(bx - ax, bz - az) * 0.7
        for r in range(4):
            t0, t1 = r / 4, (r + 1) / 4
            py0 = y0 + 0.15 + (y1 - y0 - 0.3) * t0
            py1 = y0 + 0.15 + (y1 - y0 - 0.3) * t1
            _add_box_bm(gbm, mx, -mz, (py0 + py1) / 2, 0.03, pw, (py1 - py0) * 0.88)
            _add_box_bm(ibm, mx + 0.01, -mz, py0, 0.015, pw, 0.01)
    glass = _obj_from_bm("olli_left_glass", gbm, glass_m)
    iron = _obj_from_bm("olli_left_iron", ibm, iron_m)

    # Dormer above left bay
    dy = LOFT + 1.2
    dorm = _cube("olli_dormer", (X1 + 0.48, -LEFT_Z, dy), (0.8, 1.1, 1.1), timber_m)
    _bevel(dorm, width=0.02, segments=2)
    timber = _join([timber, dorm], "bay_ollivanders__timber_left", timber_m)
    # Pitched dormer hood
    bm = bmesh.new()
    hw, hd = 0.65, 0.8
    ez, rz = dy + 0.5, dy + 1.25
    cx, cz = X1 + 0.5, LEFT_Z
    v = [
        bm.verts.new((cx - 0.05, -(cz - hd), ez)),
        bm.verts.new((cx + hw, -(cz - hd), ez)),
        bm.verts.new((cx + hw, -(cz + hd), ez)),
        bm.verts.new((cx - 0.05, -(cz + hd), ez)),
        bm.verts.new((cx + hw * 0.3, -(cz - hd), rz)),
        bm.verts.new((cx + hw * 0.3, -(cz + hd), rz)),
    ]
    bm.faces.new((v[0], v[1], v[4]))
    bm.faces.new((v[3], v[5], v[2]))
    bm.faces.new((v[0], v[4], v[5], v[3]))
    bm.faces.new((v[1], v[2], v[5], v[4]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.08)
    hood = _obj_from_bm("olli_dorm_hood", bm, slate_m)
    _bevel(hood, width=0.015, segments=2)
    pane = _cube("olli_dorm_glass", (X1 + 0.88, -LEFT_Z, dy + 0.05), (0.05, 0.6, 0.6), glass_m)
    glass = _join([glass, pane], "bay_ollivanders__glass_left", glass_m)
    return timber, glass, hood, iron


def _safe_gold_text(body, loc, size, gold_m, rot=(math.pi / 2, 0.0, math.pi / 2)):
    """Extruded text; discard if bounds explode."""
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
    curve = bpy.data.curves.new(name=f"olli_txt_{body[:8]}", type="FONT")
    curve.body = body
    curve.size = size
    curve.extrude = 0.01
    curve.bevel_depth = 0.0015
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    if os.path.isfile(font_path):
        curve.font = bpy.data.fonts.load(font_path)
    ob = bpy.data.objects.new(f"olli_gold_{body[:8]}", curve)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.convert(target="MESH")
    mesh_ob = bpy.context.active_object
    bb = [mesh_ob.matrix_world @ Vector(c) for c in mesh_ob.bound_box]
    xs = [v.x for v in bb]
    ys = [v.y for v in bb]
    zs = [v.z for v in bb]
    ok = (
        max(xs) - min(xs) < 4.5
        and max(ys) - min(ys) < 1.2
        and max(zs) - min(zs) < 0.6
        and abs((min(zs) + max(zs)) / 2 - loc[2]) < 1.0
    )
    if not ok:
        bpy.data.objects.remove(mesh_ob, do_unlink=True)
        return None
    mesh_ob.data.materials.append(gold_m)
    _paint_white(mesh_ob)
    return mesh_ob


def _mid_fascia_and_lettering(timber_m, gold_m):
    """Full-width dark wood band across the entire east street wall + gold lettering."""
    span = (Z1 - Z0) - 0.35
    mid_z = (Z0 + Z1) / 2
    fascia = _cube(
        "olli_street_fascia",
        (X1 + 0.48, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
        (0.42, span, FASCIA_Y1 - FASCIA_Y0 + 0.12),
        timber_m,
    )
    _bevel(fascia, width=0.02, segments=3)
    plaque = _cube(
        "olli_fascia_plaque",
        (X1 + 0.68, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
        (0.08, span * 0.92, 0.48),
        timber_m,
    )
    _bevel(plaque, width=0.012, segments=2)
    timber = _join([fascia, plaque], "olli_fascia_timber", timber_m)

    gold_objs = []
    t1 = _safe_gold_text(
        "MAKERS OF FINE WANDS",
        (X1 + 0.74, -(DOOR_Z - 0.15), FASCIA_Y1 - 0.12),
        0.12,
        gold_m,
    )
    t2 = _safe_gold_text(
        "SINCE 382 B.C.",
        (X1 + 0.74, -(DOOR_Z - 0.15), FASCIA_Y0 + 0.14),
        0.085,
        gold_m,
    )
    ang = math.pi / 4
    r = 1.35
    fx, fz = _corner_point(r, ang)
    t3 = _safe_gold_text(
        "OLLIVANDERS",
        (fx + 0.1, -fz, (FASCIA_Y0 + FASCIA_Y1) / 2),
        0.14,
        gold_m,
        rot=(math.pi / 2, 0.0, math.pi / 2 + ang),
    )
    for item in (t1, t2, t3):
        if item:
            gold_objs.append(item)
    if len(gold_objs) < 2:
        for name, loc, scale in (
            ("olli_gold_bar_makers", (X1 + 0.72, -(DOOR_Z - 0.1), FASCIA_Y1 - 0.1), (0.04, span * 0.55, 0.09)),
            ("olli_gold_bar_since", (X1 + 0.72, -(DOOR_Z - 0.1), FASCIA_Y0 + 0.12), (0.035, span * 0.35, 0.06)),
            ("olli_gold_bar_name", (fx, -fz, (FASCIA_Y0 + FASCIA_Y1) / 2), (0.05, 1.2, 0.12)),
        ):
            bar = _cube(name, loc, scale, gold_m)
            _bevel(bar, width=0.006, segments=2)
            gold_objs.append(bar)
    gold = _join(gold_objs, "bay_ollivanders__gold", gold_m)
    return timber, gold


def _stone_shell(stone_m):
    cx = (X0 + X1) / 2
    cz = (Z0 + Z1) / 2
    w, d = X1 - X0, Z1 - Z0
    h = WALL_TOP - GROUND + 0.2
    shell = _cube("olli_stone_shell", (cx, -cz, GROUND + h / 2 - 0.05), (w + 0.15, d + 0.15, h), stone_m)
    # Door cuts
    for i, (loc, scale) in enumerate(
        (
            ((X1 + 0.2, -DOOR_Z, GROUND + DOOR_H / 2), (THICK * 3.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.12)),
            ((X0 - 0.2, -DOOR_Z, GROUND + DOOR_H / 2), (THICK * 3.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.12)),
            # Left bay
            ((X1 + 0.4, -LEFT_Z, GROUND + 1.3), (1.4, 1.5, 2.2)),
            # Corner bow — large SE cut (lower + upper)
            (
                (CORNER_X + 0.9, -(CORNER_Z - 0.2), GROUND + WALL_TOP * 0.48),
                (2.4, 2.4, WALL_TOP - 0.2),
            ),
        )
    ):
        _boolean_diff(shell, _cube(f"olli_cut_{i}", loc, scale, None))
    # Masonry courses on street (+X) and open back (−X)
    for face_x, sign in ((X1 + 0.02, 1), (X0 - 0.02, -1)):
        for i in range(1, 14):
            z = GROUND + 0.4 + i * 0.42
            if z > WALL_TOP - 0.35:
                break
            g = _cube(
                f"olli_course_{sign}_{i}",
                (face_x, -cz, z),
                (0.07, (Z1 - Z0) - 0.6, 0.032),
                None,
            )
            _boolean_diff(shell, g)
    # Party sides (N/S) stay mostly blank — few small openings on south near corner already cut
    _bevel(shell, width=0.03, segments=3, angle=28)
    quoins = []
    for qx, qz in (
        (X0 + 0.2, Z0 + 0.2),
        (X0 + 0.2, Z1 - 0.2),
        (X1 - 0.2, Z0 + 0.2),
    ):
        # Skip SE quoin — bow owns that corner
        q = _cube(f"olli_quoin_{qx}", (qx, -qz, GROUND + 2.5), (0.48, 0.48, 4.8), stone_m)
        _bevel(q, width=0.04, segments=2)
        quoins.append(q)
    plinth = _cube("olli_plinth", (cx, -cz, GROUND + 0.18), (w + 0.3, d + 0.3, 0.36), stone_m)
    _bevel(plinth, width=0.03, segments=2)
    quoins.append(plinth)
    shell = _join([shell, *quoins], "bay_ollivanders__stone", stone_m)
    _bend_mesh(shell, amount=0.22, seed=11)
    _bevel(shell, width=0.012, segments=2, angle=35)
    _paint_white(shell)
    return shell


def _sage_lining(sage_m):
    west, east = X0 + THICK + 0.05, X1 - THICK - 0.05
    north, south = Z0 + THICK + 0.05, Z1 - THICK - 0.05
    cx, cz = (west + east) / 2, (north + south) / 2
    outer = _cube(
        "olli_sage_outer",
        (cx, -cz, GROUND + (WALL_TOP - 0.15) / 2),
        (east - west, south - north, WALL_TOP - 0.2),
        sage_m,
    )
    inner = _cube(
        "olli_sage_inner",
        (cx, -cz, GROUND + (WALL_TOP - 0.15) / 2),
        (east - west - 0.14, south - north - 0.14, WALL_TOP),
        None,
    )
    _boolean_diff(outer, inner)
    for i, (loc, scale) in enumerate(
        (
            ((X1 - THICK, -DOOR_Z, GROUND + DOOR_H / 2), (0.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.15)),
            ((X0 + THICK, -DOOR_Z, GROUND + DOOR_H / 2), (0.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.15)),
            ((X1 - THICK + 0.1, -LEFT_Z, GROUND + 1.3), (0.7, 1.4, 2.1)),
            ((CORNER_X - 0.3, -(CORNER_Z - 0.4), GROUND + 3.2), (1.2, 1.6, 5.5)),
        )
    ):
        _boolean_diff(outer, _cube(f"olli_sage_cut_{i}", loc, scale, None))
    outer.name = "bay_ollivanders__sage"
    _bevel(outer, width=0.008, segments=2, angle=40)
    return outer


def _door_surround(timber_m, glass_m, wood_m):
    parts = []
    for side in (-1, 1):
        jz = DOOR_Z + side * (DOOR_HALF + 0.14)
        jamb = _cube("olli_jamb", (X1 + 0.14, -jz, GROUND + 1.15), (0.22, 0.18, 2.35), timber_m)
        _bevel(jamb, width=0.02, segments=3)
        parts.append(jamb)
    lintel = _cube(
        "olli_lintel",
        (X1 + 0.14, -DOOR_Z, GROUND + DOOR_H + 0.1),
        (0.26, DOOR_HALF * 2 + 0.45, 0.22),
        timber_m,
    )
    _bevel(lintel, width=0.02, segments=3)
    parts.append(lintel)
    leaf = _cube(
        "olli_door_leaf",
        (X1 + 0.08, -DOOR_Z, GROUND + DOOR_H / 2 - 0.05),
        (0.08, DOOR_HALF * 2 - 0.06, DOOR_H - 0.2),
        timber_m,
    )
    _bevel(leaf, width=0.015, segments=2)
    parts.append(leaf)
    timber = _join(parts, "bay_ollivanders__timber_door", timber_m)
    door_glass = _cube("olli_door_glass", (X1 + 0.14, -DOOR_Z, GROUND + 1.7), (0.04, 0.7, 0.7), glass_m)
    transom = _cube(
        "olli_transom",
        (X1 + 0.26, -DOOR_Z, GROUND + DOOR_H - 0.18),
        (0.04, 0.6, 0.26),
        glass_m,
    )
    glass = _join([door_glass, transom], "bay_ollivanders__glass_door", glass_m)
    stoop = _cube(
        "olli_stoop",
        (X1 + 0.7, -DOOR_Z, GROUND + 0.1),
        (0.95, DOOR_HALF * 2 + 0.5, 0.16),
        wood_m,
    )
    _bevel(stoop, width=0.02, segments=2)
    return timber, glass, stoop


def _hl_roof(slate_m, timber_m):
    """Steep wonky HL roof with shaggy shingle plates + crooked ridge."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    half_w = (X1 - X0) * 0.55 + 0.65
    half_d = (Z1 - Z0) * 0.55 + 0.55
    eaves_z = WALL_TOP - 0.05
    ridge_z = WALL_TOP + 4.2  # very steep wizarding pitch
    bm = bmesh.new()
    v = [
        bm.verts.new((cx - half_w - 0.2, -(cz - half_d + 0.1), eaves_z + 0.08)),
        bm.verts.new((cx + half_w + 0.35, -(cz - half_d - 0.15), eaves_z - 0.1)),
        bm.verts.new((cx + half_w + 0.25, -(cz + half_d + 0.3), eaves_z + 0.12)),
        bm.verts.new((cx - half_w - 0.05, -(cz + half_d - 0.05), eaves_z)),
        bm.verts.new((cx - 0.35, -(cz - half_d), ridge_z + 0.15)),
        bm.verts.new((cx + 0.25, -(cz + half_d), ridge_z - 0.45)),
    ]
    bm.faces.new((v[0], v[1], v[4]))
    bm.faces.new((v[3], v[5], v[2]))
    bm.faces.new((v[0], v[4], v[5], v[3]))
    bm.faces.new((v[1], v[2], v[5], v[4]))
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.16)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=3)
    rng = random.Random(33)
    for vert in bm.verts:
        if vert.co.z < eaves_z + 0.5:
            vert.co.x += (rng.random() - 0.5) * 0.18
            vert.co.y += (rng.random() - 0.5) * 0.2
            vert.co.z += (rng.random() - 0.5) * 0.1
        elif vert.co.z > ridge_z - 0.8:
            vert.co.z += (rng.random() - 0.5) * 0.12
            vert.co.x += (rng.random() - 0.5) * 0.1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof = _obj_from_bm("olli_roof_main", bm, slate_m)
    _bevel(roof, width=0.02, segments=2, angle=40)

    # Shaggy shingle plates — small boxes along both pitches, kept in footprint
    shingles = []
    pitch = math.atan2(ridge_z - eaves_z, half_w)
    for side in (-1.0, 1.0):
        for row in range(7):
            for col in range(5):
                t = (row + 0.4) / 7.0
                along = half_w * (0.08 + 0.78 * t)
                y = eaves_z + math.sin(pitch) * along + (rng.random() - 0.5) * 0.06
                x = cx + side * (half_w - along * math.cos(pitch) * 0.9)
                zc = cz - half_d * 0.85 + (col + 0.5) / 5.0 * half_d * 1.7
                jitter = (rng.random() - 0.5) * 0.08
                bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x + jitter, -zc, y))
                sh = bpy.context.active_object
                sh.name = f"olli_sh_{int(side)}_{row}_{col}"
                sh.scale = (0.38 + rng.random() * 0.12, 0.55 + rng.random() * 0.15, 0.04)
                sh.rotation_euler = (0.0, -side * pitch * 0.9, (rng.random() - 0.5) * 0.15)
                bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
                sh.data.materials.append(slate_m)
                _paint_white(sh)
                shingles.append(sh)

    ridge = _cube("olli_ridge", (cx, -cz, ridge_z - 0.05), (0.32, half_d * 2.1, 0.18), slate_m)
    _bevel(ridge, width=0.02, segments=2)
    chim = _cube("olli_chim", (X0 + 1.2, -(Z1 - 1.1), WALL_TOP + 2.8), (0.7, 0.7, 3.8), slate_m)
    _bevel(chim, width=0.03, segments=2)
    pot = _cube("olli_chim_pot", (X0 + 1.2, -(Z1 - 1.1), WALL_TOP + 4.8), (0.88, 0.88, 0.32), slate_m)
    slate = _join([roof, ridge, chim, pot, *shingles], "bay_ollivanders__slate", slate_m)
    eaves = _cube(
        "olli_eaves",
        (cx + 0.2, -cz, eaves_z - 0.1),
        (half_w * 2.05, half_d * 2.0, 0.14),
        timber_m,
    )
    _bevel(eaves, width=0.015, segments=2)
    return slate, eaves


def _floors_and_back(wood_m, timber_m, plaster_m, stone_m):
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    ground = _cube(
        "olli_floor0",
        (cx, -cz, GROUND + 0.04),
        (X1 - X0 - THICK * 2, Z1 - Z0 - THICK * 2, 0.08),
        wood_m,
    )
    loft = _cube(
        "olli_floor1",
        (cx, -cz, LOFT + 0.04),
        (X1 - X0 - THICK * 2, Z1 - Z0 - THICK * 2, 0.08),
        wood_m,
    )
    _boolean_diff(loft, _cube("olli_well", (-1.35, -13.9, LOFT + 0.04), (2.4, 2.6, 0.3), None))
    rail = _cube("olli_rail", (-2.55, -13.9, LOFT + 0.55), (0.08, 2.4, 0.95), timber_m)
    for i in range(6):
        bal = _cube(f"olli_bal_{i}", (-2.55, -(12.7 + i * 0.4), LOFT + 0.55), (0.05, 0.05, 0.9), timber_m)
        rail = _join([rail, bal], "olli_gallery", timber_m)
    wood = _join([ground, loft], "bay_ollivanders__wood", wood_m)
    # Open back (west): plaster jetty + small rear windows cut into stone already;
    # add rear timber lintel strip and two warm rear panes for elevation completeness
    # Upper jetty overhang — disproportionate whimsical lean on the open back
    plaster = _cube(
        "olli_west_jet",
        (X0 - 0.45, -cz, LOFT + STOREY / 2 + 0.15),
        (0.85, (Z1 - Z0) * 0.88, STOREY * 0.85),
        plaster_m,
    )
    _bevel(plaster, width=0.02, segments=2)
    _bend_mesh(plaster, amount=0.18, seed=5)
    plaster.name = "bay_ollivanders__plaster"
    return wood, rail, plaster


def _dress(iron_m, leaf_m, moss_m, bloom_m, wood_m):
    lantern = _cube("olli_lantern", (X1 + 0.45, -(DOOR_Z - 0.9), GROUND + 2.0), (0.2, 0.2, 0.35), iron_m)
    _bevel(lantern, width=0.01, segments=2)
    # Rear lantern on open back
    rear_lantern = _cube("olli_lantern_w", (X0 - 0.35, -DOOR_Z, GROUND + 2.1), (0.18, 0.18, 0.3), iron_m)
    iron = _join([lantern, rear_lantern], "bay_ollivanders__iron", iron_m)
    moss_bits = [
        _cube(f"olli_moss_{i}", (x, -z, GROUND + y), (0.35, 0.45, 0.1), moss_m)
        for i, (x, z, y) in enumerate(
            (
                (X1 + 0.1, DOOR_Z - 2.2, 1.1),
                (CORNER_X + 0.3, CORNER_Z - 0.5, 1.4),
                (CORNER_X + 0.2, CORNER_Z - 0.3, 4.2),
                (X0 + 0.25, Z1 - 0.6, 1.3),
                (X0 + 0.2, Z0 + 0.8, 2.0),
            )
        )
    ]
    moss = _join(moss_bits, "bay_ollivanders__moss", moss_m)
    leaf = _cube("olli_leaf", (X1 + 0.2, -(LEFT_Z - 0.45), GROUND + 0.2), (0.3, 0.35, 0.2), leaf_m)
    leaf.name = "bay_ollivanders__leaf"
    bloom = _cube("olli_bloom", (X1 + 0.25, -(LEFT_Z - 0.3), GROUND + 0.28), (0.15, 0.15, 0.12), bloom_m)
    bloom.name = "bay_ollivanders__bloom"
    parcel = _cube("olli_parcel", (X1 + 0.55, -(DOOR_Z - 1.0), GROUND + 0.25), (0.35, 0.5, 0.4), wood_m)
    _bevel(parcel, width=0.015, segments=2)
    return iron, moss, leaf, bloom, parcel


def build_ollivanders():
    stone_m = _mat("bay_ollivanders_stone", (0.62, 0.60, 0.56), 0.9)
    timber_m = _mat("bay_ollivanders_timber", (0.18, 0.09, 0.045), 0.72)
    slate_m = _mat("bay_ollivanders_slate", (0.2, 0.22, 0.26), 0.85)
    glass_m = _mat("bay_ollivanders_glass", (0.95, 0.72, 0.35), 0.06, 0.0, 0.85, 0.45)
    iron_m = _mat("bay_ollivanders_iron", (0.1, 0.1, 0.12), 0.4, 0.55)
    wood_m = _mat("bay_ollivanders_wood", (0.34, 0.2, 0.11), 0.85)
    leaf_m = _mat("bay_ollivanders_leaf", (0.22, 0.42, 0.18), 0.88)
    moss_m = _mat("bay_ollivanders_moss", (0.28, 0.48, 0.2), 0.95)
    bloom_m = _mat("bay_ollivanders_bloom", (0.55, 0.35, 0.7), 0.7)
    gold_m = _mat("bay_ollivanders_gold", (0.88, 0.7, 0.28), 0.32, 0.9)
    sage_m = _mat("bay_ollivanders_sage", (0.72, 0.82, 0.70), 0.92)
    plaster_m = _mat("bay_ollivanders_plaster", (0.8, 0.74, 0.62), 0.9)
    paint_m = _mat("bay_ollivanders_paint", (0.16, 0.1, 0.07), 0.65)

    stone = _stone_shell(stone_m)
    sage = _sage_lining(sage_m)
    bow_t, bow_g, bow_i, bow_s, bow_w = _corner_two_tier_bow(timber_m, glass_m, iron_m, wood_m, slate_m)
    left_t, left_g, left_s, left_i = _left_bay(timber_m, glass_m, iron_m, wood_m, slate_m)
    door_t, door_g, door_stoop = _door_surround(timber_m, glass_m, wood_m)
    fascia_t, gold = _mid_fascia_and_lettering(timber_m, gold_m)
    floors, gallery, plaster = _floors_and_back(wood_m, timber_m, plaster_m, stone_m)
    roof, eaves = _hl_roof(slate_m, timber_m)
    iron_d, moss, leaf, bloom, parcel = _dress(iron_m, leaf_m, moss_m, bloom_m, wood_m)

    timber = _join(
        [bow_t, left_t, door_t, fascia_t, gallery, eaves],
        "bay_ollivanders__timber",
        timber_m,
    )
    glass = _join([bow_g, left_g, door_g], "bay_ollivanders__glass", glass_m)
    slate = _join([roof, bow_s, left_s], "bay_ollivanders__slate", slate_m)
    wood = _join([floors, bow_w, door_stoop, parcel], "bay_ollivanders__wood", wood_m)
    iron = _join([ob for ob in (iron_d, bow_i, left_i) if ob], "bay_ollivanders__iron", iron_m)
    paint = _cube(
        "bay_ollivanders__paint",
        (X0 + 1.7, -(Z1 - 1.5), WALL_TOP + 4.85),
        (0.35, 0.35, 0.4),
        paint_m,
    )

    stone.name = "bay_ollivanders__stone"
    sage.name = "bay_ollivanders__sage"
    plaster.name = "bay_ollivanders__plaster"
    moss.name = "bay_ollivanders__moss"
    leaf.name = "bay_ollivanders__leaf"
    bloom.name = "bay_ollivanders__bloom"
    gold.name = "bay_ollivanders__gold"

    parts = [plaster, timber, stone, slate, paint, glass, iron, wood, leaf, moss, bloom, gold, sage]
    for part in parts:
        _paint_white(part)

    mn, mx = bounds(parts)
    center = ((mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2, -((mn[1] + mx[1]) / 2))
    keep("bay_ollivanders", parts, "architecture")

    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
    pip_line = "export const PIPPIN_SHELL = { x: -2.7126, y: 5.1000, z: 5.5750 }\n"
    if os.path.isfile(SHOP_TS):
        with open(SHOP_TS, encoding="utf-8") as handle:
            for line in handle:
                if line.startswith("export const PIPPIN_SHELL"):
                    pip_line = line
                    break
    text = (
        "/** Generated by tools/bay_ollivanders.py + bay_shops.py. Ground authored at 0. */\n"
        f"export const OLLIVANDERS_SHELL = {{ x: {center[0]:.4f}, y: {center[1]:.4f}, z: {center[2]:.4f} }}\n"
        f"{pip_line if pip_line.endswith(chr(10)) else pip_line + chr(10)}"
    )
    with open(SHOP_TS, "w", encoding="utf-8") as handle:
        handle.write(text)
    print("ollivanders center", center)
    print("ollivanders HL corner two-tier bow + mid fascia + bent roof")
    return parts, center
