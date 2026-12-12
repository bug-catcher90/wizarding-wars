"""Ollivanders — HL-inspired mid-poly Blender shell (full rebuild).

Street east. Thin tall shop matching HL facade massing:
  • Ground: irregular stone + door + left bay + SE two-tier cylindrical bow
  • Mid fascia (IP-safe gold: MAKERS OF FINE WANDS only)
  • Floor 2: half-timber + plaster jetty, left oriel, upper bow
  • Floor 3 / attic: half-timber gable + twin oriels
  • Steep sagging slate roof + chimney

Footprint PLAN (−5..0 × 12..16.5, door E/W @ 13.6). Ground authored at 0.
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
X0, Z0, X1, Z1 = -5.0, 12.0, 0.0, 16.5
DOOR_Z = 13.6
DOOR_HALF = 0.55
DOOR_H = 2.4
# Three street storeys (HL facade)
Y1 = GROUND + STOREY          # ground → mid fascia
Y2 = GROUND + 2 * STOREY      # mid jetty top
Y3 = GROUND + 3 * STOREY      # attic plate
WALL_TOP = Y3
LEFT_Z = DOOR_Z - 1.2         # north of door — left bay
CORNER_X, CORNER_Z = X1, Z1
R_BOW = 1.28                  # SE cylindrical bow radius
BOW_ANG0, BOW_ANG1 = 0.0, math.pi / 2
SILL_H = 0.48
FASCIA_Y0 = Y1 - 0.22
FASCIA_Y1 = Y1 + 0.38
JETTY = 0.28                  # upper-floor overhang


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


# ── Ground stone shell ──────────────────────────────────────────────────────


def _ground_stone(stone_m):
    """Heavy irregular stone ground storey + SE solid bow mass (no hollow)."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    w, d = X1 - X0, Z1 - Z0
    h = Y1 - GROUND + 0.15
    shell = _cube("olli_gnd_shell", (cx, -cz, GROUND + h / 2), (w + 0.12, d + 0.12, h), stone_m)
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
    # Shallow left-bay recess (filled by bay box)
    _boolean_diff(
        shell,
        _cube("olli_left_cut", (X1 + 0.22, -LEFT_Z, GROUND + 1.35), (0.35, 1.15, 1.7), None),
    )
    # Quoin / course blocks on street face (stop before SE bow)
    sbm = bmesh.new()
    for i in range(1, 8):
        z = GROUND + 0.35 + i * 0.38
        if z > Y1 - 0.35:
            break
        course_d = max(1.0, (LEFT_Z + 0.3) - Z0)
        _add_box_bm(sbm, X1 + 0.06, -((Z0 + LEFT_Z) * 0.5), z, 0.14, course_d, 0.12)
    # Corner quoins
    for yi in range(6):
        yy = GROUND + 0.35 + yi * 0.5
        _add_box_bm(sbm, X1 - 0.12, -(Z0 + 0.18), yy, 0.35, 0.35, 0.42)
        _add_box_bm(sbm, X0 + 0.18, -(Z1 - 0.18), yy, 0.35, 0.35, 0.42)
    courses = _obj_from_bm("olli_gnd_courses", sbm, stone_m)
    # INNER stone backing only — must sit behind the glass face (never cover panes)
    cbm = bmesh.new()
    bow_h = Y2 - GROUND + 0.2
    mid = GROUND + bow_h / 2
    r_back = R_BOW - 0.42
    cyl = bmesh.ops.create_cone(
        cbm, cap_ends=True, segments=40, radius1=r_back, radius2=r_back, depth=bow_h
    )
    for v in cyl["verts"]:
        v.co += Vector((CORNER_X, -CORNER_Z, mid))
    # Fuse into walls INSIDE the plan — keep east/south faces under X1 / Z1
    _add_box_bm(cbm, X1 - 0.35, -(Z1 - r_back * 0.55), mid, 0.75, r_back + 0.4, bow_h)
    _add_box_bm(cbm, X1 - r_back * 0.55, -(Z1 - 0.35), mid, r_back + 0.4, 0.75, bow_h)
    _add_box_bm(cbm, X1 - 0.2, -(Z1 - 0.2), mid, r_back * 0.9, r_back * 0.9, bow_h)
    # Ground stone pier north of bow (street face), stops clear of glass arc
    pier_z1 = Z1 - R_BOW - 0.15
    pier_span = max(0.8, pier_z1 - Z0 - 0.2)
    _add_box_bm(
        cbm,
        X1 + 0.12,
        -((Z0 + 0.15 + pier_z1) / 2),
        GROUND + STOREY * 0.55,
        0.28,
        pier_span,
        STOREY * 1.05,
    )
    # Solid lids — no looking down into hollow
    _add_box_bm(cbm, CORNER_X - 0.15, -(CORNER_Z - 0.15), Y2 + 0.08, r_back * 1.6, r_back * 1.6, 0.4)
    _add_box_bm(cbm, CORNER_X - 0.1, -(CORNER_Z - 0.1), GROUND + 0.12, r_back * 1.5, r_back * 1.5, 0.28)
    bow_mass = _obj_from_bm("olli_bow_mass", cbm, stone_m)
    # Bend ONLY the rectangular shell (never the bow mass — bending opens gaps behind frames)
    _bend_mesh(shell, amount=0.06, seed=11)
    _bevel(shell, width=0.018, segments=2, angle=35)
    _bevel(courses, width=0.012, segments=2, angle=40)
    stone = _join([shell, courses, bow_mass], "bay_ollivanders__stone", stone_m)
    return stone


