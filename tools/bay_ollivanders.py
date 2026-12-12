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
CORNER_X, CORNER_Z = X1, Z1
R_BOW = 1.35                  # SE cylindrical bow radius (glass = wall)
BOW_ANG0, BOW_ANG1 = 0.0, math.pi / 2
SILL_H = 0.55                 # wood skirt below glass (dark timber, not stone)
FASCIA_Y0 = Y1 - 0.28
FASCIA_Y1 = Y1 + 0.42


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
    fx = CORNER_X + (radius + cook) * math.cos(ang)
    fz = CORNER_Z + (radius + cook) * math.sin(ang)
    return fx, fz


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
    """Open SE corner for bow glass — keep stone returns so walls blend into the bow."""
    h = (y1 - y0) + 0.35
    mid = (y0 + y1) / 2
    # Cylinder clears stone *behind* glass; radius stays tight so facades meet the bow
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=48, radius=max(0.2, radius + 0.02), depth=h, location=(CORNER_X, -CORNER_Z, mid)
    )
    cyl = bpy.context.active_object
    cyl.name = "olli_bow_cut_cyl"
    _boolean_diff(host, cyl)
    # Light exterior lips only — do not gouge white voids beside the bow
    _boolean_diff(
        host,
        _cube(
            "olli_bow_cut_wedge",
            (CORNER_X + radius * 0.45, -(CORNER_Z + radius * 0.45), mid),
            (radius * 0.95, radius * 0.95, h),
            None,
        ),
    )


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
    """One continuous rocky shell for floors 1–2 on east/north/south/west — same texture."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    w, d = X1 - X0, Z1 - Z0
    h = Y2 - GROUND + 0.12
    # Single volume — all faces get the same material + UV after join
    shell = _cube("olli_stone_shell", (cx, -cz, GROUND + h / 2), (w + 0.16, d + 0.16, h), stone_m)
    for i, x in enumerate((X1 + 0.15, X0 - 0.15)):
        _boolean_diff(
            shell,
            _cube(
                f"olli_door_cut_{i}",
                (x, -DOOR_Z, GROUND + DOOR_H / 2),
                (THICK * 3.2, DOOR_HALF * 2 + 0.08, DOOR_H + 0.1),
                None,
            ),
        )
    _boolean_diff(
        shell,
        _cube("olli_left_cut_lo", (X1 + 0.25, -LEFT_Z, GROUND + 1.4), (0.5, 1.25, 1.8), None),
    )
    _boolean_diff(
        shell,
        _cube("olli_left_cut_hi", (X1 + 0.25, -LEFT_Z, Y1 + STOREY * 0.52), (0.5, 1.15, 1.5), None),
    )
    # Cut only the glass band — leave stone meeting timber jambs at bow tangents
    _cut_se_bow_opening(shell, SILL_H - 0.02, Y2 + 0.02, R_BOW - 0.02)

    # Face seals — same rocky shell; split around door + north bays so openings stay clear
    seal_h = Y2 - GROUND - 0.05
    # East pier SOUTH of door (toward bow) — always seal the void next to the bow
    z_door_s = DOOR_Z + DOOR_HALF + 0.12
    z_bow = Z1 - R_BOW + 0.2
    east_s_span = max(0.45, z_bow - z_door_s)
    east_s_mid = z_door_s + east_s_span / 2
    east_pier_s = _cube(
        "olli_east_seal_s",
        (X1 + 0.1, -east_s_mid, GROUND + seal_h / 2),
        (0.34, east_s_span, seal_h),
        stone_m,
    )
    # East pier between door and north bay
    z_door_n = DOOR_Z - DOOR_HALF - 0.12
    z_bay_s = LEFT_Z + 0.7
    east_m_span = max(0.25, z_door_n - z_bay_s)
    east_m_mid = z_bay_s + east_m_span / 2
    east_pier_m = _cube(
        "olli_east_seal_m",
        (X1 + 0.1, -east_m_mid, GROUND + seal_h / 2),
        (0.34, east_m_span, seal_h),
        stone_m,
    )
    # East pier north of bay
    z_bay_n = LEFT_Z - 0.7
    z_north = Z0 + 0.12
    east_n_span = max(0.25, z_bay_n - z_north)
    east_n_mid = z_north + east_n_span / 2
    east_pier_n = _cube(
        "olli_east_seal_n",
        (X1 + 0.1, -east_n_mid, GROUND + seal_h / 2),
        (0.34, east_n_span, seal_h),
        stone_m,
    )

    south_span = max(0.8, (X1 - R_BOW + 0.08) - (X0 + 0.12))
    south_mid = (X0 + 0.12 + X1 - R_BOW + 0.08) / 2
    south_pier = _cube("olli_south_seal", (south_mid, -(Z1 + 0.08), GROUND + seal_h / 2), (south_span, 0.3, seal_h), stone_m)
    north_span = max(0.8, X1 - X0 - 0.4)
    north_pier = _cube(
        "olli_north_seal",
        ((X0 + X1) / 2, -(Z0 - 0.08), GROUND + seal_h / 2),
        (north_span, 0.26, seal_h),
        stone_m,
    )
    # Stone returns at bow tangents — blend glass corner into N/S/E facades
    east_return = _cube(
        "olli_bow_east_return",
        (X1 + 0.05, -(Z1 - R_BOW + 0.05), GROUND + seal_h / 2),
        (0.28, 0.42, seal_h),
        stone_m,
    )
    south_return = _cube(
        "olli_bow_south_return",
        (X1 - R_BOW + 0.05, -(Z1 + 0.05), GROUND + seal_h / 2),
        (0.42, 0.28, seal_h),
        stone_m,
    )

    # Chimney — same rocky stone, full height past eaves
    chim = _cube(
        "olli_chim_stone",
        (X0 + 0.7, -(Z0 + 1.1), (GROUND + RIDGE_H) / 2),
        (1.0, 1.15, RIDGE_H - GROUND + 0.6),
        stone_m,
    )

    _bend_mesh(shell, amount=0.04, seed=11)
    _bevel(shell, width=0.018, segments=2, angle=35)
    seal_parts = [shell, south_pier, north_pier, east_return, south_return, chim]
    for part in (east_pier_s, east_pier_m, east_pier_n):
        if part is not None:
            seal_parts.append(part)
    stone = _join(seal_parts, "bay_ollivanders__stone", stone_m)
    _reuv_stone(stone)
    return stone


# ── Half-timber upper floors ────────────────────────────────────────────────


def _attic_under_roof(timber_m, plaster_m):
    """East: full white half-timber wall + 2 windows. N/S: knee walls; eaves mid-attic."""
    y0 = Y2 + 0.02
    ox = JETTY
    mid_z = (Z0 + Z1) / 2
    mid_x = (X0 + X1) / 2
    face_x = X1 + ox * 0.95
    face_s = Z1 + ox * 0.85
    face_n = Z0 - ox * 0.5
    h_east = ATTIC_TOP - y0
    h_side = EAVES_NS - y0

    # East street face — cream plaster rectangle (NOT roof). Twin windows sit here.
    east = _cube(
        "olli_attic_east",
        (face_x, -mid_z, y0 + h_east / 2),
        (0.22, (Z1 - Z0) + ox * 0.55, h_east),
        plaster_m,
    )
    # Small peak fill above plate into ridge (still plaster, not slate)
    peak_h = RIDGE_H - ATTIC_TOP
    if peak_h > 0.2:
        ebm = bmesh.new()
        half = (Z1 - Z0) * 0.48 + ox * 0.1
        ebm.verts.new((face_x - 0.05, -(mid_z - half), ATTIC_TOP))
        ebm.verts.new((face_x + 0.12, -(mid_z - half), ATTIC_TOP))
        ebm.verts.new((face_x + 0.12, -(mid_z + half), ATTIC_TOP))
        ebm.verts.new((face_x - 0.05, -(mid_z + half), ATTIC_TOP))
        ebm.verts.new((face_x - 0.05, -mid_z, RIDGE_H - 0.05))
        ebm.verts.new((face_x + 0.12, -mid_z, RIDGE_H - 0.1))
        ev = list(ebm.verts)
        ebm.faces.new((ev[0], ev[1], ev[5], ev[4]))
        ebm.faces.new((ev[3], ev[4], ev[5], ev[2]))
        ebm.faces.new((ev[0], ev[4], ev[3]))
        ebm.faces.new((ev[1], ev[2], ev[5]))
        bmesh.ops.solidify(ebm, geom=list(ebm.faces), thickness=0.05)
        east_peak = _obj_from_bm("olli_attic_east_peak", ebm, plaster_m)
    else:
        east_peak = None

    # N/S knee walls — only up to mid-attic eaves (roof takes the rest)
    south = _cube(
        "olli_attic_south",
        (mid_x, -face_s, y0 + h_side / 2),
        ((X1 - X0) + ox * 1.1, 0.16, h_side),
        plaster_m,
    )
    north = _cube(
        "olli_attic_north",
        (mid_x, -face_n, y0 + h_side / 2),
        ((X1 - X0) + ox * 0.95, 0.16, h_side),
        plaster_m,
    )
    # West end under roof
    west = _cube(
        "olli_attic_west",
        (X0 - ox * 0.1, -mid_z, y0 + h_side / 2),
        (0.2, (Z1 - Z0) * 0.9, h_side),
        plaster_m,
    )

    plaster_parts = [east, south, north, west]
    if east_peak:
        plaster_parts.append(east_peak)
    plaster = _join(plaster_parts, "olli_attic_plaster", plaster_m)

    tbm = bmesh.new()
    # Jetty plate + corbels
    _add_box_bm(tbm, X1 + ox * 0.5, -mid_z, y0 - 0.02, 0.22, (Z1 - Z0) * 0.95, 0.14)
    for i in range(10):
        z = Z0 + 0.3 + i * ((Z1 - Z0 - 0.6) / 9)
        _add_box_bm(tbm, X1 + ox * 0.35, -z, y0 - 0.16, 0.36, 0.14, 0.26)
    _add_box_bm(tbm, mid_x, -(Z1 + ox * 0.4), y0 - 0.02, (X1 - X0) * 0.92, 0.18, 0.12)
    for i in range(9):
        x = X0 + 0.5 + i * ((X1 - X0 - 1.0) / 8)
        _add_box_bm(tbm, x, -(Z1 + ox * 0.3), y0 - 0.16, 0.14, 0.32, 0.24)

    # East Tudor timber on the white wall
    n_posts = 7
    for i in range(n_posts):
        z = Z0 + 0.35 + i * ((Z1 - Z0 - 0.7) / max(1, n_posts - 1))
        tw = 0.14 if i in (0, n_posts - 1, n_posts // 2) else 0.1
        _add_box_bm(tbm, face_x + 0.08, -z, y0 + h_east / 2, 0.12, tw, h_east - 0.1)
    for frac in (0.08, 0.5, 0.92):
        _add_box_bm(tbm, face_x + 0.08, -mid_z, y0 + h_east * frac, 0.11, (Z1 - Z0) * 0.88, 0.11)

    # South knee-wall timber
    n_s = 6
    for i in range(n_s):
        x = X0 + 0.5 + i * ((X1 - X0 - 1.0) / max(1, n_s - 1))
        _add_box_bm(tbm, x, -(face_s + 0.05), y0 + h_side / 2, 0.11, 0.11, h_side - 0.1)
    _add_box_bm(tbm, mid_x, -(face_s + 0.05), y0 + h_side * 0.5, (X1 - X0) * 0.88, 0.1, 0.1)

    timber = _obj_from_bm("olli_attic_timber", tbm, timber_m)
    _bevel(timber, width=0.012, segments=2)
    _bend_mesh(plaster, amount=0.025, seed=5)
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
    # Timber frame: sill/head flush to corner radius + dense mullions
    _arc_panels(tbm, face_r + 0.03, y0 - 0.03, y0 + 0.1, ang0, ang1, cols * 3, 0.16)
    _arc_panels(tbm, face_r + 0.03, y1 - 0.1, y1 + 0.03, ang0, ang1, cols * 3, 0.16)
    # Corner jamb posts lock bow to east/south stone tangents
    for ang in (ang0, ang1):
        fx, fz = _corner_point(face_r + 0.02, ang)
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.22, 0.1, (y1 - y0) + 0.08, yaw=-ang
        )
    for r in range(1, rows):
        yy = y0 + (y1 - y0) * (r / rows)
        _arc_panels(tbm, face_r + 0.06, yy - 0.022, yy + 0.022, ang0, ang1, cols * 3, 0.09)
    for i in range(cols + 1):
        ang = ang0 + (ang1 - ang0) * (i / cols)
        fx, fz = _corner_point(face_r + 0.07, ang)
        thick = 0.09 if i in (0, cols) else 0.045
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.2, thick, (y1 - y0) - 0.02, yaw=-ang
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
    """Two-tier SE bow — glass is the corner wall; dark wood skirt; continuous fascia."""
    box_m = _mat("bay_ollivanders_boxes", (0.72, 0.55, 0.32), 0.8)
    lo_t, lo_g, lo_boxes = _bow_tier(
        "olli_bow_lo",
        R_BOW,
        SILL_H,
        FASCIA_Y0 - 0.02,
        cols=11,
        rows=8,
        timber_m=timber_m,
        glass_m=glass_m,
        box_m=box_m,
    )
    hi_t, hi_g, hi_boxes = _bow_tier(
        "olli_bow_hi",
        R_BOW,
        FASCIA_Y1 + 0.04,
        Y2 - 0.12,
        cols=10,
        rows=7,
        timber_m=timber_m,
        glass_m=glass_m,
        box_m=box_m,
    )
    # Dark wood skirt under glass (ref: paneled timber base, not stone)
    sbm = bmesh.new()
    _arc_panels(sbm, R_BOW + 0.04, GROUND, SILL_H - 0.02, BOW_ANG0, BOW_ANG1, 24, 0.38)
    for i in range(8):
        ang = BOW_ANG0 + (BOW_ANG1 - BOW_ANG0) * ((i + 0.5) / 8)
        fx, fz = _corner_point(R_BOW + 0.06, ang)
        _add_oriented_box_bm(sbm, fx, -fz, SILL_H * 0.5, 0.06, 0.08, SILL_H - 0.08, yaw=-ang)
    # Skirt returns onto east + south facades (blend bow into walls)
    _add_box_bm(sbm, X1 + 0.12, -(Z1 - R_BOW - 0.35), SILL_H * 0.5, 0.4, 0.9, SILL_H)
    _add_box_bm(sbm, X1 - R_BOW - 0.35, -(Z1 + 0.12), SILL_H * 0.5, 0.9, 0.4, SILL_H)
    # Full-height timber jambs at bow tangents — close the white gap
    for ang in (BOW_ANG0, BOW_ANG1):
        fx, fz = _corner_point(R_BOW + 0.02, ang)
        _add_oriented_box_bm(
            sbm, fx, -fz, (GROUND + Y2) / 2, 0.28, 0.22, Y2 - GROUND - 0.1, yaw=-ang
        )
    skirt = _obj_from_bm("olli_bow_skirt", sbm, timber_m)

    # Continuous mid fascia around the bow (lettering band continues onto curve)
    fbm = bmesh.new()
    _arc_panels(fbm, R_BOW + 0.08, FASCIA_Y0, FASCIA_Y1, BOW_ANG0, BOW_ANG1, 26, 0.42)
    # East + south fascia returns — merge into street/south bands (no break)
    _add_box_bm(
        fbm,
        X1 + 0.35,
        -(Z1 - R_BOW - 0.55),
        (FASCIA_Y0 + FASCIA_Y1) / 2,
        0.6,
        1.3,
        FASCIA_Y1 - FASCIA_Y0 + 0.12,
    )
    _add_box_bm(
        fbm,
        X1 - R_BOW - 0.55,
        -(Z1 + 0.32),
        (FASCIA_Y0 + FASCIA_Y1) / 2,
        1.3,
        0.55,
        FASCIA_Y1 - FASCIA_Y0 + 0.12,
    )
    bow_fascia = _obj_from_bm("olli_bow_fascia", fbm, timber_m)
    _bevel(bow_fascia, width=0.015, segments=2)
    _bevel(skirt, width=0.012, segments=2)

    # Cap at top of bow flush with stone jetty
    hbm = bmesh.new()
    _arc_panels(hbm, R_BOW + 0.1, Y2 - 0.14, Y2 + 0.04, BOW_ANG0, BOW_ANG1, 18, 0.22)
    top_cap = _obj_from_bm("olli_bow_top", hbm, timber_m)
    # Thin slate brow at jetty line
    sbm2 = bmesh.new()
    _arc_panels(sbm2, R_BOW + 0.14, Y2 + 0.02, Y2 + 0.12, BOW_ANG0, BOW_ANG1, 16, 0.16)
    slate = _obj_from_bm("olli_bow_slate", sbm2, slate_m)

    timber = _join([lo_t, hi_t, skirt, bow_fascia, top_cap], "olli_bow_timber", timber_m)
    glass = _join([lo_g, hi_g], "olli_bow_glass", glass_m)
    box_parts = [b for b in (lo_boxes, hi_boxes) if b is not None]
    boxes = _join(box_parts, "olli_bow_boxes", box_m) if box_parts else None
    return timber, glass, slate, boxes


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
    hbm = bmesh.new()
    _add_box_bm(hbm, X1 + 0.48, -LEFT_Z, y1 + 0.16, 0.8, half * 2.4, 0.09)
    for i in range(5):
        _add_box_bm(hbm, X1 + 0.4 + i * 0.08, -LEFT_Z, y1 + 0.22 + i * 0.045, 0.4, half * 2.2, 0.032)
    hood = _obj_from_bm("olli_left_bay_hood", hbm, slate_m)
    return timber, glass, hood


def _oriel(name, x, z, y_c, timber_m, glass_m, slate_m, w=0.7, h=0.85, depth=0.45, cols=3, rows=3, peaked=False):
    """Multi-pane wooden oriel with shingled eyebrow (mid floor / attic)."""
    tbm = bmesh.new()
    _add_box_bm(tbm, x + depth * 0.35, -z, y_c, depth + 0.18, w + 0.12, h + 0.14)
    front = x + depth * 0.85
    for i in range(cols + 1):
        fz = z - w * 0.45 + i * (w * 0.9 / max(1, cols))
        _add_box_bm(tbm, front, -fz, y_c, 0.06, 0.055, h * 0.94)
    for r in range(rows + 1):
        yy = y_c - h * 0.45 + r * (h * 0.9 / max(1, rows))
        _add_box_bm(tbm, front, -z, yy, 0.06, w * 0.95, 0.055)
    _add_box_bm(tbm, front, -z, y_c - h * 0.52, 0.1, w * 1.05, 0.1)
    _add_box_bm(tbm, front, -z, y_c + h * 0.52, 0.1, w * 1.05, 0.1)
    timber = _obj_from_bm(f"{name}_t", tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    gbm = bmesh.new()
    for c in range(cols):
        fz = z - w * 0.38 + c * (w * 0.76 / max(1, cols - 1 if cols > 1 else 1))
        for r in range(rows):
            py = y_c - h * 0.35 + r * (h * 0.7 / max(1, rows - 1 if rows > 1 else 1))
            _add_box_bm(gbm, front + 0.035, -fz, py, 0.04, w * 0.2, h * 0.2)
    glass = _obj_from_bm(f"{name}_g", gbm, glass_m)
    hbm = bmesh.new()
    if peaked:
        # Peaked gable hood (ref mid-floor window)
        dw, dd = w * 0.7, depth * 0.7
        base = y_c + h * 0.48
        tip = y_c + h * 0.95
        hbm.verts.new((x + 0.05, -(z - dw), base))
        hbm.verts.new((x + depth + 0.15, -(z - dw), base))
        hbm.verts.new((x + depth + 0.15, -(z + dw), base))
        hbm.verts.new((x + 0.05, -(z + dw), base))
        hbm.verts.new((x + depth * 0.55, -(z - dw * 0.1), tip))
        hbm.verts.new((x + depth * 0.55, -(z + dw * 0.1), tip - 0.08))
        vs = list(hbm.verts)
        hbm.faces.new((vs[0], vs[1], vs[4]))
        hbm.faces.new((vs[3], vs[5], vs[2]))
        hbm.faces.new((vs[0], vs[4], vs[5], vs[3]))
        hbm.faces.new((vs[1], vs[2], vs[5], vs[4]))
        bmesh.ops.solidify(hbm, geom=list(hbm.faces), thickness=0.06)
    else:
        _add_box_bm(hbm, x + depth * 0.4, -z, y_c + h * 0.58, depth * 1.1, w * 1.25, 0.07)
        for i in range(4):
            _add_box_bm(hbm, x + 0.2 + i * 0.1, -z, y_c + h * 0.64 + i * 0.04, 0.32, w * 1.15, 0.025)
    hood = _obj_from_bm(f"{name}_hood", hbm, slate_m)
    pegs = _cube(f"{name}_peg", (x + 0.14, -z, y_c - h * 0.58), (0.24, 0.1, 0.1), timber_m)
    timber = _join([timber, pegs], f"{name}_timber", timber_m)
    return timber, glass, hood


def _south_attic_windows(timber_m, glass_m, slate_m):
    """Windows on south attic knee wall (below mid-attic eaves)."""
    face_s = Z1 + JETTY * 0.85
    y_c = Y2 + (EAVES_NS - Y2) * 0.55
    tbm, gbm, hbm = bmesh.new(), bmesh.new(), bmesh.new()
    for x in (X0 + 2.6, X0 + 5.0, X0 + 7.2):
        w, hh, d = 0.72, 0.75, 0.38
        _add_box_bm(tbm, x, -(face_s + d * 0.2), y_c, w + 0.1, d, hh + 0.1)
        front = face_s + d * 0.55
        for c in range(4):
            xx = x - w * 0.4 + c * (w * 0.8 / 3)
            _add_box_bm(tbm, xx, -front, y_c, 0.05, 0.06, hh * 0.9)
        for r in range(3):
            yy = y_c - hh * 0.35 + r * (hh * 0.7 / 2)
            _add_box_bm(tbm, x, -front, yy, w * 0.88, 0.06, 0.05)
        for c in range(3):
            xx = x - w * 0.28 + c * (w * 0.28)
            for r in range(2):
                yy = y_c - hh * 0.22 + r * (hh * 0.35)
                _add_box_bm(gbm, xx, -(front + 0.03), yy, 0.18, 0.04, 0.18)
        _add_box_bm(hbm, x, -(face_s + d * 0.35), y_c + hh * 0.55, w * 1.15, 0.5, 0.08)
    timber = _obj_from_bm("olli_south_wins_t", tbm, timber_m)
    glass = _obj_from_bm("olli_south_wins_g", gbm, glass_m)
    hood = _obj_from_bm("olli_south_wins_h", hbm, slate_m)
    _bevel(timber, width=0.01, segments=2)
    return timber, glass, hood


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


def _safe_gold_text(body, loc, size, gold_m, rot=(math.pi / 2, 0.0, math.pi / 2)):
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
    curve = bpy.data.curves.new(name=f"olli_txt_{body[:8]}", type="FONT")
    curve.body = body
    curve.size = size
    curve.extrude = 0.012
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
    xs, ys, zs = [v.x for v in bb], [v.y for v in bb], [v.z for v in bb]
    ok = (
        max(xs) - min(xs) < 1.2
        and max(ys) - min(ys) < 4.5
        and max(zs) - min(zs) < 0.9
        and abs((min(zs) + max(zs)) / 2 - loc[2]) < 1.2
    )
    if not ok:
        bpy.data.objects.remove(mesh_ob, do_unlink=True)
        return None
    mesh_ob.data.materials.append(gold_m)
    _paint_white(mesh_ob)
    return mesh_ob


def _street_fascia(timber_m, gold_m):
    """Continuous mid fascia: north→east→bow→south (lettering band is part of it)."""
    y_c = (FASCIA_Y0 + FASCIA_Y1) / 2
    h = FASCIA_Y1 - FASCIA_Y0 + 0.12
    # East street band from north edge deep into bow tangent (continuous with bow fascia)
    z_south = Z1 - R_BOW + 0.55
    z_north = Z0 + 0.1
    span = z_south - z_north
    mid_z = (z_north + z_south) / 2
    east = _cube(
        "olli_street_fascia",
        (X1 + 0.4, -mid_z, y_c),
        (0.62, span, h),
        timber_m,
    )
    plaque = _cube(
        "olli_fascia_plaque",
        (X1 + 0.64, -((LEFT_Z + DOOR_Z) / 2), y_c),
        (0.1, abs(DOOR_Z - LEFT_Z) + 1.4, 0.5),
        timber_m,
    )
    # South facade continuation — full depth into bow
    x_west = X0 + 0.2
    x_east = X1 - R_BOW + 0.55
    south = _cube(
        "olli_south_fascia",
        ((x_west + x_east) / 2, -(Z1 + 0.35), y_c),
        (x_east - x_west, 0.55, h),
        timber_m,
    )
    timber = _join([east, plaque, south], "olli_fascia_timber", timber_m)
    _bevel(timber, width=0.018, segments=2)
    # Original-IP only — never OLLIVANDERS / SINCE 382 B.C.
    gold_objs = []
    t1 = _safe_gold_text(
        "MAKERS OF FINE WANDS",
        (X1 + 0.7, -((LEFT_Z + DOOR_Z) * 0.5), y_c),
        0.17,
        gold_m,
    )
    if t1:
        gold_objs.append(t1)
    else:
        gold_objs.append(
            _cube(
                "olli_gold_bar",
                (X1 + 0.68, -mid_z, y_c),
                (0.04, span * 0.45, 0.1),
                gold_m,
            )
        )
    gold = _join(gold_objs, "bay_ollivanders__gold", gold_m)
    return timber, gold


# ── Roof ────────────────────────────────────────────────────────────────────


def _main_roof(slate_m, timber_m, stone_m):
    """Roof pitches N/S from ridge to mid-attic eaves; east face stays white wall."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    # Stop short of east face so white attic wall stays visible (not covered by slate)
    x_w, x_e = X0 - 0.55, X1 + JETTY * 0.35
    z_n, z_s = Z0 - 0.55, Z1 + JETTY + 0.55
    eaves = EAVES_NS - 0.04
    ridge = RIDGE_H
    mid_z = (z_n + z_s) / 2
    bm = bmesh.new()
    # Ridge runs E–W; slopes face north/south — eaves at mid attic
    v = [
        bm.verts.new((x_w, -z_n, eaves)),
        bm.verts.new((x_e, -z_n, eaves + 0.04)),
        bm.verts.new((x_e, -z_s, eaves)),
        bm.verts.new((x_w, -z_s, eaves + 0.06)),
        bm.verts.new((x_w + 0.25, -mid_z, ridge)),
        bm.verts.new((x_e - 0.1, -mid_z, ridge - 0.1)),
    ]
    bm.faces.new((v[0], v[1], v[5], v[4]))  # north slope
    bm.faces.new((v[3], v[4], v[5], v[2]))  # south slope
    bm.faces.new((v[0], v[4], v[3]))  # west gable fill
    bm.faces.new((v[1], v[2], v[5]))  # east gable fill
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
    plates = _obj_from_bm("olli_roof_plates", sbm, slate_m)

    # Chimney pot only (body already in stone shell — same rocky texture)
    # South dormers come from _south_attic_windows (in the pitch, not a wall)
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
    eaves_board = _join([eaves_n, eaves_s], "olli_eaves", timber_m)
    _bevel(eaves_board, width=0.015, segments=2)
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
    moss = _join(
        [
            _cube(f"olli_moss_{i}", (x, -z, GROUND + y), (0.35, 0.4, 0.1), moss_m)
            for i, (x, z, y) in enumerate(
                (
                    (X1 + 0.08, LEFT_Z - 0.3, 0.12),
                    (CORNER_X + 0.5, CORNER_Z + 0.4, 0.1),
                    (CORNER_X + 0.35, CORNER_Z + 0.55, 0.1),
                    (X0 + 0.25, Z1 - 0.5, 1.2),
                )
            )
        ],
        "bay_ollivanders__moss",
        moss_m,
    )
    leaf = _cube("olli_leaf", (X1 + 0.2, -(LEFT_Z - 0.4), GROUND + 0.16), (0.26, 0.3, 0.16), leaf_m)
    leaf.name = "bay_ollivanders__leaf"
    bloom = _cube("olli_bloom", (X1 + 0.24, -(LEFT_Z - 0.28), GROUND + 0.24), (0.12, 0.12, 0.1), bloom_m)
    bloom.name = "bay_ollivanders__bloom"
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
    for i, (loc, scale) in enumerate(
        (
            ((X1 - THICK, -DOOR_Z, GROUND + DOOR_H / 2), (0.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.15)),
            ((X0 + THICK, -DOOR_Z, GROUND + DOOR_H / 2), (0.5, DOOR_HALF * 2 + 0.1, DOOR_H + 0.15)),
        )
    ):
        _boolean_diff(lining, _cube(f"olli_sage_cut_{i}", loc, scale, None))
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
    gold_m = _mat("bay_ollivanders_gold", (0.9, 0.72, 0.28), 0.3, 0.92)
    sage_m = _mat("bay_ollivanders_sage", (0.55, 0.48, 0.36), 0.9)
    plaster_m = _mat("bay_ollivanders_plaster", (0.9, 0.86, 0.76), 0.9)
    paint_m = _mat("bay_ollivanders_paint", (0.14, 0.09, 0.06), 0.65)

    # 1) Two-storey stone; SE corner open so glass is the wall
    stone = _stone_shell(stone_m)
    sage = _sage_lining(sage_m)
    bow_backer = _bow_interior_backer(sage_m)

    # 2) Attic: east white half-timber + 2 windows; N/S eaves mid-attic
    p3, t3 = _attic_under_roof(timber_m, plaster_m)

    # 3) Windows — bow SE; finished north ground bay; peaked mid oriel; attic twins
    bow_t, bow_g, bow_s, bow_boxes = _se_bow(timber_m, glass_m, wood_m, slate_m)
    left_t, left_g, left_hood = _left_ground_bay(timber_m, glass_m, slate_m)
    o2_t, o2_g, o2_h = _oriel(
        "olli_oriel2",
        X1 + 0.1,
        LEFT_Z,
        Y1 + STOREY * 0.52,
        timber_m,
        glass_m,
        slate_m,
        w=0.85,
        h=1.2,
        depth=0.48,
        cols=3,
        rows=3,
        peaked=True,
    )
    # East attic twin windows on the white wall
    o3a_t, o3a_g, o3a_h = _oriel(
        "olli_oriel3a",
        X1 + JETTY * 0.95,
        (Z0 + Z1) * 0.5 - 0.95,
        Y2 + ATTIC_H * 0.48,
        timber_m,
        glass_m,
        slate_m,
        w=0.75,
        h=0.9,
        depth=0.38,
        cols=3,
        rows=3,
    )
    o3b_t, o3b_g, o3b_h = _oriel(
        "olli_oriel3b",
        X1 + JETTY * 0.95,
        (Z0 + Z1) * 0.5 + 0.95,
        Y2 + ATTIC_H * 0.48,
        timber_m,
        glass_m,
        slate_m,
        w=0.75,
        h=0.9,
        depth=0.38,
        cols=3,
        rows=3,
    )
    s_t, s_g, s_h = _south_attic_windows(timber_m, glass_m, slate_m)

    door_t, door_g, stoop = _door(timber_m, glass_m, stone_m)
    fascia_t, gold = _street_fascia(timber_m, gold_m)
    floors, gallery = _floors(wood_m, timber_m)
    roof, eaves = _main_roof(slate_m, timber_m, stone_m)
    iron, moss, leaf, bloom = _dress(iron_m, leaf_m, moss_m, bloom_m)

    plaster = p3
    plaster.name = "bay_ollivanders__plaster"
    timber = _join(
        [
            t3,
            bow_t,
            left_t,
            o2_t,
            o3a_t,
            o3b_t,
            s_t,
            door_t,
            fascia_t,
            gallery,
            eaves,
        ],
        "bay_ollivanders__timber",
        timber_m,
    )
    glass = _join([bow_g, left_g, o2_g, o3a_g, o3b_g, s_g, door_g], "bay_ollivanders__glass", glass_m)
    slate = _join(
        [roof, bow_s, left_hood, o2_h, o3a_h, o3b_h, s_h],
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
