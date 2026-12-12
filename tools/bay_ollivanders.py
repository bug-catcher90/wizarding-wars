"""Ollivanders — finalized mid-poly Blender shell (not stacked gboxes).

Hard-surface build: boolean stone volume, Bezier cooked bow with rounded wood,
sage interior lining, fascia + gold, dormer. Footprint PLAN (−8..0 × 10..17,
door E/W @ 11.2). Ground authored at 0; game lifts by Building.y.

Source of truth also saved as tools/sources/bellhollow-ollivanders.blend.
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
STILL_DIR = os.path.join(ROOT, "docs", "bellhollow", "ollivanders", "stills")

STOREY = 3.125
THICK = 0.406
GROUND = 0.0
X0, Z0, X1, Z1 = -8.0, 10.0, 0.0, 17.0
DOOR_Z = 11.2
DOOR_HALF = 0.58
DOOR_H = 2.35
LOFT = GROUND + STOREY
WALL_TOP = GROUND + 2 * STOREY
LEFT_Z = DOOR_Z - 1.55
BOW_Z = DOOR_Z + 1.95


def _mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return new_mat(name, color, rough, metal, emit, alpha)


def _paint_white(ob):
    """bay_kit materials multiply Base Color by vertex Color — missing = black renders."""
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
        if mesh.materials:
            mesh.materials[0] = mat
        else:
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
        if ob.data.materials:
            ob.data.materials[0] = mat
        else:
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
        # Bake transforms so joins with bmesh-authored meshes keep world verts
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


def _noise_displace(ob, amount=0.035, seed=3):
    """Slight irregularity on exterior verts so stone doesn't read as a perfect box."""
    rng = random.Random(seed)
    mesh = ob.data
    # Push verts that face outward (+X street) a little.
    for v in mesh.vertices:
        # World-ish: after build we're still in authored space.
        n = v.normal
        jitter = (rng.random() - 0.5) * amount
        if abs(n.x) > 0.35 or abs(n.y) > 0.35:
            v.co += n * jitter
    mesh.update()


def _masonry_courses(host, stone_m):
    """Shallow horizontal grooves on the street (+X) face so stone reads as rubble courses."""
    grooves = []
    for i in range(1, 14):
        z = GROUND + 0.35 + i * 0.42
        if z > WALL_TOP - 0.3:
            break
        g = _cube(
            f"olli_course_{i}",
            (X1 + 0.02, -((Z0 + Z1) / 2), z),
            (0.06, (Z1 - Z0) - 0.5, 0.035),
            None,
        )
        _boolean_diff(host, g)
    return host


def _stone_shell(stone_m):
    """Single stone volume with door + bay cutouts, bevelled, lightly displaced."""
    cx = (X0 + X1) / 2
    cz = (Z0 + Z1) / 2
    w = X1 - X0
    d = Z1 - Z0
    h = WALL_TOP - GROUND + 0.15
    shell = _cube(
        "olli_stone_shell",
        (cx, -cz, GROUND + h / 2 - 0.05),
        (w + 0.12, d + 0.12, h),
        stone_m,
    )
    # Cutters (Blender Y = −game Z)
    cuts = [
        # East door
        ((X1 + 0.2, -DOOR_Z, GROUND + DOOR_H / 2), (THICK * 3.5, DOOR_HALF * 2 + 0.08, DOOR_H + 0.1)),
        # West door
        ((X0 - 0.2, -DOOR_Z, GROUND + DOOR_H / 2), (THICK * 3.5, DOOR_HALF * 2 + 0.08, DOOR_H + 0.1)),
        # Left bay opening
        ((X1 + 0.35, -LEFT_Z, GROUND + 1.35), (1.5, 1.55, 2.15)),
        # Tall bow opening (ground through upper)
        ((X1 + 0.55, -BOW_Z, GROUND + (LOFT + 2.7) / 2), (2.1, 2.85, LOFT + 2.65)),
    ]
    for i, (loc, scale) in enumerate(cuts):
        cutter = _cube(f"olli_cut_{i}", loc, scale, None)
        _boolean_diff(shell, cutter)
    shell = _masonry_courses(shell, stone_m)
    _bevel(shell, width=0.032, segments=3, angle=28)
    _noise_displace(shell, amount=0.045, seed=11)
    # Quoin thickeners — joined into the same stone mesh as soft corner mass
    quoins = []
    for qx, qz in ((X0 + 0.18, Z0 + 0.18), (X0 + 0.18, Z1 - 0.18), (X1 - 0.18, Z0 + 0.18), (X1 - 0.18, Z1 - 0.18)):
        q = _cube(f"olli_quoin_{qx}_{qz}", (qx, -qz, GROUND + 2.4), (0.5, 0.5, 4.6), stone_m)
        _bevel(q, width=0.045, segments=3)
        quoins.append(q)
    # Base plinth course
    plinth = _cube(
        "olli_plinth",
        (cx, -cz, GROUND + 0.18),
        (w + 0.28, d + 0.28, 0.36),
        stone_m,
    )
    _bevel(plinth, width=0.03, segments=2)
    quoins.append(plinth)
    shell = _join([shell, *quoins], "bay_ollivanders__stone", stone_m)
    _bevel(shell, width=0.014, segments=2, angle=35)
    _paint_white(shell)
    return shell


