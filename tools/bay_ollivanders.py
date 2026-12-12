"""Ollivanders — HL-inspired mid-poly Blender shell (full rebuild).

Street east. Thin tall shop matching HL facade massing:
  • Floors 1–2: mossy green-grey stone; SE bow glass IS the corner wall (no stone behind)
  • Mid fascia (IP-safe gold: MAKERS OF FINE WANDS only)
  • Floor 3: half-timber jetty + twin oriels only (not mid storey)
  • Steep sagging slate roof + chimney

Footprint PLAN (−7.5..0 × 12..16.5 — deeper sides, same door frontage). Ground at 0.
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
DOOR_Z = 13.6
DOOR_HALF = 0.55
DOOR_H = 2.4
# Three street storeys (HL facade)
Y1 = GROUND + STOREY          # ground → mid fascia
Y2 = GROUND + 2 * STOREY      # stone top / half-timber jetty plate
Y3 = GROUND + 3 * STOREY      # attic plate
WALL_TOP = Y3
LEFT_Z = DOOR_Z - 1.15        # north of door — left flat windows
CORNER_X, CORNER_Z = X1, Z1
R_BOW = 1.35                  # SE cylindrical bow radius (glass = wall)
BOW_ANG0, BOW_ANG1 = 0.0, math.pi / 2
SILL_H = 0.48
FASCIA_Y0 = Y1 - 0.22
FASCIA_Y1 = Y1 + 0.38
JETTY = 0.42                  # attic jetty overhang (ref corbels)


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
    """Remove stone from the SE corner so bow glass becomes the exterior wall."""
    h = (y1 - y0) + 0.45
    mid = (y0 + y1) / 2
    # Full cylinder through the corner — clears any wall that would sit behind panes
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=56, radius=radius + 0.08, depth=h, location=(CORNER_X, -CORNER_Z, mid)
    )
    cyl = bpy.context.active_object
    cyl.name = "olli_bow_cut_cyl"
    _boolean_diff(host, cyl)
    # Clear the SE exterior quarter past the glass (east + south lips)
    _boolean_diff(
        host,
        _cube(
            "olli_bow_cut_east",
            (CORNER_X + radius * 0.7, -(CORNER_Z - radius * 0.15), mid),
            (radius * 1.5, radius * 1.1, h),
            None,
        ),
    )
    _boolean_diff(
        host,
        _cube(
            "olli_bow_cut_south",
            (CORNER_X - radius * 0.15, -(CORNER_Z + radius * 0.7), mid),
            (radius * 1.1, radius * 1.5, h),
            None,
        ),
    )
    _boolean_diff(
        host,
        _cube(
            "olli_bow_cut_wedge",
            (CORNER_X + radius * 0.55, -(CORNER_Z + radius * 0.55), mid),
            (radius * 1.4, radius * 1.4, h),
            None,
        ),
    )


def _stone_shell(stone_m):
    """Mossy stone for floors 1–2. SE corner OPEN — panes are the wall, not a cladding."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    w, d = X1 - X0, Z1 - Z0
    h = Y2 - GROUND + 0.12
    shell = _cube("olli_stone_shell", (cx, -cz, GROUND + h / 2), (w + 0.14, d + 0.14, h), stone_m)
    # Door cuts E/W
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
    # Left ground + mid window recesses (flat multi-pane, filled by timber/glass)
    _boolean_diff(
        shell,
        _cube("olli_left_cut_lo", (X1 + 0.2, -LEFT_Z, GROUND + 1.35), (0.4, 1.05, 1.65), None),
    )
    _boolean_diff(
        shell,
        _cube(
            "olli_left_cut_hi",
            (X1 + 0.2, -LEFT_Z, Y1 + STOREY * 0.5),
            (0.4, 0.95, 1.35),
            None,
        ),
    )
    # Open SE corner — cut just past glass so panes are the wall, but leave
    # stone tangents that meet the bow (avoid a white void gap on the east face)
    _cut_se_bow_opening(shell, GROUND + SILL_H - 0.02, Y2 + 0.02, R_BOW + 0.06)

    # External curb plinth flush under bow sill — same corner center, same radius family
    pbm = bmesh.new()
    _arc_panels(pbm, R_BOW + 0.04, GROUND, SILL_H - 0.04, BOW_ANG0, BOW_ANG1, 20, 0.42)
    # Corner jamb stones where east/south walls meet the bow tangents
    _add_box_bm(pbm, X1 + 0.08, -(Z1 - R_BOW - 0.08), (GROUND + SILL_H) / 2, 0.22, 0.28, SILL_H + 0.08)
    _add_box_bm(pbm, X1 - R_BOW - 0.08, -(Z1 + 0.08), (GROUND + SILL_H) / 2, 0.28, 0.22, SILL_H + 0.08)
    plinth = _obj_from_bm("olli_bow_plinth", pbm, stone_m)

    # Seal east/south faces up to the bow tangents so no white interior void shows
    seal_h = Y2 - GROUND - 0.05
    east_span = (Z1 - R_BOW - 0.12) - (Z0 + 0.15)
    east_mid = (Z0 + 0.15 + Z1 - R_BOW - 0.12) / 2
    east_pier = _cube(
        "olli_east_seal",
        (X1 + 0.1, -east_mid, GROUND + seal_h / 2),
        (0.28, max(0.8, east_span), seal_h),
        stone_m,
    )
    south_span = (X1 - R_BOW - 0.12) - (X0 + 0.15)
    south_mid = (X0 + 0.15 + X1 - R_BOW - 0.12) / 2
    south_pier = _cube(
        "olli_south_seal",
        (south_mid, -(Z1 + 0.1), GROUND + seal_h / 2),
        (max(0.8, south_span), 0.28, seal_h),
        stone_m,
    )

    # Street courses + NW quoins (stop clear of bow opening)
    sbm = bmesh.new()
    z_stop = Z1 - R_BOW - 0.2
    for i in range(1, 14):
        z = GROUND + 0.32 + i * 0.42
        if z > Y2 - 0.25:
            break
        course_d = max(1.0, (LEFT_Z + 0.25) - Z0)
        _add_box_bm(sbm, X1 + 0.07, -((Z0 + LEFT_Z) * 0.5), z, 0.15, course_d, 0.13)
    for yi in range(10):
        yy = GROUND + 0.35 + yi * 0.55
        if yy > Y2 - 0.2:
            break
        _add_box_bm(sbm, X1 - 0.1, -(Z0 + 0.2), yy, 0.38, 0.38, 0.45)
        _add_box_bm(sbm, X0 + 0.2, -(Z0 + 0.2), yy, 0.4, 0.4, 0.48)
    # Full-height side chimney mass (ref left side)
    _add_box_bm(
        sbm,
        X0 + 0.55,
        -((Z0 + Z1) * 0.5 - 0.4),
        (GROUND + Y3) / 2,
        1.1,
        1.35,
        Y3 - GROUND + 0.4,
    )
    courses = _obj_from_bm("olli_stone_courses", sbm, stone_m)

    _bend_mesh(shell, amount=0.05, seed=11)
    _bevel(shell, width=0.02, segments=2, angle=35)
    _bevel(plinth, width=0.015, segments=2, angle=40)
    _bevel(courses, width=0.012, segments=2, angle=40)
    stone = _join([shell, plinth, courses, east_pier, south_pier], "bay_ollivanders__stone", stone_m)
    return stone


