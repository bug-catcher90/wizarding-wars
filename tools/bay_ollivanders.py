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
# SE corner bow center — inset so the glazed arc IS the corner wall (not a glued-on greenhouse).
# Outer glass still protrudes past the AABB; interior floors open into the same volume.
CORNER_X, CORNER_Z = X1 - 0.25, Z1 - 0.25
R_LO, R_HI = 1.72, 1.12
BOW_ANG0, BOW_ANG1 = -0.38, math.pi / 2 + 0.48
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
    # Metre UVs so game / still textures tile like pavement stone.
    if "author_uvs" in globals():
        author_uvs(mesh)  # noqa: F821 — injected by bay_kit when building
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        mesh.materials.append(mat)
    _paint_white(ob)
    return ob


def _ensure_uvs(ob):
    if not ob or ob.type != "MESH":
        return
    me = ob.data
    if me.uv_layers:
        return
    if "author_uvs" in globals():
        author_uvs(me)  # noqa: F821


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


def _add_oriented_box_bm(bm, cx, cy, cz, sx, sy, sz, yaw=0.0):
    """Board-like box in XY, rotated about Z (Blender)."""
    geom = bmesh.ops.create_cube(bm, size=1.0)
    rot = mathutils.Euler((0.0, 0.0, yaw), "XYZ").to_matrix()
    for v in geom["verts"]:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
        v.co = rot @ v.co
        v.co += Vector((cx, cy, cz))


def _tier_bay(name, radius, y0, y1, segs, timber_m, glass_m, iron_m, rows, ang0, ang1):
    """Corner-wrapped bay: milled board frames with roundover + pane grid."""
    angs = [ang0 + i * (ang1 - ang0) / (segs - 1) for i in range(segs)]
    posts = []
    for i, ang in enumerate(angs):
        cook = 0.03 * math.sin(i * 1.55 + 0.4)
        fx, fz = _corner_point(radius, ang, cook)
        posts.append((fx, fz, ang))

    tbm = bmesh.new()
    # Vertical stiles — rectangular milled boards (bevel makes the roundover)
    for i, (fx, fz, ang) in enumerate(posts):
        outer = i == 0 or i == segs - 1
        thick = 0.11 if outer else 0.055
        depth = 0.1 if outer else 0.06
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, thick, depth, (y1 - y0) - 0.04, yaw=-ang
        )
        if outer:
            # Outer casing bead (slightly proud)
            _add_oriented_box_bm(
                tbm, fx, -fz, (y0 + y1) / 2, thick * 1.15, depth * 1.2, (y1 - y0) - 0.2, yaw=-ang
            )

    # Horizontal rails at every pane division — flat boards, not pipes
    rail_zs = [y0 + 0.08]
    for r in range(1, rows):
        rail_zs.append(y0 + 0.14 + (y1 - y0 - 0.28) * (r / rows))
    rail_zs.append(y1 - 0.08)
    for ri, rail_z in enumerate(rail_zs):
        ht = 0.1 if ri in (0, len(rail_zs) - 1) else 0.05
        depth = 0.085 if ri in (0, len(rail_zs) - 1) else 0.055
        for i in range(len(posts) - 1):
            ax, az, aang = posts[i]
            bx, bz, bang = posts[i + 1]
            mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
            length = math.hypot(bx - ax, bz - az) + 0.06
            yaw = math.atan2(-(bz - az), bx - ax)
            _add_oriented_box_bm(tbm, mx, -mz, rail_z, length, depth, ht, yaw=yaw)

    # Thick sill / head with apron
    sx = CORNER_X + radius * 0.58
    sz = CORNER_Z + radius * 0.58
    _add_box_bm(tbm, sx, -sz, y0 - 0.06, radius * 1.25, radius * 1.25, 0.16)
    _add_box_bm(tbm, sx, -sz, y1 + 0.06, radius * 1.3, radius * 1.3, 0.14)
    _add_box_bm(tbm, sx, -sz, y0 - 0.16, radius * 1.08, radius * 1.08, 0.07)

    timber = _obj_from_bm(f"{name}_timber", tbm, timber_m)
    _bevel(timber, width=0.028, segments=6, angle=22)
    _paint_white(timber)

    gbm = bmesh.new()
    ibm = bmesh.new()
    for i in range(len(posts) - 1):
        ax, az, _ = posts[i]
        bx, bz, _ = posts[i + 1]
        mx = (ax + bx) * 0.5
        mz = (az + bz) * 0.5
        ox = mx - CORNER_X
        oz = mz - CORNER_Z
        ol = math.hypot(ox, oz) + 1e-4
        mx += 0.06 * ox / ol
        mz += 0.06 * oz / ol
        pw = math.hypot(bx - ax, bz - az) * 0.58
        for r in range(rows):
            t0, t1 = r / rows, (r + 1) / rows
            py0 = y0 + 0.14 + (y1 - y0 - 0.28) * t0
            py1 = y0 + 0.14 + (y1 - y0 - 0.28) * t1
            ph = (py1 - py0) * 0.72
            _add_box_bm(gbm, mx, -mz, (py0 + py1) / 2, 0.026, pw, ph)
            peg_x = mx + 0.035 * ox / ol
            for pz in (py0 + 0.025, py1 - 0.025):
                _add_cyl_bm(
                    ibm, peg_x, -mz, pz, 0.014, 0.032, segs=10, pitch=math.pi / 2, yaw=math.atan2(-oz, ox)
                )
    glass = _obj_from_bm(f"{name}_glass", gbm, glass_m)
    iron = _obj_from_bm(f"{name}_iron", ibm, iron_m)
    _bevel(iron, width=0.005, segments=3, angle=40)
    _paint_white(glass)
    _paint_white(iron)
    return timber, glass, iron