def _sage_lining(sage_m):
    """Interior light-green plain walls as a real offset shell with openings."""
    west, east = X0 + THICK + 0.05, X1 - THICK - 0.05
    north, south = Z0 + THICK + 0.05, Z1 - THICK - 0.05
    cx = (west + east) / 2
    cz = (north + south) / 2
    # Outer volume then hollow with inner boolean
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
    # Door / bay cuts
    for i, (loc, scale) in enumerate(
        (
            ((X1 - THICK, -DOOR_Z, GROUND + DOOR_H / 2), (0.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.15)),
            ((X0 + THICK, -DOOR_Z, GROUND + DOOR_H / 2), (0.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.15)),
            ((X1 - THICK + 0.1, -LEFT_Z, GROUND + 1.35), (0.7, 1.5, 2.1)),
            ((X1 - THICK + 0.15, -BOW_Z, GROUND + (LOFT + 2.5) / 2), (0.9, 2.75, LOFT + 2.4)),
        )
    ):
        c = _cube(f"olli_sage_cut_{i}", loc, scale, None)
        _boolean_diff(outer, c)
    outer.name = "bay_ollivanders__sage"
    _bevel(outer, width=0.008, segments=2, angle=40)
    return outer


def _arc_point(cz, depth, half, ang, cook=0.0):
    """Point on a cooked semi-ellipse protruding +X from the street wall (X1)."""
    fx = X1 + depth * math.cos(ang * 0.92) + cook
    fz = cz + half * math.sin(ang)
    return fx, fz


def _add_box_bm(bm, cx, cy, cz, sx, sy, sz):
    """Axis-aligned box into bm (already in world authored coords)."""
    geom = bmesh.ops.create_cube(bm, size=1.0)
    for v in geom["verts"]:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + cz


def _add_cyl_bm(bm, cx, cy, cz, radius, depth, segs=8, yaw=0.0, pitch=0.0):
    """Cylinder along local Z, then rotate by pitch (X) and yaw (Z)."""
    geom = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=segs,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    rot = mathutils.Euler((pitch, 0.0, yaw), "XYZ").to_matrix()
    for v in geom["verts"]:
        v.co = rot @ v.co
        v.co += Vector((cx, cy, cz))


