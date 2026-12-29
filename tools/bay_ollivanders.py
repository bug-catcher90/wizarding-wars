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
LEFT_Z = 12.95                # northern east bay, kept south of the stone corner
CORNER_X, CORNER_Z = X1, Z1   # building SE corner of the footprint
# Bow center inset, then nudged OUT a little so the curve expands past the
# natural corner (more interior shop space) while stone still meets the glass.
# SE extended cylinder: center near the corner, R past the wall faces, arc
# continues until it intersects east + south (not a flush 90° fillet).
EAST_FACE = X1 + 0.22
SOUTH_FACE = Z1 + 0.22
# Sized so east meet leaves door + clear stone (~0.9m+) before the bow
R_BOW = 0.95
BOW_OUT = 0.45                 # how far ang=0 / ang=π/2 sit past X1 / Z1
BOW_CX = X1 - R_BOW + BOW_OUT
BOW_CZ = Z1 - R_BOW + BOW_OUT


def _bow_wall_meets():
    """Where the SE circle hits the east / south wall planes (extended cylinder)."""
    dx_e = EAST_FACE - BOW_CX
    dz_e = -math.sqrt(max(1e-6, R_BOW * R_BOW - dx_e * dx_e))
    z_east = BOW_CZ + dz_e
    ang_east = math.atan2(dz_e, dx_e)
    dz_s = SOUTH_FACE - BOW_CZ
    dx_s = -math.sqrt(max(1e-6, R_BOW * R_BOW - dz_s * dz_s))
    x_south = BOW_CX + dx_s
    ang_south = math.atan2(dz_s, dx_s)
    return z_east, x_south, ang_east, ang_south


_Z_EAST_MEET, _X_SOUTH_MEET, _BOW_ANG_E, _BOW_ANG_S = _bow_wall_meets()
# Seal into walls slightly — but do NOT push east arc north into the door
BOW_ANG0 = _BOW_ANG_E + 0.02
BOW_ANG1 = _BOW_ANG_S + 0.08
# Jetty/attic SE bow — same center family, radius out to attic faces
R_JETTY_BOW = 1.55
SILL_H = 0.62                 # thick timber base bow under ground glass
FASCIA_Y0 = Y1 - 0.32
FASCIA_Y1 = Y1 + 0.48         # thick mid bow (matches ground base weight)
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


def _tint_shop_walls(ob):
    """Daylight blue plaster. The scan stays, the colour is the shop's."""
    mesh = ob.data
    if not mesh.vertices:
        return
    bm = bmesh.new()
    bm.from_mesh(mesh)
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    blue = (0.55, 0.68, 0.76, 1.0)
    for face in bm.faces:
        for loop in face.loops:
            loop[layer] = blue
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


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


def _cylinder(name, loc, radius, depth, mat, segments=18):
    """Upright cylinder centred on loc. Depth is the full height."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    for v in bm.verts:
        v.co.x += loc[0]
        v.co.y += loc[1]
        v.co.z += loc[2]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj_from_bm(name, bm, mat)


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
    new square corner inset past the stone bow. Radius reaches the jetted E/S faces
    the same way the mid bow reaches the stone faces (extended cylinder).
    """
    face_e, _face_w, face_s, _face_n = _attic_faces()
    # Match mid-bow protrusion scale: same center, R so ang≈0/π/2 clear the jetty faces
    out_e = max(0.55, face_e - X1)
    out_s = max(0.55, face_s - Z1)
    r = max(R_JETTY_BOW, R_BOW + max(out_e, out_s) * 0.35)
    return BOW_CX, BOW_CZ, r


def _jetty_wall_meets():
    """Jetty/attic circle meets on the jetted east / south faces."""
    cx, cz, r = _jetty_bow_center()
    face_e, _face_w, face_s, _face_n = _attic_faces()
    dx_e = face_e - cx
    dz_e = -math.sqrt(max(1e-6, r * r - dx_e * dx_e))
    z_east = cz + dz_e
    dz_s = face_s - cz
    dx_s = -math.sqrt(max(1e-6, r * r - dz_s * dz_s))
    x_south = cx + dx_s
    return z_east, x_south, r


def _jetty_corner_point(radius, ang, cook=0.0):
    cx, cz, _ = _jetty_bow_center()
    return cx + (radius + cook) * math.cos(ang), cz + (radius + cook) * math.sin(ang)


def _quarter_cyl_shell(bm, cx, cz, r_out, r_in, y0, y1, segs=28, ang0=None, ang1=None):
    """Smooth SE cylinder wall (outer/inner radii) in Blender coords."""
    a0 = BOW_ANG0 if ang0 is None else ang0
    a1 = BOW_ANG1 if ang1 is None else ang1
    rings_out = []
    rings_in = []
    for i in range(segs + 1):
        a = a0 + (a1 - a0) * (i / segs)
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
    # End caps at arc ends (wall meets)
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


def _tri_bvh(ob):
    """The mesh as the exporter will triangulate it, as a ray-cast tree.

    A wall face with openings is one large n-gon. The lean bends it, and the
    triangles it is finally cut into decide where the stone really stands.
    """
    from mathutils.bvhtree import BVHTree

    mesh = ob.data
    mesh.calc_loop_triangles()
    verts = [v.co.copy() for v in mesh.vertices]
    tris = [tuple(tri.vertices) for tri in mesh.loop_triangles]
    return BVHTree.FromPolygons(verts, tris, all_triangles=True)


def _seat_interior_on_stone(tree, parts, before, walls, z_top, amount=0.22, seed=19):
    """Press the room lining and everything on it against the leaned masonry.

    The stone shell is a few large faces, so after the lean it stands as flat
    chords. The fitted interior is finely cut and follows the true curve. The
    two differ by several centimetres: stone shows through the plaster in one
    place and pictures float off it in another. Each wall is measured by ray
    and the interior near it is moved by the difference, fading into the room.
    """
    import numpy as np
    from mathutils import Vector

    step = 0.12
    reach = 1.0
    fields = []
    for axis, fixed, sign, lo, hi, skip_lo, skip_hi in walls:
        us = np.arange(lo - 0.36, hi + 0.36 + step, step)
        zs = np.arange(0.0, z_top + step, step)
        grid = np.full((len(us), len(zs)), np.nan)
        for i, u in enumerate(us):
            if skip_lo < u < skip_hi:
                continue
            for j, z in enumerate(zs):
                x, y = (fixed, u) if axis == "x" else (u, fixed)
                ox, oy = _whimsy_offset(x, y, z, amount, seed)
                theta = amount * 1.15 * min(1.0, max(0.0, (z - GROUND) / max(WALL_TOP, 0.1)))
                base = (sign, 0.0) if axis == "x" else (0.0, sign)
                nx = base[0] * math.cos(theta) - base[1] * math.sin(theta)
                ny = base[0] * math.sin(theta) + base[1] * math.cos(theta)
                origin = Vector((x + ox + nx * reach, y + oy + ny * reach, z))
                hit = tree.ray_cast(origin, Vector((-nx, -ny, 0.0)), reach + 0.5)
                if hit[0] is None:
                    continue
                delta = reach - hit[3]
                if abs(delta) <= 0.6:
                    grid[i, j] = delta
        known = ~np.isnan(grid)
        if known.mean() < 0.35:
            print("SEAT", axis, round(fixed, 3), "skipped, hits", round(float(known.mean()), 2))
            continue
        # Openings and the chimney return no wall. Carry the nearest measured value in.
        filled = grid.copy()
        for _ in range(400):
            holes = np.isnan(filled)
            if not holes.any():
                break
            pad = np.pad(filled, 1, constant_values=np.nan)
            stack = np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]])
            count = (~np.isnan(stack)).sum(axis=0)
            total = np.nansum(stack, axis=0)
            take = holes & (count > 0)
            filled[take] = total[take] / count[take]
        filled = np.nan_to_num(filled)
        # A stray hit on a reveal or a coping must not dent the wall.
        pad = np.pad(filled, 1, mode="edge")
        near = np.stack([pad[a:a + filled.shape[0], b:b + filled.shape[1]] for a in range(3) for b in range(3)])
        filled = np.median(near, axis=0)
        print(
            "SEAT", axis, round(fixed, 3), "hits", round(float(known.mean()), 2),
            "min", round(float(grid[known].min()), 3), "max", round(float(grid[known].max()), 3),
        )
        for zz in (0.5, 1.0, 2.0, 3.0, 4.5):
            row = filled[:, min(len(zs) - 1, int(round(zz / step)))]
            print("SEATROW", axis, zz, " ".join(f"{v:+.2f}" for v in row[::6]))
        fields.append((axis, fixed, sign, us, zs, filled))

    for ob in parts:
        if ob is None or ob.type != "MESH" or ob.name not in before:
            continue
        mesh = ob.data
        count = len(mesh.vertices)
        pre = before[ob.name]
        if len(pre) != count * 3:
            raise RuntimeError(f"seat: vertex count changed on {ob.name}")
        pre = pre.reshape(count, 3)
        now = np.empty(count * 3, dtype=np.float32)
        mesh.vertices.foreach_get("co", now)
        now = now.reshape(count, 3)
        z = pre[:, 2]
        theta = amount * 1.15 * np.clip((z - GROUND) / max(WALL_TOP, 0.1), 0.0, 1.0)
        for axis, fixed, sign, us, zs, field in fields:
            along = pre[:, 1] if axis == "x" else pre[:, 0]
            depth = sign * ((pre[:, 0] if axis == "x" else pre[:, 1]) - fixed)
            fade = np.clip((depth - 0.15) / 0.75, 0.0, 1.0)
            weight = 1.0 - fade * fade * (3.0 - 2.0 * fade)
            weight[depth < -0.02] = 0.0
            weight[(along < us[0]) | (along > us[-1]) | (z > zs[-1])] = 0.0
            fu = np.clip((along - us[0]) / step, 0.0, len(us) - 1.001)
            fz = np.clip((z - zs[0]) / step, 0.0, len(zs) - 1.001)
            iu, iz = fu.astype(int), fz.astype(int)
            tu, tz = fu - iu, fz - iz
            delta = (
                field[iu, iz] * (1 - tu) * (1 - tz) + field[iu + 1, iz] * tu * (1 - tz)
                + field[iu, iz + 1] * (1 - tu) * tz + field[iu + 1, iz + 1] * tu * tz
            )
            base = (sign, 0.0) if axis == "x" else (0.0, sign)
            nx = base[0] * np.cos(theta) - base[1] * np.sin(theta)
            ny = base[0] * np.sin(theta) + base[1] * np.cos(theta)
            now[:, 0] += weight * delta * nx
            now[:, 1] += weight * delta * ny
        mesh.vertices.foreach_set("co", now.reshape(-1))
        mesh.update()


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


def _north_stone_outer_y():
    """Blender +Y of the north stone outer face (before lean). North is +Y."""
    wall_t = 0.36
    return -(Z0 - wall_t * 0.5 + 0.02) + wall_t * 0.5


def _south_stone_outer_y():
    """Blender Y of the south stone outer face. South is −Y."""
    thick = SOUTH_FACE - Z1 + 0.02
    center = -((Z1 + SOUTH_FACE) * 0.5)
    return center - thick * 0.5


def _tag_glue_out(ob, wall_y, y_min=None, y_max=None, z_min=None, z_max=None, kind=1.0):
    """Store stand-off outside a wall (+Y = north). kind 1=stone, 2=attic plaster."""
    me = ob.data
    if "glue_n" not in me.attributes:
        me.attributes.new("glue_n", "FLOAT", "POINT")
    if "glue_k" not in me.attributes:
        me.attributes.new("glue_k", "FLOAT", "POINT")
    attr = me.attributes["glue_n"]
    kind_attr = me.attributes["glue_k"]
    for i, v in enumerate(me.vertices):
        if y_min is not None and v.co.y < y_min:
            continue
        if y_max is not None and v.co.y > y_max:
            continue
        if z_min is not None and v.co.z < z_min:
            continue
        if z_max is not None and v.co.z > z_max:
            continue
        out = v.co.y - wall_y
        if out > 0.004:
            attr.data[i].value = out
            kind_attr.data[i].value = kind


def _glue_north_wood(timber, stone, plaster):
    """After lean, seat tagged north timber on the actual wall face.

    glue_n is the authored stand-off (+Y). Rewriting Y to wall_outer + glue_n
    keeps the bar, W and attic studs on the wall for their full height.
    """
    me = timber.data
    if "glue_n" not in me.attributes:
        print("glue_n missing on timber")
        return
    attr = me.attributes["glue_n"]
    kind_attr = me.attributes.get("glue_k")
    tagged = [i for i, d in enumerate(attr.data) if d.value > 0.004]
    if not tagged:
        print("glue_n: no tagged verts")
        return

    def _skins(ob, z_lo, z_hi):
        """North-facing faces as planes. A raster max was landing on a recessed
        sample, so the fascia's rear face sat inside the masonry."""
        skins = []
        me_ob = ob.data
        for poly in me_ob.polygons:
            if poly.normal.y < 0.45:
                continue
            vs = [me_ob.vertices[i].co.copy() for i in poly.vertices]
            if max(v.y for v in vs) < -14.0:
                continue
            if max(v.z for v in vs) < z_lo or min(v.z for v in vs) > z_hi:
                continue
            skins.append((poly.normal.copy(), vs))
        return skins

    stone_skins = _skins(stone, -0.4, Y2 + 0.55)
    plas_skins = _skins(plaster, JETTY_Y0 - 0.55, RIDGE_H + 0.2)

    def _near(vs, x, z, tol):
        if x < min(v.x for v in vs) - tol or x > max(v.x for v in vs) + tol:
            return False
        if z < min(v.z for v in vs) - tol or z > max(v.z for v in vs) + tol:
            return False

        def _side(a, b):
            return (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x)

        signs = []
        for i in range(1, len(vs) - 1):
            c1, c2, c3 = _side(vs[0], vs[i]), _side(vs[i], vs[i + 1]), _side(vs[i + 1], vs[0])
            if c1 == 0 and c2 == 0 and c3 == 0:
                continue
            signs.append((c1 >= -1e-6 and c2 >= -1e-6 and c3 >= -1e-6) or (c1 <= 1e-6 and c2 <= 1e-6 and c3 <= 1e-6))
        if any(signs):
            return True
        # A hinge or stud just off the wall still belongs on that plane.
        for i, a in enumerate(vs):
            b = vs[(i + 1) % len(vs)]
            abx, abz = b.x - a.x, b.z - a.z
            den = abx * abx + abz * abz
            t = 0.0 if den < 1e-8 else max(0.0, min(1.0, ((x - a.x) * abx + (z - a.z) * abz) / den))
            dx, dz = x - (a.x + abx * t), z - (a.z + abz * t)
            if dx * dx + dz * dz <= tol * tol:
                return True
        return False

    def _skin_y(skins, x, z):
        best = None
        for nrm, vs in skins:
            if not _near(vs, x, z, 0.16):
                continue
            y = vs[0].y - (nrm.x * (x - vs[0].x) + nrm.z * (z - vs[0].z)) / nrm.y
            if best is None or y > best:
                best = y
        return best

    moved = 0
    for i in tagged:
        v = me.vertices[i]
        use_plaster = kind_attr is not None and kind_attr.data[i].value > 1.5
        wall_y = _skin_y(plas_skins if use_plaster else stone_skins, v.co.x, v.co.z)
        if wall_y is None:
            continue
        v.co.y = wall_y + attr.data[i].value
        moved += 1
    # The east letter band is not north-tagged. Carry its north end to the
    # north beam's outer face so the corner stays one joint.
    east_cap = [
        v
        for i, v in enumerate(me.vertices)
        if attr.data[i].value < 0.004
        and v.co.x > X1 - 0.05
        and FASCIA_Y0 - 0.04 < v.co.z < FASCIA_Y1 + 0.04
    ]
    north_outer = [
        v.co.y
        for i, v in enumerate(me.vertices)
        if attr.data[i].value > 0.2
        and v.co.x > X1 - 1.4
        and FASCIA_Y0 - 0.04 < v.co.z < FASCIA_Y1 + 0.04
    ]
    extended = 0
    if east_cap and north_outer:
        target = max(north_outer)
        cap = max(v.co.y for v in east_cap)
        if target > cap + 0.008:
            for v in east_cap:
                if v.co.y > cap - 0.045:
                    v.co.y = target
                    extended += 1
    me.update()
    print(
        f"glue_n seated {moved}/{len(tagged)} verts "
        f"(stone faces {len(stone_skins)}, plaster faces {len(plas_skins)}, "
        f"ne joint {extended})"
    )


def _poly_near(vs, a, b, tol, axis_a, axis_b):
    """True when (a, b) lies on the polygon in the two axes, or within tol of an edge."""
    coords = [(getattr(v, axis_a), getattr(v, axis_b)) for v in vs]
    if a < min(p[0] for p in coords) - tol or a > max(p[0] for p in coords) + tol:
        return False
    if b < min(p[1] for p in coords) - tol or b > max(p[1] for p in coords) + tol:
        return False

    def side(p, q):
        return (q[0] - p[0]) * (b - p[1]) - (q[1] - p[1]) * (a - p[0])

    for i in range(1, len(coords) - 1):
        c1, c2, c3 = side(coords[0], coords[i]), side(coords[i], coords[i + 1]), side(coords[i + 1], coords[0])
        if (c1 >= -1e-6 and c2 >= -1e-6 and c3 >= -1e-6) or (c1 <= 1e-6 and c2 <= 1e-6 and c3 <= 1e-6):
            return True
    for i, p in enumerate(coords):
        q = coords[(i + 1) % len(coords)]
        abx, aby = q[0] - p[0], q[1] - p[1]
        den = abx * abx + aby * aby
        t = 0.0 if den < 1e-8 else max(0.0, min(1.0, ((a - p[0]) * abx + (b - p[1]) * aby) / den))
        dx, dy = a - (p[0] + abx * t), b - (p[1] + aby * t)
        if dx * dx + dy * dy <= tol * tol:
            return True
    return False


def _glue_south_wood(timber, stone):
    """Seat tagged south braces on the leaned south masonry, one vertex at a time."""
    me = timber.data
    if "glue_s" not in me.attributes:
        print("glue_s missing on timber")
        return
    attr = me.attributes["glue_s"]
    tagged = [i for i, d in enumerate(attr.data) if d.value > 0.004]
    if not tagged:
        print("glue_s: no tagged verts")
        return
    skins = []
    for poly in stone.data.polygons:
        if poly.normal.y > -0.45:
            continue
        vs = [stone.data.vertices[i].co.copy() for i in poly.vertices]
        if min(v.y for v in vs) > -10.0:
            continue
        skins.append((poly.normal.copy(), vs))

    def _wall_y(x, z):
        best = None
        for nrm, vs in skins:
            if abs(nrm.y) < 0.2 or not _poly_near(vs, x, z, 0.16, "x", "z"):
                continue
            y = vs[0].y - (nrm.x * (x - vs[0].x) + nrm.z * (z - vs[0].z)) / nrm.y
            if best is None or y < best:
                best = y
        return best

    moved = 0
    for i in tagged:
        v = me.vertices[i]
        wall_y = _wall_y(v.co.x, v.co.z)
        if wall_y is None:
            continue
        v.co.y = wall_y - attr.data[i].value
        moved += 1
    me.update()
    print(f"glue_s seated {moved}/{len(tagged)} verts (south faces {len(skins)})")


def _glue_gable_wood(timber, plaster):
    """Seat east and west gable timbers on the leaned plaster so no post sinks into it."""
    me = timber.data
    glue_w = me.attributes.get("glue_w")
    glue_e = me.attributes.get("glue_e")
    if glue_w is None and glue_e is None:
        print("gable glue missing")
        return
    west, east = [], []
    for poly in plaster.data.polygons:
        vs = [plaster.data.vertices[i].co.copy() for i in poly.vertices]
        if poly.normal.x < -0.45:
            west.append((poly.normal.copy(), vs))
        elif poly.normal.x > 0.45:
            east.append((poly.normal.copy(), vs))

    def _wall_x(skins, y, z, pick):
        best = None
        for nrm, vs in skins:
            if abs(nrm.x) < 0.2 or not _poly_near(vs, y, z, 0.45, "y", "z"):
                continue
            x = vs[0].x - (nrm.y * (y - vs[0].y) + nrm.z * (z - vs[0].z)) / nrm.x
            if best is None or (pick == "min" and x < best) or (pick == "max" and x > best):
                best = x
        return best

    moved_w = moved_e = 0
    n_w = n_e = 0
    for i, v in enumerate(me.vertices):
        if glue_w is not None and glue_w.data[i].value > 0.004:
            n_w += 1
            wall_x = _wall_x(west, v.co.y, v.co.z, "min")
            if wall_x is None:
                continue
            v.co.x = wall_x - glue_w.data[i].value
            moved_w += 1
        elif glue_e is not None and glue_e.data[i].value > 0.004:
            n_e += 1
            wall_x = _wall_x(east, v.co.y, v.co.z, "max")
            if wall_x is None:
                continue
            v.co.x = wall_x + glue_e.data[i].value
            moved_e += 1
    me.update()
    print(f"gable seated west {moved_w}/{n_w} east {moved_e}/{n_e}")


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


# rustic_stone_wall is a 1.52 m scan. 1.15 m/tile keeps stones ~25–30 cm, not a brick grid.
STONE_TILE = 1.15
# clay_plaster is a 2 m scan — one tile is a hand-sized trowel panel.
PLASTER_TILE = 2.0
# Slate tile covers 18 courses of ~16 cm along the slope.
SLATE_TILE = 2.88
# rough_wood is a 0.5 m scan. A slightly larger repeat keeps splits occasional.
TIMBER_TILE = 0.72