def _corner_two_tier_bow(timber_m, glass_m, iron_m, wood_m, slate_m):
    """SE corner walls: two-tier glazed bow that forms the building corner (not an add-on)."""
    ang0, ang1 = BOW_ANG0, BOW_ANG1
    r_lo, r_hi = R_LO, R_HI
    y_lo0, y_lo1 = GROUND + 0.08, FASCIA_Y0 - 0.04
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

    # Tight shingled caps sitting on each bay head (no floating gap to the main roof)
    hoods = []
    rng = random.Random(19)
    for tag, r, y_head in (("lo", r_lo, y_lo1), ("hi", r_hi, y_hi1)):
        hbm = bmesh.new()
        # Solid low cap ring
        for i in range(14):
            t0, t1 = i / 14, (i + 1) / 14
            a0 = ang0 + (ang1 - ang0) * t0
            a1 = ang0 + (ang1 - ang0) * t1
            ax, az = _corner_point(r * 1.02, a0)
            bx, bz = _corner_point(r * 1.02, a1)
            mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
            pw = math.hypot(bx - ax, bz - az) + 0.04
            _add_box_bm(hbm, mx, -mz, y_head + 0.08, 0.2, pw, 0.1)
        # Overlapping shingles flush on the cap
        for i in range(16):
            ang = ang0 + (ang1 - ang0) * ((i + 0.5) / 16)
            for row in range(3):
                rr = r * (1.0 - row * 0.18) + rng.uniform(-0.02, 0.02)
                zz = y_head + 0.1 + row * 0.07 + rng.uniform(-0.008, 0.01)
                fx, fz = _corner_point(rr, ang)
                _add_box_bm(hbm, fx, -fz, zz, 0.24 + rng.random() * 0.06, 0.14 + rng.random() * 0.04, 0.024)
        hood = _obj_from_bm(f"olli_bow_hood_{tag}", hbm, slate_m)
        _bevel(hood, width=0.012, segments=3, angle=30)
        hoods.append(hood)

    # No separate stoop — interior floor fan is the walkable bow volume.
    timber = _join([lo_t, hi_t, corner_fascia], "olli_bow_timber", timber_m)
    _bevel(timber, width=0.01, segments=3, angle=30)
    glass = _join([lo_g, hi_g], "olli_bow_glass", glass_m)
    iron = _join([lo_i, hi_i], "olli_bow_iron", iron_m)
    slate = _join(hoods, "olli_bow_slate", slate_m)
    return timber, glass, iron, slate