# ── Half-timber upper floors ────────────────────────────────────────────────


def _half_timber_storey(y0, y1, overhang, timber_m, plaster_m, seed=3):
    """Dense HL Tudor face: flush plaster infill + close posts/rails — clear of SE bow."""
    rng = random.Random(seed)
    ox = overhang
    h = y1 - y0
    z_bow = Z1 - R_BOW - 0.25
    face_x = X1 + ox * 0.85
    # Plaster FLUSH with timber so bays don't crush to black voids
    main = _cube(
        f"olli_plaster_main_{seed}",
        ((X0 + X1) / 2 - ox * 0.05, -((Z0 + z_bow) / 2), (y0 + y1) / 2),
        ((X1 - X0) + ox * 1.5, (z_bow - Z0) + ox * 0.35, h - 0.04),
        plaster_m,
    )
    # Push east plaster face out to meet the timber plane
    east_fill = _cube(
        f"olli_plaster_east_{seed}",
        (face_x - 0.02, -((Z0 + 0.2 + z_bow - 0.15) / 2), (y0 + y1) / 2),
        (0.08, (z_bow - 0.15) - (Z0 + 0.2), h - 0.1),
        plaster_m,
    )
    south = _cube(
        f"olli_plaster_s_{seed}",
        ((X0 + X1) / 2 - 0.6, -(Z1 + ox * 0.25), (y0 + y1) / 2),
        ((X1 - X0) - R_BOW - 0.25, 0.6 + ox, h - 0.04),
        plaster_m,
    )
    plaster = _join([main, east_fill, south], f"olli_plaster_{seed}", plaster_m)
    tbm = bmesh.new()
    # Dense vertical posts (HL half-timber rhythm) — slightly proud of plaster
    n_posts = 11
    for i in range(n_posts):
        z = Z0 + 0.22 + i * ((z_bow - Z0 - 0.3) / max(1, n_posts - 1))
        tw = 0.13 if i % 3 == 0 else 0.09
        _add_box_bm(tbm, face_x + 0.04, -z, (y0 + y1) / 2, 0.12, tw, h - 0.06)
    # Rails
    for t in (0.05, 0.22, 0.4, 0.58, 0.76, 0.95):
        yy = y0 + h * t
        span = (z_bow - 0.12) - (Z0 + 0.18)
        mid_z = (Z0 + 0.18 + z_bow - 0.12) / 2
        _add_box_bm(tbm, face_x + 0.04, -mid_z, yy, 0.11, span, 0.1)
    # Diagonal braces in alternate bays
    for i in range(0, n_posts - 1, 2):
        z0 = Z0 + 0.22 + i * ((z_bow - Z0 - 0.3) / max(1, n_posts - 1))
        z1 = Z0 + 0.22 + (i + 1) * ((z_bow - Z0 - 0.3) / max(1, n_posts - 1))
        _add_oriented_box_bm(
            tbm,
            face_x + 0.05,
            -((z0 + z1) / 2),
            y0 + h * 0.5,
            0.07,
            abs(z1 - z0) * 0.95,
            0.08,
            yaw=math.atan2(-(z1 - z0), 0.01) * 0.18,
        )
    for i in range(5):
        x = X0 + 0.4 + i * 0.9
        _add_box_bm(tbm, x, -(Z1 + ox * 0.45), (y0 + y1) / 2, 0.13, 0.12, h - 0.08)
    if overhang > 0.05:
        for i in range(8):
            z = Z0 + 0.35 + i * 0.5
            if z > z_bow:
                break
            _add_box_bm(tbm, X1 + overhang * 0.4, -z, y0 - 0.1, 0.42, 0.12, 0.22)
        _add_box_bm(
            tbm,
            X1 + overhang * 0.55,
            -((Z0 + z_bow) / 2),
            y0 - 0.02,
            0.2,
            (z_bow - Z0) * 0.92,
            0.12,
        )
    timber = _obj_from_bm(f"olli_timber_frame_{seed}", tbm, timber_m)
    _bevel(timber, width=0.01, segments=2)
    _bend_mesh(plaster, amount=0.03 + rng.random() * 0.02, seed=seed)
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
    # Glass sits well outside stone backing (r_back ≈ R_BOW-0.42)
    face_r = radius + 0.08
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
    # Timber frame: sill/head + dense mullions/transoms
    _arc_panels(tbm, face_r + 0.06, y0 - 0.03, y0 + 0.1, ang0, ang1, cols * 3, 0.18)
    _arc_panels(tbm, face_r + 0.06, y1 - 0.1, y1 + 0.03, ang0, ang1, cols * 3, 0.18)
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
                    bx, bz = _corner_point(radius - 0.22 - k * 0.12, amid)
                    _add_box_bm(bbm, bx, -bz, py, 0.1, 0.16, 0.07)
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


