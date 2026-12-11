"""Ollivanders exterior — lean twisted Hogsmeade shell + oriel upper windows.

Footprint PLAN (−8..0 × 10..17, door E/W @ 11.2). Vertical, jettied, sagging roof.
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
JET = 1.15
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


def _shopfront(paint, timber, glass, iron, wood, leaf, bloom, x1, door_z):
    """Full-width navy shopfront with recessed leaded bays + sill planters.

    Door keep-out: never fill z∈[door±DOOR_HALF] with paint/timber plugs — the hinged
    leaf owns that aperture. Cladding is split north/south of the clear opening.
    """
    clear0, clear1 = door_z - DOOR_HALF - 0.08, door_z + DOOR_HALF + 0.08
    # Split cladding so the doorway stays visually open (was a navy "blue block").
    for z_a, z_b in ((Z0 + 0.35, clear0), (clear1, Z1 - 0.35)):
        if z_b - z_a < 0.35:
            continue
        _gbox(paint, x1 + 0.55, (z_a + z_b) / 2, GROUND + 1.25, 1.0, z_b - z_a, 2.45)
    # Lean shopfront — two deep bays flanking the door (not a wide four-bay box).
    bays = [
        (door_z - 1.45, 1.15, 1.45, 0.14),
        (door_z + 1.5, 1.25, 1.55, 0.16),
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
        # Deep reveal: glass sits behind a thick timber frame
        gx = x1 + depth * 0.78
        _gbox(timber, x1 + depth * 0.88, z_mid, GROUND + 1.45, 0.14, span * 0.78, 1.85)
        _gbox(glass, gx, z_mid, GROUND + 1.45, 0.05, span * 0.62, 1.55)
        _leaded(iron, gx + 0.04, z_mid, GROUND + 0.72, GROUND + 2.18, span * 0.28)
        _gbox(timber, x1 + depth / 2, z_mid, GROUND + 0.28, depth + 0.12, span + 0.14, 0.16)
        _gbox(timber, x1 + depth / 2, z_mid, GROUND + 2.62, depth + 0.16, span + 0.16, 0.18)
        # Sill planter overflowing the bay
        _window_box(wood, leaf, bloom, x1 + depth * 0.55, z_mid, GROUND + 0.18, run=span * 0.7, depth=depth * 0.45)
    # Door surround only — jambs + lintel + head lite (aperture empty for hinged leaf).
    jamb_d = 0.18
    for side in (-1, 1):
        jz = door_z + side * (DOOR_HALF + jamb_d / 2 + 0.02)
        _gbox(paint, x1 + 0.35, jz, GROUND + 1.2, 0.6, jamb_d, 2.45)
        _gbox(timber, x1 + 0.16, jz, GROUND + 1.15, 0.2, jamb_d * 0.85, 2.35)
    _gbox(paint, x1 + 0.35, door_z, GROUND + DOOR_H + 0.12, 0.6, DOOR_HALF * 2 + jamb_d * 2 + 0.2, 0.28)
    _gbox(timber, x1 + 0.16, door_z, GROUND + DOOR_H + 0.08, 0.22, DOOR_HALF * 2 + 0.35, 0.18)
    _gbox(glass, x1 + 0.28, door_z, GROUND + DOOR_H - 0.2, 0.04, 0.55, 0.28)
    _leaded(iron, x1 + 0.3, door_z, GROUND + DOOR_H - 0.34, GROUND + DOOR_H - 0.06, 0.22)
    # Valance above lintel — skip over the clear door span
    for z_a, z_b in ((Z0 + 0.5, clear0), (clear1, Z1 - 0.5)):
        if z_b - z_a < 0.4:
            continue
        _gbox(paint, x1 + 0.95, (z_a + z_b) / 2, GROUND + 2.72, 0.14, z_b - z_a, 0.22)
    # Hanging baskets flanking the door (clear of swing)
    _hanging_basket(iron, leaf, bloom, x1 + 0.95, door_z - 1.45, GROUND + 2.15)
    _hanging_basket(iron, leaf, bloom, x1 + 1.05, door_z + 1.5, GROUND + 2.2)
    # Stone stoop + iron strap hints on the jambs (leaf is kit; straps read at street distance)
    _gbox(wood, x1 + 0.55, door_z, GROUND + 0.08, 0.9, DOOR_HALF * 2 + 0.5, 0.16)
    _gbox(wood, x1 + 0.95, door_z, GROUND + 0.2, 0.55, DOOR_HALF * 2 + 0.2, 0.12)
    for side in (-1, 1):
        jz = door_z + side * (DOOR_HALF + 0.1)
        for hy in (GROUND + 0.55, GROUND + 1.15, GROUND + 1.75):
            _gbox(iron, x1 + 0.22, jz, hy, 0.08, 0.12, 0.04)
            _gbox(iron, x1 + 0.28, jz, hy, 0.14, 0.04, 0.03)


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
    leaf_m = _mat("bay_ollivanders_leaf", (0.22, 0.42, 0.18), 0.88)
    moss_m = _mat("bay_ollivanders_moss", (0.28, 0.48, 0.2), 0.95)
    bloom_m = _mat("bay_ollivanders_bloom", (0.72, 0.28, 0.32), 0.7)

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
        # Lintel only — do not plug the clear with a timber slab (reads as a door block).
        _gbox(stone, fx, DOOR_Z, GROUND + DOOR_H - 0.1, THICK * 1.25, DOOR_HALF * 2 + 0.32, 0.38)
        out = 0.06 if fx > cx else -0.06
        for side in (-1, 1):
            jz = DOOR_Z + side * (DOOR_HALF + 0.08)
            _gbox(timber, fx + out, jz, GROUND + 1.15, 0.12, 0.14, 2.25)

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

    _shopfront(paint, timber, glass, iron, wood, leaf, bloom, X1, DOOR_Z)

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

    # Upper east — projecting oriel / semi-round shop windows (lean Hogsmeade).
    _oriel(timber, plaster, glass, iron, slate, wood, leaf, bloom, jet_east, DOOR_Z - 1.85, LOFT, depth=1.0, half=0.7)
    _oriel(timber, plaster, glass, iron, slate, wood, leaf, bloom, jet_east, DOOR_Z + 2.05, LOFT, depth=1.05, half=0.78, height=2.25)
    # West bedroom lights
    for wz in (DOOR_Z - 1.75, DOOR_Z + 2.15):
        if Z0 + 1.0 < wz < Z1 - 1.0:
            _gbox(timber, jet_west + 0.08, wz, LOFT + 1.5, 0.2, 1.05, 1.3)
            _gbox(glass, jet_west + 0.02, wz, LOFT + 1.5, 0.04, 0.7, 0.95)
            _leaded(iron, jet_west - 0.01, wz, LOFT + 1.05, LOFT + 1.95, 0.3)

    # Climbing ivy on stone corners / party wall
    for i, (ix, iz, iy) in enumerate(
        (
            (X1 - 0.15, Z0 + 0.55, GROUND + 1.4),
            (X1 - 0.2, Z1 - 0.5, GROUND + 1.8),
            (X1 + 0.15, Z0 + 1.2, GROUND + 0.6),
            (X0 + 0.25, Z1 - 0.4, GROUND + 1.1),
            (jet_east - 0.1, Z1 - 0.35, LOFT + 0.8),
        )
    ):
        _foliage_clump(leaf, bloom, ix, iz, iy, sx=0.45, sz=0.4, sy=0.7 + (i % 3) * 0.15, seed=50 + i)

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
        mesh_of("bay_ollivanders__leaf", leaf, leaf_m, grain=0.04, seed=28),
        mesh_of("bay_ollivanders__moss", moss, moss_m, grain=0.05, seed=29),
        mesh_of("bay_ollivanders__bloom", bloom, bloom_m, grain=0.03, seed=30),
    ]
    # Mid-poly finish on opaque architecture (skip glass + soft foliage)
    for obj, width in zip(parts, (0.012, 0.01, 0.016, 0.011, 0.01, None, 0.006, 0.01, 0.008, 0.007, 0.006)):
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