def _cylinder_bay(name, cz, depth, half, y0, y1, segs, timber_m, glass_m, iron_m, rows=6):
    """True mid-poly bow built as single bmeshes (no multi-object join loss)."""
    angs = [(-math.pi / 2) + i * (math.pi / (segs - 1)) for i in range(segs)]
    mid = (y0 + y1) * 0.5
    posts = []
    for i, ang in enumerate(angs):
        cook = 0.03 * math.sin(i * 1.7)
        fx, fz = _arc_point(cz, depth, half, ang, cook)
        posts.append((fx, fz, ang))

    # --- timber: mullions + rails + sill + head in ONE bmesh ---
    tbm = bmesh.new()
    for i, (fx, fz, ang) in enumerate(posts):
        rad = 0.055 if 0 < i < segs - 1 else 0.085
        _add_cyl_bm(
            tbm,
            fx,
            -fz,
            (y0 + y1) / 2,
            rad,
            (y1 - y0) - 0.1,
            segs=8,
            yaw=-ang * 0.2,
        )
    for rail_z, rad in ((y0 + 0.07, 0.048), (mid, 0.052), (y1 - 0.07, 0.045)):
        for i in range(len(posts) - 1):
            ax, az, _ = posts[i]
            bx, bz, _ = posts[i + 1]
            mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
            length = math.hypot(bx - ax, bz - az) + 0.04
            yaw = math.atan2(-(bz - az), bx - ax)
            _add_cyl_bm(tbm, mx, -mz, rail_z, rad, length, segs=6, pitch=math.pi / 2, yaw=yaw)
    # Sill + head boards
    _add_box_bm(tbm, X1 + depth * 0.55, -cz, y0 - 0.04, depth * 0.85, half * 2.05, 0.12)
    _add_box_bm(tbm, X1 + depth * 0.55, -cz, y1 + 0.05, depth * 0.9, half * 2.15, 0.14)
    timber = _obj_from_bm(f"{name}_timber", tbm, timber_m)
    _bevel(timber, width=0.014, segments=3, angle=30)
    _paint_white(timber)

    # --- glass + lead ---
    gbm = bmesh.new()
    ibm = bmesh.new()
    band_pairs = (
        [(y0 + 0.18, mid - 0.08), (mid + 0.08, y1 - 0.16)]
        if (y1 - y0) > 3.5
        else [(y0 + 0.16, y1 - 0.14)]
    )
    for by0, by1 in band_pairs:
        for i in range(len(posts) - 1):
            ax, az, _ = posts[i]
            bx, bz, _ = posts[i + 1]
            mx = (ax + bx) * 0.5 + 0.05
            mz = (az + bz) * 0.5
            pw = math.hypot(bx - ax, bz - az) * 0.7
            for r in range(rows):
                t0, t1 = r / rows, (r + 1) / rows
                py0 = by0 + (by1 - by0) * t0
                py1 = by0 + (by1 - by0) * t1
                ph = (py1 - py0) * 0.9
                _add_box_bm(gbm, mx, -mz, (py0 + py1) / 2, 0.035, pw, ph)
                _add_box_bm(ibm, mx + 0.01, -mz, py0, 0.018, pw, 0.012)
    glass = _obj_from_bm(f"{name}_glass", gbm, glass_m)
    _paint_white(glass)
    iron = _obj_from_bm(f"{name}_iron", ibm, iron_m)
    _paint_white(iron)
    print(f"{name} timber verts={len(timber.data.vertices)} glass={len(glass.data.vertices)}", flush=True)
    return timber, glass, iron, depth, half, y0, y1


def _bow_curve_window(timber_m, glass_m, iron_m, wood_m, slate_m):
    """Cooked two-storey semi-round bay — arc mullions + glass grid (HL hero)."""
    depth, half = 1.45, 1.28
    y0, y1 = GROUND + 0.22, LOFT + 2.65
    timber, glass, iron, depth, half, y0, y1 = _cylinder_bay(
        "olli_bow", BOW_Z, depth, half, y0, y1, segs=9, timber_m=timber_m, glass_m=glass_m, iron_m=iron_m, rows=5
    )
    hood = _cube(
        "olli_bow_hood",
        (X1 + depth * 0.65, -BOW_Z, y1 + 0.28),
        (depth * 1.05, half * 2.35, 0.16),
        slate_m,
    )
    hood.rotation_euler = (0.0, math.radians(-14), 0.0)
    bpy.ops.object.transform_apply(rotation=True)
    _bevel(hood, width=0.025, segments=2)
    stoop = _cube(
        "olli_bow_stoop",
        (X1 + depth * 0.4, -BOW_Z, y0 - 0.08),
        (depth * 0.65, half * 1.7, 0.1),
        wood_m,
    )
    _bevel(stoop, width=0.02, segments=2)
    return timber, glass, iron, hood, stoop