def _project_wall_uv(ob, tile):
    """World-axis UVs in tile units. Same scale on N/S and E/W, V = height."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        an = (abs(n.x), abs(n.y), abs(n.z))
        for loop in face.loops:
            p = loop.vert.co
            if an[0] >= an[1] and an[0] >= an[2]:
                loop[uv_layer].uv = (p.y / tile, p.z / tile)
            elif an[1] >= an[0] and an[1] >= an[2]:
                loop[uv_layer].uv = (p.x / tile, p.z / tile)
            else:
                loop[uv_layer].uv = (p.x / tile, p.y / tile)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _reuv_stone(ob):
    """Box-project so N/S/E share one stone size, matched to the door."""
    _project_wall_uv(ob, STONE_TILE)


def _reuv_plaster(ob):
    _project_wall_uv(ob, PLASTER_TILE)


def _timber_frame(face):
    """Grain axis, across-axis, and whether this face is painted fascia."""
    if len(face.verts) < 3:
        return None
    longest = max(face.edges, key=lambda e: (e.verts[0].co - e.verts[1].co).length)
    grain = longest.verts[1].co - longest.verts[0].co
    if grain.length < 1e-5:
        return None
    zs_face = [v.co.z for v in face.verts]
    z_span_face = max(zs_face) - min(zs_face)
    if abs(grain.normalized().z) > 0.65 and z_span_face < 0.75:
        tangent = face.normal.cross(Vector((0.0, 0.0, 1.0)))
        if tangent.length > 1e-5:
            grain = tangent
    grain = grain.normalized()
    nrm = face.normal.normalized()
    bit = nrm.cross(grain)
    if bit.length < 1e-5:
        bit = Vector((0.0, 0.0, 1.0)).cross(grain)
    bit = bit.normalized()
    coords = [loop.vert.co for loop in face.loops]
    us = [c.dot(grain) for c in coords]
    vs = [c.dot(bit) for c in coords]
    span_u = max(us) - min(us)
    zs = [c.z for c in coords]
    zspan = max(zs) - min(zs)
    trim = span_u > 1.35 and 0.28 < zspan < 1.15 and abs(nrm.z) < 0.65
    center = sum(coords, Vector()) / len(coords)
    perp = center - grain * center.dot(grain)
    member = (
        round(perp.x / 0.16),
        round(perp.y / 0.16),
        round(perp.z / 0.16),
    )
    return grain, bit, us, vs, nrm, trim, member


def _reuv_timber(ob):
    """Grain runs along each beam at the scan's real scale. Same offset per member."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    band_layer = bm.verts.layers.float.get("bow_band")
    for face in bm.faces:
        if band_layer is not None and all(loop.vert[band_layer] > 0.5 for loop in face.loops):
            for loop in face.loops:
                p = loop.vert.co
                dx = p.x - BOW_CX
                dz = -p.y - BOW_CZ
                ang = math.atan2(dz, dx)
                rad = max(0.2, math.hypot(dx, dz))
                # Scan grain runs along V. The band's length is the circumference.
                loop[uv_layer].uv = (p.z / TIMBER_TILE, ang * rad / TIMBER_TILE)
            continue
        framed = _timber_frame(face)
        if framed is None:
            continue
        _grain, _bit, us, vs, _nrm, _trim, member = framed
        umin, vmin = min(us), min(vs)
        phase_u = math.sin(member[0] * 12.9898 + member[1] * 78.233 + member[2] * 3.1)
        phase_v = math.sin(member[0] * 39.7 + member[2] * 11.1 + 2.3)
        for loop, u, v in zip(face.loops, us, vs):
            # The scan's grain runs vertically, so member length is V and width is U.
            uu = (v - vmin) / TIMBER_TILE + phase_v
            vv = (u - umin) / TIMBER_TILE + phase_u
            loop[uv_layer].uv = (uu, vv)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _weather_timber(ob):
    """Exposed faces stay the grey-brown scan. Sheltered faces go richer. Fascia goes worn red."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    band_layer = bm.verts.layers.float.get("bow_band")
    interior_layer = bm.verts.layers.float.get("interior")
    for face in bm.faces:
        if interior_layer is not None and all(loop.vert[interior_layer] > 0.5 for loop in face.loops):
            tone = max(loop.vert[interior_layer] for loop in face.loops)
            if tone > 2.5:
                col = (0.78, 0.64, 0.46)
            elif tone > 1.5:
                c = face.calc_center_median()
                h = math.sin(c.x * 12.1 + c.y * 4.7 + c.z * 9.3) * 0.5 + 0.5
                tones = (
                    (0.62, 0.46, 0.30),
                    (0.40, 0.50, 0.34),
                    (0.62, 0.34, 0.30),
                    (0.36, 0.42, 0.56),
                    (0.30, 0.24, 0.18),
                )
                col = tones[min(4, int(h * 5))]
            else:
                col = (0.34, 0.24, 0.16) if face.normal.z < -0.35 else (0.46, 0.32, 0.20)
            for loop in face.loops:
                loop[layer] = (*col, 1.0)
            continue
        banded = band_layer is not None and all(loop.vert[band_layer] > 0.5 for loop in face.loops)
        framed = _timber_frame(face)
        board_layer = bm.verts.layers.float.get("roof_board")
        boarded = board_layer is not None and all(loop.vert[board_layer] > 0.5 for loop in face.loops)
        if boarded and framed is not None:
            _g, _b, _us, _vs, nrm, _trim, member = framed
            shift = 0.5 + 0.5 * math.sin(member[0] * 2.1 + member[2] * 1.7)
            d = 0.46 + 0.05 * shift
            if nrm.z < -0.25:
                d *= 0.78
            elif nrm.z < 0.2:
                d *= 0.9
            col = (d * 1.04, d * 0.70, d * 0.46)
            for loop in face.loops:
                loop[layer] = (*col, 1.0)
            continue
        if framed is None:
            col = (0.72, 0.54, 0.38)
        else:
            _g, _b, _us, _vs, nrm, trim, member = framed
            if banded or trim:
                # Same aged oak as the horizontal beams, a little lighter on the worn curve.
                col = (0.78, 0.56, 0.38) if banded else (0.70, 0.48, 0.32)
            elif nrm.z > 0.42:
                col = (0.96, 0.90, 0.82)
            else:
                shift = 0.5 + 0.5 * math.sin(member[0] * 2.1 + member[2] * 1.7)
                d = 0.74 + 0.08 * shift
                col = (d * 1.02, d * 0.78, d * 0.54)
        for loop in face.loops:
            t = max(0.0, 1.0 - max(0.0, loop.vert.co.z - GROUND) / 0.55)
            t = t * t
            s = 1.0 - 0.16 * t
            loop[layer] = (col[0] * s, col[1] * s, col[2] * s * 0.96, 1.0)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _reuv_glass(ob):
    """Each flat pane is its own 0–1 island. A curved bow is one island, so dirt sits on the frame."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    curved = set()
    for face in bm.faces:
        for edge in face.edges:
            if len(edge.link_faces) != 2:
                continue
            other = edge.link_faces[0] if edge.link_faces[1] == face else edge.link_faces[1]
            if face.normal.angle(other.normal) < math.radians(28):
                curved.add(face.index)
                break

    def _planar(face):
        nrm = face.normal.normalized()
        longest = max(face.edges, key=lambda e: (e.verts[0].co - e.verts[1].co).length)
        grain = (longest.verts[1].co - longest.verts[0].co)
        if grain.length < 1e-5:
            return
        grain.normalize()
        bit = nrm.cross(grain)
        if bit.length < 1e-5:
            return
        bit.normalize()
        coords = [loop.vert.co for loop in face.loops]
        us = [c.dot(grain) for c in coords]
        vs = [c.dot(bit) for c in coords]
        umin, vmin = min(us), min(vs)
        span_u = max(us) - umin or 1e-4
        span_v = max(vs) - vmin or 1e-4
        for loop, u, v in zip(face.loops, us, vs):
            loop[uv_layer].uv = ((u - umin) / span_u, (v - vmin) / span_v)

    seen = set()
    for face in bm.faces:
        if face.index not in curved:
            _planar(face)
            continue
        if face.index in seen:
            continue
        stack = [face]
        island = []
        seen.add(face.index)
        while stack:
            current = stack.pop()
            island.append(current)
            for edge in current.edges:
                if len(edge.link_faces) != 2:
                    continue
                other = edge.link_faces[0] if edge.link_faces[1] == current else edge.link_faces[1]
                if other.index in curved and other.index not in seen and current.normal.angle(other.normal) < math.radians(28):
                    seen.add(other.index)
                    stack.append(other)
        origin = sum((f.calc_center_median() for f in island), Vector()) / len(island)
        samples = []
        for current in island:
            for loop in current.loops:
                p = loop.vert.co
                ang = math.atan2(-(p.y - origin.y), p.x - origin.x)
                samples.append((ang, p.z))
        angs = [s[0] for s in samples]
        zs = [s[1] for s in samples]
        amin, amax = min(angs), max(angs)
        zmin, zmax = min(zs), max(zs)
        span_a = (amax - amin) or 1e-4
        span_z = (zmax - zmin) or 1e-4
        for current in island:
            for loop in current.loops:
                p = loop.vert.co
                ang = math.atan2(-(p.y - origin.y), p.x - origin.x)
                loop[uv_layer].uv = ((ang - amin) / span_a, (p.z - zmin) / span_z)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _damp_vertex_colors(ob, reach=1.15, amount=0.28, tint=(0.90, 0.94, 1.0)):
    """Darken the base of a wall. Tint is the stain colour (cool on stone, warm on plaster)."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    for face in bm.faces:
        for loop in face.loops:
            t = max(0.0, 1.0 - max(0.0, loop.vert.co.z - GROUND) / reach)
            t = t * t
            s = 1.0 - amount * t
            loop[layer] = (s * tint[0], s * tint[1], s * tint[2], 1.0)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _stone_shell(stone_m):
    """Hollow stone shell for floors 1–2: outer walls only (no interior fill).

    East face sits on the building edge from NE corner post to the SE bow meet.
    """
    h = Y2 - GROUND
    # East / south walls run to the circle–wall intersections (no gap)
    z_bow_meet = _Z_EAST_MEET
    x_bow_meet = _X_SOUTH_MEET
    wall_t = 0.36

    # East wall on the street edge — runs to the SE cylinder east meet
    east_z0, east_z1 = Z0 + 0.02, z_bow_meet + 0.06
    east = _cube(
        "olli_stone_east",
        ((X1 + EAST_FACE) * 0.5, -((east_z0 + east_z1) / 2), GROUND + h / 2),
        (EAST_FACE - X1 + 0.02, east_z1 - east_z0, h),
        stone_m,
    )
    # South wall: runs to the SE cylinder south meet
    south_x0, south_x1 = X0 + 0.02, x_bow_meet + 0.06
    south = _cube(
        "olli_stone_south",
        ((south_x0 + south_x1) / 2, -((Z1 + SOUTH_FACE) * 0.5), GROUND + h / 2),
        (south_x1 - south_x0, SOUTH_FACE - Z1 + 0.02, h),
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
    # Leaf plus a fixed transom. The cut is the whole lined opening.
    open_top = DOOR_H + 0.36
    _boolean_diff(
        shell,
        _cube(
            "olli_door_cut_e",
            (X1 + 0.12, -DOOR_Z, open_top * 0.5),
            (0.5, DOOR_HALF * 2 + 0.06, open_top + 0.06),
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
    # Opening for the NE cylinder bay (ground only) — match deeper bulge
    _boolean_diff(
        shell,
        _cube("olli_left_cut_lo", (X1 + 0.28, -LEFT_Z, GROUND + 1.5), (0.85, 1.05, 1.5), None),
    )
    # Slim mid-floor square window opening (flush frame)
    _boolean_diff(
        shell,
        _cube("olli_left_cut_hi", (X1 + 0.06, -LEFT_Z, Y1 + STOREY * 0.5), (0.4, 0.95, 1.15), None),
    )
    # Cut SE arc to the expanded cylinder so the interior opens with the bow
    _cut_se_bow_opening(shell, GROUND - 0.05, Y2 + 0.05, R_BOW - 0.08)

    # Chimney body — sits on ground (never a rocky stub poking under the west wall).
    # Two oversailing courses cap the stack so the pots have a stone to stand on.
    chim_h = RIDGE_H - GROUND + 0.35
    chim_xy = (X0 + 0.7, -(Z0 + 1.1))
    chim_top = RIDGE_H + 0.35
    chim = _cube(
        "olli_chim_stone",
        (chim_xy[0], chim_xy[1], GROUND + chim_h / 2),
        (1.0, 1.15, chim_h),
        stone_m,
    )
    coping = _cube(
        "olli_chim_coping",
        (chim_xy[0], chim_xy[1], chim_top + 0.04),
        (1.24, 1.40, 0.08),
        stone_m,
    )
    course = _cube(
        "olli_chim_course",
        (chim_xy[0], chim_xy[1], chim_top + 0.105),
        (1.10, 1.24, 0.05),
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
    stone = _join([shell, chim, coping, course], "bay_ollivanders__stone", stone_m)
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


def _ns_wall_under_roof(name, face_z, outward, x0, x1, y0, plaster_m, clearance=0.14):
    """N/S attic wall whose top stays under the slate, including its thickness.

    The top edge is segmented so the post-lean trim can follow the roof instead
    of leaving one straight chord poking through the middle of the slope.
    """
    rm = _roof_metrics()
    thick = 0.16
    z_outer = face_z + outward * 0.01
    z_inner = face_z - outward * (thick - 0.01)
    segs = 24

    def top(z):
        return rm["height_at"](z) - clearance

    bm = bmesh.new()
    ring_o = []
    ring_i = []
    for i in range(segs + 1):
        x = x0 + (x1 - x0) * (i / segs)
        ring_o.append(
            (
                bm.verts.new((x, -z_outer, y0)),
                bm.verts.new((x, -z_outer, top(z_outer))),
            )
        )
        ring_i.append(
            (
                bm.verts.new((x, -z_inner, y0)),
                bm.verts.new((x, -z_inner, top(z_inner))),
            )
        )
    for i in range(segs):
        o0, O0 = ring_o[i]
        o1, O1 = ring_o[i + 1]
        i0, I0 = ring_i[i]
        i1, I1 = ring_i[i + 1]
        bm.faces.new((o0, o1, i1, i0))
        bm.faces.new((O0, I0, I1, O1))
        bm.faces.new((o0, O0, O1, o1))
        bm.faces.new((i0, i1, I1, I0))
    bm.faces.new((ring_o[0][0], ring_i[0][0], ring_i[0][1], ring_o[0][1]))
    bm.faces.new((ring_o[-1][1], ring_i[-1][1], ring_i[-1][0], ring_o[-1][0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _obj_from_bm(name, bm, plaster_m)


def _attic_gable_wall(face_x, mid_z, z_n, z_s, plaster_m, name, outward=+1.0):
    """House-shaped E/W gable under the roof — same treatment east and west."""
    rm = _roof_metrics()
    y0 = JETTY_Y1
    # Same flush face both sides — roof barge is what overhangs
    ox = 0.02 * outward
    x_out, x_in = face_x + ox, face_x - ox * 0.5
    # Meet the thin barge. The board is only ~0.16 under the tiles, so the
    # gable has to come up to it or the peak reads as a hole.
    eave_h = rm["height_at"](z_n) - 0.14
    tip = rm["ridge"] - 0.15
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
    """Attic jetty past the stone — square SE corner (bow below is independent)."""
    y0 = JETTY_Y1
    stud_y0 = JETTY_Y0 - 0.02  # vertical stripes drop into the jetty timber
    mid_z = (Z0 + Z1) / 2
    mid_x = (X0 + X1) / 2
    rm = _roof_metrics()
    face_e, face_w, face_s, face_n = rm["face_e"], rm["face_w"], rm["face_s"], rm["face_n"]
    z_n, z_s = face_n, face_s
    wall_top = rm["height_at"](face_s) - 0.05
    h_side = wall_top - y0
    side_span = (face_e - face_w) + 0.02

    east = _attic_gable_wall(face_e, mid_z, z_n, z_s, plaster_m, "olli_attic_east", +1.0)
    west = _attic_gable_wall(face_w, mid_z, z_n, z_s, plaster_m, "olli_attic_west", -1.0)
    south = _cube(
        "olli_attic_south",
        (mid_x, -(face_s - 0.05), y0 + h_side / 2),
        (side_span, 0.16, h_side),
        plaster_m,
    )
    # North wall top follows the roof underside, including slate thickness.
    north = _ns_wall_under_roof(
        "olli_attic_north", face_n, -1.0, face_w - 0.02, face_e + 0.02, y0, plaster_m
    )

    win_h = 0.95
    win_y = min(y0 + h_side * 0.5, wall_top - win_h * 0.55 - 0.1)
    tbm = bmesh.new()
    n_studs = 7
    for face_z, outward in ((face_s, +1.0), (face_n, -1.0)):
        # Same stand-off both sides; north is re-seated on the leaned wall
        pad = 0.20
        stud_z = face_z + outward * pad
        top = rm["height_at"](stud_z) - 0.08
        post_h = max(0.4, top - stud_y0)
        for i in range(n_studs):
            t = (i + 0.5) / n_studs
            x = face_w + 0.4 + t * (face_e - face_w - 0.8)
            _add_box_bm(tbm, x, -stud_z, stud_y0 + post_h / 2, 0.11, 0.12, post_h)

    timber = _obj_from_bm("olli_attic_timber", tbm, timber_m)
    _bevel(timber, width=0.008, segments=2)
    # North attic studs only (south Y is far more negative)
    attic_outer_y = -(face_n + 0.05) + 0.08
    _tag_glue_out(timber, attic_outer_y, y_min=-14.2, kind=2.0)
    # Cut attic windows on the gables BEFORE joining N/S walls. A boolean on the
    # joined shell deletes the north plaster face (exact solver).
    def _cut_gable(ob, face_x, outward):
        for z_off in (-1.0, 1.0):
            _boolean_diff(
                ob,
                _cube(
                    f"olli_attic_win_cut_{face_x:.0f}_{z_off:.0f}",
                    (face_x + 0.06 * outward, -((Z0 + Z1) * 0.5 + z_off), win_y),
                    (0.55, 1.05, win_h + 0.2),
                    None,
                ),
            )

    _cut_gable(east, face_e, +1.0)
    _cut_gable(west, face_w, -1.0)
    plaster = _join([east, west, south, north], "olli_attic_plaster", plaster_m)
    return plaster, timber, win_y, win_h, face_e, face_w


# ── SE two-tier bow windows ─────────────────────────────────────────────────


def _bow_tier(name, radius, y0, y1, cols, rows, timber_m, glass_m, box_m=None, shell_outer=None):
    """Curved bow: smooth glass shell + sparse timber mullions.

    shell_outer, when set, is the wooden band's outer radius. The frame then
    sits a small reveal inside that envelope instead of deep on the sill.
    """
    ang0, ang1 = BOW_ANG0, BOW_ANG1
    tbm = bmesh.new()
    gbm = bmesh.new()
    bbm = bmesh.new()
    arc_segs = 28
    if shell_outer is None:
        glass_r = radius - 0.014
        mull_r = radius - 0.01
    else:
        # Frame outer face sits one small reveal inside the band. The rail is
        # 0.04 thick and centred on mull_r, so half of that lies outside it.
        reveal = 0.016
        mull_r = shell_outer - reveal - 0.020
        glass_r = shell_outer - reveal - 0.008
        arc_segs = 64
    _cyl_glass_shell(
        gbm, BOW_CX, BOW_CZ, glass_r, y0 + 0.05, y1 - 0.05, ang0, ang1, segs=64
    )
    for r in range(1, rows):
        yy = y0 + (y1 - y0) * (r / rows)
        _arc_panels(tbm, mull_r, yy - 0.016, yy + 0.016, ang0, ang1, arc_segs, 0.036)
    _arc_panels(tbm, mull_r, y0, y0 + 0.045, ang0, ang1, arc_segs, 0.042)
    _arc_panels(tbm, mull_r, y1 - 0.045, y1, ang0, ang1, arc_segs, 0.042)
    for i in range(cols + 1):
        ang = ang0 + (ang1 - ang0) * (i / cols)
        fx, fz = _corner_point(mull_r, ang)
        _add_oriented_box_bm(
            tbm, fx, -fz, (y0 + y1) / 2, 0.05, 0.035, (y1 - y0) - 0.04, yaw=-ang
        )
    if box_m is not None:
        for c in range(1, cols - 1):
            amid = ang0 + (ang1 - ang0) * ((c + 0.5) / cols)
            for r in range(rows):
                py = y0 + 0.1 + (y1 - y0 - 0.2) * ((r + 0.5) / rows)
                bx, bz = _corner_point(radius - 0.25, amid)
                _add_box_bm(bbm, bx, -bz, py, 0.1, 0.12, 0.07)

    timber = _obj_from_bm(f"{name}_timber", tbm, timber_m)
    _bevel(timber, width=0.004, segments=2, angle=30)
    glass = _obj_from_bm(f"{name}_glass", gbm, glass_m)
    for poly in glass.data.polygons:
        poly.use_smooth = True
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


def _sector_cap(bm, cx, cz, r_out, r_in, y, ang0, ang1, segs=20, thick=0.1):
    """Flat annular sector lid — closes an open cylinder top on the extended bow."""
    # Solid slab via overlapping oriented boxes along the sector (robust under lean)
    for i in range(segs):
        a0 = ang0 + (ang1 - ang0) * (i / segs)
        a1 = ang0 + (ang1 - ang0) * ((i + 1) / segs)
        amid = (a0 + a1) * 0.5
        rm = 0.5 * (r_out + r_in)
        fx = cx + rm * math.cos(amid)
        fz = cz + rm * math.sin(amid)
        radial = (r_out - r_in) + 0.04
        tangential = abs(rm * (a1 - a0)) + 0.04
        _add_oriented_box_bm(bm, fx, -fz, y, tangential, radial, thick, yaw=-amid)


def _se_bow(timber_m, glass_m, wood_m, slate_m):
    """SE corner bow = expanded cylinder wall. Thick base/mid bows; sparse flush stripes."""
    box_m = _mat("bay_ollivanders_boxes", (0.72, 0.55, 0.32), 0.8) if wood_m else None
    bow_top = JETTY_Y0 - 0.02
    # Same outer radius both tiers — thick timber bows define the cylinder
    r = R_BOW
    lo_t, lo_g, lo_boxes = _bow_tier(
        "olli_bow_lo",
        r,
        SILL_H,
        FASCIA_Y0 - 0.02,
        cols=5,
        rows=4,
        timber_m=timber_m,
        glass_m=glass_m,
        box_m=box_m,
        shell_outer=r + 0.04,
    )
    hi_t, hi_g, hi_boxes = _bow_tier(
        "olli_bow_hi",
        r,
        FASCIA_Y1 + 0.02,
        bow_top,
        cols=5,
        rows=4,
        timber_m=timber_m,
        glass_m=glass_m,
        box_m=box_m,
        shell_outer=r + 0.04,
    )
    # Outer radius stays the street bow. The inner face sits just behind the glass,
    # so the inside of the cylinder is the room and the bow is its base.
    r_out = r + 0.04
    r_in = r_out - 0.28
    band_bm = bmesh.new()
    _quarter_cyl_shell(band_bm, BOW_CX, BOW_CZ, r_out, r_in, GROUND, SILL_H, segs=64)
    base_band = _obj_from_bm("olli_bow_base_band", band_bm, timber_m)
    for poly in base_band.data.polygons:
        poly.use_smooth = True
    _bevel(base_band, width=0.006, segments=2, angle=50)
    _mark_bow_band(base_band)
    sbm = bmesh.new()
    # The cylinder stays open to the glass. Only the jambs and the lid remain.
    # Jambs at the wall–circle meets (seal the extended-cylinder ends)
    jamb_h = bow_top - GROUND + 0.08
    jamb_yc = (GROUND + bow_top) / 2
    _add_box_bm(
        sbm, EAST_FACE - 0.05, -_Z_EAST_MEET, jamb_yc,
        0.2, 0.28, jamb_h,
    )
    _add_box_bm(
        sbm, _X_SOUTH_MEET, -SOUTH_FACE + 0.05, jamb_yc,
        0.28, 0.2, jamb_h,
    )
    # Close the cylinder top on the extended SE area (attic above stays square)
    _sector_cap(sbm, BOW_CX, BOW_CZ, r + 0.06, max(0.15, r - 0.55), bow_top + 0.02, BOW_ANG0, BOW_ANG1, segs=24, thick=0.1)
    skirt = _obj_from_bm("olli_bow_skirt", sbm, timber_m)

    # Mid bow — same continuous shell as the base, meeting the E/S flats.
    fbm = bmesh.new()
    _quarter_cyl_shell(fbm, BOW_CX, BOW_CZ, r_out, r_in, FASCIA_Y0, FASCIA_Y1, segs=64)
    bow_fascia = _obj_from_bm("olli_bow_fascia", fbm, timber_m)
    for poly in bow_fascia.data.polygons:
        poly.use_smooth = True
    _bevel(bow_fascia, width=0.006, segments=2, angle=50)
    _mark_bow_band(bow_fascia)
    _bevel(skirt, width=0.008, segments=2, angle=40)

    timber = _join([lo_t, hi_t, skirt, base_band, bow_fascia], "olli_bow_timber", timber_m)
    glass = _join([lo_g, hi_g], "olli_bow_glass", glass_m)
    slate = _cube("olli_bow_slate", (X1 - 4, -(Z0 - 3), -4), (0.04, 0.04, 0.04), slate_m)
    box_parts = [b for b in (lo_boxes, hi_boxes) if b is not None]
    boxes = _join(box_parts, "olli_bow_boxes", box_m) if box_parts else None
    return timber, glass, slate, boxes


def _subdivide_long_edges(ob, min_len=0.3):
    """Cut edges longer than min_len so a later per-vertex seat can follow a curve."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    long = [e for e in bm.edges if (e.verts[0].co - e.verts[1].co).length > min_len]
    if long:
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1)
        # Repeat so a 9 m beam becomes ~0.3 m segments, not one midpoint.
        for _ in range(5):
            long = [e for e in bm.edges if (e.verts[0].co - e.verts[1].co).length > min_len]
            if not long:
                break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _fascia_ring(timber_m, y0, y1, name_prefix, lean=True, east_letter=False):
    """Mid floor-separator: continuous from SE bow meets across E/S/N/W flats."""
    y_c = (y0 + y1) / 2
    # Full-height mid bar on every facade; N/S need strong lean clearance
    depth = 0.3 if lean else 0.5
    h = y1 - y0
    # Reach the west end of the wall (and north/south ends) — no post inset gap
    post_in = 0.02
    pride = 0.34 if lean else depth * 0.55
    e_h = h
    e_yc = (y0 + y1) / 2
    e_depth = 0.32 if east_letter else depth
    # East fascia stays on the stone face (bow arc timber handles the SE bulge)
    e_pride = EAST_FACE - X1 + 0.08
    # The letter band ends at the north wall, just short of the corner post.
    reveal_n = 0.008
    east_z0, east_z1 = Z0 + 0.10, _Z_EAST_MEET + 0.12
    east = _cube(
        f"{name_prefix}_east",
        (X1 + e_pride, -((east_z0 + east_z1) / 2), e_yc),
        (e_depth, east_z1 - east_z0, e_h),
        timber_m,
    )
    _subdivide_long_edges(east, min_len=0.35)
    west = _cube(
        f"{name_prefix}_west",
        (X0 - pride, -((Z0 + Z1) / 2), y_c),
        (depth, Z1 - Z0 - post_in * 2, h),
        timber_m,
    )
    # South is the reference. North bar sits 6cm outside ITS stone face
    # (north stone is tucked, so this is not a copy of s_pride).
    s_pride = SOUTH_FACE - Z1 + 0.28
    outer_y = _north_stone_outer_y()
    n_center_y = outer_y + reveal_n + depth * 0.5
    n_pride = Z0 + n_center_y
    south_x0, south_x1 = X0 - 0.05, _X_SOUTH_MEET + 0.12
    south = _cube(
        f"{name_prefix}_south",
        ((south_x0 + south_x1) / 2, -(Z1 + s_pride), y_c),
        (south_x1 - south_x0, depth, h),
        timber_m,
    )
    # Eastern end dies into the east letter band. The lean twists this bar west,
    # so the authored end sits further in and still stops at the corner post.
    e_outer_x = X1 + e_pride + e_depth * 0.5
    north_x0, north_x1 = X0 + 0.32, e_outer_x - 0.015
    north = _cube(
        f"{name_prefix}_north",
        ((north_x0 + north_x1) / 2, -(Z0 - n_pride), y_c),
        (north_x1 - north_x0, depth, h),
        timber_m,
    )
    # A straight chord sinks behind the leaned wall. Segments seat along it.
    _subdivide_long_edges(north, min_len=0.28)
    _tag_glue_out(north, outer_y)
    return [east, west, south, north]


