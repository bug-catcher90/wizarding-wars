"""Ollivanders interior heroes — original mid-poly props for the wand shop.

Built into bay.glb via bay_kit.py. Metres, Blender Z up; room face is -Y (+Z in game at yaw 0).
"""

from __future__ import annotations

import math

import bmesh
import mathutils


def _box(bm, center, size):
    add_box(bm, center, size)


def build_wand_shop_props(oak, timber, iron, brass, linen, glass_mat=None):
    """Author wand-box shelf, counter, ladder, lamp, hanging pot."""
    paper = new_mat("bay_wand_paper", (0.78, 0.7, 0.52), 0.92)
    label = new_mat("bay_wand_label", (0.55, 0.42, 0.28), 0.85)
    navy = new_mat("bay_wand_navy", (0.12, 0.2, 0.42), 0.55)
    leaf_m = new_mat("bay_wand_leaf", (0.22, 0.45, 0.18), 0.9)
    clay = new_mat("bay_wand_clay", (0.55, 0.38, 0.28), 0.88)
    flame = new_mat("bay_wand_flame", (1.0, 0.75, 0.35), 0.35, 0.0, 2.2)
    glass = glass_mat or new_mat("bay_wand_glass", (0.7, 0.85, 0.9), 0.08, 0.0, 0.0, 0.35)

    # --- Single wand box (instance filler) ---
    bm = bmesh.new()
    _box(bm, (0, 0, 0.04), (0.12, 0.38, 0.08))
    _box(bm, (0, 0, 0.085), (0.1, 0.34, 0.01))
    wood = mesh_of("bay_wand_box__wood", bm, timber, grain=0.06, seed=71)
    bm = bmesh.new()
    _box(bm, (0, 0.02, 0.09), (0.08, 0.18, 0.008))
    lab = mesh_of("bay_wand_box__label", bm, label, grain=0.02, seed=72)
    keep("bay_wand_box", [wood, lab], "furn")

    # --- Shelf bay unit: ~1.15 m wide × 2.9 m tall, packed with boxes ---
    bm = bmesh.new()
    w, d, h = 1.15, 0.4, 2.9
    # Carcass
    _box(bm, (0, 0.18, h / 2), (w, 0.06, h))  # back
    _box(bm, (-w / 2 + 0.03, 0, h / 2), (0.06, d, h))
    _box(bm, (w / 2 - 0.03, 0, h / 2), (0.06, d, h))
    _box(bm, (0, 0, 0.03), (w, d, 0.06))
    _box(bm, (0, 0, h - 0.03), (w, d, 0.06))
    rows, cols = 9, 7
    for r in range(rows):
        zy = 0.18 + r * ((h - 0.35) / rows)
        _box(bm, (0, 0, zy), (w - 0.1, d - 0.04, 0.035))
        for c in range(cols):
            x = -w / 2 + 0.14 + c * ((w - 0.28) / max(1, cols - 1))
            jitter = ((r * 5 + c * 3) % 7) * 0.003
            _box(bm, (x, -0.02, zy + 0.07 + jitter), (0.11, 0.34, 0.07))
            if (r + c) % 4 == 0:
                _box(bm, (x, -0.02, zy + 0.11), (0.08, 0.16, 0.008))
    carcass = mesh_of("bay_wand_shelf__wood", bm, oak, grain=0.08, seed=73)
    bm = bmesh.new()
    for r in range(0, rows, 2):
        for c in range(0, cols, 3):
            x = -w / 2 + 0.14 + c * ((w - 0.28) / max(1, cols - 1))
            zy = 0.18 + r * ((h - 0.35) / rows) + 0.11
            _box(bm, (x, -0.02, zy), (0.075, 0.15, 0.006))
    labels = mesh_of("bay_wand_shelf__label", bm, label, grain=0.02, seed=74)
    keep("bay_wand_shelf", [carcass, labels], "furn")

    # --- Ornate wand counter (concept 03) — carved panels + navy kick ---
    bm = bmesh.new()
    # Main body
    for x in (-1.05, -0.52, 0.0, 0.52, 1.05):
        _box(bm, (x, -0.28, 0.5), (0.08, 0.07, 0.95))
    _box(bm, (0, -0.28, 0.92), (2.2, 0.07, 0.08))
    _box(bm, (0, -0.28, 0.1), (2.2, 0.07, 0.1))
    for x in (-0.78, -0.26, 0.26, 0.78):
        _box(bm, (x, -0.24, 0.52), (0.42, 0.03, 0.7))
        # Simple “carved” star block as raised diamond
        _box(bm, (x, -0.22, 0.55), (0.14, 0.02, 0.14))
        _box(bm, (x, -0.21, 0.55), (0.08, 0.025, 0.08))
    _box(bm, (0, -0.02, 1.02), (2.4, 0.72, 0.08))
    _box(bm, (0, -0.38, 0.98), (2.28, 0.05, 0.04))
    for x in (-1.05, 1.05):
        _box(bm, (x, 0.26, 0.48), (0.08, 0.08, 0.92))
    _box(bm, (0, 0.26, 0.12), (2.1, 0.06, 0.06))
    _box(bm, (1.12, 0.0, 0.5), (0.05, 0.55, 0.92))
    _box(bm, (0, -0.38, 0.18), (2.0, 0.04, 0.04))
    body = mesh_of("bay_wand_counter__wood", bm, oak, grain=0.09, seed=75)
    bm = bmesh.new()
    _box(bm, (0, -0.02, 1.06), (2.2, 0.58, 0.015))
    top = mesh_of("bay_wand_counter__top", bm, timber, grain=0.05, seed=76)
    bm = bmesh.new()
    _box(bm, (0, -0.30, 0.08), (2.15, 0.05, 0.14))
    kick = mesh_of("bay_wand_counter__paint", bm, navy, grain=0.04, seed=77)
    keep("bay_wand_counter", [body, top, kick], "furn")

    # --- Rolling ladder ---
    bm = bmesh.new()
    _box(bm, (-0.28, 0, 1.35), (0.07, 0.07, 2.7))
    _box(bm, (0.28, 0.08, 1.35), (0.07, 0.07, 2.7))
    for i in range(9):
        z = 0.25 + i * 0.28
        t = i / 8
        y = 0.04 * t
        _box(bm, (0, y, z), (0.58, 0.05, 0.045))
    _box(bm, (0, 0.04, 2.72), (0.62, 0.08, 0.06))
    # Top hook / rail catch
    _box(bm, (0, -0.12, 2.78), (0.5, 0.2, 0.05))
    _box(bm, (0, -0.2, 2.7), (0.08, 0.08, 0.2))
    keep("bay_wand_ladder", [mesh_of("bay_wand_ladder__wood", bm, oak, grain=0.1, seed=78)], "furn")

    # --- Counter lamp (warm glass) ---
    bm = bmesh.new()
    _box(bm, (0, 0, 0.04), (0.12, 0.12, 0.06))
    _box(bm, (0, 0, 0.14), (0.04, 0.04, 0.16))
    base = mesh_of("bay_wand_lamp__brass", bm, brass, grain=0.02, seed=79)
    bm = bmesh.new()
    geom = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.11)
    for vert in geom["verts"]:
        vert.co.z += 0.32
        vert.co.z *= 1.05
    shade = mesh_of("bay_wand_lamp__glass", bm, glass, grain=0)
    bm = bmesh.new()
    _box(bm, (0, 0, 0.32), (0.04, 0.04, 0.04))
    ember = mesh_of("bay_wand_lamp__flame", bm, flame, grain=0)
    keep("bay_wand_lamp", [base, shade, ember], "furn")

    # --- Hanging herb pot ---
    bm = bmesh.new()
    _box(bm, (0, 0, 0.08), (0.18, 0.18, 0.16))
    _box(bm, (0, 0, 0.18), (0.2, 0.2, 0.04))
    pot = mesh_of("bay_wand_pot__clay", bm, clay, grain=0.05, seed=80)
    bm = bmesh.new()
    for i in range(5):
        ang = i * (math.pi * 2 / 5)
        _box(bm, (math.cos(ang) * 0.05, math.sin(ang) * 0.05, 0.28), (0.1, 0.1, 0.16))
    foliage = mesh_of("bay_wand_pot__leaf", bm, leaf_m, grain=0.04, seed=81)
    bm = bmesh.new()
    _box(bm, (0, 0, 0.55), (0.03, 0.03, 0.4))
    _box(bm, (0, 0, 0.78), (0.16, 0.03, 0.03))
    hook = mesh_of("bay_wand_pot__iron", bm, iron, grain=0.02, seed=82)
    keep("bay_wand_pot", [pot, foliage, hook], "furn")

    # --- Narrow wand rack (fills awkward wall ends) ---
    bm = bmesh.new()
    _box(bm, (0, 0.12, 1.2), (0.55, 0.05, 2.4))
    _box(bm, (-0.24, 0, 1.2), (0.05, 0.28, 2.4))
    _box(bm, (0.24, 0, 1.2), (0.05, 0.28, 2.4))
    for r in range(7):
        z = 0.25 + r * 0.32
        _box(bm, (0, 0, z), (0.48, 0.24, 0.03))
        for c in range(3):
            x = -0.16 + c * 0.16
            _box(bm, (x, -0.02, z + 0.08), (0.1, 0.28, 0.06))
    keep("bay_wand_rack", [mesh_of("bay_wand_rack__wood", bm, timber, grain=0.07, seed=83)], "furn")

    # --- Measuring tools tray for the desk ---
    bm = bmesh.new()
    _box(bm, (0, 0, 0.02), (0.36, 0.22, 0.03))
    _box(bm, (-0.08, 0.02, 0.06), (0.14, 0.04, 0.04))
    _box(bm, (0.1, 0.0, 0.05), (0.04, 0.16, 0.02))
    keep("bay_wand_tools", [mesh_of("bay_wand_tools__wood", bm, oak, grain=0.06, seed=84)], "furn")

    print("wand shop props built")
