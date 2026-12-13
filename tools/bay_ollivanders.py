"""Ollivanders — HL-inspired mid-poly Blender shell (full rebuild).

Street east. Thin tall shop matching HL facade massing:
  • Floors 1–2: rocky stone; SE bow is the corner wall (wood base, continuous fascia)
  • Mid fascia wraps east→bow→south (IP-safe gold: MAKERS OF FINE WANDS only)
  • Attic: east white half-timber + 2 windows; N/S eaves at mid-attic; roof pitches N/S

Footprint PLAN (−9..0 × 12..16.5 — deeper sides, same door frontage). Ground at 0.
Never put HL names/dates on the building.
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
# Deeper sides (X), same door-facade width (Z) — matches user ref proportions
X0, Z0, X1, Z1 = -9.0, 12.0, 0.0, 16.5
# Door between north bay and SE bow — leave stone on both sides
DOOR_Z = 14.15
DOOR_HALF = 0.48
DOOR_H = 2.45
# West rear door — southern end of west facade
WEST_DOOR_Z = Z1 - 1.35
WEST_DOOR_HALF = 0.38
WEST_DOOR_H = 2.2
# Three street storeys (HL facade)
Y1 = GROUND + STOREY          # ground → mid fascia
Y2 = GROUND + 2 * STOREY      # stone top / jetty plate (end of floors 1–2)
# Attic: east shows full white half-timber wall; N/S roof eaves cut mid-attic
JETTY = 0.42
ATTIC_H = 2.65                # east attic wall height (white + 2 windows)
EAVES_NS = Y2 + ATTIC_H * 0.52  # N/S eaves at mid attic (ref)
ATTIC_TOP = Y2 + ATTIC_H      # east wall plate / gable peak base
RIDGE_H = ATTIC_TOP + 1.55    # ridge above east wall top
Y3 = ATTIC_TOP
WALL_TOP = RIDGE_H
ATTIC_WALL_H = ATTIC_H
LEFT_Z = 12.7                 # northern bay — clear of door (ref left window)
CORNER_X, CORNER_Z = X1, Z1   # building SE corner of the footprint
# Bow center inset, then nudged OUT a little so the curve expands past the
# natural corner (more interior shop space) while stone still meets the glass.
R_BOW = 1.20
BOW_OUT = 0.38                # how far glass stands proud of the flat wall planes
BOW_CX = X1 - R_BOW + BOW_OUT
BOW_CZ = Z1 - R_BOW + BOW_OUT
BOW_ANG0, BOW_ANG1 = 0.0, math.pi / 2
SILL_H = 0.55                 # wood skirt below glass (dark timber, not stone)
FASCIA_Y0 = Y1 - 0.28
FASCIA_Y1 = Y1 + 0.42
# Jetty fascia at top of mid floor (bow stops here — does not enter attic)
JETTY_Y0 = Y2 - 0.18
JETTY_Y1 = Y2 + 0.22


def _mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        # Always refresh params — stale gold/metal values were reading as a black plaque
        if existing.use_nodes:
            bsdf = next((n for n in existing.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf:
                bsdf.inputs["Base Color"].default_value = (*color, 1.0)
                bsdf.inputs["Roughness"].default_value = rough
                bsdf.inputs["Metallic"].default_value = metal
                if "Emission Strength" in bsdf.inputs:
                    bsdf.inputs["Emission Strength"].default_value = emit
                if emit > 0 and "Emission Color" in bsdf.inputs:
                    bsdf.inputs["Emission Color"].default_value = (*color, 1.0)
                if "Alpha" in bsdf.inputs:
                    bsdf.inputs["Alpha"].default_value = alpha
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
    if "author_uvs" in globals():
        author_uvs(mesh)  # noqa: F821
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


def _add_oriented_box_bm(bm, cx, cy, cz, sx, sy, sz, yaw=0.0):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    rot = mathutils.Euler((0.0, 0.0, yaw), "XYZ").to_matrix()
    for v in geom["verts"]:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
        v.co = rot @ v.co
        v.co += Vector((cx, cy, cz))


def _corner_point(radius, ang, cook=0.0):
    """Point on the SE bow arc. Center is inset so tangents meet flat E/S walls."""
    fx = BOW_CX + (radius + cook) * math.cos(ang)
    fz = BOW_CZ + (radius + cook) * math.sin(ang)
    return fx, fz


def _add_xz_beam(bm, cx, cy, cz, length, depth, thick, angle):
    """Beam in the X–height plane (south facade diagonals / W braces)."""
    geom = bmesh.ops.create_cube(bm, size=1.0)
    rot = mathutils.Euler((0.0, -angle, 0.0), "XYZ").to_matrix()
    for v in geom["verts"]:
        v.co.x *= length
        v.co.y *= depth
        v.co.z *= thick
        v.co = rot @ v.co
        v.co += Vector((cx, cy, cz))


def _arc_panels(bm, radius, y0, y1, ang0, ang1, segs, thickness, depth_out=0.0):
    for i in range(segs):
        a0 = ang0 + (ang1 - ang0) * (i / segs)
        a1 = ang0 + (ang1 - ang0) * ((i + 1) / segs)
        ax, az = _corner_point(radius + depth_out, a0)
        bx, bz = _corner_point(radius + depth_out, a1)
        mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
        pw = math.hypot(bx - ax, bz - az) + 0.04
        yaw = math.atan2(-(bz - az), bx - ax)
        _add_oriented_box_bm(bm, mx, -mz, (y0 + y1) / 2, pw, thickness, (y1 - y0), yaw=yaw)


def _bend_mesh(ob, amount=0.12, seed=7):
    rng = random.Random(seed)
    mesh = ob.data
    for v in mesh.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        h = min(1.0, max(0.0, (z - GROUND) / max(WALL_TOP, 0.1)))
        lean = amount * h * h
        wave = amount * 0.45 * math.sin(y * 0.55 + seed) * math.sin(z * 0.35)
        cx, cy = (X0 + X1) / 2, -((Z0 + Z1) / 2)
        dx, dy = x - cx, y - cy
        dist = math.hypot(dx, dy) + 1e-4
        nx, ny = dx / dist, dy / dist
        jitter = (rng.random() - 0.5) * amount * 0.2
        v.co.x += nx * (lean + wave) + jitter * 0.25
        v.co.y += ny * (lean + wave * 0.8) + jitter * 0.25
    mesh.update()


# ── Two-storey stone shell (glass is the SE corner wall) ────────────────────


def _cut_se_bow_opening(host, y0, y1, radius):
    """Clear mass inside the bow arc only — never gouge the flat wall ends."""
    h = (y1 - y0) + 0.2
    mid = (y0 + y1) / 2
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=48,
        radius=max(0.2, radius),
        depth=h,
        location=(BOW_CX, -BOW_CZ, mid),
    )
    cyl = bpy.context.active_object
    cyl.name = "olli_bow_cut_cyl"
    _boolean_diff(host, cyl)


def _reuv_stone(ob):
    """Box-project world-metre UVs so N/S/E faces share one rocky scale."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        an = (abs(n.x), abs(n.y), abs(n.z))
        # Pick the two axes most perpendicular to the face normal
        if an[0] >= an[1] and an[0] >= an[2]:
            # East/west — U along Y (−world Z), V along Z (height)
            for loop in face.loops:
                p = loop.vert.co
                loop[uv_layer].uv = (p.y, p.z)
        elif an[1] >= an[0] and an[1] >= an[2]:
            # North/south — U along X, V along Z
            for loop in face.loops:
                p = loop.vert.co
                loop[uv_layer].uv = (p.x, p.z)
        else:
            # Top/bottom — U along X, V along Y
            for loop in face.loops:
                p = loop.vert.co
                loop[uv_layer].uv = (p.x, p.y)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _stone_shell(stone_m):
    """L-shaped stone for floors 1–2: walls END where the inset bow begins."""
    h = Y2 - GROUND
    # East wall stops at bow east tangent (Z = BOW_CZ); south at X = BOW_CX
    z_bow_meet = BOW_CZ
    x_bow_meet = BOW_CX
    wall_t = 0.42

    # East wall: stop short of bow (timber jamb owns the meet); run under NE L-post
    east_z0, east_z1 = Z0 + 0.02, z_bow_meet - 0.2
    east = _cube(
        "olli_stone_east",
        (X1 + wall_t * 0.02, -((east_z0 + east_z1) / 2), GROUND + h / 2),
        (wall_t * 0.75, east_z1 - east_z0, h),
        stone_m,
    )
    # South wall: stop short of bow meet; run under SW L-post
    south_x0, south_x1 = X0 + 0.02, x_bow_meet - 0.2
    south = _cube(
        "olli_stone_south",
        ((south_x0 + south_x1) / 2, -(Z1 + wall_t * 0.02), GROUND + h / 2),
        (south_x1 - south_x0, wall_t * 0.75, h),
        stone_m,
    )
    # North/west tuck under L-posts (timber remains the outer corner)
    north = _cube(
        "olli_stone_north",
        ((X0 + X1) / 2, -(Z0 - 0.02), GROUND + h / 2),
        (X1 - X0 - 0.12, 0.32, h),
        stone_m,
    )
    west = _cube(
        "olli_stone_west",
        (X0 - 0.08, -((Z0 + Z1) / 2), GROUND + 0.06 + (h - 0.06) / 2),
        (0.36, Z1 - Z0 - 0.12, h - 0.06),
        stone_m,
    )
    # Interior mass — stop inside the bow radius
    core = _cube(
        "olli_stone_core",
        ((X0 + BOW_CX) / 2, -((Z0 + BOW_CZ) / 2), GROUND + h / 2),
        (BOW_CX - X0 - 0.35, BOW_CZ - Z0 - 0.35, h - 0.15),
        stone_m,
    )

    shell = _join([east, south, north, west, core], "olli_stone_shell", stone_m)
    _boolean_diff(
        shell,
        _cube(
            "olli_door_cut_e",
            (X1 + 0.25, -DOOR_Z, GROUND + DOOR_H / 2),
            (0.65, DOOR_HALF * 2 + 0.1, DOOR_H + 0.12),
            None,
        ),
    )
    # No west door boolean — door is fully surface-mounted on the stone (avoids tunnel recess)
    _boolean_diff(
        shell,
        _cube("olli_left_cut_lo", (X1 + 0.28, -LEFT_Z, GROUND + 1.4), (0.55, 1.3, 1.85), None),
    )
    _boolean_diff(
        shell,
        _cube("olli_left_cut_hi", (X1 + 0.28, -LEFT_Z, Y1 + STOREY * 0.52), (0.55, 1.2, 1.55), None),
    )
    # Cut only the interior of the arc — keep wall ends intact for a flush meet
    _cut_se_bow_opening(shell, GROUND - 0.05, Y2 + 0.05, R_BOW - 0.22)

    # Chimney body — sits on ground (never a rocky stub poking under the west wall)
    chim_h = RIDGE_H - GROUND + 0.35
    chim = _cube(
        "olli_chim_stone",
        (X0 + 0.7, -(Z0 + 1.1), GROUND + chim_h / 2),
        (1.0, 1.15, chim_h),
        stone_m,
    )

    # Light bend only — strong bend opened NE/NW corner gaps
    _bend_mesh(shell, amount=0.01, seed=11)
    _bevel(shell, width=0.008, segments=2, angle=35)
    # Clamp any verts that drifted below the ground plane (kills the rocky stub under west)
    bm = bmesh.new()
    bm.from_mesh(shell.data)
    for v in bm.verts:
        if v.co.z < GROUND:
            v.co.z = GROUND
    bm.to_mesh(shell.data)
    bm.free()
    shell.data.update()
    stone = _join([shell, chim], "bay_ollivanders__stone", stone_m)
    _reuv_stone(stone)
    return stone


