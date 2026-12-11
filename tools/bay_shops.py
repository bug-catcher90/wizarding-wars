"""High Street shop shells — Ollivanders and Pippin's.

Built from docs/bellhollow/ollivanders/PLAN.md and docs/bellhollow/pippin/PLAN.md.
Original vernacular meshes (Scottish Highlands / Tudor–Gothic). Blender Y is −game Z
so Y-up glTF lands on valley axes. Called from tools/bay_kit.py after the inn assembly.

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
JET = 0.70


def _game_box(bm, x, z, y, sx, sz, sy):
    add_box(bm, (x, -z, y), (sx, sz, sy))


def _mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return new_mat(name, color, rough, metal, emit, alpha)


def _wall_run(axis, fixed, a0, a1, y0, y1, holes, mesh):
    """Axis 'x' wall along x at fixed z; 'z' wall along z at fixed x. holes = [(at0,at1)]."""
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
            _game_box(mesh, mid, fixed, cy, length, THICK, sy)
        else:
            _game_box(mesh, fixed, mid, cy, THICK, length, sy)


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
):
    """One complete shop: stone base, jettied plaster, bowed shopfront with door gap, roof, chimney."""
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

    plaster_m = _mat(f"{asset}_plaster", (0.78, 0.72, 0.62), 0.9)
    timber_m = _mat(f"{asset}_timber", (0.28, 0.16, 0.08), 0.82)
    stone_m = _mat(f"{asset}_stone", (0.48, 0.46, 0.42), 0.94)
    slate_m = _mat(f"{asset}_slate", (0.32, 0.35, 0.40), 0.78)
    paint_m = _mat(f"{asset}_paint", paint_rgb, 0.7)
    glass_m = _mat(f"{asset}_glass", (0.55, 0.72, 0.78), 0.08, 0.0, 0.0, 0.35)
    iron_m = _mat(f"{asset}_iron", (0.18, 0.18, 0.2), 0.45, 0.55)
    wood_m = _mat(f"{asset}_wood", (0.42, 0.28, 0.16), 0.85)

    plaster = bmesh.new()
    timber = bmesh.new()
    stone = bmesh.new()
    slate = bmesh.new()
    paint = bmesh.new()
    glass = bmesh.new()
    iron = bmesh.new()
    wood = bmesh.new()

    # --- Foundation ---
    _game_box(stone, cx, cz, GROUND - 0.22, w + 0.4, d + 0.4, 0.58)
    # Stepped curb on street (east)
    _game_box(stone, x1 + 0.22, cz, GROUND - 0.05, 0.35, d * 0.92, 0.28)

    # --- Ground storey stone walls with E/W door gaps ---
    _wall_run("z", x0 + THICK / 2, z0, z1, GROUND, loft, door_holes, stone)  # west
    _wall_run("z", x1 - THICK / 2, z0, z1, GROUND, loft, door_holes, stone)  # east
    _wall_run("x", z0 + THICK / 2, x0, x1, GROUND, loft, [], stone)  # north
    _wall_run("x", z1 - THICK / 2, x0, x1, GROUND, loft, [], stone)  # south
    for fx in (x0 + THICK / 2, x1 - THICK / 2):
        _game_box(stone, fx, door_z, GROUND + 2.35, THICK * 1.15, DOOR_HALF * 2 + 0.28, 0.38)
        # Oak door leaf mass (slightly inset; game leaf is separate)
        _game_box(timber, fx + (0.04 if fx > cx else -0.04), door_z, GROUND + 1.15, 0.08, DOOR_HALF * 1.85, 2.2)

    # --- Upper storey plaster, jettied on east ---
    jet_east = x1 + JET
    _wall_run("z", x0 + THICK / 2, z0, z1, loft, wall_top, [], plaster)
    _wall_run("z", jet_east - THICK / 2, z0, z1, loft, wall_top, [], plaster)
    _wall_run("x", z0 + THICK / 2, x0, jet_east, loft, wall_top, [], plaster)
    _wall_run("x", z1 - THICK / 2, x0, jet_east, loft, wall_top, [], plaster)
    # Jetty sole / corbels
    _game_box(timber, (x1 + jet_east) / 2, cz, loft - 0.06, JET + 0.18, d * 0.94, 0.16)
    for i in range(5):
        t = -0.38 + i * 0.19
        _game_box(timber, x1 + JET * 0.35, cz + t * d, loft - 0.28, 0.22, 0.18, 0.45)
    # Half-timber on jetty face
    for t in (-0.32, -0.12, 0.12, 0.32):
        _game_box(timber, jet_east - 0.05, cz + t * d, loft + STOREY / 2, 0.12, 0.14, STOREY * 0.9)
    for level in (0.12, 0.5, 0.88):
        _game_box(timber, jet_east - 0.05, cz, loft + STOREY * level, 0.1, d * 0.88, 0.11)
    # West face half-timber accents
    for t in (-0.3, 0.0, 0.3):
        _game_box(timber, x0 + 0.08, cz + t * d, loft + STOREY / 2, 0.1, 0.12, STOREY * 0.85)

    # --- Bowed shopfront on EAST — bays north and south of the door, never plugging it ---
    bay_specs = [
        # (z_mid, span, depth)
        (door_z - 1.55, 1.05, 0.95),
        (door_z + 1.55, 1.05, 1.05),
        (door_z + 2.85, 0.95, 1.2),
    ]
    for z_mid, span, depth in bay_specs:
        if z_mid - span / 2 < z0 + 0.35 or z_mid + span / 2 > z1 - 0.35:
            continue
        # Skip if this bay overlaps the door keep-out
        if abs(z_mid - door_z) < DOOR_HALF + span / 2 - 0.05:
            continue
        _game_box(paint, x1 + depth / 2, z_mid, GROUND + 1.25, depth, span, 2.4)
        # Mullioned glass
        _game_box(glass, x1 + depth * 0.78, z_mid, GROUND + 1.35, 0.05, span * 0.68, 1.45)
        _game_box(timber, x1 + depth * 0.78, z_mid, GROUND + 1.35, 0.04, 0.06, 1.4)
        _game_box(timber, x1 + depth / 2, z_mid, GROUND + 2.5, depth + 0.1, span + 0.08, 0.14)
        if planters:
            _game_box(wood, x1 + depth * 0.55, z_mid, GROUND + 0.22, depth * 0.7, span * 0.7, 0.28)
    # Valance spanning shopfront (gap over door)
    _game_box(paint, x1 + 0.72, door_z - 1.6, GROUND + 2.58, 0.14, 1.4, 0.2)
    _game_box(paint, x1 + 0.72, door_z + 1.7, GROUND + 2.58, 0.14, 2.0, 0.2)
    # Door frame trim on street
    _game_box(timber, x1 + 0.12, door_z, GROUND + 1.2, 0.16, DOOR_HALF * 2 + 0.2, 2.35)
    _game_box(timber, x1 + 0.12, door_z, GROUND + 2.45, 0.18, DOOR_HALF * 2 + 0.35, 0.16)

    # --- Floors ---
    _game_box(wood, cx, cz, GROUND + 0.04, w - THICK * 2, d - THICK * 2, 0.08)
    # Loft with SW stair hole (matches wellAgainst w,s roughly)
    stair_x0 = x0 + 0.92
    stair_z1 = z1 - 0.92
    stair_x1 = stair_x0 + 2.4
    stair_z0 = stair_z1 - (9 * 0.28 + 1.22)
    pads = [
        (west, north, east, stair_z0),
        (stair_x1, stair_z0, east, south),
        (west, stair_z0, stair_x0, south),
    ]
    for px0, pz0, px1, pz1 in pads:
        if px1 - px0 < 0.3 or pz1 - pz0 < 0.3:
            continue
        _game_box(wood, (px0 + px1) / 2, (pz0 + pz1) / 2, loft + 0.04, px1 - px0, pz1 - pz0, 0.08)

    # --- Built-in shelf massing (props also dress via furnish*) ---
    for sz in shelf_zs:
        _game_box(timber, west + 0.38, sz, GROUND + 1.35, 0.38, 1.8, 2.5)
    bar_x, bar_z = counter_xz
    _game_box(wood, bar_x, bar_z, GROUND + 0.55, 2.5, 0.55, 1.05)
    # Loft study desk mass
    _game_box(wood, cx + 0.6, north + 1.4, loft + 0.55, 1.3, 0.6, 0.75)

    # --- Roof: main mass + street gable + dormer + crooked chimney ---
    roof_cx = cx + JET / 2
    # Main slate volume (asymmetric, taller toward street)
    _game_box(slate, roof_cx, cz, wall_top + 0.85, w + JET + 0.9, d + 0.95, 0.55)
    _game_box(slate, roof_cx + 0.4, cz - d * 0.08, wall_top + 1.55, w * 0.7, d * 0.75, 0.85)
    # Steep street gable over door
    _game_box(slate, jet_east + 0.15, door_z, wall_top + 1.9, 2.8, 3.6, 2.6)
    _game_box(plaster, jet_east - 0.05, door_z, wall_top + 1.5, 0.2, 2.8, 2.0)
    _game_box(timber, jet_east + 0.15, door_z, wall_top + 3.25, 0.22, 0.22, 0.95)
    # West dormer
    _game_box(plaster, cx - 1.4, cz - d * 0.12, wall_top + 0.55, 1.55, 1.65, 1.4)
    _game_box(slate, cx - 1.4, cz - d * 0.12, wall_top + 1.45, 1.9, 2.0, 0.95)
    _game_box(glass, cx - 1.4, cz - d * 0.12 - 0.7, wall_top + 0.85, 0.9, 0.05, 0.85)
    # Crooked chimney SW ridge
    chim_x = x0 + 1.35
    chim_z = z1 - 1.45
    _game_box(stone, chim_x, chim_z, wall_top + 1.55, 0.78, 0.78, 3.15)
    _game_box(stone, chim_x + 0.12, chim_z - 0.1, wall_top + 3.15, 0.55, 0.55, 0.7)
    _game_box(paint, chim_x + 0.1, chim_z - 0.08, wall_top + 3.55, 0.35, 0.35, 0.5)

    # --- Upper windows east + ground side ---
    for wz in (door_z - 2.2, door_z + 2.2):
        if wz <= z0 + 0.85 or wz >= z1 - 0.85:
            continue
        _game_box(timber, jet_east - 0.08, wz, loft + 1.55, 0.2, 1.15, 1.4)
        _game_box(glass, jet_east - 0.02, wz, loft + 1.55, 0.05, 0.88, 1.1)
    # West windows
    for wz in (door_z - 1.8, door_z + 2.0):
        if wz <= z0 + 0.9 or wz >= z1 - 0.9:
            continue
        _game_box(timber, x0 + 0.12, wz, loft + 1.5, 0.18, 1.0, 1.25)
        _game_box(glass, x0 + 0.06, wz, loft + 1.5, 0.05, 0.75, 0.95)

    # Sign iron + board (east street)
    _game_box(iron, x1 + 1.4, door_z + 1.55, GROUND + 3.05, 0.08, 0.08, 0.95)
    _game_box(paint, x1 + 1.62, door_z + 1.55, GROUND + 2.55, 0.12, 0.75, 0.58)
    # Lantern brackets
    for side in (-1.4, 1.4):
        _game_box(iron, x1 + 0.55, door_z + side, GROUND + 2.35, 0.06, 0.06, 0.35)
        _game_box(iron, x1 + 0.7, door_z + side, GROUND + 2.15, 0.18, 0.18, 0.22)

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
    # Capture game-space centre BEFORE keep() recenters the group on the origin.
    mn, mx = bounds(parts)
    center = ((mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2, -((mn[1] + mx[1]) / 2))
    keep(asset, parts, "architecture")
    return parts, center


def build_high_street_shops():
    """Ollivanders (z 10..17) and Pippin's (z 2..9.8) on the west High Street terrace."""
    _ollie, oc = _shop_shell(
        "bay_ollivanders",
        -8.0,
        10.0,
        0.0,
        17.0,
        2,
        11.2,
        (0.22, 0.28, 0.42),  # navy
        seed=21,
        planters=False,
        counter_xz=(-3.2, 14.2),
        shelf_zs=(10.75, 16.25),
    )
    _pip, pc = _shop_shell(
        "bay_pippin",
        -8.0,
        2.0,
        0.0,
        9.8,
        2,
        3.5,
        (0.18, 0.38, 0.24),  # forest green
        seed=34,
        planters=True,
        counter_xz=(-3.0, 6.6),
        shelf_zs=(2.75, 9.05),
    )
    text = (
        "/** Generated by tools/bay_shops.py. Centers of High Street shop shells in game metres (ground authored at 0). */\n"
        f"export const OLLIVANDERS_SHELL = {{ x: {oc[0]:.4f}, y: {oc[1]:.4f}, z: {oc[2]:.4f} }}\n"
        f"export const PIPPIN_SHELL = {{ x: {pc[0]:.4f}, y: {pc[1]:.4f}, z: {pc[2]:.4f} }}\n"
    )
    with open(SHOP_TS, "w", encoding="utf-8") as handle:
        handle.write(text)
    print("shop centers", oc, pc)