def _jetty_fascia(timber_m):
    """Square jetty plate matching the square attic (bow below is independent)."""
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
    timber = _join(parts, "olli_jetty_fascia", timber_m)
    _bevel(timber, width=0.012, segments=2)
    return timber


def _side_w_stripes(timber_m, face_z, name, x_lo=None, x_hi=None):
    """W braces — same zigzag on N/S. Ends sit inside the fascia and jetty."""
    # Attachment points are the vertical centres of the lower fascia and the jetty,
    # so each end lands inside those beams rather than on their outer skin.
    y_lo = (FASCIA_Y0 + FASCIA_Y1) * 0.5
    y_hi = (JETTY_Y0 + JETTY_Y1) * 0.5
    tbm = bmesh.new()
    if x_lo is None:
        x_lo = X0 + 0.35
    if x_hi is None:
        x_hi = _X_SOUTH_MEET - 0.25
    span = x_hi - x_lo
    pts = [
        (x_lo, y_lo),
        (x_lo + span / 3, y_hi),
        (x_lo + 2 * span / 3, y_lo),
        (x_hi, y_hi),
    ]
    mid_plan_z = (Z0 + Z1) / 2
    is_north = face_z < mid_plan_z
    depth, thick = 0.11, 0.07
    if is_north:
        outer_y = _north_stone_outer_y()
        center_y = outer_y + 0.008 + depth * 0.5
        face_out = -center_y
        sub_len = 0.22
    else:
        # South courses bow out past an 8 mm stand-off and swallow the zigzag.
        # Sit the whole bar further proud, and sample it finely enough to follow.
        outer_y = _south_stone_outer_y()
        center_y = outer_y - (0.030 + depth * 0.5)
        face_out = -center_y
        sub_len = 0.08
    overlap = 0.12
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
    # A straight diagonal sinks behind the bowed wall between its ends.
    _subdivide_long_edges(timber, min_len=sub_len)
    if is_north:
        _tag_glue_out(timber, _north_stone_outer_y())
    else:
        _tag_glue_south(timber, _south_stone_outer_y())
    return timber


def _mark_bow_band(ob):
    """Flag the curved bay bands so grain follows the circumference."""
    me = ob.data
    if "bow_band" not in me.attributes:
        me.attributes.new("bow_band", "FLOAT", "POINT")
    attr = me.attributes["bow_band"]
    for i, _v in enumerate(me.vertices):
        attr.data[i].value = 1.0


def _tag_glue_south(ob, wall_y):
    """glue_s is stand-off south of the masonry (−Y). Kept through the lean."""
    me = ob.data
    if "glue_s" not in me.attributes:
        me.attributes.new("glue_s", "FLOAT", "POINT")
    attr = me.attributes["glue_s"]
    for i, v in enumerate(me.vertices):
        out = wall_y - v.co.y
        if out > -0.02:
            attr.data[i].value = max(0.004, out)


def _tag_glue_gable(ob, wall_x, outward, bonus=0.0):
    """Stand-off outside an east (+1) or west (−1) gable. Survives the lean."""
    me = ob.data
    name = "glue_e" if outward > 0 else "glue_w"
    if name not in me.attributes:
        me.attributes.new(name, "FLOAT", "POINT")
    attr = me.attributes[name]
    for i, v in enumerate(me.vertices):
        out = (v.co.x - wall_x) * outward
        if out > -0.02:
            attr.data[i].value = max(0.004, out) + bonus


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