# ── Half-timber upper floors ────────────────────────────────────────────────


def _attic_gable_peak(face_x, mid_z, half, plaster_m, name, outward=+1.0):
    """Triangular gable peak plaster on an E/W face — tip stays under the roof barge."""
    ebm = bmesh.new()
    ox = 0.05 * outward
    # Tip well below ridge so the roof edge reads past the wall
    tip = RIDGE_H - 0.35
    ebm.verts.new((face_x - ox * 0.5, -(mid_z - half), ATTIC_TOP))
    ebm.verts.new((face_x + ox, -(mid_z - half), ATTIC_TOP))
    ebm.verts.new((face_x + ox, -(mid_z + half), ATTIC_TOP))
    ebm.verts.new((face_x - ox * 0.5, -(mid_z + half), ATTIC_TOP))
    ebm.verts.new((face_x - ox * 0.5, -mid_z, tip))
    ebm.verts.new((face_x + ox, -mid_z, tip - 0.06))
    ev = list(ebm.verts)
    ebm.faces.new((ev[0], ev[1], ev[5], ev[4]))
    ebm.faces.new((ev[3], ev[4], ev[5], ev[2]))
    ebm.faces.new((ev[0], ev[4], ev[3]))
    ebm.faces.new((ev[1], ev[2], ev[5]))
    bmesh.ops.solidify(ebm, geom=list(ebm.faces), thickness=0.05)
    return _obj_from_bm(name, ebm, plaster_m)


def _attic_gable_timber(tbm, fx, mid_z, half, y0, win_y, win_h):
    """Ref attic: mid vertical + upper rail mirrored from window-bottom→jetty spacing."""
    z_n = mid_z - half * 0.92
    z_s = mid_z + half * 0.92
    win_bot = win_y - win_h * 0.5
    win_top = win_y + win_h * 0.5
    # Same gap above the windows as between jetty/bottom stripe and window sills
    spacing = max(0.28, win_bot - y0)
    rail_y = win_top + spacing
    # Cap rail just under the plate / roof tuck
    top_y = min(ATTIC_TOP - 0.08, rail_y + max(0.35, spacing * 0.7))
    # Mid vertical between the twin windows (sill → upper rail)
    _add_box_bm(
        tbm, fx, -mid_z, (win_bot + rail_y) / 2,
        0.11, 0.15, (rail_y - win_bot) + 0.08,
    )
    # Full-width horizontal above the windows (proud of plaster)
    _add_box_bm(tbm, fx, -mid_z, rail_y, 0.14, (z_s - z_n) + 0.16, 0.16)
    # Smaller rail near the top of the gable
    _add_box_bm(tbm, fx, -mid_z, top_y, 0.12, (z_s - z_n) * 0.6, 0.12)
    # V diagonals between upper rail and top rail
    band_h = max(0.2, top_y - rail_y)
    band_yc = (rail_y + top_y) / 2
    for sign in (-1, 1):
        ang = math.atan2(band_h * 0.92, half * 0.5) * sign
        length = math.hypot(half * 0.5, band_h * 0.92)
        g = bmesh.ops.create_cube(tbm, size=1.0)
        rot = mathutils.Euler((ang, 0.0, 0.0), "XYZ").to_matrix()
        cy = -(mid_z + sign * half * 0.26)
        for v in g["verts"]:
            v.co.x *= 0.09
            v.co.y *= 0.1
            v.co.z *= length
            v.co = rot @ v.co
            v.co += Vector((fx, cy, band_yc))


