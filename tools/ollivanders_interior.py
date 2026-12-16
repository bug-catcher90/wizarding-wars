"""Shop interior for the open ground-and-middle volume.

The attic slab is the ceiling. The west end is a gallery: a boarded balcony,
wooden cases on the north and west, and a door on the balcony. Stairs stay out.
Loose props stay out.
"""

from __future__ import annotations

import math

import bmesh
import bpy
import mathutils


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
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        mesh.materials.append(mat)
    _paint_white(ob)
    return ob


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


def _box(bm, cx, cy, cz, sx, sy, sz):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    for v in geom["verts"]:
        v.co.x = v.co.x * sx + cx
        v.co.y = v.co.y * sy + cy
        v.co.z = v.co.z * sz + cz


def _box_rot(bm, cx, cy, cz, sx, sy, sz, euler):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    rot = mathutils.Euler(euler, "XYZ").to_matrix()
    for v in geom["verts"]:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
        v.co = rot @ v.co
        v.co += mathutils.Vector((cx, cy, cz))


def _mark(ob, value):
    me = ob.data
    if "interior" not in me.attributes:
        me.attributes.new("interior", "FLOAT", "POINT")
    attr = me.attributes["interior"]
    for i in range(len(me.vertices)):
        attr.data[i].value = value
    me.update()