def _left_bay(timber_m, glass_m, iron_m, wood_m, slate_m):
    """Small north bay on the flat street face (not corner) + dormer above."""
    depth, half = 0.85, 0.62
    y0, y1 = GROUND + 0.3, GROUND + 2.35
    rows = 4
    angs = [-0.7, -0.35, 0.0, 0.35, 0.7]
    posts = []
    for i, ang in enumerate(angs):
        fx = X1 + depth * (0.4 + 0.6 * math.cos(ang))
        fz = LEFT_Z + half * math.sin(ang)
        posts.append((fx, fz, ang))
    tbm = bmesh.new()
    for i, (fx, fz, ang) in enumerate(posts):
        outer = i == 0 or i == len(posts) - 1
        thick = 0.1 if outer else 0.05
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, thick, 0.08 if outer else 0.055, y1 - y0 - 0.06, yaw=-ang * 0.3
        )
    rail_zs = [y0 + 0.07] + [y0 + 0.15 + (y1 - y0 - 0.3) * (r / rows) for r in range(1, rows)] + [y1 - 0.07]
    for ri, y in enumerate(rail_zs):
        ht = 0.09 if ri in (0, len(rail_zs) - 1) else 0.048
        for i in range(len(posts) - 1):
            ax, az, _ = posts[i]
            bx, bz, _ = posts[i + 1]
            mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
            length = math.hypot(bx - ax, bz - az) + 0.05
            yaw = math.atan2(-(bz - az), bx - ax)
            _add_oriented_box_bm(tbm, mx, -mz, y, length, 0.07, ht, yaw=yaw)
    _add_box_bm(tbm, X1 + depth * 0.45, -LEFT_Z, y0 - 0.05, depth * 0.85, half * 2.05, 0.13)
    _add_box_bm(tbm, X1 + depth * 0.45, -LEFT_Z, y1 + 0.05, depth * 0.9, half * 2.15, 0.12)
    timber = _obj_from_bm("olli_left_timber", tbm, timber_m)
    _bevel(timber, width=0.026, segments=6, angle=22)

    gbm = bmesh.new()
    ibm = bmesh.new()
    for i in range(len(posts) - 1):
        ax, az, _ = posts[i]
        bx, bz, _ = posts[i + 1]
        mx, mz = (ax + bx) * 0.5 + 0.04, (az + bz) * 0.5
        pw = math.hypot(bx - ax, bz - az) * 0.62
        for r in range(rows):
            t0, t1 = r / rows, (r + 1) / rows
            py0 = y0 + 0.15 + (y1 - y0 - 0.3) * t0
            py1 = y0 + 0.15 + (y1 - y0 - 0.3) * t1
            _add_box_bm(gbm, mx, -mz, (py0 + py1) / 2, 0.028, pw, (py1 - py0) * 0.78)
            _add_cyl_bm(ibm, mx + 0.02, -mz, py0 + 0.02, 0.011, 0.025, segs=8, pitch=math.pi / 2)
    glass = _obj_from_bm("olli_left_glass", gbm, glass_m)
    iron = _obj_from_bm("olli_left_iron", ibm, iron_m)
    _bevel(iron, width=0.004, segments=2)

    # Dormer above left bay — rounded frame + shingled hood
    dy = LOFT + 1.2
    dorm_bm = bmesh.new()
    _add_box_bm(dorm_bm, X1 + 0.48, -LEFT_Z, dy, 0.75, 1.05, 1.05)
    # Window casing cylinder rails
    for yy in (dy - 0.35, dy + 0.35):
        _add_cyl_bm(dorm_bm, X1 + 0.82, -LEFT_Z, yy, 0.04, 0.95, segs=10, pitch=math.pi / 2, yaw=math.pi / 2)
    for zz in (LEFT_Z - 0.38, LEFT_Z + 0.38):
        _add_cyl_bm(dorm_bm, X1 + 0.82, -zz, dy, 0.04, 0.85, segs=10)
    dorm = _obj_from_bm("olli_dormer", dorm_bm, timber_m)
    _bevel(dorm, width=0.02, segments=4)
    timber = _join([timber, dorm], "bay_ollivanders__timber_left", timber_m)
    # Pitched dormer hood + shingle scatter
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
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.09)
    rng = random.Random(41)
    for row in range(4):
        for col in range(5):
            u, v2 = (row + 0.3) / 4.0, (col + 0.5) / 5.0
            px = cx + hw * (0.1 + 0.7 * u) + rng.uniform(-0.03, 0.03)
            pz = cz - hd + v2 * hd * 2 + rng.uniform(-0.04, 0.04)
            py = ez + (rz - ez) * u * 0.85 + 0.04
            _add_box_bm(bm, px, -pz, py, 0.22, 0.28, 0.025)
    hood = _obj_from_bm("olli_dorm_hood", bm, slate_m)
    _bevel(hood, width=0.012, segments=3)
    pane = _cube("olli_dorm_glass", (X1 + 0.88, -LEFT_Z, dy + 0.05), (0.05, 0.55, 0.55), glass_m)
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
    # Street fascia lettering runs along world −Y after (π/2,0,π/2); allow full bay depth.
    ok = (
        max(xs) - min(xs) < 1.0
        and max(ys) - min(ys) < 4.2
        and max(zs) - min(zs) < 0.8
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

    # Original-IP wand-shop lettering only — never HL names/dates on buildings.
    gold_objs = []
    t1 = _safe_gold_text(
        "MAKERS OF FINE WANDS",
        (X1 + 0.74, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
        0.14,
        gold_m,
    )
    if t1:
        gold_objs.append(t1)
    else:
        bar = _cube(
            "olli_gold_bar_makers",
            (X1 + 0.72, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
            (0.04, span * 0.55, 0.1),
            gold_m,
        )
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
            # Left bay opening
            ((X1 + 0.4, -LEFT_Z, GROUND + 1.3), (1.4, 1.5, 2.2)),
            # SE corner void — stone stops at bow jambs; timber/glass ARE the corner walls
            (
                (CORNER_X + R_LO * 0.35, -(CORNER_Z - R_LO * 0.35), GROUND + WALL_TOP * 0.5),
                (R_LO * 2.6, R_LO * 2.6, WALL_TOP + 0.6),
            ),
        )
    ):
        _boolean_diff(shell, _cube(f"olli_cut_{i}", loc, scale, None))
    # Masonry courses on street (+X) and open back (−X) — skip SE bow span on the east face
    for face_x, sign in ((X1 + 0.02, 1), (X0 - 0.02, -1)):
        for i in range(1, 14):
            z = GROUND + 0.4 + i * 0.42
            if z > WALL_TOP - 0.35:
                break
            # East-face courses stop north of the bow jamb
            course_d = (Z1 - Z0) - 0.6
            course_cz = cz
            if sign == 1:
                course_d = max(1.2, (LEFT_Z + 0.4) - Z0)
                course_cz = Z0 + course_d * 0.5
            g = _cube(
                f"olli_course_{sign}_{i}",
                (face_x, -course_cz, z),
                (0.07, course_d, 0.032),
                None,
            )
            _boolean_diff(shell, g)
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
    # Plinth wraps three sides; SE corner stays open under the bow floor
    plinth = _cube("olli_plinth", (cx, -cz, GROUND + 0.18), (w + 0.3, d + 0.3, 0.36), stone_m)
    _boolean_diff(
        plinth,
        _cube(
            "olli_plinth_se_cut",
            (CORNER_X + R_LO * 0.35, -(CORNER_Z - R_LO * 0.35), GROUND + 0.18),
            (R_LO * 2.5, R_LO * 2.5, 0.5),
            None,
        ),
    )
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
            # Open sage into the SE bow volume so interior matches exterior glass corner
            (
                (CORNER_X + R_LO * 0.45, -(CORNER_Z - R_LO * 0.1), GROUND + WALL_TOP * 0.5),
                (R_LO * 2.2, R_LO * 2.2, WALL_TOP + 0.4),
            ),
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
    """Steep wonky HL roof — dense overlapping shingles, soft eaves, crooked ridge."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    half_w = (X1 - X0) * 0.55 + 0.65
    half_d = (Z1 - Z0) * 0.55 + 0.55
    eaves_z = WALL_TOP - 0.05
    ridge_z = WALL_TOP + 4.2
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
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.14)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=5)
    rng = random.Random(33)
    for vert in bm.verts:
        if vert.co.z < eaves_z + 0.5:
            vert.co.x += (rng.random() - 0.5) * 0.22
            vert.co.y += (rng.random() - 0.5) * 0.24
            vert.co.z += (rng.random() - 0.5) * 0.12
        elif vert.co.z > ridge_z - 0.8:
            vert.co.z += (rng.random() - 0.5) * 0.14
            vert.co.x += (rng.random() - 0.5) * 0.12
        else:
            vert.co.x += (rng.random() - 0.5) * 0.06
            vert.co.z += (rng.random() - 0.5) * 0.05
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof = _obj_from_bm("olli_roof_main", bm, slate_m)
    _bevel(roof, width=0.025, segments=3, angle=35)

    # Dense staggered shingles — reads as slate layers, not sparse boxes
    shbm = bmesh.new()
    pitch = math.atan2(ridge_z - eaves_z, half_w)
    rows, cols = 14, 10
    for side in (-1.0, 1.0):
        for row in range(rows):
            stagger = 0.5 if row % 2 else 0.0
            for col in range(cols):
                t = (row + 0.25) / rows
                along = half_w * (0.04 + 0.9 * t)
                y = eaves_z + math.sin(pitch) * along + rng.uniform(-0.04, 0.05)
                x = cx + side * (half_w - along * math.cos(pitch) * 0.92) + rng.uniform(-0.05, 0.05)
                zc = cz - half_d * 0.92 + ((col + stagger + 0.5) / cols) * half_d * 1.84
                sx = 0.42 + rng.random() * 0.14
                sy = 0.48 + rng.random() * 0.18
                # Slight overhang on eaves row
                if row == 0:
                    y -= 0.04
                    sx *= 1.05
                _add_box_bm(shbm, x, -zc, y + 0.02, sx, sy, 0.032)
    # Ridge caps as overlapping short plates
    for col in range(cols + 2):
        zc = cz - half_d * 0.95 + (col + 0.5) / (cols + 2) * half_d * 1.9
        _add_box_bm(shbm, cx + rng.uniform(-0.08, 0.08), -zc, ridge_z - 0.02 + rng.uniform(-0.04, 0.04), 0.38, 0.42, 0.07)
    # Eaves drip course — tucked under first shingle row, slightly proud of timber eaves
    for side in (-1.0, 1.0):
        for col in range(cols + 1):
            zc = cz - half_d * 0.9 + (col + 0.5) / (cols + 1) * half_d * 1.8
            x = cx + side * (half_w * 0.98 + rng.uniform(0.02, 0.1))
            _add_box_bm(shbm, x, -zc, eaves_z + 0.04, 0.22, 0.38, 0.03)

    shingles = _obj_from_bm("olli_shingles", shbm, slate_m)
    _bevel(shingles, width=0.008, segments=2, angle=40)

    chim = _cube("olli_chim", (X0 + 1.2, -(Z1 - 1.1), WALL_TOP + 2.8), (0.65, 0.65, 3.6), slate_m)
    _bevel(chim, width=0.04, segments=3)
    pot = _cube("olli_chim_pot", (X0 + 1.2, -(Z1 - 1.1), WALL_TOP + 4.7), (0.82, 0.82, 0.28), slate_m)
    _bevel(pot, width=0.02, segments=2)
    pot_lip = _cube("olli_chim_lip", (X0 + 1.2, -(Z1 - 1.1), WALL_TOP + 4.95), (0.55, 0.55, 0.2), slate_m)
    slate = _join([roof, chim, pot, pot_lip, shingles], "bay_ollivanders__slate", slate_m)
    # Timber eaves board sits snug under the drip course
    eaves = _cube(
        "olli_eaves",
        (cx + 0.15, -cz, eaves_z - 0.02),
        (half_w * 2.02, half_d * 2.0, 0.18),
        timber_m,
    )
    _bevel(eaves, width=0.025, segments=4)
    return slate, eaves


def _bow_floor_fan(name, y, radius, wood_m):
    """Walkable floor into the SE corner bow — same volume as the exterior glass."""
    bm = bmesh.new()
    segs = 12
    for i in range(segs):
        t = (i + 0.5) / segs
        ang = BOW_ANG0 + (BOW_ANG1 - BOW_ANG0) * t
        for ring in range(4):
            r = 0.25 + (radius - 0.2) * ((ring + 0.5) / 4)
            fx, fz = _corner_point(r, ang)
            _add_box_bm(bm, fx, -fz, y, 0.38, 0.38, 0.08)
    # Fill the SE rectangle so the fan joins the main floor without a step gap
    _add_box_bm(
        bm,
        (CORNER_X + X1) * 0.5 - 0.15,
        -((CORNER_Z + Z1) * 0.5 - 0.15),
        y,
        max(0.9, X1 - CORNER_X + 0.6),
        max(0.9, Z1 - CORNER_Z + 0.6),
        0.08,
    )
    ob = _obj_from_bm(name, bm, wood_m)
    _bevel(ob, width=0.01, segments=2)
    return ob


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
    # Corner bow floors — interior stands in the same volume as the exterior bay
    bow0 = _bow_floor_fan("olli_floor_bow0", GROUND + 0.04, R_LO - 0.18, wood_m)
    bow1 = _bow_floor_fan("olli_floor_bow1", LOFT + 0.04, R_HI - 0.12, wood_m)
    rail = _cube("olli_rail", (-2.55, -13.9, LOFT + 0.55), (0.08, 2.4, 0.95), timber_m)
    for i in range(6):
        bal = _cube(f"olli_bal_{i}", (-2.55, -(12.7 + i * 0.4), LOFT + 0.55), (0.05, 0.05, 0.9), timber_m)
        rail = _join([rail, bal], "olli_gallery", timber_m)
    wood = _join([ground, loft, bow0, bow1], "bay_ollivanders__wood", wood_m)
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
    """Wall lanterns + curb flowers only — no crate/bucket/parcel at the door."""
    del wood_m  # kept in signature for call-site stability
    lantern = _cube("olli_lantern", (X1 + 0.45, -(DOOR_Z - 0.9), GROUND + 2.0), (0.2, 0.2, 0.35), iron_m)
    _bevel(lantern, width=0.01, segments=2)
    rear_lantern = _cube("olli_lantern_w", (X0 - 0.35, -DOOR_Z, GROUND + 2.1), (0.18, 0.18, 0.3), iron_m)
    iron = _join([lantern, rear_lantern], "bay_ollivanders__iron", iron_m)
    moss_bits = [
        _cube(f"olli_moss_{i}", (x, -z, GROUND + y), (0.35, 0.45, 0.1), moss_m)
        for i, (x, z, y) in enumerate(
            (
                (X1 + 0.1, LEFT_Z - 0.35, 0.15),
                (CORNER_X + 0.55, CORNER_Z + 0.35, 0.12),
                (CORNER_X + 0.35, CORNER_Z + 0.55, 0.12),
                (X0 + 0.25, Z1 - 0.6, 1.3),
                (X0 + 0.2, Z0 + 0.8, 2.0),
            )
        )
    ]
    moss = _join(moss_bits, "bay_ollivanders__moss", moss_m)
    leaf = _cube("olli_leaf", (X1 + 0.22, -(LEFT_Z - 0.45), GROUND + 0.18), (0.28, 0.32, 0.18), leaf_m)
    leaf.name = "bay_ollivanders__leaf"
    bloom = _cube("olli_bloom", (X1 + 0.26, -(LEFT_Z - 0.32), GROUND + 0.26), (0.14, 0.14, 0.11), bloom_m)
    bloom.name = "bay_ollivanders__bloom"
    return iron, moss, leaf, bloom


def build_ollivanders():
    # Greyish rocky rubble — same family as village pavement cobble
    stone_m = _mat("bay_ollivanders_stone", (0.58, 0.56, 0.52), 0.92)
    timber_m = _mat("bay_ollivanders_timber", (0.16, 0.08, 0.04), 0.7)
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
    bow_t, bow_g, bow_i, bow_s = _corner_two_tier_bow(timber_m, glass_m, iron_m, wood_m, slate_m)
    left_t, left_g, left_s, left_i = _left_bay(timber_m, glass_m, iron_m, wood_m, slate_m)
    door_t, door_g, door_stoop = _door_surround(timber_m, glass_m, wood_m)
    fascia_t, gold = _mid_fascia_and_lettering(timber_m, gold_m)
    floors, gallery, plaster = _floors_and_back(wood_m, timber_m, plaster_m, stone_m)
    roof, eaves = _hl_roof(slate_m, timber_m)
    iron_d, moss, leaf, bloom = _dress(iron_m, leaf_m, moss_m, bloom_m, wood_m)

    timber = _join(
        [bow_t, left_t, door_t, fascia_t, gallery, eaves],
        "bay_ollivanders__timber",
        timber_m,
    )
    glass = _join([bow_g, left_g, door_g], "bay_ollivanders__glass", glass_m)
    slate = _join([roof, bow_s, left_s], "bay_ollivanders__slate", slate_m)
    wood = _join([floors, door_stoop], "bay_ollivanders__wood", wood_m)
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
        _ensure_uvs(part)
        _paint_white(part)
        try:
            bpy.ops.object.select_all(action="DESELECT")
            part.select_set(True)
            bpy.context.view_layer.objects.active = part
            bpy.ops.object.shade_smooth()
        except Exception:
            for poly in part.data.polygons:
                poly.use_smooth = True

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
    print("ollivanders corner-as-walls bow + floors into bay + mid fascia")
    return parts, center