def _attic_under_roof(timber_m, plaster_m):
    """Attic: matching E/W gables tucked under roof overhang; N/S knee walls; corner posts."""
    y0 = JETTY_Y1 + 0.02
    ox = JETTY
    mid_z = (Z0 + Z1) / 2
    mid_x = (X0 + X1) / 2
    # Gable faces sit well INSIDE the roof barge so the roof edge clearly passes the wall
    face_e = X1 + ox * 0.3
    face_w = X0 - ox * 0.3
    face_s = Z1 + ox * 0.75
    face_n = Z0 - ox * 0.75
    h_gable = ATTIC_TOP - y0
    h_side = EAVES_NS - y0
    half = (Z1 - Z0) * 0.48 + ox * 0.1
    # N/S walls reach the outer gable faces so SE/SW/NE/NW corners close
    side_span = (face_e - face_w) + 0.08

    east = _cube(
        "olli_attic_east",
        (face_e, -mid_z, y0 + h_gable / 2),
        (0.18, (Z1 - Z0) + ox * 0.5, h_gable),
        plaster_m,
    )
    east_peak = _attic_gable_peak(face_e, mid_z, half, plaster_m, "olli_attic_east_peak", +1.0)

    west = _cube(
        "olli_attic_west",
        (face_w, -mid_z, y0 + h_gable / 2),
        (0.18, (Z1 - Z0) + ox * 0.5, h_gable),
        plaster_m,
    )
    west_peak = _attic_gable_peak(face_w, mid_z, half, plaster_m, "olli_attic_west_peak", -1.0)

    south = _cube(
        "olli_attic_south",
        (mid_x, -face_s, y0 + h_side / 2),
        (side_span, 0.18, h_side),
        plaster_m,
    )
    north = _cube(
        "olli_attic_north",
        (mid_x, -face_n, y0 + h_side / 2),
        (side_span, 0.18, h_side),
        plaster_m,
    )
    plaster = _join(
        [east, east_peak, west, west_peak, south, north], "olli_attic_plaster", plaster_m
    )

    win_y = JETTY_Y1 + ATTIC_H * 0.42
    win_h = 0.85
    tbm = bmesh.new()
    # Rails sit outside the oriel depth so they read on the gable face
    _attic_gable_timber(tbm, face_e + 0.22, mid_z, half, y0, win_y, win_h)
    _attic_gable_timber(tbm, face_w - 0.22, mid_z, half, y0, win_y, win_h)

    # Slim vertical corner posts — attic NE / NW / SW / SE (proud of plaster)
    post_w = 0.22
    for cx, cz, h_post in (
        (face_e + 0.16, face_n - 0.06, h_gable - 0.06),
        (face_w - 0.16, face_n - 0.06, h_gable - 0.06),
        (face_w - 0.16, face_s + 0.06, h_side - 0.06),
        (face_e + 0.16, face_s + 0.06, h_side - 0.06),
    ):
        _add_box_bm(tbm, cx, -cz, y0 + h_post / 2, post_w, post_w, h_post)

    # South + north knee walls — matching posts/rails (symmetric)
    for face_z in (face_s + 0.06, face_n - 0.06):
        for i in range(6):
            x = face_w + 0.45 + i * ((face_e - face_w - 0.9) / 5)
            _add_box_bm(tbm, x, -face_z, y0 + h_side / 2, 0.12, 0.11, h_side - 0.12)
        _add_box_bm(tbm, mid_x, -face_z, y0 + 0.08, side_span * 0.88, 0.1, 0.11)
        _add_box_bm(tbm, mid_x, -face_z, y0 + h_side - 0.1, side_span * 0.88, 0.1, 0.11)

    timber = _obj_from_bm("olli_attic_timber", tbm, timber_m)
    _bevel(timber, width=0.012, segments=2)
    _bend_mesh(plaster, amount=0.01, seed=5)
    return plaster, timber


# ── SE two-tier bow windows ─────────────────────────────────────────────────


def _bow_tier(name, radius, y0, y1, cols, rows, timber_m, glass_m, box_m=None):
    """Dense small-pane curved bow: glowing cells + timber mullions outside stone backing."""
    ang0, ang1 = BOW_ANG0, BOW_ANG1
    tbm = bmesh.new()
    gbm = bmesh.new()
    bbm = bmesh.new()
    # Flush to SE corner center — glass IS the wall radius (not floating past)
    face_r = radius + 0.02
    # Continuous warm face + per-cell panes so every mullion bay reads lit
    _arc_panels(gbm, face_r, y0 + 0.05, y1 - 0.05, ang0, ang1, max(28, cols * 3), 0.16)
    cell_h = (y1 - y0 - 0.14) / rows
    for c in range(cols):
        a0 = ang0 + (ang1 - ang0) * (c / cols)
        a1 = ang0 + (ang1 - ang0) * ((c + 1) / cols)
        amid = (a0 + a1) * 0.5
        for r in range(rows):
            py0 = y0 + 0.07 + r * cell_h + 0.012
            py1 = y0 + 0.07 + (r + 1) * cell_h - 0.012
            fx, fz = _corner_point(face_r + 0.02, amid)
            ax, az = _corner_point(face_r + 0.02, a0)
            bx, bz = _corner_point(face_r + 0.02, a1)
            pw = math.hypot(bx - ax, bz - az) * 0.82
            _add_oriented_box_bm(
                gbm, fx, -fz, (py0 + py1) / 2, pw, 0.08, (py1 - py0), yaw=-amid
            )
    # Timber frame: sill/head + dense mullions; ends flush with E/S wall planes
    _arc_panels(tbm, face_r + 0.02, y0 - 0.03, y0 + 0.1, ang0, ang1, cols * 3, 0.14)
    _arc_panels(tbm, face_r + 0.02, y1 - 0.1, y1 + 0.03, ang0, ang1, cols * 3, 0.14)
    for r in range(1, rows):
        yy = y0 + (y1 - y0) * (r / rows)
        _arc_panels(tbm, face_r + 0.04, yy - 0.02, yy + 0.02, ang0, ang1, cols * 3, 0.08)
    for i in range(cols + 1):
        ang = ang0 + (ang1 - ang0) * (i / cols)
        fx, fz = _corner_point(face_r + 0.02, ang)
        # End mullions match mid ones — stone wall is the seam, not a fat post
        thick = 0.042
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.09, thick, (y1 - y0) - 0.02, yaw=-ang
        )
    # Wand boxes behind glass (both tiers when box_m set)
    if box_m is not None:
        for c in range(cols):
            amid = ang0 + (ang1 - ang0) * ((c + 0.5) / cols)
            for r in range(rows):
                py = y0 + 0.1 + (y1 - y0 - 0.2) * ((r + 0.5) / rows)
                for k in range(2):
                    # Just inside the glass — readable through transparent panes
                    bx, bz = _corner_point(radius - 0.12 - k * 0.14, amid)
                    _add_box_bm(bbm, bx, -bz, py, 0.12, 0.18, 0.08)
    if y0 < Y1:
        _arc_panels(tbm, face_r + 0.07, y0 - 0.16, y0 - 0.04, ang0, ang1, cols * 3, 0.12)
        for i in range(cols * 2):
            ang = ang0 + (ang1 - ang0) * ((i + 0.5) / (cols * 2))
            fx, fz = _corner_point(face_r + 0.08, ang)
            _add_oriented_box_bm(tbm, fx, -fz, y0 - 0.24, 0.035, 0.035, 0.2, yaw=-ang)

    timber = _obj_from_bm(f"{name}_timber", tbm, timber_m)
    _bevel(timber, width=0.008, segments=2, angle=30)
    glass = _obj_from_bm(f"{name}_glass", gbm, glass_m)
    boxes = _obj_from_bm(f"{name}_boxes", bbm, box_m) if box_m and len(bbm.verts) else None
    return timber, glass, boxes


def _bow_interior_backer(sage_m):
    """Dark warm interior curve just inside the panes — never stone behind the frames."""
    bm = bmesh.new()
    _arc_panels(bm, R_BOW - 0.28, SILL_H + 0.02, Y2 - 0.12, BOW_ANG0, BOW_ANG1, 22, 0.2)
    # Soft vertical shelves read as shop depth
    for i in range(5):
        ang = BOW_ANG0 + (BOW_ANG1 - BOW_ANG0) * ((i + 0.5) / 5)
        fx, fz = _corner_point(R_BOW - 0.4, ang)
        _add_oriented_box_bm(
            bm, fx, -fz, (SILL_H + Y2) / 2, 0.08, 0.12, Y2 - SILL_H - 0.3, yaw=-ang
        )
    return _obj_from_bm("olli_bow_backer", bm, sage_m)


