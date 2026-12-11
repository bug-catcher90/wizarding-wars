"""Ollivanders exterior Hero 1 — mid-poly street silhouette.

Footprint from docs/bellhollow/ollivanders/PLAN.md (−8..0 × 10..17, door E/W @ 11.2).
Target: mid-poly + bevels + village stone/slate maps (ValleyMesh), not game_box finish.
Ground authored at 0; game lifts by Building.y.
"""

from __future__ import annotations

import math
import os

import bmesh
import bpy
import mathutils

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SHOP_TS = os.path.join(ROOT, "src", "data", "shopAssembly.ts")

STOREY = 3.125
THICK = 0.406
GROUND = 0.0
X0, Z0, X1, Z1 = -8.0, 10.0, 0.0, 17.0
DOOR_Z = 11.2
DOOR_HALF = 0.58
DOOR_H = 2.35
JET = 0.78
LOFT = GROUND + STOREY
WALL_TOP = GROUND + 2 * STOREY


def _gbox(bm, x, z, y, sx, sz, sy):
    add_box(bm, (x, -z, y), (sx, sz, sy))


def _mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return new_mat(name, color, rough, metal, emit, alpha)


def _quad(bm, pts, flip=False):
    order = list(reversed(pts)) if flip else pts
    bm.faces.new([bm.verts.new((p[0], -p[1], p[2])) for p in order])


def _beam(bm, a, b, width, depth):
    pa = mathutils.Vector((a[0], -a[1], a[2]))
    pb = mathutils.Vector((b[0], -b[1], b[2]))
    delta = pb - pa
    length = delta.length
    if length < 0.04:
        return
    along = delta.normalized()
    hint = mathutils.Vector((0.0, 0.0, 1.0))
    if abs(along.dot(hint)) > 0.92:
        hint = mathutils.Vector((1.0, 0.0, 0.0))
    side = along.cross(hint).normalized()
    up = side.cross(along).normalized()
    mid = (pa + pb) * 0.5
    basis = mathutils.Matrix((side * width, along * length, up * depth)).transposed().to_4x4()
    basis.translation = mid
    geom = bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.transform(bm, matrix=basis, verts=geom["verts"])


def _cut_spans(a0, a1, holes):
    spans = [(a0, a1)]
    for h0, h1 in holes:
        nxt = []
        for s0, s1 in spans:
            if h1 <= s0 or h0 >= s1:
                nxt.append((s0, s1))
                continue
            if h0 > s0:
                nxt.append((s0, h0))
            if h1 < s1:
                nxt.append((h1, s1))
        spans = nxt
    return spans


def _wall_slab(bm, axis, fixed, a0, a1, y0, y1, holes, thick=THICK):
    for s0, s1 in _cut_spans(a0, a1, holes):
        if s1 - s0 < 0.1:
            continue
        mid = (s0 + s1) / 2
        length = s1 - s0
        cy = (y0 + y1) / 2
        sy = y1 - y0
        if axis == "x":
            _gbox(bm, mid, fixed, cy, length, thick, sy)
        else:
            _gbox(bm, fixed, mid, cy, thick, length, sy)


def _cut_rects(rect, holes):
    rects = [rect]
    for ha0, ha1, hy0, hy1 in holes:
        nxt = []
        for ra0, ra1, ry0, ry1 in rects:
            if ha1 <= ra0 or ha0 >= ra1 or hy1 <= ry0 or hy0 >= ry1:
                nxt.append((ra0, ra1, ry0, ry1))
                continue
            if hy0 > ry0:
                nxt.append((ra0, ra1, ry0, min(ry1, hy0)))
            if hy1 < ry1:
                nxt.append((ra0, ra1, max(ry0, hy1), ry1))
            my0, my1 = max(ry0, hy0), min(ry1, hy1)
            if my1 > my0:
                if ha0 > ra0:
                    nxt.append((ra0, min(ra1, ha0), my0, my1))
                if ha1 < ra1:
                    nxt.append((max(ra0, ha1), ra1, my0, my1))
        rects = nxt
    return rects


