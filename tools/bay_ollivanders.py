"""Ollivanders exterior — HL facade: stone, tall bow bay, gold fascia.

Footprint PLAN (−8..0 × 10..17, door E/W @ 11.2). Concept 06 primary.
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
# Concept 06 is mostly full-height stone — keep a modest jetty, not a plaster box.
JET = 0.55
LOFT = GROUND + STOREY
WALL_TOP = GROUND + 2 * STOREY
# Visual lean: south ground mass pulls in so the street silhouette reads taller/narrower.
LEAN_SOUTH = Z1 - 0.55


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
    _quad(bm, [(ridge_x, z0, ridge_y), (ridge_x, z1, ridge_y), (x_w, z1, eave_y), (x_w, z0, eave_y)])
    _quad(bm, [(ridge_x, z0, ridge_y), (x_e, z0, eave_y), (x_e, z1, eave_y), (ridge_x, z1, ridge_y)])
    _quad(bm, [(ridge_x, z0, ry), (x_w, z0, ey), (x_w, z1, ey), (ridge_x, z1, ry)], flip=True)
    _quad(bm, [(ridge_x, z0, ry), (ridge_x, z1, ry), (x_e, z1, ey), (x_e, z0, ey)], flip=True)
    _quad(bm, [(x_w, z0, eave_y), (ridge_x, z0, ridge_y), (ridge_x, z0, ry), (x_w, z0, ey)])
    _quad(bm, [(ridge_x, z0, ridge_y), (x_e, z0, eave_y), (x_e, z0, ey), (ridge_x, z0, ry)])
    _quad(bm, [(x_w, z1, eave_y), (x_w, z1, ey), (ridge_x, z1, ry), (ridge_x, z1, ridge_y)])
    _quad(bm, [(ridge_x, z1, ridge_y), (ridge_x, z1, ry), (x_e, z1, ey), (x_e, z1, eave_y)])
    _quad(bm, [(x_w, z0, eave_y), (x_w, z0, ey), (x_w, z1, ey), (x_w, z1, eave_y)])
    _quad(bm, [(x_e, z0, eave_y), (x_e, z1, eave_y), (x_e, z1, ey), (x_e, z0, ey)])
    _gbox(bm, ridge_x, (z0 + z1) / 2, ridge_y + 0.03, 0.14, z1 - z0 + 0.08, 0.08)


def _pitched_wonky(bm, x_w, x_e, z0, z1, ridge_y, eave_y, ridge_x, thick=0.1, segments=5, sag=0.42):
    """Sagging multi-bay pitch — ridge dips mid-run, eaves stagger."""
    span = z1 - z0
    for i in range(segments):
        t0 = i / segments
        t1 = (i + 1) / segments
        mid = (t0 + t1) / 2
        dip = sag * (1.0 - (2.0 * mid - 1.0) ** 2)
        lean = 0.08 * math.sin(i * 1.7)
        rz = ridge_y - dip
        ew = eave_y - dip * 0.35 + (0.1 if i % 2 == 0 else -0.08)
        ee = eave_y - dip * 0.28 + (0.06 if i % 2 else -0.1)
        za, zb = z0 + span * t0, z0 + span * t1
        rx = ridge_x + lean
        _pitched_solid(bm, x_w - 0.05 * (i % 2), x_e + 0.08 * ((i + 1) % 2), za - 0.02, zb + 0.02, rz, (ew + ee) / 2, rx, thick=thick)


def _leaded(iron, x, z, y0, y1, half):
    """Iron muntin grid in front of glass."""
    span = y1 - y0
    cy = (y0 + y1) / 2
    for index in range(-3, 4):
        _gbox(iron, x, z + index * (half / 3.3), cy, 0.028, 0.022, span * 0.96)
    for step in range(1, 5):
        _gbox(iron, x, z, y0 + span * step / 5, 0.028, half * 2, 0.022)


def _foliage_clump(leaf, bloom, x, z, y, sx=0.35, sz=0.35, sy=0.28, seed=0):
    """Mid-poly plant mass — overlapping leaf blobs + a few bloom pops."""
    for i in range(5):
        ox = ((seed * 3 + i * 7) % 11 - 5) * 0.018
        oz = ((seed * 5 + i * 3) % 9 - 4) * 0.02
        oy = ((seed + i * 2) % 5) * 0.025
        s = 0.55 + (i % 3) * 0.12
        _gbox(leaf, x + ox, z + oz, y + oy + sy * 0.35, sx * s, sz * s, sy * s)
    if (seed + int(z * 10)) % 2 == 0:
        _gbox(bloom, x + 0.04, z - 0.03, y + sy * 0.55, sx * 0.28, sz * 0.28, sy * 0.22)
    if (seed + int(x * 10)) % 3 == 0:
        _gbox(bloom, x - 0.05, z + 0.04, y + sy * 0.48, sx * 0.22, sz * 0.22, sy * 0.18)


def _window_box(wood, leaf, bloom, x, z, y, run=0.9, depth=0.28):
    _gbox(wood, x, z, y, depth, run, 0.16)
    _foliage_clump(leaf, bloom, x + depth * 0.15, z, y + 0.22, sx=depth * 0.9, sz=run * 0.55, sy=0.32, seed=int(z * 17 + x * 9))


def _hanging_basket(iron, leaf, bloom, x, z, y):
    _gbox(iron, x, z, y + 0.35, 0.04, 0.04, 0.55)
    _gbox(iron, x, z, y + 0.08, 0.22, 0.22, 0.12)
    _foliage_clump(leaf, bloom, x, z, y + 0.05, sx=0.32, sz=0.32, sy=0.28, seed=int(z * 13))


def _oriel(timber, plaster, glass, iron, slate, wood, leaf, bloom, x_face, z_mid, loft, *, depth=0.95, half=0.72, height=2.15):
    """Projecting semi-round Hogsmeade bay window on the upper street face."""
    y0 = loft + 0.45
    y1 = loft + height
    cy = (y0 + y1) / 2
    # Five facets approximate a bowed oriel.
    for ang in (-0.85, -0.42, 0.0, 0.42, 0.85):
        fx = x_face + depth * (0.55 + 0.45 * math.cos(ang * 0.95))
        fz = z_mid + half * math.sin(ang)
        _gbox(timber, fx, fz, cy, 0.14, 0.26, height - 0.2)
        _gbox(glass, fx + 0.07, fz, cy, 0.045, 0.2, height - 0.42)
        _leaded(iron, fx + 0.09, fz, y0 + 0.18, y1 - 0.18, 0.09)
    _gbox(timber, x_face + depth * 0.4, z_mid, y0 - 0.05, depth * 0.95, half * 2.15, 0.12)
    _gbox(plaster, x_face + depth * 0.35, z_mid, cy, depth * 0.55, half * 1.7, height - 0.25)
    # Little slate hood
    _pitched_solid(
        slate,
        x_face + 0.05,
        x_face + depth + 0.15,
        z_mid - half - 0.15,
        z_mid + half + 0.15,
        y1 + 0.55,
        y1 - 0.05,
        x_face + depth * 0.55,
        thick=0.07,
    )
    _window_box(wood, leaf, bloom, x_face + depth * 0.55, z_mid, y0 - 0.12, run=half * 1.5, depth=0.28)
    _foliage_clump(leaf, bloom, x_face + depth * 0.7, z_mid + half * 0.6, y0 + 0.1, sx=0.25, sz=0.25, sy=0.3, seed=int(z_mid * 9))


def _street_gable(slate, plaster, timber, glass, iron, moss, x_face, door_z, wall_top):
    span = 3.7
    z0, z1 = door_z - span / 2, door_z + span / 2
    peak_x = x_face + 1.55
    peak_y = wall_top + 3.55
    eave_y = wall_top + 0.28
    # Asymmetric pitches — north eave lower, south kicked out
    _quad(
        slate,
        [(x_face - 0.05, z0, eave_y - 0.12), (peak_x, door_z - 0.15, peak_y), (x_face + 2.35, z0 + 0.2, eave_y + 0.35), (x_face + 0.1, z0 - 0.05, eave_y)],
    )
    _quad(
        slate,
        [(x_face - 0.05, z1, eave_y + 0.08), (x_face + 0.1, z1 + 0.08, eave_y), (x_face + 2.2, z1 - 0.25, eave_y + 0.2), (peak_x + 0.1, door_z + 0.2, peak_y - 0.15)],
    )
    plaster.faces.new(
        (
            plaster.verts.new((x_face + 0.05, -(z0 + 0.1), wall_top)),
            plaster.verts.new((x_face + 0.05, -(z1 - 0.1), wall_top)),
            plaster.verts.new((x_face + 0.05, -door_z, peak_y - 0.2)),
        )
    )
    wy = wall_top + 1.2
    # Recessed gable window + leaded
    _gbox(timber, x_face + 0.08, door_z, wy, 0.22, 1.15, 1.35)
    _gbox(glass, x_face + 0.18, door_z, wy, 0.045, 0.82, 1.0)
    _leaded(iron, x_face + 0.2, door_z, wy - 0.48, wy + 0.48, 0.38)
    # Crooked finial
    _beam(timber, (peak_x, door_z - 0.05, peak_y), (peak_x + 0.15, door_z, peak_y + 0.55), 0.08, 0.08)
    _beam(timber, (peak_x + 0.15, door_z, peak_y + 0.55), (peak_x + 0.42, door_z + 0.05, peak_y + 0.35), 0.07, 0.07)
    # Moss patches on gable slate
    _gbox(moss, x_face + 0.9, door_z - 0.8, eave_y + 0.55, 0.55, 0.7, 0.08)
    _gbox(moss, x_face + 1.2, door_z + 0.9, eave_y + 0.85, 0.45, 0.55, 0.07)


def _round_post(timber, x, z, y0, y1, radius=0.09):
    """Cooked / rounded timber post — stacked boxes approximate a soft cylinder."""
    cy = (y0 + y1) / 2
    h = y1 - y0
    _gbox(timber, x, z, cy, radius * 1.7, radius * 1.7, h)
    _gbox(timber, x + radius * 0.35, z, cy, radius * 1.1, radius * 1.5, h * 0.98)
    _gbox(timber, x - radius * 0.3, z + radius * 0.2, cy, radius * 1.1, radius * 1.2, h * 0.97)


def _tall_bow(timber, glass, iron, wood, slate, x_face, z_mid, y0, y1, *, depth=1.35, half=1.15):
    """Two-storey cooked semi-round leaded bay — rounded wood corners (HL facade)."""
    mid_rail = LOFT
    cy = (y0 + y1) / 2
    height = y1 - y0
    facets = []
    for i, ang in enumerate((-1.1, -0.82, -0.55, -0.28, 0.0, 0.28, 0.55, 0.82, 1.1)):
        # Slight cooked warp per mullion
        cook = 0.04 * math.sin(i * 1.7 + 0.4)
        fx = x_face + depth * (0.22 + 0.78 * math.cos(ang * 0.82)) + cook * 0.15
        fz = z_mid + half * math.sin(ang) + cook * 0.08
        facets.append((fx, fz, ang))
        _round_post(timber, fx, fz, y0 + 0.06, y1 - 0.06, radius=0.08 + abs(ang) * 0.012)
        for band_y0, band_y1 in ((y0 + 0.2, mid_rail - 0.1), (mid_rail + 0.12, y1 - 0.2)):
            bcy = (band_y0 + band_y1) / 2
            bh = band_y1 - band_y0
            _gbox(glass, fx + 0.06, fz, bcy, 0.05, 0.13, bh - 0.06)
            _leaded(iron, fx + 0.08, fz, band_y0 + 0.06, band_y1 - 0.06, 0.055)
    # Soft belt rails with rounded ends (cooked horizontal lines)
    for rail_y, thick in ((y0 + 0.1, 0.16), (mid_rail, 0.18), (y1 - 0.08, 0.14)):
        _gbox(timber, x_face + depth * 0.48, z_mid, rail_y, depth * 0.95, half * 2.25, thick)
        for fx, fz, _ang in (facets[0], facets[-1]):
            _gbox(timber, fx, fz, rail_y, 0.16, 0.16, thick * 1.15)
    # Corner fillets at sill / head — rounded wood corners of the bay
    for fx, fz, _ang in (facets[0], facets[1], facets[-2], facets[-1]):
        _gbox(timber, fx, fz, y0 + 0.18, 0.14, 0.14, 0.14)
        _gbox(timber, fx, fz, y1 - 0.16, 0.14, 0.14, 0.14)
        _gbox(timber, fx, fz, mid_rail, 0.15, 0.15, 0.16)
    _pitched_solid(
        slate,
        x_face + 0.05,
        x_face + depth + 0.25,
        z_mid - half - 0.22,
        z_mid + half + 0.22,
        y1 + 0.78,
        y1 - 0.02,
        x_face + depth * 0.62,
        thick=0.08,
    )
    _gbox(wood, x_face + depth * 0.55, z_mid, y0 - 0.02, depth * 0.75, half * 1.7, 0.1)


def _small_bay(timber, glass, iron, wood, x_face, z_mid, *, depth=0.85, half=0.72, h0=None, h1=None):
    """Left shop bay under the dormer (concept 06)."""
    h0 = GROUND + 0.35 if h0 is None else h0
    h1 = GROUND + 2.35 if h1 is None else h1
    cy = (h0 + h1) / 2
    for ang in (-0.7, 0.0, 0.7):
        fx = x_face + depth * (0.5 + 0.5 * math.cos(ang))
        fz = z_mid + half * math.sin(ang)
        _gbox(timber, fx, fz, cy, 0.12, 0.2, h1 - h0 - 0.1)
        _gbox(glass, fx + 0.06, fz, cy, 0.04, 0.14, h1 - h0 - 0.35)
        _leaded(iron, fx + 0.08, fz, h0 + 0.2, h1 - 0.2, 0.06)
    _gbox(timber, x_face + depth * 0.4, z_mid, h0, depth * 0.9, half * 2.05, 0.12)
    _gbox(timber, x_face + depth * 0.4, z_mid, h1, depth * 0.9, half * 2.05, 0.12)
    _gbox(wood, x_face + depth * 0.45, z_mid, h0 - 0.08, depth * 0.55, half * 1.4, 0.1)


def _gold_letter_row(gold, x, z, y, n, *, height=0.11, depth=0.03, span=1.8, thick=0.045):
    """Raised gold letter blocks on a fascia (readable as signage at street distance)."""
    if n < 1:
        return
    step = span / n
    for i in range(n):
        lz = z - span / 2 + step * (i + 0.5)
        w = thick * (0.85 + (i % 3) * 0.12)
        _gbox(gold, x, lz, y, depth, w, height)
        if i % 4 == 1:
            _gbox(gold, x, lz, y + height * 0.35, depth * 0.8, w * 0.55, height * 0.35)


def _gold_word(gold, word, x, z, y, *, char_h=0.16, char_d=0.035, tracking=0.11):
    """Simple block-letter word facing +X (street). Enough to read OLLIVANDERS / MAKERS."""
    # Glyph recipes: list of (dx, dy, sx, sy) boxes in char-local space (origin center).
    glyphs = {
        "A": [(-0.03, 0, 0.02, 0.16), (0.03, 0, 0.02, 0.16), (0, 0.06, 0.08, 0.025), (0, 0, 0.06, 0.02)],
        "B": [(-0.03, 0, 0.02, 0.16), (0.02, 0.04, 0.05, 0.05), (0.02, -0.04, 0.055, 0.06), (-0.01, 0.07, 0.06, 0.02), (-0.01, 0, 0.05, 0.02), (-0.01, -0.07, 0.06, 0.02)],
        "C": [(0, 0.07, 0.08, 0.02), (0, -0.07, 0.08, 0.02), (-0.03, 0, 0.02, 0.14)],
        "D": [(-0.03, 0, 0.02, 0.16), (0.025, 0, 0.04, 0.12), (-0.01, 0.07, 0.06, 0.02), (-0.01, -0.07, 0.06, 0.02)],
        "E": [(-0.03, 0, 0.02, 0.16), (0.01, 0.07, 0.07, 0.02), (0.0, 0, 0.055, 0.02), (0.01, -0.07, 0.07, 0.02)],
        "F": [(-0.03, 0, 0.02, 0.16), (0.01, 0.07, 0.07, 0.02), (0.0, 0.01, 0.055, 0.02)],
        "I": [(0, 0, 0.03, 0.16)],
        "K": [(-0.03, 0, 0.02, 0.16), (0.03, 0.04, 0.02, 0.08), (0.03, -0.04, 0.02, 0.08), (0, 0, 0.05, 0.02)],
        "L": [(-0.03, 0, 0.02, 0.16), (0.01, -0.07, 0.07, 0.02)],
        "M": [(-0.04, 0, 0.02, 0.16), (0.04, 0, 0.02, 0.16), (0, 0.02, 0.03, 0.1)],
        "N": [(-0.03, 0, 0.02, 0.16), (0.03, 0, 0.02, 0.16), (0, 0, 0.04, 0.08)],
        "O": [(0, 0.07, 0.08, 0.02), (0, -0.07, 0.08, 0.02), (-0.035, 0, 0.02, 0.12), (0.035, 0, 0.02, 0.12)],
        "R": [(-0.03, 0, 0.02, 0.16), (0.02, 0.04, 0.05, 0.06), (-0.01, 0.07, 0.06, 0.02), (-0.01, 0.01, 0.05, 0.02), (0.025, -0.04, 0.02, 0.08)],
        "S": [(0.01, 0.07, 0.07, 0.02), (-0.01, 0, 0.07, 0.02), (0.01, -0.07, 0.07, 0.02), (-0.03, 0.035, 0.02, 0.05), (0.03, -0.035, 0.02, 0.05)],
        "V": [(-0.03, 0.03, 0.02, 0.1), (0.03, 0.03, 0.02, 0.1), (0, -0.05, 0.04, 0.06)],
        "W": [(-0.045, 0, 0.02, 0.16), (0.045, 0, 0.02, 0.16), (-0.015, -0.02, 0.02, 0.1), (0.015, -0.02, 0.02, 0.1)],
        ".": [(0, -0.06, 0.025, 0.025)],
        " ": [],
        "3": [(0, 0.07, 0.07, 0.02), (0.03, 0.02, 0.02, 0.08), (0, 0, 0.06, 0.02), (0.03, -0.04, 0.02, 0.06), (0, -0.07, 0.07, 0.02)],
        "8": [(0, 0.07, 0.07, 0.02), (0, 0, 0.07, 0.02), (0, -0.07, 0.07, 0.02), (-0.03, 0.035, 0.02, 0.05), (0.03, 0.035, 0.02, 0.05), (-0.03, -0.035, 0.02, 0.05), (0.03, -0.035, 0.02, 0.05)],
        "2": [(0, 0.07, 0.07, 0.02), (0.03, 0.03, 0.02, 0.06), (0, 0, 0.07, 0.02), (-0.03, -0.035, 0.02, 0.05), (0, -0.07, 0.07, 0.02)],
    }
    start = z - (len(word) - 1) * tracking * 0.5
    for i, ch in enumerate(word.upper()):
        cz = start + i * tracking
        for dx, dy, sx, sy in glyphs.get(ch, [(0, 0, 0.04, 0.12)]):
            _gbox(gold, x, cz + dx, y + dy, char_d, sx, sy * (char_h / 0.16))


def _shopfront(timber, glass, iron, wood, slate, leaf, bloom, gold, x1, door_z):
    """HL stone street facade — bow bay, fascia gold, clear door (concept 06)."""
    # Left (north) small bay
    left_z = door_z - 1.55
    _small_bay(timber, glass, iron, wood, x1, left_z, depth=0.9, half=0.68)
    # Right (south) tall two-storey bow
    bow_z = door_z + 1.95
    _tall_bow(timber, glass, iron, wood, slate, x1, bow_z, GROUND + 0.22, LOFT + 2.85, depth=1.55, half=1.35)
    # Dark wood fascia boards (concept 06 gold lettering sits on these)
    _gbox(timber, x1 + 0.42, door_z - 0.15, GROUND + 2.72, 0.55, 2.35, 0.32)
    _gbox(timber, x1 + 0.55, bow_z, GROUND + 2.78, 0.7, 2.35, 0.36)
    _gbox(timber, x1 + 0.38, left_z, GROUND + 2.55, 0.45, 1.45, 0.22)
    # Gold fascia lettering — concept 06
    _gold_word(gold, "MAKERS OF FINE WANDS", x1 + 0.72, door_z - 0.35, GROUND + 2.82, char_h=0.1, tracking=0.095)
    _gold_word(gold, "SINCE 382 B.C.", x1 + 0.72, door_z - 0.35, GROUND + 2.64, char_h=0.07, tracking=0.08)
    _gold_word(gold, "OLLIVANDERS", x1 + 0.92, bow_z, GROUND + 2.86, char_h=0.15, tracking=0.14)
    # Door surround only — aperture empty for hinged leaf
    jamb_d = 0.2
    for side in (-1, 1):
        jz = door_z + side * (DOOR_HALF + jamb_d / 2 + 0.02)
        _gbox(timber, x1 + 0.18, jz, GROUND + 1.15, 0.28, jamb_d, 2.35)
    _gbox(timber, x1 + 0.18, door_z, GROUND + DOOR_H + 0.1, 0.28, DOOR_HALF * 2 + jamb_d * 2 + 0.15, 0.22)
    # Transom lite + gold "Fine Wands" band
    _gbox(glass, x1 + 0.26, door_z, GROUND + DOOR_H - 0.18, 0.04, 0.62, 0.28)
    _leaded(iron, x1 + 0.28, door_z, GROUND + DOOR_H - 0.32, GROUND + DOOR_H - 0.05, 0.26)
    _gbox(timber, x1 + 0.22, door_z, GROUND + DOOR_H + 0.28, 0.2, DOOR_HALF * 2 + 0.2, 0.12)
    _gold_word(gold, "FINE WANDS", x1 + 0.34, door_z, GROUND + DOOR_H + 0.28, char_h=0.06, tracking=0.085)
    # Stoop
    _gbox(wood, x1 + 0.55, door_z, GROUND + 0.08, 0.9, DOOR_HALF * 2 + 0.55, 0.14)
    _gbox(wood, x1 + 0.9, door_z, GROUND + 0.18, 0.5, DOOR_HALF * 2 + 0.25, 0.1)
    # Wall lantern left of door
    _gbox(iron, x1 + 0.35, door_z - 0.95, GROUND + 2.15, 0.08, 0.08, 0.35)
    _gbox(iron, x1 + 0.48, door_z - 0.95, GROUND + 1.95, 0.22, 0.22, 0.28)
    _gbox(glass, x1 + 0.5, door_z - 0.95, GROUND + 1.95, 0.16, 0.16, 0.2)
    # Dormer above left bay
    dy = LOFT + 1.35
    _gbox(timber, x1 + 0.55, left_z, dy, 0.85, 1.35, 1.35)
    _pitched_solid(slate, x1 + 0.05, x1 + 1.15, left_z - 0.85, left_z + 0.85, dy + 1.15, dy + 0.45, x1 + 0.55, thick=0.07)
    _gbox(timber, x1 + 0.85, left_z, dy + 0.15, 0.14, 0.95, 0.95)
    _gbox(glass, x1 + 0.95, left_z, dy + 0.15, 0.04, 0.7, 0.72)
    _leaded(iron, x1 + 0.98, left_z, dy - 0.2, dy + 0.5, 0.3)
    # Curb parcels + broom lean (concept 06)
    _gbox(wood, x1 + 0.55, door_z - 1.05, GROUND + 0.22, 0.35, 0.55, 0.42)
    _gbox(wood, x1 + 0.62, door_z - 1.25, GROUND + 0.38, 0.28, 0.4, 0.28)
    _gbox(wood, x1 + 0.48, door_z - 0.75, GROUND + 0.45, 0.28, 0.28, 0.85)
    _beam(timber, (x1 + 0.35, door_z - 1.35, GROUND + 0.1), (x1 + 0.55, door_z - 1.15, GROUND + 1.45), 0.04, 0.04)
    _gbox(wood, x1 + 0.58, door_z - 1.12, GROUND + 0.2, 0.18, 0.35, 0.12)
    # Soft moss on sill / bow base
    _gbox(leaf, x1 + 0.2, left_z - 0.55, GROUND + 0.15, 0.25, 0.35, 0.08)
    _gbox(bloom, x1 + 0.25, left_z - 0.4, GROUND + 0.22, 0.15, 0.15, 0.1)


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
    # East openings: door + left bay + tall bow (ground through upper)
    left_z0, left_z1 = DOOR_Z - 2.25, DOOR_Z - 0.85
    bow_z0, bow_z1 = DOOR_Z + 0.85, DOOR_Z + 3.15
    door_holes = [
        (DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF),
        (left_z0, left_z1),
        (bow_z0, bow_z1),
    ]
    door_rects = [
        (DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF, GROUND, GROUND + DOOR_H),
        (left_z0, left_z1, GROUND + 0.35, GROUND + 2.35),
        (bow_z0, bow_z1, GROUND + 0.22, LOFT + 2.45),
    ]
    jet_east = X1 + JET
    jet_west = X0 - 0.05

    plaster_m = _mat("bay_ollivanders_plaster", (0.84, 0.78, 0.66), 0.9)
    timber_m = _mat("bay_ollivanders_timber", (0.22, 0.12, 0.07), 0.78)
    stone_m = _mat("bay_ollivanders_stone", (0.52, 0.48, 0.44), 0.94)
    slate_m = _mat("bay_ollivanders_slate", (0.32, 0.34, 0.38), 0.78)
    # Kept for chimney pot / accents — facade itself is stone + dark timber.
    paint_m = _mat("bay_ollivanders_paint", (0.18, 0.12, 0.08), 0.65)
    glass_m = _mat("bay_ollivanders_glass", (0.85, 0.7, 0.4), 0.08, 0.0, 0.55, 0.4)
    iron_m = _mat("bay_ollivanders_iron", (0.12, 0.12, 0.14), 0.4, 0.55)
    wood_m = _mat("bay_ollivanders_wood", (0.38, 0.24, 0.14), 0.85)
    leaf_m = _mat("bay_ollivanders_leaf", (0.22, 0.42, 0.18), 0.88)
    moss_m = _mat("bay_ollivanders_moss", (0.28, 0.48, 0.2), 0.95)
    bloom_m = _mat("bay_ollivanders_bloom", (0.55, 0.35, 0.7), 0.7)
    gold_m = _mat("bay_ollivanders_gold", (0.85, 0.68, 0.28), 0.35, 0.85)
    sage_m = _mat("bay_ollivanders_sage", (0.72, 0.8, 0.72), 0.92)

    plaster = bmesh.new()
    timber = bmesh.new()
    stone = bmesh.new()
    slate = bmesh.new()
    paint = bmesh.new()
    glass = bmesh.new()
    iron = bmesh.new()
    wood = bmesh.new()
    leaf = bmesh.new()
    moss = bmesh.new()
    bloom = bmesh.new()
    gold = bmesh.new()
    sage = bmesh.new()

    # Foundation
    _gbox(stone, cx, cz, GROUND - 0.28, w + 0.55, d + 0.55, 0.58)
    _gbox(stone, X1 + 0.3, cz, GROUND - 0.02, 0.42, d * 0.92, 0.32)

    # Structural slabs — east face opens for door + bays through upper bow
    east_holes_ground = [(DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF), (left_z0, left_z1), (bow_z0, bow_z1)]
    east_holes_upper = [(bow_z0, bow_z1)]
    _wall_slab(stone, "z", X0 + THICK / 2, Z0, Z1, GROUND, LOFT, [(DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF)], THICK)
    _wall_slab(stone, "z", X1 - THICK / 2, Z0, Z1, GROUND, LOFT, east_holes_ground, THICK)
    _wall_slab(stone, "z", X1 - THICK / 2, Z0, Z1, LOFT, WALL_TOP, east_holes_upper, THICK)
    _wall_slab(stone, "x", Z0 + THICK / 2, X0, X1, GROUND, LOFT, [], THICK)
    _wall_slab(stone, "x", Z1 - THICK / 2, X0, X1, GROUND, LOFT, [], THICK)
    _rubble(stone, "z", X0, Z0, Z1, GROUND, LOFT - 0.1, -1.0, [(DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF, GROUND, GROUND + DOOR_H)], 21)
    _rubble(stone, "z", X1, Z0, Z1, GROUND, WALL_TOP - 0.1, 1.0, door_rects, 28)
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
        # Lintel only — do not plug the clear with a timber slab (reads as a door block).
        _gbox(stone, fx, DOOR_Z, GROUND + DOOR_H - 0.1, THICK * 1.25, DOOR_HALF * 2 + 0.32, 0.38)
        out = 0.06 if fx > cx else -0.06
        for side in (-1, 1):
            jz = DOOR_Z + side * (DOOR_HALF + 0.08)
            _gbox(timber, fx + out, jz, GROUND + 1.15, 0.12, 0.14, 2.25)

    # Concept 06 street face is full-height stone — keep east upper as stone, not plaster jetty.
    # Side/west still jettied for lean silhouette from the alley.
    _wall_slab(stone, "z", X1 - THICK / 2, Z0, Z1, LOFT, WALL_TOP, east_holes_upper, THICK)
    _wall_slab(plaster, "z", jet_west + THICK / 2, Z0, Z1, LOFT, WALL_TOP, [], THICK)
    _wall_slab(plaster, "x", Z0 + THICK / 2 + 0.04, jet_west, X1, LOFT, WALL_TOP, [], THICK)
    _wall_slab(plaster, "x", Z1 - THICK / 2 - 0.03, jet_west, X1, LOFT, WALL_TOP, [], THICK)
    h = WALL_TOP - LOFT
    for t in (-0.32, 0.0, 0.32):
        _gbox(timber, jet_west + 0.08, cz + t * d, LOFT + h / 2, 0.1, 0.12, h * 0.9)
    # Slight crooked lean posts on east stone (twisted read without plaster box)
    for t in (-0.35, 0.05, 0.38):
        lean = 0.04 * (1 if t > 0 else -1)
        _gbox(timber, X1 + 0.08 + lean, cz + t * d, LOFT + h / 2, 0.12, 0.14, h * 0.9)

    _shopfront(timber, glass, iron, wood, slate, leaf, bloom, gold, X1, DOOR_Z)

    # Interior lining — light greenish plain plaster (shop + loft), keep door/bay holes
    sage_holes_e = [(DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF), (left_z0, left_z1), (bow_z0, bow_z1)]
    _wall_slab(sage, "z", west + 0.04, Z0 + THICK, Z1 - THICK, GROUND + 0.08, WALL_TOP - 0.1, [(DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF)], 0.07)
    _wall_slab(sage, "z", east - 0.04, Z0 + THICK, Z1 - THICK, GROUND + 0.08, WALL_TOP - 0.1, sage_holes_e, 0.07)
    _wall_slab(sage, "x", north + 0.04, X0 + THICK, X1 - THICK, GROUND + 0.08, WALL_TOP - 0.1, [], 0.07)
    _wall_slab(sage, "x", south - 0.04, X0 + THICK, X1 - THICK, GROUND + 0.08, WALL_TOP - 0.1, [], 0.07)

    # Floors — stair well SW + open shop volume under mezzanine (concept 07)
    _gbox(wood, cx, cz, GROUND + 0.04, w - THICK * 2, d - THICK * 2, 0.08)
    # Mezzanine well over customer/counter strip (east)
    well_x0 = -3.55
    well_z0, well_z1 = 10.55, 13.85
    loft_rects = [
        (west, north, well_x0, south),  # west loft / office / bedroom
        (well_x0, well_z1, east, south),  # south strip east of well
        (well_x0, north, east, well_z0),  # north strip east of well
    ]
    for px0, pz0, px1, pz1 in loft_rects:
        if px1 - px0 > 0.35 and pz1 - pz0 > 0.35:
            _gbox(wood, (px0 + px1) / 2, (pz0 + pz1) / 2, LOFT + 0.04, px1 - px0, pz1 - pz0, 0.08)
    # Gallery rail on mezzanine edge (concept 07)
    _gbox(timber, well_x0, (well_z0 + well_z1) / 2, LOFT + 0.55, 0.08, well_z1 - well_z0, 0.95)
    for i in range(7):
        tz = well_z0 + 0.15 + i * ((well_z1 - well_z0 - 0.3) / 6)
        _gbox(timber, well_x0, tz, LOFT + 0.55, 0.06, 0.05, 0.9)
    # Interior furniture is placed in valley.ts (bay_wand_* heroes) — no shell plugs.

    # Tall lean roof — steeper ridge, stronger sag (twisted Hogsmeade read)
    eave_y = WALL_TOP + 0.05
    ridge_y = WALL_TOP + 4.15
    ridge_x = cx + 0.75
    _pitched_wonky(slate, jet_west - 0.55, jet_east + 0.85, Z0 - 0.35, LEAN_SOUTH + 0.35, ridge_y, eave_y, ridge_x, thick=0.1, segments=6, sag=0.58)
    _pitched_wonky(
        slate,
        jet_west + 0.45,
        jet_east - 0.15,
        Z0 + 0.35,
        DOOR_Z - 0.2,
        WALL_TOP + 2.35,
        WALL_TOP + 0.05,
        cx - 0.7,
        thick=0.085,
        segments=3,
        sag=0.28,
    )
    _street_gable(slate, plaster, timber, glass, iron, moss, jet_east, DOOR_Z, WALL_TOP)
    # Moss clumps along main ridge eaves
    for i, t in enumerate((0.12, 0.32, 0.55, 0.72, 0.88)):
        mz = Z0 + (Z1 - Z0) * t
        _gbox(moss, jet_east + 0.2 + (i % 2) * 0.15, mz, eave_y + 0.55 - (i % 3) * 0.12, 0.5, 0.65, 0.09)
        _gbox(moss, jet_west - 0.15, mz + 0.1, eave_y + 0.4, 0.4, 0.5, 0.08)

    # West dormer + window box
    dx, dz = cx - 1.55, cz - d * 0.1
    _gbox(plaster, dx, dz, WALL_TOP + 0.55, 1.5, 1.6, 1.4)
    _pitched_solid(slate, dx - 1.1, dx + 1.15, dz - 1.05, dz + 1.05, WALL_TOP + 2.15, WALL_TOP + 0.55, dx + 0.12, thick=0.08)
    _gbox(timber, dx, dz - 0.72, WALL_TOP + 0.95, 0.22, 1.0, 1.05)
    _gbox(glass, dx, dz - 0.82, WALL_TOP + 0.95, 0.72, 0.05, 0.75)
    _leaded(iron, dx, dz - 0.86, WALL_TOP + 0.6, WALL_TOP + 1.3, 0.32)
    _window_box(wood, leaf, bloom, dx, dz - 0.95, WALL_TOP + 0.42, run=0.85, depth=0.26)
    _gbox(moss, dx + 0.3, dz + 0.4, WALL_TOP + 1.55, 0.4, 0.45, 0.07)

    # Crooked chimney
    chim_x, chim_z = X0 + 1.45, Z1 - 1.4
    for i in range(5):
        t = (i + 0.5) / 5
        _gbox(stone, chim_x + 0.2 * t, chim_z - 0.14 * t, WALL_TOP + 0.35 + i * 0.85, 0.7 - i * 0.04, 0.7 - i * 0.04, 0.9)
    _gbox(stone, chim_x + 0.2, chim_z - 0.14, WALL_TOP + 4.4, 0.88, 0.88, 0.2)
    _gbox(paint, chim_x + 0.24, chim_z - 0.16, WALL_TOP + 4.6, 0.36, 0.36, 0.42)
    _foliage_clump(leaf, bloom, chim_x + 0.55, chim_z - 0.3, WALL_TOP + 0.2, sx=0.4, sz=0.35, sy=0.4, seed=44)

    # West bedroom lights
    for wz in (DOOR_Z - 1.75, DOOR_Z + 2.15):
        if Z0 + 1.0 < wz < Z1 - 1.0:
            _gbox(timber, jet_west + 0.08, wz, LOFT + 1.5, 0.2, 1.05, 1.3)
            _gbox(glass, jet_west + 0.02, wz, LOFT + 1.5, 0.04, 0.7, 0.95)
            _leaded(iron, jet_west - 0.01, wz, LOFT + 1.05, LOFT + 1.95, 0.3)

    # Climbing moss / ivy on stone
    for i, (ix, iz, iy) in enumerate(
        (
            (X1 - 0.15, Z0 + 0.55, GROUND + 1.4),
            (X1 - 0.2, Z1 - 0.5, GROUND + 1.8),
            (X1 + 0.15, Z0 + 1.2, GROUND + 0.6),
            (X0 + 0.25, Z1 - 0.4, GROUND + 1.1),
            (X1 + 0.2, DOOR_Z + 3.0, GROUND + 2.2),
            (X1 + 0.15, DOOR_Z - 2.4, GROUND + 1.0),
        )
    ):
        _foliage_clump(leaf, bloom, ix, iz, iy, sx=0.45, sz=0.4, sy=0.7 + (i % 3) * 0.15, seed=50 + i)
        _gbox(moss, ix, iz + 0.1, iy - 0.2, 0.35, 0.4, 0.08)

    # Extra moss patches on east stone
    for mz, my in ((DOOR_Z - 2.6, 1.2), (DOOR_Z + 0.4, 2.0), (DOOR_Z + 3.3, 1.5), (DOOR_Z + 2.8, 4.2)):
        _gbox(moss, X1 + 0.12, mz, GROUND + my, 0.2, 0.55, 0.1)

    parts = [
        mesh_of("bay_ollivanders__plaster", plaster, plaster_m, grain=0.035, seed=21),
        mesh_of("bay_ollivanders__timber", timber, timber_m, grain=0.05, seed=22),
        mesh_of("bay_ollivanders__stone", stone, stone_m, grain=0.03, seed=23),
        mesh_of("bay_ollivanders__slate", slate, slate_m, grain=0.025, seed=24),
        mesh_of("bay_ollivanders__paint", paint, paint_m, grain=0.035, seed=25),
        mesh_of("bay_ollivanders__glass", glass, glass_m, grain=0),
        mesh_of("bay_ollivanders__iron", iron, iron_m, grain=0.02, seed=26),
        mesh_of("bay_ollivanders__wood", wood, wood_m, grain=0.045, seed=27),
        mesh_of("bay_ollivanders__leaf", leaf, leaf_m, grain=0.04, seed=28),
        mesh_of("bay_ollivanders__moss", moss, moss_m, grain=0.05, seed=29),
        mesh_of("bay_ollivanders__bloom", bloom, bloom_m, grain=0.03, seed=30),
        mesh_of("bay_ollivanders__gold", gold, gold_m, grain=0.02, seed=31),
        mesh_of("bay_ollivanders__sage", sage, sage_m, grain=0.03, seed=32),
    ]

    # Mid-poly finish — timber gets a softer bevel for cooked/rounded wood read
    for obj, width in zip(
        parts,
        (0.012, 0.018, 0.016, 0.011, 0.01, None, 0.006, 0.01, 0.008, 0.007, 0.006, 0.004, 0.01),
    ):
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
