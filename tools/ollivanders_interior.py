"""Shop interior for the open ground-and-middle volume.

The attic slab is the ceiling. The west end is a balcony you can walk, then a
cross wall: a door on the north, a shelf over the door, and shelves to the
south. Under that wall the south end is open and the shelves north of it
carry the floor. The balcony's north side is shelves too. Behind
the wall both rooms stay empty. Stairs stay out. Loose props stay out.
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


def _ball(bm, x, y, z, radius):
    geom = bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=radius)
    for vert in geom["verts"]:
        vert.co.x += x
        vert.co.y += y
        vert.co.z += z


def _bulb_mat():
    mat = bpy.data.materials.get("bay_ollivanders_bulb") or bpy.data.materials.new("bay_ollivanders_bulb")
    mat.use_nodes = True
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.78, 0.45, 1.0)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.74, 0.38, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 14.0
    bsdf.inputs["Roughness"].default_value = 0.28
    return mat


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


def build_interior(spec, timber_m, wood_m, sage_m, stone_m, gold_m, ink_m):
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

    # Balcony. East edge is the railing. Behind a walking strip, one cross wall.
    # Further west is an empty room. The chimney is the only solid back there.
    gal_e = x_w + 4.35
    gal_s = y_s + 0.42
    n_face = -12.50
    w_face = -8.58
    chim = spec["chimney"]
    chim_s = chim[1] - chim[3] * 0.5
    chim_n = chim[1] + chim[3] * 0.5
    chim_e = chim[0] + chim[2] * 0.5
    walk = 2.25
    shelf_d = 0.46
    wall_t = 0.14
    wall_x = gal_e - 0.18 - walk - shelf_d - wall_t * 0.5
    y0w = gal_s
    y1w = n_face - 0.02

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
    # Walkway boards east of the cross wall, and a plain floor in the empty
    # room behind it. The stack is left clear.
    dbm = bmesh.new()
    board = 0.16
    yb = y0w
    while yb < y1w - 0.02:
        yb1 = min(yb + board, y1w - 0.02)
        spans = [(wall_x + wall_t * 0.5 + 0.02, gal_e - 0.08)]
        if yb1 < chim_s - 0.08 or yb > chim_n + 0.08:
            spans.append((w_face + 0.06, wall_x - wall_t * 0.5 - 0.04))
        else:
            spans.append((chim_e + 0.16, wall_x - wall_t * 0.5 - 0.04))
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

    # Fascia and joists only under the walkway. Nothing west of the cross wall.
    fascia_x = gal_e - 0.07
    _box(tbm, fascia_x, (y0w + y1w) * 0.5, deck_z - 0.08, 0.14, y1w - y0w, 0.22)
    jx = wall_x + 0.55
    while jx < gal_e - 0.28:
        _box(tbm, jx, (y0w + y1w) * 0.5, deck_z - 0.1, 0.07, y1w - y0w - 0.12, 0.14)
        jx += 0.72

    rail_z = deck_z + 0.02
    y = y0w + 0.1
    while y < y1w - 0.12:
        post(fascia_x, y, rail_z, rail_z + 0.96, 0.04, 0.04)
        y += 0.14
    rail(fascia_x, fascia_x, y0w, y1w - 0.04, rail_z + 0.94, 0.06, 0.0, 0.05)
    rail(fascia_x, fascia_x, y0w, y1w - 0.04, rail_z + 0.48, 0.035, 0.0, 0.03)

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
    # Wood back on the north side of the walkway. Shelves stand on it at balcony level.
    _box(
        tbm,
        (wall_x + gal_e) * 0.5,
        north_back + 0.24,
        (z0 + z1) * 0.5,
        gal_e - wall_x + 0.06,
        0.48,
        z1 - z0,
    )
    nx0, nx1 = wall_x + 0.2, gal_e - 0.18
    ncuts = (0.0, 0.34, 0.67, 1.0)
    for i, step in enumerate((0.34, 0.4, 0.32)):
        a = nx0 + (nx1 - nx0) * ncuts[i]
        b = nx0 + (nx1 - nx0) * ncuts[i + 1]
        bay_x(a + 0.02, b - 0.02, north_back, 0.42, deck_z + 0.14, z1 - 0.16, -1.0, step)

    # Ground floor: the south end is open under the balcony. North of that,
    # shelves run up to the soffit and carry the floor. No arch.
    face = wall_x + wall_t * 0.5
    open_n = y0w + (y1w - y0w) * 0.42
    _box(tbm, wall_x, (y0w + open_n) * 0.5, deck_z - 0.11, wall_t + 0.04, open_n - y0w, 0.2)
    _box(tbm, face + 0.04, open_n, (z0 + deck_z) * 0.5, 0.18, 0.14, deck_z - z0)
    _box(tbm, wall_x, (open_n + y1w) * 0.5, (z0 + deck_z) * 0.5, wall_t, y1w - open_n, deck_z - z0)
    g_cuts = (0.0, 0.36, 0.7, 1.0)
    g0, g1 = open_n + 0.1, y1w - 0.06
    for i, step in enumerate((0.36, 0.32, 0.4)):
        a = g0 + (g1 - g0) * g_cuts[i]
        b = g0 + (g1 - g0) * g_cuts[i + 1]
        bay_y(a + 0.02, b - 0.02, face, shelf_d, z0 + 0.16, deck_z - 0.12, 1.0, step)

    # Balcony wall. Door at the north end, a shelf straight across above it,
    # and even bays of shelves from there to the south.
    door_w = 0.84
    door_y1 = y1w - 0.12
    door_y0 = door_y1 - door_w
    door_z0 = deck_z + 0.02
    door_z1 = min(z1 - 0.7, door_z0 + 2.02)
    _box(tbm, wall_x, (y0w + door_y0) * 0.5, (deck_z + z1) * 0.5, wall_t, door_y0 - y0w, z1 - deck_z)
    _box(tbm, wall_x, (door_y1 + y1w) * 0.5, (deck_z + z1) * 0.5, wall_t, max(0.08, y1w - door_y1), z1 - deck_z)
    _box(tbm, wall_x, (door_y0 + door_y1) * 0.5, (door_z1 + z1) * 0.5, wall_t, door_w, max(0.16, z1 - door_z1))
    jamb = 0.07
    _box(tbm, wall_x, door_y0 - jamb * 0.35, (door_z0 + door_z1) * 0.5, wall_t + 0.04, jamb, door_z1 - door_z0)
    _box(tbm, wall_x, door_y1 + jamb * 0.35, (door_z0 + door_z1) * 0.5, wall_t + 0.04, jamb, door_z1 - door_z0)
    _box(tbm, wall_x, (door_y0 + door_y1) * 0.5, door_z1 + 0.04, wall_t + 0.04, door_w + jamb, 0.08)
    _box(tbm, face + 0.03, (door_y0 + door_y1) * 0.5, (door_z0 + door_z1) * 0.5, 0.045, door_w - 0.1, door_z1 - door_z0 - 0.1)
    _box(tbm, face + 0.055, (door_y0 + door_y1) * 0.5, door_z0 + 0.52, 0.02, door_w - 0.26, 0.58)
    _box(tbm, face + 0.055, (door_y0 + door_y1) * 0.5, door_z0 + 1.28, 0.02, door_w - 0.26, 0.38)
    # One horizontal shelf over the door, then the same rhythm above it.
    head_z = door_z1 + 0.08
    _box(tbm, face + shelf_d * 0.5, (door_y0 + door_y1) * 0.5, head_z, shelf_d * 0.96, door_w - 0.06, 0.04)
    for s, along in enumerate((0.2, 0.4, 0.6, 0.8)):
        bh = 0.08 + 0.02 * (s % 3)
        _box(
            bbm,
            face + shelf_d * 0.55,
            door_y0 + door_w * along,
            head_z + 0.02 + bh * 0.5,
            0.16,
            0.14,
            bh,
        )
    z = head_z + 0.36
    k = 0
    while z < z1 - 0.22:
        _box(tbm, face + shelf_d * 0.5, (door_y0 + door_y1) * 0.5, z, shelf_d * 0.96, door_w - 0.08, 0.036)
        for s, along in enumerate((0.22, 0.5, 0.78)):
            if (k + s) % 5 == 0:
                continue
            bh = 0.07 + 0.02 * ((k + s) % 3)
            _box(
                bbm,
                face + shelf_d * 0.55,
                door_y0 + door_w * along,
                z + 0.02 + bh * 0.5,
                0.15,
                0.13,
                bh,
            )
        z += 0.36
        k += 1
    bay_cuts = (0.0, 0.34, 0.67, 1.0)
    s0, s1 = y0w + 0.08, door_y0 - 0.1
    for i, step in enumerate((0.34, 0.34, 0.34)):
        a = s0 + (s1 - s0) * bay_cuts[i]
        b = s0 + (s1 - s0) * bay_cuts[i + 1]
        bay_y(a + 0.02, b - 0.02, face, shelf_d, deck_z + 0.16, z1 - 0.18, 1.0, step)

    # South wall of the walkway. The cases stand proud of the plaster.
    bay_x(face + shelf_d + 0.12, gal_e - 0.28, y_s + 0.03, 0.55, deck_z + 0.14, z1 - 0.18, 1.0, 0.34)

    ibm = bmesh.new()
    gbm = bmesh.new()

    def star(bm, x, y, z, s=0.11):
        _box(bm, x, y, z, 0.012, s, 0.016)
        _box(bm, x, y, z, 0.012, 0.016, s)
        _box_rot(bm, x, y, z, 0.01, s * 0.72, 0.014, (0.78, 0.0, 0.0))

    # Counter. Long side faces the street door. The right-hand lid (north end,
    # which is screen-right when looking west) is open, and the body is hollow.
    cx = gal_e + 1.22
    cy = (y0w + y1w) * 0.5
    depth = 0.84
    length = 2.32
    top_z = 1.02
    y_south = cy - length * 0.5
    y_north = cy + length * 0.5
    hinge_y = y_north - 0.64
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        _box(
            ibm,
            cx + sx * (depth * 0.5 - 0.045),
            y_south + 0.06 if sy < 0 else y_north - 0.06,
            0.46,
            0.08,
            0.08,
            0.86,
        )
    panel_y0, panel_y1 = y_south + 0.14, hinge_y - 0.06
    _box(ibm, cx + depth * 0.5 - 0.035, (panel_y0 + panel_y1) * 0.5, 0.52, 0.045, panel_y1 - panel_y0, 0.7)
    _box(ibm, cx + depth * 0.5 - 0.012, (panel_y0 + panel_y1) * 0.5, 0.52, 0.016, panel_y1 - panel_y0 - 0.1, 0.56)
    # Apron under the closed top. The north bay and the shopkeeper side stay open.
    _box(tbm, cx, (y_south + hinge_y) * 0.5, top_z - 0.045, depth - 0.16, hinge_y - y_south - 0.08, 0.045)
    _box(tbm, cx, (y_south + hinge_y) * 0.5, top_z, depth - 0.02, hinge_y - y_south, 0.05)
    theta = math.radians(66)
    half = 0.30
    _box_rot(
        tbm,
        cx,
        hinge_y + half * math.cos(theta),
        top_z + half * math.sin(theta),
        depth - 0.04,
        0.60,
        0.04,
        (theta, 0.0, 0.0),
    )
    gx = cx + depth * 0.5 + 0.012
    gy = (panel_y0 + panel_y1) * 0.5
    gw, gh = panel_y1 - panel_y0 - 0.16, 0.58
    _box(gbm, gx, gy, 0.52 + gh * 0.5, 0.012, gw, 0.018)
    _box(gbm, gx, gy, 0.52 - gh * 0.5, 0.012, gw, 0.018)
    _box(gbm, gx, gy - gw * 0.5, 0.52, 0.012, 0.018, gh)
    _box(gbm, gx, gy + gw * 0.5, 0.52, 0.012, 0.018, gh)
    turns, n = 1.7, 26
    for i in range(n):
        t = i / (n - 1)
        ang = t * turns * math.tau
        r = 0.05 + 0.22 * t
        _box(gbm, gx, gy + math.cos(ang) * r * (gw * 0.42), 0.52 + math.sin(ang) * r * (gh * 0.85), 0.014, 0.04, 0.04)
    for sy, sz in ((-0.34, 0.22), (0.34, 0.22), (0.0, -0.2), (0.0, 0.24), (-0.28, -0.16), (0.28, -0.16)):
        star(gbm, gx + 0.004, gy + sy * gw, 0.52 + sz * gh, 0.09)

    def along_wall(x0, x1, y_back, depth, z_top, face):
        """A cabinet on a north or south wall. `face` is the direction it looks into the room."""
        yc = y_back + face * depth * 0.5
        yf = y_back + face * (depth - 0.02)
        _box(tbm, (x0 + x1) * 0.5, y_back + face * 0.02, z_top * 0.5, x1 - x0, 0.04, z_top)
        _box(tbm, x0, yc, z_top * 0.5, 0.045, depth, z_top)
        _box(tbm, x1, yc, z_top * 0.5, 0.045, depth, z_top)
        _box(tbm, (x0 + x1) * 0.5, yc, 0.06, x1 - x0 - 0.06, depth - 0.04, 0.08)
        _box(tbm, (x0 + x1) * 0.5, yc, z_top - 0.03, x1 - x0 + 0.04, depth + 0.04, 0.06)
        return yc, yf

    # North wall. Tall enough that the balcony deck sits on its cornice.
    # The front looks south, into the room, so it is not parallel to the counter.
    nx0, nx1 = gal_e - 1.48, gal_e - 0.02
    nyc, nyf = along_wall(nx0, nx1, -12.30, 0.6, deck_z - 0.02, -1.0)
    gap = 0.06
    dw = (nx1 - nx0) * 0.5 - gap
    for col in (nx0 + dw * 0.5 + 0.03, nx1 - dw * 0.5 - 0.03):
        for dz in (0.28, 0.52, 0.76):
            _box(tbm, col, nyf - 0.015, dz, dw - 0.04, 0.04, 0.18)
            _box(tbm, col, nyf - 0.045, dz, 0.06, 0.02, 0.032)
    z = 1.12
    while z < deck_z - 0.28:
        _box(tbm, (nx0 + nx1) * 0.5, nyc, z, nx1 - nx0 - 0.1, 0.52, 0.03)
        span = nx1 - nx0 - 0.2
        nbox = 7
        for s in range(nbox):
            if (int(z * 10) + s) % 5 == 0:
                continue
            w = 0.14 + 0.04 * ((s + int(z * 4)) % 3)
            h = 0.07 + 0.03 * ((s * 2) % 3)
            _box(
                bbm,
                nx0 + 0.12 + span * (s + 0.5) / nbox,
                nyf - 0.01,
                z + 0.02 + h * 0.5,
                w,
                0.12,
                h,
            )
        z += 0.30
    # Ledge on the north cabinet, and the small lamp that sits on it.
    lx = (nx0 + nx1) * 0.5 + 0.12
    ly = nyf - 0.16
    lz = 1.28
    _box(tbm, lx, ly + 0.04, 1.06, 0.36, 0.18, 0.035)
    _box(gbm, lx, ly, 1.1, 0.07, 0.07, 0.028)
    _box(gbm, lx, ly, 1.18, 0.022, 0.022, 0.14)
    _box(gbm, lx, ly, lz + 0.06, 0.11, 0.11, 0.02)
    _box(gbm, lx, ly, lz - 0.07, 0.05, 0.05, 0.02)

    # Hanging lamp in the open well, under the attic ceiling.
    hx = gal_e + 1.55
    hy = (y0w + y1w) * 0.5
    hz = 4.55
    _box(gbm, hx, hy, z1 - 0.05, 0.12, 0.12, 0.03)
    link = z1 - 0.12
    while link > hz + 0.2:
        _box(gbm, hx, hy, link, 0.018, 0.018, 0.05)
        link -= 0.09
    _box(gbm, hx, hy, hz + 0.14, 0.07, 0.07, 0.03)
    _box(gbm, hx, hy, hz - 0.13, 0.06, 0.06, 0.02)
    for i in range(8):
        ang = i * math.pi / 4.0
        _box(gbm, hx + math.cos(ang) * 0.095, hy + math.sin(ang) * 0.095, hz, 0.012, 0.012, 0.26)
    print("LAMPS roof", round(hx, 3), round(-hy, 3), round(hz, 3), "north", round(lx, 3), round(-ly, 3), round(lz, 3))

    # South wall. Lower, facing north into the room, with wand cases piled on the top.
    sx0, sx1 = -6.15, -4.45
    s_top = 1.02
    syc, syf = along_wall(sx0, sx1, y_s + 0.03, 0.5, s_top, 1.0)
    for dz in (0.32, 0.62):
        _box(tbm, (sx0 + sx1) * 0.5, syf + 0.015, dz, sx1 - sx0 - 0.12, 0.04, 0.2)
        _box(tbm, (sx0 + sx1) * 0.5 - 0.28, syf + 0.045, dz, 0.06, 0.02, 0.03)
        _box(tbm, (sx0 + sx1) * 0.5 + 0.28, syf + 0.045, dz, 0.06, 0.02, 0.03)
    _box(tbm, (sx0 + sx1) * 0.5, syc, s_top, sx1 - sx0 + 0.02, 0.54, 0.045)
    columns = (sx0 + 0.28, (sx0 + sx1) * 0.5, sx1 - 0.28)
    for c, x in enumerate(columns):
        zz = s_top + 0.02
        layers = 6 + (c % 2)
        for i in range(layers):
            w = 0.28 + 0.06 * ((i + c) % 3)
            d = 0.16 + 0.03 * ((i + 1) % 2)
            h = 0.07 + 0.025 * ((i + c) % 3)
            oy = 0.03 * math.sin(i * 1.4 + c)
            ox = 0.02 * math.cos(i * 0.9 + c)
            target = bbm if (i + c) % 4 else ibm
            yaw = 0.08 * math.sin(i + c)
            _box_rot(target, x + ox, syc + oy, zz + h * 0.5, w, d, h, (0.0, 0.0, yaw))
            zz += h * 0.92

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
    ink = _obj_from_bm("olli_in_ink", ibm, ink_m)
    gilt = _obj_from_bm("olli_in_gilt", gbm, gold_m)
    bulb_m = _bulb_mat()
    roof_bm = bmesh.new()
    north_bm = bmesh.new()
    _ball(roof_bm, hx, hy, hz, 0.085)
    _ball(north_bm, lx, ly, lz, 0.045)
    lamp_roof = _obj_from_bm("bay_ollivanders__lamp_roof", roof_bm, bulb_m)
    lamp_north = _obj_from_bm("bay_ollivanders__lamp_north", north_bm, bulb_m)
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
    return sage, wood, [structure, boxes], None, ink, gilt, lamp_roof, lamp_north