def _rubble(bm, axis, fixed, a0, a1, y0, y1, outward, holes, seed):
    run0, run1 = a0 + 0.08, a1 - 0.08
    y = y0
    course = 0
    while y < y1 - 0.02:
        height = 0.17 + ((seed + course * 3) % 5) * 0.032
        if y + height > y1:
            height = y1 - y
        cursor = run0 + (0.14 if course % 2 else 0.0)
        index = 0
        while cursor < run1 - 0.05:
            width = 0.34 + ((seed + course * 5 + index * 3) % 7) * 0.09
            if cursor + width > run1:
                width = run1 - cursor
            proud = 0.035 if (index + course) % 5 == 0 else 0.012
            thick = 0.11 + proud
            center = fixed + outward * (thick / 2)
            for s0, s1, b0, b1 in _cut_rects((cursor, cursor + width, y, y + height), holes):
                if s1 - s0 < 0.05 or b1 - b0 < 0.05:
                    continue
                # Slight corner bevel via oversize then we'll modifier-bevel the object
                if axis == "z":
                    _gbox(bm, center, (s0 + s1) / 2, (b0 + b1) / 2, thick, s1 - s0 - 0.01, b1 - b0 - 0.01)
                else:
                    _gbox(bm, (s0 + s1) / 2, center, (b0 + b1) / 2, s1 - s0 - 0.01, thick, b1 - b0 - 0.01)
            cursor += width + 0.015
            index += 1
        y += height
        course += 1


def _pitched_solid(bm, x_w, x_e, z0, z1, ridge_y, eave_y, ridge_x, thick=0.09):
    """Closed pitched roof volume (outer + underside + gable ends)."""
    ry, ey = ridge_y - thick, eave_y - thick
    # Outer pitches
    _quad(bm, [(ridge_x, z0, ridge_y), (ridge_x, z1, ridge_y), (x_w, z1, eave_y), (x_w, z0, eave_y)])
    _quad(bm, [(ridge_x, z0, ridge_y), (x_e, z0, eave_y), (x_e, z1, eave_y), (ridge_x, z1, ridge_y)])
    # Underside
    _quad(bm, [(ridge_x, z0, ry), (x_w, z0, ey), (x_w, z1, ey), (ridge_x, z1, ry)], flip=True)
    _quad(bm, [(ridge_x, z0, ry), (ridge_x, z1, ry), (x_e, z1, ey), (x_e, z0, ey)], flip=True)
    # North gable end
    _quad(bm, [(x_w, z0, eave_y), (ridge_x, z0, ridge_y), (ridge_x, z0, ry), (x_w, z0, ey)])
    _quad(bm, [(ridge_x, z0, ridge_y), (x_e, z0, eave_y), (x_e, z0, ey), (ridge_x, z0, ry)])
    # South gable end
    _quad(bm, [(x_w, z1, eave_y), (x_w, z1, ey), (ridge_x, z1, ry), (ridge_x, z1, ridge_y)])
    _quad(bm, [(ridge_x, z1, ridge_y), (ridge_x, z1, ry), (x_e, z1, ey), (x_e, z1, eave_y)])
    # Eave strips
    _quad(bm, [(x_w, z0, eave_y), (x_w, z0, ey), (x_w, z1, ey), (x_w, z1, eave_y)])
    _quad(bm, [(x_e, z0, eave_y), (x_e, z1, eave_y), (x_e, z1, ey), (x_e, z0, ey)])
    _gbox(bm, ridge_x, (z0 + z1) / 2, ridge_y + 0.03, 0.14, z1 - z0 + 0.08, 0.08)


def _street_gable(slate, plaster, timber, glass, x_face, door_z, wall_top):
    span = 3.5
    z0, z1 = door_z - span / 2, door_z + span / 2
    peak_x = x_face + 1.35
    peak_y = wall_top + 3.05
    eave_y = wall_top + 0.4
    _quad(
        slate,
        [(x_face, z0, eave_y), (peak_x, door_z, peak_y), (x_face + 2.1, z0 + 0.15, eave_y + 0.25), (x_face + 0.15, z0, eave_y)],
    )
    _quad(
        slate,
        [(x_face, z1, eave_y), (x_face + 0.15, z1, eave_y), (x_face + 2.1, z1 - 0.15, eave_y + 0.25), (peak_x, door_z, peak_y)],
    )
    # Plaster triangle
    plaster.faces.new(
        (
            plaster.verts.new((x_face + 0.05, -(z0 + 0.15), wall_top)),
            plaster.verts.new((x_face + 0.05, -(z1 - 0.15), wall_top)),
            plaster.verts.new((x_face + 0.05, -door_z, peak_y - 0.15)),
        )
    )
    wy = wall_top + 1.15
    _gbox(timber, x_face + 0.1, door_z, wy, 0.16, 1.05, 1.25)
    _gbox(glass, x_face + 0.16, door_z, wy, 0.04, 0.8, 0.95)
    for mz in (-0.22, 0.22):
        _gbox(timber, x_face + 0.16, door_z + mz, wy, 0.05, 0.05, 0.9)
    _beam(timber, (peak_x, door_z, peak_y), (peak_x, door_z, peak_y + 0.5), 0.07, 0.07)