def _se_bow(timber_m, glass_m, wood_m, slate_m):
    """Two-tier SE bow — dense small panes like HL, stone backing only behind glass."""
    box_m = _mat("bay_ollivanders_boxes", (0.78, 0.62, 0.36), 0.82)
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
    _arc_panels(fbm, R_BOW + 0.14, FASCIA_Y0, FASCIA_Y1, BOW_ANG0, BOW_ANG1, 22, 0.36)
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
    """Small convex bay north of door (HL left window)."""
    depth, half = 0.55, 0.5
    y0, y1 = SILL_H, FASCIA_Y0 - 0.05
    tbm = bmesh.new()
    # Solid box into wall
    _add_box_bm(tbm, X1 + depth * 0.2, -LEFT_Z, (y0 + y1) / 2, depth + 0.4, half * 2.2, y1 - y0 + 0.15)
    for sign in (-1, 1):
        _add_box_bm(tbm, X1 + depth * 0.25, -(LEFT_Z + sign * half), (y0 + y1) / 2, depth * 0.85, 0.14, y1 - y0)
    front = X1 + depth * 0.7
    for i in range(4):
        fz = LEFT_Z - half + i * (half * 2 / 3)
        _add_box_bm(tbm, front, -fz, (y0 + y1) / 2, 0.07, 0.06, y1 - y0)
    for r in range(4):
        yy = y0 + (y1 - y0) * (r / 3)
        _add_box_bm(tbm, front, -LEFT_Z, yy, 0.07, half * 2.05, 0.06)
    timber = _obj_from_bm("olli_left_bay_t", tbm, timber_m)
    _bevel(timber, width=0.015, segments=3)
    gbm = bmesh.new()
    for c in range(3):
        fz = LEFT_Z - half * 0.7 + c * (half * 1.4 / 2)
        for r in range(3):
            py0 = y0 + 0.1 + (y1 - y0 - 0.2) * (r / 3)
            py1 = y0 + 0.1 + (y1 - y0 - 0.2) * ((r + 1) / 3)
            _add_box_bm(gbm, front + 0.02, -fz, (py0 + py1) / 2, 0.035, half * 0.35, (py1 - py0) * 0.85)
    glass = _obj_from_bm("olli_left_bay_g", gbm, glass_m)
    # Shingled rooflet
    hbm = bmesh.new()
    _add_box_bm(hbm, X1 + 0.4, -LEFT_Z, y1 + 0.2, 0.7, half * 2.2, 0.08)
    for i in range(4):
        _add_box_bm(hbm, X1 + 0.35 + i * 0.08, -LEFT_Z, y1 + 0.28 + i * 0.04, 0.35, half * 2.0, 0.03)
    hood = _obj_from_bm("olli_left_bay_hood", hbm, slate_m)
    return timber, glass, hood


