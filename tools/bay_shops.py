"""High Street shop shells — Ollivanders and Pippin's.

Original vernacular meshes (Scottish Highlands / Tudor–Gothic), measured to
docs/bellhollow/high-street/PLANS.md. Blender Y is −game Z so Y-up glTF lands
on valley axes. Called from tools/bay_kit.py after the inn assembly.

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


def _game_box(bm, x, z, y, sx, sz, sy):
    add_box(bm, (x, -z, y), (sx, sz, sy))


def _mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    return new_mat(name, color, rough, metal, emit, alpha)


def _shop_shell(asset, x0, z0, x1, z1, floors, door_z, paint_rgb, roof_k, seed):
    """One complete shop: stone base, jettied plaster, bowed shopfront, roof, chimney, interior floors."""
    cx = (x0 + x1) / 2
    cz = (z0 + z1) / 2
    w = x1 - x0
    d = z1 - z0
    west, east = x0 + THICK, x1 - THICK
    north, south = z0 + THICK, z1 - THICK
    wall_top = GROUND + floors * STOREY
    loft = GROUND + STOREY
    jet = 0.70
    door_half = 0.58

    plaster_m = _mat(f"{asset}_plaster", (0.78, 0.72, 0.62), 0.9)
    timber_m = _mat(f"{asset}_timber", (0.28, 0.16, 0.08), 0.82)
    stone_m = _mat(f"{asset}_stone", (0.48, 0.46, 0.42), 0.94)
    slate_m = _mat(f"{asset}_slate", (0.32, 0.35, 0.40) if roof_k == "slate" else (0.55, 0.28, 0.18), 0.78)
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

    # --- Foundation / ground stone course ---
    _game_box(stone, cx, cz, GROUND - 0.2, w + 0.35, d + 0.35, 0.55)

    # --- Ground storey walls (stone) with door gaps on E/W ---
    def wall_run(axis, fixed, a0, a1, y0, y1, holes, mesh):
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

    door_holes = [(door_z - door_half, door_z + door_half)]
    # Ground stone walls
    wall_run("z", x0 + THICK / 2, z0, z1, GROUND, loft, door_holes, stone)  # west
    wall_run("z", x1 - THICK / 2, z0, z1, GROUND, loft, door_holes, stone)  # east
    wall_run("x", z0 + THICK / 2, x0, x1, GROUND, loft, [], stone)  # north
    wall_run("x", z1 - THICK / 2, x0, x1, GROUND, loft, [], stone)  # south
    # Lintels over doors
    for fx in (x0 + THICK / 2, x1 - THICK / 2):
        _game_box(stone, fx, door_z, GROUND + 2.35, THICK * 1.1, door_half * 2 + 0.25, 0.35)

    # --- Upper storey plaster (jettied on east) ---
    jet_east = x1 + jet
    wall_run("z", x0 + THICK / 2, z0, z1, loft, wall_top, [], plaster)
    wall_run("z", jet_east - THICK / 2, z0, z1, loft, wall_top, [], plaster)
    wall_run("x", z0 + THICK / 2, x0, jet_east, loft, wall_top, [], plaster)
    wall_run("x", z1 - THICK / 2, x0, jet_east, loft, wall_top, [], plaster)
    # Jetty sole / corbel plate
    _game_box(timber, (x1 + jet_east) / 2, cz, loft - 0.05, jet + 0.15, d * 0.92, 0.14)
    # Half-timber strips on jetty face
    for t in (-0.28, 0.0, 0.28):
        _game_box(timber, jet_east - 0.05, cz + t * d, loft + STOREY / 2, 0.12, 0.14, STOREY * 0.88)
    for level in (0.15, 0.5, 0.85):
        _game_box(timber, jet_east - 0.05, cz, loft + STOREY * level, 0.1, d * 0.85, 0.12)

    # --- Bowed shopfront on east ground ---
    bay_z0 = door_z - 1.85
    spans = [0.9, 1.35, 0.9]
    depths = [0.95, 1.25, 0.95]
    along = bay_z0
    for i, (span, depth) in enumerate(zip(spans, depths)):
        mid = along + span / 2
        along += span + 0.06
        _game_box(paint, x1 + depth / 2, mid, GROUND + 1.3, depth, span, 2.5)
        _game_box(glass, x1 + depth * 0.72, mid, GROUND + 1.4, 0.05, span * 0.7, 1.5)
        _game_box(timber, x1 + depth / 2, mid, GROUND + 2.55, depth + 0.08, span + 0.06, 0.12)
    # Valance
    _game_box(paint, x1 + 0.7, door_z, GROUND + 2.62, 0.12, 3.5, 0.22)

    # --- Floors ---
    _game_box(wood, cx, cz, GROUND + 0.04, w - THICK * 2, d - THICK * 2, 0.08)
    # Loft with SW stair hole (matches wellAgainst w,s roughly)
    stair_x0 = x0 + 0.92
    stair_z1 = z1 - 0.92
    stair_x1 = stair_x0 + 2.4
    stair_z0 = stair_z1 - (9 * 0.28 + 1.22)
    # Floor as four pads around the hole
    pads = [
        (west, north, east, stair_z0),
        (stair_x1, stair_z0, east, south),
        (west, stair_z0, stair_x0, south),
    ]
    for px0, pz0, px1, pz1 in pads:
        if px1 - px0 < 0.3 or pz1 - pz0 < 0.3:
            continue
        _game_box(wood, (px0 + px1) / 2, (pz0 + pz1) / 2, loft + 0.04, px1 - px0, pz1 - pz0, 0.08)

    # --- Interior counter + shelves (placeholder massing inside the shell) ---
    bar_z = (door_z + south) / 2
    _game_box(wood, cx + 0.4, bar_z, GROUND + 0.55, 2.6, 0.55, 1.05)
    _game_box(timber, west + 0.35, (north + door_z) / 2, GROUND + 1.2, 0.35, (door_z - north) * 0.7, 2.2)
    _game_box(timber, west + 0.35, (door_z + south) / 2 + 0.4, GROUND + 1.2, 0.35, (south - door_z) * 0.55, 2.2)

    # --- Roof: main pitch + east gable + dormer ---
    ridge_y = wall_top + 2.6
    _game_box(slate, cx + jet / 2, cz, wall_top + 1.1, w + jet + 0.8, d + 0.9, 0.45)
    # Steep street gable
    _game_box(slate, jet_east + 0.2, door_z, wall_top + 1.8, 2.6, 3.4, 2.4)
    _game_box(timber, jet_east + 0.2, door_z, wall_top + 3.15, 0.2, 0.2, 0.85)
    # Dormer
    _game_box(plaster, cx - 1.2, cz - d * 0.15, wall_top + 0.6, 1.5, 1.6, 1.35)
    _game_box(slate, cx - 1.2, cz - d * 0.15, wall_top + 1.4, 1.8, 1.9, 0.9)
    # Crooked chimney
    chim_x = x0 + 1.3
    chim_z = z1 - 1.4
    _game_box(stone, chim_x, chim_z, wall_top + 1.5, 0.75, 0.75, 3.0)
    _game_box(paint, chim_x + 0.08, chim_z - 0.06, wall_top + 3.2, 0.32, 0.32, 0.55)

    # --- Windows (upper east + ground side) ---
    for wz in (door_z - 2.1, door_z + 2.1):
        if wz <= z0 + 0.8 or wz >= z1 - 0.8:
            continue
        _game_box(timber, jet_east - 0.08, wz, loft + 1.55, 0.2, 1.1, 1.35)
        _game_box(glass, jet_east - 0.02, wz, loft + 1.55, 0.05, 0.85, 1.05)
    # Sign iron + board
    _game_box(iron, x1 + 1.35, door_z + 1.6, GROUND + 3.0, 0.08, 0.08, 0.9)
    _game_box(paint, x1 + 1.55, door_z + 1.6, GROUND + 2.55, 0.12, 0.7, 0.55)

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
    _ollie, oc = _shop_shell(
        "bay_ollivanders",
        -8.0,
        10.0,
        0.0,
        17.0,
        2,
        11.2,
        (0.22, 0.28, 0.42),  # navy
        "slate",
        seed=21,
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
        "slate",
        seed=34,
    )
    text = (
        "/** Generated by tools/bay_shops.py. Centers of High Street shop shells in game metres (ground authored at 0). */\n"
        f"export const OLLIVANDERS_SHELL = {{ x: {oc[0]:.4f}, y: {oc[1]:.4f}, z: {oc[2]:.4f} }}\n"
        f"export const PIPPIN_SHELL = {{ x: {pc[0]:.4f}, y: {pc[1]:.4f}, z: {pc[2]:.4f} }}\n"
    )
    with open(SHOP_TS, "w", encoding="utf-8") as handle:
        handle.write(text)
    print("shop centers", oc, pc)
