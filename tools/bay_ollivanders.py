"""Ollivanders — HL-inspired mid-poly Blender shell (full rebuild).

Street east. Thin tall shop matching HL facade massing:
  • Floors 1–2: rocky stone; SE bow is the corner wall (wood base, continuous fascia)
  • Mid fascia wraps east→bow→south (IP-safe gold: MAKERS OF FINE WANDS only)
  • Attic: matching E/W plaster gables + 2 windows each; N/S eaves mid-attic; roof N/S

Footprint PLAN (−9..0 × 11.85..16.9 — deeper sides, slightly wider street). Ground at 0.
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
# Deeper sides (X); street facade (Z) wider for door↔north-window breathing room
X0, Z0, X1, Z1 = -9.0, 11.7, 0.0, 17.05
# Door between north bay and SE bow — leave stone on both sides
DOOR_Z = 14.55
DOOR_HALF = 0.48
DOOR_H = 2.45
# West rear door — southern end of west facade
WEST_DOOR_Z = Z1 - 1.35
WEST_DOOR_HALF = 0.38
WEST_DOOR_H = 2.2
# Three street storeys (HL facade)
Y1 = GROUND + STOREY          # ground → mid fascia
Y2 = GROUND + 2 * STOREY      # stone top / jetty plate (end of floors 1–2)
# Attic: matching E/W plaster gables; N/S roof eaves cut mid-attic
JETTY = 0.42
ATTIC_H = 2.65                # attic wall height under the gable
EAVES_NS = Y2 + ATTIC_H * 0.52  # N/S eaves at mid attic (ref)
ATTIC_TOP = Y2 + ATTIC_H      # east wall plate / gable peak base
RIDGE_H = ATTIC_TOP + 1.55    # ridge above east wall top
Y3 = ATTIC_TOP
WALL_TOP = RIDGE_H
ATTIC_WALL_H = ATTIC_H
LEFT_Z = 12.35                # northern bay — more gap to door with wider facade
CORNER_X, CORNER_Z = X1, Z1   # building SE corner of the footprint
# Bow center inset, then nudged OUT a little so the curve expands past the
# natural corner (more interior shop space) while stone still meets the glass.
R_BOW = 1.20
BOW_OUT = 0.38                # how far glass stands proud of the flat wall planes
BOW_CX = X1 - R_BOW + BOW_OUT
BOW_CZ = Z1 - R_BOW + BOW_OUT
BOW_ANG0, BOW_ANG1 = 0.0, math.pi / 2
# Jetty/attic SE bow — rounds the jetted corner (past stone), same family as mid bow
R_JETTY_BOW = 1.25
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


def _jetty_bow_center():
    """Center/radius for jetted SE corner — same center as mid bow, radius to attic faces.

    Keeps the round stack (ground→mid→jetty→attic) on one visual axis instead of a
    new square corner inset past the stone bow.
    """
    face_e, _face_w, face_s, _face_n = _attic_faces()
    # Meet both jetted faces; slight average so E/S tangents stay close
    r_e = face_e - BOW_CX
    r_s = face_s - BOW_CZ
    r = max(R_JETTY_BOW, (r_e + r_s) * 0.5)
    return BOW_CX, BOW_CZ, r


def _jetty_corner_point(radius, ang, cook=0.0):
    cx, cz, _ = _jetty_bow_center()
    return cx + (radius + cook) * math.cos(ang), cz + (radius + cook) * math.sin(ang)


def _quarter_cyl_shell(bm, cx, cz, r_out, r_in, y0, y1, segs=28):
    """Smooth SE quarter-cylinder wall (outer/inner radii) in Blender coords."""
    ang0, ang1 = BOW_ANG0, BOW_ANG1
    rings_out = []
    rings_in = []
    for i in range(segs + 1):
        a = ang0 + (ang1 - ang0) * (i / segs)
        c, s = math.cos(a), math.sin(a)
        rings_out.append((cx + r_out * c, -(cz + r_out * s)))
        rings_in.append((cx + r_in * c, -(cz + r_in * s)))
    # Bottom and top verts for outer + inner
    vo_lo, vo_hi, vi_lo, vi_hi = [], [], [], []
    for x, y in rings_out:
        vo_lo.append(bm.verts.new((x, y, y0)))
        vo_hi.append(bm.verts.new((x, y, y1)))
    for x, y in rings_in:
        vi_lo.append(bm.verts.new((x, y, y0)))
        vi_hi.append(bm.verts.new((x, y, y1)))
    bm.verts.ensure_lookup_table()
    for i in range(segs):
        # Outer face
        bm.faces.new((vo_lo[i], vo_lo[i + 1], vo_hi[i + 1], vo_hi[i]))
        # Inner face (reverse winding)
        bm.faces.new((vi_lo[i + 1], vi_lo[i], vi_hi[i], vi_hi[i + 1]))
        # Top / bottom caps
        bm.faces.new((vo_hi[i], vo_hi[i + 1], vi_hi[i + 1], vi_hi[i]))
        bm.faces.new((vo_lo[i + 1], vo_lo[i], vi_lo[i], vi_lo[i + 1]))
    # End caps at ang0 (east tangent) and ang1 (south tangent)
    bm.faces.new((vo_lo[0], vo_hi[0], vi_hi[0], vi_lo[0]))
    bm.faces.new((vo_lo[-1], vi_lo[-1], vi_hi[-1], vo_hi[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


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


def _add_yz_beam(bm, cx, cy, cz, length, depth, thick, angle):
    """Beam in the plan-Y (Blender −Z) × height plane — E/W gable diagonals.

    `angle` = atan2(d_height, d_plan_z) with plan_z increasing south; Blender Y = −plan_z.
    Local cube is long on Z; rotated about X so +Z maps toward (0, −sin, cos) in (Y, height).
    """
    geom = bmesh.ops.create_cube(bm, size=1.0)
    rot = mathutils.Euler((angle, 0.0, 0.0), "XYZ").to_matrix()
    for v in geom["verts"]:
        v.co.x *= depth
        v.co.y *= thick
        v.co.z *= length
        v.co = rot @ v.co
        v.co += Vector((cx, cy, cz))


def _arc_panels(bm, radius, y0, y1, ang0, ang1, segs, thickness, depth_out=0.0, point_fn=None):
    pt = point_fn or _corner_point
    for i in range(segs):
        a0 = ang0 + (ang1 - ang0) * (i / segs)
        a1 = ang0 + (ang1 - ang0) * ((i + 1) / segs)
        ax, az = pt(radius + depth_out, a0)
        bx, bz = pt(radius + depth_out, a1)
        mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
        pw = math.hypot(bx - ax, bz - az) + 0.04
        yaw = math.atan2(-(bz - az), bx - ax)
        _add_oriented_box_bm(bm, mx, -mz, (y0 + y1) / 2, pw, thickness, (y1 - y0), yaw=yaw)


def _whimsy_offset(x, y, z, amount, seed):
    """Shared HL lean: differential tip + twist so corners/windows aren't parallel."""
    h = min(1.0, max(0.0, (z - GROUND) / max(WALL_TOP, 0.1)))
    hh = h * h
    cx, cy = (X0 + X1) / 2, -((Z0 + Z1) / 2)
    dx, dy = x - cx, y - cy
    # Global tip toward SE + per-facade shear so opposite corners disagree
    tip_x = amount * (1.6 * hh + 1.1 * hh * math.sin((y - cy) * 0.32 + seed * 0.2))
    tip_y = -amount * (1.1 * h + 0.9 * hh * math.sin((x - cx) * 0.28 + seed * 0.5))
    # Stronger twist with height — wall edges fan (not plumb-parallel)
    theta = amount * 1.15 * h
    c, s = math.cos(theta), math.sin(theta)
    rx = dx * c - dy * s - dx
    ry = dx * s + dy * c - dy
    # Window / brace micro-waves (same formula everywhere → joins stay sealed)
    wave_x = amount * 0.55 * h * math.sin(y * 0.58 + seed * 0.19)
    wave_y = amount * 0.55 * h * math.sin(x * 0.47 + seed * 0.73)
    sway = amount * 0.35 * hh * math.sin(x * 0.85 + y * 0.65 + seed)
    return tip_x + rx + wave_x + sway, tip_y + ry + wave_y - sway * 0.55