def _left_bay(timber_m, glass_m, iron_m, wood_m, slate_m):
    """Small north bay + shingled dormer above."""
    depth, half = 0.9, 0.68
    y0, y1 = GROUND + 0.32, GROUND + 2.4
    timber, glass, iron, depth, half, y0, y1 = _cylinder_bay(
        "olli_left", LEFT_Z, depth, half, y0, y1, segs=5, timber_m=timber_m, glass_m=glass_m, iron_m=iron_m, rows=4
    )
    dy = LOFT + 1.25
    dorm = _cube("olli_dormer", (X1 + 0.5, -LEFT_Z, dy), (0.85, 1.2, 1.15), timber_m)
    _bevel(dorm, width=0.025, segments=2)
    # Merge dorm into timber via bmesh copy
    timber = _join([timber, dorm], "bay_ollivanders__timber_left", timber_m)
    bm = bmesh.new()
    hw, hd = 0.7, 0.85
    ez, rz = dy + 0.55, dy + 1.35
    cx, czi = X1 + 0.55, LEFT_Z
    v = [
        bm.verts.new((cx - 0.05, -(czi - hd), ez)),
        bm.verts.new((cx + hw, -(czi - hd), ez)),
        bm.verts.new((cx + hw, -(czi + hd), ez)),
        bm.verts.new((cx - 0.05, -(czi + hd), ez)),
        bm.verts.new((cx + hw * 0.35, -(czi - hd), rz)),
        bm.verts.new((cx + hw * 0.35, -(czi + hd), rz)),
    ]
    bm.faces.new((v[0], v[1], v[4]))
    bm.faces.new((v[3], v[5], v[2]))
    bm.faces.new((v[0], v[4], v[5], v[3]))
    bm.faces.new((v[1], v[2], v[5], v[4]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.08)
    hood = _obj_from_bm("olli_dorm_hood", bm, slate_m)
    _bevel(hood, width=0.015, segments=2)
    pane = _cube("olli_dorm_glass", (X1 + 0.9, -LEFT_Z, dy + 0.05), (0.05, 0.65, 0.65), glass_m)
    glass = _join([glass, pane], "bay_ollivanders__glass_left", glass_m)
    return timber, glass, hood, iron


def _door_surround(timber_m, glass_m, iron_m, wood_m, gold_m):
    parts_t = []
    # Jambs + lintel — aperture empty
    for side in (-1, 1):
        jz = DOOR_Z + side * (DOOR_HALF + 0.14)
        jamb = _cube("olli_jamb", (X1 + 0.14, -jz, GROUND + 1.15), (0.22, 0.18, 2.35), timber_m)
        _bevel(jamb, width=0.02, segments=3)
        parts_t.append(jamb)
    lintel = _cube(
        "olli_lintel",
        (X1 + 0.14, -DOOR_Z, GROUND + DOOR_H + 0.1),
        (0.26, DOOR_HALF * 2 + 0.45, 0.22),
        timber_m,
    )
    _bevel(lintel, width=0.02, segments=3)
    parts_t.append(lintel)
    # Fascia boards
    for zc, span, y, sx in (
        (DOOR_Z - 0.2, 2.2, GROUND + 2.72, 0.5),
        (BOW_Z, 2.3, GROUND + 2.8, 0.65),
        (LEFT_Z, 1.4, GROUND + 2.55, 0.4),
    ):
        fascia = _cube("olli_fascia", (X1 + 0.42, -zc, y), (sx, span, 0.28), timber_m)
        _bevel(fascia, width=0.015, segments=2)
        parts_t.append(fascia)
    # Door leaf (for stills / shell completeness — game may overlay hinged leaf)
    leaf = _cube(
        "olli_door_leaf",
        (X1 + 0.08, -DOOR_Z, GROUND + DOOR_H / 2 - 0.05),
        (0.08, DOOR_HALF * 2 - 0.06, DOOR_H - 0.2),
        timber_m,
    )
    _bevel(leaf, width=0.015, segments=2)
    parts_t.append(leaf)
    # Upper glass in door
    door_glass = _cube(
        "olli_door_glass",
        (X1 + 0.14, -DOOR_Z, GROUND + 1.7),
        (0.04, 0.7, 0.7),
        glass_m,
    )
    timber = _join(parts_t, "bay_ollivanders__timber_door", timber_m)
    transom = _cube(
        "olli_transom",
        (X1 + 0.26, -DOOR_Z, GROUND + DOOR_H - 0.18),
        (0.04, 0.6, 0.26),
        glass_m,
    )
    # Merge door glass into transom join later via return — attach to transom group
    transom = _join([transom, door_glass], "bay_ollivanders__glass_door", glass_m)
    stoop = _cube(
        "olli_stoop",
        (X1 + 0.7, -DOOR_Z, GROUND + 0.1),
        (0.95, DOOR_HALF * 2 + 0.5, 0.16),
        wood_m,
    )
    _bevel(stoop, width=0.02, segments=2)
    # Gold fascia plaques (raised bars — no Blender font curves; those explode bounds)
    gold_objs = []
    for name, loc, scale in (
        ("olli_gold_makers", (X1 + 0.68, -(DOOR_Z - 0.25), GROUND + 2.78), (0.04, 1.55, 0.09)),
        ("olli_gold_since", (X1 + 0.68, -(DOOR_Z - 0.25), GROUND + 2.62), (0.035, 0.95, 0.06)),
        ("olli_gold_name", (X1 + 0.88, -BOW_Z, GROUND + 2.9), (0.045, 1.7, 0.14)),
    ):
        plaque = _cube(name, loc, scale, gold_m)
        _bevel(plaque, width=0.008, segments=2, angle=40)
        gold_objs.append(plaque)
    gold = _join(gold_objs, "bay_ollivanders__gold", gold_m)
    return timber, transom, stoop, gold


def _floors_and_roof(wood_m, slate_m, timber_m, plaster_m):
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    # Ground floor
    ground = _cube(
        "olli_floor0",
        (cx, -cz, GROUND + 0.04),
        (X1 - X0 - THICK * 2, Z1 - Z0 - THICK * 2, 0.08),
        wood_m,
    )
    # Loft boards with mezzanine well cut
    loft = _cube(
        "olli_floor1",
        (cx, -cz, LOFT + 0.04),
        (X1 - X0 - THICK * 2, Z1 - Z0 - THICK * 2, 0.08),
        wood_m,
    )
    well = _cube(
        "olli_well",
        (-1.95, -12.2, LOFT + 0.04),
        (3.2, 3.4, 0.3),
        None,
    )
    _boolean_diff(loft, well)
    # Gallery rail
    rail = _cube("olli_rail", (-3.55, -12.2, LOFT + 0.55), (0.08, 3.2, 0.95), timber_m)
    _bevel(rail, width=0.015, segments=2)
    for i in range(8):
        tz = 10.7 + i * 0.4
        bal = _cube(f"olli_bal_{i}", (-3.55, -tz, LOFT + 0.55), (0.05, 0.05, 0.9), timber_m)
        rail = _join([rail, bal], "olli_gallery", timber_m)
    wood = _join([ground, loft], "bay_ollivanders__wood", wood_m)
    # Pitched gable roof (ridge along Z / Blender −Y) — real prism, not a flat slab
    bm = bmesh.new()
    half_w = (X1 - X0) * 0.55 + 0.55
    half_d = (Z1 - Z0) * 0.52 + 0.35
    eaves_z = WALL_TOP + 0.15
    ridge_z = WALL_TOP + 2.55
    # 6 verts: 4 eaves corners + 2 ridge ends
    v = [
        bm.verts.new((cx - half_w, -cz - half_d, eaves_z)),
        bm.verts.new((cx + half_w, -cz - half_d, eaves_z)),
        bm.verts.new((cx + half_w, -cz + half_d, eaves_z)),
        bm.verts.new((cx - half_w, -cz + half_d, eaves_z)),
        bm.verts.new((cx, -cz - half_d, ridge_z)),
        bm.verts.new((cx, -cz + half_d, ridge_z)),
    ]
    bm.faces.new((v[0], v[1], v[4]))
    bm.faces.new((v[3], v[5], v[2]))
    bm.faces.new((v[0], v[4], v[5], v[3]))
    bm.faces.new((v[1], v[2], v[5], v[4]))
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.14)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof = _obj_from_bm("olli_roof", bm, slate_m)
    _bevel(roof, width=0.025, segments=2, angle=40)
    chim = _cube(
        "olli_chim",
        (X0 + 1.6, -(Z1 - 1.5), WALL_TOP + 2.1),
        (0.75, 0.75, 2.8),
        slate_m,
    )
    _bevel(chim, width=0.03, segments=2)
    pot = _cube(
        "olli_chim_pot",
        (X0 + 1.6, -(Z1 - 1.5), WALL_TOP + 3.55),
        (0.85, 0.85, 0.35),
        slate_m,
    )
    _bevel(pot, width=0.02, segments=2)
    slate = _join([roof, chim, pot], "bay_ollivanders__slate", slate_m)
    # West plaster lean face for silhouette
    plaster = _cube(
        "olli_west_jet",
        (X0 - 0.15, -cz, LOFT + STOREY / 2),
        (0.35, (Z1 - Z0) * 0.92, STOREY * 0.95),
        plaster_m,
    )
    _bevel(plaster, width=0.02, segments=2)
    plaster.name = "bay_ollivanders__plaster"
    return wood, slate, rail, plaster