def _cyl_glass_shell(bm, cx, cz, radius, y0, y1, ang0, ang1, segs=40, point_fn=None):
    """True curved glass: quad strip on the cylinder (outer face = radius)."""
    pt = point_fn or (lambda rad, a: (cx + rad * math.cos(a), cz + rad * math.sin(a)))
    thick = 0.028
    r_out, r_in = radius, radius - thick
    vo_lo, vo_hi, vi_lo, vi_hi = [], [], [], []
    for i in range(segs + 1):
        a = ang0 + (ang1 - ang0) * (i / segs)
        xo, zo = pt(r_out, a)
        xi, zi = pt(r_in, a)
        vo_lo.append(bm.verts.new((xo, -zo, y0)))
        vo_hi.append(bm.verts.new((xo, -zo, y1)))
        vi_lo.append(bm.verts.new((xi, -zi, y0)))
        vi_hi.append(bm.verts.new((xi, -zi, y1)))
    bm.verts.ensure_lookup_table()
    for i in range(segs):
        bm.faces.new((vo_lo[i], vo_lo[i + 1], vo_hi[i + 1], vo_hi[i]))
        bm.faces.new((vi_lo[i + 1], vi_lo[i], vi_hi[i], vi_hi[i + 1]))
        bm.faces.new((vo_hi[i], vo_hi[i + 1], vi_hi[i + 1], vi_hi[i]))
        bm.faces.new((vo_lo[i + 1], vo_lo[i], vi_lo[i], vi_lo[i + 1]))
    bm.faces.new((vo_lo[0], vo_hi[0], vi_hi[0], vi_lo[0]))
    bm.faces.new((vo_lo[-1], vi_lo[-1], vi_hi[-1], vo_hi[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def _drop_faces_west_of(ob, x_max):
    """Drop faces that sit entirely inside the room, west of the east wall."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    doomed = [face for face in bm.faces if all(v.co.x < x_max for v in face.verts)]
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()


def _solid_sector(bm, cx, cz, radius, y_mid, thick, ang0, ang1, segs=28):
    """Flat wooden lid. The pie includes the centre, so the top has no hole."""
    top_z = y_mid + thick * 0.5
    bot_z = y_mid - thick * 0.5

    def ring(z):
        verts = [bm.verts.new((cx, -cz, z))]
        for i in range(segs + 1):
            a = ang0 + (ang1 - ang0) * (i / segs)
            verts.append(
                bm.verts.new((cx + radius * math.cos(a), -(cz + radius * math.sin(a)), z))
            )
        return verts

    top = ring(top_z)
    bot = ring(bot_z)
    for i in range(segs):
        bm.faces.new((top[0], top[i + 1], top[i + 2]))
        bm.faces.new((bot[0], bot[i + 2], bot[i + 1]))
        bm.faces.new((top[i + 1], bot[i + 1], bot[i + 2], top[i + 2]))
    bm.faces.new((top[0], bot[0], bot[1], top[1]))
    bm.faces.new((top[0], top[segs + 1], bot[segs + 1], bot[0]))


def _left_ground_bay(timber_m, glass_m, slate_m):
    """NE east cylinder. The arc runs out to the wall on both sides, glass with it."""
    y0, y1 = GROUND + 0.85, GROUND + 2.15
    # Crown stands off the stone. The circle is then cut where it meets the wall.
    r = 0.68
    bulge = 0.36
    cx = EAST_FACE + bulge - r
    cz = LEFT_Z
    bow_r = r + 0.02
    cos_a = max(-0.2, min(0.98, (EAST_FACE - cx) / bow_r))
    # A little past the wall plane so the ends seat in the stone instead of stopping short.
    ang = math.acos(cos_a) + 0.05
    ang0, ang1 = -ang, ang
    cols = 4

    def _pt(radius, a):
        return cx + radius * math.cos(a), cz + radius * math.sin(a)

    tbm = bmesh.new()
    gbm = bmesh.new()
    # Glass on the same cylinder, carried to the wall with the bows.
    glass_r = bow_r - 0.006
    # Glass runs into the wooden lid so the top of the cylinder is closed.
    _cyl_glass_shell(gbm, cx, cz, glass_r, y0 + 0.06, y1 + 0.02, ang0, ang1, segs=72, point_fn=_pt)
    # Bows stay on the outside of the glass. The room is the inside of the cylinder.
    _arc_panels(tbm, bow_r + 0.14, y0 - 0.12, y0 + 0.10, ang0, ang1, 36, 0.10, point_fn=_pt)
    _arc_panels(tbm, bow_r + 0.14, y1 - 0.12, y1 - 0.02, ang0, ang1, 36, 0.10, point_fn=_pt)
    mull_r = bow_r - 0.01
    mid_y = (y0 + y1) / 2
    for frac in (0.33, 0.67):
        yy = y0 + (y1 - y0) * frac
        _arc_panels(tbm, mull_r, yy - 0.016, yy + 0.016, ang0, ang1, 28, 0.035, point_fn=_pt)
    for i in range(cols + 1):
        a = ang0 + (ang1 - ang0) * (i / cols)
        fx, fz = _pt(mull_r, a)
        _add_oriented_box_bm(
            tbm, fx, -fz, mid_y, 0.04, 0.028, (y1 - y0) - 0.16, yaw=-a
        )
    # Annular lids. A solid pie would fill the shop; the bows stay outside the room.
    _sector_cap(tbm, cx, cz, bow_r + 0.10, bow_r - 0.04, y1 + 0.02, ang0, ang1, segs=24, thick=0.08)
    _sector_cap(tbm, cx, cz, bow_r + 0.10, bow_r - 0.04, y0 - 0.02, ang0, ang1, segs=24, thick=0.08)
    timber = _obj_from_bm("olli_left_bay_timber", tbm, timber_m)
    _drop_faces_west_of(timber, -0.02)
    _bevel(timber, width=0.01, segments=2)
    glass = _obj_from_bm("olli_left_bay_glass", gbm, glass_m)
    for poly in glass.data.polygons:
        poly.use_smooth = True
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
    hooded: wall frame + flat rectangular drip slab; depth controls how proud."""
    tbm = bmesh.new()
    wall_x = x
    # Hooded defaults shallow; callers may pass larger depth (west needs lean clearance)
    use_depth = abs(depth) if depth else 0.08
    if hooded and use_depth < 0.08:
        use_depth = 0.08
    d = use_depth * outward
    for sign in (-1, 1):
        _add_box_bm(
            tbm,
            wall_x + d * 0.35,
            -(z + sign * w * 0.5),
            y_c,
            use_depth * 0.7,
            0.08,
            h + 0.08,
        )
    front = wall_x + d * 0.85
    for i in range(cols + 1):
        fz = z - w * 0.45 + i * (w * 0.9 / max(1, cols))
        _add_box_bm(tbm, front, -fz, y_c, 0.055, 0.045, h * 0.92)
    for r in range(rows + 1):
        yy = y_c - h * 0.45 + r * (h * 0.9 / max(1, rows))
        _add_box_bm(tbm, front, -z, yy, 0.055, w * 0.92, 0.045)
    _add_box_bm(tbm, front, -z, y_c - h * 0.5, 0.07, w * 1.0, 0.08)
    _add_box_bm(tbm, front, -z, y_c + h * 0.5, 0.07, w * 1.0, 0.08)
    timber = _obj_from_bm(f"{name}_t", tbm, timber_m)
    _bevel(timber, width=0.008, segments=2)
    gbm = bmesh.new()
    _add_box_bm(gbm, front + 0.01 * outward, -z, y_c, 0.03, w * 0.84, h * 0.84)
    for c in range(cols):
        fz = z - w * 0.38 + c * (w * 0.76 / max(1, cols - 1 if cols > 1 else 1))
        for r in range(rows):
            py = y_c - h * 0.35 + r * (h * 0.7 / max(1, rows - 1 if rows > 1 else 1))
            _add_box_bm(gbm, front + 0.03 * outward, -fz, py, 0.04, w * 0.2, h * 0.18)
    glass = _obj_from_bm(f"{name}_g", gbm, glass_m)

    hbm = bmesh.new()
    ad = use_depth
    if hooded:
        # Flat rectangular drip slab falling from the wall (mid-east reference)
        y_top = y_c + h * 0.52
        half = w * 0.62
        base_x = wall_x - 0.04 * outward
        tip_x = wall_x + max(0.55, use_depth + 0.18) * outward
        bl = hbm.verts.new((base_x, -(z - half), y_top + 0.07))
        br = hbm.verts.new((base_x, -(z + half), y_top + 0.07))
        fl = hbm.verts.new((tip_x, -(z - half), y_top - 0.12))
        fr = hbm.verts.new((tip_x, -(z + half), y_top - 0.12))
        hbm.faces.new((bl, br, fr, fl) if outward > 0 else (bl, fl, fr, br))
        bl2 = hbm.verts.new((base_x, -(z - half), y_top - 0.04))
        br2 = hbm.verts.new((base_x, -(z + half), y_top - 0.04))
        fl2 = hbm.verts.new((tip_x, -(z - half), y_top - 0.22))
        fr2 = hbm.verts.new((tip_x, -(z + half), y_top - 0.22))
        hbm.faces.new((bl2, fl2, fr2, br2) if outward > 0 else (bl2, br2, fr2, fl2))
        # Side + front edges — solid timber falling rectangle
        hbm.faces.new((bl, fl, fl2, bl2) if outward > 0 else (bl, bl2, fl2, fl))
        hbm.faces.new((br, br2, fr2, fr) if outward > 0 else (br, fr, fr2, br2))
        hbm.faces.new((fl, fr, fr2, fl2) if outward > 0 else (fl, fl2, fr2, fr))
        bmesh.ops.recalc_face_normals(hbm, faces=hbm.faces)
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


def _dormer_opening(bm, x, half_w, y_out, y_in, z_base, z_eave, z_tip, win_w, win_h, win_zc):
    """Closed house-gable shell with a rectangular opening through both faces."""
    xs = (x - half_w, x - win_w * 0.5, x + win_w * 0.5, x + half_w)
    zs = (z_base, win_zc - win_h * 0.5, win_zc + win_h * 0.5, z_eave)
    made = {}

    def vert(xx, yy, zz):
        key = (round(xx, 5), round(yy, 5), round(zz, 5))
        if key not in made:
            made[key] = bm.verts.new((xx, yy, zz))
        return made[key]

    def skin(y, peak, reverse):
        grid = [[vert(xx, y, zz) for xx in xs] for zz in zs]
        tip = vert(x, y, peak)
        # Eight wall quads around the opening, then the peak split to match the eave.
        cells = (
            (0, 0), (1, 0), (2, 0),
            (0, 1), (2, 1),
            (0, 2), (1, 2), (2, 2),
        )
        for ix, iz in cells:
            face = (
                grid[iz][ix],
                grid[iz][ix + 1],
                grid[iz + 1][ix + 1],
                grid[iz + 1][ix],
            )
            bm.faces.new(tuple(reversed(face)) if reverse else face)
        eave = [grid[3][i] for i in range(4)]
        for a, b in zip(eave, eave[1:]):
            face = (a, b, tip)
            bm.faces.new(tuple(reversed(face)) if reverse else face)
        return grid, tip

    outer, o_tip = skin(y_out, z_tip, False)
    inner, i_tip = skin(y_in, z_tip - 0.02, True)

    def bridge(a, b, c, d):
        bm.faces.new((a, b, c, d))

    def link(loop_o, loop_i):
        for a, b, c, d in zip(loop_o, loop_o[1:] + loop_o[:1], loop_i[1:] + loop_i[:1], loop_i):
            bridge(a, b, c, d)

    outer_rim = [
        outer[0][0], outer[0][1], outer[0][2], outer[0][3],
        outer[1][3], outer[2][3], outer[3][3],
        o_tip,
        outer[3][0], outer[2][0], outer[1][0],
    ]
    inner_rim = [
        inner[0][0], inner[0][1], inner[0][2], inner[0][3],
        inner[1][3], inner[2][3], inner[3][3],
        i_tip,
        inner[3][0], inner[2][0], inner[1][0],
    ]
    link(outer_rim, inner_rim)
    # Opening reveal. The hole cell is grid x=1..2, z=1..2.
    outer_hole = [outer[1][1], outer[1][2], outer[2][2], outer[2][1]]
    inner_hole = [inner[1][1], inner[1][2], inner[2][2], inner[2][1]]
    link(inner_hole, outer_hole)


def _roof_dormers(timber_m, glass_m, slate_m, plaster_m=None, side="south"):
    """Mini A-frame dormers — roof fully covers the little attic (no plaster poking through)."""
    mid_z = (Z0 + Z1) / 2
    rm = _roof_metrics()
    t = 0.42
    if side == "south":
        z_on_roof = mid_z + (rm["face_s"] - mid_z) * (1.0 - t) * 0.78
        front_dir = 1.0
    else:
        z_on_roof = mid_z + (rm["face_n"] - mid_z) * (1.0 - t) * 0.78
        front_dir = -1.0
    fronts = []
    roofs = []
    frames = []
    leaves_all = []
    face_m = plaster_m or timber_m
    tag = "s" if side == "south" else "n"
    # South face looks toward −Y. North face looks toward +Y.
    outward = -1.0 if side == "south" else 1.0
    for x in (X0 + 2.8, X0 + 6.6):
        half_w = 0.50
        wall_h = 0.78
        peak_h = 0.50
        front_z = z_on_roof + front_dir * 0.55
        y_front0 = rm["height_at"](front_z) + 0.02
        y_eave = y_front0 + wall_h
        y_tip_wall = y_eave + peak_h - 0.06
        meet_z = front_z
        for _ in range(40):
            meet_z = meet_z - front_dir * 0.08
            if rm["height_at"](meet_z) >= y_eave - 0.02:
                break
        max_back = front_z - front_dir * 1.35
        if front_dir > 0:
            meet_z = max(meet_z, max_back)
        else:
            meet_z = min(meet_z, max_back)
        y_back0 = rm["height_at"](meet_z) + 0.02
        y_meet_eave = rm["height_at"](meet_z) + 0.02
        y_meet_ridge = rm["height_at"](meet_z) + 0.04

        # Cream house-gable sits at the outer face, with the casement opening
        # cut in the mesh itself. A boolean on this thin shell was leaving the
        # north dormers only partly open.
        gable_z = front_z + front_dir * 0.1
        win_w, win_h = 0.56, 0.36
        win_yc = y_front0 + 0.36
        wall_y = -gable_z
        inset = 0.08 * front_dir
        y_out = -gable_z
        y_in = -(gable_z - inset)
        fbm = bmesh.new()
        _dormer_opening(fbm, x, half_w, y_out, y_in, y_front0, y_eave, y_tip_wall, win_w, win_h, win_yc)
        bmesh.ops.recalc_face_normals(fbm, faces=fbm.faces)
        front = _obj_from_bm(f"olli_dorm_front_{tag}_{x:.0f}", fbm, face_m)
        fronts.append(front)
        end = "w" if x < (X0 + X1) * 0.5 else "e"
        frame, hood_ob, leaf_pair = _opening_casement_ns(
            f"dorm_{tag}_{end}",
            wall_y,
            x,
            win_yc,
            win_w,
            win_h,
            outward,
            timber_m,
            glass_m,
        )
        frames.extend((frame, hood_ob))
        leaves_all.extend(leaf_pair)

        # Cream cheeks under the roof
        pbm = bmesh.new()
        for sign in (-1, 1):
            xx = x + sign * half_w
            v0 = pbm.verts.new((xx, -gable_z, y_front0))
            v1 = pbm.verts.new((xx, -meet_z, y_back0))
            v2 = pbm.verts.new((xx, -meet_z, min(y_meet_eave, y_eave - 0.02)))
            v3 = pbm.verts.new((xx, -gable_z, y_eave))
            pbm.faces.new((v0, v1, v2, v3) if front_dir > 0 else (v0, v3, v2, v1))
        bmesh.ops.recalc_face_normals(pbm, faces=pbm.faces)
        fronts.append(_obj_from_bm(f"olli_dorm_cheek_{tag}_{x:.0f}", pbm, face_m))

        # Same slate thickness as the main roof. The outer corners stay put.
        dbm = bmesh.new()
        lip = set()
        ox = 0.08
        roof_front_z = gable_z - front_dir * 0.02
        y_tip_roof = y_tip_wall + 0.12
        fl = Vector((x - half_w - ox, -roof_front_z, y_eave + 0.04))
        fr = Vector((x + half_w + ox, -roof_front_z, y_eave + 0.04))
        ft = Vector((x, -roof_front_z, y_tip_roof))
        bl = Vector((x - half_w - ox, -meet_z, y_meet_eave))
        br = Vector((x + half_w + ox, -meet_z, y_meet_eave))
        bt = Vector((x, -meet_z, y_meet_ridge))

        def nrm_of(a, b, c):
            n = (b - a).cross(c - a)
            if n.length_squared < 1e-8:
                return Vector((0.0, 0.0, 1.0))
            n.normalize()
            if n.z < 0.0:
                n.negate()
            return n

        nL = nrm_of(fl, ft, bl)
        nR = nrm_of(fr, br, ft)
        thick = 0.05

        def DV(co, edge=False):
            v = dbm.verts.new(co)
            if edge:
                lip.add(v)
            return v

        def dquad(a, b, c, d, outward):
            face = dbm.faces.new((a, b, c, d))
            n = (b.co - a.co).cross(c.co - a.co)
            if n.dot(outward) < 0.0:
                face.normal_flip()

        o = {k: DV(p, True) for k, p in (("fl", fl), ("fr", fr), ("ft", ft), ("bl", bl), ("br", br), ("bt", bt))}
        i = {
            "fl": DV(fl - nL * thick, True),
            "ft": DV(ft - nL * thick, True),
            "bl": DV(bl - nL * thick, True),
            "bt": DV(bt - ((nL + nR) * 0.5).normalized() * thick, True),
            "fr": DV(fr - nR * thick, True),
            "br": DV(br - nR * thick, True),
        }
        dquad(o["fl"], o["ft"], o["bt"], o["bl"], nL)
        dquad(o["fr"], o["br"], o["bt"], o["ft"], nR)
        dquad(i["fl"], i["bl"], i["bt"], i["ft"], -nL)
        dquad(i["fr"], i["ft"], i["bt"], i["br"], -nR)
        # Front edge, side edges, and a small ridge cap. The back sits on the main roof.
        dquad(o["fl"], o["fr"], i["fr"], i["fl"], Vector((0.0, -front_dir, 0.0)))
        dquad(o["bl"], i["bl"], i["br"], o["br"], Vector((0.0, front_dir, 0.0)))
        dquad(o["fl"], i["fl"], i["bl"], o["bl"], Vector((-1.0, 0.0, 0.0)))
        dquad(o["fr"], o["br"], i["br"], i["fr"], Vector((1.0, 0.0, 0.0)))
        # A small ridge tile sitting on the dormer apex, wider than the meeting line.
        hw, lift = 0.055, 0.03
        cap_top = [
            DV(ft + Vector((hw, 0.0, lift)), True),
            DV(ft + Vector((-hw, 0.0, lift)), True),
            DV(bt + Vector((-hw, 0.0, lift)), True),
            DV(bt + Vector((hw, 0.0, lift)), True),
        ]
        cap_bed = [
            DV(ft + Vector((hw * 1.15, 0.0, 0.004)), True),
            DV(ft + Vector((-hw * 1.15, 0.0, 0.004)), True),
            DV(bt + Vector((-hw * 1.15, 0.0, 0.004)), True),
            DV(bt + Vector((hw * 1.15, 0.0, 0.004)), True),
        ]
        dquad(cap_top[0], cap_top[1], cap_top[2], cap_top[3], Vector((0.0, 0.0, 1.0)))
        for i in range(4):
            j = (i + 1) % 4
            cap_out = (cap_top[j].co - cap_top[i].co).cross(Vector((0.0, 0.0, 1.0)))
            dquad(cap_top[i], cap_top[j], cap_bed[j], cap_bed[i], cap_out)
        # Lead skirt onto the main slope: up the roof from the back, and out past each cheek.
        skirt = 0.10
        back = Vector((0.0, front_dir * skirt, 0.0))

        def skirt_strip(a, b, move):
            far_a, far_b = a + move, b + move
            far_a.z = rm["height_at"](-far_a.y) + 0.012
            far_b.z = rm["height_at"](-far_b.y) + 0.012
            dquad(
                DV(a, True),
                DV(b, True),
                DV(far_b, True),
                DV(far_a, True),
                Vector((0.0, 0.0, 1.0)),
            )

        skirt_strip(bl, br, back)
        skirt_strip(bl, fl, Vector((-skirt, 0.0, 0.0)))
        skirt_strip(br, fr, Vector((skirt, 0.0, 0.0)))
        roofs.append(_slate_from_bm(f"olli_dorm_roof_{tag}_{x:.0f}", dbm, slate_m, lip))
    timber = _join(frames, f"olli_{tag}_wins_t", timber_m)
    cheeks = _join(fronts, f"olli_{tag}_wins_p", face_m)
    # The north-roof trim pulls stray wall verts down. These shells are meant
    # to stand above the slate, opening included.
    _tag_keep_above(timber)
    _tag_keep_above(cheeks)
    hood = _join(roofs, f"olli_{tag}_wins_h", slate_m)
    _reuv_slate(hood)
    _bevel(timber, width=0.006, segments=2)
    for poly in timber.data.polygons:
        poly.use_smooth = False
    return timber, None, hood, cheeks, leaves_all


def _beam_between(bm, a, b, across, thick_vec):
    """Box from a to b. `across` and `thick_vec` are full edge vectors of the section."""
    a = Vector(a)
    b = Vector(b)
    corners = []
    for u in (0.0, 1.0):
        origin = a * (1.0 - u) + b * u
        for s in (-0.5, 0.5):
            for t in (-0.5, 0.5):
                corners.append(bm.verts.new(origin + across * s + thick_vec * t))
    # corners: u0 s- t-, u0 s- t+, u0 s+ t-, u0 s+ t+, u1...
    c = corners
    quads = (
        (0, 2, 3, 1),
        (4, 5, 7, 6),
        (0, 1, 5, 4),
        (2, 6, 7, 3),
        (0, 4, 6, 2),
        (1, 3, 7, 5),
    )
    for q in quads:
        bm.faces.new(tuple(c[i] for i in q))


def _gable_framing(face_x, outward, win_y, win_h, win_half, timber_m, name):
    """One timber arrangement, in the gable's own plane, for either end wall."""
    rm = _roof_metrics()
    mid_z = (Z0 + Z1) * 0.5
    z_n, z_s = rm["face_n"], rm["face_s"]
    plaster_x = face_x + 0.02 * outward
    section = 0.09
    proud = 0.075
    center_x = plaster_x + outward * (0.012 + proud * 0.5)
    thick = Vector((outward * proud, 0.0, 0.0))
    base = JETTY_Y1
    clearance = 0.055
    centers = (mid_z - 1.0, mid_z + 1.0)
    bm = bmesh.new()

    def under(z):
        return rm["height_at"](z) - clearance

    def add_slope(z0, z1):
        if abs(z1 - z0) < 0.05:
            return
        y0, y1 = under(z0), under(z1)
        run = Vector((0.0, -(z1 - z0), y1 - y0))
        if run.length < 1e-4:
            return
        side = run.cross(thick)
        if side.length < 1e-4:
            return
        side = side.normalized() * section
        if side.z > 0.0:
            side = -side
        drop = side * 0.5
        _beam_between(
            bm,
            Vector((center_x, -z0, y0)) + drop,
            Vector((center_x, -z1, y1)) + drop,
            side,
            thick,
        )

    add_slope(z_n, mid_z)
    add_slope(mid_z, z_s)

    def add_post(z, z0, z1):
        top = under(z) - section * 0.65
        if top - base < 0.25:
            return
        _beam_between(
            bm,
            (center_x, -z, base),
            (center_x, -z, top),
            Vector((0.0, -section, 0.0)),
            thick,
        )

    outer_n = centers[0] - win_half - section * 0.5
    outer_s = centers[1] + win_half + section * 0.5
    inner_n = centers[0] + win_half + section * 0.5
    inner_s = centers[1] - win_half - section * 0.5
    add_post(mid_z, z_n, z_s)
    add_post(outer_n, z_n, z_s)
    add_post(outer_s, z_n, z_s)

    def add_rail(z0, z1, y):
        if z1 - z0 < 0.12:
            return
        if under(z0) < y + 0.08 or under(z1) < y + 0.08:
            return
        _beam_between(
            bm,
            (center_x, -z0, y),
            (center_x, -z1, y),
            Vector((0.0, 0.0, section)),
            thick,
        )

    sill = win_y - win_h * 0.5 - 0.02
    head = win_y + win_h * 0.5 + 0.02
    for y in (sill, head):
        add_rail(z_n + 0.16, outer_n - section * 0.5, y)
        add_rail(inner_n, mid_z - section * 0.5, y)
        add_rail(mid_z + section * 0.5, inner_s, y)
        add_rail(outer_s + section * 0.5, z_s - 0.16, y)
    if not bm.faces:
        bm.free()
        return None
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj_from_bm(name, bm, timber_m)
    _bevel(ob, width=0.004, segments=1, angle=35)
    # Hold the west centre post a little further off the plaster than the east.
    _subdivide_long_edges(ob, min_len=0.22)
    _tag_glue_gable(ob, plaster_x, outward, bonus=0.028 if outward < 0 else 0.0)
    return ob


def _opening_casement(name, wall_x, z, y_c, w, h, outward, timber_m, glass_m):
    """Two side-by-side glazed leaves in an existing opening. Leaves stay separate.

    `outward` is +1 on the east face and -1 on the west. The hinge of each leaf
    is its outer stile. Local +X runs from the hinge toward the meeting stile.
    """
    frame_t = 0.058
    gap = 0.012
    proud = 0.055
    x_outer = wall_x + outward * proud
    depth = 0.05
    tbm = bmesh.new()
    for sign in (-1.0, 1.0):
        _add_box_bm(
            tbm,
            wall_x + outward * proud * 0.5,
            -(z + sign * (w * 0.5 - frame_t * 0.5)),
            y_c,
            proud + 0.02,
            frame_t,
            h,
        )
    _add_box_bm(
        tbm,
        wall_x + outward * proud * 0.5,
        -z,
        y_c + h * 0.5 - frame_t * 0.45,
        proud + 0.02,
        w,
        frame_t,
    )
    _add_box_bm(
        tbm,
        wall_x + outward * proud * 0.5,
        -z,
        y_c - h * 0.5 + frame_t * 0.4,
        proud + 0.02,
        w,
        frame_t * 1.15,
    )
    frame = _obj_from_bm(f"olli_case_{name}_frame", tbm, timber_m)

    hbm = bmesh.new()
    span = w * 0.58
    back = wall_x - outward * 0.03
    tip = wall_x + outward * 0.28
    y_wall = y_c + h * 0.5 + 0.025
    drop = 0.055
    thick = 0.05

    def hv(x, zz, yy):
        return hbm.verts.new((x, -zz, yy))

    top = [
        hv(back, z - span, y_wall + thick),
        hv(back, z + span, y_wall + thick),
        hv(tip, z + span, y_wall + thick - drop),
        hv(tip, z - span, y_wall + thick - drop),
    ]
    bot = [
        hv(back, z - span, y_wall),
        hv(back, z + span, y_wall),
        hv(tip, z + span, y_wall - drop),
        hv(tip, z - span, y_wall - drop),
    ]
    hbm.faces.new(tuple(top))
    hbm.faces.new(tuple(reversed(bot)))
    for i in range(4):
        j = (i + 1) % 4
        hbm.faces.new((top[i], bot[i], bot[j], top[j]))
    bmesh.ops.recalc_face_normals(hbm, faces=hbm.faces)
    hood = _obj_from_bm(f"olli_case_{name}_hood", hbm, timber_m)

    inner = w - frame_t * 2.0
    leaf_w = (inner - gap) * 0.5
    y0 = y_c - h * 0.5 + frame_t * 0.7
    y1 = y_c + h * 0.5 - frame_t * 0.55
    if outward > 0:
        specs = (("l", z + w * 0.5 - frame_t, -1.0), ("r", z - w * 0.5 + frame_t, 1.0))
    else:
        specs = (("l", z - w * 0.5 + frame_t, 1.0), ("r", z + w * 0.5 - frame_t, -1.0))
    leaves = []
    for side, hinge_z, direction in specs:
        meet_z = hinge_z + direction * leaf_w
        z_a, z_b = (hinge_z, meet_z) if hinge_z < meet_z else (meet_z, hinge_z)
        timber_ob, glass_ob = _casement_leaf(
            f"bay_ollivanders__case_{name}_{side}",
            z_a,
            z_b,
            y0,
            y1,
            x_outer,
            outward,
            hinge_z,
            direction,
            timber_m,
            glass_m,
        )
        leaves.extend((timber_ob, glass_ob))
    return frame, hood, leaves


def _casement_leaf(name, z0, z1, y0, y1, x_outer, outward, hinge_z, direction, timber_m, glass_m):
    """Closed leaf. Pivot is stored for seating after the building is centred."""
    tbm = bmesh.new()
    gbm = bmesh.new()
    depth = 0.026
    x_c = x_outer - outward * depth * 0.5
    rail = 0.036
    bar = 0.018
    _add_box_bm(tbm, x_c, -(z0 + z1) * 0.5, y0 + rail * 0.5, depth, (z1 - z0), rail)
    _add_box_bm(tbm, x_c, -(z0 + z1) * 0.5, y1 - rail * 0.5, depth, (z1 - z0), rail)
    _add_box_bm(tbm, x_c, -(z0 + rail * 0.45), (y0 + y1) * 0.5, depth, rail, (y1 - y0))
    _add_box_bm(tbm, x_c, -(z1 - rail * 0.45), (y0 + y1) * 0.5, depth, rail, (y1 - y0))
    inner_w = (z1 - z0) - rail * 2.0
    inner_h = (y1 - y0) - rail * 2.0
    pane = 0.145
    cols = max(1, int(round(inner_w / pane)))
    rows = max(1, int(round(inner_h / pane)))
    for c in range(1, cols):
        zz = z0 + rail + inner_w * (c / cols)
        _add_box_bm(tbm, x_c, -zz, (y0 + y1) * 0.5, depth * 0.8, bar, inner_h)
    for r in range(1, rows):
        yy = y0 + rail + inner_h * (r / rows)
        _add_box_bm(tbm, x_c, -(z0 + z1) * 0.5, yy, depth * 0.8, inner_w, bar)
    for c in range(cols):
        for r in range(rows):
            zz = z0 + rail + inner_w * ((c + 0.5) / cols)
            yy = y0 + rail + inner_h * ((r + 0.5) / rows)
            _add_box_bm(
                gbm,
                x_outer - outward * 0.012,
                -zz,
                yy,
                0.012,
                inner_w / cols - bar,
                inner_h / rows - bar,
            )
    for t in (0.18, 0.5, 0.82):
        _add_box_bm(
            tbm,
            x_outer + outward * 0.008,
            -hinge_z,
            y0 + (y1 - y0) * t,
            0.016,
            0.028,
            0.055,
        )
    timber = _obj_from_bm(f"{name}__timber", tbm, timber_m)
    glass = _obj_from_bm(f"{name}__glass", gbm, glass_m)
    for poly in glass.data.polygons:
        poly.use_smooth = True
    toward = Vector((0.0, -direction, 0.0))
    yaw = math.atan2(toward.y, toward.x)
    local_y = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    outward_v = Vector((float(outward), 0.0, 0.0))
    open_sign = 1.0 if local_y.dot(outward_v) > 0.0 else -1.0
    hinge = Vector((x_outer, -hinge_z, (y0 + y1) * 0.5))
    for ob in (timber, glass):
        ob["hinge_x"] = hinge.x
        ob["hinge_y"] = hinge.y
        ob["hinge_z"] = hinge.z
        ob["pivot_yaw"] = yaw
        ob["open_sign"] = open_sign
        ob["pivot_id"] = name
    return timber, glass


def _opening_casement_ns(name, wall_y, x, y_c, w, h, outward, timber_m, glass_m):
    """Two glazed leaves in a north or south opening. `outward` is +1 toward +Y.

    The hinge of each leaf is its outer stile. Local +X runs from that hinge
    toward the meeting stile, and local Z stays the vertical pivot.
    """
    frame_t = 0.045
    gap = 0.01
    proud = 0.04
    y_outer = wall_y + outward * proud
    tbm = bmesh.new()
    for sign in (-1.0, 1.0):
        _add_box_bm(
            tbm,
            x + sign * (w * 0.5 - frame_t * 0.5),
            wall_y + outward * proud * 0.5,
            y_c,
            frame_t,
            proud + 0.02,
            h,
        )
    _add_box_bm(
        tbm,
        x,
        wall_y + outward * proud * 0.5,
        y_c + h * 0.5 - frame_t * 0.45,
        w,
        proud + 0.02,
        frame_t,
    )
    _add_box_bm(
        tbm,
        x,
        wall_y + outward * proud * 0.5,
        y_c - h * 0.5 + frame_t * 0.4,
        w,
        proud + 0.02,
        frame_t * 1.15,
    )
    frame = _obj_from_bm(f"olli_case_{name}_frame", tbm, timber_m)

    hbm = bmesh.new()
    span = w * 0.62
    back = wall_y - outward * 0.02
    tip = wall_y + outward * 0.14
    y_wall = y_c + h * 0.5 + 0.02
    drop = 0.04
    thick = 0.035

    def hv(xx, yy, zz):
        return hbm.verts.new((xx, yy, zz))

    top = [
        hv(x - span, back, y_wall + thick),
        hv(x + span, back, y_wall + thick),
        hv(x + span, tip, y_wall + thick - drop),
        hv(x - span, tip, y_wall + thick - drop),
    ]
    bot = [
        hv(x - span, back, y_wall),
        hv(x + span, back, y_wall),
        hv(x + span, tip, y_wall - drop),
        hv(x - span, tip, y_wall - drop),
    ]
    hbm.faces.new(tuple(top))
    hbm.faces.new(tuple(reversed(bot)))
    for i in range(4):
        j = (i + 1) % 4
        hbm.faces.new((top[i], bot[i], bot[j], top[j]))
    bmesh.ops.recalc_face_normals(hbm, faces=hbm.faces)
    hood = _obj_from_bm(f"olli_case_{name}_hood", hbm, timber_m)

    inner = w - frame_t * 2.0
    leaf_w = (inner - gap) * 0.5
    y0 = y_c - h * 0.5 + frame_t * 0.7
    y1 = y_c + h * 0.5 - frame_t * 0.55
    # Outside-left is west on a south face, east on a north face.
    if outward < 0:
        specs = (("l", x - w * 0.5 + frame_t, 1.0), ("r", x + w * 0.5 - frame_t, -1.0))
    else:
        specs = (("l", x + w * 0.5 - frame_t, -1.0), ("r", x - w * 0.5 + frame_t, 1.0))
    leaves = []
    for side, hinge_x, direction in specs:
        meet_x = hinge_x + direction * leaf_w
        x_a, x_b = (hinge_x, meet_x) if hinge_x < meet_x else (meet_x, hinge_x)
        timber_ob, glass_ob = _casement_leaf_ns(
            f"bay_ollivanders__case_{name}_{side}",
            x_a,
            x_b,
            y0,
            y1,
            y_outer,
            outward,
            hinge_x,
            direction,
            timber_m,
            glass_m,
        )
        leaves.extend((timber_ob, glass_ob))
    return frame, hood, leaves


def _casement_leaf_ns(name, x0, x1, y0, y1, y_outer, outward, hinge_x, direction, timber_m, glass_m):
    """Closed leaf on a north or south wall. Depth runs along Y."""
    tbm = bmesh.new()
    gbm = bmesh.new()
    depth = 0.022
    y_c = y_outer - outward * depth * 0.5
    rail = 0.028
    bar = 0.014
    _add_box_bm(tbm, (x0 + x1) * 0.5, y_c, y0 + rail * 0.5, (x1 - x0), depth, rail)
    _add_box_bm(tbm, (x0 + x1) * 0.5, y_c, y1 - rail * 0.5, (x1 - x0), depth, rail)
    _add_box_bm(tbm, x0 + rail * 0.45, y_c, (y0 + y1) * 0.5, rail, depth, (y1 - y0))
    _add_box_bm(tbm, x1 - rail * 0.45, y_c, (y0 + y1) * 0.5, rail, depth, (y1 - y0))
    inner_w = (x1 - x0) - rail * 2.0
    inner_h = (y1 - y0) - rail * 2.0
    pane = 0.09
    cols = max(1, int(round(inner_w / pane)))
    rows = max(1, int(round(inner_h / pane)))
    for c in range(1, cols):
        xx = x0 + rail + inner_w * (c / cols)
        _add_box_bm(tbm, xx, y_c, (y0 + y1) * 0.5, bar, depth * 0.8, inner_h)
    for r in range(1, rows):
        zz = y0 + rail + inner_h * (r / rows)
        _add_box_bm(tbm, (x0 + x1) * 0.5, y_c, zz, inner_w, depth * 0.8, bar)
    for c in range(cols):
        for r in range(rows):
            xx = x0 + rail + inner_w * ((c + 0.5) / cols)
            zz = y0 + rail + inner_h * ((r + 0.5) / rows)
            _add_box_bm(
                gbm,
                xx,
                y_outer - outward * 0.01,
                zz,
                inner_w / cols - bar,
                0.01,
                inner_h / rows - bar,
            )
    for t in (0.22, 0.78):
        _add_box_bm(
            tbm,
            hinge_x,
            y_outer + outward * 0.006,
            y0 + (y1 - y0) * t,
            0.022,
            0.012,
            0.04,
        )
    timber = _obj_from_bm(f"{name}__timber", tbm, timber_m)
    glass = _obj_from_bm(f"{name}__glass", gbm, glass_m)
    for poly in glass.data.polygons:
        poly.use_smooth = True
    toward = Vector((float(direction), 0.0, 0.0))
    yaw = math.atan2(toward.y, toward.x)
    local_y = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
    outward_v = Vector((0.0, float(outward), 0.0))
    open_sign = 1.0 if local_y.dot(outward_v) > 0.0 else -1.0
    hinge = Vector((hinge_x, y_outer, (y0 + y1) * 0.5))
    for ob in (timber, glass):
        ob["hinge_x"] = hinge.x
        ob["hinge_y"] = hinge.y
        ob["hinge_z"] = hinge.z
        ob["pivot_yaw"] = yaw
        ob["open_sign"] = open_sign
        ob["pivot_id"] = name
    return timber, glass


def _undo_whimsy(x, y, z, amount, seed):
    """Recover the position from before _whimsy_offset was added. Z is unchanged."""
    ox, oy = x, y
    for _ in range(6):
        dx, dy = _whimsy_offset(ox, oy, z, amount, seed)
        ox, oy = x - dx, y - dy
    return ox, oy


def _flatten_leaned_xy(x, y, z, amount=0.22, seed=19, keep=0.64, inset=0.016):
    """Ease a leaned west-gable point back toward a flatter, less proud wall."""
    ox, oy = _undo_whimsy(x, y, z, amount, seed)
    ox += inset
    dx, dy = _whimsy_offset(ox, oy, z, amount * keep, seed)
    return ox + dx, oy + dy


def _ease_west_x(x, y, z, amount=0.22, seed=19):
    """Pull a west-gable point in, and leave its north-south place alone.

    Easing Y as well walks the gable past the north edge of the roof.
    """
    fx, _fy = _flatten_leaned_xy(x, y, z, amount, seed)
    return fx, y


def _west_gable_xy(x, y, z, z_ref, amount=0.22, seed=19):
    """Eased stand-off, and the lean sampled at one height.

    The twist shears the west posts into the windows. On the east the same
    twist carries the posts clear, so only the west gable is straightened.
    X still eases back. Y is the lean at the window line, so a post stays
    straight and the stripes keep the pattern they were built with.
    """
    ox, oy = _undo_whimsy(x, y, z, amount, seed)
    fx, _fy = _flatten_leaned_xy(x, y, z, amount, seed)
    _dx, dy = _whimsy_offset(ox, oy, z_ref, amount, seed)
    return fx, oy + dy


def _flatten_west_attic(plaster, timber=None, z_ref=7.32, amount=0.22, seed=19):
    """Ease how far the west gable stands out, without shearing the stripes.

    North-south is taken at the window height. A height-dependent twist walks
    the north rake past the tiles and the posts through the glass.
    """
    face_w = _attic_faces()[1]
    me = plaster.data
    if "west_gable" not in me.attributes:
        me.attributes.new("west_gable", "FLOAT", "POINT")
    tag = me.attributes["west_gable"]
    n = 0
    for v in me.vertices:
        if v.co.z < JETTY_Y1 - 0.05:
            continue
        ox, _oy = _undo_whimsy(v.co.x, v.co.y, v.co.z, amount, seed)
        if ox > face_w + 0.40:
            continue
        v.co.x, v.co.y = _west_gable_xy(v.co.x, v.co.y, v.co.z, z_ref, amount, seed)
        tag.data[v.index].value = 1.0
        n += 1
    me.update()
    nt = 0
    if timber is not None:
        glue = timber.data.attributes.get("glue_w")
        if glue is not None:
            for i, v in enumerate(timber.data.vertices):
                if glue.data[i].value <= 0.004 or v.co.z < JETTY_Y1 - 0.05:
                    continue
                v.co.x, v.co.y = _west_gable_xy(v.co.x, v.co.y, v.co.z, z_ref, amount, seed)
                nt += 1
            timber.data.update()
    print("west attic flattened", n, "timber", nt)


def _tuck_west_rake(plaster, timber, slate, margin=0.10, band=0.20):
    """Seat the west north rake just under the tiles.

    Straightening the stripes leaves that edge north of the verge. Only verts
    already on the rake move, onto the verge line, so the posts stay put.
    """
    # West silhouette: the westernmost slate point at each height. The lean
    # walks the ridge east of the eave, so a fixed x band misses the peak.
    buckets = {}
    for v in slate.data.vertices:
        if v.co.z < Y2:
            continue
        buckets.setdefault(round(v.co.z * 4) / 4, []).append(v.co.copy())
    if len(buckets) < 2:
        print("west rake tuck: no verge")
        return
    edge = [min(pts, key=lambda c: c.x) for _, pts in sorted(buckets.items())]
    north = max(edge, key=lambda c: c.y)
    peak = max(edge, key=lambda c: c.z)
    print(
        "west verge",
        len(edge),
        "north",
        tuple(round(v, 2) for v in north),
        "peak",
        tuple(round(v, 2) for v in peak),
    )
    span = peak.z - north.z
    if span < 0.2:
        print("west rake tuck: verge degenerate")
        return

    def roof_y(z):
        t = (z - north.z) / span
        return north.y + t * (peak.y - north.y)

    def pull(v):
        if v.co.z < north.z - 0.02:
            return False
        limit = roof_y(v.co.z) - margin
        if v.co.y < limit - band:
            return False
        v.co.y = limit
        return True

    n = 0
    tag = plaster.data.attributes.get("west_gable")
    topped = [v.co.copy() for v in plaster.data.vertices if tag and tag.data[v.index].value > 0.5]
    if topped:
        top = max(topped, key=lambda c: c.z)
        print(
            "west rake peak before",
            tuple(round(v, 2) for v in top),
            "limit",
            round(roof_y(top.z) - margin, 2),
            "north_z",
            round(north.z, 2),
        )
    for v in plaster.data.vertices:
        if tag is None or tag.data[v.index].value < 0.5:
            continue
        if pull(v):
            n += 1
    plaster.data.update()
    nt = 0
    glue = timber.data.attributes.get("glue_w") if timber is not None else None
    if glue is not None:
        for i, v in enumerate(timber.data.vertices):
            if glue.data[i].value <= 0.004 or v.co.z < JETTY_Y1 - 0.05:
                continue
            if pull(v):
                nt += 1
        timber.data.update()
    topped = [v for v in plaster.data.vertices if tag and tag.data[v.index].value > 0.5]
    if topped:
        top = max(topped, key=lambda v: v.co.z)
        print(
            "west rake peak",
            tuple(round(v, 2) for v in top.co),
            "limit",
            round(roof_y(top.co.z) - margin, 2),
        )
    print("west rake tucked", n, "timber", nt)


def _shift_west_casements(leaves, amount=0.22, seed=19):
    """Keep the west attic leaves in the holes after the gable is eased back."""
    for ob in leaves:
        if "west_attic" not in str(ob.get("pivot_id", "")):
            continue
        hx, hy, hz = float(ob["hinge_x"]), float(ob["hinge_y"]), float(ob["hinge_z"])
        dx, dy = _whimsy_offset(hx, hy, hz, amount, seed)
        flat_x, _flat_y = _ease_west_x(hx + dx, hy + dy, hz, amount, seed)
        sx = flat_x - (hx + dx)
        for v in ob.data.vertices:
            v.co.x += sx
        ob.data.update()


def _rigidify_casements(leaves, amount=0.22, seed=19):
    """Take the wall lean off the leaf shape so it stays rectangular as it swings.

    The hinge point keeps the leaned position. The rest of the leaf is restored
    to the rectangle built before the lean, so opening does not shear the bars
    and the leaf stays in the frame instead of sliding off the opening.
    """
    groups = {}
    for ob in leaves:
        groups.setdefault(ob["pivot_id"], []).append(ob)
    for obs in groups.values():
        src = obs[0]
        # Doors stay with the leaned opening so the closed leaf fills the frame.
        if str(src["pivot_id"]).startswith("bay_ollivanders__door_"):
            continue
        hx, hy = _whimsy_offset(
            float(src["hinge_x"]), float(src["hinge_y"]), float(src["hinge_z"]), amount, seed
        )
        for ob in obs:
            for v in ob.data.vertices:
                ox, oy = _undo_whimsy(v.co.x, v.co.y, v.co.z, amount, seed)
                v.co.x = ox + hx
                v.co.y = oy + hy
            ob.data.update()
    _flush_ns_meetings(groups, amount, seed)


def _flush_ns_meetings(groups, amount, seed):
    """Bring the two meeting stiles of a north or south casement onto one depth.

    Each hinge keeps the lean of the wall at that stile. Without this, the
    bowed wall leaves a dark slit between the closed leaves.
    """
    pairs = {}
    for pivot_id, obs in groups.items():
        if not (pivot_id.endswith("_l") or pivot_id.endswith("_r")):
            continue
        yaw = abs(float(obs[0]["pivot_yaw"])) % math.pi
        if yaw > 0.4 and abs(yaw - math.pi) > 0.4:
            continue
        pairs.setdefault(pivot_id[:-2], {})[pivot_id[-1]] = obs
    for sides in pairs.values():
        if "l" not in sides or "r" not in sides:
            continue

        def hinge_xy(obs):
            src = obs[0]
            hx, hy, hz = float(src["hinge_x"]), float(src["hinge_y"]), float(src["hinge_z"])
            dx, dy = _whimsy_offset(hx, hy, hz, amount, seed)
            return hx + dx, hy + dy

        x_l, y_l = hinge_xy(sides["l"])
        x_r, y_r = hinge_xy(sides["r"])
        y_meet = (y_l + y_r) * 0.5
        for obs, hx, hy in ((sides["l"], x_l, y_l), (sides["r"], x_r, y_r)):
            reach = 0.0
            for ob in obs:
                for v in ob.data.vertices:
                    reach = max(reach, abs(v.co.x - hx))
            if reach < 0.02:
                continue
            for ob in obs:
                for v in ob.data.vertices:
                    t = min(1.0, abs(v.co.x - hx) / reach)
                    v.co.y += t * (y_meet - hy)
                ob.data.update()


def _seat_pivots(meshes, delta):
    """Move each casement leaf onto its hinge, in centred building space."""
    groups = {}
    for ob in meshes:
        groups.setdefault(ob["pivot_id"], []).append(ob)
    for pivot_id, obs in groups.items():
        src = obs[0]
        hinge = Vector((src["hinge_x"], src["hinge_y"], src["hinge_z"]))
        ox, oy = _whimsy_offset(hinge.x, hinge.y, hinge.z, 0.22, 19)
        hinge.x += ox
        hinge.y += oy
        if "west_attic" in pivot_id:
            hinge.x, hinge.y = _flatten_leaned_xy(hinge.x, hinge.y, hinge.z)
        hinge += delta
        yaw = float(src["pivot_yaw"])
        rot = mathutils.Euler((0.0, 0.0, yaw), "XYZ").to_matrix()
        inv = rot.inverted()
        empty = bpy.data.objects.new(f"olli_pivot_{pivot_id}", None)
        empty.empty_display_type = "ARROWS"
        empty.empty_display_size = 0.18
        empty.location = hinge
        empty.rotation_euler = (0.0, 0.0, yaw)
        empty["open_sign"] = float(src["open_sign"])
        empty["hinge_axis"] = "Z"
        bpy.context.scene.collection.objects.link(empty)
        for ob in obs:
            for v in ob.data.vertices:
                v.co = inv @ (v.co - hinge)
            ob.data.update()
            ob.parent = empty
            ob.location = (0.0, 0.0, 0.0)
            ob.rotation_euler = (0.0, 0.0, 0.0)
            ob["open_sign"] = float(src["open_sign"])
        print(
            "pivot",
            pivot_id,
            "hinge",
            tuple(round(c, 3) for c in hinge),
            "yaw",
            round(yaw, 3),
            "open_sign",
            int(src["open_sign"]),
        )


def _tri_height(vs, x, y):
    def bary(a, b, c):
        den = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
        if abs(den) < 1e-8:
            return None
        w1 = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / den
        w2 = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / den
        w0 = 1.0 - w1 - w2
        if min(w0, w1, w2) < -0.03:
            return None
        return w0 * a.z + w1 * b.z + w2 * c.z

    for i in range(1, len(vs) - 1):
        z = bary(vs[0], vs[i], vs[i + 1])
        if z is not None:
            return z
    return None


def _tag_keep_above(ob, value=1.0):
    """Mark a shell the roof trim must not pull down. 2 = the boarded roof itself."""
    if ob is None or ob.type != "MESH":
        return
    me = ob.data
    if "keep_above" not in me.attributes:
        me.attributes.new("keep_above", "FLOAT", "POINT")
    attr = me.attributes["keep_above"]
    for i in range(len(me.vertices)):
        attr.data[i].value = value


def _trim_north_roof_penetration(host, slate, clearance=0.06, drop_cap=0.22):
    """Push north plaster or timber that rises through the slate back under it."""
    polys = []
    for poly in slate.data.polygons:
        if poly.normal.z < 0.4 or poly.area < 0.2:
            continue
        polys.append([slate.data.vertices[i].co.copy() for i in poly.vertices])
    if not polys:
        return
    ridge_y = -((Z0 + Z1) * 0.5)
    # North of the ridge only. Dormer shells are tagged keep_above so their
    # windows are not flattened onto the main slate.
    moved = 0
    max_drop = 0.0
    seen = 0
    missed = 0
    keep = host.data.attributes.get("keep_above")
    for v in host.data.vertices:
        if keep is not None and keep.data[v.index].value > 0.5:
            continue
        if v.co.y < ridge_y - 0.15 or v.co.z < Y2:
            continue
        seen += 1
        best = None
        for vs in polys:
            z = _tri_height(vs, v.co.x, v.co.y)
            if z is None or z > v.co.z + 0.02:
                continue
            best = z if best is None else max(best, z)
        if best is None:
            missed += 1
            continue
        limit = best - clearance
        drop = v.co.z - limit
        # Only shave a real penetration. A false low triangle must not crush the gable.
        if 0.0 < drop < drop_cap:
            v.co.z = limit
            moved += 1
            max_drop = max(max_drop, drop)
    # Studs the roof triangles miss still show as nubs. Clamp any north vert
    # standing just above a nearby slate vertex.
    slate_pts = [v.co.copy() for v in slate.data.vertices]
    nubs = 0
    for v in host.data.vertices:
        if keep is not None and keep.data[v.index].value > 0.5:
            continue
        if v.co.y < ridge_y + 0.25 or v.co.z < Y2 + 0.3:
            continue
        nearest = None
        best_d = 0.2
        for s in slate_pts:
            d = math.hypot(v.co.x - s.x, v.co.y - s.y)
            if d < best_d:
                best_d = d
                nearest = s
        if nearest is None:
            continue
        limit = nearest.z - clearance
        drop = v.co.z - limit
        if 0.0 < drop < 0.4:
            v.co.z = limit
            nubs += 1
            max_drop = max(max_drop, drop)
    host.data.update()
    print("  eave nubs seated", nubs)
    print(
        "north roof trim",
        host.name,
        moved,
        "max_drop",
        round(max_drop, 3),
        "seen",
        seen,
        "missed",
        missed,
    )


def _dormer_fronts(plaster):
    """House-gable footprints of the four dormers, from the tagged plaster."""
    keep = plaster.data.attributes.get("keep_above")
    if keep is None:
        return []
    pts = [
        plaster.data.vertices[i].co.copy()
        for i in range(len(plaster.data.vertices))
        if keep.data[i].value > 0.5 and plaster.data.vertices[i].co.z > Y2
    ]
    if not pts:
        return []
    ridge_y = -((Z0 + Z1) * 0.5)
    sides = {1: [], -1: []}
    for p in pts:
        sides[1 if p.y > ridge_y else -1].append(p)
    fronts = []
    for sign, group in sides.items():
        group.sort(key=lambda p: p.x)
        clusters = []
        for p in group:
            if not clusters or p.x - clusters[-1][-1].x > 1.15:
                clusters.append([p])
            else:
                clusters[-1].append(p)
        for cluster in clusters:
            front_y = max(p.y for p in cluster) if sign > 0 else min(p.y for p in cluster)
            front = [p for p in cluster if abs(p.y - front_y) < 0.06]
            if len(front) < 4:
                continue
            xs = [p.x for p in front]
            zs = [p.z for p in front]
            x0, x1 = min(xs), max(xs)
            z0, z1 = min(zs), max(zs)
            left = [p.z for p in front if p.x < x0 + 0.12]
            right = [p.z for p in front if p.x > x1 - 0.12]
            z_eave = min(max(left), max(right)) if left and right else (z0 + z1) * 0.5
            fronts.append(
                {
                    "sign": sign,
                    "front_y": front_y,
                    "inner_y": front_y - sign * 0.12,
                    "x0": x0,
                    "x1": x1,
                    "z0": z0,
                    "z1": z1,
                    "z_eave": z_eave,
                    "cx": (x0 + x1) * 0.5,
                    "half": (x1 - x0) * 0.5,
                }
            )
    return fronts


def _in_dormer_gable(face, x, z):
    if z < face["z0"] - 0.04 or z > face["z1"] + 0.05:
        return False
    if z <= face["z_eave"] + 0.03:
        return face["x0"] - 0.06 <= x <= face["x1"] + 0.06
    span = max(face["z1"] - face["z_eave"], 0.05)
    t = max(0.0, (face["z1"] + 0.02 - z) / span)
    return abs(x - face["cx"]) <= face["half"] * t + 0.06


def _edge_crosses_dormer(face, a, b):
    for i in range(9):
        t = i / 8.0
        x = a.x + (b.x - a.x) * t
        y = a.y + (b.y - a.y) * t
        z = a.z + (b.z - a.z) * t
        if not _in_dormer_gable(face, x, z):
            continue
        if face["sign"] > 0 and y > face["inner_y"] - 0.02:
            return True
        if face["sign"] < 0 and y < face["inner_y"] + 0.02:
            return True
    return False


def _tuck_timber_behind_dormers(timber, plaster):
    """Push stray roof timbers behind the dormer gables so the cream face stays whole.

    The north plates were crossing the wall above the casement. South gables are
    the reference: the little house shape reads as one plaster face.
    """
    fronts = _dormer_fronts(plaster)
    if not fronts:
        print("dormer tuck: no fronts")
        return
    me = timber.data
    bm = bmesh.new()
    bm.from_mesh(me)
    for _ in range(6):
        bm.edges.ensure_lookup_table()
        hit = []
        for e in bm.edges:
            a, b = e.verts[0].co, e.verts[1].co
            if a.z < Y2 or b.z < Y2:
                continue
            if (a - b).length < 0.16:
                continue
            if any(_edge_crosses_dormer(f, a, b) for f in fronts):
                hit.append(e)
        if not hit:
            break
        bmesh.ops.subdivide_edges(bm, edges=hit, cuts=1)
    layer = bm.verts.layers.float.get("keep_above")
    moved = 0
    for v in bm.verts:
        if layer is not None and v[layer] > 0.5:
            continue
        if v.co.z < Y2:
            continue
        for face in fronts:
            if not _in_dormer_gable(face, v.co.x, v.co.z):
                continue
            if face["sign"] > 0 and v.co.y > face["inner_y"]:
                v.co.y = face["inner_y"] - 0.02
                moved += 1
                break
            if face["sign"] < 0 and v.co.y < face["inner_y"]:
                v.co.y = face["inner_y"] + 0.02
                moved += 1
                break
    bm.to_mesh(me)
    bm.free()
    me.update()
    print("dormer tuck moved", moved, "fronts", len(fronts))


# ── Door + fascia lettering ─────────────────────────────────────────────────


def _door_leaf(name, hinge_y, latch_y, x, y0, y1, thick, outward, timber_m, glass_m):
    """A panelled leaf. The hinge is the north stile. It can swing either way.

    `outward` is +1 on the east street and -1 on the west. The leaf is centred
    in the wall so neither swing starts inside the stone.
    """
    z0, z1 = (hinge_y, latch_y) if hinge_y < latch_y else (latch_y, hinge_y)
    width = abs(latch_y - hinge_y)
    height = y1 - y0
    tbm = bmesh.new()
    gbm = bmesh.new()
    rail = 0.07
    stile = 0.07
    mid_z = (z0 + z1) * 0.5
    mid_y = (y0 + y1) * 0.5
    _add_box_bm(tbm, x, -mid_z, y0 + rail * 0.5, thick, width, rail)
    _add_box_bm(tbm, x, -mid_z, y1 - rail * 0.5, thick, width, rail)
    # Stiles sit inside the opening. The hinge is the outer face of the north stile.
    _add_box_bm(tbm, x, -(z0 + stile * 0.5), mid_y, thick, stile, height)
    _add_box_bm(tbm, x, -(z1 - stile * 0.5), mid_y, thick, stile, height)
    # Two stacked panels under a 3-by-2 sash. Each bay is a solid board, so the leaf has no slit.
    panel_z0 = z0 + stile
    panel_z1 = z1 - stile
    panel_w = panel_z1 - panel_z0
    sash = y0 + rail + (height - rail * 2.0) * 0.54
    bay_bot = y0 + rail
    bay_top = sash
    mid = (bay_bot + bay_top) * 0.5
    _add_box_bm(tbm, x, -(panel_z0 + panel_z1) * 0.5, (bay_bot + mid) * 0.5, thick * 0.72, panel_w, mid - bay_bot)
    _add_box_bm(tbm, x, -(panel_z0 + panel_z1) * 0.5, mid, thick, panel_w, 0.07)
    _add_box_bm(tbm, x, -(panel_z0 + panel_z1) * 0.5, (mid + bay_top) * 0.5, thick * 0.72, panel_w, bay_top - mid)
    # Latch grip on both faces so the door reads from the street and the shop.
    grip_z = z1 - stile * 0.35
    _add_box_bm(tbm, x + thick * 0.55, -grip_z, y0 + 1.02, 0.028, 0.04, 0.20)
    _add_box_bm(tbm, x - thick * 0.55, -grip_z, y0 + 1.02, 0.028, 0.04, 0.20)
    glaze_bot = sash
    glaze_top = y1 - rail
    cols, rows = 3, 2
    pane_w = panel_w / cols
    pane_h = (glaze_top - glaze_bot) / rows
    for c in range(1, cols):
        zz = panel_z0 + pane_w * c
        _add_box_bm(tbm, x, -zz, (glaze_bot + glaze_top) * 0.5, thick * 0.7, 0.035, glaze_top - glaze_bot)
    for r in range(1, rows):
        yy = glaze_bot + pane_h * r
        _add_box_bm(tbm, x, -(panel_z0 + panel_z1) * 0.5, yy, thick * 0.7, panel_w, 0.035)
    for c in range(cols):
        for r in range(rows):
            zz = panel_z0 + pane_w * (c + 0.5)
            yy = glaze_bot + pane_h * (r + 0.5)
            _add_box_bm(gbm, x, -zz, yy, 0.016, pane_w - 0.06, pane_h - 0.06)
    # No extra bar on the face. The stile is the closing edge.
    timber = _obj_from_bm(f"{name}__timber", tbm, timber_m)
    glass = _obj_from_bm(f"{name}__glass", gbm, glass_m)
    for poly in glass.data.polygons:
        poly.use_smooth = True
    # Local +X runs from the north hinge toward the south latch (blender -Y).
    toward = Vector((0.0, -1.0, 0.0))
    yaw = math.atan2(toward.y, toward.x)
    hinge = Vector((x, -hinge_y, (y0 + y1) * 0.5))
    for ob in (timber, glass):
        ob["hinge_x"] = hinge.x
        ob["hinge_y"] = hinge.y
        ob["hinge_z"] = hinge.z
        ob["pivot_yaw"] = yaw
        ob["open_sign"] = 1.0
        ob["pivot_id"] = name
        ob["leaf_w"] = width
        ob["leaf_h"] = height
        ob["leaf_t"] = thick
    return timber, glass


def _door(timber_m, glass_m, wood_m):
    """East street door. Full-depth frame, fixed transom, leaf that fills the opening."""
    x = (X1 + EAST_FACE) * 0.5
    thick = 0.14
    gap = 0.012
    leaf_half = DOOR_HALF - 0.045
    y0, y1 = 0.02, DOOR_H - 0.08
    open_top = DOOR_H + 0.36
    # The lining reaches the plaster inside and the stone face outside.
    depth = (EAST_FACE - X1) + 0.10
    # North stile is the hinge. Plan z grows south.
    hinge_z = DOOR_Z - leaf_half
    latch_z = DOOR_Z + leaf_half
    frame = bmesh.new()
    gbm = bmesh.new()
    jamb = 0.09
    _add_box_bm(frame, x, -(hinge_z - gap - jamb * 0.5), open_top * 0.5, depth, jamb, open_top)
    _add_box_bm(frame, x, -(latch_z + gap + jamb * 0.5), open_top * 0.5, depth, jamb, open_top)
    clear_w = leaf_half * 2 + gap * 2
    # Rail under the transom, and a head that closes the stone cut.
    _add_box_bm(frame, x, -DOOR_Z, DOOR_H - 0.04, depth, clear_w, 0.08)
    _add_box_bm(frame, x, -DOOR_Z, open_top - 0.035, depth, clear_w + jamb * 2, 0.07)
    trans_bot = DOOR_H + 0.02
    trans_top = open_top - 0.07
    pane_w = clear_w / 3.0
    for c in range(1, 3):
        _add_box_bm(frame, x, -(DOOR_Z - clear_w * 0.5 + pane_w * c), (trans_bot + trans_top) * 0.5, depth * 0.55, 0.035, trans_top - trans_bot)
    for c in range(3):
        zz = DOOR_Z - clear_w * 0.5 + pane_w * (c + 0.5)
        _add_box_bm(gbm, x, -zz, (trans_bot + trans_top) * 0.5, 0.016, pane_w - 0.06, trans_top - trans_bot - 0.02)
    frame_ob = _obj_from_bm("olli_door_frame", frame, timber_m)
    transom = _obj_from_bm("olli_door_transom", gbm, glass_m)
    leaf, glass = _door_leaf(
        "bay_ollivanders__door_east",
        hinge_z,
        latch_z,
        x,
        y0,
        y1,
        thick,
        1.0,
        timber_m,
        glass_m,
    )
    stoop = _cube(
        "olli_stoop",
        (EAST_FACE + 0.22, -DOOR_Z, GROUND + 0.05),
        (0.4, DOOR_HALF * 2 + 0.2, 0.08),
        wood_m,
    )
    return frame_ob, leaf, glass, stoop, transom


def _west_door(timber_m, glass_m):
    """West door, same construction, hinged on its north stile."""
    x = X0 - 0.16
    thick = 0.14
    gap = 0.012
    leaf_half = WEST_DOOR_HALF - 0.035
    y0, y1 = 0.02, WEST_DOOR_H - 0.06
    hinge_z = WEST_DOOR_Z - leaf_half
    latch_z = WEST_DOOR_Z + leaf_half
    frame = bmesh.new()
    jamb = 0.06
    lining = 0.12
    _add_box_bm(frame, x, -(hinge_z - gap - jamb * 0.5), (y0 + WEST_DOOR_H) * 0.5, lining, jamb, WEST_DOOR_H)
    _add_box_bm(frame, x, -(latch_z + gap + jamb * 0.5), (y0 + WEST_DOOR_H) * 0.5, lining, jamb, WEST_DOOR_H)
    _add_box_bm(frame, x, -WEST_DOOR_Z, WEST_DOOR_H - 0.04, lining, leaf_half * 2 + gap * 2 + jamb * 2, 0.08)
    frame_ob = _obj_from_bm("olli_wd_frame", frame, timber_m)
    leaf, glass = _door_leaf(
        "bay_ollivanders__door_west",
        hinge_z,
        latch_z,
        x,
        y0,
        y1,
        thick,
        -1.0,
        timber_m,
        glass_m,
    )
    return frame_ob, leaf, glass


def _safe_gold_text(
    body,
    loc,
    size,
    gold_m,
    rot=(math.pi / 2, 0.0, math.pi / 2),
    space_character=1.0,
    space_word=1.0,
):
    font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
    curve = bpy.data.curves.new(name=f"olli_txt_{body[:8]}", type="FONT")
    curve.body = body
    curve.size = size
    curve.extrude = 0.012
    curve.bevel_depth = 0.0012
    if hasattr(curve, "bevel_resolution"):
        curve.bevel_resolution = 1
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.space_character = space_character
    curve.space_word = space_word
    # Solid glyphs. FRONT left the letters open; a text box is still rejected below.
    if hasattr(curve, "fill_mode"):
        curve.fill_mode = "BOTH"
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
    doomed = [f for f in bm.faces if f.calc_area() > 0.35]
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
        bm.to_mesh(mesh_ob.data)
    bm.free()
    mesh_ob.data.update()
    bb = [mesh_ob.matrix_world @ Vector(c) for c in mesh_ob.bound_box]
    xs, ys, zs = [v.x for v in bb], [v.y for v in bb], [v.z for v in bb]
    # World Y is the inscription length along the east band, not the cap height.
    ok = (
        max(xs) - min(xs) < 0.25
        and 0.4 < max(ys) - min(ys) < 8.0
        and 0.08 < max(zs) - min(zs) < 0.7
        and len(mesh_ob.data.vertices) > 20
    )
    if not ok:
        print(
            "lettering rejected",
            round(max(xs) - min(xs), 3),
            round(max(ys) - min(ys), 3),
            round(max(zs) - min(zs), 3),
            "verts",
            len(mesh_ob.data.vertices),
        )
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
    placed = _place_fascia_lettering(gold_m, y_c)
    if placed is None:
        placed = _cube(
            "olli_gold_bar",
            (X1 + 0.42, -(DOOR_Z + 0.2), y_c),
            (0.04, 1.6, 0.28),
            gold_m,
        )
    gold = _join([placed], "bay_ollivanders__gold", gold_m)
    return timber, gold


def _place_fascia_lettering(gold_m, y_c):
    """MAKERS OF FINE WANDS, centred in the east band and shifted toward the door."""
    south_end_z = DOOR_Z + DOOR_HALF + 0.18
    north_limit_z = Z0 + 0.42
    e_pride = EAST_FACE - X1 + 0.08
    e_depth = 0.32
    face_x = X1 + e_pride + e_depth * 0.5
    # Caps stay clear of each other. The band is about three metres, so the
    # size is chosen to fit without crushing the letters together.
    size = 0.26
    ob = _safe_gold_text(
        "MAKERS OF FINE WANDS",
        (face_x, -((Z0 + Z1) * 0.5), y_c),
        size,
        gold_m,
        space_character=1.0,
        space_word=1.45,
    )
    if ob is None:
        print("lettering failed to build")
        return None
    world = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    width = max(v.y for v in world) - min(v.y for v in world)
    room = south_end_z - north_limit_z
    if width > 1e-4 and width > room:
        bpy.data.objects.remove(ob, do_unlink=True)
        size *= room / width
        ob = _safe_gold_text(
            "MAKERS OF FINE WANDS",
            (face_x, -((Z0 + Z1) * 0.5), y_c),
            size,
            gold_m,
            space_character=1.0,
            space_word=1.45,
        )
        if ob is None:
            return None
        world = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    ob.location.x += (face_x + 0.012) - min(v.x for v in world)
    ob.location.y += (-south_end_z) - min(v.y for v in world)
    ob.location.z += y_c - (min(v.z for v in world) + max(v.z for v in world)) * 0.5
    bpy.context.view_layer.update()
    world = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    print(
        "lettering",
        round(size, 3),
        "height",
        round(max(v.z for v in world) - min(v.z for v in world), 3),
        "south_end",
        round(-min(v.y for v in world), 3),
        "north_end",
        round(-max(v.y for v in world), 3),
        "x",
        round(min(v.x for v in world), 3),
    )
    return ob


def _seat_lettering(gold, timber):
    """After the lean, sit the inscription on the east band and just past the door."""
    # The door leaf only. The bow is further south and must not drag the inscription.
    door_y = -DOOR_Z
    door = [
        v.co.y
        for v in timber.data.vertices
        if v.co.x > X1 - 0.05
        and 0.35 < v.co.z < DOOR_H - 0.05
        and door_y - 0.85 < v.co.y < door_y + 0.85
    ]
    if not door:
        print("lettering seat: door not found")
        return
    south_jamb = min(door)
    target_south = south_jamb - 0.16
    verts = gold.data.vertices
    ys = [v.co.y for v in verts]
    span = max(ys) - min(ys)
    delta = target_south - min(ys)
    north_limit = -(Z0 + 0.34)
    if max(ys) + delta > north_limit and span > 0.2:
        # Keep the south end and compress only if the corner would be overrun.
        room = north_limit - target_south
        # Squashing the line makes the letters collide. Fit by a small scale only.
        scale = max(0.94, min(1.0, room / span))
        origin = min(ys)
        for v in verts:
            v.co.y = target_south + (v.co.y - origin) * scale
        print("lettering compressed", round(scale, 3))
    else:
        for v in verts:
            v.co.y += delta
    fascia = {}
    for v in timber.data.vertices:
        if not (FASCIA_Y0 - 0.08 < v.co.z < FASCIA_Y1 + 0.08 and v.co.x > X1 - 0.05):
            continue
        key = int(v.co.y / 0.1)
        fascia[key] = v.co.x if key not in fascia else max(fascia[key], v.co.x)
    backs = {}
    for v in verts:
        key = int(v.co.y / 0.1)
        backs[key] = v.co.x if key not in backs else min(backs[key], v.co.x)
    seated = 0
    for v in verts:
        key = int(v.co.y / 0.1)
        face = fascia.get(key)
        if face is None:
            for step in range(1, 8):
                face = fascia.get(key - step)
                if face is None:
                    face = fascia.get(key + step)
                if face is not None:
                    break
        if face is None:
            continue
        back = backs.get(key, v.co.x)
        v.co.x = face + 0.014 + (v.co.x - back)
        seated += 1
    gold.data.update()
    ys = [v.co.y for v in verts]
    print(
        "lettering seated",
        seated,
        "south_y",
        round(min(ys), 3),
        "jamb",
        round(south_jamb, 3),
        "north_y",
        round(max(ys), 3),
    )


# ── Roof ────────────────────────────────────────────────────────────────────


def _tint_slate(ob):
    """Restrained course variation, and darker edges so the thickness reads."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    for face in bm.faces:
        nrm = face.normal
        center = face.calc_center_median()
        lip_layer = bm.verts.layers.float.get("roof_lip")
        lead = lip_layer is not None and all(v[lip_layer] > 1.5 for v in face.verts)
        if lead:
            col = (0.70, 0.73, 0.74)
        elif abs(nrm.z) < 0.35:
            col = (0.62, 0.66, 0.68)
        else:
            course = int(center.z * 5.5 + center.y * 0.35)
            across = int(center.x * 3.1)
            h = math.sin(course * 1.7 + across * 0.4)
            if h > 0.45:
                col = (0.90, 0.94, 0.98)
            elif h < -0.45:
                col = (0.90, 0.96, 0.90)
            else:
                col = (0.96, 0.96, 0.95)
        for loop in face.loops:
            loop[layer] = (*col, 1.0)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _reuv_slate(ob):
    """One course scale for the whole roof. Overlap runs downhill, from a shared origin.

    Edge thickness and the ridge cap use a side projection so the texture is
    not stretched across a face that has no slope.
    """
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    down = Vector((0.0, 0.0, -1.0))
    for face in bm.faces:
        nrm = face.normal.normalized()
        slope = down - nrm * down.dot(nrm)
        if slope.length < 0.25:
            for loop in face.loops:
                p = loop.vert.co
                loop[uv_layer].uv = (p.x / SLATE_TILE, p.z / SLATE_TILE)
            continue
        slope.normalize()
        across = nrm.cross(slope)
        if across.length < 1e-5:
            across = Vector((1.0, 0.0, 0.0))
        else:
            across.normalize()
        for loop in face.loops:
            p = loop.vert.co
            loop[uv_layer].uv = (p.dot(across) / SLATE_TILE, p.dot(slope) / SLATE_TILE)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _hollow_attic(timber, slate):
    """Remove interior timber that comes up through the roof.

    The attic stays an empty room. Wall framing, dormer casements and the
    boarded roof shell stay. Anything else above the tile line goes.
    """
    tops = []
    for poly in slate.data.polygons:
        if poly.normal.z < 0.45 or poly.area < 0.05:
            continue
        tops.append([slate.data.vertices[i].co.copy() for i in poly.vertices])
    if not tops:
        print("hollow attic: no roof")
        return

    def roof_z(x, y):
        best = None
        for vs in tops:
            z = _tri_height(vs, x, y)
            if z is None:
                continue
            best = z if best is None else min(best, z)
        return best

    face_e, face_w, face_s, face_n = _attic_faces()
    me = timber.data
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.verts.layers.float.get("keep_above")
    if layer is None:
        bm.free()
        print("hollow attic: keep_above missing, left the timber alone")
        return
    doomed = []
    for face in bm.faces:
        if any(v[layer] > 0.5 for v in face.verts):
            continue
        co = [v.co for v in face.verts]
        cx = sum(p.x for p in co) / len(co)
        cy = sum(p.y for p in co) / len(co)
        cz = sum(p.z for p in co) / len(co)
        if cz < Y2 + 0.35:
            continue
        # Gable posts and the rake sit on the east and west walls.
        if cx < face_w + 0.45 or cx > face_e - 0.45:
            continue
        # North and south studs stand outside the wall. Boards inside it do not.
        if cy > -face_n + 0.02 or cy < -face_s - 0.02:
            continue
        span = max(max(p.x for p in co) - min(p.x for p in co), max(p.y for p in co) - min(p.y for p in co))
        if span < 0.45:
            continue
        rz = roof_z(cx, cy)
        high = max(p.z for p in co)
        low = min(p.z for p in co)
        over = rz is not None and high > rz + 0.02
        # A board laid onto the tiles z-fights as a stripe even when it is not proud.
        on_tiles = rz is not None and abs(cz - rz) < 0.07 and abs(face.normal.z) > 0.45
        crosses = rz is not None and high > rz + 0.02 and low < rz - 0.02
        if over or on_tiles or crosses:
            doomed.append(face)
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.update()
    print("hollow attic removed", len(doomed), "faces")
    _seat_roof_shell(timber, slate)
    _sink_timber_through_roof(timber, slate)


def _roof_tops(slate):
    tops = []
    for poly in slate.data.polygons:
        if poly.normal.z < 0.45 or poly.area < 0.05:
            continue
        tops.append([slate.data.vertices[i].co.copy() for i in poly.vertices])
    return tops


def _roof_z_at(tops, x, y):
    best = None
    for vs in tops:
        z = _tri_height(vs, x, y)
        if z is None:
            continue
        best = z if best is None else min(best, z)
    return best


def _seat_roof_shell(timber, slate):
    """Keep the boarded layer under the tiles after the lean shears it.

    The shell is tagged 2. Dormers stay at 1 and are left standing on the slope.
    """
    tops = _roof_tops(slate)
    keep = timber.data.attributes.get("keep_above")
    if not tops or keep is None:
        return
    moved = 0
    for v in timber.data.vertices:
        if keep.data[v.index].value < 1.5:
            continue
        rz = _roof_z_at(tops, v.co.x, v.co.y)
        if rz is None:
            continue
        # Anything of the shell that the lean slid onto the tiles goes back under.
        # Only a vert that has actually crossed the tiles. Boards that sit
        # just under the slate are the eaves and must stay there.
        if v.co.z > rz - 0.004:
            v.co.z = rz - 0.016
            moved += 1
    timber.data.update()
    print("roof shell seated", moved)


def _tuck_under_slate(ob, slate):
    """Keep a fill from poking through the tiles after the lean."""
    tops = _roof_tops(slate)
    if not tops or ob is None:
        return
    moved = 0
    for v in ob.data.vertices:
        rz = _roof_z_at(tops, v.co.x, v.co.y)
        if rz is None or v.co.z <= rz - 0.012:
            continue
        v.co.z = rz - 0.008
        moved += 1
    ob.data.update()
    print("tucked under slate", ob.name, moved)


def _sink_timber_through_roof(timber, slate):
    """A flat board that crosses the slope shows as a stripe. Tuck the proud end under.

    Dormers and the roof shell are tagged and left alone. Wall framing that is
    already under the tiles is not moved.
    """
    tops = _roof_tops(slate)
    if not tops:
        return
    keep = timber.data.attributes.get("keep_above")
    glue_w = timber.data.attributes.get("glue_w")
    glue_e = timber.data.attributes.get("glue_e")
    moved = 0
    for v in timber.data.vertices:
        if keep is not None and keep.data[v.index].value > 0.5:
            continue
        # Gable bars stay straight on the wall. Sinking them kinks the pattern.
        if glue_w is not None and glue_w.data[v.index].value > 0.004:
            continue
        if glue_e is not None and glue_e.data[v.index].value > 0.004:
            continue
        if v.co.z < Y2 + 0.2:
            continue
        rz = _roof_z_at(tops, v.co.x, v.co.y)
        if rz is None or v.co.z <= rz - 0.02:
            continue
        v.co.z = rz - 0.05
        moved += 1
    timber.data.update()
    print("sunk timber through roof", moved)


def _slate_from_bm(name, bm, mat, lip, lead=()):
    """Slate mesh. `lip` verts keep their faces when the lean-folded rim is dropped.

    `lead` verts are also kept, and tinted as flashing rather than slate.
    """
    bm.verts.index_update()
    lip_idx = [v.index for v in bm.verts if v in lip]
    lead_idx = [v.index for v in bm.verts if v in lead]
    ob = _obj_from_bm(name, bm, mat)
    me = ob.data
    if "roof_lip" not in me.attributes:
        me.attributes.new("roof_lip", "FLOAT", "POINT")
    attr = me.attributes["roof_lip"]
    for i in lip_idx:
        attr.data[i].value = 1.0
    for i in lead_idx:
        attr.data[i].value = 2.0
    return ob


def _main_roof(slate_m, timber_m, stone_m, plaster_m=None):
    """Closed roof: slate skin, perpendicular thickness, soffit, fascia and barge.

    The outer corners stay where they are, so the pitch, ridge and overhangs
    do not move. The thickness runs along each slope normal and the two
    slopes meet at the ridge. Edge boards tuck under a slate lip, so the
    gable no longer opens into a triangular gap.
    """
    rm = _roof_metrics()
    x_w, x_e = rm["face_w"] - rm["barge"], rm["face_e"] + rm["barge"]
    z_n, z_s = rm["z_n"], rm["z_s"]
    eaves_h = rm["eaves_h"]
    ridge = rm["ridge"]
    mid_z = rm["mid_z"]
    # Perpendicular build-up. The slate lip is the part that catches light.
    depth = 0.18
    lip_d = 0.034
    board_out = 0.026
    board_t = 0.058
    board_top = 0.012
    board_drop = 0.05

    nw = Vector((x_w, -z_n, eaves_h))
    ne = Vector((x_e, -z_n, eaves_h))
    se = Vector((x_e, -z_s, eaves_h))
    sw = Vector((x_w, -z_s, eaves_h))
    rw = Vector((x_w, -mid_z, ridge))
    re = Vector((x_e, -mid_z, ridge))

    def _up(a, b, c):
        n = (b - a).cross(c - a)
        if n.length_squared < 1e-8:
            return Vector((0.0, 0.0, 1.0))
        n.normalize()
        if n.z < 0.0:
            n.negate()
        return n

    n_north = _up(nw, ne, re)
    n_south = _up(sw, rw, re)
    nu, nv = 14, 8

    def grid(p00, p10, p11, p01):
        rows = []
        for j in range(nv + 1):
            v = j / nv
            row = []
            a = p00.lerp(p01, v)
            b = p10.lerp(p11, v)
            for i in range(nu + 1):
                row.append(a.lerp(b, i / nu))
            rows.append(row)
        return rows

    def shift(rows, normal, dist):
        return [[p - normal * dist for p in row] for row in rows]

    # North: eave west/east, then ridge west/east. South the same.
    gN = grid(nw, ne, re, rw)
    gS = grid(sw, se, re, rw)

    sbm = bmesh.new()
    lip = set()

    def SV(co, edge=False):
        v = sbm.verts.new(co)
        if edge:
            lip.add(v)
        return v

    def squad(a, b, c, d, outward):
        vs = [a, b, c, d]
        face = sbm.faces.new(vs)
        nrm = (b.co - a.co).cross(c.co - a.co)
        if nrm.dot(outward) < 0.0:
            face.normal_flip()
        return face

    def slope_mesh(rows, normal):
        verts = [[SV(p, edge=(i in (0, nu) or j in (0, nv))) for i, p in enumerate(row)] for j, row in enumerate(rows)]
        inner = [
            [SV(p, edge=(i in (0, nu) or j in (0, nv))) for i, p in enumerate(row)]
            for j, row in enumerate(shift(rows, normal, lip_d))
        ]
        for j in range(nv):
            for i in range(nu):
                squad(verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i], normal)
                squad(inner[j][i], inner[j + 1][i], inner[j + 1][i + 1], inner[j][i + 1], -normal)
        # Thickness of the covering on the eaves and the rakes. The ridge is capped.
        for i in range(nu):
            squad(verts[0][i], inner[0][i], inner[0][i + 1], verts[0][i + 1], -normal)
        for j in range(nv):
            squad(verts[j][0], verts[j + 1][0], inner[j + 1][0], inner[j][0], Vector((-1.0, 0.0, 0.0)))
            squad(verts[j][nu], inner[j][nu], inner[j + 1][nu], verts[j + 1][nu], Vector((1.0, 0.0, 0.0)))
        return verts

    vN = slope_mesh(gN, n_north)
    vS = slope_mesh(gS, n_south)

    # Ridge cap, fitted on the existing ridge and closed at both gables.
    cap_w = 0.10
    cap_h = 0.045

    def cap_section(p, edge):
        crown = SV(p + Vector((0.0, 0.0, cap_h)), True)
        north = SV(p + Vector((0.0, cap_w, -0.012)), True)
        south = SV(p + Vector((0.0, -cap_w, -0.012)), True)
        return north, crown, south

    def stri(a, b, c, outward):
        face = sbm.faces.new((a, b, c))
        nrm = (b.co - a.co).cross(c.co - a.co)
        if nrm.dot(outward) < 0.0:
            face.normal_flip()
        return face

    caps = [cap_section(gN[nv][i], True) for i in range(nu + 1)]
    for i in range(nu):
        a, b = caps[i], caps[i + 1]
        squad(a[0], b[0], b[1], a[1], Vector((0.0, 0.4, 1.0)))
        squad(a[1], b[1], b[2], a[2], Vector((0.0, -0.4, 1.0)))
    stri(caps[0][0], caps[0][2], caps[0][1], Vector((-1.0, 0.0, 0.0)))
    stri(caps[-1][0], caps[-1][1], caps[-1][2], Vector((1.0, 0.0, 0.0)))

    # First exposed course: a shallow step one slate down from each eave.
    course = SLATE_TILE / 18.0

    def course_step(rows, normal):
        for i in range(nu):
            a = rows[0][i].lerp(rows[nv][i], course / max((rows[nv][i] - rows[0][i]).length, 0.2))
            b = rows[0][i + 1].lerp(rows[nv][i + 1], course / max((rows[nv][i + 1] - rows[0][i + 1]).length, 0.2))
            lift = normal * 0.011
            qa, qb = SV(a, True), SV(b, True)
            qa2, qb2 = SV(a + lift, True), SV(b + lift, True)
            back_a = a + (rows[nv][i] - rows[0][i]).normalized() * 0.018
            back_b = b + (rows[nv][i + 1] - rows[0][i + 1]).normalized() * 0.018
            ra, rb = SV(back_a + lift, True), SV(back_b + lift, True)
            squad(qa, qb, qb2, qa2, -normal)
            squad(qa2, qb2, rb, ra, normal)

    course_step(gN, n_north)
    course_step(gS, n_south)

    # Lead flashing. The stack stays put. The apron laps the slates and tucks
    # under the stone, and a short upstand closes the wall.
    cx, cy = X0 + 0.7, -(Z0 + 1.1)
    hx, hy = 0.50, 0.575
    apron = 0.20
    upstand = 0.10
    tuck = 0.035
    lead = set()

    def on_roof(x, y, lift=0.016):
        return Vector((x, y, rm["height_at"](-y) + lift))

    def LV(co):
        v = SV(co, True)
        lead.add(v)
        return v

    def flash_side(inner_a, inner_b, outer_a, outer_b, up_out):
        # Apron from inside the stone face out onto the slates, with a lip.
        ia, ib = LV(inner_a), LV(inner_b)
        oa, ob = LV(outer_a), LV(outer_b)
        squad(ia, ib, ob, oa, Vector((0.0, 0.0, 1.0)))
        lift = Vector((0.0, 0.0, 0.008))
        edge_a, edge_b = LV(outer_a + lift), LV(outer_b + lift)
        squad(oa, ob, edge_b, edge_a, Vector((0.0, 0.0, 1.0)))
        # Upstand just outside the stone, so the lead is visible against it.
        ua, ub = LV(inner_a + Vector((0.0, 0.0, upstand))), LV(inner_b + Vector((0.0, 0.0, upstand)))
        squad(ia, ib, ub, ua, up_out)

    x_w, x_e = cx - hx, cx + hx
    y_n, y_s = cy + hy, cy - hy
    flash_side(
        on_roof(x_w + tuck, y_n - tuck), on_roof(x_e - tuck, y_n - tuck),
        on_roof(x_w - 0.02, y_n + apron), on_roof(x_e + 0.02, y_n + apron),
        Vector((0.0, 1.0, 0.0)),
    )
    flash_side(
        on_roof(x_e - tuck, y_s + tuck), on_roof(x_w + tuck, y_s + tuck),
        on_roof(x_e + 0.02, y_s - apron), on_roof(x_w - 0.02, y_s - apron),
        Vector((0.0, -1.0, 0.0)),
    )
    flash_side(
        on_roof(x_w + tuck, y_n - tuck), on_roof(x_w + tuck, y_s + tuck),
        on_roof(x_w - apron, y_n + 0.02), on_roof(x_w - apron, y_s - 0.02),
        Vector((-1.0, 0.0, 0.0)),
    )
    flash_side(
        on_roof(x_e - tuck, y_s + tuck), on_roof(x_e - tuck, y_n - tuck),
        on_roof(x_e + apron, y_s - 0.02), on_roof(x_e + apron, y_n + 0.02),
        Vector((1.0, 0.0, 0.0)),
    )

    roof = _slate_from_bm("olli_roof_main", sbm, slate_m, lip, lead)

    # Boarded underside, fascia and bargeboards. Grain follows each board.
    tbm = bmesh.new()

    def TV(co):
        return tbm.verts.new(co)

    def tquad(a, b, c, d, outward):
        face = tbm.faces.new((a, b, c, d))
        nrm = (b.co - a.co).cross(c.co - a.co)
        if nrm.dot(outward) < 0.0:
            face.normal_flip()
        return face

    def soffit(rows, normal):
        # Reach the back of the fascia and both bargeboards, so the underside
        # meets the boards instead of stopping short of them.
        bot = []
        # The board's inner face sits board_out outside the slate. Tuck the soffit into it.
        reach = board_out + 0.006
        slope_len = max((rows[nv][0] - rows[0][0]).length, 0.2)
        eave_over = reach / slope_len
        for j in range(nv + 1):
            vt = j / nv
            t = -eave_over if j == 0 else vt
            line_w = rows[0][0].lerp(rows[nv][0], t)
            line_e = rows[0][nu].lerp(rows[nv][nu], t)
            span = line_e - line_w
            cut = reach / max(span.length, 0.2)
            bot.append([])
            for i in range(nu + 1):
                u = -cut + (1.0 + 2.0 * cut) * (i / nu)
                p = line_w.lerp(line_e, u) - normal * depth
                bot[j].append(TV(p))
        for j in range(nv):
            for i in range(nu):
                tquad(bot[j][i], bot[j][i + 1], bot[j + 1][i + 1], bot[j + 1][i], -normal)
        return bot

    sof_n = soffit(gN, n_north)
    sof_s = soffit(gS, n_south)
    # The two soffits meet on a ridge board.
    for i in range(nu):
        tquad(sof_n[nv][i], sof_s[nv][i], sof_s[nv][i + 1], sof_n[nv][i + 1], Vector((0.0, 0.0, -1.0)))

    def board_run(samples, outward, pendant_at, cap_ends=(0, -1)):
        """A fascia or bargeboard. `samples` are points on the slate edge."""
        outer = []
        inner = []
        for p, normal in samples:
            top = p - normal * board_top
            bot = p - normal * (depth + board_drop)
            outer.append((TV(top + outward * board_out), TV(bot + outward * board_out)))
            inner.append(
                (
                    TV(top + outward * (board_out + board_t)),
                    TV(bot + outward * (board_out + board_t)),
                )
            )
        for i in range(len(samples) - 1):
            tquad(outer[i][0], outer[i + 1][0], outer[i + 1][1], outer[i][1], outward)
            tquad(inner[i][0], inner[i][1], inner[i + 1][1], inner[i + 1][0], -outward)
            tquad(outer[i][0], inner[i][0], inner[i + 1][0], outer[i + 1][0], samples[i][1])
            tquad(outer[i][1], outer[i + 1][1], inner[i + 1][1], inner[i][1], -samples[i][1])
        # Close the run ends that are not mitred into another board.
        for i in cap_ends:
            sign = -1.0 if i == 0 else 1.0
            along = samples[min(i + 1, len(samples) - 1)][0] - samples[max(i - 1, 0)][0]
            if along.length > 1e-6:
                along.normalize()
            tquad(outer[i][0], outer[i][1], inner[i][1], inner[i][0], along * sign)
        for idx, length in pendant_at:
            top = outer[idx][1].co
            tip = top - Vector((0.0, 0.0, length)) + outward * 0.01
            half = outward.cross(Vector((0.0, 0.0, 1.0)))
            if half.length < 1e-6:
                half = Vector((1.0, 0.0, 0.0))
            half = half.normalized() * 0.045
            a, b, c = TV(top - half), TV(top + half), TV(tip)
            face = tbm.faces.new((a, b, c))
            nrm = (b.co - a.co).cross(c.co - a.co)
            if nrm.dot(outward) < 0.0:
                face.normal_flip()
        return outer, inner

    def tri(p, q, r, hint):
        face = tbm.faces.new((p, q, r))
        nrm = (q.co - p.co).cross(r.co - p.co)
        if nrm.dot(hint) < 0.0:
            face.normal_flip()
        return face

    def trim_ridge(samples, at_start, dist):
        """Pull the ridge end of a barge back so the apex point can take the peak."""
        if at_start:
            origin, toward = samples[0][0], samples[1][0]
            normal = samples[0][1]
            step = toward - origin
            moved = origin + step.normalized() * dist if step.length > dist else toward
            return [(moved, normal)] + list(samples[1:])
        origin, toward = samples[-1][0], samples[-2][0]
        normal = samples[-1][1]
        step = toward - origin
        moved = origin + step.normalized() * dist if step.length > dist else toward
        return list(samples[:-1]) + [(moved, normal)]

    def apex_point(ridge, eave_a, eave_b, normal_a, normal_b, outward):
        """One timber point. The bargeboards run into it instead of stopping short."""
        reach = 0.42
        outer = outward * (board_out + board_t + 0.002)
        # Lap back over the ridge cap so the gable end does not show a slit of sky.
        inner = outward * -0.07
        tip = ridge + Vector((0.0, 0.0, cap_h + 0.006))
        foot_a = ridge + (eave_a - ridge).normalized() * reach - normal_a * board_top
        foot_b = ridge + (eave_b - ridge).normalized() * reach - normal_b * board_top
        # Bite down into the boards so the point is not a fin sitting on top.
        foot_a_low = foot_a - normal_a * 0.055
        foot_b_low = foot_b - normal_b * 0.055
        tip_low = ridge - Vector((0.0, 0.0, 0.01))

        def pair(co):
            return TV(co + outer), TV(co + inner)

        ot, it = pair(tip)
        oa, ia = pair(foot_a)
        ob, ib = pair(foot_b)
        ot2, it2 = pair(tip_low)
        oa2, ia2 = pair(foot_a_low)
        ob2, ib2 = pair(foot_b_low)
        tri(oa, ot, ob, outward)
        tri(oa2, ob2, ot2, outward)
        tri(oa, ob, ob2, outward)
        tri(oa, ob2, oa2, outward)
        tri(ia, ib, it, -outward)
        tri(ia2, it2, ib2, -outward)
        tri(ia, ib2, ib, -outward)
        tri(ia, ia2, ib2, -outward)
        tquad(ot, it, ia, oa, normal_a)
        tquad(ot, oa, oa2, ot2, normal_a)
        tquad(ot2, oa2, ia2, it2, normal_a)
        tquad(ot, ob, ib, it, normal_b)
        tquad(ot, ot2, ob2, ob, normal_b)
        tquad(ot2, it2, ib2, ob2, normal_b)
        tquad(oa, ia, ib, ob, Vector((0.0, 0.0, -1.0)))
        tquad(oa2, ob2, ib2, ia2, Vector((0.0, 0.0, -1.0)))

    def edge_samples(rows, normal, count):
        out = []
        for j in range(count + 1):
            t = j / count
            out.append((rows[0][0].lerp(rows[nv][0], t), normal))
        return out

    def tuck_ends(samples):
        """Stop a fascia where the bargeboard's inner face takes the corner."""
        a = samples[0][0]
        b = samples[-1][0]
        span = (b - a).length
        # Extend into the back of the bargeboard, which sits just outside the slate.
        cut = -(board_out + 0.004) / max(span, 0.2)
        last = len(samples) - 1
        tucked = []
        for i, (_point, normal) in enumerate(samples):
            t = cut + (1.0 - 2.0 * cut) * (i / max(last, 1))
            tucked.append((a.lerp(b, t), normal))
        return tucked

    # West and east bargeboards stop short of the ridge. A single point closes it.
    board_run(
        trim_ridge(edge_samples(gN, n_north, nv), False, 0.40),
        Vector((-1.0, 0.0, 0.0)),
        [(0, 0.28)],
    )
    board_run(
        trim_ridge(list(reversed(edge_samples(gS, n_south, nv))), True, 0.40),
        Vector((-1.0, 0.0, 0.0)),
        [(nv, 0.28)],
    )
    apex_point(rw, nw, sw, n_north, n_south, Vector((-1.0, 0.0, 0.0)))
    board_run(
        trim_ridge([(gN[j][nu], n_north) for j in range(nv + 1)], False, 0.40),
        Vector((1.0, 0.0, 0.0)),
        [(0, 0.28)],
    )
    board_run(
        trim_ridge([(gS[j][nu], n_south) for j in range(nv, -1, -1)], True, 0.40),
        Vector((1.0, 0.0, 0.0)),
        [(nv, 0.28)],
    )
    apex_point(re, ne, se, n_north, n_south, Vector((1.0, 0.0, 0.0)))
    # Fascia along the horizontal eaves, butted into the bargeboards.
    board_run(
        tuck_ends([(gN[0][i], n_north) for i in range(nu + 1)]),
        Vector((0.0, 1.0, 0.0)),
        [],
    )
    board_run(
        tuck_ends([(gS[0][i], n_south) for i in range(nu, -1, -1)]),
        Vector((0.0, -1.0, 0.0)),
        [],
    )
    # The tquad of a pendant used a repeated vert. Drop the empty faces.
    tbm.faces.ensure_lookup_table()
    dead = [f for f in tbm.faces if f.calc_area() < 1e-8]
    if dead:
        bmesh.ops.delete(tbm, geom=dead, context="FACES")
    loose = [v for v in tbm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(tbm, geom=loose, context="VERTS")
    shell = _obj_from_bm("olli_roof_shell", tbm, timber_m)
    for poly in shell.data.polygons:
        poly.use_smooth = False
    _bevel(shell, width=0.004, segments=1, angle=52)
    for poly in shell.data.polygons:
        poly.use_smooth = False
    board_attr = shell.data.attributes.new("roof_board", "FLOAT", "POINT")
    for item in board_attr.data:
        item.value = 1.0

    return roof, shell, []


def _hay_texture(mat):
    """Straw fibers on the eaves fill, so the stills match the thatch packing."""
    path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "public",
        "textures",
        "ollivanders",
        "hay_diff.jpg",
    )
    if not os.path.isfile(path) or not mat.use_nodes:
        return
    img = bpy.data.images.load(path, check_existing=True)
    try:
        img.colorspace_settings.name = "sRGB"
    except (TypeError, AttributeError):
        pass
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        return
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.location = (-300, 200)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])


def _eave_packing(hay_m):
    """The boarded soffit closes the eaves. Keep the hay node buried so it cannot show."""
    return _cube(
        "bay_ollivanders__hay",
        (X0 + 0.2, -(Z0 + 0.2), -2.0),
        (0.04, 0.04, 0.04),
        hay_m,
    )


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
    # Near-white multipliers — PBR maps carry HL weathering (stone/timber/slate/plaster)
    stone_m = _mat("bay_ollivanders_stone", (0.90, 0.92, 0.94), 0.88)
    timber_m = _mat("bay_ollivanders_timber", (0.78, 0.62, 0.46), 0.7)
    slate_m = _mat("bay_ollivanders_slate", (0.86, 0.88, 0.90), 0.78)
    # Old grey-green glass — soft transmission, restrained interior warmth
    glass_m = _mat("bay_ollivanders_glass", (0.34, 0.42, 0.40), 0.1, 0.0, 0.06, 0.38)
    iron_m = _mat("bay_ollivanders_iron", (0.14, 0.14, 0.15), 0.58, 0.85)
    wood_m = _mat("bay_ollivanders_wood", (0.42, 0.30, 0.20), 0.78)
    leaf_m = _mat("bay_ollivanders_leaf", (0.2, 0.4, 0.16), 0.88)
    moss_m = _mat("bay_ollivanders_moss", (0.28, 0.42, 0.22), 0.95)
    bloom_m = _mat("bay_ollivanders_bloom", (0.5, 0.32, 0.65), 0.7)
    hay_m = _mat("bay_ollivanders_hay", (0.78, 0.62, 0.28), 0.96)
    gold_m = _mat("bay_ollivanders_gold", (0.78, 0.58, 0.24), 0.42, 0.55, emit=0.12)
    sage_m = _mat("bay_ollivanders_sage", (0.50, 0.64, 0.72), 0.9)
    plaster_m = _mat("bay_ollivanders_plaster", (0.96, 0.93, 0.86), 0.92)
    paint_m = _mat("bay_ollivanders_paint", (0.32, 0.18, 0.12), 0.68)
    ink_m = _mat("bay_ollivanders_ink", (0.07, 0.11, 0.09), 0.62)

    # 1) Hollow two-storey stone shell; SE corner open so glass is the wall
    stone = _stone_shell(stone_m)

    # 2) Attic jetty past stone; N/S walls meet roof eaves
    p3, t3, attic_win_y, attic_win_h, attic_face_e, attic_face_w = _attic_under_roof(
        timber_m, plaster_m
    )

    # 3) Windows — SE bow; north windows on east surface; attic twins + roof dormers
    bow_t, bow_g, bow_s, bow_boxes = _se_bow(timber_m, glass_m, None, slate_m)
    left_t, left_g, left_hood = _left_ground_bay(timber_m, glass_m, slate_m)
    # Openings are the boolean cuts: east mid 0.95×1.15, each gable window 1.05×1.15.
    mid_plan = (Z0 + Z1) * 0.5
    open_h = 1.15
    c_mid = _opening_casement(
        "east_mid", EAST_FACE, LEFT_Z, Y1 + STOREY * 0.5, 0.95, open_h, 1.0, timber_m, glass_m
    )
    c_en = _opening_casement(
        "east_attic_n", attic_face_e + 0.02, mid_plan - 1.0, attic_win_y, 1.05, open_h, 1.0, timber_m, glass_m
    )
    c_es = _opening_casement(
        "east_attic_s", attic_face_e + 0.02, mid_plan + 1.0, attic_win_y, 1.05, open_h, 1.0, timber_m, glass_m
    )
    c_wn = _opening_casement(
        "west_attic_n", attic_face_w - 0.02, mid_plan - 1.0, attic_win_y, 1.05, open_h, -1.0, timber_m, glass_m
    )
    c_ws = _opening_casement(
        "west_attic_s", attic_face_w - 0.02, mid_plan + 1.0, attic_win_y, 1.05, open_h, -1.0, timber_m, glass_m
    )
    casement_fixed = []
    casement_leaves = []
    for frame, hood, leaves in (c_mid, c_en, c_es, c_wn, c_ws):
        casement_fixed.extend((frame, hood))
        casement_leaves.extend(leaves)
    gable_e = _gable_framing(attic_face_e, 1.0, attic_win_y, open_h, 0.525, timber_m, "olli_gable_frame_e")
    gable_w = _gable_framing(attic_face_w, -1.0, attic_win_y, open_h, 0.525, timber_m, "olli_gable_frame_w")
    s_t, s_g, s_h, s_p, s_leaves = _roof_dormers(timber_m, glass_m, slate_m, plaster_m, side="south")
    n_t, n_g, n_h, n_p, n_leaves = _roof_dormers(timber_m, glass_m, slate_m, plaster_m, side="north")
    casement_leaves.extend(s_leaves)
    casement_leaves.extend(n_leaves)

    door_frame, door_leaf, door_glass, stoop, door_transom = _door(timber_m, glass_m, stone_m)
    wd_frame, wd_leaf, wd_glass = _west_door(timber_m, glass_m)
    casement_leaves.extend((door_leaf, door_glass, wd_leaf, wd_glass))
    fascia_t, gold = _street_fascia(timber_m, gold_m)
    jetty_t = _jetty_fascia(timber_m)
    # North mirrors south face offset (lean-compensated via fascia / attic pride)
    south_w = _side_w_stripes(timber_m, Z1 + 0.16, "olli_south_w", X0 + 0.35, _X_SOUTH_MEET - 0.25)
    north_w = _side_w_stripes(timber_m, Z0 - 0.16, "olli_north_w", X0 + 0.35, X1 - 0.35)
    corners = _corner_posts(timber_m)
    import sys
    sys.path.insert(0, os.path.dirname(__file__))
    import ollivanders_interior

    wall_t = 0.36
    north_c = -(Z0 - wall_t * 0.5 + 0.02)
    south_c = -((Z1 + SOUTH_FACE) * 0.5)
    south_th = SOUTH_FACE - Z1 + 0.02
    east_c = (X1 + EAST_FACE) * 0.5
    east_th = EAST_FACE - X1 + 0.02
    west_c = X0 - wall_t * 0.5 + 0.02
    (
        sage, wood, interior_timber, stair_stone, ink, gilt, lamp_roof, lamp_desk, shade,
        joinery, stock, cloth, art, furn_stock, furn_counter, furn_left, furn_lamp, furn_south,
    ) = ollivanders_interior.build_interior(
        {
            "east": east_c - east_th * 0.5,
            "west": west_c + wall_t * 0.5,
            "north": north_c - wall_t * 0.5,
            "south": south_c + south_th * 0.5,
            "attic": Y2,
            "balcony": Y1,
            "sill": SILL_H,
            "door_e": (-DOOR_Z, DOOR_HALF, DOOR_H * 0.5, DOOR_H + 0.36),
            "door_w": (-WEST_DOOR_Z, WEST_DOOR_HALF, WEST_DOOR_H * 0.5, WEST_DOOR_H),
            "windows": (
                ("olli_in_cut_ne_lo", -LEFT_Z, 1.54, 0.50, 0.60),
                ("olli_in_cut_ne_hi", -LEFT_Z, Y1 + STOREY * 0.5, 0.42, 0.52),
            ),
            "bow": (BOW_CX, -BOW_CZ, R_BOW - 0.12, BOW_ANG0, BOW_ANG1),
            "chimney": (X0 + 0.7, -(Z0 + 1.1), 1.0, 1.15),
        },
        timber_m,
        wood_m,
        sage_m,
        stone_m,
        gold_m,
        ink_m,
    )
    _project_wall_uv(sage, PLASTER_TILE)
    roof, eaves, barge_fills = _main_roof(slate_m, timber_m, stone_m, plaster_m)
    # The boarded layer under the tiles is the roof, not attic clutter.
    _tag_keep_above(eaves, 2.0)
    iron, moss, leaf, bloom = _dress(iron_m, leaf_m, moss_m, bloom_m)
    hay = _eave_packing(hay_m)

    plaster = _join([p3, s_p, n_p] + barge_fills, "bay_ollivanders__plaster", plaster_m)
    plaster.name = "bay_ollivanders__plaster"
    timber_parts = [
        t3,
        bow_t,
        left_t,
        gable_e,
        gable_w,
        s_t,
        n_t,
        door_frame,
        wd_frame,
        fascia_t,
        jetty_t,
        south_w,
        north_w,
        corners,
        eaves,
    ] + casement_fixed + interior_timber
    for ob in timber_parts:
        if ob is not None and "interior" not in ob.data.attributes:
            ob.data.attributes.new("interior", "FLOAT", "POINT")
    timber = _join(timber_parts, "bay_ollivanders__timber", timber_m)
    glass = _join(
        [ob for ob in (bow_g, left_g, s_g, n_g, door_transom) if ob is not None],
        "bay_ollivanders__glass",
        glass_m,
    )
    for _slate_part in (roof, bow_s, left_hood, s_h, n_h):
        if _slate_part is not None and "roof_lip" not in _slate_part.data.attributes:
            _slate_part.data.attributes.new("roof_lip", "FLOAT", "POINT")
    slate = _join(
        [roof, bow_s, left_hood, s_h, n_h],
        "bay_ollivanders__slate",
        slate_m,
    )
    _reuv_slate(slate)
    if bow_boxes is not None:
        bpy.data.objects.remove(bow_boxes, do_unlink=True)
    wood.name = "bay_ollivanders__wood"
    # Stoop is stone — join into stone mesh (same rocky UV family)
    stone_parts = [stone, stoop]
    if stair_stone is not None:
        stone_parts.append(stair_stone)
    stone = _join(stone_parts, "bay_ollivanders__stone", stone_m)
    _reuv_stone(stone)
    # London stack: four clay pots on the stone coping, bottoms touching the cap.
    pot_base = RIDGE_H + 0.35 + 0.13
    pot_xy = (X0 + 0.7, -(Z0 + 1.1))
    pots = []
    for i, (dx, dy, height) in enumerate(
        ((-0.22, -0.26, 0.42), (0.22, -0.24, 0.56), (-0.20, 0.26, 0.48), (0.24, 0.24, 0.64))
    ):
        px, py = pot_xy[0] + dx, pot_xy[1] + dy
        pots.append(_cylinder(f"olli_pot_collar_{i}", (px, py, pot_base + 0.025), 0.105, 0.05, paint_m))
        pots.append(_cylinder(f"olli_pot_shaft_{i}", (px, py, pot_base + 0.05 + height * 0.5), 0.078, height, paint_m))
        pots.append(
            _cylinder(
                f"olli_pot_lip_{i}",
                (px, py, pot_base + 0.05 + height + 0.02),
                0.098,
                0.04,
                paint_m,
            )
        )
    paint = _join(pots, "bay_ollivanders__paint", paint_m)

    stone.name = "bay_ollivanders__stone"
    sage.name = "bay_ollivanders__sage"
    plaster.name = "bay_ollivanders__plaster"
    hay.name = "bay_ollivanders__hay"
    moss.name = "bay_ollivanders__moss"
    leaf.name = "bay_ollivanders__leaf"
    bloom.name = "bay_ollivanders__bloom"
    gold.name = "bay_ollivanders__gold"
    ink.name = "bay_ollivanders__ink"
    gilt.name = "bay_ollivanders__gilt"
    iron.name = "bay_ollivanders__iron"

    lid = bpy.data.objects.get("bay_ollivanders__counter_lid")
    parts = [plaster, timber, stone, slate, paint, glass, iron, wood, leaf, moss, bloom, gold, gilt, sage, hay, ink, lamp_roof, lamp_desk, shade, joinery, furn_stock, furn_counter, furn_left, furn_lamp, furn_south, stock, cloth, art]
    if lid is not None:
        parts.append(lid)
    parts.extend(casement_leaves)
    # The fitted interior is measured against the masonry after the lean.
    import numpy as np

    seat_parts = [sage, wood, gilt, ink, lamp_roof, lamp_desk, shade, joinery, furn_stock, furn_left, furn_lamp, furn_south, stock, cloth, art]
    seat_before = {}
    for ob in seat_parts:
        if ob is None or ob.type != "MESH":
            continue
        co = np.empty(len(ob.data.vertices) * 3, dtype=np.float32)
        ob.data.vertices.foreach_get("co", co)
        seat_before[ob.name] = co
    # One shared HL lean so wall corners + windows tilt together (no opened gaps)
    _whimsy_lean_parts(parts, amount=0.22, seed=19)
    in_w, in_e = west_c + wall_t * 0.5, east_c - east_th * 0.5
    in_n, in_s = north_c - wall_t * 0.5, south_c + south_th * 0.5
    # The chimney breast fills the north-west corner. No wall is measured behind it.
    chim_e, chim_s = X0 + 1.30, -(Z0 + 1.78)
    far = 1e6
    _seat_interior_on_stone(
        _tri_bvh(stone),
        seat_parts,
        seat_before,
        (
            ("x", in_w, 1.0, in_s, in_n, chim_s, far),
            ("x", in_e, -1.0, in_s, in_n, far, far),
            ("y", in_s, 1.0, in_w, in_e, far, far),
            ("y", in_n, -1.0, in_w, in_e, -far, chim_e),
        ),
        Y2 + 0.3,
    )
    lid_pivot = bpy.data.objects.get("olli_pivot_counter_lid")
    if lid_pivot is not None:
        hinge = lid_pivot.location
        ox, oy = _whimsy_offset(hinge.x, hinge.y, hinge.z, 0.22, 19)
        lid_pivot.location.x += ox
        lid_pivot.location.y += oy
    _tuck_under_slate(hay, slate)
    # The west attic bow was covering the centre post. Flatten it before the glue.
    _flatten_west_attic(plaster, timber, z_ref=attic_win_y)
    _tuck_west_rake(plaster, timber, slate)
    # North fascia / W / attic studs: lean sinks or floats them — glue back onto the wall
    _glue_north_wood(timber, stone, plaster)
    _glue_south_wood(timber, stone)
    _glue_gable_wood(timber, plaster)
    _rigidify_casements(casement_leaves)
    _shift_west_casements(casement_leaves)
    _trim_north_roof_penetration(plaster, slate, clearance=0.10, drop_cap=0.70)
    # Timber is not shaved onto the tiles. That left the stripes. The hollow
    # pass removes boards that enter the roof instead.
    _hollow_attic(timber, slate)
    _seat_lettering(gold, timber)
    # Drop only the near-vertical rim the lean folds up. Slate edges, the
    # ridge cap and the flashing are tagged and stay.
    me = slate.data
    bm = bmesh.new()
    bm.from_mesh(me)
    lip_layer = bm.verts.layers.float.get("roof_lip")
    doomed = []
    for face in bm.faces:
        if lip_layer is not None and all(v[lip_layer] > 0.5 for v in face.verts):
            continue
        if abs(face.normal.z) < 0.18:
            doomed.append(face)
    if doomed:
        bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    _reuv_slate(slate)
    _reuv_stone(stone)
    _reuv_plaster(plaster)
    _reuv_timber(timber)
    _reuv_glass(glass)
    for leaf in casement_leaves:
        if leaf.name.endswith("__timber"):
            _reuv_timber(leaf)
            _weather_timber(leaf)
        elif leaf.name.endswith("__glass"):
            _reuv_glass(leaf)
    for part in parts:
        _ensure_uvs(part)
        if part.name not in ("bay_ollivanders__stock", "bay_ollivanders__cloth", "bay_ollivanders__wood"):
            _paint_white(part)
        try:
            bpy.ops.object.select_all(action="DESELECT")
            part.select_set(True)
            bpy.context.view_layer.objects.active = part
            # Angle-limited smooth keeps thin W bars / mullions rectangular
            if part.name.endswith("__timber") or part.name.endswith("__slate"):
                try:
                    # Slate edges and barge arrises stay crisp. The slopes still shade.
                    angle = 35 if part.name.endswith("__slate") else 28
                    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
                except Exception:
                    bpy.ops.object.shade_flat()
            else:
                bpy.ops.object.shade_smooth()
        except Exception:
            for poly in part.data.polygons:
                poly.use_smooth = True
    _tint_shop_walls(sage)
    # Flat paint. Smooth shading was turning every wall seam into a stripe.
    for poly in sage.data.polygons:
        poly.use_smooth = False
    sage.data.update()
    _tint_slate(slate)
    # Base damp after the white vertex-colour fill. Timber weather replaces the white.
    _damp_vertex_colors(stone, reach=1.2, amount=0.22, tint=(0.90, 0.94, 1.0))
    _damp_vertex_colors(plaster, reach=0.85, amount=0.16, tint=(0.96, 0.90, 0.80))
    _weather_timber(timber)

    mn, mx = bounds(parts)
    center = ((mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2, -((mn[1] + mx[1]) / 2))
    delta = Vector((-(mn[i] + mx[i]) * 0.5 for i in range(3)))
    keep("bay_ollivanders", parts, "architecture")
    _seat_pivots(casement_leaves, delta)
    lid_pivot = bpy.data.objects.get("olli_pivot_counter_lid")
    lid_mesh = bpy.data.objects.get("bay_ollivanders__counter_lid")
    if lid_pivot is not None and lid_mesh is not None:
        # Seat the hinge on the north lip of the centred leaf. A plain delta
        # left the empty above the lid, so the leaf could not swing from it.
        corners = [lid_mesh.matrix_world @ v.co for v in lid_mesh.data.vertices]
        lid_pivot.location = (
            (min(c.x for c in corners) + max(c.x for c in corners)) * 0.5,
            max(c.y for c in corners),
            max(c.z for c in corners),
        )
        print("LIDPIVOT", tuple(round(v, 4) for v in lid_pivot.location), flush=True)
    elif lid_pivot is not None:
        lid_pivot.location = lid_pivot.location + delta
        print("LIDPIVOT", tuple(round(v, 4) for v in lid_pivot.location), flush=True)
    print(
        "directions: +X east (street), -Y south, +Y north, +Z up. "
        f"door z={DOOR_Z:.2f} south jamb z={DOOR_Z + DOOR_HALF:.2f} "
        f"north stone outer y={_north_stone_outer_y():.3f} "
        f"south stone outer y={_south_stone_outer_y():.3f}"
    )

    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
    pip_line = "export const PIPPIN_SHELL = { x: -2.7126, y: 5.1000, z: 5.5750 }\n"
    if os.path.isfile(SHOP_TS):
        with open(SHOP_TS, encoding="utf-8") as handle:
            for line in handle:
                if line.startswith("export const PIPPIN_SHELL"):
                    pip_line = line
                    break
    seen = set()
    door_rows = []
    for ob in casement_leaves:
        pid = str(ob.get("pivot_id", ""))
        if not pid.startswith("bay_ollivanders__door_") or pid in seen:
            continue
        seen.add(pid)
        door_rows.append(
            "  {{ id: '{pid}', hinge: [{hx:.4f}, {hy:.4f}, {hz:.4f}], width: {w:.3f}, height: {h:.3f}, thick: {t:.3f} }}".format(
                pid=pid,
                hx=float(ob["hinge_x"]),
                hy=float(ob["hinge_y"]),
                hz=float(ob["hinge_z"]),
                w=float(ob["leaf_w"]),
                h=float(ob["leaf_h"]),
                t=float(ob["leaf_t"]),
            )
        )
    text = (
        "/** Generated by tools/bay_ollivanders.py + bay_shops.py. Ground authored at 0. */\n"
        f"export const OLLIVANDERS_SHELL = {{ x: {center[0]:.4f}, y: {center[1]:.4f}, z: {center[2]:.4f} }}\n"
        "/** Authored hinge before centring. id matches the glTF pivot. */\n"
        "export const OLLIVANDERS_DOORS = [\n"
        + (",\n".join(door_rows) + "\n" if door_rows else "")
        + "]\n"
        f"{pip_line if pip_line.endswith(chr(10)) else pip_line + chr(10)}"
    )
    with open(SHOP_TS, "w", encoding="utf-8") as handle:
        handle.write(text)
    print("ollivanders center", center)
    print("ollivanders 3-storey: stone×2 + glass corner wall + attic Tudor (deeper sides)")
    return parts, center
