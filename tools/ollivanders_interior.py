"""Shop interior for the open ground-and-middle volume.

The attic slab is the ceiling. The west end is a balcony you can walk, then a
cross wall: a door on the north, a shelf over the door, and shelves to the
south. Under that wall the south end is open and the shelves north of it
carry the floor. The balcony's north side is shelves too. Behind
the wall both rooms stay empty. Stairs stay out. Loose props stay out.
"""

from __future__ import annotations

import math
import os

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


def _obj_from_bm(name, bm, mat, keep_color=False):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    if mat:
        mesh.materials.append(mat)
    if not keep_color:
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


def _cyl(bm, x, y, z, radius, height, segments=16):
    geom = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=height
    )
    for vert in geom["verts"]:
        vert.co.x += x
        vert.co.y += y
        vert.co.z += z


def _disc_x(bm, x, y, z, radius, thick, segments=18):
    """A disc whose face looks along X."""
    geom = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=thick
    )
    for vert in geom["verts"]:
        vx, vy, vz = vert.co.z, vert.co.y, -vert.co.x
        vert.co.x = vx + x
        vert.co.y = vy + y
        vert.co.z = vz + z


def _bulb_mat():
    mat = bpy.data.materials.get("bay_ollivanders_bulb") or bpy.data.materials.new("bay_ollivanders_bulb")
    mat.use_nodes = True
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.78, 0.45, 1.0)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.74, 0.38, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 1.2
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