def _dress(iron_m, leaf_m, moss_m, bloom_m, wood_m):
    lantern = _cube("olli_lantern", (X1 + 0.45, -(DOOR_Z - 0.95), GROUND + 2.0), (0.2, 0.2, 0.35), iron_m)
    _bevel(lantern, width=0.01, segments=2)
    moss_bits = []
    for i, (x, z, y) in enumerate(
        (
            (X1 + 0.1, DOOR_Z - 2.5, 1.2),
            (X1 + 0.1, DOOR_Z + 3.1, 1.6),
            (X1 + 0.15, BOW_Z + 0.8, 4.0),
            (X0 + 0.2, Z1 - 0.5, 1.2),
        )
    ):
        m = _cube(f"olli_moss_{i}", (x, -z, GROUND + y), (0.35, 0.45, 0.1), moss_m)
        moss_bits.append(m)
    moss = _join(moss_bits, "bay_ollivanders__moss", moss_m)
    leaf = _cube("olli_leaf", (X1 + 0.2, -(LEFT_Z - 0.5), GROUND + 0.2), (0.3, 0.35, 0.2), leaf_m)
    leaf.name = "bay_ollivanders__leaf"
    bloom = _cube("olli_bloom", (X1 + 0.25, -(LEFT_Z - 0.35), GROUND + 0.28), (0.15, 0.15, 0.12), bloom_m)
    bloom.name = "bay_ollivanders__bloom"
    parcel = _cube("olli_parcel", (X1 + 0.55, -(DOOR_Z - 1.1), GROUND + 0.25), (0.35, 0.5, 0.4), wood_m)
    _bevel(parcel, width=0.015, segments=2)
    iron = lantern
    iron.name = "bay_ollivanders__iron"
    return iron, moss, leaf, bloom, parcel