def _uv_floor(ob):
    """Boards run east-west. The short axis is the plank width."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for loop in face.loops:
            p = loop.vert.co
            if abs(face.normal.z) > 0.6:
                loop[uv_layer].uv = ((-p.y) / 0.16, p.x / 1.45)
            elif abs(face.normal.x) > abs(face.normal.y):
                loop[uv_layer].uv = ((-p.y) / 0.16, p.z / 0.22)
            else:
                loop[uv_layer].uv = (p.x / 1.45, p.z / 0.22)
    bm.to_mesh(me)
    bm.free()
    me.update()


def build_interior(spec, timber_m, wood_m, sage_m, stone_m):
    """Walls, floors, ceiling, open balcony, north stone ladder, and shelves.

    `spec` carries the stone inner faces and the openings already cut in the shell.
    Coordinates are authored Blender space: +X east, +Y north, +Z up.
    """
    # Stone inner faces. Plaster sits just inside the room, off the masonry.
    x_e = spec["east"]
    x_w = spec["west"]
    y_n = spec["north"]
    y_s = spec["south"]
    z0 = 0.09
    z1 = spec["attic"] - 0.02
    deck_z = spec["balcony"]
    t = 0.045

    # One skin per wall. Separate boxes were smooth-shaded into vertical stripes.
    sbm = bmesh.new()

    def skin(axis, fixed, rect, holes, sign):
        """A single flat plaster face. Neighbouring cells share vertices."""
        u0, u1, v0, v1 = rect
        if u0 > u1:
            u0, u1 = u1, u0
        if v0 > v1:
            v0, v1 = v1, v0
        us = [u0, u1]
        vs = [v0, v1]
        clipped = []
        for hole in holes:
            a, b = sorted((hole[0], hole[1]))
            c, d = sorted((hole[2], hole[3]))
            a, b = max(a, u0), min(b, u1)
            c, d = max(c, v0), min(d, v1)
            if b - a < 0.02 or d - c < 0.02:
                continue
            clipped.append((a, b, c, d))
            us.extend((a, b))
            vs.extend((c, d))

        def uniq(vals):
            vals = sorted(vals)
            out = [vals[0]]
            for val in vals[1:]:
                if val - out[-1] > 0.003:
                    out.append(val)
            return out

        us, vs = uniq(us), uniq(vs)

        def blocked(cu, cv):
            for a, b, c, d in clipped:
                if a - 1e-5 <= cu <= b + 1e-5 and c - 1e-5 <= cv <= d + 1e-5:
                    return True
            return False

        front = fixed + sign * t
        back = fixed
        front_i = {}
        back_i = {}

        def vert(table, i, j, along):
            key = (i, j)
            if key not in table:
                u, v = us[i], vs[j]
                co = (along, u, v) if axis == "y" else (u, along, v)
                table[key] = sbm.verts.new(co)
            return table[key]

        filled = []
        for i in range(len(us) - 1):
            for j in range(len(vs) - 1):
                if us[i + 1] - us[i] < 0.012 or vs[j + 1] - vs[j] < 0.012:
                    continue
                if blocked((us[i] + us[i + 1]) * 0.5, (vs[j] + vs[j + 1]) * 0.5):
                    continue
                filled.append((i, j))
                for ii, jj in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                    vert(front_i, ii, jj, front)
                    vert(back_i, ii, jj, back)
        sbm.verts.ensure_lookup_table()
        filled_set = set(filled)

        def quad(a, b, c, d):
            try:
                sbm.faces.new((a, b, c, d))
            except ValueError:
                return

        for i, j in filled:
            f00, f10 = front_i[(i, j)], front_i[(i + 1, j)]
            f11, f01 = front_i[(i + 1, j + 1)], front_i[(i, j + 1)]
            b00, b10 = back_i[(i, j)], back_i[(i + 1, j)]
            b11, b01 = back_i[(i + 1, j + 1)], back_i[(i, j + 1)]
            # Room face looks along `sign`. The back face sits on the stone.
            if axis == "y":
                quad(*( (f00, f01, f11, f10) if sign < 0 else (f00, f10, f11, f01) ))
                quad(*( (b00, b10, b11, b01) if sign < 0 else (b00, b01, b11, b10) ))
            else:
                quad(*( (f00, f10, f11, f01) if sign < 0 else (f00, f01, f11, f10) ))
                quad(*( (b00, b01, b11, b10) if sign < 0 else (b00, b10, b11, b01) ))
            sides = (
                ((i, j - 1), (f00, b00, b10, f10)),
                ((i, j + 1), (f01, f11, b11, b01)),
                ((i - 1, j), (f00, f01, b01, b00)),
                ((i + 1, j), (f10, b10, b11, f11)),
            )
            for key, loop in sides:
                if key not in filled_set:
                    quad(*loop)

    door = spec["door_e"]
    wdoor = spec["door_w"]
    bow = spec["bow"]
    chim = spec["chimney"]
    chim_x1 = chim[0] + chim[2] * 0.5 + 0.06
    chim_y0 = chim[1] - chim[3] * 0.5 - 0.06
    # East wall stops short of the bow. Door and the two north windows are open.
    # Clear opening sits inside the jambs. Window holes match the glass, not the stone cut.
    clear = door[1] - 0.10
    east_holes = [
        (door[0] - clear, door[0] + clear, z0, door[3] - 0.04),
    ]
    for _name, yy, zz, hw, hh in spec["windows"]:
        east_holes.append((yy - hw, yy + hw, zz - hh, zz + hh))
    skin("y", x_e, (y_s + 1.15, y_n - t, z0, z1), east_holes, -1)
    skin("y", x_w, (y_s + t, chim_y0, z0, z1), [
        (wdoor[0] - wdoor[1] - 0.04, wdoor[0] + wdoor[1] + 0.04, z0, wdoor[2] + wdoor[3] * 0.5 + 0.04),
    ], 1)
    skin("x", y_n, (chim_x1, x_e - t, z0, z1), [], -1)
    skin("x", y_s, (x_w + t, x_e - 1.35, z0, z1), [], 1)
    bmesh.ops.recalc_face_normals(sbm, faces=list(sbm.faces))
    lining = _obj_from_bm("olli_in_lining", sbm, sage_m)
    lining.name = "bay_ollivanders__sage"
    sage = lining

    # West gallery. Shallow, like the reference: a boarded walkway, a timber
    # fascia, and wooden cases. The stone face sits north/west of these planes,
    # so the wood covers it.
    gal_e = x_w + 3.25
    gal_s = y_s + 0.42
    n_face = -12.50
    w_face = -8.58
    chim = spec["chimney"]
    chim_s = chim[1] - chim[3] * 0.5
    chim_n = chim[1] + chim[3] * 0.5
    chim_e = chim[0] + chim[2] * 0.5
    chim_w = chim[0] - chim[2] * 0.5

    # Floors. Ground stays open under the balcony. The attic is one slab.
    floor = _cube(
        "olli_in_floor",
        ((x_e + x_w) * 0.5, (y_n + y_s) * 0.5, 0.045),
        (x_e - x_w - 0.02, y_n - y_s - 0.02, 0.07),
        wood_m,
    )
    # One welded strip for the cylinder pocket. Separate boards left radial
    # cracks where they met the curve, and the denoiser turned the cracks black.
    # The outer edge tucks under the bow timber so the room floor meets the
    # curved base with no gap.
    fbm = bmesh.new()
    ang0 = bow[3] if len(bow) > 4 else 0.15
    ang1 = bow[4] if len(bow) > 4 else 2.2
    x_edge = x_e - 0.01
    y_edge = y_s + 0.01
    r_far = 0.92
    nseg = 40
    ring = []
    for i in range(nseg + 1):
        a = ang0 + (ang1 - ang0) * (i / nseg)
        c, s = math.cos(a), math.sin(a)
        hits = []
        if c > 0.04:
            hits.append((x_edge - bow[0]) / c)
        if s > 0.04:
            hits.append((bow[1] - y_edge) / s)
        hits = [r for r in hits if 0.05 < r < r_far - 0.05]
        if not hits:
            ring.append(None)
            continue
        r_near = max(0.12, min(hits) - 0.06)
        top = 0.082
        ring.append((
            fbm.verts.new((bow[0] + r_near * c, bow[1] - r_near * s, top)),
            fbm.verts.new((bow[0] + r_far * c, bow[1] - r_far * s, top)),
        ))
    for i in range(nseg):
        if ring[i] is None or ring[i + 1] is None:
            continue
        n0, f0 = ring[i]
        n1, f1 = ring[i + 1]
        fbm.faces.new((n0, f0, f1, n1))
    extruded = bmesh.ops.extrude_face_region(fbm, geom=list(fbm.faces))
    verts = [v for v in extruded["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(fbm, verts=verts, vec=(0.0, 0.0, -0.06))
    bmesh.ops.recalc_face_normals(fbm, faces=list(fbm.faces))
    bow_fan = _obj_from_bm("olli_in_bow_fan", fbm, wood_m)
    attic = _cube(
        "olli_in_attic_floor",
        ((x_e + x_w) * 0.5, (y_n + y_s) * 0.5, spec["attic"] + 0.035),
        (x_e - x_w + 0.08, y_n - y_s + 0.08, 0.07),
        wood_m,
    )
    # Floorboards, not one sheet. South of the chimney they reach the west
    # wall. Beside the chimney they stop at its east face.
    dbm = bmesh.new()
    board = 0.16
    yb = gal_s
    while yb < n_face - 0.06:
        yb1 = min(yb + board, n_face - 0.06)
        if yb1 < chim_s - 0.04:
            spans = ((w_face + 0.02, gal_e - 0.1),)
        else:
            spans = ((chim_e + 0.12, gal_e - 0.1),)
        for x0b, x1b in spans:
            if x1b - x0b < 0.3:
                continue
            _box(dbm, (x0b + x1b) * 0.5, (yb + yb1) * 0.5 - 0.004, deck_z - 0.016, x1b - x0b, (yb1 - yb) - 0.008, 0.028)
        yb = yb1
    deck = _obj_from_bm("olli_in_deck", dbm, wood_m)
    wood = _join([floor, bow_fan, attic, deck], "bay_ollivanders__wood", wood_m)
    _uv_floor(wood)

    tbm = bmesh.new()
    bbm = bmesh.new()

    def post(x, y, z_a, z_b, sx=0.07, sy=0.07):
        _box(tbm, x, y, (z_a + z_b) * 0.5, sx, sy, z_b - z_a)

    def rail(x0, x1, y0, y1, z, sx, sy, sz):
        _box(tbm, (x0 + x1) * 0.5, (y0 + y1) * 0.5, z, abs(x1 - x0) + sx, abs(y1 - y0) + sy, sz)

    # North, south and west plates only. The east wall stays a flat plaster plane.
    for z, sz in ((z0 + 0.08, 0.12), (z1 - 0.06, 0.12)):
        rail(x_w, x_e, y_n, y_n, z, 0.0, 0.08, sz)
        rail(x_w, x_e, y_s, y_s, z, 0.0, 0.08, sz)
        rail(x_w, x_w, y_s, y_n, z, 0.08, 0.0, sz)

    x = x_w + 0.45
    while x < x_e - 0.3:
        _box(tbm, x, (y_n + y_s) * 0.5, z1 - 0.12, 0.07, (y_n - y_s) - 0.2, 0.14)
        x += 0.85
    for y in (y_s + (y_n - y_s) * 0.38, y_s + (y_n - y_s) * 0.72):
        _box(tbm, (x_e + x_w) * 0.5, y, z1 - 0.22, (x_e - x_w) - 0.3, 0.12, 0.16)

    # Fascia beam and joists. The front of the gallery is a beam, not a sheet edge.
    fascia_x = gal_e - 0.07
    _box(tbm, fascia_x, (gal_s + n_face) * 0.5, deck_z - 0.08, 0.14, (n_face - 0.06) - gal_s, 0.22)
    jx = w_face + 0.45
    while jx < gal_e - 0.3:
        _box(tbm, jx, (gal_s + chim_s) * 0.5, deck_z - 0.1, 0.07, max(0.4, chim_s - gal_s - 0.08), 0.14)
        jx += 0.72
    jx = chim_e + 0.45
    while jx < gal_e - 0.3:
        _box(tbm, jx, (chim_s + n_face) * 0.5, deck_z - 0.1, 0.07, max(0.3, n_face - chim_s - 0.1), 0.14)
        jx += 0.72
    # Wood skin over the stone the shelves stand against: north wall, west wall,
    # and the two chimney faces that open into the gallery.
    _box(tbm, (chim_e - 0.2 + gal_e) * 0.5, n_face + 0.18, (z0 + z1) * 0.5, gal_e - chim_e + 0.2, 0.36, z1 - z0)
    # West skin only above the walkway. Below it the wall is a bookcase, and the door stays open.
    _box(tbm, w_face - 0.14, (gal_s + chim_s) * 0.5, (deck_z + z1) * 0.5, 0.28, max(0.4, chim_s - gal_s), max(0.4, z1 - deck_z))
    # Thick enough that the chimney's lean cannot show stone beside the shelves.
    _box(tbm, chim_e + 0.16, (chim_s + chim_n) * 0.5 - 0.12, (z0 + z1) * 0.5, 0.42, chim_n - chim_s + 0.45, z1 - z0)
    _box(tbm, (chim_w + chim_e) * 0.5 + 0.12, chim_s - 0.18, (z0 + z1) * 0.5, chim_e - chim_w + 0.5, 0.42, z1 - z0)

    rail_z = deck_z + 0.02
    y = gal_s + 0.12
    while y < n_face - 0.2:
        post(fascia_x, y, rail_z, rail_z + 0.96, 0.04, 0.04)
        y += 0.14
    rail(fascia_x, fascia_x, gal_s, n_face - 0.08, rail_z + 0.94, 0.06, 0.0, 0.05)
    rail(fascia_x, fascia_x, gal_s, n_face - 0.08, rail_z + 0.48, 0.035, 0.0, 0.03)

    def shelf_run(x0, x1, y_back, depth, z_lo, z_hi, sign):
        """North-wall bays. Widths and shelf gaps vary, and the top arches into the room."""
        if x1 - x0 < 0.4:
            return
        upright = 0.055
        weights = (0.62, 1.08, 0.48, 0.86, 1.24, 0.55, 0.78, 0.96, 0.58)
        patterns = (
            (0.52, 0.48),
            (0.40, 0.32),
            (0.82, 0.58),
            (0.36, 0.38),
            (0.58, 0.28),
            (0.66, 0.46),
            (0.44, 0.54),
            (0.50, 0.34),
            (0.74, 0.42),
        )
        span = x1 - x0
        scale = span / sum(weights)
        widths = [w * scale for w in weights]
        edges = [x0]
        for w in widths:
            edges.append(edges[-1] + w)
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * 0.012, (z_lo + z_hi) * 0.5, span, 0.02, z_hi - z_lo)
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * depth * 0.5, z_lo + 0.18, span, depth, 0.32)

        def arch_z(frac):
            return (z_hi - 0.55) + 0.50 * math.sin(math.pi * frac)

        def kick(frac):
            return 0.18 * math.sin(math.pi * frac)

        for i, w in enumerate(widths):
            frac = (edges[i] + w * 0.5 - x0) / span
            top = arch_z(frac)
            post_y = y_back + sign * (depth * 0.5 + kick(frac) * 0.35)
            _box(tbm, edges[i], post_y, (z_lo + top) * 0.5, upright, depth * 0.9, top - z_lo)
            # The crown of each upright leans into the room.
            lean_y = y_back + sign * (depth * 0.5 + kick(frac))
            _box(tbm, edges[i], lean_y, top - 0.08, upright, depth * 0.55, 0.16)
        _box(
            tbm,
            edges[-1],
            y_back + sign * depth * 0.5,
            (z_lo + arch_z(1.0)) * 0.5,
            upright,
            depth * 0.9,
            arch_z(1.0) - z_lo,
        )
        # Cornice follows the arch and stands proud of the shelves.
        pieces = 18
        for i in range(pieces):
            t0 = i / pieces
            t1 = (i + 1) / pieces
            tm = (t0 + t1) * 0.5
            cx = x0 + span * tm
            zw = abs(arch_z(t1) - arch_z(t0)) + 0.06
            _box(
                tbm,
                cx,
                y_back + sign * (depth + kick(tm) * 0.45),
                arch_z(tm),
                span / pieces + 0.02,
                0.08,
                max(0.07, zw),
            )
        for i, w in enumerate(widths):
            bx0 = edges[i] + upright
            bx1 = edges[i + 1] - upright * 0.25
            if bx1 - bx0 < 0.22:
                continue
            frac = (edges[i] + w * 0.5 - x0) / span
            top = arch_z(frac) - 0.16
            start, step = patterns[i % len(patterns)]
            zs = []
            z = z_lo + start
            while z < top - 0.12:
                zs.append(z)
                z += step
            for k, sz in enumerate(zs):
                _box(
                    tbm,
                    (bx0 + bx1) * 0.5,
                    y_back + sign * depth * 0.5,
                    sz,
                    bx1 - bx0,
                    depth * 0.96,
                    0.032,
                )
                if (i + k) % 3 == 0:
                    continue
                kind = (i * 3 + k) % 4
                if kind == 0:
                    slots = ((0.5, 0.34, 0.36, 0.11),)
                elif kind == 1:
                    slots = ((0.28, 0.16, 0.30, 0.09), (0.72, 0.14, 0.26, 0.13))
                elif kind == 2:
                    slots = ((0.22, 0.12, 0.22, 0.16), (0.50, 0.18, 0.34, 0.08), (0.78, 0.12, 0.24, 0.12))
                else:
                    slots = ((0.38, 0.28, 0.32, 0.10), (0.74, 0.16, 0.28, 0.14))
                for along, bw, deep, bh in slots:
                    if bw > (bx1 - bx0) - 0.04:
                        continue
                    cx = bx0 + (bx1 - bx0) * along
                    _box(bbm, cx, y_back + sign * depth * 0.55, sz + 0.02 + bh * 0.5, bw, deep, bh)

    def shelf_run_y(y0, y1, x_back, depth, z_lo, z_hi, sign):
        """Same bays as shelf_run, spanning north-south and projecting in X."""
        if y1 - y0 < 0.4:
            return
        bay = 0.9
        upright = 0.045
        back = 0.02
        n = max(1, int(round((y1 - y0) / bay)))
        step = (y1 - y0) / n
        _box(tbm, x_back + sign * back * 0.5, (y0 + y1) * 0.5, (z_lo + z_hi) * 0.5, back, y1 - y0, z_hi - z_lo)
        _box(tbm, x_back + sign * depth * 0.5, (y0 + y1) * 0.5, z_lo + 0.36, depth, y1 - y0, 0.72)
        zs = []
        z = z_lo + 0.86
        while z < z_hi - 0.18:
            zs.append(z)
            z += 0.36
        for i in range(n + 1):
            py = y0 + step * i
            _box(tbm, x_back + sign * depth * 0.5, py, (z_lo + z_hi) * 0.5, depth * 0.92, upright, z_hi - z_lo)
        for i in range(n):
            by0 = y0 + step * i + upright
            by1 = y0 + step * (i + 1) - upright * 0.2
            if by1 - by0 < 0.25:
                continue
            _box(tbm, x_back + sign * (depth - 0.02), (by0 + by1) * 0.5, z_lo + 0.40, 0.02, by1 - by0 - 0.06, 0.52)
            for sz in zs:
                _box(tbm, x_back + sign * depth * 0.5, (by0 + by1) * 0.5, sz, depth * 0.96, by1 - by0, 0.028)
                slots = max(1, int((by1 - by0) / 0.28))
                gap = (by1 - by0) / slots
                for s in range(slots):
                    cy = by0 + gap * (s + 0.5)
                    jitter = 0.85 + 0.15 * (math.sin(cy * 3.1 + sz * 2.2) * 0.5 + 0.5)
                    bw = min(0.24, gap - 0.03) * jitter
                    bh = 0.16 + 0.05 * (math.sin(cy * 1.7 + sz) * 0.5 + 0.5)
                    for row, deep in ((0.34, 0.16), (0.68, 0.15)):
                        bx = x_back + sign * depth * row
                        _box(bbm, bx, cy, sz + 0.02 + bh * 0.5, deep, bw, bh)

    def arc_shelves():
        """Shelves along the whole bow, just inside the curved timber."""
        ang0 = bow[3] + 0.12 if len(bow) > 4 else 0.2
        ang1 = bow[4] - 0.12 if len(bow) > 4 else 2.2
        r_back, r_front = 0.50, 0.24
        depth = r_back - r_front
        r_mid = (r_back + r_front) * 0.5
        bay = 0.34
        n = max(3, int(round(r_mid * (ang1 - ang0) / bay)))
        dang = (ang1 - ang0) / n
        z_lo, z_hi = z0, z1 - 0.18
        zs = []
        z = z_lo + 0.86
        while z < z_hi - 0.18:
            zs.append(z)
            z += 0.36

        def at(r, ang):
            return bow[0] + r * math.cos(ang), bow[1] - r * math.sin(ang)

        for i in range(n):
            a = ang0 + dang * (i + 0.5)
            cx, cy = at(r_mid, a)
            # The east wall stops before the bow, so the pocket past that wall stays.
            if cy > y_s + 1.05 and cx > x_e - 0.08:
                continue
            yaw = -a - math.pi * 0.5
            width = max(0.22, r_mid * dang * 1.08)
            bx, by = at(r_back - 0.012, a)
            _box_rot(tbm, bx, by, (z_lo + z_hi) * 0.5, width, 0.02, z_hi - z_lo, (0.0, 0.0, yaw))
            _box_rot(tbm, cx, cy, z_lo + 0.36, width, depth, 0.72, (0.0, 0.0, yaw))
            for sz in zs:
                _box_rot(tbm, cx, cy, sz, width, depth * 0.94, 0.028, (0.0, 0.0, yaw))
                bh = 0.17
                px, py = at(r_front + 0.10, a)
                _box_rot(bbm, px, py, sz + 0.02 + bh * 0.5, width * 0.62, 0.12, bh, (0.0, 0.0, yaw))
        for i in range(n + 1):
            a = ang0 + dang * i
            cx, cy = at(r_mid, a)
            if cy > y_s + 1.05 and cx > x_e - 0.06:
                continue
            _box_rot(
                tbm,
                cx,
                cy,
                (z_lo + z_hi) * 0.5,
                0.04,
                depth,
                z_hi - z_lo,
                (0.0, 0.0, -a - math.pi * 0.5),
            )

    def bay_x(x0, x1, y_back, depth, z_lo, z_hi, sign, step):
        """Shelves along X. `sign` -1 projects south, +1 projects north."""
        if x1 - x0 < 0.32 or z_hi - z_lo < 0.4:
            return
        upright = 0.05
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * 0.012, (z_lo + z_hi) * 0.5, x1 - x0, 0.02, z_hi - z_lo)
        _box(tbm, x0, y_back + sign * depth * 0.5, (z_lo + z_hi) * 0.5, upright, depth * 0.92, z_hi - z_lo)
        _box(tbm, x1, y_back + sign * depth * 0.5, (z_lo + z_hi) * 0.5, upright, depth * 0.92, z_hi - z_lo)
        z = z_lo + 0.22
        k = 0
        while z < z_hi - 0.14:
            _box(tbm, (x0 + x1) * 0.5, y_back + sign * depth * 0.5, z, x1 - x0 - upright, depth * 0.94, 0.032)
            span = x1 - x0 - upright
            nbox = max(2, int(span / 0.24))
            bw = min(0.18, span / nbox * 0.72)
            for s in range(nbox):
                if (k + s) % 6 == 0:
                    continue
                bh = 0.06 + 0.02 * ((k * 3 + s) % 4)
                _box(
                    bbm,
                    x0 + upright * 0.5 + span * (s + 0.5) / nbox,
                    y_back + sign * depth * 0.58,
                    z + 0.02 + bh * 0.5,
                    bw,
                    min(0.16, depth * 0.45),
                    bh,
                )
            z += step
            k += 1

    def bay_y(y0, y1, x_back, depth, z_lo, z_hi, sign, step):
        """Shelves along Y. `sign` +1 projects east."""
        if y1 - y0 < 0.28 or z_hi - z_lo < 0.4:
            return
        upright = 0.05
        _box(tbm, x_back + sign * 0.012, (y0 + y1) * 0.5, (z_lo + z_hi) * 0.5, 0.02, y1 - y0, z_hi - z_lo)
        _box(tbm, x_back + sign * depth * 0.5, y0, (z_lo + z_hi) * 0.5, depth * 0.92, upright, z_hi - z_lo)
        _box(tbm, x_back + sign * depth * 0.5, y1, (z_lo + z_hi) * 0.5, depth * 0.92, upright, z_hi - z_lo)
        z = z_lo + 0.2
        k = 0
        while z < z_hi - 0.14:
            _box(tbm, x_back + sign * depth * 0.5, (y0 + y1) * 0.5, z, depth * 0.94, y1 - y0 - upright, 0.032)
            span = y1 - y0 - upright
            nbox = max(2, int(span / 0.24))
            bw = min(0.18, span / nbox * 0.72)
            for s in range(nbox):
                if (k + s) % 6 == 0:
                    continue
                bh = 0.06 + 0.02 * ((k * 3 + s) % 4)
                _box(
                    bbm,
                    x_back + sign * depth * 0.58,
                    y0 + upright * 0.5 + span * (s + 0.5) / nbox,
                    z + 0.02 + bh * 0.5,
                    min(0.16, depth * 0.45),
                    bw,
                    bh,
                )
            z += step
            k += 1

    # North wall east of the gallery. The back is wood, in front of the stone.
    north_back = -12.26
    _box(
        tbm,
        (gal_e + x_e - 0.35) * 0.5,
        north_back + 0.24,
        (z0 + z1) * 0.5,
        (x_e - 0.35) - gal_e,
        0.48,
        z1 - z0,
    )
    shelf_run(gal_e + 0.04, x_e - 0.35, north_back, 0.52, z0, z1 - 0.10, -1.0)

    # Bookcase under the balcony, on the north. Flat bays of shelves, wood back.
    case_x0 = chim_e + 0.46
    case_x1 = gal_e - 0.18
    case_span = case_x1 - case_x0
    weights = (0.72, 1.15, 0.58)
    scale = case_span / sum(weights)
    edges = [case_x0]
    for w in weights:
        edges.append(edges[-1] + w * scale)
    depth = 0.48
    for edge in edges:
        _box(tbm, edge, n_face - depth * 0.5, (z0 + deck_z) * 0.5, 0.07, depth, deck_z - z0 - 0.04)
    _box(tbm, (case_x0 + case_x1) * 0.5, n_face - depth * 0.5, deck_z - 0.07, case_span, depth, 0.1)
    steps = (0.34, 0.26, 0.42)
    for i in range(3):
        bay_x(edges[i] + 0.05, edges[i + 1] - 0.05, n_face, depth, z0 + 0.16, deck_z - 0.14, -1.0, steps[i])
    # Same wood wall, shelves above the balcony.
    bay_x(case_x0, case_x1, n_face, 0.42, deck_z + 0.12, z1 - 0.16, -1.0, 0.34)

    # Ground floor of the west wall is a bookcase. The shop door stays clear.
    dy0 = wdoor[0] - wdoor[1] - 0.1
    dy1 = wdoor[0] + wdoor[1] + 0.1
    door_top = wdoor[2] + wdoor[3] * 0.5 + 0.04
    if dy0 - gal_s > 0.4:
        _box(tbm, w_face - 0.1, (gal_s + dy0) * 0.5, (z0 + deck_z) * 0.5, 0.22, dy0 - gal_s, deck_z - z0)
        bay_y(gal_s + 0.06, dy0 - 0.06, w_face, 0.4, z0 + 0.14, deck_z - 0.12, 1.0, 0.38)
    _box(tbm, w_face - 0.1, (dy1 + chim_s) * 0.5, (z0 + deck_z) * 0.5, 0.22, max(0.3, chim_s - dy1), deck_z - z0)
    if deck_z - door_top > 0.2:
        _box(tbm, w_face - 0.1, (dy0 + dy1) * 0.5, (door_top + deck_z) * 0.5, 0.22, dy1 - dy0, deck_z - door_top)
    yb0 = dy1 + 0.06
    yb1 = chim_s - 0.08
    cuts = (0.0, 0.3, 0.64, 1.0)
    for i, step in enumerate((0.4, 0.28, 0.46)):
        a = yb0 + (yb1 - yb0) * cuts[i]
        b = yb0 + (yb1 - yb0) * cuts[i + 1]
        bay_y(a + 0.03, b - 0.03, w_face, 0.44, z0 + 0.14, deck_z - 0.1, 1.0, step)

    # Door on the wood of the west wall, north end of the gallery.
    pass_w = 0.82
    pass_y = chim_s - 0.22 - pass_w * 0.5
    pass_z0 = deck_z + 0.02
    pass_z1 = min(z1 - 0.4, deck_z + 2.05)
    dx = w_face + 0.02
    jamb = 0.07
    _box(tbm, dx, pass_y - pass_w * 0.5 - jamb * 0.35, (pass_z0 + pass_z1) * 0.5, 0.1, jamb, pass_z1 - pass_z0)
    _box(tbm, dx, pass_y + pass_w * 0.5 + jamb * 0.35, (pass_z0 + pass_z1) * 0.5, 0.1, jamb, pass_z1 - pass_z0)
    _box(tbm, dx, pass_y, pass_z1 + 0.04, 0.1, pass_w + jamb * 2, 0.08)
    _box(tbm, dx + 0.05, pass_y, (pass_z0 + pass_z1) * 0.5, 0.04, pass_w - 0.08, pass_z1 - pass_z0 - 0.06)
    _box(tbm, dx + 0.08, pass_y, pass_z0 + 0.55, 0.018, pass_w - 0.22, 0.62)
    _box(tbm, dx + 0.08, pass_y, pass_z0 + 1.35, 0.018, pass_w - 0.22, 0.4)

    bay_y(gal_s + 0.06, pass_y - pass_w * 0.5 - 0.08, w_face, 0.4, deck_z + 0.12, z1 - 0.16, 1.0, 0.36)
    bay_y(pass_y + pass_w * 0.5 + 0.08, chim_s - 0.1, w_face, 0.4, deck_z + 0.12, z1 - 0.16, 1.0, 0.42)
    bay_x(w_face + 0.5, gal_e - 0.3, gal_s - 0.36, 0.34, deck_z + 0.12, z1 - 0.16, 1.0, 0.38)

    # The upper north window keeps the casement's own frame, set in the reveal.
    # The lower one is the cylinder: no extra rectangle on the plaster.
    for _name, yy, zz, hw, hh in spec["windows"]:
        if zz < 3.0:
            continue
        fx = x_e - 0.03
        _box(tbm, fx, yy, zz + hh + 0.02, 0.12, hw * 2 + 0.10, 0.06)
        _box(tbm, fx, yy, zz - hh - 0.02, 0.12, hw * 2 + 0.10, 0.06)
        _box(tbm, fx, yy - hw - 0.02, zz, 0.12, 0.06, hh * 2 + 0.02)
        _box(tbm, fx, yy + hw + 0.02, zz, 0.12, 0.06, hh * 2 + 0.02)

    structure = _obj_from_bm("olli_in_structure", tbm, timber_m)
    boxes = _obj_from_bm("olli_in_boxes", bbm, timber_m)
    _mark(structure, 1.0)
    _mark(boxes, 2.0)
    print(
        "interior lining",
        len(sage.data.polygons),
        "structure",
        len(structure.data.polygons),
        "boxes",
        len(boxes.data.polygons),
    )
    return sage, wood, [structure, boxes], None