def _oriel(name, x, z, y_c, timber_m, glass_m, slate_m, w=0.7, h=0.85, depth=0.45):
    """Boxy oriel with shingled mini-roof (HL upper windows)."""
    tbm = bmesh.new()
    _add_box_bm(tbm, x + depth * 0.35, -z, y_c, depth + 0.15, w, h)
    # Frame
    _add_box_bm(tbm, x + depth * 0.75, -z, y_c, 0.06, w * 0.95, h * 0.9)
    for side in (-1, 1):
        _add_box_bm(tbm, x + depth * 0.75, -(z + side * w * 0.42), y_c, 0.06, 0.06, h * 0.9)
    _add_box_bm(tbm, x + depth * 0.75, -z, y_c + h * 0.35, 0.06, w * 0.9, 0.05)
    _add_box_bm(tbm, x + depth * 0.75, -z, y_c - h * 0.35, 0.06, w * 0.9, 0.05)
    timber = _obj_from_bm(f"{name}_t", tbm, timber_m)
    _bevel(timber, width=0.012, segments=2)
    glass = _cube(f"{name}_g", (x + depth * 0.82, -z, y_c), (0.04, w * 0.55, h * 0.55), glass_m)
    # Mini roof
    hbm = bmesh.new()
    _add_box_bm(hbm, x + depth * 0.4, -z, y_c + h * 0.55, depth * 1.1, w * 1.15, 0.07)
    for i in range(3):
        _add_box_bm(hbm, x + 0.2 + i * 0.12, -z, y_c + h * 0.62 + i * 0.05, 0.35, w * 1.05, 0.025)
    hood = _obj_from_bm(f"{name}_hood", hbm, slate_m)
    # Support pegs
    pegs = _cube(f"{name}_peg", (x + 0.15, -z, y_c - h * 0.55), (0.25, 0.08, 0.08), timber_m)
    timber = _join([timber, pegs], f"{name}_timber", timber_m)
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
    """Steep wonky HL roof over the full three-storey mass."""
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    half_w = (X1 - X0) * 0.55 + 0.9
    half_d = (Z1 - Z0) * 0.55 + 0.7
    eaves_z = Y3 - 0.15
    ridge_z = Y3 + 3.6
    bm = bmesh.new()
    v = [
        bm.verts.new((cx - half_w - 0.15, -(cz - half_d + 0.1), eaves_z + 0.1)),
        bm.verts.new((cx + half_w + 0.45, -(cz - half_d - 0.2), eaves_z - 0.05)),
        bm.verts.new((cx + half_w + 0.35, -(cz + half_d + 0.35), eaves_z + 0.15)),
        bm.verts.new((cx - half_w, -(cz + half_d - 0.05), eaves_z)),
        bm.verts.new((cx - 0.4, -(cz - half_d * 0.2), ridge_z + 0.2)),
        bm.verts.new((cx + 0.3, -(cz + half_d * 0.15), ridge_z - 0.55)),
    ]
    bm.faces.new((v[0], v[1], v[4]))
    bm.faces.new((v[3], v[5], v[2]))
    bm.faces.new((v[0], v[4], v[5], v[3]))
    bm.faces.new((v[1], v[2], v[5], v[4]))
    bm.faces.new((v[0], v[3], v[2], v[1]))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.14)
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=4)
    rng = random.Random(33)
    for vert in bm.verts:
        if vert.co.z < eaves_z + 0.6:
            vert.co.x += (rng.random() - 0.5) * 0.18
            vert.co.y += (rng.random() - 0.5) * 0.2
            vert.co.z += (rng.random() - 0.5) * 0.1
        elif vert.co.z > ridge_z - 1.0:
            vert.co.z += (rng.random() - 0.5) * 0.12
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    roof = _obj_from_bm("olli_roof_main", bm, slate_m)
    _bevel(roof, width=0.02, segments=2, angle=35)
    # Ridge beam tucked on the ridge line (not a floating shelf row)
    ridge = _cube("olli_ridge", (cx, -cz, ridge_z - 0.05), (0.35, half_d * 1.6, 0.12), slate_m)
    chim = _cube("olli_chim", (X0 + 1.1, -(Z1 - 1.0), Y3 + 2.4), (0.7, 0.7, 4.2), stone_m)
    _bevel(chim, width=0.04, segments=3)
    pot = _cube("olli_chim_pot", (X0 + 1.1, -(Z1 - 1.0), Y3 + 4.6), (0.88, 0.88, 0.28), stone_m)
    slate = _join([roof, ridge, chim, pot], "bay_ollivanders__slate", slate_m)
    eaves = _cube(
        "olli_eaves",
        (cx + 0.1, -cz, eaves_z - 0.05),
        (half_w * 2.05, half_d * 2.05, 0.16),
        timber_m,
    )
    _bevel(eaves, width=0.02, segments=3)
    return slate, eaves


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
        parts.append(fl)
    # Stair well in loft
    _boolean_diff(parts[1], _cube("olli_well", (-1.35, -13.9, Y1 + 0.04), (2.4, 2.6, 0.3), None))
    rail = _cube("olli_rail", (-2.55, -13.9, Y1 + 0.55), (0.08, 2.4, 0.95), timber_m)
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
    lining.name = "bay_ollivanders__sage"
    return lining