def _se_bow(timber_m, glass_m, wood_m, slate_m):
    """SE corner bow = the wall itself (flush into E/S stone). Stops at Y2 / jetty fascia."""
    box_m = _mat("bay_ollivanders_boxes", (0.72, 0.55, 0.32), 0.8)
    # Hard stop under jetty fascia — bow never enters attic
    bow_top = JETTY_Y0 - 0.02
    lo_t, lo_g, lo_boxes = _bow_tier(
        "olli_bow_lo",
        R_BOW,
        SILL_H,
        FASCIA_Y0 - 0.02,
        cols=12,
        rows=8,
        timber_m=timber_m,
        glass_m=glass_m,
        box_m=box_m,
    )
    hi_t, hi_g, hi_boxes = _bow_tier(
        "olli_bow_hi",
        R_BOW,
        FASCIA_Y1 + 0.04,
        bow_top,
        cols=11,
        rows=7,
        timber_m=timber_m,
        glass_m=glass_m,
        box_m=box_m,
    )
    # Dark wood skirt
    sbm = bmesh.new()
    _arc_panels(sbm, R_BOW + 0.02, GROUND, SILL_H - 0.02, BOW_ANG0, BOW_ANG1, 26, 0.4)
    for i in range(9):
        ang = BOW_ANG0 + (BOW_ANG1 - BOW_ANG0) * ((i + 0.5) / 9)
        fx, fz = _corner_point(R_BOW + 0.04, ang)
        _add_oriented_box_bm(sbm, fx, -fz, SILL_H * 0.5, 0.05, 0.07, SILL_H - 0.1, yaw=-ang)
    # Dark backer inside the bow so gaps never flash white/sage
    _arc_panels(sbm, R_BOW - 0.22, GROUND + 0.05, bow_top - 0.05, BOW_ANG0, BOW_ANG1, 20, 0.22)
    # Wooden jambs at E/S meets — replace rocky wall edge with timber posts
    jamb_h = bow_top - GROUND + 0.08
    jamb_yc = (GROUND + bow_top) / 2
    # East meet: flush to glass plane, covers the stone end (no rocky lip)
    _add_box_bm(
        sbm, X1 + BOW_OUT * 0.55, -(BOW_CZ - 0.08), jamb_yc,
        BOW_OUT + 0.45, 0.58, jamb_h,
    )
    # South meet
    _add_box_bm(
        sbm, BOW_CX - 0.08, -(Z1 + BOW_OUT * 0.55), jamb_yc,
        0.58, BOW_OUT + 0.45, jamb_h,
    )
    skirt = _obj_from_bm("olli_bow_skirt", sbm, timber_m)

    # Mid fascia curve (lettering band) — continues onto flat walls at the meet
    fbm = bmesh.new()
    _arc_panels(fbm, R_BOW + 0.05, FASCIA_Y0, FASCIA_Y1, BOW_ANG0, BOW_ANG1, 28, 0.4)
    _add_box_bm(
        fbm, X1 + 0.28, -(BOW_CZ - 0.55), (FASCIA_Y0 + FASCIA_Y1) / 2,
        0.48, 1.1, FASCIA_Y1 - FASCIA_Y0 + 0.08,
    )
    _add_box_bm(
        fbm, BOW_CX - 0.55, -(Z1 + 0.28), (FASCIA_Y0 + FASCIA_Y1) / 2,
        1.1, 0.48, FASCIA_Y1 - FASCIA_Y0 + 0.08,
    )
    bow_fascia = _obj_from_bm("olli_bow_fascia", fbm, timber_m)
    _bevel(bow_fascia, width=0.014, segments=2)
    _bevel(skirt, width=0.01, segments=2)

    timber = _join([lo_t, hi_t, skirt, bow_fascia], "olli_bow_timber", timber_m)
    glass = _join([lo_g, hi_g], "olli_bow_glass", glass_m)
    # Tiny slate placeholder (join-safe)
    slate = _cube("olli_bow_slate", (X1 - 4, -(Z0 - 3), -4), (0.04, 0.04, 0.04), slate_m)
    box_parts = [b for b in (lo_boxes, hi_boxes) if b is not None]
    boxes = _join(box_parts, "olli_bow_boxes", box_m) if box_parts else None
    return timber, glass, slate, boxes


def _fascia_ring(timber_m, y0, y1, name_prefix, depth=0.5):
    """Continuous floor-separator ring: E/S/N/W bands + outer corner caps through posts."""
    y_c = (y0 + y1) / 2
    h = y1 - y0 + 0.1
    # Bands overshoot past every corner post so they visibly meet the verticals
    over = 0.85
    east = _cube(
        f"{name_prefix}_east",
        (X1 + depth * 0.65, -((Z0 + BOW_CZ) / 2), y_c),
        (depth, BOW_CZ - Z0 + over, h),
        timber_m,
    )
    west = _cube(
        f"{name_prefix}_west",
        (X0 - depth * 0.65, -((Z0 + Z1) / 2), y_c),
        (depth, Z1 - Z0 + over, h),
        timber_m,
    )
    south = _cube(
        f"{name_prefix}_south",
        ((X0 + BOW_CX) / 2, -(Z1 + depth * 0.65), y_c),
        (BOW_CX - X0 + over, depth, h),
        timber_m,
    )
    north = _cube(
        f"{name_prefix}_north",
        ((X0 + X1) / 2, -(Z0 - depth * 0.65), y_c),
        (X1 - X0 + over, depth, h),
        timber_m,
    )
    # Outer corner caps — fill the SW/NW/NE outer corner so the ring doesn't notch
    caps = []
    for cx, cz, tag in (
        (X1 + 0.2, Z0 - 0.2, "ne"),
        (X0 - 0.2, Z0 - 0.2, "nw"),
        (X0 - 0.2, Z1 + 0.2, "sw"),
    ):
        caps.append(
            _cube(f"{name_prefix}_cap_{tag}", (cx, -cz, y_c), (0.5, 0.5, h), timber_m)
        )
    return [east, west, south, north, *caps]


def _jetty_fascia(timber_m):
    """Top-of-mid-floor timber band: continuous ring around the whole building."""
    parts = _fascia_ring(timber_m, JETTY_Y0, JETTY_Y1, "olli_jetty", depth=0.5)
    fbm = bmesh.new()
    _arc_panels(fbm, R_BOW + 0.08, JETTY_Y0 - 0.03, JETTY_Y1 + 0.03, BOW_ANG0, BOW_ANG1, 28, 0.5)
    bow = _obj_from_bm("olli_jetty_bow", fbm, timber_m)
    cbm = bmesh.new()
    # Corbels along E/S only — skip NW so that corner stays a single clean post
    for i in range(9):
        z = Z0 + 0.55 + i * ((BOW_CZ - Z0 - 0.7) / 8)
        _add_box_bm(cbm, X1 + 0.22, -z, Y2 - 0.3, 0.38, 0.13, 0.3)
    for i in range(8):
        x = X0 + 0.7 + i * ((BOW_CX - X0 - 1.1) / 7)
        _add_box_bm(cbm, x, -(Z1 + 0.22), Y2 - 0.3, 0.13, 0.38, 0.3)
        if x > X0 + 1.2:  # keep clear of NW corner post
            _add_box_bm(cbm, x, -(Z0 - 0.22), Y2 - 0.3, 0.13, 0.38, 0.3)
    corbels = _obj_from_bm("olli_jetty_corbels", cbm, timber_m)
    timber = _join([*parts, bow, corbels], "olli_jetty_fascia", timber_m)
    _bevel(timber, width=0.015, segments=2)
    return timber