def _shopfront(paint, timber, glass, x1, door_z):
    """Full-width east navy shopfront — must read from High Street, not as bare stone."""
    # Continuous painted cladding on the whole east ground storey (door keep-out later).
    _gbox(paint, x1 + 0.55, (Z0 + Z1) / 2, GROUND + 1.25, 1.0, (Z1 - Z0) - 0.5, 2.45)
    bays = [
        (door_z - 2.35, 1.35, 1.15, 0.08),
        (door_z - 1.2, 1.0, 1.35, 0.12),
        (door_z + 1.2, 1.0, 1.4, 0.12),
        (door_z + 2.45, 1.4, 1.55, 0.14),
    ]
    for z_mid, span, depth, bow in bays:
        if abs(z_mid - door_z) < DOOR_HALF + span / 2 - 0.05:
            continue
        if z_mid - span / 2 < Z0 + 0.35 or z_mid + span / 2 > Z1 - 0.35:
            continue
        for i, t in enumerate((0.4, 0.75, 1.0)):
            d = depth * t + bow * i
            h0 = GROUND + 0.22
            h1 = GROUND + 2.55
            _gbox(paint, x1 + d / 2, z_mid, (h0 + h1) / 2, d, span * (1.0 - i * 0.015), h1 - h0)
        gx = x1 + depth * 0.96
        _gbox(glass, gx, z_mid, GROUND + 1.45, 0.05, span * 0.72, 1.7)
        for mz in (-span * 0.24, -span * 0.08, span * 0.08, span * 0.24):
            _gbox(timber, gx - 0.01, z_mid + mz, GROUND + 1.45, 0.055, 0.05, 1.65)
        for my in (GROUND + 1.0, GROUND + 1.5, GROUND + 2.0):
            _gbox(timber, gx - 0.01, z_mid, my, 0.055, span * 0.7, 0.05)
        _gbox(timber, x1 + depth / 2, z_mid, GROUND + 0.28, depth + 0.12, span + 0.14, 0.16)
        _gbox(timber, x1 + depth / 2, z_mid, GROUND + 2.62, depth + 0.16, span + 0.16, 0.18)
    # Door pod — painted, clear aperture
    _gbox(paint, x1 + 0.4, door_z, GROUND + 1.2, 0.7, DOOR_HALF * 2 + 0.55, 2.55)
    _gbox(timber, x1 + 0.18, door_z, GROUND + 1.15, 0.22, DOOR_HALF * 2 + 0.3, 2.4)
    _gbox(timber, x1 + 0.18, door_z, GROUND + 2.48, 0.26, DOOR_HALF * 2 + 0.45, 0.2)
    # Cloth valance across the street face
    _gbox(paint, x1 + 0.95, door_z - 1.9, GROUND + 2.68, 0.14, 1.8, 0.28)
    _gbox(paint, x1 + 1.05, door_z + 1.95, GROUND + 2.68, 0.14, 2.4, 0.28)
    _gbox(paint, x1 + 0.9, (Z0 + Z1) / 2, GROUND + 2.72, 0.12, (Z1 - Z0) * 0.85, 0.2)