# ── Build ───────────────────────────────────────────────────────────────────


def build_ollivanders():
    stone_m = _mat("bay_ollivanders_stone", (0.55, 0.52, 0.47), 0.92)
    timber_m = _mat("bay_ollivanders_timber", (0.14, 0.07, 0.035), 0.68)
    slate_m = _mat("bay_ollivanders_slate", (0.2, 0.22, 0.26), 0.84)
    # Warm amber panes — strong enough to fill every grid cell, not blown white
    glass_m = _mat("bay_ollivanders_glass", (1.0, 0.72, 0.28), 0.22, 0.0, 12.0, 1.0)
    iron_m = _mat("bay_ollivanders_iron", (0.08, 0.08, 0.1), 0.4, 0.55)
    wood_m = _mat("bay_ollivanders_wood", (0.32, 0.18, 0.1), 0.85)
    leaf_m = _mat("bay_ollivanders_leaf", (0.2, 0.4, 0.16), 0.88)
    moss_m = _mat("bay_ollivanders_moss", (0.26, 0.45, 0.18), 0.95)
    bloom_m = _mat("bay_ollivanders_bloom", (0.5, 0.32, 0.65), 0.7)
    gold_m = _mat("bay_ollivanders_gold", (0.9, 0.72, 0.28), 0.3, 0.92)
    sage_m = _mat("bay_ollivanders_sage", (0.7, 0.8, 0.68), 0.92)
    plaster_m = _mat("bay_ollivanders_plaster", (0.88, 0.82, 0.7), 0.88)
    paint_m = _mat("bay_ollivanders_paint", (0.14, 0.09, 0.06), 0.65)

    # 1) Ground stone + solid SE bow mass
    stone = _ground_stone(stone_m)
    sage = _sage_lining(sage_m)

    # 2) Mid + attic half-timber
    p2, t2 = _half_timber_storey(Y1 + 0.05, Y2, JETTY, timber_m, plaster_m, seed=3)
    p3, t3 = _half_timber_storey(Y2 + 0.05, Y3 - 0.1, JETTY * 0.7, timber_m, plaster_m, seed=9)
    gable_p, gable_t, gable_roof = _attic_gable(timber_m, plaster_m, slate_m)

    # 3) Windows
    bow_t, bow_g, bow_s, bow_boxes = _se_bow(timber_m, glass_m, wood_m, slate_m)
    left_t, left_g, left_hood = _left_ground_bay(timber_m, glass_m, slate_m)
    # Floor-2 left oriel
    o2_t, o2_g, o2_h = _oriel("olli_oriel2", X1 + JETTY * 0.5, LEFT_Z, Y1 + STOREY * 0.55, timber_m, glass_m, slate_m)
    # Floor-3 twin oriels
    o3a_t, o3a_g, o3a_h = _oriel(
        "olli_oriel3a", X1 + JETTY * 0.4, DOOR_Z - 0.55, Y2 + STOREY * 0.45, timber_m, glass_m, slate_m, w=0.55, h=0.7
    )
    o3b_t, o3b_g, o3b_h = _oriel(
        "olli_oriel3b", X1 + JETTY * 0.4, DOOR_Z + 0.55, Y2 + STOREY * 0.45, timber_m, glass_m, slate_m, w=0.55, h=0.7
    )

    door_t, door_g, stoop = _door(timber_m, glass_m, wood_m)
    fascia_t, gold = _street_fascia(timber_m, gold_m)
    floors, gallery = _floors(wood_m, timber_m)
    roof, eaves = _main_roof(slate_m, timber_m, stone_m)
    iron, moss, leaf, bloom = _dress(iron_m, leaf_m, moss_m, bloom_m)

    plaster = _join([p2, p3, gable_p], "bay_ollivanders__plaster", plaster_m)
    timber = _join(
        [
            t2,
            t3,
            gable_t,
            bow_t,
            left_t,
            o2_t,
            o3a_t,
            o3b_t,
            door_t,
            fascia_t,
            gallery,
            eaves,
        ],
        "bay_ollivanders__timber",
        timber_m,
    )
    glass = _join([bow_g, left_g, o2_g, o3a_g, o3b_g, door_g], "bay_ollivanders__glass", glass_m)
    slate = _join(
        [roof, gable_roof, bow_s, left_hood, o2_h, o3a_h, o3b_h],
        "bay_ollivanders__slate",
        slate_m,
    )
    wood_parts = [floors, stoop]
    if bow_boxes:
        wood_parts.append(bow_boxes)
    wood = _join(wood_parts, "bay_ollivanders__wood", wood_m)
    paint = _cube(
        "bay_ollivanders__paint",
        (X0 + 1.5, -(Z1 - 1.3), Y3 + 4.7),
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
    print("ollivanders FULL 3-storey HL facade rebuild (solid bow, half-timber, twin oriels)")
    return parts, center