def _bend_mesh(ob, amount=0.12, seed=7):
    mesh = ob.data
    for v in mesh.vertices:
        ox, oy = _whimsy_offset(v.co.x, v.co.y, v.co.z, amount, seed)
        v.co.x += ox
        v.co.y += oy
    mesh.update()


def _whimsy_lean_parts(parts, amount=0.22, seed=19):
    """Apply the same whimsical lean to every shell part (keeps sealed corners)."""
    for ob in parts:
        if ob is None or ob.type != "MESH":
            continue
        _bend_mesh(ob, amount=amount, seed=seed)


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
    """Hollow stone shell for floors 1–2: outer walls only (no interior fill).

    East face sits on the building edge from NE corner post to the SE bow meet.
    """
    h = Y2 - GROUND
    # East wall stops at bow east tangent (Z = BOW_CZ); south at X = BOW_CX
    z_bow_meet = BOW_CZ
    x_bow_meet = BOW_CX
    wall_t = 0.36

    # East wall on the street edge — NE post → SE round bow (outer ≈ X1+0.22)
    east_z0, east_z1 = Z0 + 0.02, z_bow_meet - 0.08
    east = _cube(
        "olli_stone_east",
        (X1 + 0.06, -((east_z0 + east_z1) / 2), GROUND + h / 2),
        (0.32, east_z1 - east_z0, h),
        stone_m,
    )
    # South wall: stop short of bow meet; run under SW L-post
    south_x0, south_x1 = X0 + 0.02, x_bow_meet - 0.15
    south = _cube(
        "olli_stone_south",
        ((south_x0 + south_x1) / 2, -(Z1 + wall_t * 0.5 - 0.02), GROUND + h / 2),
        (south_x1 - south_x0, wall_t, h),
        stone_m,
    )
    # North/west tuck under L-posts (timber remains the outer corner)
    north = _cube(
        "olli_stone_north",
        ((X0 + X1) / 2, -(Z0 - wall_t * 0.5 + 0.02), GROUND + h / 2),
        (X1 - X0 - 0.12, wall_t, h),
        stone_m,
    )
    # West face flush with SW/NW L-post outer so the door isn't in a post alcove
    west = _cube(
        "olli_stone_west",
        (X0 - wall_t * 0.5 + 0.02, -((Z0 + Z1) / 2), GROUND + 0.06 + (h - 0.06) / 2),
        (wall_t, Z1 - Z0 - 0.12, h - 0.06),
        stone_m,
    )

    # Hollow — walls only (no solid stone core that read as a recessed east face)
    shell = _join([east, south, north, west], "olli_stone_shell", stone_m)
    _boolean_diff(
        shell,
        _cube(
            "olli_door_cut_e",
            (X1 + 0.12, -DOOR_Z, GROUND + DOOR_H / 2),
            (0.5, DOOR_HALF * 2 + 0.06, DOOR_H + 0.08),
            None,
        ),
    )
    # West door: cut opening then oversize timber fill (see _west_door)
    _boolean_diff(
        shell,
        _cube(
            "olli_door_cut_w",
            (X0 - 0.12, -WEST_DOOR_Z, GROUND + WEST_DOOR_H / 2),
            (0.5, WEST_DOOR_HALF * 2 + 0.04, WEST_DOOR_H + 0.04),
            None,
        ),
    )
    # Modest surface openings for north windows (not wall-destroying cavities)
    _boolean_diff(
        shell,
        _cube("olli_left_cut_lo", (X1 + 0.06, -LEFT_Z, GROUND + 1.45), (0.45, 1.15, 1.7), None),
    )
    _boolean_diff(
        shell,
        _cube("olli_left_cut_hi", (X1 + 0.06, -LEFT_Z, Y1 + STOREY * 0.52), (0.42, 0.95, 1.2), None),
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

    # Tiny pre-bend only; full HL whimsy applied once to all parts after join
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


def _attic_faces():
    """Attic jetty: clearly past the stone below — E/W/N/S symmetric."""
    ox = JETTY
    return (
        X1 + ox * 1.15,  # face_e  (match west)
        X0 - ox * 1.15,  # face_w
        Z1 + ox * 1.15,  # face_s
        Z0 - ox * 1.15,  # face_n
    )


def _roof_metrics():
    """Single roof plane: same slate continues past N/S and E/W walls.

    barge / over_ns = how far the SAME roof extends past the attic faces.
    Walls stay under this plane; nothing extra is extruded from the wall.
    """
    face_e, face_w, face_s, face_n = _attic_faces()
    barge = 0.85
    over_ns = 0.88
    eaves_h = EAVES_NS - 0.04
    ridge = RIDGE_H
    z_n, z_s = face_n - over_ns, face_s + over_ns
    mid_z = (z_n + z_s) * 0.5
    half = max(z_s - mid_z, 1e-4)

    def height_at(plan_z):
        frac = min(1.0, abs(plan_z - mid_z) / half)
        return ridge + (eaves_h - ridge) * frac

    return {
        "face_e": face_e,
        "face_w": face_w,
        "face_s": face_s,
        "face_n": face_n,
        "barge": barge,
        "over_ns": over_ns,
        "eaves_h": eaves_h,
        "ridge": ridge,
        "z_n": z_n,
        "z_s": z_s,
        "mid_z": mid_z,
        "height_at": height_at,
    }


def _attic_gable_wall(face_x, mid_z, z_n, z_s, plaster_m, name, outward=+1.0):
    """House-shaped E/W gable under the roof — same treatment east and west."""
    rm = _roof_metrics()
    y0 = JETTY_Y1
    # Same flush face both sides — roof barge is what overhangs
    ox = 0.02 * outward
    x_out, x_in = face_x + ox, face_x - ox * 0.5
    # Clear well under the slate on both gables (no cream lip at barge)
    eave_h = rm["height_at"](z_n) - 0.2
    tip = rm["ridge"] - 0.38
    bm = bmesh.new()
    o = [
        bm.verts.new((x_out, -z_n, y0)),
        bm.verts.new((x_out, -z_s, y0)),
        bm.verts.new((x_out, -z_s, eave_h)),
        bm.verts.new((x_out, -mid_z, tip)),
        bm.verts.new((x_out, -z_n, eave_h)),
    ]
    i = [
        bm.verts.new((x_in, -z_n, y0)),
        bm.verts.new((x_in, -z_s, y0)),
        bm.verts.new((x_in, -z_s, eave_h)),
        bm.verts.new((x_in, -mid_z, tip - 0.04)),
        bm.verts.new((x_in, -z_n, eave_h)),
    ]
    bm.faces.new((o[0], o[1], o[2], o[3], o[4]))
    bm.faces.new((i[0], i[4], i[3], i[2], i[1]))
    for a, b in ((0, 1), (1, 2), (2, 3), (3, 4), (4, 0)):
        bm.faces.new((o[a], o[b], i[b], i[a]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj_from_bm(name, bm, plaster_m)


def _attic_under_roof(timber_m, plaster_m):
    """Attic jetty past the stone; E/W gables match (clean plaster + windows only)."""
    y0 = JETTY_Y1
    mid_z = (Z0 + Z1) / 2
    mid_x = (X0 + X1) / 2
    rm = _roof_metrics()
    face_e, face_w, face_s, face_n = rm["face_e"], rm["face_w"], rm["face_s"], rm["face_n"]
    z_n, z_s = face_n, face_s
    # Stop right at the roof underside (do not pierce the slate)
    wall_top = rm["height_at"](face_s) - 0.05
    h_side = wall_top - y0
    side_span = (face_e - face_w) + 0.02

    # Identical E/W gables — no timber stripes on either (west look)
    east = _attic_gable_wall(face_e, mid_z, z_n, z_s, plaster_m, "olli_attic_east", +1.0)
    west = _attic_gable_wall(face_w, mid_z, z_n, z_s, plaster_m, "olli_attic_west", -1.0)
    south = _cube(
        "olli_attic_south",
        (mid_x, -(face_s - 0.05), y0 + h_side / 2),
        (side_span, 0.12, h_side),
        plaster_m,
    )
    north = _cube(
        "olli_attic_north",
        (mid_x, -(face_n + 0.05), y0 + h_side / 2),
        (side_span, 0.12, h_side),
        plaster_m,
    )
    plaster = _join([east, west, south, north], "olli_attic_plaster", plaster_m)

    win_h = 0.95
    win_y = min(y0 + h_side * 0.5, wall_top - win_h * 0.55 - 0.1)
    # Vertical studs proud of the plaster (same lean/bump issue as the W bars)
    tbm = bmesh.new()
    post_h = max(0.5, h_side - 0.06)
    n_studs = 7
    for face_z, outward in ((face_s, +1.0), (face_n, -1.0)):
        # Extra north offset — lean tips attic studs into the plaster
        pad = 0.26 if outward < 0 else 0.18
        stud_z = face_z + outward * pad
        for i in range(n_studs):
            t = (i + 0.5) / n_studs
            x = face_w + 0.4 + t * (face_e - face_w - 0.8)
            _add_box_bm(tbm, x, -stud_z, y0 + post_h / 2, 0.11, 0.12, post_h)

    timber = _obj_from_bm("olli_attic_timber", tbm, timber_m)
    _bevel(timber, width=0.008, segments=2)
    return plaster, timber, win_y, win_h, face_e, face_w


# ── SE two-tier bow windows ─────────────────────────────────────────────────


def _bow_tier(name, radius, y0, y1, cols, rows, timber_m, glass_m, box_m=None):
    """Dense small-pane curved bow: timber mullions proud of thin glass cells."""
    ang0, ang1 = BOW_ANG0, BOW_ANG1
    tbm = bmesh.new()
    gbm = bmesh.new()
    bbm = bmesh.new()
    # Glass slightly inside; vertical timber sits proud so mullions read clearly
    glass_r = radius + 0.01
    mull_r = radius + 0.07
    cell_h = (y1 - y0 - 0.14) / rows
    # Thin continuous glow + per-cell panes (thin so they don't bury mullions)
    _arc_panels(gbm, glass_r, y0 + 0.06, y1 - 0.06, ang0, ang1, max(24, cols * 2), 0.06)
    for c in range(cols):
        a0 = ang0 + (ang1 - ang0) * (c / cols)
        a1 = ang0 + (ang1 - ang0) * ((c + 1) / cols)
        amid = (a0 + a1) * 0.5
        for r in range(rows):
            py0 = y0 + 0.08 + r * cell_h + 0.014
            py1 = y0 + 0.08 + (r + 1) * cell_h - 0.014
            fx, fz = _corner_point(glass_r + 0.01, amid)
            ax, az = _corner_point(glass_r + 0.01, a0)
            bx, bz = _corner_point(glass_r + 0.01, a1)
            pw = math.hypot(bx - ax, bz - az) * 0.72
            _add_oriented_box_bm(
                gbm, fx, -fz, (py0 + py1) / 2, pw, 0.05, (py1 - py0), yaw=-amid
            )
    # Timber: sill / head / rails
    _arc_panels(tbm, mull_r, y0 - 0.02, y0 + 0.1, ang0, ang1, cols * 3, 0.12)
    _arc_panels(tbm, mull_r, y1 - 0.1, y1 + 0.02, ang0, ang1, cols * 3, 0.12)
    for r in range(1, rows):
        yy = y0 + (y1 - y0) * (r / rows)
        _arc_panels(tbm, mull_r + 0.01, yy - 0.025, yy + 0.025, ang0, ang1, cols * 3, 0.07)
    # Fine vertical mullions between every pane
    for i in range(cols + 1):
        ang = ang0 + (ang1 - ang0) * (i / cols)
        fx, fz = _corner_point(mull_r, ang)
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.08, 0.045, (y1 - y0) - 0.04, yaw=-ang
        )
    # Chunkier structural vertical frames — must read vs fine muntins + glass glow
    n_posts = max(5, cols // 2 + 1)
    for i in range(n_posts):
        ang = ang0 + (ang1 - ang0) * (i / (n_posts - 1))
        fx, fz = _corner_point(mull_r + 0.08, ang)
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.22, 0.14, (y1 - y0) + 0.1, yaw=-ang
        )
    # Wand boxes behind glass — skip end columns
    if box_m is not None:
        for c in range(1, cols - 1):
            amid = ang0 + (ang1 - ang0) * ((c + 0.5) / cols)
            for r in range(rows):
                py = y0 + 0.1 + (y1 - y0 - 0.2) * ((r + 0.5) / rows)
                for k in range(2):
                    bx, bz = _corner_point(radius - 0.18 - k * 0.14, amid)
                    _add_box_bm(bbm, bx, -bz, py, 0.1, 0.14, 0.07)
    if y0 < Y1:
        _arc_panels(tbm, mull_r + 0.02, y0 - 0.16, y0 - 0.04, ang0, ang1, cols * 3, 0.1)

    timber = _obj_from_bm(f"{name}_timber", tbm, timber_m)
    _bevel(timber, width=0.006, segments=2, angle=30)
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
    # Hollow interior: skip wand boxes when wood_m is None
    box_m = _mat("bay_ollivanders_boxes", (0.72, 0.55, 0.32), 0.8) if wood_m else None
    # Hard stop under jetty fascia — bow never enters attic
    bow_top = JETTY_Y0 - 0.02
    # Lower bow larger so glass fills the round opening and meets E/S flats
    r_lo = R_BOW + 0.18
    lo_t, lo_g, lo_boxes = _bow_tier(
        "olli_bow_lo",
        r_lo,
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
    # Dark wood skirt — follow the larger lower bow so it fills the round
    sbm = bmesh.new()
    _arc_panels(sbm, r_lo + 0.02, GROUND, SILL_H - 0.02, BOW_ANG0, BOW_ANG1, 26, 0.42)
    for i in range(9):
        ang = BOW_ANG0 + (BOW_ANG1 - BOW_ANG0) * ((i + 0.5) / 9)
        fx, fz = _corner_point(r_lo + 0.04, ang)
        _add_oriented_box_bm(sbm, fx, -fz, SILL_H * 0.5, 0.05, 0.07, SILL_H - 0.1, yaw=-ang)
    # Dark backer inside the bow so gaps never flash white/sage
    _arc_panels(sbm, R_BOW - 0.22, GROUND + 0.05, bow_top - 0.05, BOW_ANG0, BOW_ANG1, 20, 0.22)
    # Slim timber jambs at E/S meets — bridge larger lower bow into the flats
    jamb_h = bow_top - GROUND + 0.08
    jamb_yc = (GROUND + bow_top) / 2
    _add_box_bm(
        sbm, X1 + BOW_OUT * 0.45, -(BOW_CZ - 0.04), jamb_yc,
        0.26, 0.32, jamb_h,
    )
    _add_box_bm(
        sbm, BOW_CX - 0.04, -(Z1 + BOW_OUT * 0.45), jamb_yc,
        0.32, 0.26, jamb_h,
    )
    skirt = _obj_from_bm("olli_bow_skirt", sbm, timber_m)

    # Mid fascia matches/exceeds lower bow outer width (skirt + mullion pride)
    fbm = bmesh.new()
    _arc_panels(
        fbm, r_lo + 0.22, FASCIA_Y0 - 0.04, FASCIA_Y1 + 0.04,
        BOW_ANG0 + 0.03, BOW_ANG1 - 0.03, 34, 0.7,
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


def _fascia_ring(timber_m, y0, y1, name_prefix, lean=True, east_letter=False):
    """Floor-separator strips: meet interior sides of corner posts, glued to stone.

    SE bow segment stays wider (handled separately in bow fascia).
    East lettering band optionally uses the full fascia height for the gold text.
    """
    y_c = (y0 + y1) / 2
    # Thin stripe glued to stone — stop at interior of corner posts (never over them)
    depth = 0.18 if lean else 0.5
    h = 0.34 if lean else (y1 - y0 + 0.1)
    # L-post arm ≈ 0.38 — keep clear of both arms' interior faces
    post_in = 0.55
    # Just outside stone geo (+ lean); less proud than corner-post outer arms
    pride = 0.2 if lean else depth * 0.55
    e_h = (y1 - y0 + 0.04) if east_letter else h
    e_yc = (y0 + y1) / 2
    e_depth = 0.24 if east_letter else depth
    e_pride = 0.16 if east_letter else pride
    east = _cube(
        f"{name_prefix}_east",
        (X1 + e_pride, -((Z0 + BOW_CZ) / 2), e_yc),
        (e_depth, BOW_CZ - Z0 - post_in, e_h),
        timber_m,
    )
    west = _cube(
        f"{name_prefix}_west",
        (X0 - pride, -((Z0 + Z1) / 2), y_c),
        (depth, Z1 - Z0 - post_in * 2, h),
        timber_m,
    )
    south_x0, south_x1 = X0 + post_in, BOW_CX - 0.25
    south = _cube(
        f"{name_prefix}_south",
        ((south_x0 + south_x1) / 2, -(Z1 + pride), y_c),
        (south_x1 - south_x0, depth, h),
        timber_m,
    )
    # North lean sinks timber into stone — extra pride so it stays glued outside
    n_pride = (pride + 0.12) if lean else pride
    north_x0, north_x1 = X0 + post_in, X1 - post_in
    north = _cube(
        f"{name_prefix}_north",
        ((north_x0 + north_x1) / 2, -(Z0 - n_pride), y_c),
        (north_x1 - north_x0, depth, h),
        timber_m,
    )
    return [east, west, south, north]


def _jetty_fascia(timber_m):
    """Lean timber jetty plate — square ring matching the square attic (hard SE corner)."""
    face_e, face_w, face_s, face_n = _attic_faces()
    y_c = (JETTY_Y0 + JETTY_Y1) / 2
    h = JETTY_Y1 - JETTY_Y0
    d = 0.18
    parts = [
        _cube(
            "olli_jetty_east",
            (face_e - d * 0.5, -((face_n + face_s) / 2), y_c),
            (d, face_s - face_n, h),
            timber_m,
        ),
        _cube(
            "olli_jetty_west",
            (face_w + d * 0.5, -((face_n + face_s) / 2), y_c),
            (d, face_s - face_n, h),
            timber_m,
        ),
        _cube(
            "olli_jetty_south",
            (((face_w + face_e) / 2), -(face_s - d * 0.5), y_c),
            (face_e - face_w, d, h),
            timber_m,
        ),
        _cube(
            "olli_jetty_north",
            (((face_w + face_e) / 2), -(face_n + d * 0.5), y_c),
            (face_e - face_w, d, h),
            timber_m,
        ),
    ]
    # No corbel stubs under the plate — they read as stray bars under overhangs
    timber = _join(parts, "olli_jetty_fascia", timber_m)
    _bevel(timber, width=0.012, segments=2)
    return timber


def _side_w_stripes(timber_m, face_z, name, x_lo=None, x_hi=None):
    """W braces: origins in fascia bars; sit a few mm outside the widest stone bump."""
    # Into the fascia bars (origins stay correct — bottom of top / into lower)
    y_lo = FASCIA_Y1 - 0.1
    y_hi = JETTY_Y0 + 0.1
    tbm = bmesh.new()
    if x_lo is None:
        x_lo = X0 + 0.3
    if x_hi is None:
        x_hi = BOW_CX - 0.3
    span = x_hi - x_lo
    pts = [
        (x_lo, y_lo),
        (x_lo + span / 3, y_hi),
        (x_lo + 2 * span / 3, y_lo),
        (x_hi, y_hi),
    ]
    mid_plan_z = (Z0 + Z1) / 2
    is_north = face_z < mid_plan_z
    # Thin bar outside stone. Lean amount 0.22 shears N/S faces hard — need large clearance
    # so mid-span bars never sink behind the widest post-lean stone.
    depth, thick = 0.11, 0.07
    clearance = 0.22 if is_north else 0.32
    if is_north:
        face_out = face_z - (depth * 0.5 + clearance)
    else:
        face_out = face_z + (depth * 0.5 + clearance)
    overlap = 0.08
    for i in range(3):
        x_a, y_a = pts[i]
        x_b, y_b = pts[i + 1]
        mid_x = (x_a + x_b) * 0.5
        mid_y = (y_a + y_b) * 0.5
        diag_len = math.hypot(x_b - x_a, y_b - y_a) + overlap
        ang = math.atan2(y_b - y_a, x_b - x_a)
        _add_xz_beam(tbm, mid_x, -face_out, mid_y, diag_len, depth, thick, ang)
    timber = _obj_from_bm(name, tbm, timber_m)
    for poly in timber.data.polygons:
        poly.use_smooth = False
    return timber


def _corner_posts(timber_m):
    """Slim L-posts at NE/NW/SW — same lean scale as the floor-separator stripes."""
    tbm = bmesh.new()
    h = Y2 - GROUND - 0.02
    yc = GROUND + h / 2
    arm = 0.38
    thick = 0.16

    def _l_post(ox, oz, sx, sz):
        _add_box_bm(tbm, ox + sx * arm * 0.32, -oz, yc, arm, thick, h)
        _add_box_bm(tbm, ox, -(oz + sz * arm * 0.32), yc, thick, arm, h)

    _l_post(X1 + 0.02, Z0 - 0.02, +1, -1)  # NE
    _l_post(X0 - 0.02, Z0 - 0.02, -1, -1)  # NW
    _l_post(X0 - 0.02, Z1 + 0.02, -1, +1)  # SW
    timber = _obj_from_bm("olli_corner_posts", tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    return timber


# ── Left bay + oriels ───────────────────────────────────────────────────────


def _left_ground_bay(timber_m, glass_m, slate_m):
    """Round east-facing ground window on the east wall surface at LEFT_Z (not corner)."""
    y0, y1 = SILL_H + 0.08, FASCIA_Y0 - 0.1
    r = 0.55
    # Center so the curve sits on the east wall outer (~X1+0.22)
    cx = X1 - r + 0.22
    cz = LEFT_Z
    ang0, ang1 = -0.9, 0.9
    cols, rows = 7, 6

    def _pt(radius, a):
        return cx + radius * math.cos(a), cz + radius * math.sin(a)

    tbm = bmesh.new()
    gbm = bmesh.new()
    glass_r = r + 0.01
    mull_r = r + 0.06
    cell_h = (y1 - y0 - 0.14) / rows
    _arc_panels(gbm, glass_r, y0 + 0.06, y1 - 0.06, ang0, ang1, max(18, cols * 2), 0.05, point_fn=_pt)
    for c in range(cols):
        a0 = ang0 + (ang1 - ang0) * (c / cols)
        a1 = ang0 + (ang1 - ang0) * ((c + 1) / cols)
        amid = (a0 + a1) * 0.5
        for rr in range(rows):
            py0 = y0 + 0.08 + rr * cell_h + 0.012
            py1 = y0 + 0.08 + (rr + 1) * cell_h - 0.012
            fx, fz = _pt(glass_r + 0.01, amid)
            ax, az = _pt(glass_r + 0.01, a0)
            bx, bz = _pt(glass_r + 0.01, a1)
            pw = math.hypot(bx - ax, bz - az) * 0.72
            _add_oriented_box_bm(
                gbm, fx, -fz, (py0 + py1) / 2, pw, 0.045, (py1 - py0), yaw=-amid
            )
    _arc_panels(tbm, mull_r, y0 - 0.02, y0 + 0.1, ang0, ang1, cols * 2, 0.11, point_fn=_pt)
    _arc_panels(tbm, mull_r, y1 - 0.1, y1 + 0.02, ang0, ang1, cols * 2, 0.11, point_fn=_pt)
    for rr in range(1, rows):
        yy = y0 + (y1 - y0) * (rr / rows)
        _arc_panels(tbm, mull_r + 0.01, yy - 0.022, yy + 0.022, ang0, ang1, cols * 2, 0.06, point_fn=_pt)
    for i in range(cols + 1):
        ang = ang0 + (ang1 - ang0) * (i / cols)
        fx, fz = _pt(mull_r, ang)
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.07, 0.04, (y1 - y0) - 0.04, yaw=-ang
        )
    n_posts = 5
    for i in range(n_posts):
        ang = ang0 + (ang1 - ang0) * (i / (n_posts - 1))
        fx, fz = _pt(mull_r + 0.06, ang)
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.16, 0.1, (y1 - y0) + 0.08, yaw=-ang
        )
    # Hand supporters under the round bay
    for sign in (-1, 1):
        _add_box_bm(tbm, X1 + 0.2, -(LEFT_Z + sign * 0.4), y0 - 0.2, 0.28, 0.1, 0.16)
        _add_box_bm(tbm, X1 + 0.12, -(LEFT_Z + sign * 0.4), y0 - 0.3, 0.18, 0.08, 0.1)
    timber = _obj_from_bm("olli_left_bay_timber", tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    glass = _obj_from_bm("olli_left_bay_glass", gbm, glass_m)
    hood = _cube("olli_left_bay_hood", (X1 - 4, -(Z0 - 3), -4), (0.04, 0.04, 0.04), slate_m)
    return timber, glass, hood


def _oriel(
    name,
    x,
    z,
    y_c,
    timber_m,
    glass_m,
    slate_m,
    w=0.7,
    h=0.85,
    depth=0.45,
    cols=3,
    rows=3,
    peaked=False,
    outward=1.0,
    hooded=False,
):
    """Multi-pane wooden oriel. outward=+1 east / −1 west.
    hooded: on the wall surface + little peaked roof + hand-supporter corbels (ref)."""
    tbm = bmesh.new()
    # Stay on the wall surface (do not sink the east facade)
    wall_x = x
    d = abs(depth) * outward
    # Side returns into the wall (open front for glass)
    for sign in (-1, 1):
        _add_box_bm(
            tbm,
            wall_x + d * 0.35,
            -(z + sign * w * 0.52),
            y_c,
            abs(depth) * 0.75,
            0.1,
            h + 0.12,
        )
    front = wall_x + d * 0.78
    for i in range(cols + 1):
        fz = z - w * 0.45 + i * (w * 0.9 / max(1, cols))
        _add_box_bm(tbm, front, -fz, y_c, 0.07, 0.055, h * 0.94)
    for r in range(rows + 1):
        yy = y_c - h * 0.45 + r * (h * 0.9 / max(1, rows))
        _add_box_bm(tbm, front, -z, yy, 0.07, w * 0.95, 0.055)
    _add_box_bm(tbm, front, -z, y_c - h * 0.52, 0.1, w * 1.05, 0.1)
    _add_box_bm(tbm, front, -z, y_c + h * 0.52, 0.1, w * 1.05, 0.1)
    # Little hand supporters (corbels) under the sill — ref photo
    if hooded:
        for sign in (-1, 1):
            _add_box_bm(
                tbm,
                wall_x + 0.2 * outward,
                -(z + sign * w * 0.38),
                y_c - h * 0.58,
                0.32,
                0.1,
                0.16,
            )
            # Triangular-ish second step of the bracket
            _add_box_bm(
                tbm,
                wall_x + 0.12 * outward,
                -(z + sign * w * 0.38),
                y_c - h * 0.68,
                0.2,
                0.08,
                0.1,
            )
    timber = _obj_from_bm(f"{name}_t", tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    gbm = bmesh.new()
    _add_box_bm(gbm, front + 0.01 * outward, -z, y_c, 0.04, w * 0.86, h * 0.86)
    for c in range(cols):
        fz = z - w * 0.38 + c * (w * 0.76 / max(1, cols - 1 if cols > 1 else 1))
        for r in range(rows):
            py = y_c - h * 0.35 + r * (h * 0.7 / max(1, rows - 1 if rows > 1 else 1))
            _add_box_bm(gbm, front + 0.04 * outward, -fz, py, 0.05, w * 0.22, h * 0.22)
    glass = _obj_from_bm(f"{name}_g", gbm, glass_m)

    hbm = bmesh.new()
    ad = abs(depth)
    if hooded:
        # Little peaked timber roof (ref): clear overhang + taller peak
        tip_x = wall_x + (ad * 1.05 + 0.28) * outward
        base_x = wall_x - 0.04 * outward
        y_base = y_c + h * 0.52
        y_tip = y_base + 0.38
        half = w * 0.62
        fl = hbm.verts.new((base_x, -(z - half), y_base))
        fr = hbm.verts.new((base_x, -(z + half), y_base))
        bl = hbm.verts.new((tip_x, -(z - half), y_base + 0.04))
        br = hbm.verts.new((tip_x, -(z + half), y_base + 0.04))
        ft = hbm.verts.new((base_x + 0.05 * outward, -z, y_tip))
        bt = hbm.verts.new((tip_x, -z, y_tip - 0.04))
        hbm.faces.new((fl, ft, bt, bl) if outward > 0 else (fl, bl, bt, ft))
        hbm.faces.new((fr, br, bt, ft) if outward > 0 else (fr, ft, bt, br))
        hbm.faces.new((fl, fr, br, bl) if outward > 0 else (fl, bl, br, fr))
        hbm.faces.new((fl, fr, ft) if outward > 0 else (fl, ft, fr))
        bmesh.ops.recalc_face_normals(hbm, faces=hbm.faces)
        # Thick timber planks so the little roof reads solid
        _add_box_bm(hbm, wall_x + 0.22 * outward, -z, y_base + 0.06, 0.45, w * 1.15, 0.08)
    elif peaked:
        _add_box_bm(hbm, wall_x + d * 0.5, -z, y_c + h * 0.55, ad * 0.9, w * 1.05, 0.08)
    else:
        _add_box_bm(hbm, wall_x + d * 0.45, -z, y_c + h * 0.55, ad * 0.85, w * 1.0, 0.07)
    hood = _obj_from_bm(f"{name}_hood", hbm, timber_m)
    if abs(depth) >= 0.2 and not hooded:
        pegs = _cube(
            f"{name}_peg", (wall_x + 0.14 * outward, -z, y_c - h * 0.58), (0.24, 0.1, 0.1), timber_m
        )
        timber = _join([timber, pegs], f"{name}_timber", timber_m)
    else:
        timber.name = f"{name}_timber"
    return timber, glass, hood


def _roof_dormers(timber_m, glass_m, slate_m, plaster_m=None, side="south"):
    """Mini attic dormers sitting on the main roof slope (follow the slate)."""
    mid_z = (Z0 + Z1) / 2
    rm = _roof_metrics()
    # Higher on the slope = less "coming forward" off the eaves
    t = 0.48
    if side == "south":
        z_on_roof = mid_z + (rm["face_s"] - mid_z) * (1.0 - t) * 0.82
        front_dir = 1.0
    else:
        z_on_roof = mid_z + (rm["face_n"] - mid_z) * (1.0 - t) * 0.82
        front_dir = -1.0
    tbm, gbm = bmesh.new(), bmesh.new()
    fronts = []
    roofs = []
    face_m = plaster_m or timber_m
    tag = "s" if side == "south" else "n"
    barge = 0.16  # modest cover past front wall (no flying porch)
    for x in (X0 + 2.8, X0 + 6.6):
        half_w = 0.52
        depth = 1.05  # short body so it sits on the slope
        wall_h = 0.88
        peak_h = 0.62
        front_z = z_on_roof + front_dir * depth * 0.48
        back_z = z_on_roof - front_dir * depth * 0.48
        roof_front_z = front_z + front_dir * barge
        # Floors follow the roof: south front is lower than the back
        y_front0 = rm["height_at"](front_z) + 0.03
        y_back0 = rm["height_at"](back_z) + 0.03
        y0 = y_front0
        y_eave = y0 + wall_h
        y_tip = y_eave + peak_h
        # Keep front peak clearly above the main roof at front_z
        y_tip = max(y_tip, rm["height_at"](front_z) + peak_h + 0.08)
        y_eave = max(y_eave, rm["height_at"](front_z) + 0.08)
        # Back of little roof lands on the main slate
        y_back_eave = rm["height_at"](back_z) + 0.01
        y_back_ridge = rm["height_at"](back_z) + 0.04
        # Front eaves at wall plate — roof fully covers the wall top from above
        y_front_eave = y_eave + 0.02

        # House front standing on the roof at front_z
        fbm = bmesh.new()
        inset = 0.08 * front_dir
        o = [
            fbm.verts.new((x - half_w, -front_z, y_front0)),
            fbm.verts.new((x + half_w, -front_z, y_front0)),
            fbm.verts.new((x + half_w, -front_z, y_eave)),
            fbm.verts.new((x, -front_z, y_tip)),
            fbm.verts.new((x - half_w, -front_z, y_eave)),
        ]
        i = [
            fbm.verts.new((x - half_w, -(front_z - inset), y_front0)),
            fbm.verts.new((x + half_w, -(front_z - inset), y_front0)),
            fbm.verts.new((x + half_w, -(front_z - inset), y_eave)),
            fbm.verts.new((x, -(front_z - inset), y_tip - 0.02)),
            fbm.verts.new((x - half_w, -(front_z - inset), y_eave)),
        ]
        fbm.faces.new((o[0], o[1], o[2], o[3], o[4]))
        fbm.faces.new((i[0], i[4], i[3], i[2], i[1]))
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 4), (4, 0)):
            fbm.faces.new((o[a], o[b], i[b], i[a]))
        bmesh.ops.recalc_face_normals(fbm, faces=fbm.faces)
        fronts.append(_obj_from_bm(f"olli_dorm_front_{tag}_{x:.0f}", fbm, face_m))

        # Side cheeks: bottom edge follows the roof slope front→back
        pbm = bmesh.new()
        for sign in (-1, 1):
            xx = x + sign * half_w
            v0 = pbm.verts.new((xx, -front_z, y_front0))
            v1 = pbm.verts.new((xx, -back_z, y_back0))
            v2 = pbm.verts.new((xx, -back_z, y_back0 + wall_h * 0.55))
            v3 = pbm.verts.new((xx, -front_z, y_eave))
            pbm.faces.new((v0, v1, v2, v3) if front_dir > 0 else (v0, v3, v2, v1))
        bmesh.ops.recalc_face_normals(pbm, faces=pbm.faces)
        fronts.append(_obj_from_bm(f"olli_dorm_cheek_{tag}_{x:.0f}", pbm, face_m))

        win_yc = y_front0 + wall_h * 0.48
        win_hh, win_w = wall_h * 0.68, half_w * 1.22
        _add_box_bm(tbm, x, -front_z, win_yc - win_hh * 0.5, win_w, 0.11, 0.11)
        _add_box_bm(tbm, x, -front_z, win_yc + win_hh * 0.5, win_w, 0.11, 0.11)
        _add_box_bm(tbm, x - win_w * 0.5, -front_z, win_yc, 0.11, 0.11, win_hh)
        _add_box_bm(tbm, x + win_w * 0.5, -front_z, win_yc, 0.11, 0.11, win_hh)
        for c in range(1, 3):
            xx = x - win_w * 0.28 + (c - 1) * (win_w * 0.28)
            _add_box_bm(tbm, xx, -front_z, win_yc, 0.06, 0.09, win_hh * 0.88)
        for r in range(1, 3):
            yy = win_yc - win_hh * 0.28 + (r - 1) * (win_hh * 0.28)
            _add_box_bm(tbm, x, -front_z, yy, win_w * 0.82, 0.09, 0.06)
        gz = front_z - front_dir * 0.06
        _add_box_bm(gbm, x, -gz, win_yc, win_w * 0.78, 0.04, win_hh * 0.78)

        # A-frame covers the front wall completely (no gap from above) then falls to main roof
        dbm = bmesh.new()
        overhang_x = 0.12
        fl = dbm.verts.new((x - half_w - overhang_x, -roof_front_z, y_front_eave))
        fr = dbm.verts.new((x + half_w + overhang_x, -roof_front_z, y_front_eave))
        ft = dbm.verts.new((x, -roof_front_z, y_tip + 0.04))
        bl = dbm.verts.new((x - half_w - overhang_x, -back_z, y_back_eave))
        br = dbm.verts.new((x + half_w + overhang_x, -back_z, y_back_eave))
        bt = dbm.verts.new((x, -back_z, y_back_ridge))
        dbm.faces.new((fl, ft, bt, bl))
        dbm.faces.new((fr, br, bt, ft))
        # Cap the gable so the wall top isn't visible from above
        dbm.faces.new((fl, fr, ft))
        bmesh.ops.recalc_face_normals(dbm, faces=dbm.faces)
        roofs.append(_obj_from_bm(f"olli_dorm_roof_{tag}_{x:.0f}", dbm, slate_m))
    timber = _obj_from_bm(f"olli_{tag}_wins_t", tbm, timber_m)
    glass = _obj_from_bm(f"olli_{tag}_wins_g", gbm, glass_m)
    cheeks = _join(fronts, f"olli_{tag}_wins_p", face_m)
    hood = _join(roofs, f"olli_{tag}_wins_h", slate_m)
    _reuv_slate(hood)
    _bevel(timber, width=0.006, segments=2)
    for poly in timber.data.polygons:
        poly.use_smooth = False
    return timber, glass, hood, cheeks


# ── Door + fascia lettering ─────────────────────────────────────────────────


def _door(timber_m, glass_m, wood_m):
    """Proper HL-style door: solid lower panels, multi-pane upper glass, frame + handle."""
    parts = []
    for side in (-1, 1):
        jamb = _cube(
            "olli_jamb",
            (X1 + 0.2, -(DOOR_Z + side * (DOOR_HALF + 0.14)), GROUND + DOOR_H / 2),
            (0.2, 0.16, DOOR_H + 0.14),
            timber_m,
        )
        _bevel(jamb, width=0.012, segments=2)
        parts.append(jamb)
    lintel = _cube(
        "olli_lintel",
        (X1 + 0.2, -DOOR_Z, GROUND + DOOR_H + 0.1),
        (0.2, DOOR_HALF * 2 + 0.36, 0.2),
        timber_m,
    )
    _bevel(lintel, width=0.012, segments=2)
    parts.append(lintel)
    # Leaf on the east wall outer surface
    leaf = _cube(
        "olli_door_leaf",
        (X1 + 0.22, -DOOR_Z, GROUND + DOOR_H / 2 - 0.02),
        (0.08, DOOR_HALF * 2 - 0.04, DOOR_H - 0.14),
        timber_m,
    )
    parts.append(leaf)
    # Lower raised panels
    tbm = bmesh.new()
    for i, zy in enumerate((-0.2, 0.2)):
        _add_box_bm(tbm, X1 + 0.26, -(DOOR_Z + zy), GROUND + 0.55, 0.05, 0.3, 0.7)
        _add_box_bm(tbm, X1 + 0.26, -(DOOR_Z + zy), GROUND + 1.15, 0.05, 0.3, 0.35)
    # Mid rail
    _add_box_bm(tbm, X1 + 0.26, -DOOR_Z, GROUND + 1.35, 0.06, DOOR_HALF * 1.9, 0.12)
    panels = _obj_from_bm("olli_door_panels", tbm, timber_m)
    parts.append(panels)
    # Upper multi-pane glass (ref: large glazed upper half)
    gbm = bmesh.new()
    for c in range(3):
        for r in range(3):
            _add_box_bm(
                gbm,
                X1 + 0.27,
                -(DOOR_Z - 0.28 + c * 0.28),
                GROUND + 1.55 + r * 0.28,
                0.04,
                0.2,
                0.22,
            )
    door_glass = _obj_from_bm("olli_door_glass", gbm, glass_m)
    mbm = bmesh.new()
    for c in range(4):
        _add_box_bm(mbm, X1 + 0.26, -(DOOR_Z - 0.4 + c * 0.27), GROUND + 1.85, 0.05, 0.05, 0.95)
    for r in range(4):
        _add_box_bm(mbm, X1 + 0.26, -DOOR_Z, GROUND + 1.42 + r * 0.28, 0.05, DOOR_HALF * 1.75, 0.05)
    mullions = _obj_from_bm("olli_door_mullions", mbm, timber_m)
    parts.append(mullions)
    # Handle
    handle = _cube(
        "olli_door_handle",
        (X1 + 0.28, -(DOOR_Z - DOOR_HALF + 0.16), GROUND + 1.15),
        (0.07, 0.05, 0.2),
        timber_m,
    )
    parts.append(handle)
    timber = _join(parts, "olli_door_timber", timber_m)
    stoop = _cube(
        "olli_stoop",
        (X1 + 0.5, -DOOR_Z, GROUND + 0.08),
        (0.55, DOOR_HALF * 2 + 0.35, 0.14),
        wood_m,
    )
    return timber, door_glass, stoop


def _west_door(timber_m, glass_m):
    """West door flush with the outer stone face — fills the cut so no tunnel walls show."""
    # Outer west stone ≈ X0−0.34; pack the cut solid and put leaf on the outer plane
    face = X0 - 0.34
    z = WEST_DOOR_Z
    parts = []
    # Oversize plug vs cut — covers every stone jamb so no tunnel rim remains
    parts.append(
        _cube(
            "olli_wd_fill",
            (face + 0.16, -z, GROUND + WEST_DOOR_H / 2),
            (0.4, WEST_DOOR_HALF * 2 + 0.16, WEST_DOOR_H + 0.14),
            timber_m,
        )
    )
    # Thin applied frame/leaf coplanar on the outer face only
    parts.append(
        _cube(
            "olli_wd_frame",
            (face - 0.015, -z, GROUND + WEST_DOOR_H / 2 + 0.01),
            (0.03, WEST_DOOR_HALF * 2 + 0.12, WEST_DOOR_H + 0.06),
            timber_m,
        )
    )
    parts.append(
        _cube(
            "olli_wd_leaf",
            (face - 0.02, -z, GROUND + WEST_DOOR_H / 2 - 0.02),
            (0.03, WEST_DOOR_HALF * 2 - 0.02, WEST_DOOR_H - 0.1),
            timber_m,
        )
    )
    parts.append(
        _cube(
            "olli_wd_stoop",
            (face - 0.05, -z, GROUND + 0.03),
            (0.12, WEST_DOOR_HALF * 2 + 0.12, 0.06),
            timber_m,
        )
    )
    parts.append(
        _cube(
            "olli_west_kick",
            (X0 - 0.2, -((Z0 + Z1) / 2), GROUND + 0.03),
            (0.12, Z1 - Z0 + 0.08, 0.06),
            timber_m,
        )
    )
    gbm = bmesh.new()
    for c in range(2):
        for r in range(2):
            _add_box_bm(
                gbm,
                face - 0.04,
                -(z - 0.12 + c * 0.16),
                GROUND + 1.52 + r * 0.2,
                0.025,
                0.1,
                0.14,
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
    """Lean mid fascia on W/N/S; full-height east wood stripe for lettering. SE bow separate."""
    y_c = (FASCIA_Y0 + FASCIA_Y1) / 2
    parts = _fascia_ring(
        timber_m, FASCIA_Y0, FASCIA_Y1, "olli_fascia", lean=True, east_letter=True
    )
    timber = _join(parts, "olli_fascia_timber", timber_m)
    _bevel(timber, width=0.01, segments=2)
    gold_objs = []
    letter_z = LEFT_Z
    t1 = _safe_gold_text(
        "MAKERS OF FINE WANDS",
        (X1 + 0.32, -letter_z, y_c),
        0.15,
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


def _reuv_slate(ob):
    """World-metre UVs on slate so every face (incl. SE eaves) shares one tone."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        an = (abs(n.x), abs(n.y), abs(n.z))
        if an[2] >= an[0] and an[2] >= an[1]:
            # Mostly horizontal (top/bottom) — project XZ / XY
            for loop in face.loops:
                p = loop.vert.co
                loop[uv_layer].uv = (p.x * 0.55, p.y * 0.55)
        elif an[0] >= an[1]:
            for loop in face.loops:
                p = loop.vert.co
                loop[uv_layer].uv = (p.y * 0.55, p.z * 0.55)
        else:
            for loop in face.loops:
                p = loop.vert.co
                loop[uv_layer].uv = (p.x * 0.55, p.z * 0.55)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _main_roof(slate_m, timber_m, stone_m, plaster_m=None):
    """One N/S slate plane that extends past the walls — no second wall-born roof."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    rm = _roof_metrics()
    x_w, x_e = rm["face_w"] - rm["barge"], rm["face_e"] + rm["barge"]
    z_n, z_s = rm["z_n"], rm["z_s"]
    eaves = rm["eaves_h"]
    ridge = rm["ridge"]
    mid_z = rm["mid_z"]
    bm = bmesh.new()
    # True full-width ridge (no inset) — inset tips made a light-grey SE triangle
    v = [
        bm.verts.new((x_w, -z_n, eaves)),
        bm.verts.new((x_e, -z_n, eaves)),
        bm.verts.new((x_e, -z_s, eaves)),
        bm.verts.new((x_w, -z_s, eaves)),
        bm.verts.new((x_w, -mid_z, ridge)),
        bm.verts.new((x_e, -mid_z, ridge)),
    ]
    bm.faces.new((v[0], v[1], v[5], v[4]))  # north slope
    bm.faces.new((v[3], v[4], v[5], v[2]))  # south slope
    # Subdivide so HL lean can't fold a big quad into a light-grey SE crease
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=6, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    # Top faces only — slate material uses backface cull (no underside rim)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof = _obj_from_bm("olli_roof_main", bm, slate_m)

    pot = _cube(
        "olli_chim_pot",
        (X0 + 0.7, -(Z0 + 1.1), RIDGE_H + 0.55),
        (1.05, 1.2, 0.28),
        slate_m,
    )

    # Slate soffit under E/W barges — hides cream gable edge that read as SE light-grey lip
    soffits = []
    mid_z = rm["mid_z"]
    for face_x, outward in ((rm["face_e"], +1.0), (rm["face_w"], -1.0)):
        sx = face_x + outward * (rm["barge"] * 0.45)
        sbm = bmesh.new()
        a = sbm.verts.new((sx, -rm["z_n"], eaves - 0.04))
        b = sbm.verts.new((sx, -rm["z_s"], eaves - 0.04))
        c = sbm.verts.new((sx, -mid_z, ridge - 0.04))
        d = sbm.verts.new((sx - outward * 0.22, -rm["z_n"], eaves - 0.04))
        e = sbm.verts.new((sx - outward * 0.22, -rm["z_s"], eaves - 0.04))
        f = sbm.verts.new((sx - outward * 0.22, -mid_z, ridge - 0.04))
        sbm.faces.new((a, c, b))
        sbm.faces.new((d, e, f))
        sbm.faces.new((a, d, f, c))
        sbm.faces.new((b, c, f, e))
        bmesh.ops.recalc_face_normals(sbm, faces=sbm.faces)
        soffits.append(_obj_from_bm(f"olli_soffit_{'e' if outward > 0 else 'w'}", sbm, slate_m))

    slate = _join([roof, pot] + soffits, "bay_ollivanders__slate", slate_m)
    _reuv_slate(slate)
    eaves_board = _cube(
        "olli_eaves",
        (cx, -cz, -3.0),
        (0.05, 0.05, 0.05),
        timber_m,
    )
    return slate, eaves_board, []


# ── Floors / dress ──────────────────────────────────────────────────────────


def _floors(wood_m, timber_m):
    """Simple floor slabs only — interior stays hollow for now."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    parts = []
    for i, y in enumerate((GROUND + 0.04, Y1 + 0.04, Y2 + 0.04)):
        fl = _cube(
            f"olli_floor_{i}",
            (cx, -cz, y),
            (X1 - X0 - THICK * 2, Z1 - Z0 - THICK * 2, 0.08),
            wood_m,
        )
        _cut_se_bow_opening(fl, y - 0.2, y + 0.2, R_BOW - 0.05)
        parts.append(fl)
    wood = _join(parts, "bay_ollivanders__wood", wood_m)
    # Tiny buried placeholder keeps kit timber slot if callers expect a second return
    stub = _cube("olli_rail_stub", (X0 + 0.5, -(Z0 + 0.5), -2.0), (0.04, 0.04, 0.04), timber_m)
    return wood, stub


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

    # 1) Hollow two-storey stone shell; SE corner open so glass is the wall
    stone = _stone_shell(stone_m)
    # Keep sage material slot alive with a buried stub (no interior lining for now)
    sage = _cube("bay_ollivanders__sage", (X0 + 0.4, -(Z0 + 0.4), -2.0), (0.05, 0.05, 0.05), sage_m)

    # 2) Attic jetty past stone; N/S walls meet roof eaves
    p3, t3, attic_win_y, attic_win_h, attic_face_e, attic_face_w = _attic_under_roof(
        timber_m, plaster_m
    )

    # 3) Windows — SE bow; north windows on east surface; attic twins + roof dormers
    bow_t, bow_g, bow_s, bow_boxes = _se_bow(timber_m, glass_m, None, slate_m)
    left_t, left_g, left_hood = _left_ground_bay(timber_m, glass_m, slate_m)
    o2_t, o2_g, o2_h = _oriel(
        "olli_oriel2",
        X1 + 0.18,
        LEFT_Z,
        Y1 + STOREY * 0.5,
        timber_m,
        glass_m,
        slate_m,
        w=0.9,
        h=1.15,
        depth=0.28,
        cols=4,
        rows=3,
        peaked=False,
        hooded=True,
    )
    # Matching E/W attic twins — same size, proud of both gable faces
    attic_z_off = 1.0
    attic_win_w = 1.0
    attic_win_d = 0.16
    o3a_t, o3a_g, o3a_h = _oriel(
        "olli_oriel3a",
        attic_face_e + 0.02,
        (Z0 + Z1) * 0.5 - attic_z_off,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=attic_win_w,
        h=attic_win_h,
        depth=attic_win_d,
        cols=3,
        rows=3,
    )
    o3b_t, o3b_g, o3b_h = _oriel(
        "olli_oriel3b",
        attic_face_e + 0.02,
        (Z0 + Z1) * 0.5 + attic_z_off,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=attic_win_w,
        h=attic_win_h,
        depth=attic_win_d,
        cols=3,
        rows=3,
    )
    s_t, s_g, s_h, s_p = _roof_dormers(timber_m, glass_m, slate_m, plaster_m, side="south")
    n_t, n_g, n_h, n_p = _roof_dormers(timber_m, glass_m, slate_m, plaster_m, side="north")

    o4a_t, o4a_g, o4a_h = _oriel(
        "olli_oriel4a",
        attic_face_w - 0.02,
        (Z0 + Z1) * 0.5 - attic_z_off,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=attic_win_w,
        h=attic_win_h,
        depth=attic_win_d,
        cols=3,
        rows=3,
        outward=-1.0,
    )
    o4b_t, o4b_g, o4b_h = _oriel(
        "olli_oriel4b",
        attic_face_w - 0.02,
        (Z0 + Z1) * 0.5 + attic_z_off,
        attic_win_y,
        timber_m,
        glass_m,
        slate_m,
        w=attic_win_w,
        h=attic_win_h,
        depth=attic_win_d,
        cols=3,
        rows=3,
        outward=-1.0,
    )

    door_t, door_g, stoop = _door(timber_m, glass_m, stone_m)
    wd_t, wd_g = _west_door(timber_m, glass_m)
    fascia_t, gold = _street_fascia(timber_m, gold_m)
    jetty_t = _jetty_fascia(timber_m)
    # Stone outer ≈ Z1+0.16 / Z0-0.18 — W sits a few mm outside the widest bump
    south_w = _side_w_stripes(timber_m, Z1 + 0.16, "olli_south_w", X0 + 0.35, BOW_CX - 0.35)
    north_w = _side_w_stripes(timber_m, Z0 - 0.18, "olli_north_w", X0 + 0.35, X1 - 0.35)
    corners = _corner_posts(timber_m)
    floors, _gallery_stub = _floors(wood_m, timber_m)
    roof, eaves, barge_fills = _main_roof(slate_m, timber_m, stone_m, plaster_m)
    iron, moss, leaf, bloom = _dress(iron_m, leaf_m, moss_m, bloom_m)

    plaster = _join([p3, s_p, n_p] + barge_fills, "bay_ollivanders__plaster", plaster_m)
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
    # Drop flush attic oriel hoods — they read as stray bars under the roof
    for stub in (o3a_h, o3b_h, o4a_h, o4b_h):
        bpy.data.objects.remove(stub, do_unlink=True)
    slate = _join(
        [roof, bow_s, left_hood, s_h, n_h],
        "bay_ollivanders__slate",
        slate_m,
    )
    _reuv_slate(slate)
    # Floors only (hollow interior — drop wand boxes / rails)
    if bow_boxes is not None:
        bpy.data.objects.remove(bow_boxes, do_unlink=True)
    bpy.data.objects.remove(_gallery_stub, do_unlink=True)
    wood = floors
    wood.name = "bay_ollivanders__wood"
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
    sage.name = "bay_ollivanders__sage"
    plaster.name = "bay_ollivanders__plaster"
    moss.name = "bay_ollivanders__moss"
    leaf.name = "bay_ollivanders__leaf"
    bloom.name = "bay_ollivanders__bloom"
    gold.name = "bay_ollivanders__gold"
    iron.name = "bay_ollivanders__iron"

    parts = [plaster, timber, stone, slate, paint, glass, iron, wood, leaf, moss, bloom, gold, sage]
    # One shared HL lean so wall corners + windows tilt together (no opened gaps)
    _whimsy_lean_parts(parts, amount=0.22, seed=19)
    # Drop near-vertical slate faces folded by lean (those read as the light-grey SE rim)
    me = slate.data
    bm = bmesh.new()
    bm.from_mesh(me)
    doomed = [f for f in bm.faces if abs(f.normal.z) < 0.5]
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    _reuv_slate(slate)
    for part in parts:
        _ensure_uvs(part)
        _paint_white(part)
        try:
            bpy.ops.object.select_all(action="DESELECT")
            part.select_set(True)
            bpy.context.view_layer.objects.active = part
            # Angle-limited smooth keeps thin W bars / mullions rectangular
            if part.name.endswith("__timber"):
                try:
                    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(28))
                except Exception:
                    bpy.ops.object.shade_flat()
            else:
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