def _midpoly(obj, width=0.014):
    """Bevel + weighted normals + smooth — mid-poly finish on an export object."""
    if obj is None or obj.type != "MESH" or len(obj.data.vertices) < 3:
        return
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    # Apply scale identity
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new(name="Bevel", type="BEVEL")
    bevel.width = width
    bevel.segments = 2
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = math.radians(28)
    bevel.harden_normals = True
    bevel.use_clamp_overlap = True
    bevel.miter_outer = "MITER_ARC"
    wn = obj.modifiers.new(name="WN", type="WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"
    wn.keep_sharp = True
    wn.weight = 50
    for mod in ("Bevel", "WN"):
        try:
            bpy.ops.object.modifier_apply(modifier=mod)
        except Exception:
            if mod in obj.modifiers:
                obj.modifiers.remove(obj.modifiers[mod])
    try:
        bpy.ops.object.shade_smooth()
    except Exception:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    obj.select_set(False)


def build_ollivanders():
    cx, cz = (X0 + X1) / 2, (Z0 + Z1) / 2
    w, d = X1 - X0, Z1 - Z0
    west, east = X0 + THICK, X1 - THICK
    north, south = Z0 + THICK, Z1 - THICK
    door_holes = [(DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF)]
    door_rects = [(DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF, GROUND, GROUND + DOOR_H)]
    jet_east = X1 + JET
    jet_west = X0 - 0.05

    plaster_m = _mat("bay_ollivanders_plaster", (0.84, 0.78, 0.66), 0.9)
    timber_m = _mat("bay_ollivanders_timber", (0.28, 0.16, 0.09), 0.8)
    stone_m = _mat("bay_ollivanders_stone", (0.55, 0.52, 0.48), 0.94)
    slate_m = _mat("bay_ollivanders_slate", (0.35, 0.38, 0.42), 0.78)
    # Saturated navy — must read as shop paint from High Street, not mud-brown kit timber.
    paint_m = _mat("bay_ollivanders_paint", (0.12, 0.22, 0.48), 0.55)
    glass_m = _mat("bay_ollivanders_glass", (0.55, 0.7, 0.78), 0.08, 0.0, 0.0, 0.3)
    iron_m = _mat("bay_ollivanders_iron", (0.15, 0.15, 0.17), 0.4, 0.55)
    wood_m = _mat("bay_ollivanders_wood", (0.42, 0.28, 0.16), 0.85)

    plaster = bmesh.new()
    timber = bmesh.new()
    stone = bmesh.new()
    slate = bmesh.new()
    paint = bmesh.new()
    glass = bmesh.new()
    iron = bmesh.new()
    wood = bmesh.new()

    # Foundation
    _gbox(stone, cx, cz, GROUND - 0.28, w + 0.55, d + 0.55, 0.58)
    _gbox(stone, X1 + 0.3, cz, GROUND - 0.02, 0.42, d * 0.92, 0.32)

    # Structural ground slabs (closed shell) + rubble skin
    _wall_slab(stone, "z", X0 + THICK / 2, Z0, Z1, GROUND, LOFT, door_holes, THICK)
    _wall_slab(stone, "z", X1 - THICK / 2, Z0, Z1, GROUND, LOFT, door_holes, THICK)
    _wall_slab(stone, "x", Z0 + THICK / 2, X0, X1, GROUND, LOFT, [], THICK)
    _wall_slab(stone, "x", Z1 - THICK / 2, X0, X1, GROUND, LOFT, [], THICK)
    _rubble(stone, "z", X0, Z0, Z1, GROUND, LOFT - 0.1, -1.0, door_rects, 21)
    _rubble(stone, "z", X1, Z0, Z1, GROUND, LOFT - 0.1, 1.0, door_rects, 28)
    _rubble(stone, "x", Z0, X0, X1, GROUND, LOFT - 0.1, -1.0, [], 33)
    _rubble(stone, "x", Z1, X0, X1, GROUND, LOFT - 0.1, 1.0, [], 39)
    # Quoins
    for qx, qz in ((X0 + 0.2, Z0 + 0.2), (X0 + 0.2, Z1 - 0.2), (X1 - 0.2, Z0 + 0.2), (X1 - 0.2, Z1 - 0.2)):
        y = GROUND
        for course in range(8):
            h = 0.28 + (course % 3) * 0.04
            _gbox(stone, qx, qz, y + h / 2, 0.42 if course % 2 == 0 else 0.3, 0.3 if course % 2 == 0 else 0.42, h)
            y += h
            if y > LOFT - 0.15:
                break
    for fx in (X0 + THICK / 2, X1 - THICK / 2):
        _gbox(stone, fx, DOOR_Z, GROUND + DOOR_H - 0.1, THICK * 1.25, DOOR_HALF * 2 + 0.32, 0.38)
        _gbox(timber, fx + (0.06 if fx > cx else -0.06), DOOR_Z, GROUND + 1.15, 0.1, DOOR_HALF * 1.95, 2.25)

    # Upper jettied plaster
    _wall_slab(plaster, "z", jet_west + THICK / 2, Z0, Z1, LOFT, WALL_TOP, [], THICK)
    _wall_slab(plaster, "z", jet_east - THICK / 2, Z0, Z1, LOFT, WALL_TOP, [], THICK)
    _wall_slab(plaster, "x", Z0 + THICK / 2 + 0.04, jet_west, jet_east, LOFT, WALL_TOP, [], THICK)
    _wall_slab(plaster, "x", Z1 - THICK / 2 - 0.03, jet_west, jet_east, LOFT, WALL_TOP, [], THICK)
    # Jetty plate + corbels
    _gbox(timber, (X1 + jet_east) / 2, cz, LOFT - 0.04, JET + 0.28, d * 0.96, 0.16)
    for i in range(7):
        t = -0.42 + i * 0.14
        _beam(timber, (X1 + 0.08, cz + t * d, LOFT - 0.62), (jet_east - 0.1, cz + t * d, LOFT), 0.11, 0.13)
    # Half-timber + diagonals — thicker so the jetty does not read as a flat beige box.
    h = WALL_TOP - LOFT
    for t in (-0.42, -0.21, 0.0, 0.21, 0.42):
        _gbox(timber, jet_east - 0.02, cz + t * d, LOFT + h / 2, 0.16, 0.18, h * 0.96)
    for level in (0.08, 0.5, 0.92):
        _gbox(timber, jet_east - 0.02, cz, LOFT + h * level, 0.14, d * 0.94, 0.16)
    for side in (-1, 1):
        _beam(
            timber,
            (jet_east - 0.02, cz + side * d * 0.36, LOFT + 0.2),
            (jet_east - 0.02, cz + side * d * 0.05, WALL_TOP - 0.22),
            0.12,
            0.14,
        )
        _beam(
            timber,
            (jet_east - 0.02, cz + side * d * 0.05, LOFT + 0.2),
            (jet_east - 0.02, cz + side * d * 0.36, WALL_TOP - 0.22),
            0.1,
            0.12,
        )
    for t in (-0.32, 0.0, 0.32):
        _gbox(timber, jet_west + 0.08, cz + t * d, LOFT + h / 2, 0.1, 0.12, h * 0.9)

    _shopfront(paint, timber, glass, X1, DOOR_Z)

    # Floors
    _gbox(wood, cx, cz, GROUND + 0.04, w - THICK * 2, d - THICK * 2, 0.08)
    stair_x0, stair_x1 = X0 + 0.92, X0 + 0.92 + 2.4
    stair_z1 = Z1 - 0.92
    stair_z0 = stair_z1 - (9 * 0.28 + 1.22)
    for px0, pz0, px1, pz1 in (
        (west, north, east, stair_z0),
        (stair_x1, stair_z0, east, south),
        (west, stair_z0, stair_x0, south),
    ):
        if px1 - px0 > 0.3 and pz1 - pz0 > 0.3:
            _gbox(wood, (px0 + px1) / 2, (pz0 + pz1) / 2, LOFT + 0.04, px1 - px0, pz1 - pz0, 0.08)
    _gbox(timber, west + 0.38, 10.75, GROUND + 1.35, 0.38, 1.8, 2.5)
    _gbox(timber, west + 0.38, 16.25, GROUND + 1.35, 0.38, 1.8, 2.5)
    _gbox(wood, -3.2, 14.2, GROUND + 0.55, 2.5, 0.55, 1.05)

    # Roofs
    eave_y = WALL_TOP + 0.22
    ridge_y = WALL_TOP + 2.95
    ridge_x = cx + 0.4
    _pitched_solid(slate, jet_west - 0.4, jet_east + 0.5, Z0 - 0.3, Z1 + 0.3, ridge_y, eave_y, ridge_x, thick=0.1)
    _pitched_solid(slate, jet_west + 0.6, jet_east - 0.2, Z0 + 0.4, DOOR_Z - 0.35, WALL_TOP + 1.95, WALL_TOP + 0.12, cx - 0.55, thick=0.08)
    _street_gable(slate, plaster, timber, glass, jet_east, DOOR_Z, WALL_TOP)
    # West dormer
    dx, dz = cx - 1.55, cz - d * 0.1
    _gbox(plaster, dx, dz, WALL_TOP + 0.55, 1.5, 1.6, 1.4)
    _pitched_solid(slate, dx - 1.05, dx + 1.05, dz - 1.0, dz + 1.0, WALL_TOP + 1.95, WALL_TOP + 0.65, dx, thick=0.08)
    _gbox(timber, dx, dz - 0.72, WALL_TOP + 0.95, 0.95, 0.14, 0.9)
    _gbox(glass, dx, dz - 0.78, WALL_TOP + 0.95, 0.72, 0.04, 0.7)

    # Crooked chimney
    chim_x, chim_z = X0 + 1.45, Z1 - 1.4
    for i in range(5):
        t = (i + 0.5) / 5
        _gbox(stone, chim_x + 0.2 * t, chim_z - 0.14 * t, WALL_TOP + 0.35 + i * 0.85, 0.7 - i * 0.04, 0.7 - i * 0.04, 0.9)
    _gbox(stone, chim_x + 0.2, chim_z - 0.14, WALL_TOP + 4.4, 0.88, 0.88, 0.2)
    _gbox(paint, chim_x + 0.24, chim_z - 0.16, WALL_TOP + 4.6, 0.36, 0.36, 0.42)

    # Windows
    for wz in (DOOR_Z - 2.2, DOOR_Z + 2.3):
        if Z0 + 0.9 < wz < Z1 - 0.9:
            _gbox(timber, jet_east - 0.05, wz, LOFT + 1.55, 0.18, 1.15, 1.4)
            _gbox(glass, jet_east + 0.02, wz, LOFT + 1.55, 0.04, 0.88, 1.1)
            for mz in (-0.28, 0.28):
                _gbox(timber, jet_east + 0.02, wz + mz, LOFT + 1.55, 0.05, 0.05, 1.05)
    for wz in (DOOR_Z - 1.75, DOOR_Z + 2.15):
        if Z0 + 1.0 < wz < Z1 - 1.0:
            _gbox(timber, jet_west + 0.1, wz, LOFT + 1.5, 0.16, 1.0, 1.25)
            _gbox(glass, jet_west + 0.04, wz, LOFT + 1.5, 0.04, 0.75, 0.95)

    # Sign + lanterns
    _gbox(iron, X1 + 1.5, DOOR_Z + 1.55, GROUND + 3.15, 0.07, 0.07, 1.05)
    _gbox(iron, X1 + 1.62, DOOR_Z + 1.55, GROUND + 2.55, 0.4, 0.08, 0.08)
    _gbox(paint, X1 + 1.78, DOOR_Z + 1.55, GROUND + 2.5, 0.12, 0.82, 0.62)
    for side in (-1.4, 1.4):
        _gbox(iron, X1 + 0.58, DOOR_Z + side, GROUND + 2.45, 0.06, 0.06, 0.42)
        _gbox(iron, X1 + 0.75, DOOR_Z + side, GROUND + 2.18, 0.22, 0.22, 0.26)

    parts = [
        mesh_of("bay_ollivanders__plaster", plaster, plaster_m, grain=0.035, seed=21),
        mesh_of("bay_ollivanders__timber", timber, timber_m, grain=0.05, seed=22),
        mesh_of("bay_ollivanders__stone", stone, stone_m, grain=0.03, seed=23),
        mesh_of("bay_ollivanders__slate", slate, slate_m, grain=0.025, seed=24),
        mesh_of("bay_ollivanders__paint", paint, paint_m, grain=0.035, seed=25),
        mesh_of("bay_ollivanders__glass", glass, glass_m, grain=0),
        mesh_of("bay_ollivanders__iron", iron, iron_m, grain=0.02, seed=26),
        mesh_of("bay_ollivanders__wood", wood, wood_m, grain=0.045, seed=27),
    ]
    # Mid-poly finish on opaque architecture (skip glass)
    for obj, width in zip(parts, (0.012, 0.01, 0.016, 0.011, 0.01, None, 0.006, 0.01)):
        if width is not None:
            _midpoly(obj, width=width)

    mn, mx = bounds(parts)
    center = ((mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2, -((mn[1] + mx[1]) / 2))
    keep("bay_ollivanders", parts, "architecture")

    # Patch OLLIVANDERS_SHELL; keep PIPPIN if present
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
    return parts, center