def build_ollivanders():
    # Cool pavement-grey stone (not warm plaster white)
    stone_m = _mat("bay_ollivanders_stone", (0.36, 0.38, 0.41), 0.96)
    timber_m = _mat("bay_ollivanders_timber", (0.18, 0.09, 0.045), 0.72)
    slate_m = _mat("bay_ollivanders_slate", (0.22, 0.24, 0.28), 0.82)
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
    bow_t, bow_g, bow_i, bow_s, bow_w = _bow_curve_window(timber_m, glass_m, iron_m, wood_m, slate_m)
    left_t, left_g, left_s, left_i = _left_bay(timber_m, glass_m, iron_m, wood_m, slate_m)
    door_t, transom, stoop, gold = _door_surround(timber_m, glass_m, iron_m, wood_m, gold_m)
    floors, roof, gallery, plaster = _floors_and_roof(wood_m, slate_m, timber_m, plaster_m)
    iron_d, moss, leaf, bloom, parcel = _dress(iron_m, leaf_m, moss_m, bloom_m, wood_m)

    timber = _join(
        [bow_t, left_t, door_t, gallery],
        "bay_ollivanders__timber",
        timber_m,
    )
    glass_list = [g for g in (bow_g, left_g, transom) if g]
    glass = _join(glass_list, "bay_ollivanders__glass", glass_m)
    slate = _join([roof, bow_s, left_s], "bay_ollivanders__slate", slate_m)
    wood = _join([floors, bow_w, stoop, parcel], "bay_ollivanders__wood", wood_m)
    iron_list = [ob for ob in (iron_d, bow_i, left_i) if ob]
    iron = _join(iron_list, "bay_ollivanders__iron", iron_m)
    paint = _cube("bay_ollivanders__paint", (X0 + 1.55, -(Z1 - 1.45), WALL_TOP + 4.2), (0.35, 0.35, 0.4), paint_m)

    # Rename finals
    stone.name = "bay_ollivanders__stone"
    sage.name = "bay_ollivanders__sage"
    plaster.name = "bay_ollivanders__plaster"
    moss.name = "bay_ollivanders__moss"
    leaf.name = "bay_ollivanders__leaf"
    bloom.name = "bay_ollivanders__bloom"
    if gold:
        gold.name = "bay_ollivanders__gold"

    parts = [
        plaster,
        timber,
        stone,
        slate,
        paint,
        glass,
        iron,
        wood,
        leaf,
        moss,
        bloom,
    ]
    if gold:
        parts.append(gold)
    parts.append(sage)

    # Ensure vertex colors exist so bay_kit multiply-tint materials don't render black.
    for part in parts:
        _paint_white(part)

    mn, mx = bounds(parts)
    center = ((mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2, -((mn[1] + mx[1]) / 2))
    keep("bay_ollivanders", parts, "architecture")

    # Persist dedicated blend (before bay_kit overwrites with full kit save)
    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
    # Don't save full scene here during bay_kit — write a marker file with center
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
    print("ollivanders mid-poly shell built (boolean stone + curve bow)")
    return parts, center