# ── Half-timber upper floors ────────────────────────────────────────────────


def _attic_half_timber(timber_m, plaster_m):
    """Top floor: cream plaster + thick beams on east + south (ref side wall)."""
    y0, y1 = Y2 + 0.02, Y3 - 0.08
    ox = JETTY
    h = y1 - y0
    face_x = X1 + ox * 0.9
    face_s = Z1 + ox * 0.85
    mid_z = (Z0 + Z1) / 2
    mid_x = (X0 + X1) / 2
    main = _cube(
        "olli_attic_plaster",
        (mid_x - ox * 0.05, -mid_z, (y0 + y1) / 2),
        ((X1 - X0) + ox * 1.6, (Z1 - Z0) + ox * 0.55, h),
        plaster_m,
    )
    east_fill = _cube(
        "olli_attic_east",
        (face_x, -mid_z, (y0 + y1) / 2),
        (0.12, (Z1 - Z0) * 0.95, h - 0.08),
        plaster_m,
    )
    # South wall fill (visible long side in 3q) — proper Tudor face
    south_fill = _cube(
        "olli_attic_south",
        (mid_x, -face_s, (y0 + y1) / 2),
        ((X1 - X0) * 0.95 + ox, 0.14, h - 0.08),
        plaster_m,
    )
    plaster = _join([main, east_fill, south_fill], "olli_attic_plaster_j", plaster_m)
    tbm = bmesh.new()
    # East posts + rails
    n_posts = 7
    for i in range(n_posts):
        z = Z0 + 0.35 + i * ((Z1 - Z0 - 0.7) / max(1, n_posts - 1))
        tw = 0.16 if i in (0, n_posts - 1, n_posts // 2) else 0.12
        _add_box_bm(tbm, face_x + 0.05, -z, (y0 + y1) / 2, 0.14, tw, h - 0.05)
    for t in (0.08, 0.5, 0.92):
        _add_box_bm(tbm, face_x + 0.05, -mid_z, y0 + h * t, 0.13, (Z1 - Z0) * 0.9, 0.12)
    for i in range(0, n_posts - 1, 2):
        z0 = Z0 + 0.35 + i * ((Z1 - Z0 - 0.7) / max(1, n_posts - 1))
        z1 = Z0 + 0.35 + (i + 1) * ((Z1 - Z0 - 0.7) / max(1, n_posts - 1))
        _add_oriented_box_bm(
            tbm,
            face_x + 0.06,
            -((z0 + z1) / 2),
            y0 + h * 0.55,
            0.08,
            abs(z1 - z0) * 0.9,
            0.09,
            yaw=math.atan2(-(z1 - z0), 0.02) * 0.35,
        )
    # Jetty plate + corbels on east
    _add_box_bm(tbm, X1 + ox * 0.55, -mid_z, y0 - 0.04, 0.22, (Z1 - Z0) * 0.95, 0.14)
    for i in range(10):
        z = Z0 + 0.3 + i * ((Z1 - Z0 - 0.6) / 9)
        _add_box_bm(tbm, X1 + ox * 0.35, -z, y0 - 0.18, 0.38, 0.14, 0.28)
    # South Tudor posts + rails + braces (ref side wall)
    n_s = 8
    for i in range(n_s):
        x = X0 + 0.4 + i * ((X1 - X0 - 0.8) / max(1, n_s - 1))
        tw = 0.15 if i in (0, n_s - 1, n_s // 2) else 0.11
        _add_box_bm(tbm, x, -(face_s + 0.04), (y0 + y1) / 2, tw, 0.13, h - 0.05)
    for t in (0.08, 0.48, 0.92):
        _add_box_bm(tbm, mid_x, -(face_s + 0.04), y0 + h * t, (X1 - X0) * 0.9, 0.12, 0.11)
    for i in range(0, n_s - 1, 2):
        x0 = X0 + 0.4 + i * ((X1 - X0 - 0.8) / max(1, n_s - 1))
        x1 = X0 + 0.4 + (i + 1) * ((X1 - X0 - 0.8) / max(1, n_s - 1))
        _add_oriented_box_bm(
            tbm,
            (x0 + x1) / 2,
            -(face_s + 0.05),
            y0 + h * 0.55,
            abs(x1 - x0) * 0.9,
            0.08,
            0.09,
            yaw=math.atan2(0.02, x1 - x0) * 0.4,
        )
    # South jetty corbels
    _add_box_bm(tbm, mid_x, -(Z1 + ox * 0.5), y0 - 0.04, (X1 - X0) * 0.92, 0.2, 0.12)
    for i in range(9):
        x = X0 + 0.5 + i * ((X1 - X0 - 1.0) / 8)
        _add_box_bm(tbm, x, -(Z1 + ox * 0.35), y0 - 0.18, 0.14, 0.36, 0.26)
    timber = _obj_from_bm("olli_attic_timber", tbm, timber_m)
    _bevel(timber, width=0.012, segments=2)
    _bend_mesh(plaster, amount=0.035, seed=5)
    return plaster, timber


def _attic_gable(timber_m, plaster_m, slate_m):
    """Forward-facing steep gable on east attic (HL third floor)."""
    face_x = X1 + JETTY * 0.9
    mid_z = (Z0 + Z1) / 2
    h = Y3 - Y2
    plaster = _cube(
        "olli_gable_plaster",
        (face_x - 0.12, -mid_z, Y2 + h / 2),
        (0.58, (Z1 - Z0) * 0.92, h),
        plaster_m,
    )
    # Flush east fill so attic doesn't read as blank plaster slab
    east_fill = _cube(
        "olli_gable_east_fill",
        (face_x + 0.02, -mid_z, Y2 + h / 2),
        (0.1, (Z1 - Z0) * 0.88, h - 0.12),
        plaster_m,
    )
    plaster = _join([plaster, east_fill], "olli_gable_plaster_j", plaster_m)
    tbm = bmesh.new()
    span = (Z1 - Z0) * 0.9
    _add_box_bm(tbm, face_x + 0.06, -mid_z, Y2 + 0.1, 0.12, span, 0.14)
    _add_box_bm(tbm, face_x + 0.06, -(Z0 + 0.35), Y2 + h / 2, 0.12, 0.14, h - 0.12)
    _add_box_bm(tbm, face_x + 0.06, -(Z1 - 0.35), Y2 + h / 2, 0.12, 0.14, h - 0.12)
    _add_box_bm(tbm, face_x + 0.06, -mid_z, Y2 + h / 2, 0.12, 0.14, h - 0.12)
    for t in (0.35, 0.55, 0.75):
        _add_box_bm(tbm, face_x + 0.06, -mid_z, Y2 + h * t, 0.11, span * 0.82, 0.11)
    for i in range(5):
        z = Z0 + 0.55 + i * ((Z1 - Z0 - 1.1) / 4)
        _add_box_bm(tbm, face_x + 0.06, -z, Y2 + h / 2, 0.11, 0.1, h - 0.18)
    timber = _obj_from_bm("olli_gable_timber", tbm, timber_m)
    # Steep east gable roof cap (triangle prism-ish)
    bm = bmesh.new()
    eaves = Y3 - 0.05
    ridge = Y3 + 2.8
    half_d = (Z1 - Z0) * 0.48
    v = [
        bm.verts.new((face_x - 0.4, -(mid_z - half_d), eaves)),
        bm.verts.new((face_x + 1.6, -(mid_z - half_d), eaves - 0.1)),
        bm.verts.new((face_x + 1.6, -(mid_z + half_d), eaves - 0.1)),
        bm.verts.new((face_x - 0.4, -(mid_z + half_d), eaves)),
        bm.verts.new((face_x + 0.4, -(mid_z - half_d * 0.15), ridge)),
        bm.verts.new((face_x + 0.4, -(mid_z + half_d * 0.15), ridge - 0.2)),
    ]
    bm.faces.new((v[0], v[1], v[4]))
    bm.faces.new((v[3], v[5], v[2]))
    bm.faces.new((v[0], v[4], v[5], v[3]))
    bm.faces.new((v[1], v[2], v[5], v[4]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.1)
    gable_roof = _obj_from_bm("olli_gable_roof", bm, slate_m)
    return plaster, timber, gable_roof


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
    """Two-tier SE bow — dense small panes; glass IS the corner wall (no stone behind)."""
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
        Y2 - 0.15,
        cols=10,
        rows=7,
        timber_m=timber_m,
        glass_m=glass_m,
        box_m=box_m,
    )
    # Fascia wraps continuously onto the bow (HL curved sign band)
    fbm = bmesh.new()
    _arc_panels(fbm, R_BOW + 0.06, FASCIA_Y0, FASCIA_Y1, BOW_ANG0, BOW_ANG1, 22, 0.36)
    _add_box_bm(
        fbm,
        X1 + 0.38,
        -(Z1 - R_BOW - 0.08),
        (FASCIA_Y0 + FASCIA_Y1) / 2,
        0.6,
        0.4,
        FASCIA_Y1 - FASCIA_Y0 + 0.08,
    )
    bow_fascia = _obj_from_bm("olli_bow_fascia", fbm, timber_m)
    _bevel(bow_fascia, width=0.015, segments=2)
    hoods = []
    for tag, y_head in (("lo", FASCIA_Y0 - 0.02), ("hi", Y2 - 0.15)):
        hbm = bmesh.new()
        _arc_panels(hbm, R_BOW + 0.12, y_head, y_head + 0.14, BOW_ANG0, BOW_ANG1, 16, 0.2)
        hoods.append(_obj_from_bm(f"olli_bow_hood_{tag}", hbm, slate_m))
    timber = _join([lo_t, hi_t, bow_fascia], "olli_bow_timber", timber_m)
    glass = _join([lo_g, hi_g], "olli_bow_glass", glass_m)
    slate = _join(hoods, "olli_bow_slate", slate_m)
    box_parts = [b for b in (lo_boxes, hi_boxes) if b is not None]
    boxes = _join(box_parts, "olli_bow_boxes", box_m) if box_parts else None
    return timber, glass, slate, boxes


# ── Left bay + oriels ───────────────────────────────────────────────────────


def _left_ground_bay(timber_m, glass_m, slate_m):
    """North-of-door ground bay — small multi-pane with eyebrow (ref left window)."""
    depth, half = 0.48, 0.48
    y0, y1 = SILL_H + 0.05, FASCIA_Y0 - 0.08
    tbm = bmesh.new()
    _add_box_bm(tbm, X1 + depth * 0.15, -LEFT_Z, (y0 + y1) / 2, depth + 0.35, half * 2.15, y1 - y0 + 0.12)
    for sign in (-1, 1):
        _add_box_bm(tbm, X1 + depth * 0.3, -(LEFT_Z + sign * half), (y0 + y1) / 2, depth * 0.75, 0.1, y1 - y0)
    front = X1 + depth * 0.72
    for i in range(4):
        fz = LEFT_Z - half + i * (half * 2 / 3)
        _add_box_bm(tbm, front, -fz, (y0 + y1) / 2, 0.06, 0.055, y1 - y0)
    for r in range(4):
        yy = y0 + (y1 - y0) * (r / 3)
        _add_box_bm(tbm, front, -LEFT_Z, yy, 0.06, half * 2.0, 0.055)
    # Sill + head
    _add_box_bm(tbm, front, -LEFT_Z, y0 - 0.04, 0.1, half * 2.15, 0.1)
    _add_box_bm(tbm, front, -LEFT_Z, y1 + 0.04, 0.1, half * 2.15, 0.1)
    timber = _obj_from_bm("olli_left_bay_t", tbm, timber_m)
    _bevel(timber, width=0.012, segments=3)
    gbm = bmesh.new()
    for c in range(3):
        fz = LEFT_Z - half * 0.65 + c * (half * 1.3 / 2)
        for r in range(3):
            py0 = y0 + 0.08 + (y1 - y0 - 0.16) * (r / 3)
            py1 = y0 + 0.08 + (y1 - y0 - 0.16) * ((r + 1) / 3)
            _add_box_bm(gbm, front + 0.025, -fz, (py0 + py1) / 2, 0.04, half * 0.32, (py1 - py0) * 0.88)
    glass = _obj_from_bm("olli_left_bay_g", gbm, glass_m)
    # Eyebrow hood
    hbm = bmesh.new()
    _add_box_bm(hbm, X1 + 0.38, -LEFT_Z, y1 + 0.16, 0.65, half * 2.2, 0.07)
    for i in range(4):
        _add_box_bm(hbm, X1 + 0.32 + i * 0.07, -LEFT_Z, y1 + 0.22 + i * 0.035, 0.32, half * 2.05, 0.028)
    hood = _obj_from_bm("olli_left_bay_hood", hbm, slate_m)
    return timber, glass, hood


def _oriel(name, x, z, y_c, timber_m, glass_m, slate_m, w=0.7, h=0.85, depth=0.45, cols=3, rows=3):
    """Multi-pane oriel with shingled eyebrow (north mid + attic + south)."""
    tbm = bmesh.new()
    _add_box_bm(tbm, x + depth * 0.3, -z, y_c, depth + 0.12, w + 0.08, h + 0.08)
    front = x + depth * 0.78
    # Mullion grid
    for i in range(cols + 1):
        fz = z - w * 0.42 + i * (w * 0.84 / max(1, cols))
        _add_box_bm(tbm, front, -fz, y_c, 0.05, 0.05, h * 0.92)
    for r in range(rows + 1):
        yy = y_c - h * 0.42 + r * (h * 0.84 / max(1, rows))
        _add_box_bm(tbm, front, -z, yy, 0.05, w * 0.9, 0.05)
    timber = _obj_from_bm(f"{name}_t", tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    gbm = bmesh.new()
    for c in range(cols):
        fz = z - w * 0.35 + c * (w * 0.7 / max(1, cols - 1 if cols > 1 else 1))
        for r in range(rows):
            py = y_c - h * 0.32 + r * (h * 0.64 / max(1, rows - 1 if rows > 1 else 1))
            _add_box_bm(gbm, front + 0.03, -fz, py, 0.035, w * 0.22, h * 0.22)
    glass = _obj_from_bm(f"{name}_g", gbm, glass_m)
    hbm = bmesh.new()
    _add_box_bm(hbm, x + depth * 0.35, -z, y_c + h * 0.55, depth * 1.05, w * 1.2, 0.06)
    for i in range(4):
        _add_box_bm(hbm, x + 0.18 + i * 0.1, -z, y_c + h * 0.6 + i * 0.04, 0.3, w * 1.1, 0.022)
    hood = _obj_from_bm(f"{name}_hood", hbm, slate_m)
    pegs = _cube(f"{name}_peg", (x + 0.12, -z, y_c - h * 0.55), (0.22, 0.08, 0.08), timber_m)
    timber = _join([timber, pegs], f"{name}_timber", timber_m)
    return timber, glass, hood


def _south_attic_windows(timber_m, glass_m, slate_m):
    """Three proud multi-pane windows on the south attic Tudor wall (ref side)."""
    # Sit clearly OUTSIDE the plaster face so they read as windows, not slits
    face_s = Z1 + JETTY * 0.85
    y_c = Y2 + STOREY * 0.48
    tbm, gbm, hbm = bmesh.new(), bmesh.new(), bmesh.new()
    for x in (X0 + 2.6, X0 + 5.1, X0 + 7.2):
        w, hh, d = 0.85, 1.0, 0.4
        # Box body proud of wall
        _add_box_bm(tbm, x, -(face_s + d * 0.15), y_c, w + 0.12, d, hh + 0.12)
        front = face_s + d * 0.55
        for c in range(4):
            xx = x - w * 0.42 + c * (w * 0.84 / 3)
            _add_box_bm(tbm, xx, -front, y_c, 0.06, 0.07, hh * 0.92)
        for r in range(4):
            yy = y_c - hh * 0.42 + r * (hh * 0.84 / 3)
            _add_box_bm(tbm, x, -front, yy, w * 0.9, 0.07, 0.06)
        for c in range(3):
            xx = x - w * 0.3 + c * (w * 0.3)
            for r in range(3):
                yy = y_c - hh * 0.3 + r * (hh * 0.3)
                _add_box_bm(gbm, xx, -(front + 0.04), yy, 0.22, 0.05, 0.22)
        # Eyebrow hood
        _add_box_bm(hbm, x, -(face_s + d * 0.35), y_c + hh * 0.58, w * 1.2, 0.55, 0.08)
        for k in range(4):
            _add_box_bm(
                hbm,
                x,
                -(face_s + d * 0.4 + k * 0.06),
                y_c + hh * 0.64 + k * 0.045,
                w * 1.1,
                0.35,
                0.03,
            )
    timber = _obj_from_bm("olli_south_wins_t", tbm, timber_m)
    glass = _obj_from_bm("olli_south_wins_g", gbm, glass_m)
    hood = _obj_from_bm("olli_south_wins_h", hbm, slate_m)
    _bevel(timber, width=0.01, segments=2)
    return timber, glass, hood


# ── Door + fascia lettering ─────────────────────────────────────────────────


def _door(timber_m, glass_m, wood_m):
    parts = []
    for side in (-1, 1):
        jamb = _cube(
            "olli_jamb",
            (X1, -(DOOR_Z + side * (DOOR_HALF + 0.12)), GROUND + 1.2),
            (THICK + 0.1, 0.18, 2.45),
            timber_m,
        )
        _bevel(jamb, width=0.015, segments=2)
        parts.append(jamb)
    lintel = _cube(
        "olli_lintel",
        (X1, -DOOR_Z, GROUND + DOOR_H + 0.08),
        (THICK + 0.14, DOOR_HALF * 2 + 0.38, 0.22),
        timber_m,
    )
    _bevel(lintel, width=0.015, segments=2)
    parts.append(lintel)
    leaf = _cube(
        "olli_door_leaf",
        (X1 + 0.02, -DOOR_Z, GROUND + DOOR_H / 2 - 0.05),
        (0.07, DOOR_HALF * 2 - 0.1, DOOR_H - 0.25),
        timber_m,
    )
    parts.append(leaf)
    # Upper door glass grid (HL: multi-pane upper half)
    gbm = bmesh.new()
    for c in range(3):
        for r in range(3):
            _add_box_bm(
                gbm,
                X1 + 0.06,
                -(DOOR_Z - 0.28 + c * 0.28),
                GROUND + 1.55 + r * 0.28,
                0.03,
                0.2,
                0.22,
            )
    door_glass = _obj_from_bm("olli_door_glass", gbm, glass_m)
    timber = _join(parts, "olli_door_timber", timber_m)
    stoop = _cube(
        "olli_stoop",
        (X1 + 0.5, -DOOR_Z, GROUND + 0.07),
        (0.65, DOOR_HALF * 2 + 0.3, 0.12),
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
    """Flat fascia on east wall — butts into bow fascia (continuous shopfront band)."""
    z_south = Z1 - R_BOW + 0.12  # overlap into bow connector
    z_north = Z0 + 0.25
    span = z_south - z_north
    mid_z = (z_north + z_south) / 2
    fascia = _cube(
        "olli_street_fascia",
        (X1 + 0.35, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
        (0.52, span, FASCIA_Y1 - FASCIA_Y0 + 0.1),
        timber_m,
    )
    _bevel(fascia, width=0.02, segments=3)
    plaque = _cube(
        "olli_fascia_plaque",
        (X1 + 0.58, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
        (0.08, span * 0.85, 0.44),
        timber_m,
    )
    timber = _join([fascia, plaque], "olli_fascia_timber", timber_m)
    # Original-IP only — never OLLIVANDERS / SINCE 382 B.C.
    gold_objs = []
    t1 = _safe_gold_text(
        "MAKERS OF FINE WANDS",
        (X1 + 0.66, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
        0.18,
        gold_m,
    )
    if t1:
        gold_objs.append(t1)
    else:
        gold_objs.append(
            _cube(
                "olli_gold_bar",
                (X1 + 0.65, -mid_z, (FASCIA_Y0 + FASCIA_Y1) / 2),
                (0.04, span * 0.5, 0.1),
                gold_m,
            )
        )
    gold = _join(gold_objs, "bay_ollivanders__gold", gold_m)
    return timber, gold


# ── Roof ────────────────────────────────────────────────────────────────────


def _main_roof(slate_m, timber_m, stone_m):
    """Steep dual-pitch roof + east gable + three south dormers (ref)."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    # Overhang past walls
    x_w, x_e = X0 - 0.55, X1 + JETTY + 0.7
    z_n, z_s = Z0 - 0.55, Z1 + JETTY + 0.55
    eaves = Y3 - 0.08
    ridge = Y3 + 4.2
    mid_z = (z_n + z_s) / 2
    bm = bmesh.new()
    # Main ridge runs E–W; slopes face north/south
    v = [
        bm.verts.new((x_w, -z_n, eaves)),
        bm.verts.new((x_e, -z_n, eaves + 0.05)),
        bm.verts.new((x_e, -z_s, eaves)),
        bm.verts.new((x_w, -z_s, eaves + 0.08)),
        bm.verts.new((x_w + 0.3, -mid_z, ridge)),
        bm.verts.new((x_e - 0.2, -mid_z, ridge - 0.15)),
    ]
    bm.faces.new((v[0], v[1], v[5], v[4]))  # north slope
    bm.faces.new((v[3], v[4], v[5], v[2]))  # south slope
    bm.faces.new((v[0], v[4], v[3]))  # west gable fill
    bm.faces.new((v[1], v[2], v[5]))  # east gable fill
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.16)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=3)
    rng = random.Random(41)
    for vert in bm.verts:
        if eaves - 0.05 < vert.co.z < ridge - 0.4:
            vert.co.z += (rng.random() - 0.5) * 0.06
            vert.co.x += (rng.random() - 0.5) * 0.04
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof = _obj_from_bm("olli_roof_main", bm, slate_m)
    _bevel(roof, width=0.018, segments=2, angle=35)

    # Overlapping slate courses (south + north visible)
    sbm = bmesh.new()
    for side, z_face, sign in (("s", z_s - 0.15, 1), ("n", z_n + 0.15, -1)):
        for row in range(10):
            t = row / 9
            yy = eaves + (ridge - eaves) * t * 0.92
            # Slope: height rises toward mid_z
            z_row = mid_z + sign * ((z_s - mid_z) if sign > 0 else (mid_z - z_n)) * (1 - t)
            for col in range(14):
                xx = x_w + 0.35 + col * ((x_e - x_w - 0.7) / 13)
                jitter = (rng.random() - 0.5) * 0.08
                _add_box_bm(sbm, xx + jitter, -z_row, yy + 0.02, 0.55, 0.12, 0.04)
    plates = _obj_from_bm("olli_roof_plates", sbm, slate_m)

    # Three gabled dormers on the south slope (ref) — proud of the roof face
    dorm_parts = []
    for i, dx in enumerate((-2.6, 0.0, 2.6)):
        dx += cx
        t = 0.38
        # Park dormer out on the south slope with clear front face
        dy = mid_z + (z_s - mid_z) * 0.72
        yy = eaves + (ridge - eaves) * t
        body = _cube(f"olli_dorm_{i}", (dx, -dy, yy + 0.55), (1.05, 0.95, 1.0), timber_m)
        # Front window in dormer
        pane = _cube(f"olli_dorm_pane_{i}", (dx, -(dy + 0.48), yy + 0.5), (0.55, 0.05, 0.5), timber_m)
        dbm = bmesh.new()
        dw, dd = 0.7, 0.6
        base = yy + 0.95
        tip = yy + 1.65
        dbm.verts.new((dx - dw, -(dy - dd), base))
        dbm.verts.new((dx + dw, -(dy - dd), base))
        dbm.verts.new((dx + dw, -(dy + dd), base))
        dbm.verts.new((dx - dw, -(dy + dd), base))
        dbm.verts.new((dx, -(dy - dd * 0.15), tip))
        dbm.verts.new((dx, -(dy + dd * 0.15), tip - 0.12))
        vs = list(dbm.verts)
        dbm.faces.new((vs[0], vs[1], vs[4]))
        dbm.faces.new((vs[3], vs[5], vs[2]))
        dbm.faces.new((vs[0], vs[4], vs[5], vs[3]))
        dbm.faces.new((vs[1], vs[2], vs[5], vs[4]))
        bmesh.ops.solidify(dbm, geom=list(dbm.faces), thickness=0.08)
        droof = _obj_from_bm(f"olli_dorm_roof_{i}", dbm, slate_m)
        dorm_parts.extend([body, pane, droof])

    # East street gable peak (steep face toward street)
    ebm = bmesh.new()
    ex = x_e - 0.15
    half_d = (z_s - z_n) * 0.42
    ebm.verts.new((ex - 0.8, -(mid_z - half_d), eaves))
    ebm.verts.new((ex + 0.9, -(mid_z - half_d), eaves - 0.05))
    ebm.verts.new((ex + 0.9, -(mid_z + half_d), eaves - 0.05))
    ebm.verts.new((ex - 0.8, -(mid_z + half_d), eaves))
    ebm.verts.new((ex + 0.1, -(mid_z - half_d * 0.12), ridge - 0.3))
    ebm.verts.new((ex + 0.1, -(mid_z + half_d * 0.12), ridge - 0.45))
    ev = list(ebm.verts)
    ebm.faces.new((ev[0], ev[1], ev[4]))
    ebm.faces.new((ev[3], ev[5], ev[2]))
    ebm.faces.new((ev[0], ev[4], ev[5], ev[3]))
    ebm.faces.new((ev[1], ev[2], ev[5], ev[4]))
    bmesh.ops.solidify(ebm, geom=list(ebm.faces), thickness=0.1)
    egable = _obj_from_bm("olli_east_gable_roof", ebm, slate_m)

    chim = _cube("olli_chim", (X0 + 1.4, -(Z0 + 1.2), Y3 + 2.6), (0.75, 0.75, 4.0), stone_m)
    _bevel(chim, width=0.04, segments=3)
    pot = _cube("olli_chim_pot", (X0 + 1.4, -(Z0 + 1.2), Y3 + 4.7), (0.92, 0.92, 0.28), stone_m)

    slate = _join([roof, plates, egable, chim, pot, *dorm_parts], "bay_ollivanders__slate", slate_m)
    eaves_board = _cube(
        "olli_eaves",
        (cx, -cz, eaves - 0.06),
        ((x_e - x_w) * 0.98, (z_s - z_n) * 0.98, 0.14),
        timber_m,
    )
    _bevel(eaves_board, width=0.02, segments=3)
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

    # 2) Attic half-timber only (ref: plaster+beams on top floor)
    p3, t3 = _attic_half_timber(timber_m, plaster_m)
    gable_p, gable_t, gable_roof = _attic_gable(timber_m, plaster_m, slate_m)

    # 3) Windows — bow SE corner; north flats; attic east+south
    bow_t, bow_g, bow_s, bow_boxes = _se_bow(timber_m, glass_m, wood_m, slate_m)
    left_t, left_g, left_hood = _left_ground_bay(timber_m, glass_m, slate_m)
    o2_t, o2_g, o2_h = _oriel(
        "olli_oriel2",
        X1 + 0.12,
        LEFT_Z,
        Y1 + STOREY * 0.48,
        timber_m,
        glass_m,
        slate_m,
        w=0.78,
        h=1.15,
        depth=0.32,
        cols=3,
        rows=3,
    )
    # East attic twin windows — proud multi-pane with eyebrows (ref front gable)
    o3a_t, o3a_g, o3a_h = _oriel(
        "olli_oriel3a",
        X1 + JETTY * 1.05,
        (Z0 + DOOR_Z) * 0.5 - 0.15,
        Y2 + STOREY * 0.5,
        timber_m,
        glass_m,
        slate_m,
        w=0.85,
        h=1.05,
        depth=0.5,
        cols=3,
        rows=3,
    )
    o3b_t, o3b_g, o3b_h = _oriel(
        "olli_oriel3b",
        X1 + JETTY * 1.05,
        (DOOR_Z + Z1) * 0.5 - 0.35,
        Y2 + STOREY * 0.5,
        timber_m,
        glass_m,
        slate_m,
        w=0.85,
        h=1.05,
        depth=0.5,
        cols=3,
        rows=3,
    )
    s_t, s_g, s_h = _south_attic_windows(timber_m, glass_m, slate_m)

    door_t, door_g, stoop = _door(timber_m, glass_m, stone_m)
    fascia_t, gold = _street_fascia(timber_m, gold_m)
    floors, gallery = _floors(wood_m, timber_m)
    roof, eaves = _main_roof(slate_m, timber_m, stone_m)
    iron, moss, leaf, bloom = _dress(iron_m, leaf_m, moss_m, bloom_m)

    plaster = _join([p3, gable_p], "bay_ollivanders__plaster", plaster_m)
    timber = _join(
        [
            t3,
            gable_t,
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
        [roof, gable_roof, bow_s, left_hood, o2_h, o3a_h, o3b_h, s_h],
        "bay_ollivanders__slate",
        slate_m,
    )
    wood_parts = [floors]
    if bow_boxes:
        wood_parts.append(bow_boxes)
    wood = _join(wood_parts, "bay_ollivanders__wood", wood_m)
    # Stoop is stone — join into stone mesh
    stone = _join([stone, stoop], "bay_ollivanders__stone", stone_m)
    paint = _cube(
        "bay_ollivanders__paint",
        (X0 + 1.5, -(Z1 - 1.3), Y3 + 4.7),
        (0.35, 0.35, 0.4),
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
