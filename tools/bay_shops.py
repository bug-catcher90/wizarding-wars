"""High Street shop shells — Ollivanders and Pippin's.

Vernacular exteriors from docs/bellhollow/ollivanders|pippin/{PLAN,EXTERIOR}.md
and concept/. Blender Y is −game Z. Called from tools/bay_kit.py after the inn.

Ground for shops is 0; the game lifts by Building.y.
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
DOOR_HALF = 0.58
JET = 0.72
DOOR_H = 2.35


def _game_box(bm, x, z, y, sx, sz, sy):
    add_box(bm, (x, -z, y), (sx, sz, sy))


def _mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return new_mat(name, color, rough, metal, emit, alpha)


def _quad_game(bm, pts, flip=False):
    """pts are game (x, z, y)."""
    order = list(reversed(pts)) if flip else pts
    bm.faces.new([bm.verts.new((x, -z, y)) for x, z, y in order])


def _beam(bm, start, end, width, depth):
    """Board from start to end in game (x, z, y)."""
    pa = mathutils.Vector((start[0], -start[1], start[2]))
    pb = mathutils.Vector((end[0], -end[1], end[2]))
    delta = pb - pa
    length = delta.length
    if length < 0.05:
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


def _wall_run(axis, fixed, a0, a1, y0, y1, holes, mesh, thick=THICK):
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
    for s0, s1 in spans:
        if s1 - s0 < 0.12:
            continue
        mid = (s0 + s1) / 2
        length = s1 - s0
        sy = y1 - y0
        cy = (y0 + y1) / 2
        if axis == "x":
            _game_box(mesh, mid, fixed, cy, length, thick, sy)
        else:
            _game_box(mesh, fixed, mid, cy, thick, length, sy)


def _cut_rects(rect, holes):
    rects = [rect]
    for hole in holes:
        nxt = []
        ha0, ha1, hy0, hy1 = hole
        for ra0, ra1, ry0, ry1 in rects:
            if ha1 <= ra0 or ha0 >= ra1 or hy1 <= ry0 or hy0 >= ry1:
                nxt.append((ra0, ra1, ry0, ry1))
                continue
            if hy0 > ry0:
                nxt.append((ra0, ra1, ry0, min(ry1, hy0)))
            if hy1 < ry1:
                nxt.append((ra0, ra1, max(ry0, hy1), ry1))
            mid_y0, mid_y1 = max(ry0, hy0), min(ry1, hy1)
            if mid_y1 > mid_y0:
                if ha0 > ra0:
                    nxt.append((ra0, min(ra1, ha0), mid_y0, mid_y1))
                if ha1 < ra1:
                    nxt.append((max(ra0, ha1), ra1, mid_y0, mid_y1))
        rects = nxt
    return rects


def _rubble_face(stone, axis, fixed, a0, a1, y0, y1, outward, holes, seed):
    """Course rubble on one face. axis 'z' = wall at fixed x; 'x' = wall at fixed z."""
    inset = 0.1
    run0, run1 = a0 + inset, a1 - inset
    y = y0
    course = 0
    while y < y1 - 0.02:
        height = 0.15 + ((seed + course * 3) % 5) * 0.03
        if y + height > y1:
            height = y1 - y
        cursor = run0 + (0.16 if course % 2 else 0.0)
        index = 0
        while cursor < run1 - 0.04:
            width = 0.28 + ((seed + course * 5 + index * 3) % 7) * 0.075
            if cursor + width > run1:
                width = run1 - cursor
            proud = 0.03 if (index + course) % 6 == 0 else 0.0
            thick = 0.09 + proud
            center = fixed + outward * (thick / 2)
            for s0, s1, b0, b1 in _cut_rects((cursor, cursor + width, y, y + height), holes):
                if s1 - s0 < 0.04 or b1 - b0 < 0.04:
                    continue
                if axis == "z":
                    _game_box(stone, center, (s0 + s1) / 2, (b0 + b1) / 2, thick, s1 - s0, b1 - b0)
                else:
                    _game_box(stone, (s0 + s1) / 2, center, (b0 + b1) / 2, s1 - s0, thick, b1 - b0)
            cursor += width + 0.02
            index += 1
        y += height
        course += 1


def _pitched_main(slate, timber, x_w, x_e, z0, z1, ridge_y, eave_y, ridge_x=None):
    """Main roof, ridge running N–S (along z)."""
    if ridge_x is None:
        ridge_x = (x_w + x_e) / 2

    def y_at(x):
        if x <= ridge_x:
            t = (ridge_x - x) / max(ridge_x - x_w, 0.01)
        else:
            t = (x - ridge_x) / max(x_e - ridge_x, 0.01)
        return ridge_y + (eave_y - ridge_y) * t

    # West pitch + east pitch (outer skin)
    _quad_game(slate, [(ridge_x, z0, ridge_y), (ridge_x, z1, ridge_y), (x_w, z1, eave_y), (x_w, z0, eave_y)])
    _quad_game(slate, [(ridge_x, z0, ridge_y), (x_e, z0, eave_y), (x_e, z1, eave_y), (ridge_x, z1, ridge_y)])
    # Underside
    _quad_game(
        timber,
        [(ridge_x, z0, ridge_y - 0.07), (x_w, z0, eave_y - 0.07), (x_w, z1, eave_y - 0.07), (ridge_x, z1, ridge_y - 0.07)],
        flip=True,
    )
    _quad_game(
        timber,
        [(ridge_x, z0, ridge_y - 0.07), (ridge_x, z1, ridge_y - 0.07), (x_e, z1, eave_y - 0.07), (x_e, z0, eave_y - 0.07)],
        flip=True,
    )
    _game_box(timber, ridge_x, (z0 + z1) / 2, ridge_y + 0.04, 0.16, z1 - z0 + 0.1, 0.1)
    for verge in (z0, z1):
        _beam(timber, (ridge_x, verge, ridge_y), (x_w, verge, eave_y), 0.04, 0.12)
        _beam(timber, (ridge_x, verge, ridge_y), (x_e, verge, eave_y), 0.04, 0.12)


def _street_gable(slate, plaster, timber, glass, x_face, door_z, wall_top, span=3.4, rise=2.85, depth=2.4):
    """Steep gable facing +X (street). Triangular plaster end + slate pitches."""
    z0, z1 = door_z - span / 2, door_z + span / 2
    peak_x = x_face + depth * 0.55
    peak_y = wall_top + rise
    eave_y = wall_top + 0.35
    ridge_z = door_z
    # North pitch of street gable
    _quad_game(
        slate,
        [
            (x_face - 0.05, z0, eave_y),
            (peak_x, ridge_z, peak_y),
            (x_face + depth, z0 + 0.2, eave_y + 0.2),
            (x_face + 0.2, z0, eave_y),
        ],
    )
    # South pitch
    _quad_game(
        slate,
        [
            (x_face - 0.05, z1, eave_y),
            (x_face + 0.2, z1, eave_y),
            (x_face + depth, z1 - 0.2, eave_y + 0.2),
            (peak_x, ridge_z, peak_y),
        ],
    )
    # Plaster gable triangle on street face
    v0 = plaster.verts.new((x_face + 0.04, -(z0 + 0.12), wall_top))
    v1 = plaster.verts.new((x_face + 0.04, -(z1 - 0.12), wall_top))
    v2 = plaster.verts.new((x_face + 0.04, -ridge_z, peak_y - 0.2))
    plaster.faces.new((v0, v1, v2))
    # Gable window
    wy = wall_top + rise * 0.38
    _game_box(timber, x_face + 0.08, door_z, wy, 0.14, 0.95, 1.15)
    _game_box(glass, x_face + 0.14, door_z, wy, 0.04, 0.72, 0.9)
    _beam(timber, (peak_x, ridge_z, peak_y), (peak_x, ridge_z, peak_y + 0.55), 0.08, 0.08)


def _shopfront_bay(paint, timber, glass, wood, x1, door_z, z0, z1, paint_door=True, planters=False):
    """Bowed east shopfront with door gap, mullions, valance."""
    # Bays north and south of door — bowed depths
    specs = [
        (door_z - 2.05, 1.15, 0.85),
        (door_z - 1.05, 0.85, 1.05),
        # door keep-out around door_z
        (door_z + 1.05, 0.85, 1.1),
        (door_z + 2.15, 1.2, 1.25),
    ]
    for z_mid, span, depth in specs:
        if z_mid - span / 2 < z0 + 0.4 or z_mid + span / 2 > z1 - 0.4:
            continue
        if abs(z_mid - door_z) < DOOR_HALF + span / 2 - 0.08:
            continue
        # Bay body (slightly trapezoid via two depths)
        _game_box(paint, x1 + depth * 0.48, z_mid, GROUND + 1.2, depth, span, 2.35)
        # Sill
        _game_box(timber, x1 + depth * 0.5, z_mid, GROUND + 0.35, depth + 0.08, span + 0.1, 0.14)
        # Cornice
        _game_box(timber, x1 + depth * 0.5, z_mid, GROUND + 2.48, depth + 0.12, span + 0.12, 0.16)
        # Glass with mullion grid
        gx = x1 + depth * 0.92
        _game_box(glass, gx, z_mid, GROUND + 1.35, 0.04, span * 0.72, 1.55)
        for mz in (-0.22, 0.22):
            if abs(mz) * 2 < span * 0.55:
                _game_box(timber, gx - 0.01, z_mid + mz * span, GROUND + 1.35, 0.05, 0.05, 1.5)
        _game_box(timber, gx - 0.01, z_mid, GROUND + 1.35, 0.05, span * 0.7, 0.05)
        _game_box(timber, gx - 0.01, z_mid, GROUND + 1.85, 0.05, span * 0.7, 0.05)
        if planters:
            _game_box(wood, x1 + depth * 0.55, z_mid, GROUND + 0.2, depth * 0.65, span * 0.65, 0.32)
            _game_box(paint, x1 + depth * 0.55, z_mid, GROUND + 0.42, depth * 0.4, span * 0.45, 0.12)

    # Door surround (painted pod)
    if paint_door:
        _game_box(paint, x1 + 0.28, door_z, GROUND + 1.2, 0.5, DOOR_HALF * 2 + 0.45, 2.45)
    _game_box(timber, x1 + 0.14, door_z, GROUND + 1.15, 0.18, DOOR_HALF * 2 + 0.22, 2.3)
    _game_box(timber, x1 + 0.14, door_z, GROUND + 2.4, 0.22, DOOR_HALF * 2 + 0.4, 0.18)
    # Valance strips (gap over door)
    _game_box(paint, x1 + 0.75, door_z - 1.7, GROUND + 2.55, 0.12, 1.5, 0.22)
    _game_box(paint, x1 + 0.85, door_z + 1.75, GROUND + 2.55, 0.12, 2.1, 0.22)


def _half_timber(timber, plaster_face_x, cz, d, loft, wall_top, lean=0.0):
    """Verticals, horizontals, and diagonal braces on a jettied face."""
    face = plaster_face_x + lean
    h = wall_top - loft
    mid_y = loft + h / 2
    for t in (-0.38, -0.18, 0.0, 0.18, 0.38):
        _game_box(timber, face, cz + t * d, mid_y, 0.11, 0.13, h * 0.92)
    for level in (0.08, 0.5, 0.92):
        _game_box(timber, face, cz, loft + h * level, 0.1, d * 0.9, 0.11)
    # Diagonals
    for side in (-1, 1):
        _beam(
            timber,
            (face, cz + side * d * 0.32, loft + 0.2),
            (face, cz + side * d * 0.05, wall_top - 0.25),
            0.09,
            0.1,
        )


def _shop_shell(
    asset,
    x0,
    z0,
    x1,
    z1,
    floors,
    door_z,
    paint_rgb,
    seed,
    *,
    planters=False,
    counter_xz=(-3.2, 14.2),
    shelf_zs=None,
    lean=0.04,
    ridge_bias=0.35,
):
    cx = (x0 + x1) / 2
    cz = (z0 + z1) / 2
    w = x1 - x0
    d = z1 - z0
    west, east = x0 + THICK, x1 - THICK
    north, south = z0 + THICK, z1 - THICK
    wall_top = GROUND + floors * STOREY
    loft = GROUND + STOREY
    door_holes = [(door_z - DOOR_HALF, door_z + DOOR_HALF)]
    if shelf_zs is None:
        shelf_zs = (north + 0.35, south - 0.35)

    plaster_m = _mat(f"{asset}_plaster", (0.82, 0.76, 0.64), 0.88)
    timber_m = _mat(f"{asset}_timber", (0.26, 0.15, 0.08), 0.8)
    stone_m = _mat(f"{asset}_stone", (0.5, 0.47, 0.42), 0.94)
    slate_m = _mat(f"{asset}_slate", (0.3, 0.33, 0.38), 0.76)
    paint_m = _mat(f"{asset}_paint", paint_rgb, 0.68)
    glass_m = _mat(f"{asset}_glass", (0.55, 0.72, 0.78), 0.08, 0.0, 0.0, 0.32)
    iron_m = _mat(f"{asset}_iron", (0.16, 0.16, 0.18), 0.42, 0.55)
    wood_m = _mat(f"{asset}_wood", (0.4, 0.26, 0.15), 0.84)

    plaster = bmesh.new()
    timber = bmesh.new()
    stone = bmesh.new()
    slate = bmesh.new()
    paint = bmesh.new()
    glass = bmesh.new()
    iron = bmesh.new()
    wood = bmesh.new()

    # --- Foundation curb ---
    _game_box(stone, cx, cz, GROUND - 0.25, w + 0.5, d + 0.5, 0.55)
    _game_box(stone, x1 + 0.28, cz, GROUND - 0.02, 0.4, d * 0.9, 0.3)

    # --- Ground rubble (with door holes on E/W) ---
    door_rect_holes = [(door_z - DOOR_HALF, door_z + DOOR_HALF, GROUND, GROUND + DOOR_H)]
    _rubble_face(stone, "z", x0, z0, z1, GROUND, loft - 0.12, -1.0, door_rect_holes, seed)
    _rubble_face(stone, "z", x1, z0, z1, GROUND, loft - 0.12, 1.0, door_rect_holes, seed + 7)
    _rubble_face(stone, "x", z0, x0, x1, GROUND, loft - 0.12, -1.0, [], seed + 13)
    _rubble_face(stone, "x", z1, x0, x1, GROUND, loft - 0.12, 1.0, [], seed + 19)
    # Structural backup walls (thin, behind rubble) so the shell is closed
    _wall_run("z", x0 + THICK / 2, z0, z1, GROUND, loft, door_holes, stone, thick=THICK * 0.85)
    _wall_run("z", x1 - THICK / 2, z0, z1, GROUND, loft, door_holes, stone, thick=THICK * 0.85)
    _wall_run("x", z0 + THICK / 2, x0, x1, GROUND, loft, [], stone, thick=THICK * 0.85)
    _wall_run("x", z1 - THICK / 2, x0, x1, GROUND, loft, [], stone, thick=THICK * 0.85)
    for fx in (x0 + THICK / 2, x1 - THICK / 2):
        _game_box(stone, fx, door_z, GROUND + DOOR_H - 0.12, THICK * 1.2, DOOR_HALF * 2 + 0.3, 0.36)
        _game_box(timber, fx + (0.05 if fx > cx else -0.05), door_z, GROUND + 1.15, 0.09, DOOR_HALF * 1.9, 2.2)

    # --- Upper plaster jettied east (slight lean / wonk) ---
    jet_east = x1 + JET + lean
    jet_west = x0 - lean * 0.4
    _wall_run("z", jet_west + THICK / 2, z0, z1, loft, wall_top, [], plaster)
    _wall_run("z", jet_east - THICK / 2, z0, z1, loft, wall_top, [], plaster)
    _wall_run("x", z0 + THICK / 2 + lean * 0.15, jet_west, jet_east, loft, wall_top, [], plaster)
    _wall_run("x", z1 - THICK / 2 - lean * 0.1, jet_west, jet_east, loft, wall_top, [], plaster)
    # Jetty sole + corbels
    _game_box(timber, (x1 + jet_east) / 2, cz, loft - 0.05, JET + 0.25, d * 0.95, 0.15)
    for i in range(6):
        t = -0.4 + i * 0.16
        _beam(
            timber,
            (x1 + 0.05, cz + t * d, loft - 0.55),
            (jet_east - 0.08, cz + t * d, loft - 0.02),
            0.1,
            0.12,
        )
    _half_timber(timber, jet_east - 0.06, cz, d, loft, wall_top, lean=0.0)
    # West face timber accents
    for t in (-0.3, 0.0, 0.3):
        _game_box(timber, jet_west + 0.08, cz + t * d, loft + STOREY / 2, 0.1, 0.12, STOREY * 0.88)
    for side in (-1, 1):
        _beam(
            timber,
            (jet_west + 0.08, cz + side * d * 0.28, loft + 0.25),
            (jet_west + 0.08, cz + side * d * 0.08, wall_top - 0.3),
            0.08,
            0.09,
        )

    # --- Shopfront ---
    _shopfront_bay(paint, timber, glass, wood, x1, door_z, z0, z1, paint_door=True, planters=planters)

    # --- Floors ---
    _game_box(wood, cx, cz, GROUND + 0.04, w - THICK * 2, d - THICK * 2, 0.08)
    stair_x0 = x0 + 0.92
    stair_z1 = z1 - 0.92
    stair_x1 = stair_x0 + 2.4
    stair_z0 = stair_z1 - (9 * 0.28 + 1.22)
    for px0, pz0, px1, pz1 in (
        (west, north, east, stair_z0),
        (stair_x1, stair_z0, east, south),
        (west, stair_z0, stair_x0, south),
    ):
        if px1 - px0 < 0.3 or pz1 - pz0 < 0.3:
            continue
        _game_box(wood, (px0 + px1) / 2, (pz0 + pz1) / 2, loft + 0.04, px1 - px0, pz1 - pz0, 0.08)

    # Interior shelf / counter massing
    for sz in shelf_zs:
        _game_box(timber, west + 0.38, sz, GROUND + 1.35, 0.38, 1.8, 2.5)
    bar_x, bar_z = counter_xz
    _game_box(wood, bar_x, bar_z, GROUND + 0.55, 2.5, 0.55, 1.05)
    _game_box(wood, cx + 0.55, north + 1.35, loft + 0.55, 1.25, 0.55, 0.72)

    # --- Roofs ---
    eave_y = wall_top + 0.25
    ridge_y = wall_top + 2.75
    roof_w = jet_west - 0.35
    roof_e = jet_east + 0.45
    ridge_x = cx + ridge_bias
    _pitched_main(slate, timber, roof_w, roof_e, z0 - 0.25, z1 + 0.25, ridge_y, eave_y, ridge_x=ridge_x)
    # Secondary lower ridge (asymmetric massing)
    _pitched_main(
        slate,
        timber,
        roof_w + 0.8,
        roof_e - 0.4,
        z0 + d * 0.08,
        door_z - 0.4,
        wall_top + 1.85,
        wall_top + 0.15,
        ridge_x=cx - 0.5,
    )
    _street_gable(slate, plaster, timber, glass, jet_east, door_z, wall_top, span=min(3.6, d * 0.55), rise=2.9, depth=2.2)

    # West dormer
    dx, dz = cx - 1.5, cz - d * 0.12
    _game_box(plaster, dx, dz, wall_top + 0.55, 1.45, 1.55, 1.35)
    _pitched_main(slate, timber, dx - 1.0, dx + 1.0, dz - 0.95, dz + 0.95, wall_top + 1.85, wall_top + 0.7, ridge_x=dx)
    _game_box(timber, dx, dz - 0.7, wall_top + 0.9, 0.9, 0.12, 0.85)
    _game_box(glass, dx, dz - 0.75, wall_top + 0.9, 0.7, 0.04, 0.65)

    # Crooked chimney (leans toward +X and −Z)
    chim_x = x0 + 1.4
    chim_z = z1 - 1.35
    lean_x, lean_z = 0.18, -0.12
    for i, h in enumerate((1.1, 1.1, 1.0, 0.7)):
        t = (i + 0.5) / 4
        _game_box(
            stone,
            chim_x + lean_x * t,
            chim_z + lean_z * t,
            wall_top + 0.4 + i * 0.95,
            0.72 - i * 0.04,
            0.72 - i * 0.04,
            h,
        )
    _game_box(stone, chim_x + lean_x, chim_z + lean_z, wall_top + 4.0, 0.85, 0.85, 0.22)
    _game_box(paint, chim_x + lean_x + 0.05, chim_z + lean_z - 0.04, wall_top + 4.25, 0.35, 0.35, 0.45)

    # Upper windows
    for wz in (door_z - 2.15, door_z + 2.25):
        if wz <= z0 + 0.9 or wz >= z1 - 0.9:
            continue
        _game_box(timber, jet_east - 0.06, wz, loft + 1.55, 0.18, 1.1, 1.35)
        _game_box(glass, jet_east, wz, loft + 1.55, 0.04, 0.85, 1.05)
        for mz in (-0.25, 0.25):
            _game_box(timber, jet_east, wz + mz, loft + 1.55, 0.05, 0.05, 1.0)
    for wz in (door_z - 1.7, door_z + 2.1):
        if wz <= z0 + 0.95 or wz >= z1 - 0.95:
            continue
        _game_box(timber, jet_west + 0.1, wz, loft + 1.5, 0.16, 0.95, 1.2)
        _game_box(glass, jet_west + 0.04, wz, loft + 1.5, 0.04, 0.72, 0.92)

    # Sign + lanterns
    _game_box(iron, x1 + 1.45, door_z + 1.5, GROUND + 3.1, 0.07, 0.07, 1.0)
    _game_box(iron, x1 + 1.55, door_z + 1.5, GROUND + 2.55, 0.35, 0.08, 0.08)
    _game_box(paint, x1 + 1.7, door_z + 1.5, GROUND + 2.5, 0.12, 0.78, 0.6)
    for side in (-1.35, 1.35):
        _game_box(iron, x1 + 0.55, door_z + side, GROUND + 2.4, 0.06, 0.06, 0.4)
        _game_box(iron, x1 + 0.72, door_z + side, GROUND + 2.15, 0.2, 0.2, 0.25)

    parts = [
        mesh_of(f"{asset}__plaster", plaster, plaster_m, grain=0.04, seed=seed),
        mesh_of(f"{asset}__timber", timber, timber_m, grain=0.06, seed=seed + 1),
        mesh_of(f"{asset}__stone", stone, stone_m, grain=0.04, seed=seed + 2),
        mesh_of(f"{asset}__slate", slate, slate_m, grain=0.03, seed=seed + 3),
        mesh_of(f"{asset}__paint", paint, paint_m, grain=0.04, seed=seed + 4),
        mesh_of(f"{asset}__glass", glass, glass_m, grain=0),
        mesh_of(f"{asset}__iron", iron, iron_m, grain=0.02, seed=seed + 5),
        mesh_of(f"{asset}__wood", wood, wood_m, grain=0.05, seed=seed + 6),
    ]
    mn, mx = bounds(parts)
    center = ((mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2, -((mn[1] + mx[1]) / 2))
    keep(asset, parts, "architecture")
    return parts, center


def build_high_street_shops():
    """Pippin blockout only. Ollivanders is built by tools/bay_ollivanders.py (Hero 1)."""
    _pip, pc = _shop_shell(
        "bay_pippin",
        -8.0,
        2.0,
        0.0,
        9.8,
        2,
        3.5,
        (0.16, 0.36, 0.22),
        seed=34,
        planters=True,
        counter_xz=(-3.0, 6.6),
        shelf_zs=(2.75, 9.05),
        lean=0.06,
        ridge_bias=-0.25,
    )
    # Preserve OLLIVANDERS_SHELL written by bay_ollivanders.py
    ollie_line = "export const OLLIVANDERS_SHELL = { x: -2.7138, y: 5.1000, z: 13.0250 }\n"
    if os.path.isfile(SHOP_TS):
        with open(SHOP_TS, encoding="utf-8") as handle:
            for line in handle:
                if line.startswith("export const OLLIVANDERS_SHELL"):
                    ollie_line = line if line.endswith("\n") else line + "\n"
                    break
    text = (
        "/** Generated by tools/bay_ollivanders.py + bay_shops.py. Ground authored at 0. */\n"
        f"{ollie_line}"
        f"export const PIPPIN_SHELL = {{ x: {pc[0]:.4f}, y: {pc[1]:.4f}, z: {pc[2]:.4f} }}\n"
    )
    with open(SHOP_TS, "w", encoding="utf-8") as handle:
        handle.write(text)
    print("pippin center", pc)