def _uv_boards(ob):
    """Grain follows the long axis of each board, at a fine repeat."""
    me = ob.data
    if not me.polygons:
        return
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    along, across = 0.42, 0.11
    for face in bm.faces:
        coords = [loop.vert.co for loop in face.loops]
        dx = max(p.x for p in coords) - min(p.x for p in coords)
        dy = max(p.y for p in coords) - min(p.y for p in coords)
        dz = max(p.z for p in coords) - min(p.z for p in coords)
        for loop in face.loops:
            p = loop.vert.co
            if dz >= dx and dz >= dy:
                u = (p.x if dx >= dy else -p.y) / across
                v = p.z / along
            elif dx >= dy:
                u = p.x / along
                v = (p.z if dz >= dy else -p.y) / across
            else:
                u = -p.y / along
                v = (p.z if dz >= dx else p.x) / across
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _wear_floor(ob):
    """Darken the ground floor toward the walls. The walked centre stays lighter."""
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    for face in bm.faces:
        for loop in face.loops:
            p = loop.vert.co
            if p.z > 0.2:
                loop[layer] = (1.0, 1.0, 1.0, 1.0)
                continue
            edge = max(0.0, (abs(p.y + 14.5) - 1.4) / 2.2)
            wall = max(0.0, (abs(p.x + 4.5) - 3.0) / 1.6)
            shade = min(0.34, edge * 0.22 + wall * 0.2)
            v = 1.0 - shade
            loop[layer] = (v, v * 0.96, v * 0.9, 1.0)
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
    sbm = bmesh.new()
    cbm = bmesh.new()
    scol = sbm.loops.layers.color.new("Color")
    ccol = cbm.loops.layers.color.new("Color")
    tones = (
        (0.36, 0.13, 0.11),  # muted oxblood
        (0.20, 0.15, 0.12),  # soot brown
        (0.26, 0.28, 0.16),  # olive
        (0.30, 0.17, 0.25),  # plum
        (0.20, 0.16, 0.14),  # soot
        (0.56, 0.51, 0.40),  # occasional parchment
    )
    stock_n = [0]

    def _paint(bm, faces, layer, rgb):
        for face in faces:
            for loop in face.loops:
                loop[layer] = (*rgb, 1.0)

    def tone(n):
        base = tones[n % len(tones)]
        scale = 0.86 + 0.16 * ((n * 3) % 5) / 4.0
        return tuple(min(1.0, c * scale) for c in base)

    def painted_box(bm, layer, cx, cy, cz, sx, sy, sz, rgb, label=None, pale=None):
        if sx < 0.015 or sy < 0.015 or sz < 0.01:
            return
        geom = bmesh.ops.create_cube(bm, size=1.0)
        for vert in geom["verts"]:
            vert.co.x = vert.co.x * sx + cx
            vert.co.y = vert.co.y * sy + cy
            vert.co.z = vert.co.z * sz + cz
        faces = {face for vert in geom["verts"] for face in vert.link_faces}
        want = None if label is None else mathutils.Vector(label)
        light = pale or tuple(min(1.0, c * 0.72 + 0.08) for c in rgb)
        for face in faces:
            col = rgb
            if want is not None and face.normal.dot(want) > 0.65:
                col = light
            elif face.normal.z > 0.85:
                col = tuple(c * 0.86 for c in rgb)
            for loop in face.loops:
                loop[layer] = (*col, 1.0)

    def stock_box(cx, cy, cz, sx, sy, sz, n, label=(0, -1, 0)):
        if stock_n[0] > 6000:
            return
        stock_n[0] += 1
        rgb = tone(n)
        painted_box(sbm, scol, cx, cy, cz, sx, sy, sz, rgb, label)
        if sz > 0.028 and sx > 0.03 and sy > 0.03:
            painted_box(
                sbm, scol, cx, cy, cz + sz * 0.42,
                sx * 0.94, sy * 0.94, 0.006,
                tuple(c * 0.62 for c in rgb), label,
            )
        parchment = (0.72, 0.68, 0.58)  # chalky faded paper
        lx, ly, lz = label
        if abs(lx) > 0.5:
            painted_box(sbm, scol, cx + lx * (sx * 0.5 + 0.003), cy, cz + sz * 0.02, 0.005, sy * 0.62, sz * 0.52, parchment)
        elif abs(ly) > 0.5:
            painted_box(sbm, scol, cx, cy + ly * (sy * 0.5 + 0.003), cz + sz * 0.02, sx * 0.62, 0.005, sz * 0.52, parchment)
        # Worn corners, a shade darker than the case.
        worn = tuple(c * 0.62 for c in rgb)
        painted_box(sbm, scol, cx + sx * 0.42, cy + sy * 0.42, cz + sz * 0.42, 0.012, 0.012, 0.012, worn)
        painted_box(sbm, scol, cx - sx * 0.42, cy - sy * 0.42, cz - sz * 0.38, 0.012, 0.012, 0.012, worn)

    def fill_along_x(x0, x1, y_front, z, sign, seed):
        if x1 - x0 < 0.07:
            return
        _box(tbm, (x0 + x1) * 0.5, y_front - sign * 0.008, z + 0.01, (x1 - x0) * 0.98, 0.016, 0.02)
        cursor = x0 + 0.012
        i = 0
        while cursor < x1 - 0.06 and i < 40:
            n = (seed * 13 + i * 17) % 997
            if n % 19 == 0:
                cursor += 0.05
                i += 1
                continue
            w = 0.054 + (n % 3) * 0.006
            h = 0.046 + (n % 3) * 0.006
            d = 0.38 + (n % 4) * 0.024
            if cursor + w > x1 - 0.012:
                break
            cy = y_front - sign * (d * 0.5 + 0.012)
            stock_box(cursor + w * 0.5, cy, z + h * 0.5 + 0.012, w * 0.94, d, h, n, (0, sign, 0))
            if n % 3 != 0:
                h2 = h * 0.9
                stock_box(cursor + w * 0.5, cy, z + h + h2 * 0.5 + 0.014, w * 0.86, d * 0.92, h2, n + 2, (0, sign, 0))
            if n % 5 == 0:
                h3 = h * 0.72
                base = h + (h * 0.9 if n % 3 != 0 else 0.0)
                stock_box(cursor + w * 0.5, cy, z + base + h3 * 0.5 + 0.016, w * 0.7, d * 0.84, h3, n + 5, (0, sign, 0))
            if n % 23 == 0 and 1.05 < z < 1.7:
                _box(tbm, cursor + w * 0.5, cy, z + 0.045, w * 0.55, 0.012, 0.012)
            cursor += w + 0.012
            i += 1

    def fill_along_y(y0, y1, x_front, z, sign, seed):
        if y1 - y0 < 0.18:
            return
        _box(tbm, x_front - sign * 0.008, (y0 + y1) * 0.5, z + 0.01, 0.016, (y1 - y0) * 0.98, 0.02)
        cursor = y0 + 0.012
        i = 0
        while cursor < y1 - 0.06 and i < 40:
            n = (seed * 11 + i * 19) % 997
            if n % 19 == 0:
                cursor += 0.05
                i += 1
                continue
            w = 0.040 + (n % 3) * 0.006
            h = 0.036 + (n % 3) * 0.006
            d = 0.38 + (n % 4) * 0.024
            if cursor + w > y1 - 0.012:
                break
            cx = x_front - sign * (d * 0.5 + 0.012)
            stock_box(cx, cursor + w * 0.5, z + h * 0.5 + 0.012, d, w * 0.94, h, n, (sign, 0, 0))
            if n % 3 != 0:
                h2 = h * 0.9
                stock_box(cx, cursor + w * 0.5, z + h + h2 * 0.5 + 0.014, d * 0.92, w * 0.86, h2, n + 3, (sign, 0, 0))
            if n % 5 == 0:
                h3 = h * 0.72
                base = h + (h * 0.9 if n % 3 != 0 else 0.0)
                stock_box(cx, cursor + w * 0.5, z + base + h3 * 0.5 + 0.016, d * 0.84, w * 0.7, h3, n + 6, (sign, 0, 0))
            cursor += w + 0.012
            i += 1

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
    span = (y1w - 0.16) - (y0w + 0.1)
    nbal = max(8, int(span / 0.125))
    for i in range(nbal + 1):
        yy = y0w + 0.1 + span * i / nbal
        end = i == 0 or i == nbal
        post(fascia_x, yy, rail_z, rail_z + (1.04 if end else 0.96), 0.07 if end else 0.03, 0.07 if end else 0.03)
    rail(fascia_x, fascia_x, y0w, y1w - 0.04, rail_z + 1.02, 0.08, 0.0, 0.055)
    rail(fascia_x, fascia_x, y0w, y1w - 0.04, rail_z + 0.46, 0.028, 0.0, 0.022)
    # Horizontal shelf sitting on the balcony floor, deep enough for wand cases.
    shelf_floor_y = (y0w + y1w) * 0.5
    shelf_floor_span = y1w - y0w - 0.18
    # Shelf sits behind the balusters. Cases stay on it, clear of the rail.
    _box(tbm, gal_e - 0.78, shelf_floor_y, deck_z + 0.08, 0.36, shelf_floor_span, 0.06)
    _box(tbm, gal_e - 0.94, shelf_floor_y, deck_z + 0.13, 0.03, shelf_floor_span - 0.04, 0.04)
    fill_along_y(y0w + 0.22, y1w - 0.26, gal_e - 0.68, deck_z + 0.12, -1.0, 17)

    def shelf_run(x0, x1, y_back, depth, z_lo, z_hi, sign):
        """North-wall bays. Widths and shelf gaps vary, and the top arches into the room."""
        if x1 - x0 < 0.4:
            return
        upright = 0.09
        # Wider bays so a group of long cases fits between the thick uprights.
        weights = (1.18, 0.94, 1.32, 0.88, 1.12)
        patterns = (
            (0.52, 0.42),
            (0.40, 0.36),
            (0.58, 0.40),
            (0.46, 0.38),
            (0.50, 0.44),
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
            # Thick uprights leave narrow bays. Still stock any bay that can hold a case.
            if bx1 - bx0 < 0.08:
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
                    0.038,
                )
                # Shaped lip and a finished front edge.
                _box(
                    tbm,
                    (bx0 + bx1) * 0.5,
                    y_back + sign * (depth * 0.96),
                    sz + 0.022,
                    bx1 - bx0 + 0.01,
                    0.028,
                    0.022,
                )
                fill_along_x(bx0 + 0.02, bx1 - 0.02, y_back + sign * depth * 0.9, sz + 0.02, sign, i * 17 + k)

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
                fill_along_y(by0 + 0.02, by1 - 0.02, x_back + sign * depth * 0.9, sz + 0.016, sign, i * 13 + int(sz * 10))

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
        upright = 0.06
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * 0.012, (z_lo + z_hi) * 0.5, x1 - x0, 0.024, z_hi - z_lo)
        _box(tbm, x0, y_back + sign * depth * 0.5, (z_lo + z_hi) * 0.5, upright, depth * 0.96, z_hi - z_lo)
        _box(tbm, x1, y_back + sign * depth * 0.5, (z_lo + z_hi) * 0.5, upright, depth * 0.96, z_hi - z_lo)
        z = z_lo + 0.22
        k = 0
        while z < z_hi - 0.14:
            _box(tbm, (x0 + x1) * 0.5, y_back + sign * depth * 0.5, z, x1 - x0 - upright, depth * 0.96, 0.055)
            fill_along_x(x0 + upright, x1 - upright, y_back + sign * depth * 0.88, z + 0.016, sign, k * 9 + int(x0 * 10))
            z += step
            k += 1

    def bay_y(y0, y1, x_back, depth, z_lo, z_hi, sign, step):
        """Shelves along Y. `sign` +1 projects east."""
        if y1 - y0 < 0.28 or z_hi - z_lo < 0.4:
            return
        upright = 0.06
        _box(tbm, x_back + sign * 0.012, (y0 + y1) * 0.5, (z_lo + z_hi) * 0.5, 0.024, y1 - y0, z_hi - z_lo)
        _box(tbm, x_back + sign * depth * 0.5, y0, (z_lo + z_hi) * 0.5, depth * 0.96, upright, z_hi - z_lo)
        _box(tbm, x_back + sign * depth * 0.5, y1, (z_lo + z_hi) * 0.5, depth * 0.96, upright, z_hi - z_lo)
        z = z_lo + 0.2
        k = 0
        while z < z_hi - 0.14:
            _box(tbm, x_back + sign * depth * 0.5, (y0 + y1) * 0.5, z, depth * 0.96, y1 - y0 - upright, 0.055)
            fill_along_y(y0 + upright, y1 - upright, x_back + sign * depth * 0.88, z + 0.016, sign, k * 9 + int(y0 * 10))
            z += step
            k += 1

    # North wall east of the gallery. The back is wood, in front of the stone.
    north_back = -12.26
    # The north cabinet is glued to this wall. Shelves behind it come out.
    # The run to the east of the cabinet stays.
    cab_east = gal_e + 1.22 + 0.58
    shelf_x0 = cab_east + 0.04
    _box(
        tbm,
        (shelf_x0 + x_e - 0.35) * 0.5,
        north_back + 0.24,
        (z0 + z1) * 0.5,
        (x_e - 0.35) - shelf_x0,
        0.48,
        z1 - z0,
    )
    shelf_run(shelf_x0, x_e - 0.35, north_back, 0.52, z0, z1 - 0.10, -1.0)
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
    # Customer-facing stock, fitted to the solid part of the balcony wall.
    # It takes that wall's full length and its full height up to the soffit.
    # The south opening of the wall stays clear for the rear door.
    stock_bm = bmesh.new()
    shelf_d_fit = 0.46
    fy0, fy1 = open_n + 0.02, y1w - 0.04
    fx0, fx1 = face, face + shelf_d_fit
    ftop = deck_z - 0.04
    _box(stock_bm, fx0 + 0.016, (fy0 + fy1) * 0.5, ftop * 0.5, 0.028, fy1 - fy0, ftop)
    _box(stock_bm, (fx0 + fx1) * 0.5, fy0, ftop * 0.5, fx1 - fx0, 0.045, ftop)
    _box(stock_bm, (fx0 + fx1) * 0.5, fy1, ftop * 0.5, fx1 - fx0, 0.045, ftop)
    _box(stock_bm, (fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5, ftop * 0.5, 0.05, 0.05, ftop)
    _box(stock_bm, (fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5, 0.08, fx1 - fx0 - 0.02, fy1 - fy0 - 0.06, 0.1)
    _box(stock_bm, (fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5, ftop - 0.03, fx1 - fx0 + 0.02, fy1 - fy0 + 0.02, 0.05)
    z = 0.42
    k = 0
    while z < ftop - 0.22:
        _box(stock_bm, (fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5, z, fx1 - fx0 - 0.04, fy1 - fy0 - 0.08, 0.032)
        mid = (fy0 + fy1) * 0.5
        if k % 3 == 1:
            # A gap, then a short stack laid the other way.
            fill_along_y(fy0 + 0.06, mid - 0.22, fx1 - 0.02, z + 0.018, 1.0, 40 + k)
            for bi, oy in enumerate((-0.06, 0.0, 0.06)):
                stock_box(
                    (fx0 + fx1) * 0.5 + 0.02,
                    mid + oy,
                    z + 0.04 + bi * 0.034,
                    0.28,
                    0.05,
                    0.03,
                    90 + k + bi,
                    (1, 0, 0),
                )
            fill_along_y(mid + 0.24, fy1 - 0.06, fx1 - 0.02, z + 0.018, 1.0, 70 + k)
        elif k % 3 == 2:
            fill_along_y(fy0 + 0.08, fy1 - 0.28, fx1 - 0.02, z + 0.018, 1.0, 40 + k)
        else:
            fill_along_y(fy0 + 0.06, mid - 0.05, fx1 - 0.02, z + 0.018, 1.0, 40 + k)
            fill_along_y(mid + 0.05, fy1 - 0.06, fx1 - 0.02, z + 0.018, 1.0, 70 + k)
        z += 0.30
        k += 1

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
    fill_along_y(door_y0 + 0.05, door_y1 - 0.05, face + shelf_d * 0.9, head_z + 0.02, 1.0, 3)
    z = head_z + 0.36
    k = 0
    while z < z1 - 0.22:
        _box(tbm, face + shelf_d * 0.5, (door_y0 + door_y1) * 0.5, z, shelf_d * 0.96, door_w - 0.08, 0.036)
        fill_along_y(door_y0 + 0.05, door_y1 - 0.05, face + shelf_d * 0.9, z + 0.02, 1.0, 11 + k)
        z += 0.36
        k += 1
    bay_cuts = (0.0, 0.34, 0.67, 1.0)
    s0, s1 = y0w + 0.08, door_y0 - 0.1
    for i, step in enumerate((0.34, 0.34, 0.34)):
        a = s0 + (s1 - s0) * bay_cuts[i]
        b = s0 + (s1 - s0) * bay_cuts[i + 1]
        bay_y(a + 0.02, b - 0.02, face, shelf_d, deck_z + 0.16, z1 - 0.18, 1.0, step)

    # South wall of the walkway. The cases stand proud of the plaster.
    bay_x(face + shelf_d + 0.12, gal_e - 0.28, y_s + 0.03, 0.78, deck_z + 0.16, z1 - 0.18, 1.0, 0.36)

    ibm = bmesh.new()
    gbm = bmesh.new()

    def star(bm, x, y, z, s=0.11):
        _box(bm, x, y, z, 0.012, s, 0.016)
        _box(bm, x, y, z, 0.012, 0.016, s)
        _box_rot(bm, x, y, z, 0.01, s * 0.72, 0.014, (0.78, 0.0, 0.0))

    # Counter. Independent of both cabinets. The south cabinet sits against
    # the wall, and the counter starts just north of it. The lid, and the
    # hole under it, are the south end. The north end is closed.
    cx = gal_e + 1.22
    cy = (y0w + y1w) * 0.5
    depth = 0.84
    top_z = 1.02
    # The counter stops short of the south wall. The cabinet and coat stand sit in that gap.
    y_south = y_s + 0.95
    # North end reaches the cabinet that is glued to the north wall.
    y_north = north_back - 0.02 - 0.80 - 0.06
    length = y_north - y_south
    hinge_y = y_south + 0.64
    counter_bm = bmesh.new()

    def _turned_leg(lx, ly):
        for zc, rad, hh in (
            (0.08, 0.09, 0.14),
            (0.22, 0.05, 0.14),
            (0.42, 0.1, 0.22),
            (0.62, 0.046, 0.14),
            (0.78, 0.078, 0.16),
            (0.94, 0.055, 0.14),
        ):
            _cyl(counter_bm, lx, ly, zc, rad, hh)

    # Turned legs at both ends, on the customer side and the staff side.
    leg_x_e = cx + depth * 0.5 - 0.02
    leg_x_w = cx - depth * 0.5 + 0.08
    for ly in (y_south + 0.1, y_north - 0.1):
        _turned_leg(leg_x_e, ly)
        _turned_leg(leg_x_w, ly)
    # Leg in the open space under the south lid.
    _turned_leg(leg_x_e, (y_south + hinge_y) * 0.5)
    panel_y0, panel_y1 = hinge_y + 0.06, y_north - 0.06
    panel_top = top_z - 0.08
    panel_bot = 0.20
    panel_h = panel_top - panel_bot
    panel_z = (panel_top + panel_bot) * 0.5
    face_x = cx + depth * 0.5 + 0.012
    span = panel_y1 - panel_y0
    mid_y = (panel_y0 + panel_y1) * 0.5
    # Shaped plinth: foot, waist, and a moulded cap.
    _box(counter_bm, face_x - 0.01, mid_y, 0.045, 0.11, span + 0.08, 0.09)
    _box(counter_bm, face_x - 0.02, mid_y, 0.105, 0.085, span + 0.02, 0.04)
    _box(counter_bm, face_x - 0.012, mid_y, 0.145, 0.095, span + 0.05, 0.03)
    # Corner posts stand proud of the frame.
    for py in (panel_y0 - 0.01, panel_y1 + 0.01):
        _box(counter_bm, face_x + 0.012, py, (0.16 + panel_top) * 0.5, 0.09, 0.075, panel_top - 0.12)
        _box(counter_bm, face_x + 0.02, py, panel_top + 0.01, 0.10, 0.085, 0.04)
    # Substantial frame around a recessed panel.
    frame_x = face_x + 0.004
    _box(counter_bm, frame_x, mid_y, panel_top - 0.025, 0.055, span - 0.08, 0.05)
    _box(counter_bm, frame_x, mid_y, panel_bot + 0.025, 0.055, span - 0.08, 0.05)
    _box(counter_bm, frame_x, panel_y0 + 0.03, panel_z, 0.055, 0.05, panel_h - 0.04)
    _box(counter_bm, frame_x, panel_y1 - 0.03, panel_z, 0.055, 0.05, panel_h - 0.04)
    # Inner bead, then the panel set back so the recess catches light.
    _box(ibm, face_x - 0.028, mid_y, panel_z, 0.028, span - 0.18, panel_h - 0.12)
    _box(ibm, face_x - 0.012, mid_y, panel_top - 0.055, 0.016, span - 0.20, 0.018)
    _box(ibm, face_x - 0.012, mid_y, panel_bot + 0.055, 0.016, span - 0.20, 0.018)
    # Worn oak where hands and feet meet the paint.
    _box(counter_bm, face_x + 0.01, panel_y0 + 0.08, 0.07, 0.03, 0.06, 0.04)
    _box(counter_bm, face_x + 0.01, panel_y1 - 0.08, 0.07, 0.03, 0.06, 0.04)
    _box(counter_bm, cx + depth * 0.5 - 0.01, mid_y, top_z + 0.028, 0.03, span * 0.55, 0.012)
    # Fascia fills the slot between the side and the top.
    _box(counter_bm, face_x - 0.02, (hinge_y + y_north) * 0.5, top_z - 0.02, 0.04, y_north - hinge_y - 0.08, 0.07)
    _box(counter_bm, cx, (hinge_y + y_north) * 0.5, top_z - 0.04, depth - 0.14, y_north - hinge_y - 0.1, 0.04)
    # Layered oak top. The south leaf is the lid. Nothing is built under it.
    _box(counter_bm, cx, (y_south + hinge_y) * 0.5, top_z - 0.028, depth + 0.02, hinge_y - y_south + 0.01, 0.028)
    _box(counter_bm, cx, (hinge_y + y_north) * 0.5, top_z - 0.028, depth + 0.02, y_north - hinge_y + 0.01, 0.028)
    _box(counter_bm, cx, (y_south + hinge_y) * 0.5, top_z, depth - 0.02, hinge_y - y_south - 0.02, 0.042)
    _box(counter_bm, cx, (hinge_y + y_north) * 0.5, top_z, depth - 0.02, y_north - hinge_y - 0.02, 0.042)
    # Board joints across the closed leaf, and softened customer corners.
    joint_y = hinge_y + 0.18
    while joint_y < y_north - 0.16:
        _box(counter_bm, cx, joint_y, top_z + 0.022, depth - 0.08, 0.008, 0.006)
        joint_y += 0.28
    for y_c, y_span in (((y_south + hinge_y) * 0.5, hinge_y - y_south - 0.08), ((hinge_y + y_north) * 0.5, y_north - hinge_y - 0.1)):
        _box_rot(counter_bm, cx + depth * 0.5 - 0.012, y_c, top_z + 0.016, 0.018, y_span, 0.018, (0.0, 0.78, 0.0))
        _box_rot(counter_bm, cx + depth * 0.5 + 0.004, y_c, top_z - 0.01, 0.014, y_span, 0.014, (0.0, 0.78, 0.0))
    for hy in (hinge_y - 0.5, hinge_y - 0.06):
        _box(gbm, cx - depth * 0.28, hy, top_z + 0.02, 0.05, 0.045, 0.028)
    # Carved maker's emblem: a wand, a curling shaving, and a cartouche.
    # Raised enough that the entrance light catches the relief.
    gx = face_x + 0.006
    gy = mid_y
    _box(ibm, gx, gy, panel_z, 0.016, 0.52, 0.32)
    _box(ibm, gx + 0.008, gy, panel_z, 0.012, 0.46, 0.26)
    _box_rot(ibm, gx + 0.016, gy - 0.02, panel_z + 0.01, 0.018, 0.36, 0.024, (0.0, 0.0, 0.55))
    turns, n = 1.35, 22
    for i in range(n):
        t = i / (n - 1)
        ang = t * turns * math.tau
        r = 0.04 + 0.12 * t
        _box(ibm, gx + 0.018, gy + 0.1 + math.cos(ang) * r, panel_z - 0.02 + math.sin(ang) * r * 0.72, 0.016, 0.028, 0.028)
    _box(ibm, gx + 0.016, gy - 0.14, panel_z - 0.08, 0.014, 0.12, 0.02)
    _box(ibm, gx + 0.016, gy + 0.14, panel_z + 0.09, 0.014, 0.12, 0.02)

    def along_wall(x0, x1, y_back, depth, z_top, face, host=None):
        """A cabinet on a north or south wall. `face` is the direction it looks into the room."""
        bm = tbm if host is None else host
        yc = y_back + face * depth * 0.5
        yf = y_back + face * (depth - 0.02)
        _box(bm, (x0 + x1) * 0.5, y_back + face * 0.02, z_top * 0.5, x1 - x0, 0.04, z_top)
        _box(bm, x0, yc, z_top * 0.5, 0.045, depth, z_top)
        _box(bm, x1, yc, z_top * 0.5, 0.045, depth, z_top)
        _box(bm, (x0 + x1) * 0.5, yc, 0.06, x1 - x0 - 0.06, depth - 0.04, 0.08)
        _box(bm, (x0 + x1) * 0.5, yc, z_top - 0.03, x1 - x0 + 0.04, depth + 0.04, 0.06)
        return yc, yf

    def drawer_front(bm, cx, y_face, cz, w, h, outward):
        """Framed drawer front. `outward` is +1 toward +Y."""
        t = 0.024
        rail = 0.022
        y = y_face + outward * t * 0.5
        _box(bm, cx, y, cz + h * 0.5 - rail * 0.5, w, t, rail)
        _box(bm, cx, y, cz - h * 0.5 + rail * 0.5, w, t, rail)
        inner_h = h - rail * 2
        _box(bm, cx - w * 0.5 + rail * 0.5, y, cz, rail, t, inner_h)
        _box(bm, cx + w * 0.5 - rail * 0.5, y, cz, rail, t, inner_h)
        _box(bm, cx, y - outward * 0.008, cz, w - rail * 2.6, t * 0.4, inner_h - rail * 0.5)
        _box(gbm, cx, y + outward * (t * 0.55), cz, min(0.08, w * 0.28), 0.01, 0.014)

    def drawer_front_x(bm, x_face, cy, cz, d, h, outward):
        """Framed drawer front facing along X. `outward` +1 looks east."""
        t = 0.024
        rail = 0.022
        x = x_face + outward * t * 0.5
        _box(bm, x, cy, cz + h * 0.5 - rail * 0.5, t, d, rail)
        _box(bm, x, cy, cz - h * 0.5 + rail * 0.5, t, d, rail)
        inner_h = h - rail * 2
        _box(bm, x, cy - d * 0.5 + rail * 0.5, cz, t, rail, inner_h)
        _box(bm, x, cy + d * 0.5 - rail * 0.5, cz, t, rail, inner_h)
        _box(bm, x - outward * 0.008, cy, cz, t * 0.4, d - rail * 2.6, inner_h - rail * 0.5)
        _box(gbm, x + outward * (t * 0.55), cy, cz, 0.01, min(0.08, d * 0.28), 0.014)

    # North wall. Tall enough that the balcony deck sits on its cornice.
    # The front looks south, into the room, so it is not parallel to the counter.
    nx0, nx1 = gal_e - 1.48, gal_e - 0.82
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
        fill_along_x(nx0 + 0.08, nx1 - 0.08, nyf - 0.02, z + 0.016, -1.0, int(z * 10))
        z += 0.30
    # The tall north cabinet keeps its ledge. The lamp now sits on its own cabinet.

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
    print("LAMPS roof", round(hx, 3), round(-hy, 3), round(hz, 3))

    # Left drawer cabinet in the gap the counter leaves. Drawers face north,
    # into the room. The east end is framed so the entrance reads a solid chest,
    # distinct from the coat stand's pole and hooks.
    left_bm = bmesh.new()
    cab_w, cab_d, cab_h = 0.58, 0.52, 1.36
    sx1 = cx - depth * 0.5 - 0.04
    sx0 = sx1 - cab_w
    sy1 = y_south - 0.06
    sy0 = sy1 - cab_d
    scx, scy = (sx0 + sx1) * 0.5, (sy0 + sy1) * 0.5
    _box(left_bm, scx, scy, 0.05, cab_w + 0.06, cab_d + 0.06, 0.10)
    _box(left_bm, scx, scy, 0.12, cab_w + 0.02, cab_d + 0.02, 0.04)
    _box(left_bm, scx, sy0 + 0.02, cab_h * 0.5, cab_w - 0.02, 0.04, cab_h - 0.16)
    for sx in (sx0 + 0.028, sx1 - 0.028):
        _box(left_bm, sx, scy, cab_h * 0.5, 0.05, cab_d - 0.02, cab_h - 0.18)
        _box(left_bm, sx, scy, cab_h * 0.48, 0.018, cab_d - 0.16, cab_h - 0.42)
    # Framed east end, the face the entrance sees beside the coat stand.
    _box(left_bm, sx1 - 0.01, scy, cab_h * 0.5, 0.03, cab_d - 0.08, cab_h - 0.28)
    _box(left_bm, sx1 + 0.008, scy, cab_h * 0.52, 0.018, cab_d - 0.16, cab_h - 0.40)
    _box(left_bm, sx1 + 0.016, scy, cab_h * 0.52, 0.012, cab_d - 0.26, cab_h - 0.54)
    for ez in (0.34, 0.62, 0.90):
        _box(left_bm, sx1 + 0.02, scy, ez, 0.012, cab_d - 0.22, 0.018)
    # Shallow fitted drawers on the north face.
    drawer_h = 0.16
    for i, dz in enumerate((0.28, 0.48, 0.68, 0.88, 1.08)):
        drawer_front(left_bm, scx, sy1 - 0.01, dz, cab_w - 0.12, drawer_h, 1.0)
        _cyl(gbm, scx, sy1 + 0.02, dz, 0.012, 0.018, segments=10)
        _ball(gbm, scx, sy1 + 0.028, dz, 0.011)
    # Projecting top, thicker than the case.
    _box(left_bm, scx, scy, cab_h - 0.02, cab_w + 0.10, cab_d + 0.10, 0.05)
    _box(left_bm, scx, scy, cab_h + 0.02, cab_w + 0.06, cab_d + 0.06, 0.028)
    _box_rot(left_bm, scx, sy1 + 0.04, cab_h + 0.01, cab_w + 0.08, 0.016, 0.016, (0.7, 0.0, 0.0))

    # North cabinet glued to the wall, a bit wider, beside the shelves
    # that remain to its east. Both ends are cylinders. It stays below
    # the balcony, and the west end sits under the deck.
    lamp_bm = bmesh.new()
    ktop = top_z
    cab_top = deck_z - 0.24
    col_r = 0.40
    cab_back = north_back - 0.02
    col_y = cab_back - col_r
    col_x = cab_east - col_r
    west_x = gal_e - 0.78 + col_r
    wy0 = col_y - col_r
    wy1 = cab_back
    for end_x in (col_x, west_x):
        _cyl(lamp_bm, end_x, col_y, 0.05, col_r + 0.04, 0.1, segments=28)
        _cyl(lamp_bm, end_x, col_y, 0.12, col_r + 0.02, 0.04, segments=28)
        _cyl(lamp_bm, end_x, col_y, ktop * 0.48, col_r, ktop * 0.78, segments=28)
        _cyl(lamp_bm, end_x, col_y, ktop - 0.02, col_r + 0.03, 0.05, segments=28)
    neck_w = col_r * 1.45
    _box(lamp_bm, (west_x + col_x) * 0.5, col_y, 0.06, col_x - west_x + 0.08, neck_w + 0.08, 0.12)
    _box(lamp_bm, (west_x + col_x) * 0.5, col_y, ktop * 0.46, col_x - west_x, neck_w, ktop * 0.78)
    # Own top. The lamp sits on this slab, separate from the case above.
    _box(lamp_bm, (west_x + col_x) * 0.5, col_y, ktop, col_x - west_x + 0.06, neck_w + 0.10, 0.05)
    # Side panel on the east end, under the curved cheek.
    _box(lamp_bm, col_x + col_r - 0.02, col_y, ktop * 0.46, 0.03, col_r * 1.1, ktop * 0.7)
    # Back sits on the wall.
    _box(lamp_bm, (west_x + col_x) * 0.5, cab_back - 0.02, ktop * 0.46, col_x - west_x + col_r, 0.04, ktop * 0.84)
    for dz in (0.28, 0.52, 0.76):
        drawer_front_x(lamp_bm, col_x + col_r - 0.01, col_y, dz, 0.34, 0.18, 1.0)
        _ball(gbm, col_x + col_r + 0.02, col_y, dz, 0.012)
        drawer_front(lamp_bm, col_x, col_y - (col_r - 0.01), dz, 0.32, 0.18, -1.0)
        _ball(gbm, col_x, col_y - col_r - 0.02, dz, 0.012)
    for dz in (0.36, 0.64):
        drawer_front(lamp_bm, west_x, col_y - (col_r - 0.01), dz, 0.3, 0.18, -1.0)
        _ball(gbm, west_x, col_y - col_r - 0.02, dz, 0.011)
    def _arc_cheek(end_x, a0, a1, steps=18):
        """Thick curved cheek. Outer and inner arcs, closed at the ends."""
        r_out, r_in = col_r + 0.01, col_r - 0.045
        z0, z1 = ktop + 0.02, cab_top - 0.03
        outer, inner = [], []
        for i in range(steps + 1):
            ang = a0 + (a1 - a0) * i / steps
            outer.append((end_x + math.cos(ang) * r_out, col_y + math.sin(ang) * r_out))
            inner.append((end_x + math.cos(ang) * r_in, col_y + math.sin(ang) * r_in))
        def quad(p, q, r, s):
            vs = [lamp_bm.verts.new((p[0], p[1], z0)), lamp_bm.verts.new((q[0], q[1], z0)),
                  lamp_bm.verts.new((r[0], r[1], z1)), lamp_bm.verts.new((s[0], s[1], z1))]
            lamp_bm.faces.new((vs[0], vs[1], vs[2], vs[3]))
        for i in range(steps):
            quad(outer[i], outer[i + 1], outer[i + 1], outer[i])
            quad(inner[i + 1], inner[i], inner[i], inner[i + 1])
            # top and bottom caps
            for zz, flip in ((z1, False), (z0, True)):
                pts = (outer[i], outer[i + 1], inner[i + 1], inner[i])
                if flip:
                    pts = tuple(reversed(pts))
                vs = [lamp_bm.verts.new((p[0], p[1], zz)) for p in pts]
                lamp_bm.faces.new(vs)
        for end in (0, steps):
            pts = (outer[end], inner[end])
            vs = [
                lamp_bm.verts.new((pts[0][0], pts[0][1], z0)),
                lamp_bm.verts.new((pts[1][0], pts[1][1], z0)),
                lamp_bm.verts.new((pts[1][0], pts[1][1], z1)),
                lamp_bm.verts.new((pts[0][0], pts[0][1], z1)),
            ]
            lamp_bm.faces.new(vs)

    # Framed bookcase above the drawer case. Shelves stay inside the cheeks.
    _arc_cheek(col_x, -1.15, 1.45)
    _arc_cheek(west_x, 1.7, 4.3)
    _box(lamp_bm, (west_x + col_x) * 0.5, wy1 - 0.02, (ktop + cab_top) * 0.5, col_x - west_x + 0.1, 0.036, cab_top - ktop - 0.04)
    shelf_back = wy1 - 0.05
    shelf_front = col_y - 0.02
    shelf_y = (shelf_back + shelf_front) * 0.5
    shelf_d = shelf_back - shelf_front
    _box(lamp_bm, (west_x + col_x) * 0.5, col_y, cab_top - 0.015, col_x - west_x + col_r * 1.7, col_r * 1.7, 0.04)
    _box(lamp_bm, (west_x + col_x) * 0.5, shelf_front, cab_top - 0.06, col_x - west_x, 0.03, 0.05)
    z = ktop + 0.34
    while z < cab_top - 0.14:
        _box(lamp_bm, (west_x + col_x) * 0.5, shelf_y, z, col_x - west_x - 0.22, shelf_d - 0.04, 0.024)
        _box(lamp_bm, (west_x + col_x) * 0.5, shelf_front + 0.01, z + 0.02, col_x - west_x - 0.08, 0.018, 0.03)
        painted_box(cbm, ccol, west_x + 0.32, shelf_y, z + 0.055, 0.2, 0.16, 0.07, (0.46, 0.3, 0.16))
        painted_box(cbm, ccol, (west_x + col_x) * 0.5 + 0.1, shelf_y + 0.02, z + 0.048, 0.16, 0.14, 0.06, (0.36, 0.22, 0.12))
        z += 0.3
    for i, ox in enumerate((0.0, 0.045, 0.09)):
        painted_box(cbm, ccol, col_x - 0.28 + ox, shelf_y, ktop + 0.5, 0.03, 0.12, 0.26, (0.28, 0.16, 0.1) if i != 1 else (0.4, 0.22, 0.12))
    _box(gbm, col_x - 0.08, shelf_y, ktop + 0.68, 0.045, 0.045, 0.018)
    _ball(gbm, col_x - 0.08, shelf_y, ktop + 0.76, 0.065)

    # Working surface. Papers and an open case sit to the south; the middle stays clear.
    tz = top_z + 0.04
    painted_box(cbm, ccol, cx - 0.08, hinge_y + 0.4, tz, 0.28, 0.2, 0.025, (0.55, 0.46, 0.32))
    painted_box(cbm, ccol, cx + 0.16, hinge_y + 0.55, tz + 0.004, 0.1, 0.07, 0.004, (0.72, 0.66, 0.5))
    painted_box(cbm, ccol, cx + 0.05, hinge_y + 0.7, tz + 0.004, 0.08, 0.05, 0.004, (0.68, 0.6, 0.44))
    stock_box(cx - 0.22, hinge_y + 0.85, tz + 0.02, 0.26, 0.1, 0.035, 1, (0, -1, 0))
    _box(tbm, cx - 0.22, hinge_y + 0.85, tz + 0.045, 0.18, 0.012, 0.012)
    _box(gbm, cx + 0.22, hinge_y + 0.32, tz + 0.03, 0.04, 0.04, 0.05)
    _box(tbm, cx + 0.28, hinge_y + 0.3, tz + 0.02, 0.012, 0.09, 0.012)
    # Desk lamp on the drawer-cabinet top, toward the room so the base and
    # shade clear the foreground post. A ledger sits beside it.
    dx = col_x - 0.06
    dy = col_y - col_r + 0.16
    dz = ktop + 0.28
    _box(gbm, dx, dy, ktop + 0.04, 0.12, 0.12, 0.02)
    _cyl(gbm, dx, dy, ktop + 0.14, 0.014, 0.18, segments=10)
    _box(gbm, dx, dy, ktop + 0.24, 0.02, 0.02, 0.04)
    painted_box(cbm, ccol, dx - 0.18, dy + 0.02, ktop + 0.03, 0.16, 0.11, 0.02, (0.52, 0.44, 0.3))
    # Stool on the customer side, south of the approach.
    stool_x, stool_y = cx + depth * 0.5 + 1.2, -15.63
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        _box(tbm, stool_x + sx * 0.1, stool_y + sy * 0.1, 0.22, 0.035, 0.035, 0.4)
    _box(tbm, stool_x, stool_y, 0.45, 0.32, 0.32, 0.04)
    # Coat stand on the customer side of the counter, at the south end.
    # Stand east of the counter's south end, clear of the door swing.
    # Cloth hangs on the counter side so the cabinet's framed end stays visible.
    coat_x, coat_y = cx + depth * 0.5 + 0.70, y_south + 0.78
    _cyl(tbm, coat_x, coat_y, 0.04, 0.16, 0.06, segments=16)
    _cyl(tbm, coat_x, coat_y, 0.82, 0.028, 1.52, segments=12)
    _cyl(tbm, coat_x, coat_y, 1.62, 0.045, 0.05, segments=12)
    for ang in (-0.9, -0.2, 0.6, 1.5, 2.4):
        hx = coat_x + math.cos(ang) * 0.11
        hy = coat_y + math.sin(ang) * 0.11
        _box_rot(tbm, hx, hy, 1.52, 0.16, 0.018, 0.018, (0.0, 0.35, ang))
        _ball(gbm, coat_x + math.cos(ang) * 0.2, coat_y + math.sin(ang) * 0.2, 1.5, 0.016)
    painted_box(cbm, ccol, coat_x + 0.04, coat_y + 0.16, 1.02, 0.1, 0.22, 0.78, (0.42, 0.26, 0.16))
    painted_box(cbm, ccol, coat_x - 0.03, coat_y + 0.26, 0.96, 0.09, 0.18, 0.7, (0.28, 0.32, 0.4))
    # Cases stacked on the floor in the gap the counter leaves at the south wall.
    painted_box(cbm, ccol, sx1 + 0.18, sy0 + 0.16, 0.07, 0.24, 0.18, 0.1, (0.4, 0.24, 0.13))
    painted_box(cbm, ccol, sx1 + 0.16, sy0 + 0.18, 0.17, 0.2, 0.16, 0.08, (0.32, 0.18, 0.1))
    # Birdcage hung from a beam, south of the well.
    cage_x, cage_y, cage_z = -2.15, y_s + 0.85, 3.55
    link = 4.7
    while link > cage_z + 0.28:
        _box(gbm, cage_x, cage_y, link, 0.012, 0.012, 0.05)
        link -= 0.08
    _box(gbm, cage_x, cage_y, cage_z + 0.22, 0.16, 0.16, 0.02)
    _box(gbm, cage_x, cage_y, cage_z - 0.2, 0.14, 0.14, 0.015)
    for i in range(8):
        ang = i * math.pi / 4.0
        _box(gbm, cage_x + math.cos(ang) * 0.08, cage_y + math.sin(ang) * 0.08, cage_z, 0.008, 0.008, 0.4)
    for rad in (0.045, 0.03):
        _box(gbm, dx + 0.14, dy + 0.06, ktop + 0.05, rad, 0.006, rad)
        _box(gbm, dx + 0.14, dy + 0.06, ktop + 0.05, 0.006, rad, rad)
    aisle = (cx - depth * 0.5) - fx1
    behind = fx0 - face
    print(
        "CLEAR aisle", round(aisle, 2),
        "behind", round(behind, 2),
        "stock", round(fx0, 2), round(fx1, 2), round(-fy0, 2), round(-fy1, 2),
        "lampcab", round((west_x + col_x) * 0.5, 2), round(-(wy0 + wy1) * 0.5, 2),
        "lamp", round(dx, 2), round(-dy, 2), round(dz, 2),
    )
    # Rug where a customer stands, east of the counter.
    rug_x, rug_y = cx + depth * 0.5 + 0.7, cy
    for ix in range(6):
        for iy in range(8):
            border = ix in (0, 5) or iy in (0, 7)
            col = (0.28, 0.22, 0.16) if border else ((0.36, 0.30, 0.22) if (ix + iy) % 2 == 0 else (0.24, 0.20, 0.16))
            painted_box(cbm, ccol, rug_x - 0.5 + ix * 0.18, rug_y - 0.7 + iy * 0.18, 0.088, 0.17, 0.17, 0.008, col)
    # Portraits on the west wall, beside and above the rear door.
    door_y = wdoor[0]
    door_half = wdoor[1]
    art_bm = bmesh.new()
    art_uv = art_bm.loops.layers.uv.new("UVMap")

    def canvas(x, y, z, sy, sz, u0, u1):
        geom = bmesh.ops.create_cube(art_bm, size=1.0)
        for vert in geom["verts"]:
            vert.co.x = vert.co.x * 0.015 + x
            vert.co.y = vert.co.y * sy + y
            vert.co.z = vert.co.z * sz + z
        faces = {face for vert in geom["verts"] for face in vert.link_faces}
        for face in faces:
            for loop in face.loops:
                if face.normal.x > 0.5:
                    py = (loop.vert.co.y - (y - sy * 0.5)) / sy
                    pz = (loop.vert.co.z - (z - sz * 0.5)) / sz
                    loop[art_uv].uv = (u0 + (u1 - u0) * py, 0.04 + 0.92 * pz)
                else:
                    loop[art_uv].uv = (0.01, 0.01)
        _box(tbm, x - 0.01, y, z, 0.03, sy + 0.06, 0.035)
        _box(tbm, x - 0.01, y, z, 0.03, 0.035, sz + 0.06)

    canvas(x_w + 0.07, door_y - door_half - 0.42, 1.5, 0.42, 0.56, 0.0, 0.5)
    canvas(x_w + 0.07, door_y, wdoor[2] + wdoor[3] * 0.5 + 0.38, 0.62, 0.4, 0.5, 1.0)
    # A few threads in the upper south-west corner.
    for i, ang in enumerate((0.2, 0.9, 1.6)):
        _box(tbm, x_w + 0.35, y_s + 0.4, z1 - 0.18 - i * 0.02, 0.004, 0.35, 0.004)
        _box_rot(tbm, x_w + 0.4, y_s + 0.45, z1 - 0.22, 0.004, 0.28, 0.004, (0.0, ang, 0.4))
    print(
        "DRESS desk", round(dx, 3), round(-dy, 3), round(dz, 3),
        "stool", round(stool_x, 3), round(-stool_y, 3),
        "coat", round(coat_x, 3), round(-coat_y, 3),
        "stock", stock_n[0],
    )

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

    joinery_m = timber_m.copy()
    joinery_m.name = "bay_ollivanders_joinery"
    joinery_bsdf = next(node for node in joinery_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    for link in list(joinery_m.node_tree.links):
        if link.to_node == joinery_bsdf and link.to_socket.name == "Base Color":
            joinery_m.node_tree.links.remove(link)
    # Dark walnut with grain, not the grey exterior boards and not a flat colour.
    walnut_path = os.path.join(os.path.dirname(__file__), "..", "public", "textures", "ollivanders", "furniture_diff.jpg")
    walnut_img = bpy.data.images.load(walnut_path, check_existing=True)
    walnut_tex = joinery_m.node_tree.nodes.new("ShaderNodeTexImage")
    walnut_tex.image = walnut_img
    walnut_tex.extension = "REPEAT"
    walnut_bright = joinery_m.node_tree.nodes.new("ShaderNodeBrightContrast")
    walnut_bright.inputs["Bright"].default_value = -0.08
    walnut_bright.inputs["Contrast"].default_value = 0.12
    joinery_m.node_tree.links.new(walnut_tex.outputs["Color"], walnut_bright.inputs["Color"])
    joinery_m.node_tree.links.new(walnut_bright.outputs["Color"], joinery_bsdf.inputs["Base Color"])
    joinery_bsdf.inputs["Roughness"].default_value = 0.68
    nor_path = os.path.join(os.path.dirname(__file__), "..", "public", "textures", "ollivanders", "furniture_nor.png")
    nor_img = bpy.data.images.load(nor_path, check_existing=True)
    nor_img.colorspace_settings.name = "Non-Color"
    nor_tex = joinery_m.node_tree.nodes.new("ShaderNodeTexImage")
    nor_tex.image = nor_img
    nor_tex.extension = "REPEAT"
    nor_node = joinery_m.node_tree.nodes.new("ShaderNodeNormalMap")
    nor_node.inputs["Strength"].default_value = 0.45
    joinery_m.node_tree.links.new(nor_tex.outputs["Color"], nor_node.inputs["Color"])
    joinery_m.node_tree.links.new(nor_node.outputs["Normal"], joinery_bsdf.inputs["Normal"])
    structure = _obj_from_bm("bay_ollivanders__joinery", tbm, joinery_m)
    _uv_boards(structure)

    def _furn(name, bm):
        ob = _obj_from_bm(name, bm, joinery_m)
        _uv_boards(ob)
        _mark(ob, 1.0)
        return ob

    furn_stock = _furn("bay_ollivanders__furn_stock", stock_bm)
    furn_counter = _furn("bay_ollivanders__furn_counter", counter_bm)
    furn_left = _furn("bay_ollivanders__furn_cabinet_left", left_bm)
    furn_lamp = _furn("bay_ollivanders__furn_cabinet_lamp", lamp_bm)
    bbm.faces.ensure_lookup_table()
    boxes = _obj_from_bm("olli_in_boxes", bbm, timber_m) if len(bbm.faces) else None
    if boxes is None:
        bbm.free()
    ink = _obj_from_bm("olli_in_ink", ibm, ink_m)
    _uv_boards(ink)
    ink_bsdf = next(node for node in ink_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    ink_path = os.path.join(os.path.dirname(__file__), "..", "public", "textures", "ollivanders", "ink_diff.jpg")
    ink_img = bpy.data.images.load(ink_path, check_existing=True)
    ink_tex = ink_m.node_tree.nodes.new("ShaderNodeTexImage")
    ink_tex.image = ink_img
    ink_tex.extension = "REPEAT"
    for link in list(ink_m.node_tree.links):
        if link.to_node == ink_bsdf and link.to_socket.name == "Base Color":
            ink_m.node_tree.links.remove(link)
    ink_m.node_tree.links.new(ink_tex.outputs["Color"], ink_bsdf.inputs["Base Color"])
    ink_bsdf.inputs["Roughness"].default_value = 0.62
    brass_m = gold_m.copy()
    brass_m.name = "bay_ollivanders_brass"
    brass_bsdf = next(node for node in brass_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    brass_bsdf.inputs["Base Color"].default_value = (0.38, 0.28, 0.14, 1.0)
    brass_bsdf.inputs["Roughness"].default_value = 0.48
    brass_bsdf.inputs["Metallic"].default_value = 0.72
    if "Emission Strength" in brass_bsdf.inputs:
        brass_bsdf.inputs["Emission Strength"].default_value = 0.0
    gilt = _obj_from_bm("olli_in_gilt", gbm, brass_m)
    stock_m = bpy.data.materials.get("bay_ollivanders_stock") or bpy.data.materials.new("bay_ollivanders_stock")
    stock_m.use_nodes = True
    stock_bsdf = next(node for node in stock_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    stock_bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    stock_bsdf.inputs["Roughness"].default_value = 0.72
    stock_bsdf.inputs["Emission Strength"].default_value = 0.0
    stock_color = stock_m.node_tree.nodes.new("ShaderNodeVertexColor")
    stock_color.layer_name = "Color"
    stock_m.node_tree.links.new(stock_color.outputs["Color"], stock_bsdf.inputs["Base Color"])
    cloth_m = bpy.data.materials.get("bay_ollivanders_cloth") or bpy.data.materials.new("bay_ollivanders_cloth")
    cloth_m.use_nodes = True
    cloth_bsdf = next(node for node in cloth_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    cloth_bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    cloth_bsdf.inputs["Roughness"].default_value = 0.9
    cloth_color = cloth_m.node_tree.nodes.new("ShaderNodeVertexColor")
    cloth_color.layer_name = "Color"
    cloth_m.node_tree.links.new(cloth_color.outputs["Color"], cloth_bsdf.inputs["Base Color"])
    stock = _obj_from_bm("bay_ollivanders__stock", sbm, stock_m, keep_color=True)
    cloth = _obj_from_bm("bay_ollivanders__cloth", cbm, cloth_m, keep_color=True)
    art_m = bpy.data.materials.get("bay_ollivanders_art") or bpy.data.materials.new("bay_ollivanders_art")
    art_m.use_nodes = True
    art_bsdf = next(node for node in art_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    art_bsdf.inputs["Roughness"].default_value = 0.8
    atlas = bpy.data.images.load(os.path.join(os.path.dirname(__file__), "sources", "ollivanders_atlas.png"), check_existing=True)
    tex = art_m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = atlas
    art_m.node_tree.links.new(tex.outputs["Color"], art_bsdf.inputs["Base Color"])
    art = _obj_from_bm("bay_ollivanders__art", art_bm, art_m)
    bulb_m = _bulb_mat()
    roof_bm = bmesh.new()
    desk_bm = bmesh.new()
    shade_bm = bmesh.new()
    _ball(roof_bm, hx, hy, hz, 0.085)
    _ball(desk_bm, dx, dy, dz + 0.02, 0.012)
    shade_geom = bmesh.ops.create_cone(shade_bm, cap_ends=True, segments=16, radius1=0.105, radius2=0.048, depth=0.12)
    for vert in shade_geom["verts"]:
        vert.co.x += dx
        vert.co.y += dy
        vert.co.z += dz + 0.01
    shade_m = bpy.data.materials.get("bay_ollivanders_shade") or bpy.data.materials.new("bay_ollivanders_shade")
    shade_m.use_nodes = True
    if hasattr(shade_m, "blend_method"):
        shade_m.blend_method = "BLEND"
    shade_bsdf = next(node for node in shade_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    shade_bsdf.inputs["Base Color"].default_value = (0.82, 0.52, 0.24, 1.0)
    shade_bsdf.inputs["Roughness"].default_value = 0.42
    shade_bsdf.inputs["Alpha"].default_value = 0.9
    shade_bsdf.inputs["Emission Color"].default_value = (1.0, 0.55, 0.22, 1.0)
    shade_bsdf.inputs["Emission Strength"].default_value = 0.18
    if "Transmission Weight" in shade_bsdf.inputs:
        shade_bsdf.inputs["Transmission Weight"].default_value = 0.35
    lamp_roof = _obj_from_bm("bay_ollivanders__lamp_roof", roof_bm, bulb_m)
    lamp_desk = _obj_from_bm("bay_ollivanders__lamp_desk", desk_bm, bulb_m)
    shade = _obj_from_bm("bay_ollivanders__shade", shade_bm, shade_m)
    _mark(structure, 1.0)
    if boxes is not None:
        _mark(boxes, 2.0)
    _wear_floor(wood)
    print(
        "interior lining",
        len(sage.data.polygons),
        "joinery",
        len(structure.data.polygons),
        "stock",
        len(stock.data.polygons),
    )
    return (
        sage, wood, [boxes], None, ink, gilt, lamp_roof, lamp_desk, shade,
        structure, stock, cloth, art, furn_stock, furn_counter, furn_left, furn_lamp,
    )