def _side_w_stripes(timber_m, face_z, name, x_lo=None, x_hi=None):
    """Exactly 3 diagonal timber stripes spanning the full mid-floor wall width.

    Strokes run fascia→jetty (meet both bars). W missing westernmost: / \\ /
    """
    # Overlap into the mid fascia and jetty so tips clearly meet both bars
    y0, y1 = FASCIA_Y1 - 0.06, JETTY_Y0 + 0.06
    tbm = bmesh.new()
    if x_lo is None:
        x_lo = X0 + 0.3
    if x_hi is None:
        x_hi = BOW_CX - 0.3
    span = x_hi - x_lo
    xs = [x_lo, x_lo + span / 3, x_lo + 2 * span / 3, x_hi]
    signs = (1.0, -1.0, 1.0)
    for i, sign in enumerate(signs):
        x_a, x_b = xs[i], xs[i + 1]
        mid_x = (x_a + x_b) * 0.5
        if sign > 0:
            y_a, y_b = y0, y1
        else:
            y_a, y_b = y1, y0
        mid_y = (y_a + y_b) * 0.5
        diag_len = math.hypot(x_b - x_a, y_b - y_a) + 0.08
        ang = math.atan2(y_b - y_a, x_b - x_a)
        _add_xz_beam(tbm, mid_x, -face_z, mid_y, diag_len, 0.14, 0.14, ang)
    timber = _obj_from_bm(name, tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    return timber


def _corner_posts(timber_m):
    """L-posts at NE/NW/SW — each post IS the corner where the two facades meet."""
    tbm = bmesh.new()
    h = Y2 - GROUND - 0.02
    yc = GROUND + h / 2
    # Two overlapping boxes per corner form an L wrapping both wall faces
    arm = 0.55
    thick = 0.22

    def _l_post(ox, oz, sx, sz):
        # sx/sz: sign of outward on X and Z
        _add_box_bm(tbm, ox + sx * arm * 0.35, -oz, yc, arm, thick, h)
        _add_box_bm(tbm, ox, -(oz + sz * arm * 0.35), yc, thick, arm, h)

    _l_post(X1 + 0.02, Z0 - 0.02, +1, -1)  # NE
    _l_post(X0 - 0.02, Z0 - 0.02, -1, -1)  # NW
    _l_post(X0 - 0.02, Z1 + 0.02, -1, +1)  # SW
    timber = _obj_from_bm("olli_corner_posts", tbm, timber_m)
    _bevel(timber, width=0.012, segments=2)
    return timber


# ── Left bay + oriels ───────────────────────────────────────────────────────


def _left_ground_bay(timber_m, glass_m, slate_m):
    """Finished northern ground bay — dense multi-pane + eyebrow (ref left window)."""
    depth, half = 0.62, 0.62
    y0, y1 = SILL_H + 0.08, FASCIA_Y0 - 0.1
    h = y1 - y0
    tbm = bmesh.new()
    # Frame only — no solid face plate (glass must read like the SE bow, smaller)
    for sign in (-1, 1):
        _add_box_bm(tbm, X1 + depth * 0.35, -(LEFT_Z + sign * half), (y0 + y1) / 2, depth * 0.9, 0.12, h + 0.08)
    front = X1 + depth * 0.75
    cols, rows = 4, 5
    # Outer frame rails/stiles only
    _add_box_bm(tbm, front, -LEFT_Z, y0 - 0.05, 0.12, half * 2.2, 0.12)
    _add_box_bm(tbm, front, -LEFT_Z, y1 + 0.05, 0.12, half * 2.2, 0.12)
    for i in range(cols + 1):
        fz = LEFT_Z - half + i * (half * 2 / cols)
        _add_box_bm(tbm, front, -fz, (y0 + y1) / 2, 0.07, 0.055, h * 0.96)
    for r in range(1, rows):
        yy = y0 + h * (r / rows)
        _add_box_bm(tbm, front, -LEFT_Z, yy, 0.07, half * 2.05, 0.05)
    for i in range(3):
        _add_box_bm(tbm, X1 + 0.18, -(LEFT_Z - 0.4 + i * 0.4), y0 - 0.2, 0.22, 0.09, 0.14)
    timber = _obj_from_bm("olli_left_bay_t", tbm, timber_m)
    _bevel(timber, width=0.012, segments=3)
    gbm = bmesh.new()
    # Continuous glowing face so the bay never reads as a solid brown box
    _add_box_bm(gbm, front + 0.01, -LEFT_Z, (y0 + y1) / 2, 0.04, half * 1.85, h * 0.9)
    for c in range(cols):
        fz = LEFT_Z - half * 0.8 + c * (half * 1.6 / max(1, cols - 1))
        for r in range(rows):
            py0 = y0 + 0.05 + h * 0.9 * (r / rows)
            py1 = y0 + 0.05 + h * 0.9 * ((r + 1) / rows)
            _add_box_bm(gbm, front + 0.04, -fz, (py0 + py1) / 2, 0.06, half * 0.3, (py1 - py0) * 0.88)
    glass = _obj_from_bm("olli_left_bay_g", gbm, glass_m)
    # No rocky/slate hood — wooden frame only (user request)
    hood = _cube("olli_left_bay_hood", (X1 - 4, -(Z0 - 3), -4), (0.04, 0.04, 0.04), slate_m)
    return timber, glass, hood


def _oriel(name, x, z, y_c, timber_m, glass_m, slate_m, w=0.7, h=0.85, depth=0.45, cols=3, rows=3, peaked=False, outward=1.0):
    """Multi-pane wooden oriel with shingled eyebrow. Frame only — no solid face.
    outward=+1 faces +X (east); outward=-1 faces −X (west)."""
    tbm = bmesh.new()
    d = abs(depth) * outward
    # Side returns into the wall (open front for glass)
    for sign in (-1, 1):
        _add_box_bm(tbm, x + d * 0.4, -(z + sign * w * 0.52), y_c, abs(depth) * 0.85, 0.1, h + 0.12)
    front = x + d * 0.88
    for i in range(cols + 1):
        fz = z - w * 0.45 + i * (w * 0.9 / max(1, cols))
        _add_box_bm(tbm, front, -fz, y_c, 0.07, 0.055, h * 0.94)
    for r in range(rows + 1):
        yy = y_c - h * 0.45 + r * (h * 0.9 / max(1, rows))
        _add_box_bm(tbm, front, -z, yy, 0.07, w * 0.95, 0.055)
    _add_box_bm(tbm, front, -z, y_c - h * 0.52, 0.1, w * 1.05, 0.1)
    _add_box_bm(tbm, front, -z, y_c + h * 0.52, 0.1, w * 1.05, 0.1)
    timber = _obj_from_bm(f"{name}_t", tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    gbm = bmesh.new()
    # Continuous lit face + cell panes
    _add_box_bm(gbm, front + 0.01 * outward, -z, y_c, 0.04, w * 0.86, h * 0.86)
    for c in range(cols):
        fz = z - w * 0.38 + c * (w * 0.76 / max(1, cols - 1 if cols > 1 else 1))
        for r in range(rows):
            py = y_c - h * 0.35 + r * (h * 0.7 / max(1, rows - 1 if rows > 1 else 1))
            _add_box_bm(gbm, front + 0.04 * outward, -fz, py, 0.05, w * 0.22, h * 0.22)
    glass = _obj_from_bm(f"{name}_g", gbm, glass_m)
    # No rocky/slate hood on east street windows — timber frame only
    # (attic oriels keep a tiny timber lintel, not a rock slab)
    hbm = bmesh.new()
    ad = abs(depth)
    if peaked:
        # Simple timber lintel only (no slate/rock eyebrow)
        _add_box_bm(hbm, x + d * 0.5, -z, y_c + h * 0.55, ad * 0.9, w * 1.05, 0.08)
    else:
        _add_box_bm(hbm, x + d * 0.45, -z, y_c + h * 0.55, ad * 0.85, w * 1.0, 0.07)
    hood = _obj_from_bm(f"{name}_hood", hbm, timber_m)
    pegs = _cube(
        f"{name}_peg", (x + 0.14 * outward, -z, y_c - h * 0.58), (0.24, 0.1, 0.1), timber_m
    )
    timber = _join([timber, pegs], f"{name}_timber", timber_m)
    return timber, glass, hood


def _roof_dormers(timber_m, glass_m, slate_m, plaster_m=None, side="south"):
    """Three pointy dormers on the south or north roof slope (symmetric)."""
    mid_z = (Z0 + Z1) / 2
    eaves = EAVES_NS - 0.04
    ridge = RIDGE_H
    t = 0.42
    y_c = eaves + (ridge - eaves) * t + 0.15
    if side == "south":
        z_edge = Z1 + JETTY + 0.45
        dy = mid_z + (z_edge - mid_z) * (1.0 - t) * 0.92
        front_dir = 1.0
    else:
        z_edge = Z0 - JETTY - 0.45
        dy = mid_z + (z_edge - mid_z) * (1.0 - t) * 0.92
        front_dir = -1.0
    tbm, gbm = bmesh.new(), bmesh.new()
    pbm = bmesh.new()
    roofs = []
    face_m = plaster_m or timber_m
    tag = "s" if side == "south" else "n"
    for x in (X0 + 2.4, X0 + 4.7, X0 + 7.0):
        w, hh, d = 0.62, 0.68, 0.5
        _add_box_bm(pbm, x, -dy, y_c, w + 0.06, d * 0.95, hh + 0.04)
        front = dy + front_dir * d * 0.38
        for c in range(3):
            xx = x - w * 0.32 + c * (w * 0.32)
            _add_box_bm(tbm, xx, -front, y_c, 0.045, 0.05, hh * 0.86)
        for r in range(3):
            yy = y_c - hh * 0.32 + r * (hh * 0.32)
            _add_box_bm(tbm, x, -front, yy, w * 0.8, 0.05, 0.045)
        _add_box_bm(gbm, x, -(front + front_dir * 0.02), y_c, 0.04, w * 0.7, hh * 0.7)
        for c in range(2):
            xx = x - w * 0.2 + c * (w * 0.4)
            for r in range(2):
                yy = y_c - hh * 0.18 + r * (hh * 0.36)
                _add_box_bm(gbm, xx, -(front + front_dir * 0.04), yy, 0.18, 0.035, 0.18)
        dbm = bmesh.new()
        dw, dd = w * 0.72, d * 0.62
        base = y_c + hh * 0.4
        tip = y_c + hh * 1.22
        dbm.verts.new((x - dw, -(dy - dd), base))
        dbm.verts.new((x + dw, -(dy - dd), base))
        dbm.verts.new((x + dw, -(dy + dd), base))
        dbm.verts.new((x - dw, -(dy + dd), base))
        dbm.verts.new((x, -(dy - dd * 0.08), tip))
        dbm.verts.new((x, -(dy + dd * 0.08), tip - 0.06))
        vs = list(dbm.verts)
        dbm.faces.new((vs[0], vs[1], vs[4]))
        dbm.faces.new((vs[3], vs[5], vs[2]))
        dbm.faces.new((vs[0], vs[4], vs[5], vs[3]))
        dbm.faces.new((vs[1], vs[2], vs[5], vs[4]))
        bmesh.ops.solidify(dbm, geom=list(dbm.faces), thickness=0.06)
        roofs.append(_obj_from_bm(f"olli_dorm_{tag}_{x:.0f}", dbm, slate_m))
    timber = _obj_from_bm(f"olli_{tag}_wins_t", tbm, timber_m)
    glass = _obj_from_bm(f"olli_{tag}_wins_g", gbm, glass_m)
    cheeks = _obj_from_bm(f"olli_{tag}_wins_p", pbm, face_m)
    hood = _join(roofs, f"olli_{tag}_wins_h", slate_m)
    _bevel(timber, width=0.01, segments=2)
    return timber, glass, hood, cheeks


# ── Door + fascia lettering ─────────────────────────────────────────────────


def _door(timber_m, glass_m, wood_m):
    """Proper HL-style door: solid lower panels, multi-pane upper glass, frame + handle."""
    parts = []
    for side in (-1, 1):
        jamb = _cube(
            "olli_jamb",
            (X1 + 0.06, -(DOOR_Z + side * (DOOR_HALF + 0.16)), GROUND + DOOR_H / 2),
            (0.35, 0.22, DOOR_H + 0.2),
            timber_m,
        )
        _bevel(jamb, width=0.015, segments=2)
        parts.append(jamb)
    lintel = _cube(
        "olli_lintel",
        (X1 + 0.06, -DOOR_Z, GROUND + DOOR_H + 0.12),
        (0.4, DOOR_HALF * 2 + 0.48, 0.28),
        timber_m,
    )
    _bevel(lintel, width=0.015, segments=2)
    parts.append(lintel)
    # Leaf fills the opening (proud of stone cut so it reads as a door, not a hole)
    leaf = _cube(
        "olli_door_leaf",
        (X1 + 0.12, -DOOR_Z, GROUND + DOOR_H / 2 - 0.02),
        (0.14, DOOR_HALF * 2 - 0.04, DOOR_H - 0.18),
        timber_m,
    )
    parts.append(leaf)
    # Lower raised panels
    tbm = bmesh.new()
    for i, zy in enumerate((-0.2, 0.2)):
        _add_box_bm(tbm, X1 + 0.18, -(DOOR_Z + zy), GROUND + 0.55, 0.05, 0.3, 0.7)
        _add_box_bm(tbm, X1 + 0.18, -(DOOR_Z + zy), GROUND + 1.15, 0.05, 0.3, 0.35)
    # Mid rail
    _add_box_bm(tbm, X1 + 0.18, -DOOR_Z, GROUND + 1.35, 0.06, DOOR_HALF * 1.9, 0.12)
    panels = _obj_from_bm("olli_door_panels", tbm, timber_m)
    parts.append(panels)
    # Upper multi-pane glass (ref: large glazed upper half)
    gbm = bmesh.new()
    for c in range(3):
        for r in range(3):
            _add_box_bm(
                gbm,
                X1 + 0.2,
                -(DOOR_Z - 0.28 + c * 0.28),
                GROUND + 1.55 + r * 0.28,
                0.04,
                0.2,
                0.22,
            )
    door_glass = _obj_from_bm("olli_door_glass", gbm, glass_m)
    mbm = bmesh.new()
    for c in range(4):
        _add_box_bm(mbm, X1 + 0.19, -(DOOR_Z - 0.4 + c * 0.27), GROUND + 1.85, 0.05, 0.05, 0.95)
    for r in range(4):
        _add_box_bm(mbm, X1 + 0.19, -DOOR_Z, GROUND + 1.42 + r * 0.28, 0.05, DOOR_HALF * 1.75, 0.05)
    mullions = _obj_from_bm("olli_door_mullions", mbm, timber_m)
    parts.append(mullions)
    # Handle
    handle = _cube(
        "olli_door_handle",
        (X1 + 0.22, -(DOOR_Z - DOOR_HALF + 0.16), GROUND + 1.15),
        (0.07, 0.05, 0.2),
        timber_m,
    )
    parts.append(handle)
    timber = _join(parts, "olli_door_timber", timber_m)
    stoop = _cube(
        "olli_stoop",
        (X1 + 0.55, -DOOR_Z, GROUND + 0.08),
        (0.7, DOOR_HALF * 2 + 0.35, 0.14),
        wood_m,
    )
    return timber, door_glass, stoop


def _west_door(timber_m, glass_m):
    """West ground door — surface-mounted like the east door (proud of stone)."""
    face = X0 - 0.38
    z = WEST_DOOR_Z
    parts = []
    for side in (-1.0, 1.0):
        parts.append(
            _cube(
                "olli_wd_jamb",
                (face, -(z + side * (WEST_DOOR_HALF + 0.14)), GROUND + WEST_DOOR_H / 2),
                (0.22, 0.16, WEST_DOOR_H + 0.18),
                timber_m,
            )
        )
    parts.append(
        _cube(
            "olli_wd_lintel",
            (face, -z, GROUND + WEST_DOOR_H + 0.12),
            (0.26, WEST_DOOR_HALF * 2 + 0.4, 0.22),
            timber_m,
        )
    )
    parts.append(
        _cube(
            "olli_wd_leaf",
            (face - 0.08, -z, GROUND + WEST_DOOR_H / 2 - 0.02),
            (0.12, WEST_DOOR_HALF * 2 - 0.05, WEST_DOOR_H - 0.18),
            timber_m,
        )
    )
    parts.append(
        _cube(
            "olli_wd_stoop",
            (face - 0.25, -z, GROUND + 0.07),
            (0.45, WEST_DOOR_HALF * 2 + 0.35, 0.14),
            timber_m,
        )
    )
    # Full-width timber kick under west wall — hides any rocky ground stub
    parts.append(
        _cube(
            "olli_west_kick",
            (X0 - 0.22, -((Z0 + Z1) / 2), GROUND + 0.06),
            (0.28, Z1 - Z0 + 0.15, 0.12),
            timber_m,
        )
    )
    gbm = bmesh.new()
    for c in range(2):
        for r in range(2):
            _add_box_bm(
                gbm,
                face - 0.15,
                -(z - 0.16 + c * 0.2),
                GROUND + 1.48 + r * 0.24,
                0.04,
                0.14,
                0.18,
            )
    glass = _obj_from_bm("olli_wd_glass", gbm, glass_m)
    timber = _join(parts, "olli_west_door", timber_m)
    return timber, glass


def _safe_gold_text(body, loc, size, gold_m, rot=(math.pi / 2, 0.0, math.pi / 2)):
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
    curve = bpy.data.curves.new(name=f"olli_txt_{body[:8]}", type="FONT")
    curve.body = body
    curve.size = size
    curve.extrude = 0.02
    curve.bevel_depth = 0.0
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    # Front-filled glyphs only — no text-box / plaque plate behind the lettering
    if hasattr(curve, "fill_mode"):
        curve.fill_mode = "FRONT"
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
    # Strip any large planar plate the font converter may have left behind
    bm = bmesh.new()
    bm.from_mesh(mesh_ob.data)
    doomed = [f for f in bm.faces if f.calc_area() > 0.08]
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
        bm.to_mesh(mesh_ob.data)
    bm.free()
    mesh_ob.data.update()
    bb = [mesh_ob.matrix_world @ Vector(c) for c in mesh_ob.bound_box]
    xs, ys, zs = [v.x for v in bb], [v.y for v in bb], [v.z for v in bb]
    ok = (
        max(xs) - min(xs) < 1.2
        and max(ys) - min(ys) < 4.0
        and max(zs) - min(zs) < 0.9
        and abs((min(zs) + max(zs)) / 2 - loc[2]) < 1.2
    )
    if not ok:
        bpy.data.objects.remove(mesh_ob, do_unlink=True)
        return None
    mesh_ob.data.materials.clear()
    mesh_ob.data.materials.append(gold_m)
    _paint_white(mesh_ob)
    return mesh_ob


def _street_fascia(timber_m, gold_m):
    """Continuous mid fascia ring around the whole building (floor separator)."""
    y_c = (FASCIA_Y0 + FASCIA_Y1) / 2
    parts = _fascia_ring(timber_m, FASCIA_Y0, FASCIA_Y1, "olli_fascia", depth=0.55)
    # No plaque / black rectangle — gold glyphs sit on the timber fascia itself
    timber = _join(parts, "olli_fascia_timber", timber_m)
    _bevel(timber, width=0.018, segments=2)
    gold_objs = []
    # Lettering over the north bay / door — fully clear of the SE round corner
    letter_z = LEFT_Z
    t1 = _safe_gold_text(
        "MAKERS OF FINE WANDS",
        (X1 + 0.78, -letter_z, y_c),
        0.17,
        gold_m,
    )
    if t1:
        gold_objs.append(t1)
    else:
        gold_objs.append(
            _cube(
                "olli_gold_bar",
                (X1 + 0.68, -letter_z, y_c),
                (0.04, 1.2, 0.08),
                gold_m,
            )
        )
    gold = _join(gold_objs, "bay_ollivanders__gold", gold_m)
    return timber, gold


# ── Roof ────────────────────────────────────────────────────────────────────


def _main_roof(slate_m, timber_m, stone_m):
    """Roof pitches N/S; barge overhangs past E/W attic gables (walls tucked under)."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    # Attic gable faces ≈ X0/X1 ± JETTY*0.3 — barge must clearly pass beyond them
    barge = 0.85
    x_w, x_e = X0 - JETTY * 0.3 - barge, X1 + JETTY * 0.3 + barge
    z_n, z_s = Z0 - 0.55, Z1 + JETTY + 0.55
    eaves = EAVES_NS - 0.04
    ridge = RIDGE_H
    mid_z = (z_n + z_s) / 2
    bm = bmesh.new()
    # Ridge runs E–W; slopes face north/south — eaves at mid attic
    # Ridge ends stop short of barge tips so gable wall stays under the roof edge
    v = [
        bm.verts.new((x_w, -z_n, eaves)),
        bm.verts.new((x_e, -z_n, eaves + 0.04)),
        bm.verts.new((x_e, -z_s, eaves)),
        bm.verts.new((x_w, -z_s, eaves + 0.06)),
        bm.verts.new((x_w + barge * 0.45, -mid_z, ridge)),
        bm.verts.new((x_e - barge * 0.45, -mid_z, ridge - 0.08)),
    ]
    bm.faces.new((v[0], v[1], v[5], v[4]))  # north slope
    bm.faces.new((v[3], v[4], v[5], v[2]))  # south slope
    # No solid E/W gable fill — attic plaster gables read under the overhang
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.14)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=3)
    rng = random.Random(41)
    for vert in bm.verts:
        if eaves - 0.05 < vert.co.z < ridge - 0.35:
            vert.co.z += (rng.random() - 0.5) * 0.05
            vert.co.x += (rng.random() - 0.5) * 0.03
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof = _obj_from_bm("olli_roof_main", bm, slate_m)
    _bevel(roof, width=0.016, segments=2, angle=35)

    # Overlapping slate courses on N/S slopes
    sbm = bmesh.new()
    for sign in (1, -1):
        for row in range(8):
            t = row / 7
            yy = eaves + (ridge - eaves) * t * 0.9
            z_row = mid_z + sign * ((z_s - mid_z) if sign > 0 else (mid_z - z_n)) * (1 - t)
            for col in range(12):
                xx = x_w + 0.4 + col * ((x_e - x_w - 0.8) / 11)
                jitter = (rng.random() - 0.5) * 0.07
                _add_box_bm(sbm, xx + jitter, -z_row, yy + 0.02, 0.52, 0.11, 0.035)
    # Explicit gable overhang lips — dark slate past E/W walls so the roof edge is obvious
    for x_lip, sign in ((x_e - 0.08, 1.0), (x_w + 0.08, -1.0)):
        for i in range(7):
            t = i / 6
            zi = z_n + t * (z_s - z_n)
            # Height follows the pitch (eaves → ridge → eaves)
            if t <= 0.5:
                yy = eaves + (ridge - eaves) * (t / 0.5)
            else:
                yy = ridge - (ridge - eaves) * ((t - 0.5) / 0.5)
            _add_box_bm(sbm, x_lip, -zi, yy + 0.04, 0.28, 0.45, 0.07)
    plates = _obj_from_bm("olli_roof_plates", sbm, slate_m)

    # Chimney pot only (body already in stone shell — same rocky texture)
    pot = _cube(
        "olli_chim_pot",
        (X0 + 0.7, -(Z0 + 1.1), RIDGE_H + 0.55),
        (1.05, 1.2, 0.28),
        stone_m,
    )

    slate = _join([roof, plates, pot], "bay_ollivanders__slate", slate_m)
    # N/S eaves boards only (not a flat plate through the attic volume)
    eaves_n = _cube(
        "olli_eaves_n",
        (cx, -(z_n + 0.08), eaves - 0.05),
        ((x_e - x_w) * 0.96, 0.22, 0.12),
        timber_m,
    )
    eaves_s = _cube(
        "olli_eaves_s",
        (cx, -(z_s - 0.08), eaves - 0.05),
        ((x_e - x_w) * 0.96, 0.22, 0.12),
        timber_m,
    )
    # Thin barge tips past E/W gables (follow the roof pitch, not a tall flat slab)
    tip_bm = bmesh.new()
    for x_tip, sign in ((x_e - 0.04, 1.0), (x_w + 0.04, -1.0)):
        for zi, zh in ((z_n + 0.35, eaves + 0.08), (mid_z, ridge - 0.15), (z_s - 0.35, eaves + 0.08)):
            _add_box_bm(tip_bm, x_tip, -zi, zh, 0.14, 0.35, 0.1)
        # Connecting barge strip under the ridge tip
        _add_box_bm(
            tip_bm, x_tip, -mid_z, (eaves + ridge) * 0.5,
            0.12, 0.18, ridge - eaves - 0.2,
        )
    barge_tips = _obj_from_bm("olli_barge_tips", tip_bm, timber_m)
    eaves_board = _join([eaves_n, eaves_s, barge_tips], "olli_eaves", timber_m)
    _bevel(eaves_board, width=0.012, segments=2)
    return slate, eaves_board


# ── Floors / dress ──────────────────────────────────────────────────────────


def _floors(wood_m, timber_m):
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    parts = []
    for i, y in enumerate((GROUND + 0.04, Y1 + 0.04, Y2 + 0.04)):
        fl = _cube(
            f"olli_floor_{i}",
            (cx, -cz, y),
            (X1 - X0 - THICK * 2, Z1 - Z0 - THICK * 2, 0.08),
            wood_m,
        )
        # Stop floor short of the glass corner wall
        _cut_se_bow_opening(fl, y - 0.2, y + 0.2, R_BOW - 0.05)
        parts.append(fl)
    # Stair well in loft (west of counter)
    _boolean_diff(parts[1], _cube("olli_well", (X0 + 2.4, -13.9, Y1 + 0.04), (2.4, 2.6, 0.3), None))
    rail = _cube("olli_rail", (X0 + 1.2, -13.9, Y1 + 0.55), (0.08, 2.4, 0.95), timber_m)
    wood = _join(parts, "bay_ollivanders__wood", wood_m)
    return wood, rail


def _dress(iron_m, leaf_m, moss_m, bloom_m):
    lantern = _cube("olli_lantern", (X1 + 0.4, -(DOOR_Z - 0.85), GROUND + 1.95), (0.18, 0.18, 0.32), iron_m)
    _bevel(lantern, width=0.01, segments=2)
    glow = _cube("olli_lantern_glow", (X1 + 0.4, -(DOOR_Z - 0.85), GROUND + 1.95), (0.12, 0.12, 0.2), iron_m)
    iron = _join([lantern, glow], "bay_ollivanders__iron", iron_m)
    # Keep kit material slots alive with tiny buried placeholders — nothing at SE corner
    moss = _cube("bay_ollivanders__moss", (X0 + 0.5, -(Z0 + 0.5), -2.0), (0.05, 0.05, 0.05), moss_m)
    leaf = _cube("bay_ollivanders__leaf", (X0 + 0.6, -(Z0 + 0.5), -2.0), (0.05, 0.05, 0.05), leaf_m)
    bloom = _cube("bay_ollivanders__bloom", (X0 + 0.7, -(Z0 + 0.5), -2.0), (0.05, 0.05, 0.05), bloom_m)
    return iron, moss, leaf, bloom


def _sage_lining(sage_m):
    """Warm interior shell — SE corner open so bow glass reads as looking into the shop."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    west = X0 + THICK + 0.05
    east = X1 - THICK - 0.05
    north, south = Z0 + THICK + 0.05, Z1 - THICK - 0.05
    lining = _cube(
        "olli_sage",
        (cx, -cz, (GROUND + Y2) / 2),
        (east - west, south - north, Y2 - GROUND - 0.2),
        sage_m,
    )
    _boolean_diff(
        lining,
        _cube(
            "olli_sage_cut_e",
            (X1 - THICK, -DOOR_Z, GROUND + DOOR_H / 2),
            (0.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.15),
            None,
        ),
    )
    _boolean_diff(
        lining,
        _cube(
            "olli_sage_cut_w",
            (X0 + THICK, -WEST_DOOR_Z, GROUND + WEST_DOOR_H / 2),
            (0.5, WEST_DOOR_HALF * 2 + 0.1, WEST_DOOR_H + 0.15),
            None,
        ),
    )
    # Open sage at SE so panes don't show a wall hugging the glass
    _cut_se_bow_opening(lining, GROUND + SILL_H, Y2 - 0.1, R_BOW - 0.15)
    lining.name = "bay_ollivanders__sage"
    return lining


# ── Build ───────────────────────────────────────────────────────────────────


def build_ollivanders():
    # Mossy green-grey stone (ref lower two floors) — not warm orange rubble
    stone_m = _mat("bay_ollivanders_stone", (0.52, 0.55, 0.48), 0.94)
    timber_m = _mat("bay_ollivanders_timber", (0.16, 0.09, 0.05), 0.72)
    slate_m = _mat("bay_ollivanders_slate", (0.18, 0.2, 0.22), 0.86)
    # Warm panes — translucent enough to read interior backer/boxes, not stone
    glass_m = _mat("bay_ollivanders_glass", (0.96, 0.84, 0.58), 0.14, 0.0, 3.2, 0.72)
    iron_m = _mat("bay_ollivanders_iron", (0.08, 0.08, 0.1), 0.4, 0.55)
    # Same family as timber so door/stoop/boxes consolidate with frames
    wood_m = _mat("bay_ollivanders_wood", (0.18, 0.1, 0.055), 0.78)
    leaf_m = _mat("bay_ollivanders_leaf", (0.2, 0.4, 0.16), 0.88)
    moss_m = _mat("bay_ollivanders_moss", (0.28, 0.42, 0.22), 0.95)
    bloom_m = _mat("bay_ollivanders_bloom", (0.5, 0.32, 0.65), 0.7)
    # Bright soft gold (low metal + emit) so glyphs never read as a black plaque
    gold_m = _mat("bay_ollivanders_gold", (1.0, 0.84, 0.38), 0.4, 0.08, emit=1.1)
    sage_m = _mat("bay_ollivanders_sage", (0.55, 0.48, 0.36), 0.9)
    plaster_m = _mat("bay_ollivanders_plaster", (0.9, 0.86, 0.76), 0.9)
    paint_m = _mat("bay_ollivanders_paint", (0.14, 0.09, 0.06), 0.65)

    # 1) Two-storey stone; SE corner open so glass is the wall
    stone = _stone_shell(stone_m)
    sage = _sage_lining(sage_m)
    bow_backer = _bow_interior_backer(sage_m)

    # 2) Attic: east white half-timber + 2 windows; N/S eaves mid-attic
    p3, t3 = _attic_under_roof(timber_m, plaster_m)

    # 3) Windows — flush SE bow; north bay; finished mid oriel; attic twins + roof dormers
    bow_t, bow_g, bow_s, bow_boxes = _se_bow(timber_m, glass_m, wood_m, slate_m)
    left_t, left_g, left_hood = _left_ground_bay(timber_m, glass_m, slate_m)
    o2_t, o2_g, o2_h = _oriel(
        "olli_oriel2",
        X1 + 0.08,
        LEFT_Z,
        Y1 + STOREY * 0.5,
        timber_m,
        glass_m,
        slate_m,
        w=0.9,
        h=1.15,
        depth=0.42,
        cols=4,
        rows=3,
        peaked=False,
    )
    # East + west attic twins — same height/layout; faces match tucked gables
    attic_win_y = JETTY_Y1 + ATTIC_H * 0.42
    attic_face_e = X1 + JETTY * 0.3
    attic_face_w = X0 - JETTY * 0.3
    o3a_t, o3a_g, o3a_h = _oriel(
        "olli_oriel3a",
        attic_face_e,
        (Z0 + Z1) * 0.5 - 0.9,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=0.72,
        h=0.85,
        depth=0.28,
        cols=3,
        rows=3,
    )
    o3b_t, o3b_g, o3b_h = _oriel(
        "olli_oriel3b",
        attic_face_e,
        (Z0 + Z1) * 0.5 + 0.9,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=0.72,
        h=0.85,
        depth=0.28,
        cols=3,
        rows=3,
    )
    s_t, s_g, s_h, s_p = _roof_dormers(timber_m, glass_m, slate_m, plaster_m, side="south")
    n_t, n_g, n_h, n_p = _roof_dormers(timber_m, glass_m, slate_m, plaster_m, side="north")

    # West attic = east replica (twin lattice windows + matching depth)
    o4a_t, o4a_g, o4a_h = _oriel(
        "olli_oriel4a",
        attic_face_w,
        (Z0 + Z1) * 0.5 - 0.9,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=0.72,
        h=0.85,
        depth=0.28,
        cols=3,
        rows=3,
        outward=-1.0,
    )
    o4b_t, o4b_g, o4b_h = _oriel(
        "olli_oriel4b",
        attic_face_w,
        (Z0 + Z1) * 0.5 + 0.9,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=0.72,
        h=0.85,
        depth=0.28,
        cols=3,
        rows=3,
        outward=-1.0,
    )

    door_t, door_g, stoop = _door(timber_m, glass_m, stone_m)
    wd_t, wd_g = _west_door(timber_m, glass_m)
    fascia_t, gold = _street_fascia(timber_m, gold_m)
    jetty_t = _jetty_fascia(timber_m)
    south_w = _side_w_stripes(timber_m, Z1 + 0.32, "olli_south_w", X0 + 0.35, BOW_CX - 0.35)
    north_w = _side_w_stripes(timber_m, Z0 - 0.32, "olli_north_w", X0 + 0.35, X1 - 0.35)
    corners = _corner_posts(timber_m)
    floors, gallery = _floors(wood_m, timber_m)
    roof, eaves = _main_roof(slate_m, timber_m, stone_m)
    iron, moss, leaf, bloom = _dress(iron_m, leaf_m, moss_m, bloom_m)

    plaster = _join([p3, s_p, n_p], "bay_ollivanders__plaster", plaster_m)
    plaster.name = "bay_ollivanders__plaster"
    timber = _join(
        [
            t3,
            bow_t,
            left_t,
            o2_t,
            o2_h,
            o3a_t,
            o3b_t,
            o4a_t,
            o4b_t,
            s_t,
            n_t,
            door_t,
            wd_t,
            fascia_t,
            jetty_t,
            south_w,
            north_w,
            corners,
            gallery,
            eaves,
        ],
        "bay_ollivanders__timber",
        timber_m,
    )
    glass = _join(
        [bow_g, left_g, o2_g, o3a_g, o3b_g, o4a_g, o4b_g, s_g, n_g, door_g, wd_g],
        "bay_ollivanders__glass",
        glass_m,
    )
    slate = _join(
        [roof, bow_s, left_hood, o3a_h, o3b_h, o4a_h, o4b_h, s_h, n_h],
        "bay_ollivanders__slate",
        slate_m,
    )
    wood_parts = [floors]
    if bow_boxes:
        wood_parts.append(bow_boxes)
    wood = _join(wood_parts, "bay_ollivanders__wood", wood_m)
    # Stoop is stone — join into stone mesh (same rocky UV family)
    stone = _join([stone, stoop], "bay_ollivanders__stone", stone_m)
    _reuv_stone(stone)
    paint = _cube(
        "bay_ollivanders__paint",
        (X0 + 0.7, -(Z0 + 1.1), RIDGE_H + 0.85),
        (0.35, 0.35, 0.35),
        paint_m,
    )

    stone.name = "bay_ollivanders__stone"
    sage = _join([sage, bow_backer], "bay_ollivanders__sage", sage_m)
    sage.name = "bay_ollivanders__sage"
    plaster.name = "bay_ollivanders__plaster"
    moss.name = "bay_ollivanders__moss"
    leaf.name = "bay_ollivanders__leaf"
    bloom.name = "bay_ollivanders__bloom"
    gold.name = "bay_ollivanders__gold"
    iron.name = "bay_ollivanders__iron"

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
    print("ollivanders 3-storey: stone×2 + glass corner wall + attic Tudor (deeper sides)")
    return parts, center
