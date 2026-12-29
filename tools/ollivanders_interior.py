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
import random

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


def _promote_color(ob):
    """Keep the authored Color layer as the export colour.

    Blender 5 can write a blank white COLOR_0 and park the real colours in
    COLOR_1. The game only multiplies COLOR_0, so the cases read as plain white.
    """
    me = ob.data
    colors = me.color_attributes
    if "Color" not in colors:
        return
    colors.active_color = colors["Color"]
    try:
        colors.active_color_index = colors.find("Color")
    except Exception:
        pass
    try:
        colors.render_color_index = colors.find("Color")
    except Exception:
        pass
    for attr in list(colors):
        if attr.name != "Color":
            colors.remove(attr)
    me.update()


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
    else:
        _promote_color(ob)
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


def _disc_y(bm, x, y, z, radius, thick, segments=18):
    """A disc whose face looks along Y."""
    geom = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segments, radius1=radius, radius2=radius, depth=thick
    )
    for vert in geom["verts"]:
        vx, vy, vz = vert.co.x, vert.co.z, -vert.co.y
        vert.co.x = vx + x
        vert.co.y = vy + y
        vert.co.z = vz + z


def _bead_arc(bm, cx, cy, cz, radius, bead, a0, a1, steps=16, sides=8):
    """Round trim swept along an arc in plan. Both ends stay open for a fitted cap."""
    rings = []
    for i in range(steps + 1):
        ang = a0 + (a1 - a0) * i / steps
        ox = cx + math.cos(ang) * radius
        oy = cy + math.sin(ang) * radius
        ring = []
        for s in range(sides):
            t = s * math.tau / sides
            # Cross-section: radial offset and height.
            radial = math.cos(t) * bead
            hz = math.sin(t) * bead
            ring.append(bm.verts.new((
                ox + math.cos(ang) * radial,
                oy + math.sin(ang) * radial,
                cz + hz,
            )))
        rings.append(ring)
    for i in range(steps):
        for s in range(sides):
            s2 = (s + 1) % sides
            bm.faces.new((rings[i][s], rings[i][s2], rings[i + 1][s2], rings[i + 1][s]))
    return rings[0], rings[-1]


def _bulb_mat():
    mat = bpy.data.materials.get("bay_ollivanders_bulb") or bpy.data.materials.new("bay_ollivanders_bulb")
    mat.use_nodes = True
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.78, 0.45, 1.0)
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.74, 0.38, 1.0)
    bsdf.inputs["Emission Strength"].default_value = 0.35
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
    """Grain follows the length of each rail, board face, and moulding.

    The walnut map's fibres run up the image, so the long direction is V.
    A short cut face gets end grain instead of face grain.
    """
    me = ob.data
    if not me.polygons:
        return
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    along, across = 0.78, 0.36
    for face in bm.faces:
        coords = [loop.vert.co for loop in face.loops]
        spans = [
            max(p[i] for p in coords) - min(p[i] for p in coords)
            for i in range(3)
        ]
        normal = face.normal
        axis = max(range(3), key=lambda i: abs(normal[i]))
        plane = [i for i in range(3) if i != axis]
        long_i = plane[0] if spans[plane[0]] >= spans[plane[1]] else plane[1]
        short_i = plane[1] if long_i == plane[0] else plane[0]
        end_grain = spans[long_i] < 0.55 and spans[short_i] < 0.10
        for loop in face.loops:
            p = loop.vert.co
            if end_grain:
                # End grain: both axes stay across the cut, at a tighter scale.
                u = p[short_i] / 0.08
                v = p[long_i] / 0.08
            else:
                v = p[long_i] / along
                u = p[short_i] / across
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()
    me.update()


def _wear_edges(ob, amount=0.14):
    """Darken sharp timber edges. Sheltered faces stay at the full grain."""
    me = ob.data
    if not me.polygons:
        return
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    bm.verts.ensure_lookup_table()
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    sharp = set()
    for edge in bm.edges:
        if len(edge.link_faces) != 2:
            sharp.add(edge.verts[0].index)
            sharp.add(edge.verts[1].index)
            continue
        if edge.calc_face_angle(0.0) > math.radians(42):
            sharp.add(edge.verts[0].index)
            sharp.add(edge.verts[1].index)
    # Every board is its own piece of timber: oak pale, walnut dark, most of it
    # somewhere between, a little warmer or greyer from one board to the next.
    tint = {}
    for vert in bm.verts:
        if vert.index in tint:
            continue
        stack = [vert]
        tint[vert.index] = None
        island = []
        while stack:
            cur = stack.pop()
            island.append(cur)
            for edge in cur.link_edges:
                other = edge.other_vert(cur)
                if other.index not in tint:
                    tint[other.index] = None
                    stack.append(other)
        cx = sum(v.co.x for v in island) / len(island)
        cy = sum(v.co.y for v in island) / len(island)
        cz = sum(v.co.z for v in island) / len(island)
        rnd = random.Random(int(cx * 991) * 7919 + int(cy * 613) * 104729 + int(cz * 389))
        kind = rnd.random()
        if kind < 0.14:
            value = rnd.uniform(0.95, 1.0)
        elif kind < 0.28:
            value = rnd.uniform(0.64, 0.76)
        else:
            value = rnd.uniform(0.78, 0.93)
        warm = rnd.uniform(-1.0, 1.0)
        rgb = (min(1.0, value * (1.0 + 0.035 * warm)), value, value * (1.0 - 0.07 * warm))
        for v in island:
            tint[v.index] = rgb
    for face in bm.faces:
        for loop in face.loops:
            shade = 1.0 - amount if loop.vert.index in sharp else 1.0
            r, g, b = tint[loop.vert.index]
            loop[layer] = (r * shade, g * shade, b * shade, 1.0)
    bm.to_mesh(me)
    bm.free()
    me.update()


# Portrait cells in the atlas, as (u0, u1, v0, v1) over its three portrait columns.
CELL_ELDER = (0.02, 0.32, 0.08, 0.92)
CELL_LADY = (0.35, 0.49, 0.52, 0.98)
CELL_MAKER = (0.51, 0.65, 0.52, 0.98)
CELL_WITCH = (0.68, 0.98, 0.52, 0.98)
CELL_CLERK = (0.68, 0.98, 0.02, 0.48)
CELL_WITCH_TALL = (0.735, 0.925, 0.52, 0.98)
CELL_CLERK_TALL = (0.735, 0.925, 0.02, 0.48)


def _wear_floor(ob):
    """Walked boards: pale and dry in the lanes, a little darker toward the walls.

    The game tints this mesh with a light board colour. The attic slab and the
    balcony deck share the mesh, so their vertex colour keeps them dark.
    """
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    # The ground slab is one quad. Cut it up so the wear can vary across it.
    tops = [
        face for face in bm.faces
        if face.normal.z > 0.6 and face.calc_area() > 8.0 and all(vert.co.z < 0.2 for vert in face.verts)
    ]
    edges = list({edge for face in tops for edge in face.edges})
    if edges:
        bmesh.ops.subdivide_edges(bm, edges=edges, cuts=17, use_grid_fill=True)
    for face in bm.faces:
        for loop in face.loops:
            p = loop.vert.co
            if p.z > 0.2:
                loop[layer] = (0.31, 0.21, 0.14, 1.0)
                continue
            edge = max(0.0, (abs(p.y + 14.5) - 1.3) / 1.3)
            wall = max(0.0, (abs(p.x + 4.5) - 2.6) / 1.9)
            patch = 0.5 + 0.5 * math.sin(p.x * 2.3 + 0.7) * math.sin(p.y * 2.9 + 0.3)
            v = 1.0 - min(0.34, edge * 0.20 + wall * 0.16) - 0.07 * patch
            loop[layer] = (v, v * 0.97, v * 0.92, 1.0)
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

        def fill(vals):
            """Small cells. The shell leans and twists with height, and a wall
            drawn as a few large quads cuts straight through the stone."""
            vals = uniq(vals)
            out = [vals[0]]
            for val in vals[1:]:
                gap = val - out[-1]
                parts = max(1, int(math.ceil(gap / 0.45)))
                start = out[-1]
                for k in range(1, parts):
                    out.append(start + gap * k / parts)
                out.append(val)
            return out

        us, vs = fill(us), fill(vs)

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
    # The ground cross wall starts here. South of it the rear-door bay is open.
    open_n = y0w + (y1w - y0w) * 0.42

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
    # Boards meet the walls and stop behind the front beam, where a nosing
    # finishes the edge. Joints stay tight so the underside reads as a deck.
    dbm = bmesh.new()
    board = 0.15
    beam_inner = gal_e - 0.16
    # The gallery limits sit short of the wall planes. Carry the boards to
    # those walls, stopping a centimetre clear of the lining.
    deck_s = y0w - 0.36
    # The rear-door wall has to stay open to the shop floor. A deck and rail
    # across that bay hide the tapestry and the trimmed panel above the door.
    deck_s = max(deck_s, wdoor[0] + wdoor[1] + 1.20)
    # The balcony cross wall stops with the deck, so the bay above the rear
    # door is full height and the framed chart reads from the shop floor.
    up_s = deck_s - 0.07
    deck_n = y1w + 0.48
    deck_w = w_face - 0.18
    yb = deck_s
    while yb < deck_n:
        yb1 = min(yb + board, deck_n)
        # Boards run to the west face of the rail base, behind the front beam.
        spans = [(wall_x + wall_t * 0.5, gal_e - 0.125)]
        west_wall = wall_x - wall_t * 0.5
        if yb1 < chim_s - 0.04 or yb > chim_n + 0.04:
            spans.append((deck_w, west_wall))
        else:
            # Keep the boards on both sides of the chimney. A short strip still counts.
            spans.append((deck_w, chim[0] - chim[2] * 0.5 - 0.04))
            spans.append((chim_e + 0.04, west_wall))
        for x0b, x1b in spans:
            if x1b - x0b < 0.08:
                continue
            _box(
                dbm,
                (x0b + x1b) * 0.5,
                (yb + yb1) * 0.5,
                deck_z - 0.016,
                x1b - x0b,
                yb1 - yb,
                0.032,
            )
        yb = yb1
    # Finished edge behind the front beam, flush with the board tops.
    _box(
        dbm,
        gal_e - 0.118,
        (deck_s + deck_n) * 0.5,
        deck_z - 0.012,
        0.028,
        deck_n - deck_s - 0.02,
        0.036,
    )
    print(
        "DECK",
        round(deck_w, 3),
        round(beam_inner, 3),
        round(-deck_n, 3),
        round(-deck_s, 3),
        round(deck_z, 3),
        flush=True,
    )
    deck = _obj_from_bm("olli_in_deck", dbm, wood_m)
    wood = _join([floor, bow_fan, attic, deck], "bay_ollivanders__wood", wood_m)
    _uv_floor(wood)

    tbm = bmesh.new()
    bbm = bmesh.new()
    sbm = bmesh.new()
    cbm = bmesh.new()
    scol = sbm.loops.layers.color.new("Color")
    suv = sbm.loops.layers.uv.new("UVMap")
    ccol = cbm.loops.layers.color.new("Color")
    tones = (
        (0.38, 0.24, 0.13),  # dusty tobacco
        (0.32, 0.13, 0.10),  # faded oxblood
        (0.22, 0.26, 0.13),  # dusty olive
        (0.24, 0.16, 0.10),  # soot / tobacco brown
        (0.26, 0.14, 0.20),  # muted plum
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

    def painted_box(bm, layer, cx, cy, cz, sx, sy, sz, rgb, label=None, pale=None, thin=False):
        floor = 0.001 if thin else None
        if floor is None and (sx < 0.015 or sy < 0.015 or sz < 0.01):
            return
        if thin and (sx < 0.001 or sy < 0.001 or sz < 0.001):
            return
        geom = bmesh.ops.create_cube(bm, size=1.0)
        for vert in geom["verts"]:
            vert.co.x = vert.co.x * sx + cx
            vert.co.y = vert.co.y * sy + cy
            vert.co.z = vert.co.z * sz + cz
        faces = {face for vert in geom["verts"] for face in vert.link_faces}
        want = None if label is None else mathutils.Vector(label)
        light = pale or tuple(min(1.0, c * 0.72 + 0.08) for c in rgb)
        uv_layer = bm.loops.layers.uv.get("UVMap")
        for face in faces:
            col = rgb
            if want is not None and face.normal.dot(want) > 0.65:
                col = light
            elif face.normal.z > 0.85:
                col = tuple(c * 0.86 for c in rgb)
            for loop in face.loops:
                loop[layer] = (*col, 1.0)
                if uv_layer is not None:
                    # Dusty case wood, grain running with the long side.
                    px, py = loop.vert.co.x, loop.vert.co.y
                    loop[uv_layer].uv = (
                        0.08 + ((px * 2.2 + py * 0.6) % 0.84),
                        0.05 + ((loop.vert.co.z * 3.2 + py * 0.4) % 0.20),
                    )

    def painted_box_yaw(bm, layer, cx, cy, cz, sx, sy, sz, rgb, yaw):
        if sx < 0.015 or sy < 0.015 or sz < 0.01:
            return
        geom = bmesh.ops.create_cube(bm, size=1.0)
        rot = mathutils.Euler((0.0, 0.0, yaw), "XYZ").to_matrix()
        for vert in geom["verts"]:
            vert.co.x *= sx
            vert.co.y *= sy
            vert.co.z *= sz
            vert.co = rot @ vert.co
            vert.co.x += cx
            vert.co.y += cy
            vert.co.z += cz
        faces = {loop_face for vert in geom["verts"] for loop_face in vert.link_faces}
        for loop_face in faces:
            col = rgb if loop_face.normal.z < 0.85 else tuple(c * 0.86 for c in rgb)
            for loop in loop_face.loops:
                loop[layer] = (*col, 1.0)

    def _case_part(cx, cy, cz, sx, sy, sz, rgb, yaw, label_axis, label_sign, label_uv):
        sbm.faces.ensure_lookup_table()
        face_start = len(sbm.faces)
        geom = bmesh.ops.create_cube(sbm, size=1.0)
        rot = mathutils.Euler((0.0, 0.0, yaw), "XYZ").to_matrix()
        for vert in geom["verts"]:
            vert.co.x *= sx
            vert.co.y *= sy
            vert.co.z *= sz
            vert.co = rot @ vert.co
            vert.co.x += cx
            vert.co.y += cy
            vert.co.z += cz
        edges = {edge for vert in geom["verts"] for edge in vert.link_edges}
        bmesh.ops.bevel(sbm, geom=list(edges), offset=min(0.004, sx * 0.08, sy * 0.08, sz * 0.12), segments=1, affect="EDGES")
        sbm.faces.ensure_lookup_table()
        # Bevel replaces the cube faces. Paint only faces that belong to this part.
        for loop_face in sbm.faces:
            centre = loop_face.calc_center_median()
            if abs(centre.x - cx) > sx * 0.62 or abs(centre.y - cy) > sy * 0.62 or abs(centre.z - cz) > sz * 0.62:
                continue
            normal = loop_face.normal
            labelled = False
            if label_axis == "x" and normal.x * label_sign > 0.7:
                labelled = True
            elif label_axis == "y" and normal.y * label_sign > 0.7:
                labelled = True
            # Ends stay the case stain. A smaller parchment card carries the label,
            # so a wall of cases reads as worn wood rather than blank paper.
            if labelled:
                col = tuple(min(1.0, c * 0.96) for c in rgb)
            elif normal.z > 0.75:
                # Dust greys the lid without bleaching it into a pale box.
                dust = (0.28, 0.23, 0.16)
                col = tuple(c * 0.52 + d * 0.28 for c, d in zip(rgb, dust))
            elif abs(normal.z) < 0.35:
                # Worn, darker edges.
                col = tuple(c * 0.62 for c in rgb)
            else:
                col = rgb
            for loop in loop_face.loops:
                loop[scol] = (*col, 1.0)
                # Wood band sits under the labels. Grain follows the long side.
                px, py, pz = loop.vert.co.x, loop.vert.co.y, loop.vert.co.z
                if abs(normal.y) >= abs(normal.x) and abs(normal.y) >= abs(normal.z):
                    along, across = px, pz
                elif abs(normal.x) >= abs(normal.z):
                    along, across = py, pz
                else:
                    along, across = px, py
                u = 0.08 + ((along * 2.4 + cx * 0.7) % 0.86)
                v = 0.05 + ((across * 3.6 + cy * 0.4) % 0.20)
                loop[suv].uv = (u, v)

    def stock_box(cx, cy, cz, sx, sy, sz, n, label=(0, -1, 0), yaw=0.0):
        if stock_n[0] > 6000:
            return
        if sx < 0.03 or sy < 0.03 or sz < 0.02:
            return
        stock_n[0] += 1
        rgb = tone(n)
        # Cloth, paper, and stained wood shift the same case colour.
        finish = n % 3
        if finish == 0:
            rgb = tuple(c * 0.92 for c in rgb)
        elif finish == 1:
            # Cloth wrap stays the case stain, only a little dustier.
            rgb = tuple(c * 0.84 for c in rgb)
        lx, ly, lz = label
        label_axis = "x" if abs(lx) > 0.5 else "y"
        label_sign = lx if label_axis == "x" else ly
        cell = n % 16
        u0 = (cell % 4) * 0.25 + 0.01
        v0 = 1.0 - ((cell // 4) + 1) * 0.25 + 0.01
        # Labels occupy the upper atlas. The lower band is dusty case wood.
        label_uv = (u0, 0.30 + v0 * 0.68, u0 + 0.23, 0.30 + (v0 + 0.23) * 0.68)
        body_h = sz * 0.72
        lid_h = sz * 0.22
        _case_part(cx, cy, cz - sz * 0.5 + body_h * 0.5, sx * 0.96, sy * 0.96, body_h, rgb, yaw, label_axis, label_sign, label_uv)
        seam = tuple(c * 0.55 for c in rgb)
        _case_part(cx, cy, cz - sz * 0.5 + body_h + 0.002, sx * 0.98, sy * 0.98, 0.004, seam, yaw, None, 0, None)
        lid = tuple(min(1.0, c * 1.02) for c in rgb)
        _case_part(cx, cy, cz + sz * 0.5 - lid_h * 0.5, sx, sy, lid_h, lid, yaw, label_axis, label_sign, label_uv)
        # Parchment card sits on the labelled end, smaller than the box face.
        if label_uv is not None:
            card_w = (sx if label_axis == "y" else sy) * 0.46
            card_h = sz * 0.34
            if label_axis == "y":
                card_x, card_y = cx, cy + label_sign * (sy * 0.5 + 0.0015)
                card_sx, card_sy = card_w, 0.002
            else:
                card_x, card_y = cx + label_sign * (sx * 0.5 + 0.0015), cy
                card_sx, card_sy = 0.002, card_w
            geom = bmesh.ops.create_cube(sbm, size=1.0)
            rot = mathutils.Euler((0.0, 0.0, yaw), "XYZ").to_matrix()
            for vert in geom["verts"]:
                vert.co.x = vert.co.x * card_sx
                vert.co.y = vert.co.y * card_sy
                vert.co.z = vert.co.z * card_h
                vert.co = rot @ vert.co
                vert.co.x += card_x
                vert.co.y += card_y
                vert.co.z += cz
            faces = {face for vert in geom["verts"] for face in vert.link_faces}
            u0, v0, u1, v1 = label_uv
            for face in faces:
                for loop in face.loops:
                    loop[scol] = (0.46, 0.40, 0.30, 1.0)
                    if label_axis == "y":
                        u = (loop.vert.co.x - (card_x - card_w * 0.5)) / max(card_w, 1e-4)
                    else:
                        u = (loop.vert.co.y - (card_y - card_w * 0.5)) / max(card_w, 1e-4)
                    v = (loop.vert.co.z - (cz - card_h * 0.5)) / max(card_h, 1e-4)
                    if label_axis == "y" and label_sign > 0:
                        u = 1.0 - u
                    loop[suv].uv = (
                        u0 + (u1 - u0) * min(1.0, max(0.0, u)),
                        v0 + (v1 - v0) * min(1.0, max(0.0, v)),
                    )

    def paper_box(cx, cy, cz, sx, sy, sz, rgb, yaw=0.0, pitch=0.0):
        """Loose parchment. Cloth keeps the sheet cream instead of the case wood atlas."""
        geom = bmesh.ops.create_cube(cbm, size=1.0)
        rot = mathutils.Euler((pitch, 0.0, yaw), "XYZ").to_matrix()
        for vert in geom["verts"]:
            vert.co.x *= sx
            vert.co.y *= sy
            vert.co.z *= sz
            vert.co = rot @ vert.co
            vert.co.x += cx
            vert.co.y += cy
            vert.co.z += cz
        faces = {face for vert in geom["verts"] for face in vert.link_faces}
        for face in faces:
            shade = rgb if face.normal.z < 0.72 else tuple(min(1.0, c * 0.92 + 0.04) for c in rgb)
            for loop in face.loops:
                loop[ccol] = (*shade, 1.0)

    def paper_strip(points, width, rgb, across_x=True):
        """A hanging parchment sheet. Width follows the shelf lip, not the drop."""
        if len(points) < 2:
            return
        left = []
        right = []
        back_l = []
        back_r = []
        for i, (px, py, pz) in enumerate(points):
            if i == 0:
                tx = points[1][0] - px
                ty = points[1][1] - py
                tz = points[1][2] - pz
            elif i == len(points) - 1:
                tx = px - points[i - 1][0]
                ty = py - points[i - 1][1]
                tz = pz - points[i - 1][2]
            else:
                tx = points[i + 1][0] - points[i - 1][0]
                ty = points[i + 1][1] - points[i - 1][1]
                tz = points[i + 1][2] - points[i - 1][2]
            tlen = math.sqrt(tx * tx + ty * ty + tz * tz) or 1.0
            tx, ty, tz = tx / tlen, ty / tlen, tz / tlen
            wx, wy, wz = (1.0, 0.0, 0.0) if across_x else (0.0, 1.0, 0.0)
            dot = wx * tx + wy * ty + wz * tz
            wx, wy, wz = wx - tx * dot, wy - ty * dot, wz - tz * dot
            wlen = math.sqrt(wx * wx + wy * wy + wz * wz) or 1.0
            wx, wy, wz = wx / wlen, wy / wlen, wz / wlen
            nx = ty * wz - tz * wy
            ny = tz * wx - tx * wz
            nz = tx * wy - ty * wx
            nlen = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            nx, ny, nz = nx / nlen, ny / nlen, nz / nlen
            half = width * 0.5 * (1.0 - 0.16 * i / max(1, len(points) - 1))
            wave = 0.004 * math.sin(i * 1.15 + px * 4.0)
            left.append(cbm.verts.new((px + wx * half, py + wy * half, pz + wz * half + wave)))
            right.append(cbm.verts.new((px - wx * half, py - wy * half, pz - wz * half - wave)))
            back_l.append(cbm.verts.new((
                px + wx * half - nx * 0.0018,
                py + wy * half - ny * 0.0018,
                pz + wz * half + wave - nz * 0.0018,
            )))
            back_r.append(cbm.verts.new((
                px - wx * half - nx * 0.0018,
                py - wy * half - ny * 0.0018,
                pz - wz * half - wave - nz * 0.0018,
            )))
        shade = tuple(min(1.0, c * 0.88) for c in rgb)
        for i in range(len(points) - 1):
            front = cbm.faces.new((left[i], right[i], right[i + 1], left[i + 1]))
            rear = cbm.faces.new((back_r[i], back_l[i], back_l[i + 1], back_r[i + 1]))
            for cloth_face, tone in ((front, rgb), (rear, shade)):
                for loop in cloth_face.loops:
                    loop[ccol] = (*tone, 1.0)

    def solid_box(bm, cx, cy, cz, sx, sy, sz, rgb=None, yaw=0.0, pitch=0.0, roll=0.0):
        """A box with any heading. Painted when the mesh carries vertex colour."""
        geom = bmesh.ops.create_cube(bm, size=1.0)
        rot = mathutils.Euler((roll, pitch, yaw), "XYZ").to_matrix()
        for vert in geom["verts"]:
            vert.co.x *= sx
            vert.co.y *= sy
            vert.co.z *= sz
            vert.co = rot @ vert.co
            vert.co.x += cx
            vert.co.y += cy
            vert.co.z += cz
        layer = ccol if bm is cbm else (scol if bm is sbm else None)
        if layer is None or rgb is None:
            return
        faces = {face for vert in geom["verts"] for face in vert.link_faces}
        for face in faces:
            for loop in face.loops:
                loop[layer] = (*rgb, 1.0)
                if bm is sbm:
                    loop[suv].uv = (0.06, 0.10)

    def _paint_new(bm, faces, rgb):
        layer = ccol if bm is cbm else (scol if bm is sbm else None)
        if layer is None or rgb is None:
            return
        for face in faces:
            for loop in face.loops:
                loop[layer] = (*rgb, 1.0)
                if bm is sbm:
                    loop[suv].uv = (0.06, 0.10)

    def tube(bm, pts, radius, sides=6, rgb=None, closed=False, smooth=True):
        """Round stock swept along a path: rods, cords, hooks, wire."""
        vecs = [mathutils.Vector(p) for p in pts]
        count = len(vecs)
        radii = list(radius) if isinstance(radius, (list, tuple)) else [radius] * count
        rings = []
        ref = None
        for i, p in enumerate(vecs):
            if closed:
                tan = vecs[(i + 1) % count] - vecs[i - 1]
            elif i == 0:
                tan = vecs[1] - p
            elif i == count - 1:
                tan = p - vecs[i - 1]
            else:
                tan = vecs[i + 1] - vecs[i - 1]
            if tan.length < 1e-7:
                tan = mathutils.Vector((0.0, 0.0, 1.0))
            tan.normalize()
            if ref is None:
                ref = mathutils.Vector((0.0, 0.0, 1.0)) if abs(tan.z) < 0.9 else mathutils.Vector((1.0, 0.0, 0.0))
            side = ref - tan * ref.dot(tan)
            if side.length < 1e-5:
                side = tan.orthogonal()
            side.normalize()
            ref = side
            up = tan.cross(side)
            ring = []
            for k in range(sides):
                ang = k * math.tau / sides
                ring.append(bm.verts.new(p + (side * math.cos(ang) + up * math.sin(ang)) * radii[i]))
            rings.append(ring)
        made = []
        for i in range(count if closed else count - 1):
            a = rings[i]
            b = rings[(i + 1) % count]
            for k in range(sides):
                k2 = (k + 1) % sides
                face = bm.faces.new((a[k], a[k2], b[k2], b[k]))
                face.smooth = smooth
                made.append(face)
        if not closed and sides > 2:
            made.append(bm.faces.new(tuple(reversed(rings[0]))))
            made.append(bm.faces.new(tuple(rings[-1])))
        _paint_new(bm, made, rgb)

    def lathe(bm, x, y, z, profile, segments=10, rgb=None, smooth=False):
        """Turned work about a vertical axis. `profile` is (height, radius) pairs."""
        rings = []
        for pz, pr in profile:
            rings.append([
                bm.verts.new((x + math.cos(k * math.tau / segments) * pr, y + math.sin(k * math.tau / segments) * pr, z + pz))
                for k in range(segments)
            ])
        made = []
        for a, b in zip(rings, rings[1:]):
            for k in range(segments):
                k2 = (k + 1) % segments
                face = bm.faces.new((a[k], a[k2], b[k2], b[k]))
                face.smooth = smooth
                made.append(face)
        made.append(bm.faces.new(tuple(reversed(rings[0]))))
        made.append(bm.faces.new(tuple(rings[-1])))
        _paint_new(bm, made, rgb)

    def quad_facing(bm, verts, outward):
        """One quad, wound so its normal looks along `outward`."""
        a, b, c = verts[0].co, verts[1].co, verts[3].co
        normal = (b - a).cross(c - a)
        if normal.dot(mathutils.Vector(outward)) < 0.0:
            verts = tuple(reversed(verts))
        return bm.faces.new(verts)

    def cloth_sheet(cols, rows, point, rgb, facing, thick=0.008, rear=0.66):
        """Smooth cloth from a point function. `point(u, t)` gives x, y, z and a light value."""
        fx, fy = facing
        front = []
        back = []
        lit = []
        for row in range(rows):
            t = row / (rows - 1)
            line = []
            line_b = []
            lights = []
            for col in range(cols):
                u = col / (cols - 1)
                px, py, pz, light = point(u, t)
                line.append(cbm.verts.new((px, py, pz)))
                line_b.append(cbm.verts.new((px - fx * thick, py - fy * thick, pz)))
                lights.append(light)
            front.append(line)
            back.append(line_b)
            lit.append(lights)
        a, b, c = front[0][0].co, front[0][cols - 1].co, front[rows - 1][0].co
        flip = (b - a).cross(c - a).dot(mathutils.Vector((fx, fy, 0.0))) < 0.0
        for row in range(rows - 1):
            for col in range(cols - 1):
                keys = ((row, col), (row, col + 1), (row + 1, col + 1), (row + 1, col))
                if flip:
                    keys = tuple(reversed(keys))
                face = cbm.faces.new(tuple(front[r][c] for r, c in keys))
                face.smooth = True
                for loop, (r, c) in zip(face.loops, keys):
                    k = lit[r][c]
                    loop[ccol] = (min(1.0, rgb[0] * k), min(1.0, rgb[1] * k), min(1.0, rgb[2] * k), 1.0)
                face_b = cbm.faces.new(tuple(back[r][c] for r, c in reversed(keys)))
                face_b.smooth = True
                for loop, (r, c) in zip(face_b.loops, tuple(reversed(keys))):
                    k = lit[r][c] * rear
                    loop[ccol] = (rgb[0] * k, rgb[1] * k, rgb[2] * k, 1.0)

    roll_n = [0]

    def aged_roll(x, y, z, length, radius, yaw=0.0, pitch=0.0, seed=0, tie=True):
        """A rolled sheet of old parchment, lying with its axis along `yaw`."""
        if roll_n[0] > 900:
            return
        roll_n[0] += 1
        rnd = random.Random(seed * 7919 + 17)
        warm = rnd.uniform(0.84, 1.08)
        grey = rnd.uniform(0.0, 0.22)
        paper = (0.55 * warm, 0.45 * warm, 0.29 * warm)
        mean = sum(paper) / 3.0
        paper = tuple(c * (1.0 - grey) + mean * grey for c in paper)
        core = tuple(c * 0.34 for c in paper)
        lip = tuple(c * 0.62 for c in paper)
        rot = mathutils.Euler((0.0, -pitch, yaw), "XYZ").to_matrix()
        squash = rnd.uniform(0.80, 0.94)
        segs = 10
        stations = (-0.5, -0.47, -0.18, 0.16, 0.47, 0.5)
        flare = (0.93, 1.0, 0.96, 0.98, 1.0, 0.92)
        rings = []
        for sx, grow in zip(stations, flare):
            ring = []
            for k in range(segs):
                ang = k * math.tau / segs
                local = mathutils.Vector((sx * length, math.cos(ang) * radius * grow, math.sin(ang) * radius * grow * squash))
                world = rot @ local
                ring.append(cbm.verts.new((x + world.x, y + world.y, z + world.z)))
            rings.append(ring)
        for i in range(len(rings) - 1):
            a, b = rings[i], rings[i + 1]
            for k in range(segs):
                k2 = (k + 1) % segs
                face = cbm.faces.new((a[k], a[k2], b[k2], b[k]))
                face.smooth = True
                # Handling darkens the underside and leaves the top a touch dusty.
                for loop in face.loops:
                    up = (loop.vert.co.z - z) / max(radius, 1e-4)
                    k_light = 0.80 + 0.20 * max(-1.0, min(1.0, up))
                    stain = 0.92 + 0.08 * math.sin(loop.vert.co.x * 61.0 + loop.vert.co.y * 47.0 + seed)
                    loop[ccol] = (paper[0] * k_light * stain, paper[1] * k_light * stain, paper[2] * k_light * stain, 1.0)
        # Rolled ends: a paler lip around a dark core, so the spiral reads.
        for ring, sign in ((rings[0], -1.0), (rings[-1], 1.0)):
            centre_l = rot @ mathutils.Vector((sign * (length * 0.5 - radius * 0.55), 0.0, 0.0))
            centre = cbm.verts.new((x + centre_l.x, y + centre_l.y, z + centre_l.z))
            mids = []
            for k in range(segs):
                ang = k * math.tau / segs
                local = mathutils.Vector((sign * (length * 0.5 - radius * 0.12), math.cos(ang) * radius * 0.52, math.sin(ang) * radius * 0.52 * squash))
                world = rot @ local
                mids.append(cbm.verts.new((x + world.x, y + world.y, z + world.z)))
            out_dir = rot @ mathutils.Vector((sign, 0.0, 0.0))
            for k in range(segs):
                k2 = (k + 1) % segs
                face = quad_facing(cbm, (ring[k], ring[k2], mids[k2], mids[k]), out_dir)
                for loop in face.loops:
                    loop[ccol] = (*lip, 1.0)
                tri = (mids[k], mids[k2], centre)
                normal = (tri[1].co - tri[0].co).cross(tri[2].co - tri[0].co)
                if normal.dot(out_dir) < 0.0:
                    tri = tuple(reversed(tri))
                face = cbm.faces.new(tri)
                for loop in face.loops:
                    loop[ccol] = (*core, 1.0)
        # The loose outer edge of the sheet lifts off the roll.
        flap = rnd.uniform(0.35, 0.9)
        flap_at = rnd.uniform(0.6, 2.4)
        edge = []
        for sx in (-0.47, 0.0, 0.47):
            row = []
            for j, reach in enumerate((0.0, 0.55, 1.0)):
                ang = flap_at + reach * 0.5
                rr = radius * (1.0 + reach * flap * 0.55)
                local = mathutils.Vector((sx * length, math.cos(ang) * rr, math.sin(ang) * rr * squash))
                world = rot @ local
                row.append(cbm.verts.new((x + world.x, y + world.y, z + world.z)))
            edge.append(row)
        for i in range(2):
            for j in range(2):
                centre_face = (edge[i][j].co + edge[i + 1][j + 1].co) * 0.5 - mathutils.Vector((x, y, z))
                face = quad_facing(cbm, (edge[i][j], edge[i + 1][j], edge[i + 1][j + 1], edge[i][j + 1]), centre_face)
                for loop in face.loops:
                    loop[ccol] = (paper[0] * 0.9, paper[1] * 0.9, paper[2] * 0.9, 1.0)
        if tie:
            band = (0.34, 0.13, 0.10) if seed % 3 == 0 else (0.30, 0.24, 0.14)
            at = rnd.uniform(-0.12, 0.12) * length
            pts = []
            for k in range(8):
                ang = k * math.tau / 8
                local = mathutils.Vector((at, math.cos(ang) * radius * 1.04, math.sin(ang) * radius * 1.04 * squash))
                world = rot @ local
                pts.append((x + world.x, y + world.y, z + world.z))
            tube(cbm, pts, radius * 0.14, sides=4, rgb=band, closed=True, smooth=False)

    def roll_bundle(x, y, z, yaw, seed, count=2, reach=0.0):
        """Rolls shoved in together: side by side, the last one riding on top."""
        rnd = random.Random(seed * 131 + 5)
        side = (-math.sin(yaw), math.cos(yaw))
        fwd = (math.cos(yaw), math.sin(yaw))
        placed = []
        for i in range(count):
            radius = rnd.uniform(0.021, 0.033)
            length = rnd.uniform(0.22, 0.36)
            out = reach + rnd.uniform(-0.03, 0.05)
            turn = rnd.uniform(-0.38, 0.38)
            if i < 2:
                off = (i - (min(count, 2) - 1) * 0.5) * 0.058
                lift = radius * 0.9
                tilt = rnd.uniform(-0.03, 0.05)
            else:
                off = rnd.uniform(-0.012, 0.012)
                lift = placed[0] * 1.7 + radius * 0.9
                tilt = rnd.uniform(0.0, 0.10)
                turn *= 1.6
            placed.append(radius)
            aged_roll(
                x + side[0] * off + fwd[0] * out,
                y + side[1] * off + fwd[1] * out,
                z + lift,
                length,
                radius,
                yaw=yaw + turn,
                pitch=tilt,
                seed=seed * 3 + i,
                tie=(seed + i) % 4 != 0,
            )

    def book_pile(x, y, z, count, seed, yaw=0.0, lean=None, open_top=False):
        """A floor pile of old books: boards, spine, and a block of pages."""
        rnd = random.Random(seed * 977 + 3)
        covers = (
            (0.30, 0.12, 0.10), (0.22, 0.15, 0.10), (0.16, 0.20, 0.14), (0.13, 0.17, 0.25),
            (0.34, 0.25, 0.14), (0.12, 0.10, 0.09), (0.26, 0.20, 0.17), (0.20, 0.11, 0.16),
        )
        pages = (0.60, 0.53, 0.38)
        top = z
        last = (0.24, 0.17)
        for i in range(count):
            length = rnd.uniform(0.19, 0.29)
            depth = rnd.uniform(0.14, 0.20)
            thick = rnd.uniform(0.030, 0.062)
            turn = yaw + rnd.uniform(-0.42, 0.42)
            if rnd.random() < 0.3:
                turn += math.pi * 0.5
            ox = x + rnd.uniform(-0.022, 0.022)
            oy = y + rnd.uniform(-0.022, 0.022)
            cover = covers[rnd.randrange(len(covers))]
            cover = tuple(c * rnd.uniform(0.85, 1.1) for c in cover)
            cz = top + thick * 0.5
            c, s_ = math.cos(turn), math.sin(turn)
            board = 0.006
            solid_box(cbm, ox, oy, top + board * 0.5, length, depth, board, cover, yaw=turn)
            solid_box(cbm, ox, oy, top + thick - board * 0.5, length, depth, board, tuple(v * 0.9 for v in cover), yaw=turn)
            # Spine on the long back edge, pages set in from the other three.
            solid_box(cbm, ox + s_ * (depth * 0.5 - 0.004), oy - c * (depth * 0.5 - 0.004), cz, length, 0.008, thick, tuple(v * 0.8 for v in cover), yaw=turn)
            page_tone = tuple(v * rnd.uniform(0.86, 1.04) for v in pages)
            solid_box(cbm, ox - s_ * 0.002, oy + c * 0.002, cz, length - 0.016, depth - 0.014, thick - board * 2.0, page_tone, yaw=turn)
            if rnd.random() < 0.45:
                solid_box(gbm, ox + s_ * (depth * 0.5 + 0.0005), oy - c * (depth * 0.5 + 0.0005), cz, length * 0.34, 0.0015, thick * 0.34, yaw=turn)
            top += thick
            last = (length, depth)
        if open_top:
            # One left open on the pile, face up.
            turn = yaw + rnd.uniform(-0.3, 0.3)
            c, s_ = math.cos(turn), math.sin(turn)
            half = 0.105
            solid_box(cbm, x, y, top + 0.004, half * 2.0 + 0.02, 0.17, 0.006, (0.20, 0.13, 0.09), yaw=turn)
            for side in (-1.0, 1.0):
                solid_box(cbm, x + c * side * half * 0.5, y + s_ * side * half * 0.5, top + 0.020, half, 0.155, 0.022, (0.64, 0.57, 0.42), yaw=turn, pitch=side * 0.10)
                for line in range(5):
                    off = (line - 2) * 0.026
                    solid_box(cbm, x + c * side * half * 0.5 - s_ * off, y + s_ * side * half * 0.5 + c * off, top + 0.033, half * 0.72, 0.004, 0.0015, (0.20, 0.15, 0.10), yaw=turn, pitch=side * 0.10)
            top += 0.03
        if lean is not None:
            # A book stood on end against the pile.
            lx, ly, lyaw = lean
            solid_box(cbm, lx, ly, z + 0.125, 0.045, 0.19, 0.25, covers[(seed + 2) % len(covers)], yaw=lyaw, pitch=0.16)
            solid_box(cbm, lx, ly, z + 0.125, 0.034, 0.178, 0.258, pages, yaw=lyaw, pitch=0.16)
        return top


    def shelf_scroll(x, y, z, length, radius, along_x=True, yaw=0.0):
        """An aged parchment roll tucked among the cases."""
        length = min(0.34, max(0.20, length * 1.7))
        radius = min(0.032, max(0.022, radius * 1.25))
        heading = (0.0 if along_x else math.pi * 0.5) + yaw
        aged_roll(x, y, z + radius * 0.87 - 0.015, length, radius, yaw=heading, seed=int(abs(x * 917 + y * 613 + z * 211)))

    def hang_scroll(x, y, z, drop, radius, along_x=True, spill=1.0):
        """Aged rolls shoved in among the cases, poking past the shelf lip."""
        heading = (math.pi * 0.5 if along_x else 0.0) * (1.0 if spill >= 0.0 else -1.0)
        if not along_x and spill < 0.0:
            heading = math.pi
        seed = int(abs(x * 733 + y * 389 + z * 157))
        roll_bundle(x, y, z, heading + 0.3 * math.sin(x * 4.1 + y * 2.7), seed, count=2 + seed % 2, reach=0.05)

    def shelf_orb(x, y, z, radius, rgb):
        stand = bmesh.ops.create_cone(sbm, cap_ends=True, segments=8, radius1=radius * 0.62, radius2=radius * 0.5, depth=0.016)
        for vert in stand["verts"]:
            vert.co.x += x
            vert.co.y += y
            vert.co.z += z + 0.008
        stand_faces = {loop_face for vert in stand["verts"] for loop_face in vert.link_faces}
        for loop_face in stand_faces:
            for loop in loop_face.loops:
                loop[scol] = (0.42, 0.32, 0.16, 1.0)
                loop[suv].uv = (0.06, 0.10)
        geom = bmesh.ops.create_uvsphere(sbm, u_segments=10, v_segments=6, radius=radius)
        for vert in geom["verts"]:
            vert.co.x += x
            vert.co.y += y
            vert.co.z += z + radius + 0.012
        faces = {loop_face for vert in geom["verts"] for loop_face in vert.link_faces}
        for loop_face in faces:
            band = tuple(min(1.0, c * 0.72) for c in rgb) if loop_face.normal.z > 0.35 else rgb
            for loop in loop_face.loops:
                loop[scol] = (*band, 1.0)
                loop[suv].uv = (0.06, 0.10)

    def fill_along_x(x0, x1, y_front, z, sign, seed):
        if x1 - x0 < 0.07:
            return
        cursor = x0 + 0.012
        i = 0
        while cursor < x1 - 0.05 and i < 48:
            n = (seed * 13 + i * 17) % 997
            if n % 11 == 0:
                # Gaps between piles hold rolls as often as they stay empty.
                gap = 0.035 + (n % 4) * 0.012
                if n % 22 == 0 and z > 0.3 and cursor + gap + 0.05 < x1:
                    gap += 0.05
                    roll_bundle(cursor + gap * 0.5, y_front - sign * 0.13, z + 0.012, sign * math.pi * 0.5, n + seed, count=1 + n % 2, reach=0.06)
                cursor += gap
                i += 1
                continue
            if n % 7 == 3 and cursor + 0.14 < x1 - 0.02 and z > 0.3:
                # Parchment shoved in end-on, sticking out past the lip at odd angles.
                slot = 0.10 + (n % 3) * 0.02
                roll_bundle(cursor + slot * 0.5, y_front - sign * 0.12, z + 0.012, sign * math.pi * 0.5, n + seed, count=2 + (n % 5 == 0), reach=0.05 + (n % 4) * 0.012)
                cursor += slot + 0.01
                i += 1
                continue
            if n % 9 == 0 and cursor + 0.12 < x1 - 0.02:
                shelf_orb(cursor + 0.05, y_front - sign * 0.14, z + 0.012, 0.034 + (n % 3) * 0.008, (0.46, 0.56, 0.52) if n % 2 else (0.58, 0.46, 0.40))
                cursor += 0.12
                i += 1
                continue
            # Mixed case sizes: short stubs, long wand boxes, and squat stacks.
            kind = n % 7
            if kind == 0:
                w, h, d = 0.062 + (n % 3) * 0.006, 0.048 + (n % 3) * 0.008, 0.22 + (n % 4) * 0.02
            elif kind == 1:
                w, h, d = 0.148 + (n % 4) * 0.012, 0.052 + (n % 3) * 0.006, 0.34 + (n % 3) * 0.02
            elif kind == 2:
                w, h, d = 0.078 + (n % 5) * 0.008, 0.092 + (n % 3) * 0.01, 0.26 + (n % 4) * 0.018
            elif kind == 3:
                w, h, d = 0.110 + (n % 4) * 0.01, 0.070 + (n % 4) * 0.008, 0.30 + (n % 3) * 0.022
            else:
                w, h, d = 0.086 + (n % 6) * 0.01, 0.058 + (n % 5) * 0.01, 0.28 + (n % 5) * 0.016
            if cursor + w > x1 - 0.012:
                break
            pull = 0.0 if n % 5 else 0.018
            cy = y_front - sign * (d * 0.5 + 0.012 - pull)
            jitter = ((n % 5) - 2) * 0.008
            yaw = ((n % 9) - 4) * 0.055
            stock_box(cursor + w * 0.5 + jitter, cy, z + h * 0.5 + 0.012, w * 0.96, d, h, n, (0, sign, 0), yaw)
            stack = h
            if n % 3 != 0:
                h2 = 0.042 + (n % 5) * 0.01
                w2 = w * (0.72 + (n % 4) * 0.06)
                stock_box(cursor + w * 0.5 - jitter, cy + jitter * 0.6, z + stack + h2 * 0.5 + 0.014, w2, d * 0.90, h2, n + 2, (0, sign, 0), -yaw * 0.6)
                stack += h2
            if n % 4 == 0:
                h3 = 0.038 + (n % 3) * 0.008
                stock_box(cursor + w * 0.5 + jitter * 0.5, cy, z + stack + h3 * 0.5 + 0.016, w * 0.62, d * 0.78, h3, n + 5, (0, sign, 0), yaw * 0.4)
                stack += h3
            if n % 6 == 0:
                # A longer case laid across the pile, the way the shop stacks them.
                stock_box(cursor + w * 0.5, cy, z + stack + 0.036, min(0.36, d * 0.92), max(0.07, w * 0.78), 0.055 + (n % 3) * 0.01, n + 8, (1, 0, 0), yaw * 0.3)
            elif n % 3 == 0 and n % 4 != 0 and n % 5 < 3 and z > 0.3:
                # A roll left lying on a single case, nose out over the lip.
                roll_bundle(cursor + w * 0.5, y_front - sign * 0.11, z + stack + 0.014, sign * math.pi * 0.5, n + seed + 40, count=1, reach=0.04 + (n % 3) * 0.02)
            if n % 23 == 0 and 1.05 < z < 1.7:
                _box(tbm, cursor + w * 0.5, cy, z + 0.045, w * 0.55, 0.012, 0.012)
            cursor += w + 0.006 + (n % 4) * 0.006
            i += 1

    def fill_along_y(y0, y1, x_front, z, sign, seed):
        if y1 - y0 < 0.18:
            return
        cursor = y0 + 0.012
        i = 0
        while cursor < y1 - 0.05 and i < 48:
            n = (seed * 11 + i * 19) % 997
            heading = 0.0 if sign > 0 else math.pi
            if n % 11 == 0:
                gap = 0.035 + (n % 4) * 0.012
                if n % 22 == 0 and z > 0.3 and cursor + gap + 0.05 < y1:
                    gap += 0.05
                    roll_bundle(x_front - sign * 0.13, cursor + gap * 0.5, z + 0.012, heading, n + seed, count=1 + n % 2, reach=0.06)
                cursor += gap
                i += 1
                continue
            if n % 7 == 3 and cursor + 0.14 < y1 - 0.02 and z > 0.3:
                slot = 0.10 + (n % 3) * 0.02
                roll_bundle(x_front - sign * 0.12, cursor + slot * 0.5, z + 0.012, heading, n + seed, count=2 + (n % 5 == 0), reach=0.05 + (n % 4) * 0.012)
                cursor += slot + 0.01
                i += 1
                continue
            if n % 9 == 0 and cursor + 0.12 < y1 - 0.02:
                shelf_orb(x_front - sign * 0.14, cursor + 0.05, z + 0.012, 0.034 + (n % 3) * 0.008, (0.50, 0.42, 0.56) if n % 2 else (0.62, 0.58, 0.46))
                cursor += 0.12
                i += 1
                continue
            kind = n % 7
            if kind == 0:
                w, h, d = 0.060 + (n % 3) * 0.006, 0.046 + (n % 3) * 0.008, 0.22 + (n % 4) * 0.02
            elif kind == 1:
                w, h, d = 0.142 + (n % 4) * 0.012, 0.050 + (n % 3) * 0.006, 0.34 + (n % 3) * 0.02
            elif kind == 2:
                w, h, d = 0.076 + (n % 5) * 0.008, 0.090 + (n % 3) * 0.01, 0.26 + (n % 4) * 0.018
            elif kind == 3:
                w, h, d = 0.108 + (n % 4) * 0.01, 0.068 + (n % 4) * 0.008, 0.30 + (n % 3) * 0.022
            else:
                w, h, d = 0.084 + (n % 6) * 0.01, 0.056 + (n % 5) * 0.01, 0.28 + (n % 5) * 0.016
            if cursor + w > y1 - 0.012:
                break
            pull = 0.0 if n % 5 else 0.018
            cx = x_front - sign * (d * 0.5 + 0.012 - pull)
            jitter = ((n % 5) - 2) * 0.008
            yaw = ((n % 9) - 4) * 0.05
            stock_box(cx, cursor + w * 0.5 + jitter, z + h * 0.5 + 0.012, d, w * 0.96, h, n, (sign, 0, 0), yaw)
            stack = h
            if n % 3 != 0:
                h2 = 0.040 + (n % 5) * 0.01
                stock_box(cx + jitter * 0.6, cursor + w * 0.5 - jitter, z + stack + h2 * 0.5 + 0.014, d * 0.90, w * (0.72 + (n % 4) * 0.06), h2, n + 3, (sign, 0, 0), -yaw * 0.6)
                stack += h2
            if n % 4 == 0:
                h3 = 0.036 + (n % 3) * 0.008
                stock_box(cx, cursor + w * 0.5, z + stack + h3 * 0.5 + 0.016, d * 0.78, w * 0.60, h3, n + 6, (sign, 0, 0), yaw * 0.4)
                stack += h3
            if n % 6 == 0:
                stock_box(cx, cursor + w * 0.5, z + stack + 0.034, max(0.07, w * 0.78), min(0.36, d * 0.92), 0.052 + (n % 3) * 0.01, n + 9, (0, 1, 0), yaw * 0.3)
            elif n % 3 == 0 and n % 4 != 0 and n % 5 < 3 and z > 0.3:
                roll_bundle(x_front - sign * 0.11, cursor + w * 0.5, z + stack + 0.014, heading, n + seed + 40, count=1, reach=0.04 + (n % 3) * 0.02)
            cursor += w + 0.006 + (n % 4) * 0.006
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

    # Front beam, joists, and a continuous base under the walkway.
    # Joists bear on the beam and the cross wall. Nothing west of that wall.
    fascia_x = gal_e - 0.07
    _box(tbm, fascia_x, (deck_s + deck_n) * 0.5, deck_z - 0.09, 0.14, deck_n - deck_s, 0.20)
    jx = wall_x + 0.32
    while jx < fascia_x - 0.16:
        _box(tbm, jx, (deck_s + deck_n) * 0.5, deck_z - 0.092, 0.058, deck_n - deck_s - 0.04, 0.12)
        jx += 0.46
    # West room boards need the same support, stopped short of the walls.
    jx = deck_w + 0.28
    while jx < wall_x - 0.2:
        _box(tbm, jx, (deck_s + deck_n) * 0.5, deck_z - 0.092, 0.058, deck_n - deck_s - 0.08, 0.12)
        jx += 0.46
    # Balusters stand on this base, not on the open board ends.
    rail_z = deck_z + 0.055
    _box(tbm, fascia_x, (deck_s + deck_n) * 0.5, deck_z + 0.028, 0.11, deck_n - deck_s - 0.02, 0.056)
    span = (deck_n - 0.16) - (deck_s + 0.1)
    nbal = max(8, int(span / 0.125))
    for i in range(nbal + 1):
        yy = deck_s + 0.1 + span * i / nbal
        end = i == 0 or i == nbal
        post(fascia_x, yy, rail_z, rail_z + (1.04 if end else 0.96), 0.07 if end else 0.03, 0.07 if end else 0.03)
    rail(fascia_x, fascia_x, deck_s, deck_n - 0.04, rail_z + 1.02, 0.08, 0.0, 0.055)
    rail(fascia_x, fascia_x, deck_s, deck_n - 0.04, rail_z + 0.46, 0.028, 0.0, 0.022)
    # South edge of the deck, over the open rear-door bay: beam, base, and rail.
    south_x0 = wall_x + wall_t * 0.5
    south_x1 = fascia_x
    _box(tbm, (south_x0 + south_x1) * 0.5, deck_s + 0.07, deck_z - 0.09, south_x1 - south_x0, 0.14, 0.20)
    _box(tbm, (south_x0 + south_x1) * 0.5, deck_s + 0.07, deck_z + 0.028, south_x1 - south_x0 - 0.02, 0.11, 0.056)
    south_span = south_x1 - south_x0 - 0.20
    south_n = max(6, int(south_span / 0.125))
    for i in range(south_n + 1):
        xx = south_x0 + 0.10 + south_span * i / south_n
        end = i == 0
        post(xx, deck_s + 0.07, rail_z, rail_z + (1.04 if end else 0.96), 0.07 if end else 0.03, 0.07 if end else 0.03)
    rail(south_x0, south_x1, deck_s + 0.07, deck_s + 0.07, rail_z + 1.02, 0.0, 0.08, 0.055)
    rail(south_x0, south_x1, deck_s + 0.07, deck_s + 0.07, rail_z + 0.46, 0.0, 0.028, 0.022)
    # The balcony floor stays bare boards. Cases live on the wall shelves only.

    def shelf_run(x0, x1, y_back, depth, z_lo, z_hi, sign):
        """North-wall bays. Widths and shelf gaps vary, and the top arches into the room."""
        if x1 - x0 < 0.4:
            return
        upright = 0.012
        # Wider bays so a group of long cases fits between the slim uprights.
        weights = (1.42, 0.74, 1.18, 0.96, 1.28, 0.68)
        patterns = (
            (0.42, 0.30),
            (0.34, 0.52),
            (0.62, 0.28),
            (0.38, 0.44),
            (0.54, 0.36),
            (0.48, 0.40),
        )
        span = x1 - x0
        scale = span / sum(weights)
        widths = [w * scale for w in weights]
        edges = [x0]
        for w in widths:
            edges.append(edges[-1] + w)
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * 0.012, (z_lo + z_hi) * 0.5, span, 0.02, z_hi - z_lo)
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * depth * 0.5, z_lo + 0.04, span, depth * 0.92, 0.06)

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
                    0.006,
                )
                # Hairline front bead so the shelf reads as a thin board.
                _box(
                    tbm,
                    (bx0 + bx1) * 0.5,
                    y_back + sign * (depth * 0.97),
                    sz + 0.003,
                    bx1 - bx0 + 0.001,
                    0.003,
                    0.002,
                )
                fill_along_x(bx0 + 0.02, bx1 - 0.02, y_back + sign * depth * 0.9, sz + 0.02, sign, i * 17 + k)

    def shelf_run_y(y0, y1, x_back, depth, z_lo, z_hi, sign):
        """Same bays as shelf_run, spanning north-south and projecting in X."""
        if y1 - y0 < 0.4:
            return
        upright = 0.012
        back = 0.02
        weights = (1.22, 0.86, 1.08, 0.94, 1.16)
        span = y1 - y0
        scale = span / sum(weights)
        widths = [w * scale for w in weights]
        edges = [y0]
        for w in widths:
            edges.append(edges[-1] + w)
        _box(tbm, x_back + sign * back * 0.5, (y0 + y1) * 0.5, (z_lo + z_hi) * 0.5, back, y1 - y0, z_hi - z_lo)
        _box(tbm, x_back + sign * depth * 0.5, (y0 + y1) * 0.5, z_lo + 0.04, depth * 0.92, y1 - y0, 0.06)
        for i in range(len(edges)):
            py = edges[i]
            tall = z_hi - (0.08 if i % 2 == 0 else 0.22)
            _box(tbm, x_back + sign * depth * 0.5, py, (z_lo + tall) * 0.5, depth * 0.92, upright, tall - z_lo)
        for i, w in enumerate(widths):
            by0 = edges[i] + upright
            by1 = edges[i + 1] - upright * 0.2
            if by1 - by0 < 0.25:
                continue
            z = z_lo + 0.16 + (i % 3) * 0.04
            step = 0.32 + (i % 3) * 0.04
            k = 0
            while z < z_hi - 0.18 - (i % 2) * 0.08:
                _box(tbm, x_back + sign * depth * 0.5, (by0 + by1) * 0.5, z, depth * (0.90 + (i % 2) * 0.06), by1 - by0, 0.006)
                _box(tbm, x_back + sign * (depth * 0.97), (by0 + by1) * 0.5, z + 0.002, 0.003, by1 - by0, 0.002)
                fill_along_y(by0 + 0.02, by1 - 0.02, x_back + sign * depth * 0.9, z + 0.016, sign, i * 13 + int(z * 10) + k)
                z += step
                k += 1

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
            _box_rot(tbm, cx, cy, z_lo + 0.04, width, depth * 0.9, 0.05, (0.0, 0.0, yaw))
            for sz in zs:
                _box_rot(tbm, cx, cy, sz, width, depth * 0.94, 0.006, (0.0, 0.0, yaw))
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
                0.014,
                depth,
                z_hi - z_lo,
                (0.0, 0.0, -a - math.pi * 0.5),
            )

    def bay_x(x0, x1, y_back, depth, z_lo, z_hi, sign, step, fill_to=None):
        """Shelves along X. `sign` -1 projects south, +1 projects north."""
        if x1 - x0 < 0.32 or z_hi - z_lo < 0.4:
            return
        upright = 0.012
        span = x1 - x0
        weights = (1.48, 0.62, 1.08, 0.78, 1.26) if span > 1.4 else (1.34, 0.70)
        scale = span / sum(weights)
        widths = [w * scale for w in weights]
        edges = [x0]
        for w in widths:
            edges.append(edges[-1] + w)
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * 0.012, (z_lo + z_hi) * 0.5, span, 0.024, z_hi - z_lo)
        for i, edge in enumerate(edges):
            tall = z_hi - (0.0 if i % 2 == 0 else 0.16)
            _box(tbm, edge, y_back + sign * depth * 0.5, (z_lo + tall) * 0.5, upright, depth * 0.96, tall - z_lo)
        stock_x1 = x1 if fill_to is None else min(x1, fill_to)
        for i, w in enumerate(widths):
            bx0 = edges[i] + upright * 0.4
            bx1 = edges[i + 1] - upright * 0.2
            if bx1 - bx0 < 0.16:
                continue
            z = z_lo + 0.14 + (i % 4) * 0.05
            gap = step + ((i % 4) - 1.5) * 0.055
            k = 0
            local_hi = z_hi - (0.08 if i % 2 else 0.22)
            while z < local_hi:
                if k == 2 and i % 3 == 1:
                    z += gap * 0.55
                    k += 1
                    continue
                shelf_d = depth * (0.82 + (i % 4) * 0.05)
                _box(tbm, (bx0 + bx1) * 0.5, y_back + sign * shelf_d * 0.5, z, bx1 - bx0, shelf_d, 0.006)
                _box(tbm, (bx0 + bx1) * 0.5, y_back + sign * (shelf_d - 0.002), z + 0.002, bx1 - bx0, 0.003, 0.002)
                fill_along_x(bx0 + 0.02, min(bx1, stock_x1) - 0.02, y_back + sign * shelf_d * 0.88, z + 0.016, sign, k * 9 + i * 5 + int(x0 * 10))
                if (k + i) % 3 == 1 and bx1 - bx0 > 0.28:
                    shelf_scroll(
                        bx0 + 0.10 + ((i + k) % 3) * 0.08,
                        y_back + sign * (shelf_d * 0.88 + 0.035),
                        z + 0.022,
                        0.15,
                        0.021,
                        along_x=True,
                        yaw=0.22 * (((i + k) % 3) - 1),
                    )
                z += gap
                k += 1

    def bay_y(y0, y1, x_back, depth, z_lo, z_hi, sign, step):
        """Shelves along Y. `sign` +1 projects east."""
        if y1 - y0 < 0.28 or z_hi - z_lo < 0.4:
            return
        upright = 0.012
        span = y1 - y0
        weights = (1.32, 0.70, 1.18) if span > 1.1 else (1.22, 0.78)
        scale = span / sum(weights)
        widths = [w * scale for w in weights]
        edges = [y0]
        for w in widths:
            edges.append(edges[-1] + w)
        _box(tbm, x_back + sign * 0.012, (y0 + y1) * 0.5, (z_lo + z_hi) * 0.5, 0.024, span, z_hi - z_lo)
        for i, edge in enumerate(edges):
            tall = z_hi - (0.0 if i % 2 == 0 else 0.14)
            _box(tbm, x_back + sign * depth * 0.5, edge, (z_lo + tall) * 0.5, depth * 0.96, upright, tall - z_lo)
        for i, w in enumerate(widths):
            by0 = edges[i] + upright * 0.4
            by1 = edges[i + 1] - upright * 0.2
            if by1 - by0 < 0.16:
                continue
            z = z_lo + 0.12 + (i % 4) * 0.055
            gap = step + ((i % 4) - 1.5) * 0.05
            k = 0
            local_hi = z_hi - (0.08 if i % 2 else 0.20)
            while z < local_hi:
                if k == 1 and i % 3 == 2:
                    z += gap * 0.5
                    k += 1
                    continue
                shelf_d = depth * (0.84 + (i % 3) * 0.06)
                _box(tbm, x_back + sign * shelf_d * 0.5, (by0 + by1) * 0.5, z, shelf_d, by1 - by0, 0.006)
                _box(tbm, x_back + sign * (shelf_d - 0.002), (by0 + by1) * 0.5, z + 0.002, 0.003, by1 - by0, 0.002)
                fill_along_y(by0 + 0.02, by1 - 0.02, x_back + sign * shelf_d * 0.88, z + 0.016, sign, k * 9 + i * 4 + int(y0 * 10))
                if (k + i) % 3 == 0 and by1 - by0 > 0.28:
                    shelf_scroll(
                        x_back + sign * (shelf_d * 0.88 + 0.035),
                        by0 + 0.10 + ((i + k) % 3) * 0.07,
                        z + 0.022,
                        0.15,
                        0.021,
                        along_x=False,
                        yaw=-0.20 * (((i + k) % 3) - 1),
                    )
                z += gap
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
    ncuts = (0.0, 0.27, 0.61, 1.0)
    for i, step in enumerate((0.30, 0.42, 0.28)):
        a = nx0 + (nx1 - nx0) * ncuts[i]
        b = nx0 + (nx1 - nx0) * ncuts[i + 1]
        bay_x(a + 0.02, b - 0.02, north_back, 0.42, deck_z + 0.14, z1 - 0.16, -1.0, step)

    # Ground floor: the south end is open under the balcony. North of that,
    # shelves run up to the soffit and carry the floor. No arch.
    face = wall_x + wall_t * 0.5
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
        _box(stock_bm, (fx0 + fx1) * 0.5, (fy0 + fy1) * 0.5, z, fx1 - fx0 - 0.04, fy1 - fy0 - 0.08, 0.008)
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
            # Aged rolls fill the gap, noses out past the lip.
            roll_bundle(fx1 - 0.15, mid - 0.15, z + 0.006, 0.0, 300 + k, count=2, reach=0.06)
        elif k % 3 == 2:
            fill_along_y(fy0 + 0.08, fy1 - 0.28, fx1 - 0.02, z + 0.018, 1.0, 40 + k)
            roll_bundle(fx1 - 0.15, fy1 - 0.17, z + 0.006, 0.0, 320 + k, count=3, reach=0.05)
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
    _box(tbm, wall_x, (up_s + door_y0) * 0.5, (deck_z + z1) * 0.5, wall_t, door_y0 - up_s, z1 - deck_z)
    # Finished south end of the cross wall, carried down onto the ground post.
    _box(tbm, wall_x + 0.02, up_s + 0.03, (deck_z - 0.22 + z1) * 0.5, wall_t + 0.08, 0.12, z1 - deck_z + 0.22)
    # Return wall closing the empty room behind it. Boarded, with rails and stiles.
    ret_x0 = x_w + 0.05
    ret_x1 = wall_x - wall_t * 0.5
    ret_z0 = deck_z - 0.22
    _box(tbm, (ret_x0 + ret_x1) * 0.5, up_s + 0.03, (ret_z0 + z1) * 0.5, ret_x1 - ret_x0, 0.07, z1 - ret_z0)
    for rz in (ret_z0 + 0.09, deck_z + 1.02, deck_z + 2.06, z1 - 0.20):
        _box(tbm, (ret_x0 + ret_x1) * 0.5, up_s - 0.012, rz, ret_x1 - ret_x0, 0.024, 0.11)
    ret_n = 4
    for i in range(ret_n + 1):
        rx = ret_x0 + 0.05 + (ret_x1 - ret_x0 - 0.10) * i / ret_n
        _box(tbm, rx, up_s - 0.010, (ret_z0 + z1) * 0.5, 0.075, 0.020, z1 - ret_z0)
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
    _box(tbm, face + shelf_d * 0.5, (door_y0 + door_y1) * 0.5, head_z, shelf_d * 0.96, door_w - 0.06, 0.006)
    fill_along_y(door_y0 + 0.05, door_y1 - 0.05, face + shelf_d * 0.9, head_z + 0.02, 1.0, 3)
    z = head_z + 0.36
    k = 0
    while z < z1 - 0.22:
        _box(tbm, face + shelf_d * 0.5, (door_y0 + door_y1) * 0.5, z, shelf_d * 0.96, door_w - 0.08, 0.006)
        fill_along_y(door_y0 + 0.05, door_y1 - 0.05, face + shelf_d * 0.9, z + 0.02, 1.0, 11 + k)
        z += 0.36
        k += 1
    bay_cuts = (0.0, 0.26, 0.58, 1.0)
    s0, s1 = up_s + 0.12, door_y0 - 0.1
    for i, step in enumerate((0.30, 0.40, 0.28)):
        a = s0 + (s1 - s0) * bay_cuts[i]
        b = s0 + (s1 - s0) * bay_cuts[i + 1]
        bay_y(a + 0.02, b - 0.02, face, shelf_d, deck_z + 0.16, z1 - 0.18, 1.0, step)

    # South wall of the walkway. The cases stand proud of the plaster.
    # Skip them when the deck stops north of the rear door, or they hang
    # in front of the tapestry.
    if deck_s < y_s + 0.80:
        bay_x(face + shelf_d + 0.12, gal_e - 0.08, y_s + 0.03, 0.78, deck_z + 0.16, z1 - 0.18, 1.0, 0.36)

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
    lid_bm = bmesh.new()

    def _turned_leg(lx, ly, stout=False):
        # The south customer leg stays thick through the waist so the panel end
        # cannot show beside the turning. The narrowest ring stays wider than
        # the board inset, so the corner reads as one leg from the front.
        profile = (
            (
                (0.09, 0.248, 0.20),
                (0.26, 0.240, 0.20),
                (0.46, 0.268, 0.26),
                (0.68, 0.244, 0.20),
                (0.86, 0.256, 0.20),
                (0.99, 0.240, 0.16),
            )
            if stout
            else (
                (0.08, 0.09, 0.14),
                (0.22, 0.05, 0.14),
                (0.42, 0.1, 0.22),
                (0.62, 0.046, 0.14),
                (0.78, 0.078, 0.16),
                (0.94, 0.055, 0.14),
            )
        )
        for zc, rad, hh in profile:
            _cyl(counter_bm, lx, ly, zc, rad, hh)

    # Customer corners keep one turned leg each. The south staff corner has no
    # post: a full-depth board there sat beside the customer leg and read as a
    # second south leg from the entrance. A low plinth and an under-lid rail
    # carry the leaf instead.
    face_x = cx + depth * 0.5 + 0.012
    leg_x_e = cx + depth * 0.5 - 0.02
    leg_x_w = cx - depth * 0.5 + 0.08
    # South customer leg is the corner. The turning sits on the board face
    # instead of standing a full radius in front of it, so the entrance sees
    # one leg and the front boards disappear into the waist.
    south_leg_x = face_x - 0.210
    # Keep the wider turning under the south lip of the top.
    south_leg_y = y_south + 0.155
    _turned_leg(south_leg_x, south_leg_y, stout=True)
    _turned_leg(leg_x_e, y_north - 0.1)
    _turned_leg(leg_x_w, y_north - 0.1)
    _box(counter_bm, cx - depth * 0.5 + 0.12, y_south + 0.10, 0.05, 0.16, 0.10, 0.10)
    # The leaf swings up. Boards stop at the hinge so the open lid leaves a walk-through.
    # The south turning stays at the customer corner. The customer face
    # stays behind the leg, so the entrance sees the turning cover the
    # board end instead of a board standing beside the post.
    board_y0 = hinge_y + 0.02
    skin = -0.142
    panel_y0, panel_y1 = board_y0, y_north - 0.06
    panel_top = top_z - 0.08
    panel_bot = 0.20
    panel_h = panel_top - panel_bot
    panel_z = (panel_top + panel_bot) * 0.5
    span = panel_y1 - panel_y0
    mid_y = (panel_y0 + panel_y1) * 0.5
    # Solid customer face. Without it the south end panel reads as a board
    # standing beside the turned post.
    _box(counter_bm, face_x - 0.022 + skin, mid_y, panel_z, 0.036, span, panel_h)
    # Shaped plinth runs into the south leg and stops inside the turning.
    plinth_y0 = board_y0
    plinth_span = panel_y1 - plinth_y0
    plinth_mid = (plinth_y0 + panel_y1) * 0.5
    # Plinth stays on the board face. A deeper plinth stuck out past the waist
    # and read as a board beside the turned leg.
    _box(counter_bm, face_x - 0.028 + skin, plinth_mid, 0.045, 0.048, plinth_span, 0.09)
    _box(counter_bm, face_x - 0.030 + skin, plinth_mid, 0.105, 0.044, plinth_span, 0.04)
    _box(counter_bm, face_x - 0.026 + skin, plinth_mid, 0.145, 0.046, plinth_span, 0.03)
    # South end of the fixed counter closes just north of the hinge.
    # A board under the leaf would block the walk-through once the lid opens.
    south_end_x0 = cx - depth * 0.5 + 0.05
    south_end_x1 = cx - 0.02
    _box(
        counter_bm,
        (south_end_x0 + south_end_x1) * 0.5,
        hinge_y + 0.04,
        panel_z,
        south_end_x1 - south_end_x0,
        0.034,
        panel_h,
    )
    # North corner post stands proud of the frame. The south corner is the
    # turned leg alone, with no stile beside it.
    py = panel_y1 + 0.01
    _box(counter_bm, face_x + 0.012 + skin, py, (0.16 + panel_top) * 0.5, 0.09, 0.075, panel_top - 0.12)
    _box(counter_bm, face_x + 0.02 + skin, py, panel_top + 0.01, 0.10, 0.085, 0.04)
    # Substantial frame around a recessed panel. The south end is closed by
    # the turned leg, so only the north stile is built.
    frame_x = face_x + 0.004 + skin
    _box(counter_bm, frame_x, mid_y, panel_top - 0.025, 0.055, span - 0.08, 0.05)
    _box(counter_bm, frame_x, mid_y, panel_bot + 0.025, 0.055, span - 0.08, 0.05)
    _box(counter_bm, frame_x, panel_y1 - 0.03, panel_z, 0.055, 0.05, panel_h - 0.04)
    # Inner bead, then the panel set back so the recess catches light.
    _box(ibm, face_x - 0.028 + skin, mid_y, panel_z, 0.028, span - 0.18, panel_h - 0.12)
    _box(ibm, face_x - 0.012 + skin, mid_y, panel_top - 0.055, 0.016, span - 0.20, 0.018)
    _box(ibm, face_x - 0.012 + skin, mid_y, panel_bot + 0.055, 0.016, span - 0.20, 0.018)
    # Worn oak where hands and feet meet the paint.
    _box(counter_bm, face_x + 0.01 + skin, panel_y0 + 0.08, 0.07, 0.03, 0.06, 0.04)
    _box(counter_bm, face_x + 0.01 + skin, panel_y1 - 0.08, 0.07, 0.03, 0.06, 0.04)
    _box(counter_bm, cx + depth * 0.5 - 0.01, mid_y, top_z + 0.028, 0.03, span * 0.55, 0.012)
    # Fascia fills the slot between the side and the fixed top, north of the hinge.
    fascia_y0 = board_y0
    _box(counter_bm, face_x - 0.02 + skin, (fascia_y0 + y_north) * 0.5, top_z - 0.02, 0.04, y_north - fascia_y0 - 0.04, 0.07)
    _box(counter_bm, cx, (hinge_y + y_north) * 0.5, top_z - 0.04, depth - 0.14, y_north - hinge_y - 0.1, 0.04)
    # Layered oak top. The south leaf is a separate lid so it can swing up.
    # Nothing is built under that leaf, so an open lid leaves a passage.
    _box(lid_bm, cx, (y_south + hinge_y) * 0.5, top_z - 0.028, depth + 0.02, hinge_y - y_south + 0.01, 0.028)
    _box(counter_bm, cx, (hinge_y + y_north) * 0.5, top_z - 0.028, depth + 0.02, y_north - hinge_y + 0.01, 0.028)
    _box(lid_bm, cx, (y_south + hinge_y) * 0.5, top_z, depth - 0.02, hinge_y - y_south - 0.02, 0.042)
    _box(counter_bm, cx, (hinge_y + y_north) * 0.5, top_z, depth - 0.02, y_north - hinge_y - 0.02, 0.042)
    _box(lid_bm, face_x - 0.02, (y_south + hinge_y) * 0.5, top_z - 0.02, 0.04, hinge_y - y_south - 0.06, 0.07)
    # Board joints across the closed leaf, and softened customer corners.
    joint_y = hinge_y + 0.18
    while joint_y < y_north - 0.16:
        _box(counter_bm, cx, joint_y, top_z + 0.022, depth - 0.08, 0.008, 0.006)
        joint_y += 0.28
    _box_rot(lid_bm, cx + depth * 0.5 - 0.012, (y_south + hinge_y) * 0.5, top_z + 0.016, 0.018, hinge_y - y_south - 0.08, 0.018, (0.0, 0.78, 0.0))
    _box_rot(lid_bm, cx + depth * 0.5 + 0.004, (y_south + hinge_y) * 0.5, top_z - 0.01, 0.014, hinge_y - y_south - 0.08, 0.014, (0.0, 0.78, 0.0))
    _box_rot(counter_bm, cx + depth * 0.5 - 0.012, (hinge_y + y_north) * 0.5, top_z + 0.016, 0.018, y_north - hinge_y - 0.1, 0.018, (0.0, 0.78, 0.0))
    _box_rot(counter_bm, cx + depth * 0.5 + 0.004, (hinge_y + y_north) * 0.5, top_z - 0.01, 0.014, y_north - hinge_y - 0.1, 0.014, (0.0, 0.78, 0.0))
    for hy in (hinge_y - 0.5, hinge_y - 0.06):
        _box(lid_bm, cx - depth * 0.28, hy, top_z + 0.02, 0.05, 0.045, 0.028)
    print("LID", round(cx, 3), round(y_south, 3), round(hinge_y, 3), round(top_z, 3), round(depth, 3), flush=True)
    # Carved maker's emblem: a wand, a curling shaving, and a cartouche.
    # Gilt relief stands proud of the green panel so the entrance light catches it.
    gx = face_x + 0.010 + skin
    gy = mid_y
    _box(gbm, gx, gy, panel_z, 0.018, 0.58, 0.36)
    _box(gbm, gx + 0.012, gy, panel_z, 0.016, 0.50, 0.28)
    _box_rot(gbm, gx + 0.024, gy - 0.02, panel_z + 0.01, 0.022, 0.40, 0.028, (0.0, 0.0, 0.55))
    turns, n = 1.35, 22
    for i in range(n):
        t = i / (n - 1)
        ang = t * turns * math.tau
        r = 0.045 + 0.13 * t
        _box(gbm, gx + 0.028, gy + 0.1 + math.cos(ang) * r, panel_z - 0.02 + math.sin(ang) * r * 0.72, 0.020, 0.032, 0.032)
    _box(gbm, gx + 0.024, gy - 0.16, panel_z - 0.09, 0.018, 0.14, 0.024)
    _box(gbm, gx + 0.024, gy + 0.16, panel_z + 0.10, 0.018, 0.14, 0.024)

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
    # Leave a clear gap at the lamp cabinet's west end. The lean closes part of it.
    nx0, nx1 = gal_e - 2.08, gal_e - 1.42
    nyc, nyf = along_wall(nx0, nx1, -12.30, 0.6, deck_z - 0.02, -1.0)
    gap = 0.06
    dw = (nx1 - nx0) * 0.5 - gap
    for col in (nx0 + dw * 0.5 + 0.03, nx1 - dw * 0.5 - 0.03):
        for dz in (0.28, 0.52, 0.76):
            _box(tbm, col, nyf - 0.015, dz, dw - 0.04, 0.04, 0.18)
            _box(tbm, col, nyf - 0.045, dz, 0.06, 0.02, 0.032)
    z = 1.12
    while z < deck_z - 0.28:
        # Shelf ends stay inside the side panels, one thickness, with a front lip.
        _box(tbm, (nx0 + nx1) * 0.5, nyc, z, nx1 - nx0 - 0.12, 0.50, 0.032)
        _box(tbm, (nx0 + nx1) * 0.5, nyf - 0.01, z + 0.018, nx1 - nx0 - 0.16, 0.02, 0.024)
        fill_along_x(nx0 + 0.1, nx1 - 0.1, nyf - 0.02, z + 0.016, -1.0, int(z * 10))
        z += 0.30
    # East end stile covers the shelf ends that face the lamp cabinet.
    _box(tbm, nx1 - 0.006, nyc, (1.08 + deck_z) * 0.5, 0.04, 0.56, deck_z - 1.16)
    _box(tbm, nx1 + 0.012, nyf - 0.01, (1.08 + deck_z) * 0.5, 0.028, 0.03, deck_z - 1.22)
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
    # Sit the chest south of the lid. Its north face used to reach under the
    # leaf and block the walk-through once the lid opened.
    sx1 = cx - depth * 0.5 - 0.04 + 0.22
    sx0 = sx1 - cab_w
    sy1 = y_south - 0.12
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
        # The east end keeps its full collar. The west collar is swept later and
        # stopped on the side panel, so this ring is not left open on the west.
        if end_x == col_x:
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
        """Thick curved cheek. Shared vertices, closed at both ends."""
        r_out, r_in = col_r + 0.01, col_r - 0.045
        # Seat the cheek on the cabinet top so the join has no open step.
        z_lo, z_hi = ktop - 0.008, cab_top - 0.03
        outer_lo, outer_hi, inner_lo, inner_hi = [], [], [], []
        for i in range(steps + 1):
            ang = a0 + (a1 - a0) * i / steps
            ox = end_x + math.cos(ang) * r_out
            oy = col_y + math.sin(ang) * r_out
            ix = end_x + math.cos(ang) * r_in
            iy = col_y + math.sin(ang) * r_in
            outer_lo.append(lamp_bm.verts.new((ox, oy, z_lo)))
            outer_hi.append(lamp_bm.verts.new((ox, oy, z_hi)))
            inner_lo.append(lamp_bm.verts.new((ix, iy, z_lo)))
            inner_hi.append(lamp_bm.verts.new((ix, iy, z_hi)))
        for i in range(steps):
            lamp_bm.faces.new((outer_lo[i], outer_lo[i + 1], outer_hi[i + 1], outer_hi[i]))
            lamp_bm.faces.new((inner_lo[i + 1], inner_lo[i], inner_hi[i], inner_hi[i + 1]))
            lamp_bm.faces.new((outer_hi[i], outer_hi[i + 1], inner_hi[i + 1], inner_hi[i]))
            lamp_bm.faces.new((outer_lo[i + 1], outer_lo[i], inner_lo[i], inner_lo[i + 1]))
        for end in (0, steps):
            lamp_bm.faces.new((outer_lo[end], inner_lo[end], inner_hi[end], outer_hi[end]))

    # Framed bookcase above the drawer case. The east end keeps its curved cheek.
    # The west end is a flat side panel: the neighbour used to bury a wrapped cheek.
    _arc_cheek(col_x, -1.15, 1.45)
    _box(lamp_bm, (west_x + col_x) * 0.5, wy1 - 0.02, (ktop + cab_top) * 0.5, col_x - west_x + 0.1, 0.036, cab_top - ktop - 0.04)
    shelf_back = wy1 - 0.05
    shelf_front = col_y - 0.02
    shelf_y = (shelf_back + shelf_front) * 0.5
    shelf_d = shelf_back - shelf_front
    _box(lamp_bm, (west_x + col_x) * 0.5, col_y, cab_top - 0.015, col_x - west_x + col_r * 1.7, col_r * 1.7, 0.04)
    _box(lamp_bm, (west_x + col_x) * 0.5, shelf_front, cab_top - 0.06, col_x - west_x, 0.03, 0.05)
    # West end. The round collar meets a side panel, so the collar stops on a
    # turned timber end of the same radius and height, and the shelves seat in the panel.
    west_face = west_x - col_r
    ring_r = col_r + 0.03
    ring_h = 0.05
    ring_z = ktop - 0.02
    ring_bot = ring_z - ring_h * 0.5
    # Thick enough that the leaned shelf ends stay buried in the side.
    panel_t = 0.078
    # Panel stands just west of the cylinder so the west view reads the side, not the curve.
    panel_outer = west_x - ring_r - 0.006
    panel_inner = panel_outer + panel_t
    panel_x = (panel_outer + panel_inner) * 0.5
    # Carry the panel south past the collar so the round trim dies into the side.
    panel_y0 = col_y - ring_r - 0.018
    panel_y1 = wy1 - 0.004
    panel_yc = (panel_y0 + panel_y1) * 0.5
    panel_d = panel_y1 - panel_y0
    # Lower west stile covers the collar's front and back, aligned with the panel above.
    _box(lamp_bm, panel_x, col_y, (0.18 + ring_bot) * 0.5, panel_t, ring_r * 2.0 + 0.02, ring_bot - 0.18)
    # Seat the upper case on the cabinet top, kept inside the side panel.
    _box(lamp_bm, panel_x + 0.004, panel_yc, ktop + 0.012, panel_t - 0.016, panel_d - 0.02, 0.036)
    _box(lamp_bm, (west_x + col_x) * 0.5, col_y - col_r + 0.01, ktop + 0.008, col_x - west_x, 0.04, 0.032)
    # Side panel from the bottom of the collar up to the top, full depth of the case.
    _box(lamp_bm, panel_x, panel_yc, (ring_bot + cab_top) * 0.5, panel_t, panel_d, cab_top - ring_bot)
    # Front stile. Shelf ends and lips stop inside it.
    stile_y = shelf_front - 0.006
    _box(lamp_bm, panel_x + 0.002, stile_y, (ring_bot + cab_top) * 0.5, panel_t - 0.008, 0.052, cab_top - ring_bot)
    # West collar runs along the room side and dies into the side panel.
    # The cut is closed with a round return of the same radius, not a square block.
    bead = 0.026
    collar_r = col_r + 0.012
    # Stop where the bead meets the east face of the panel, then overlap it.
    meet = (panel_inner - west_x) / collar_r
    meet = max(-1.0, min(1.0, meet))
    stop_ang = -math.acos(meet) - 0.14
    _bead_arc(lamp_bm, west_x, col_y, ring_z, collar_r, bead, -0.15, stop_ang, steps=24, sides=16)
    stop_x = west_x + math.cos(stop_ang) * collar_r
    stop_y = col_y + math.sin(stop_ang) * collar_r
    # Round return from the cut into the panel, same radius as the bead.
    plug_x0 = panel_outer + 0.008
    plug_x1 = stop_x + 0.020
    _disc_x(
        lamp_bm,
        (plug_x0 + plug_x1) * 0.5,
        stop_y,
        ring_z,
        bead,
        max(0.024, plug_x1 - plug_x0),
        segments=16,
    )
    start_ang = -0.15
    _disc_x(
        lamp_bm,
        west_x + math.cos(start_ang) * collar_r + 0.004,
        col_y + math.sin(start_ang) * collar_r,
        ring_z,
        bead,
        0.016,
        segments=16,
    )
    shelf_t = 0.032
    # West ends housed well inside the side panel, including the lean.
    lamp_x0 = panel_inner - 0.03
    lamp_x1 = col_x - 0.05
    shelf_w = lamp_x1 - lamp_x0
    shelf_mid = (lamp_x0 + lamp_x1) * 0.5
    z = ktop + 0.34
    while z < cab_top - 0.14:
        # One thickness. The west end is housed inside the side panel.
        _box(lamp_bm, shelf_mid, shelf_y, z, shelf_w, shelf_d - 0.04, shelf_t)
        # Front lip stops inside the west stile so the shelf end stays housed.
        lip_x0 = lamp_x0 + 0.01
        _box(lamp_bm, (lip_x0 + lamp_x1) * 0.5, shelf_front + 0.012, z + 0.018, lamp_x1 - lip_x0, 0.02, 0.026)
        _box(lamp_bm, lamp_x1 + 0.006, shelf_y, z, 0.02, shelf_d - 0.06, shelf_t)
        fill_along_x(lamp_x0 + 0.04, lamp_x1 - 0.06, shelf_front, z + 0.016, -1.0, int(z * 30))
        z += 0.26 + (int(z * 10) % 4) * 0.025
    for i, ox in enumerate((0.0, 0.045, 0.09)):
        painted_box(cbm, ccol, col_x - 0.28 + ox, shelf_y, ktop + 0.5, 0.03, 0.12, 0.26, (0.28, 0.16, 0.1) if i != 1 else (0.4, 0.22, 0.12))
    _box(gbm, col_x - 0.08, shelf_y, ktop + 0.68, 0.045, 0.045, 0.018)
    _ball(gbm, col_x - 0.08, shelf_y, ktop + 0.76, 0.065)
    # The north cabinet stops under the balcony. The wall above it, and the
    # stretch from the balcony's east shelf to the shop shelves, stay empty
    # unless these runs close them. East of the balcony edge the shelves can
    # rise to the ceiling. Under the deck they stop at the soffit.
    shop_x0 = cab_east + 0.04
    above_x0 = gal_e + 0.02
    above_x1 = min(shop_x0 + 0.08, x_e - 0.42)
    if above_x1 - above_x0 > 0.42:
        # Start just over the cabinet so the wall above it is shelved, and carry
        # the run east until it meets the shop shelves.
        bay_x(above_x0, above_x1, north_back, 0.42, cab_top + 0.02, z1 - 0.16, -1.0, 0.28)
        print("NORTHGAP", round(above_x0, 3), round(above_x1, 3), round(cab_top, 3), flush=True)
    # Under the deck the cabinet nearly meets the soffit. Shallow shelves
    # close that strip without dropping into the walking height.
    under_x0 = max(west_x - col_r, gal_e - 1.15)
    under_x1 = gal_e - 0.02
    if under_x1 - under_x0 > 0.28 and deck_z - cab_top > 0.10:
        shelf_z = cab_top + 0.06
        _box(tbm, (under_x0 + under_x1) * 0.5, north_back - 0.17, shelf_z, under_x1 - under_x0, 0.32, 0.03)
        fill_along_x(under_x0 + 0.04, under_x1 - 0.04, north_back - 0.30, shelf_z + 0.016, -1.0, 19)
        if deck_z - cab_top > 0.22:
            shelf_z2 = cab_top + 0.18
            _box(tbm, (under_x0 + under_x1) * 0.5, north_back - 0.16, shelf_z2, under_x1 - under_x0, 0.30, 0.028)
            fill_along_x(under_x0 + 0.04, under_x1 - 0.04, north_back - 0.28, shelf_z2 + 0.016, -1.0, 23)
        print("NORTHUNDER", round(under_x0, 3), round(under_x1, 3), round(cab_top, 3), flush=True)
    # East cheek of the cabinet, from the cabinet shelves up past the balcony
    # rail, until the run meets the shop shelves.
    cheek_x0 = cab_east - 0.22
    cheek_x1 = shop_x0 + 1.05
    if cheek_x1 - cheek_x0 > 0.32:
        bay_x(cheek_x0, cheek_x1, north_back, 0.42, ktop + 0.08, cab_top - 0.02, -1.0, 0.26)
        bay_x(cheek_x0, cheek_x1, north_back, 0.42, cab_top + 0.02, z1 - 0.16, -1.0, 0.28)
        print("CHEEK", round(cheek_x0, 3), round(cheek_x1, 3), flush=True)

    # Working surface. The writing group sits south of a clear presentation area.
    tz = top_z + 0.04
    # Open ledger with page edges and faint entries.
    painted_box(sbm, scol, cx - 0.06, hinge_y + 0.42, tz + 0.008, 0.32, 0.22, 0.014, (0.62, 0.54, 0.40))
    painted_box(sbm, scol, cx - 0.06, hinge_y + 0.42, tz + 0.020, 0.30, 0.20, 0.010, (0.78, 0.72, 0.58))
    for edge in range(4):
        painted_box(sbm, scol, cx - 0.06, hinge_y + 0.42, tz + 0.014 + edge * 0.0018, 0.292 - edge * 0.004, 0.196, 0.0016, (0.70, 0.64, 0.50), thin=True)
    for li, ly in enumerate((hinge_y + 0.36, hinge_y + 0.40, hinge_y + 0.44, hinge_y + 0.48)):
        painted_box(sbm, scol, cx - 0.08, ly, tz + 0.026, 0.14, 0.004, 0.0016, (0.22, 0.16, 0.12), thin=True)
        painted_box(sbm, scol, cx - 0.02, ly + 0.012, tz + 0.026, 0.08, 0.0035, 0.0016, (0.28, 0.22, 0.16), thin=True)
    painted_box(sbm, scol, cx - 0.06, hinge_y + 0.42, tz + 0.006, 0.022, 0.18, 0.018, (0.28, 0.18, 0.12))
    # Irregular slips.
    painted_box(sbm, scol, cx + 0.14, hinge_y + 0.58, tz + 0.003, 0.09, 0.06, 0.0024, (0.80, 0.74, 0.60), thin=True)
    painted_box(sbm, scol, cx + 0.20, hinge_y + 0.66, tz + 0.003, 0.07, 0.05, 0.0024, (0.76, 0.70, 0.56), thin=True)
    painted_box(sbm, scol, cx + 0.11, hinge_y + 0.70, tz + 0.003, 0.055, 0.04, 0.0022, (0.74, 0.68, 0.54), thin=True)
    # Open case within the keeper's reach: body, recessed lining, fitted wand, lid set beside it.
    case_x, case_y = cx - 0.22, hinge_y + 0.92
    case_rgb = (0.72, 0.52, 0.34)
    painted_box(sbm, scol, case_x, case_y, tz + 0.016, 0.11, 0.34, 0.024, case_rgb)
    painted_box(sbm, scol, case_x, case_y - 0.158, tz + 0.034, 0.11, 0.014, 0.028, tuple(c * 0.8 for c in case_rgb), thin=True)
    painted_box(sbm, scol, case_x, case_y + 0.158, tz + 0.034, 0.11, 0.014, 0.028, tuple(c * 0.8 for c in case_rgb), thin=True)
    painted_box(sbm, scol, case_x - 0.049, case_y, tz + 0.034, 0.014, 0.32, 0.028, tuple(c * 0.8 for c in case_rgb), thin=True)
    painted_box(sbm, scol, case_x + 0.049, case_y, tz + 0.034, 0.014, 0.32, 0.028, tuple(c * 0.8 for c in case_rgb), thin=True)
    painted_box(sbm, scol, case_x, case_y, tz + 0.026, 0.078, 0.28, 0.008, (0.34, 0.16, 0.14), thin=True)
    wand = bmesh.ops.create_cone(sbm, cap_ends=True, segments=8, radius1=0.0065, radius2=0.0032, depth=0.26)
    wand_rot = mathutils.Euler((1.5708, 0.0, 0.0), "XYZ").to_matrix()
    for vert in wand["verts"]:
        vert.co = wand_rot @ vert.co
        vert.co.x += case_x
        vert.co.y += case_y
        vert.co.z += tz + 0.034
    wand_faces = {loop_face for vert in wand["verts"] for loop_face in vert.link_faces}
    for loop_face in wand_faces:
        for loop in loop_face.loops:
            loop[scol] = (0.16, 0.09, 0.05, 1.0)
            loop[suv].uv = (0.02, 0.015)
    painted_box(sbm, scol, case_x + 0.13, case_y + 0.01, tz + 0.012, 0.10, 0.32, 0.016, tuple(min(1.0, c * 1.05) for c in case_rgb))
    painted_box(sbm, scol, case_x + 0.13, case_y + 0.01, tz + 0.022, 0.086, 0.30, 0.004, tuple(c * 0.72 for c in case_rgb), thin=True)
    # Handling wear along the customer edge.
    painted_box(sbm, scol, cx + depth * 0.5 - 0.03, (hinge_y + y_north) * 0.5, top_z + 0.022, 0.04, 0.7, 0.003, (0.30, 0.22, 0.14), thin=True)
    # Desk lamp on the drawer-cabinet top, toward the room so the base and
    # shade clear the foreground post. A ledger sits beside it.
    dx = col_x - 0.06
    dy = col_y - col_r + 0.16
    dz = ktop + 0.28
    _cyl(gbm, dx, dy, ktop + 0.018, 0.055, 0.028, segments=14)
    _cyl(gbm, dx, dy, ktop + 0.04, 0.038, 0.02, segments=12)
    _cyl(gbm, dx, dy, ktop + 0.14, 0.012, 0.18, segments=10)
    _cyl(gbm, dx, dy, ktop + 0.24, 0.018, 0.028, segments=10)
    painted_box(cbm, ccol, dx - 0.18, dy + 0.02, ktop + 0.03, 0.16, 0.11, 0.02, (0.52, 0.44, 0.3))
    # Stool on the customer side, south of the approach.
    stool_x, stool_y = cx + depth * 0.5 + 1.2, -15.63
    for sx, sy in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        _box(tbm, stool_x + sx * 0.1, stool_y + sy * 0.1, 0.22, 0.035, 0.035, 0.4)
    _box(tbm, stool_x, stool_y, 0.45, 0.32, 0.32, 0.04)
    # Coat stand south of the counter, against the south wall and just east of the tall cabinet.
    sc_w, sc_d, sc_h = 1.22, 0.42, 2.68
    sc_x1 = min(cx + 0.95, x_e - 1.46)
    sc_x0 = sc_x1 - sc_w
    coat_x, coat_y = sc_x1 + 0.36, y_s + 0.42
    # Turned pole on three curved feet, with a finial and curled hooks.
    lathe(tbm, coat_x, coat_y, 0.0, (
        (0.215, 0.010), (0.235, 0.026), (0.27, 0.034), (0.30, 0.052), (0.34, 0.060), (0.37, 0.040), (0.42, 0.030),
        (0.60, 0.026), (0.78, 0.034), (0.82, 0.048), (0.86, 0.034), (0.92, 0.026), (1.30, 0.024), (1.40, 0.030),
        (1.45, 0.046), (1.50, 0.052), (1.55, 0.040), (1.60, 0.027), (1.66, 0.030), (1.70, 0.048), (1.75, 0.052),
        (1.80, 0.034), (1.83, 0.020), (1.86, 0.034), (1.90, 0.040), (1.94, 0.030), (1.97, 0.010),
    ), segments=12)
    for k in range(3):
        ang = 0.5 + k * math.tau / 3
        ca, sa = math.cos(ang), math.sin(ang)
        tube(
            tbm,
            [(coat_x + ca * r, coat_y + sa * r, hz) for r, hz in (
                (0.030, 0.33), (0.085, 0.385), (0.150, 0.375), (0.215, 0.300), (0.262, 0.200), (0.292, 0.135), (0.322, 0.115),
            )],
            (0.030, 0.029, 0.027, 0.025, 0.022, 0.021, 0.024),
            sides=8,
        )
        _cyl(tbm, coat_x + ca * 0.322, coat_y + sa * 0.322, 0.100, 0.030, 0.022, segments=10)
    hook_tips = []
    for ang, reach, hook_z in ((0.635, 0.30, 1.70), (2.506, 0.30, 1.70), (3.90, 0.21, 1.70), (5.50, 0.21, 1.70), (1.57, 0.16, 1.46), (4.71, 0.16, 1.46)):
        ca, sa = math.cos(ang), math.sin(ang)
        tube(
            tbm,
            [(coat_x + ca * reach * r, coat_y + sa * reach * r, hook_z + dz) for r, dz in (
                (0.12, -0.05), (0.40, -0.075), (0.72, -0.060), (0.96, -0.010), (1.02, 0.050), (0.93, 0.090), (0.82, 0.082),
            )],
            (0.015, 0.014, 0.013, 0.012, 0.011, 0.010, 0.011),
            sides=6,
        )
        _ball(gbm, coat_x + ca * reach * 0.80, coat_y + sa * reach * 0.80, hook_z + 0.078, 0.015)
        hook_tips.append((coat_x + ca * reach * 0.62, coat_y + sa * reach * 0.62, hook_z - 0.050))

    def hung_garment(hx, hy, hz, width, length, rgb, seed, open_front=False):
        """A garment on a hook: gathered at the loop, falling in deep folds toward the room."""
        rnd = random.Random(seed)
        p1, p2 = rnd.uniform(0.0, math.tau), rnd.uniform(0.0, math.tau)
        folds = 4.2 + rnd.uniform(-0.4, 0.5)

        def point(u, t):
            grow = min(1.0, t / 0.22)
            grow = grow * grow * (3.0 - 2.0 * grow)
            half = 0.020 + (width * 0.5 - 0.020) * grow + 0.045 * max(0.0, t - 0.70) / 0.30
            c = u - 0.5
            phase = math.tau * folds * u + p1 + 0.7 * math.sin(t * 3.0 + p2)
            wave = math.sin(phase) + 0.3 * math.sin(2.0 * phase + p2)
            lit = 0.5 + 0.5 * max(-1.0, min(1.0, wave / 1.15))
            depth = (0.014 + 0.085 * grow * (0.7 + 0.3 * t)) * lit
            # Shoulders stand off the pole. The edges fall back a little.
            wrap = 0.035 * grow * (1.0 - (2.0 * c) ** 2)
            px = hx + c * 2.0 * half + 0.010 * wave * grow
            py = hy + 0.012 + depth + wrap + 0.055 * t
            pz = hz - 0.015 - t * length - 0.06 * (0.5 + 0.5 * math.sin(math.tau * u * 1.5 + p1)) * t ** 3
            light = (0.38 + 0.62 * lit ** 0.9) * (1.0 - 0.14 * t)
            if open_front and abs(c) < 0.045 and t > 0.10:
                # The coat hangs open: a strip of dark lining down the front.
                light *= 0.38
            return px, py, pz, light

        cloth_sheet(25, 26, point, rgb, (0.0, 1.0), thick=0.014, rear=0.6)
        # Hanging loop and a rolled collar under it.
        tube(cbm, [(hx, hy + math.cos(k * math.tau / 10) * 0.026, hz + 0.004 + math.sin(k * math.tau / 10) * 0.026) for k in range(10)], 0.007, sides=5, rgb=tuple(c * 0.8 for c in rgb), closed=True)
        collar = []
        for k in range(9):
            ang = math.pi * (-0.15 + 1.30 * k / 8)
            collar.append((hx + math.cos(ang) * 0.062, hy + 0.014 + math.sin(ang) * 0.052, hz - 0.080 - 0.02 * math.sin(ang)))
        tube(cbm, collar, 0.026, sides=7, rgb=tuple(min(1.0, c * 1.12) for c in rgb))

    # A blue cloak and a dark red coat, the way the reference dresses the stand.
    hung_garment(hook_tips[1][0], hook_tips[1][1], hook_tips[1][2], 0.30, 1.16, (0.15, 0.24, 0.40), 11)
    hung_garment(hook_tips[0][0], hook_tips[0][1] + 0.02, hook_tips[0][2], 0.28, 0.98, (0.42, 0.13, 0.11), 23, open_front=True)
    # Cases stacked on the floor beside the south cabinet, clear of the coat stand.
    painted_box(sbm, scol, sc_x0 - 0.22, y_s + 0.28, 0.07, 0.24, 0.18, 0.1, (0.4, 0.24, 0.13))
    painted_box(sbm, scol, sc_x0 - 0.20, y_s + 0.30, 0.16, 0.2, 0.16, 0.08, (0.32, 0.18, 0.1))
    painted_box(sbm, scol, sc_x0 - 0.18, y_s + 0.26, 0.24, 0.18, 0.14, 0.07, (0.28, 0.22, 0.16))

    # Tall cupboard on the south wall. The coat stand stands just east of it.
    south_bm = bmesh.new()
    sc_back = y_s + 0.025
    sc_front = sc_back + sc_d
    sc_cx = (sc_x0 + sc_x1) * 0.5
    sc_cy = (sc_back + sc_front) * 0.5
    _box(south_bm, sc_cx, sc_cy, 0.07, sc_w + 0.06, sc_d + 0.04, 0.14)
    _box(south_bm, sc_cx, sc_cy, 0.16, sc_w + 0.02, sc_d, 0.05)
    _box(south_bm, sc_cx, sc_back + 0.02, sc_h * 0.5, sc_w - 0.04, 0.04, sc_h - 0.2)
    for sx in (sc_x0 + 0.03, sc_x1 - 0.03):
        _box(south_bm, sx, sc_cy, sc_h * 0.5, 0.055, sc_d - 0.02, sc_h - 0.22)
        _box(south_bm, sx, sc_cy, sc_h * 0.48, 0.018, sc_d - 0.14, sc_h - 0.46)
    # Closed storage below, framed doors facing the room.
    door_h = 1.02
    door_z = 0.22 + door_h * 0.5
    for dx0 in (sc_x0 + 0.08, sc_cx + 0.02):
        dw = sc_w * 0.5 - 0.12
        _box(south_bm, dx0 + dw * 0.5, sc_front - 0.012, door_z, dw, 0.024, door_h)
        _box(south_bm, dx0 + dw * 0.5, sc_front + 0.004, door_z, dw - 0.08, 0.012, door_h - 0.10)
        _ball(gbm, dx0 + dw - 0.05, sc_front + 0.02, door_z, 0.012)
    _box(south_bm, sc_cx, sc_cy, 1.30, sc_w + 0.02, sc_d + 0.02, 0.04)
    # Stocked shelves above the closed base.
    shelf_z = 1.52
    while shelf_z < sc_h - 0.22:
        _box(south_bm, sc_cx, sc_cy, shelf_z, sc_w - 0.12, sc_d - 0.06, 0.012)
        _box(south_bm, sc_cx, sc_front - 0.012, shelf_z + 0.008, sc_w - 0.16, 0.010, 0.010)
        fill_n = int(shelf_z * 10)
        cursor = sc_x0 + 0.08
        i = 0
        while cursor < sc_x1 - 0.12 and i < 12:
            n = (fill_n * 7 + i * 13) % 97
            bw = 0.098 + (n % 3) * 0.008
            bh = 0.074 + (n % 3) * 0.008
            yaw = ((n % 5) - 2) * 0.05
            stock_box(cursor + bw * 0.5, sc_cy + ((n % 3) - 1) * 0.008, shelf_z + bh * 0.5 + 0.02, bw, 0.32, bh, n, (0, 1, 0), 0.0)
            stack = bh
            if n % 2 == 0:
                h2 = bh * 0.86
                stock_box(cursor + bw * 0.5 + 0.006, sc_cy, shelf_z + stack + h2 * 0.5 + 0.022, bw * 0.9, 0.30, h2, n + 3, (0, 1, 0), 0.0)
                stack += h2
            if n % 3 == 0:
                h3 = bh * 0.7
                stock_box(cursor + bw * 0.5 - 0.004, sc_cy + 0.01, shelf_z + stack + h3 * 0.5 + 0.024, bw * 0.74, 0.28, h3, n + 6, (0, 1, 0), 0.0)
            cursor += bw + 0.01
            i += 1
        shelf_z += 0.28
    # Modest cornice.
    _box(south_bm, sc_cx, sc_cy, sc_h - 0.03, sc_w + 0.08, sc_d + 0.06, 0.05)
    _box(south_bm, sc_cx, sc_cy, sc_h + 0.02, sc_w + 0.04, sc_d + 0.03, 0.03)
    # Chaotic piles on the cabinet top, kept inside the cornice.
    top_z = sc_h + 0.04
    pile_x = sc_x0 + 0.40
    pile_i = 0
    while pile_x < sc_x1 - 0.28 and pile_i < 7:
        n = 40 + pile_i * 11
        bw = 0.09 + (pile_i % 3) * 0.012
        bh = 0.05 + (pile_i % 2) * 0.012
        yaw = ((pile_i % 5) - 2) * 0.08
        stock_box(pile_x, sc_cy, top_z + bh * 0.5, bw, 0.30, bh, n, (0, 1, 0), 0.0)
        stock_box(pile_x + 0.01, sc_cy - 0.01, top_z + bh + 0.03, bw * 0.88, 0.28, bh * 0.85, n + 2, (0, 1, 0), 0.0)
        if pile_i % 2 == 0:
            stock_box(pile_x - 0.01, sc_cy + 0.015, top_z + bh * 2.0 + 0.02, bw * 0.7, 0.26, bh * 0.7, n + 4, (0, 1, 0), 0.0)
        pile_x += bw + 0.03
        pile_i += 1
    # A flat case laid across the east end of the pile.
    stock_box(sc_x1 - 0.16, sc_cy, top_z + 0.04, 0.11, 0.30, 0.07, 61, (0, 1, 0), 0.0)
    print(
        "SOUTHCAB",
        round(sc_cx, 3),
        round(-sc_cy, 3),
        round(sc_w, 3),
        round(sc_d, 3),
        round(sc_h, 3),
        "coat",
        round(coat_x, 3),
        round(-coat_y, 3),
        flush=True,
    )
    # South wall above the tall cabinet. Kept clear of the coat-stand hooks.
    bay_x(sc_x0 + 0.04, sc_x1 - 0.04, y_s + 0.03, 0.32, sc_h + 0.10, z1 - 0.22, 1.0, 0.36)
    def painted_ball(bm, layer, x, y, z, radius, rgb, bands=None):
        geom = bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=radius)
        for vert in geom["verts"]:
            vert.co.x += x
            vert.co.y += y
            vert.co.z += z
        faces = {loop_face for vert in geom["verts"] for loop_face in vert.link_faces}
        for loop_face in faces:
            col = rgb
            if bands is not None:
                mid_z = sum(v.co.z for v in loop_face.verts) / len(loop_face.verts)
                mid_x = sum(v.co.x for v in loop_face.verts) / len(loop_face.verts)
                if math.sin((mid_z - z) * 18.0) > 0.35 or math.cos((mid_x - x) * 14.0) > 0.55:
                    col = bands
            for loop in loop_face.loops:
                loop[layer] = (*col, 1.0)
                uv_layer = bm.loops.layers.uv.get("UVMap")
                if uv_layer is not None:
                    loop[uv_layer].uv = (0.02, 0.015)

    def brass_ring(cx, cy, cz, radius, tube, tilt=0.0, yaw=0.0, steps=20, sides=6):
        rings = []
        rot = mathutils.Euler((tilt, 0.0, yaw), "XYZ").to_matrix()
        for i in range(steps):
            ang = i * math.tau / steps
            ring = []
            for j in range(sides):
                bang = j * math.tau / sides
                radial = radius + math.cos(bang) * tube
                local = mathutils.Vector((math.cos(ang) * radial, math.sin(bang) * tube, math.sin(ang) * radial))
                world = rot @ local
                ring.append(gbm.verts.new((cx + world.x, cy + world.y, cz + world.z)))
            rings.append(ring)
        for i in range(steps):
            nxt = rings[(i + 1) % steps]
            cur = rings[i]
            for j in range(sides):
                gbm.faces.new((cur[j], nxt[j], nxt[(j + 1) % sides], cur[(j + 1) % sides]))

    def globe_stand(x, y, z, radius=0.09):
        _cyl(gbm, x, y, z + 0.016, radius * 0.85, 0.028, segments=14)
        _cyl(gbm, x, y, z + 0.04, radius * 0.42, 0.022, segments=12)
        _cyl(gbm, x, y, z + 0.09, 0.01, 0.08, segments=8)
        brass_ring(x, y, z + 0.09 + radius, radius + 0.014, 0.005, tilt=0.35)
        _cyl(gbm, x, y - radius - 0.01, z + 0.09 + radius, 0.006, 0.016, segments=6)
        _cyl(gbm, x, y + radius + 0.01, z + 0.09 + radius, 0.006, 0.016, segments=6)

    def scroll_roll(x, y, z, length, radius, upright=False):
        paper = (0.32, 0.26, 0.16)
        curl = (0.36, 0.29, 0.18)
        if upright:
            geom = bmesh.ops.create_cone(sbm, cap_ends=True, segments=10, radius1=radius, radius2=radius * 0.92, depth=length)
            for vert in geom["verts"]:
                vert.co.x += x
                vert.co.y += y
                vert.co.z += z + length * 0.5
            faces = {loop_face for vert in geom["verts"] for loop_face in vert.link_faces}
            for loop_face in faces:
                for loop in loop_face.loops:
                    loop[scol] = (*paper, 1.0)
                    loop[suv].uv = (0.02, 0.015)
            painted_box(sbm, scol, x + radius * 0.7, y, z + length - 0.012, radius * 0.7, 0.004, 0.028, curl, thin=True)
            painted_box(sbm, scol, x, y, z + length * 0.42, radius * 2.3, radius * 2.3, 0.006, (0.42, 0.28, 0.16), thin=True)
            return
        geom = bmesh.ops.create_cone(sbm, cap_ends=True, segments=10, radius1=radius, radius2=radius * 0.9, depth=length)
        rot = mathutils.Euler((0.0, math.pi * 0.5, 0.0), "XYZ").to_matrix()
        for vert in geom["verts"]:
            vert.co = rot @ vert.co
            vert.co.x += x
            vert.co.y += y
            vert.co.z += z
        faces = {loop_face for vert in geom["verts"] for loop_face in vert.link_faces}
        for loop_face in faces:
            for loop in loop_face.loops:
                loop[scol] = (*paper, 1.0)
                loop[suv].uv = (0.02, 0.015)
        painted_box(sbm, scol, x + length * 0.42, y, z + radius * 0.4, 0.03, 0.004, radius * 0.8, curl, thin=True)
        painted_box(sbm, scol, x, y, z, 0.008, radius * 2.4, radius * 2.4, (0.42, 0.28, 0.16), thin=True)

    # Globe on the west end of the south cabinet, and an orb beside the piles.
    globe_stand(sc_x0 + 0.16, sc_cy, top_z, 0.11)
    orb_x, orb_y = sc_x1 - 0.18, sc_cy
    _cyl(gbm, orb_x, orb_y, top_z + 0.02, 0.045, 0.03, segments=10)
    _cyl(gbm, orb_x, orb_y, top_z + 0.06, 0.012, 0.05, segments=8)
    painted_ball(sbm, scol, orb_x, orb_y, top_z + 0.14, 0.055, (0.78, 0.80, 0.76))
    # The south balcony shelf went when the rear-door bay was opened to the
    # roof, so nothing is set at that height on the south wall.

    # Scrolls standing in a cup on the south cabinet, and rolled on the counter.
    cup_x, cup_y = sc_x0 + 0.28, sc_cy
    _cyl(gbm, cup_x, cup_y, top_z + 0.04, 0.04, 0.07, segments=10)
    for i, ox in enumerate((-0.018, 0.0, 0.016)):
        scroll_roll(cup_x + ox, cup_y + (i - 1) * 0.008, top_z + 0.06, 0.16, 0.012, upright=True)
    scroll_roll(cx - 0.30, hinge_y + 0.26, tz + 0.016, 0.18, 0.013)
    scroll_roll(cx - 0.28, hinge_y + 0.30, tz + 0.016, 0.16, 0.012)
    # Extra scrolls, orbs, and a second globe stand. The mapped spheres are
    # seated later, once the art mesh exists.
    scroll_roll(sc_x1 - 0.34, sc_cy + 0.08, top_z + 0.016, 0.20, 0.013)
    scroll_roll(sc_x1 - 0.32, sc_cy - 0.06, top_z + 0.016, 0.17, 0.012)
    cup2_x, cup2_y = cx - 0.22, y_north - 0.28
    _cyl(gbm, cup2_x, cup2_y, tz + 0.04, 0.038, 0.07, segments=10)
    for i, ox in enumerate((-0.016, 0.0, 0.015)):
        scroll_roll(cup2_x + ox, cup2_y + (i - 1) * 0.007, tz + 0.06, 0.15, 0.011, upright=True)
    # Orbs on the lamp-cabinet shelf, the south cabinet, and the north shelves.
    for ox, oy, oz, rad, rgb in (
        (col_x - 0.42, shelf_y, ktop + 0.34 + 0.07, 0.048, (0.62, 0.70, 0.68)),
        (sc_x0 + 0.42, sc_cy, top_z + 0.12, 0.046, (0.55, 0.42, 0.58)),
        (cab_east + 0.32, north_back - 0.28, 1.55, 0.044, (0.48, 0.58, 0.52)),
        (cab_east + 1.15, north_back - 0.28, 2.22, 0.040, (0.62, 0.50, 0.42)),
        (x_e - 1.35, north_back - 0.28, 1.18, 0.038, (0.50, 0.42, 0.56)),
    ):
        _cyl(gbm, ox, oy, oz - rad + 0.01, rad * 0.72, 0.018, segments=10)
        painted_ball(sbm, scol, ox, oy, oz, rad, rgb)
    globe_stand(cx + 0.18, y_north - 0.22, tz, 0.08)
    globe_stand(cab_east + 0.62, north_back - 0.30, 2.05, 0.07)
    globe_stand(cab_east + 1.85, north_back - 0.30, 1.42, 0.062)
    globe_stand(x_e - 1.05, north_back - 0.30, 2.48, 0.058)
    globe_stand(cab_east + 1.22, north_back - 0.30, 1.88, 0.055)
    globe_stand(x_e - 1.72, north_back - 0.30, 1.62, 0.052)
    scroll_roll(cab_east + 0.95, north_back - 0.28, 1.28, 0.18, 0.014)
    scroll_roll(cab_east + 1.48, north_back - 0.28, 2.36, 0.16, 0.013)
    scroll_roll(x_e - 1.48, north_back - 0.28, 1.92, 0.17, 0.013)

    # Inkwell, ink, and quill on the counter, south of the open ledger.
    ink_x, ink_y = cx + 0.18, hinge_y + 0.48
    ink_geom = bmesh.ops.create_cone(sbm, cap_ends=True, segments=12, radius1=0.026, radius2=0.022, depth=0.036)
    for vert in ink_geom["verts"]:
        vert.co.x += ink_x
        vert.co.y += ink_y
        vert.co.z += tz + 0.025
    ink_faces = {loop_face for vert in ink_geom["verts"] for loop_face in vert.link_faces}
    for loop_face in ink_faces:
        for loop in loop_face.loops:
            loop[scol] = (0.16, 0.18, 0.20, 1.0)
            loop[suv].uv = (0.02, 0.015)
    neck = bmesh.ops.create_cone(sbm, cap_ends=True, segments=10, radius1=0.012, radius2=0.01, depth=0.018)
    for vert in neck["verts"]:
        vert.co.x += ink_x
        vert.co.y += ink_y
        vert.co.z += tz + 0.048
    neck_faces = {loop_face for vert in neck["verts"] for loop_face in vert.link_faces}
    for loop_face in neck_faces:
        for loop in loop_face.loops:
            loop[scol] = (0.14, 0.16, 0.18, 1.0)
            loop[suv].uv = (0.02, 0.015)
    cork = bmesh.ops.create_cone(sbm, cap_ends=True, segments=8, radius1=0.009, radius2=0.008, depth=0.014)
    for vert in cork["verts"]:
        vert.co.x += ink_x
        vert.co.y += ink_y
        vert.co.z += tz + 0.062
    cork_faces = {loop_face for vert in cork["verts"] for loop_face in vert.link_faces}
    for loop_face in cork_faces:
        for loop in loop_face.loops:
            loop[scol] = (0.42, 0.30, 0.18, 1.0)
            loop[suv].uv = (0.02, 0.015)
    # Quill: tapered shaft and a flat vane, resting beside the ledger.
    shaft = bmesh.ops.create_cone(sbm, cap_ends=True, segments=6, radius1=0.004, radius2=0.0015, depth=0.16)
    qrot = mathutils.Euler((1.15, 0.15, 0.35), "XYZ").to_matrix()
    for vert in shaft["verts"]:
        vert.co = qrot @ vert.co
        vert.co.x += ink_x + 0.05
        vert.co.y += ink_y + 0.03
        vert.co.z += tz + 0.03
    shaft_faces = {loop_face for vert in shaft["verts"] for loop_face in vert.link_faces}
    for loop_face in shaft_faces:
        for loop in loop_face.loops:
            loop[scol] = (0.78, 0.72, 0.58, 1.0)
            loop[suv].uv = (0.02, 0.015)
    vane = bmesh.ops.create_cone(sbm, cap_ends=True, segments=8, radius1=0.016, radius2=0.002, depth=0.09)
    for vert in vane["verts"]:
        vert.co.y *= 0.12
        vert.co = qrot @ vert.co
        vert.co.x += ink_x + 0.08
        vert.co.y += ink_y + 0.05
        vert.co.z += tz + 0.07
    vane_faces = {loop_face for vert in vane["verts"] for loop_face in vert.link_faces}
    for loop_face in vane_faces:
        for loop in loop_face.loops:
            loop[scol] = (0.86, 0.82, 0.72, 1.0)
            loop[suv].uv = (0.02, 0.015)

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
    # Table south of the rear door, standing clear of the south wall and the
    # door casing. Bulbous turned legs, a drawer in the apron, and a low shelf.
    desk_w, desk_d, desk_h = 0.70, 0.52, 0.76
    desk_x = x_w + 0.30 + desk_d * 0.5
    desk_y = y_s + 0.10 + desk_w * 0.5
    leg_profile = (
        (0.0, 0.030), (0.035, 0.034), (0.05, 0.024), (0.085, 0.022), (0.11, 0.030), (0.125, 0.030), (0.14, 0.022),
        (0.19, 0.030), (0.25, 0.050), (0.31, 0.058), (0.37, 0.050), (0.43, 0.030), (0.455, 0.022), (0.48, 0.032),
        (0.50, 0.032), (0.52, 0.024), (0.56, 0.026),
    )
    leg_dx = desk_d * 0.5 - 0.055
    leg_dy = desk_w * 0.5 - 0.055
    for lx in (-leg_dx, leg_dx):
        for ly in (-leg_dy, leg_dy):
            lathe(tbm, desk_x + lx, desk_y + ly, 0.09, leg_profile, segments=10)
            _box(tbm, desk_x + lx, desk_y + ly, 0.695, 0.072, 0.072, 0.11)
    # Stretchers and the boards they carry.
    for ly in (-leg_dy, leg_dy):
        _box(tbm, desk_x, desk_y + ly, 0.215, leg_dx * 2.0, 0.034, 0.040)
    _box(tbm, desk_x, desk_y, 0.215, 0.034, leg_dy * 2.0, 0.040)
    _box(tbm, desk_x - 0.02, desk_y, 0.242, leg_dx * 2.0 - 0.06, leg_dy * 2.0 - 0.02, 0.014)
    # Apron with a drawer on the room side.
    apron_z = desk_h - 0.085
    _box(tbm, desk_x + leg_dx, desk_y, apron_z, 0.026, leg_dy * 2.0, 0.105)
    _box(tbm, desk_x - leg_dx, desk_y, apron_z, 0.026, leg_dy * 2.0, 0.105)
    _box(tbm, desk_x, desk_y - leg_dy, apron_z, leg_dx * 2.0, 0.026, 0.105)
    _box(tbm, desk_x, desk_y + leg_dy, apron_z, leg_dx * 2.0, 0.026, 0.105)
    _box(tbm, desk_x + leg_dx + 0.016, desk_y, apron_z, 0.012, leg_dy * 2.0 - 0.16, 0.078)
    _box(tbm, desk_x + leg_dx + 0.024, desk_y, apron_z, 0.008, leg_dy * 2.0 - 0.24, 0.046)
    for pull in (-0.11, 0.11):
        _cyl(gbm, desk_x + leg_dx + 0.034, desk_y + pull, apron_z, 0.012, 0.012, segments=8)
    # Top: a thick board with a moulded edge, worn pale at the front.
    _box(tbm, desk_x, desk_y, desk_h - 0.022, desk_d - 0.02, desk_w - 0.02, 0.018)
    _box(tbm, desk_x, desk_y, desk_h, desk_d + 0.05, desk_w + 0.05, 0.030)
    _box(tbm, desk_x, desk_y, desk_h + 0.019, desk_d + 0.02, desk_w + 0.02, 0.008)
    top = desk_h + 0.023
    # Blue gilded casket, the bright thing on the table in the reference.
    box_x, box_y = desk_x - 0.05, desk_y + 0.12
    blue = (0.13, 0.27, 0.50)
    solid_box(cbm, box_x, box_y, top + 0.095, 0.19, 0.20, 0.19, blue)
    solid_box(cbm, box_x, box_y, top + 0.205, 0.205, 0.215, 0.030, (0.10, 0.21, 0.42))
    solid_box(cbm, box_x, box_y, top + 0.232, 0.15, 0.16, 0.026, blue)
    for ez in (top + 0.012, top + 0.178, top + 0.222):
        _box(gbm, box_x, box_y, ez, 0.196, 0.206, 0.010)
    for ex in (-0.093, 0.093):
        for ey in (-0.098, 0.098):
            _box(gbm, box_x + ex, box_y + ey, top + 0.095, 0.012, 0.012, 0.19)
    # Gilt lozenge and studs on the face toward the room.
    _box_rot(gbm, box_x + 0.097, box_y, top + 0.095, 0.004, 0.075, 0.075, (math.pi * 0.25, 0.0, 0.0))
    for ey, ez in ((-0.062, 0.045), (0.062, 0.045), (-0.062, 0.145), (0.062, 0.145)):
        _box(gbm, box_x + 0.097, box_y + ey, top + ez, 0.004, 0.018, 0.018)
    _ball(gbm, box_x, box_y, top + 0.255, 0.016)
    # Small coffer with a rounded lid and a clasp.
    chest_x, chest_y = desk_x + 0.06, desk_y - 0.17
    _box(tbm, chest_x, chest_y, top + 0.045, 0.15, 0.22, 0.09)
    _box(tbm, chest_x, chest_y, top + 0.100, 0.156, 0.226, 0.022)
    _box(tbm, chest_x, chest_y, top + 0.118, 0.12, 0.226, 0.016)
    for ey in (-0.075, 0.075):
        _box(gbm, chest_x, chest_y + ey, top + 0.062, 0.156, 0.014, 0.126)
    _box(gbm, chest_x + 0.078, chest_y, top + 0.078, 0.006, 0.030, 0.040)
    # Wand cases on the coffer and beside it, a candlestick, loose paper, a roll.
    stock_box(chest_x - 0.01, chest_y, top + 0.148, 0.10, 0.26, 0.044, 31, (1, 0, 0), 0.10)
    stock_box(chest_x + 0.005, chest_y + 0.01, top + 0.190, 0.085, 0.24, 0.038, 44, (1, 0, 0), -0.14)
    stock_box(desk_x + 0.17, desk_y + 0.10, top + 0.026, 0.07, 0.25, 0.050, 52, (1, 0, 0), 0.32)
    lathe(gbm, desk_x + 0.17, desk_y + 0.29, top, ((0.0, 0.040), (0.008, 0.040), (0.016, 0.014), (0.05, 0.010), (0.07, 0.018), (0.09, 0.010), (0.13, 0.012), (0.14, 0.026), (0.15, 0.026)), segments=10)
    solid_box(cbm, desk_x + 0.17, desk_y + 0.29, top + 0.20, 0.020, 0.020, 0.10, (0.72, 0.66, 0.50))
    paper_box(desk_x + 0.13, desk_y - 0.02, top + 0.002, 0.17, 0.13, 0.003, (0.60, 0.52, 0.36), yaw=0.35)
    paper_box(desk_x + 0.15, desk_y - 0.04, top + 0.005, 0.15, 0.11, 0.003, (0.56, 0.48, 0.33), yaw=-0.12)
    for ink_i in range(4):
        paper_box(desk_x + 0.15, desk_y - 0.075 + ink_i * 0.022, top + 0.0075, 0.10 - ink_i * 0.012, 0.005, 0.0012, (0.20, 0.15, 0.10), yaw=-0.12)
    aged_roll(desk_x + 0.19, desk_y - 0.27, top + 0.024, 0.26, 0.024, yaw=1.35, seed=71)
    # Under the table: cases piled on the shelf and on the floor beside a leg.
    stock_box(desk_x - 0.03, desk_y - 0.13, 0.249 + 0.032, 0.30, 0.11, 0.064, 12, (1, 0, 0), 0.06)
    stock_box(desk_x - 0.02, desk_y - 0.12, 0.249 + 0.090, 0.27, 0.09, 0.050, 27, (1, 0, 0), -0.10)
    stock_box(desk_x - 0.04, desk_y + 0.03, 0.249 + 0.030, 0.31, 0.12, 0.060, 38, (1, 0, 0), -0.05)
    stock_box(desk_x - 0.03, desk_y + 0.18, 0.249 + 0.034, 0.28, 0.10, 0.068, 45, (1, 0, 0), 0.12)
    stock_box(desk_x - 0.03, desk_y + 0.17, 0.249 + 0.094, 0.25, 0.09, 0.046, 58, (1, 0, 0), 0.0)
    stock_box(desk_x - 0.03, desk_y + 0.05, 0.249 + 0.086, 0.26, 0.10, 0.044, 63, (1, 0, 0), 0.20)
    roll_bundle(desk_x + 0.08, desk_y - 0.02, 0.249 + 0.118, 0.1, 802, count=2, reach=0.06)
    print("WESTDESK", round(desk_x, 3), round(-desk_y, 3), round(desk_d, 3), round(desk_w, 3), flush=True)
    # Trimmed panel above the rear door: textured teal field, rails, stiles, cornice.
    panel_z0 = wdoor[2] + wdoor[3] * 0.5 + 0.08
    panel_mid = panel_z0 + 0.68
    panel_z1 = panel_z0 + 2.52
    panel_x = x_w + 0.10
    panel_half = 1.22
    # Mottled teal field. Small relief breaks the light the way rough plaster does.
    field_rnd = random.Random(4127)
    cols_f = 50
    rows_f = 52
    field = []
    for row in range(rows_f + 1):
        line = []
        for col in range(cols_f + 1):
            fy = door_y - panel_half + 2.0 * panel_half * col / cols_f
            fz = panel_z0 + (panel_z1 - panel_z0) * row / rows_f
            edge = col in (0, cols_f) or row in (0, rows_f)
            bump = 0.0 if edge else field_rnd.uniform(-0.0045, 0.0045)
            blot = (
                math.sin(fy * 3.1 + fz * 1.7) * 0.5
                + math.sin(fy * 7.3 - fz * 5.1 + 1.3) * 0.3
                + math.sin(fy * 13.7 + fz * 11.9 + 0.4) * 0.2
            )
            mottle = 0.88 + 0.16 * blot + field_rnd.uniform(-0.07, 0.07)
            line.append((cbm.verts.new((panel_x + 0.012 + bump, fy, fz)), mottle))
        field.append(line)
    teal = (0.115, 0.285, 0.300)
    for row in range(rows_f):
        for col in range(cols_f):
            keys = ((row, col), (row, col + 1), (row + 1, col + 1), (row + 1, col))
            face = cbm.faces.new(tuple(field[r][c][0] for r, c in keys))
            for loop, (r, c) in zip(face.loops, keys):
                k = field[r][c][1]
                loop[ccol] = (teal[0] * k, teal[1] * k, teal[2] * k, 1.0)
    # Rails: over the door, over the portrait row, and under the cornice.
    for pz, tall in ((panel_z0, 0.050), (panel_mid, 0.060), (panel_z1, 0.060)):
        _box(tbm, panel_x + 0.030, door_y, pz, 0.040, panel_half * 2.0 + 0.06, tall)
        _box(tbm, panel_x + 0.056, door_y, pz + tall * 0.5 - 0.008, 0.016, panel_half * 2.0 + 0.02, 0.014)
    # Stiles: the outer pair, and a pair that brackets the chart.
    for py in (-panel_half, panel_half):
        _box(tbm, panel_x + 0.028, door_y + py, (panel_z0 + panel_z1) * 0.5, 0.040, 0.070, panel_z1 - panel_z0)
    for py in (-0.74, 0.74):
        _box(tbm, panel_x + 0.026, door_y + py, (panel_mid + panel_z1) * 0.5, 0.034, 0.050, panel_z1 - panel_mid)
    # Raised mouldings in the two side fields.
    for py in (-0.98, 0.98):
        for mz in (panel_mid + 0.16, panel_z1 - 0.16):
            _box(tbm, panel_x + 0.020, door_y + py, mz, 0.016, 0.30, 0.018)
        for my in (-0.15, 0.15):
            _box(tbm, panel_x + 0.020, door_y + py + my, (panel_mid + panel_z1) * 0.5, 0.016, 0.018, panel_z1 - panel_mid - 0.32)
    # Cornice.
    _box(tbm, panel_x + 0.034, door_y, panel_z1 + 0.060, 0.072, panel_half * 2.0 + 0.16, 0.060)
    _box(tbm, panel_x + 0.050, door_y, panel_z1 + 0.105, 0.104, panel_half * 2.0 + 0.24, 0.030)
    _box(tbm, panel_x + 0.026, door_y, panel_z1 + 0.132, 0.056, panel_half * 2.0 + 0.12, 0.024)
    for k in range(25):
        _box(tbm, panel_x + 0.062, door_y - panel_half + 0.02 + k * (panel_half * 2.0 - 0.04) / 24, panel_z1 + 0.066, 0.016, 0.040, 0.030)
    # Door casing, proud of the plaster.
    door_top = wdoor[2] + wdoor[3] * 0.5
    _box(tbm, x_w + 0.08, door_y - door_half - 0.06, wdoor[2], 0.06, 0.07, wdoor[3] + 0.08)
    _box(tbm, x_w + 0.08, door_y + door_half + 0.06, wdoor[2], 0.06, 0.07, wdoor[3] + 0.08)
    _box(tbm, x_w + 0.08, door_y, door_top + 0.05, 0.06, door_half * 2 + 0.22, 0.07)
    art_bm = bmesh.new()
    art_uv = art_bm.loops.layers.uv.new("UVMap")
    # Mapped celestial sphere on the south-cabinet globe stand.
    globe_x, globe_y = sc_x0 + 0.16, sc_cy
    globe_r = 0.11
    globe_z = top_z + 0.09 + globe_r
    globe_geom = bmesh.ops.create_uvsphere(art_bm, u_segments=24, v_segments=14, radius=globe_r)
    for vert in globe_geom["verts"]:
        vert.co.x += globe_x
        vert.co.y += globe_y
        vert.co.z += globe_z
    globe_faces = {loop_face for vert in globe_geom["verts"] for loop_face in vert.link_faces}
    for loop_face in globe_faces:
        for loop in loop_face.loops:
            gx = loop.vert.co.x - globe_x
            gy = loop.vert.co.y - globe_y
            gz = loop.vert.co.z - globe_z
            u = (0.52 + 0.46 * (0.5 + math.atan2(gy, gx) / math.tau)) * (2.0 / 3.0)
            v = 0.02 + 0.46 * (0.5 + math.asin(max(-1.0, min(1.0, gz / globe_r))) / math.pi)
            loop[art_uv].uv = (u, v)

    def mapped_globe(gx0, gy0, gz0, radius):
        geom = bmesh.ops.create_uvsphere(art_bm, u_segments=20, v_segments=12, radius=radius)
        for vert in geom["verts"]:
            vert.co.x += gx0
            vert.co.y += gy0
            vert.co.z += gz0
        faces = {loop_face for vert in geom["verts"] for loop_face in vert.link_faces}
        for loop_face in faces:
            for loop in loop_face.loops:
                lx = loop.vert.co.x - gx0
                ly = loop.vert.co.y - gy0
                lz = loop.vert.co.z - gz0
                u = (0.52 + 0.46 * (0.5 + math.atan2(ly, lx) / math.tau)) * (2.0 / 3.0)
                v = 0.02 + 0.46 * (0.5 + math.asin(max(-1.0, min(1.0, lz / radius))) / math.pi)
                loop[art_uv].uv = (u, v)

    # Counter globe and the north-shelf globe, matching the stands placed earlier.
    mapped_globe(cx + 0.18, y_north - 0.22, tz + 0.09 + 0.08, 0.08)
    mapped_globe(cab_east + 0.62, north_back - 0.30, 2.05 + 0.09 + 0.07, 0.07)
    mapped_globe(cab_east + 1.85, north_back - 0.30, 1.42 + 0.09 + 0.062, 0.062)
    mapped_globe(x_e - 1.05, north_back - 0.30, 2.48 + 0.09 + 0.058, 0.058)
    mapped_globe(cab_east + 1.22, north_back - 0.30, 1.88 + 0.09 + 0.055, 0.055)
    mapped_globe(x_e - 1.72, north_back - 0.30, 1.62 + 0.09 + 0.052, 0.052)

    def canvas(x, y, z, sy, sz, u0, u1, v0, v1):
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
                    loop[art_uv].uv = (u0 + (u1 - u0) * py, v0 + (v1 - v0) * pz)
                else:
                    loop[art_uv].uv = (0.01, 0.01)
        # Frame with depth, a bevelled inner lip, and a fitted backing.
        _box(tbm, x - 0.018, y, z, 0.028, sy + 0.08, sz + 0.08)
        _box(tbm, x - 0.004, y, z + sz * 0.5 + 0.02, 0.02, sy + 0.05, 0.028)
        _box(tbm, x - 0.004, y, z - sz * 0.5 - 0.02, 0.02, sy + 0.05, 0.028)
        _box(tbm, x - 0.004, y - sy * 0.5 - 0.02, z, 0.02, 0.028, sz)
        _box(tbm, x - 0.004, y + sy * 0.5 + 0.02, z, 0.02, 0.028, sz)
        _box(tbm, x + 0.006, y, z + sz * 0.5 - 0.008, 0.012, sy - 0.01, 0.012)
        _box(tbm, x + 0.006, y, z - sz * 0.5 + 0.008, 0.012, sy - 0.01, 0.012)
        _box(tbm, x - 0.03, y, z, 0.012, sy + 0.02, sz + 0.02)

    # Portrait row on the band above the rear door. Existing UVs sit on the
    # left two-thirds of the atlas. The right third is the wand chart.
    row_z = (panel_z0 + panel_mid) * 0.5 + 0.015
    canvas(x_w + 0.15, door_y - 0.80, row_z, 0.30, 0.38, *CELL_ELDER)
    canvas(x_w + 0.15, door_y - 0.40, row_z, 0.24, 0.38, *CELL_LADY)
    canvas(x_w + 0.15, door_y, row_z, 0.24, 0.38, *CELL_MAKER)
    canvas(x_w + 0.15, door_y + 0.40, row_z, 0.30, 0.38, *CELL_WITCH_TALL)
    canvas(x_w + 0.15, door_y + 0.80, row_z, 0.30, 0.38, *CELL_CLERK_TALL)
    # The framed wand chart: painted cloth in a carved gilt frame, on the panel.
    chart_w, chart_h = 1.04, 1.56
    chart_z = panel_mid + 0.115 + chart_h * 0.5
    chart_x = x_w + 0.158
    geom = bmesh.ops.create_cube(art_bm, size=1.0)
    for vert in geom["verts"]:
        vert.co.x = vert.co.x * 0.012 + chart_x
        vert.co.y = vert.co.y * chart_w + door_y
        vert.co.z = vert.co.z * chart_h + chart_z
    for face in {face for vert in geom["verts"] for face in vert.link_faces}:
        for loop in face.loops:
            if face.normal.x > 0.5:
                py = (loop.vert.co.y - (door_y - chart_w * 0.5)) / chart_w
                pz = (loop.vert.co.z - (chart_z - chart_h * 0.5)) / chart_h
                # The chart is the fourth atlas column. Units here are the three
                # portrait columns; every art UV is rescaled once at the end.
                loop[art_uv].uv = (1.0 + py / 3.0, pz)
            else:
                loop[art_uv].uv = (1.015, 0.5)
    # Backboard, then the gilt moulding in two steps with corner blocks and beads.
    _box(tbm, chart_x - 0.016, door_y, chart_z, 0.020, chart_w + 0.10, chart_h + 0.10)
    for side in (-1.0, 1.0):
        _box(gbm, chart_x + 0.012, door_y + side * (chart_w * 0.5 + 0.022), chart_z, 0.046, 0.060, chart_h + 0.104)
        _box(gbm, chart_x + 0.012, door_y, chart_z + side * (chart_h * 0.5 + 0.022), 0.046, chart_w + 0.104, 0.060)
        _box(gbm, chart_x + 0.030, door_y + side * (chart_w * 0.5 + 0.004), chart_z, 0.020, 0.020, chart_h + 0.03)
        _box(gbm, chart_x + 0.030, door_y, chart_z + side * (chart_h * 0.5 + 0.004), 0.020, chart_w + 0.03, 0.020)
        for up in (-1.0, 1.0):
            _box(gbm, chart_x + 0.020, door_y + side * (chart_w * 0.5 + 0.024), chart_z + up * (chart_h * 0.5 + 0.024), 0.064, 0.086, 0.086)
            _ball(gbm, chart_x + 0.052, door_y + side * (chart_w * 0.5 + 0.024), chart_z + up * (chart_h * 0.5 + 0.024), 0.026)
    for k in range(13):
        bz = chart_z - chart_h * 0.5 + 0.06 + k * (chart_h - 0.12) / 12
        for side in (-1.0, 1.0):
            _ball(gbm, chart_x + 0.038, door_y + side * (chart_w * 0.5 + 0.026), bz, 0.013)
    for k in range(9):
        by = door_y - chart_w * 0.5 + 0.06 + k * (chart_w - 0.12) / 8
        for side in (-1.0, 1.0):
            _ball(gbm, chart_x + 0.038, by, chart_z + side * (chart_h * 0.5 + 0.026), 0.013)
    # Crest on the top rail of the frame.
    _box_rot(gbm, chart_x + 0.022, door_y, chart_z + chart_h * 0.5 + 0.075, 0.030, 0.10, 0.10, (math.pi * 0.25, 0.0, 0.0))
    print("DOORPANEL", round(panel_z0, 3), round(panel_z1, 3), "CHART", round(chart_z, 3), chart_w, chart_h, flush=True)

    def canvas_east(x, y, z, sy, sz, u0, u1, v0, v1):
        geom = bmesh.ops.create_cube(art_bm, size=1.0)
        for vert in geom["verts"]:
            vert.co.x = vert.co.x * 0.015 + x
            vert.co.y = vert.co.y * sy + y
            vert.co.z = vert.co.z * sz + z
        faces = {face for vert in geom["verts"] for face in vert.link_faces}
        for face in faces:
            for loop in face.loops:
                if face.normal.x < -0.5:
                    py = (loop.vert.co.y - (y - sy * 0.5)) / sy
                    pz = (loop.vert.co.z - (z - sz * 0.5)) / sz
                    loop[art_uv].uv = (u0 + (u1 - u0) * (1.0 - py), v0 + (v1 - v0) * pz)
                else:
                    loop[art_uv].uv = (0.01, 0.01)
        _box(tbm, x + 0.018, y, z, 0.028, sy + 0.08, sz + 0.08)
        _box(tbm, x + 0.004, y, z + sz * 0.5 + 0.02, 0.02, sy + 0.05, 0.028)
        _box(tbm, x + 0.004, y, z - sz * 0.5 - 0.02, 0.02, sy + 0.05, 0.028)
        _box(tbm, x + 0.004, y - sy * 0.5 - 0.02, z, 0.02, 0.028, sz)
        _box(tbm, x + 0.004, y + sy * 0.5 + 0.02, z, 0.02, 0.028, sz)
        _box(tbm, x - 0.006, y, z + sz * 0.5 - 0.008, 0.012, sy - 0.01, 0.012)
        _box(tbm, x - 0.006, y, z - sz * 0.5 + 0.008, 0.012, sy - 0.01, 0.012)
        _box(tbm, x + 0.03, y, z, 0.012, sy + 0.02, sz + 0.02)

    # East wall desk, south of the street door, with the two new studies above it
    # and a smaller study north of the door. Door swing stays clear.
    east_door_y = door[0]
    desk_x = x_e - 0.46
    desk_y = east_door_y - door[1] - 0.98
    desk_w, desk_d, desk_h = 1.32, 0.58, 0.76
    _box(tbm, desk_x, desk_y, 0.06, desk_d + 0.04, desk_w + 0.04, 0.08)
    for lx, ly in ((-0.20, -0.44), (0.20, -0.44), (-0.20, 0.44), (0.20, 0.44)):
        _box(tbm, desk_x + lx, desk_y + ly, desk_h * 0.5, 0.05, 0.05, desk_h - 0.08)
    _box(tbm, desk_x, desk_y, desk_h, desk_d, desk_w, 0.04)
    _box(tbm, desk_x + 0.02, desk_y, desk_h - 0.16, desk_d - 0.08, desk_w - 0.10, 0.22)
    _box(gbm, desk_x - desk_d * 0.5 - 0.01, desk_y, desk_h - 0.16, 0.012, 0.08, 0.014)
    painted_box(sbm, scol, desk_x - 0.04, desk_y + 0.18, desk_h + 0.03, 0.22, 0.16, 0.012, (0.74, 0.68, 0.54))
    painted_box(sbm, scol, desk_x + 0.06, desk_y - 0.22, desk_h + 0.028, 0.16, 0.12, 0.01, (0.70, 0.64, 0.50))
    scroll_roll(desk_x + 0.08, desk_y + 0.32, desk_h + 0.03, 0.18, 0.013)
    scroll_roll(desk_x - 0.10, desk_y - 0.36, desk_h + 0.03, 0.16, 0.012)
    globe_stand(desk_x - 0.06, desk_y - 0.02, desk_h + 0.02, 0.075)
    mapped_globe(desk_x - 0.06, desk_y - 0.02, desk_h + 0.02 + 0.09 + 0.075, 0.075)
    _cyl(gbm, desk_x + 0.10, desk_y + 0.02, desk_h + 0.04, 0.03, 0.02, segments=10)
    painted_ball(sbm, scol, desk_x + 0.10, desk_y + 0.02, desk_h + 0.10, 0.042, (0.58, 0.66, 0.70))
    for i, ox in enumerate((0.0, 0.04, 0.08)):
        painted_box(cbm, ccol, desk_x + 0.12, desk_y - 0.08 + ox, desk_h + 0.04 + i * 0.018, 0.14, 0.10, 0.016, (0.30, 0.18, 0.12) if i != 1 else (0.22, 0.24, 0.16))
    # Paintings stay on solid plaster, clear of every window, the door, the bow,
    # and the cloth that hangs beside them. The list is checked once the
    # curtains are placed.
    east_art = (
        # Above the street door.
        (east_door_y, 3.46, 0.48, 0.38, CELL_CLERK),
        # Between the two north windows, above the lower curtain rod.
        (spec["windows"][0][1], 3.12, 0.32, 0.50, CELL_LADY),
        # On the pier south of the door, over the desk.
        (east_door_y - door[1] - 0.46, 1.78, 0.36, 0.48, CELL_ELDER),
        # High on the wall, south of the upper window.
        (east_door_y - 0.05, 4.62, 0.34, 0.54, CELL_MAKER),
    )
    for ay, az, aw, ah, (au0, au1, av0, av1) in east_art:
        canvas_east(x_e - 0.06, ay, az, aw, ah, au0, au1, av0, av1)
    # Book piles on the floor in the bow, south of the desk and off the door lane.
    book_pile(desk_x - 0.06, desk_y - 0.66, 0.088, 7, 61, yaw=0.3)
    book_pile(desk_x - 0.30, desk_y - 0.80, 0.088, 4, 62, yaw=-0.5, open_top=True)
    aged_roll(desk_x - 0.34, desk_y + 0.60, 0.088 + 0.026, 0.32, 0.027, yaw=0.5, seed=91)
    aged_roll(desk_x - 0.27, desk_y + 0.66, 0.088 + 0.024, 0.28, 0.025, yaw=0.9, seed=92)
    # Floor globe in a cradle stand beside the coat stand, as in the reference.
    fg_x, fg_y, fg_r = coat_x + 0.46, coat_y + 0.34, 0.19
    fg_z = 0.09 + 0.66
    mapped_globe(fg_x, fg_y, fg_z, fg_r)
    tube(tbm, [(fg_x + math.cos(k * math.tau / 20) * (fg_r + 0.050), fg_y + math.sin(k * math.tau / 20) * (fg_r + 0.050), fg_z) for k in range(20)], 0.021, sides=6, closed=True)
    brass_ring(fg_x, fg_y, fg_z, fg_r + 0.018, 0.008, tilt=0.0, yaw=0.6, steps=24, sides=5)
    lathe(gbm, fg_x, fg_y, fg_z + fg_r, ((0.0, 0.012), (0.03, 0.012), (0.04, 0.020), (0.05, 0.006)), segments=8)
    for k in range(3):
        ang = 0.9 + k * math.tau / 3
        ca, sa = math.cos(ang), math.sin(ang)
        tube(
            tbm,
            [(fg_x + ca * r, fg_y + sa * r, hz) for r, hz in (
                (fg_r + 0.050, fg_z - 0.005), (fg_r + 0.040, fg_z - 0.12), (fg_r - 0.03, fg_z - 0.30), (0.075, 0.36), (0.13, 0.22), (0.23, 0.12), (0.26, 0.10),
            )],
            (0.020, 0.022, 0.024, 0.020, 0.019, 0.018, 0.022),
            sides=7,
        )
    lathe(tbm, fg_x, fg_y, 0.0, ((0.26, 0.012), (0.29, 0.040), (0.33, 0.085), (0.37, 0.095), (0.40, 0.070), (0.44, 0.030), (0.50, 0.022), (fg_z - fg_r - 0.01, 0.016)), segments=12)
    print("FLOORGLOBE", round(fg_x, 3), round(-fg_y, 3), fg_r, flush=True)
    # Chair tucked at the desk, clear of the door swing.
    chair_x, chair_y = desk_x - 0.48, desk_y + 0.10
    _box(tbm, chair_x, chair_y, 0.42, 0.36, 0.36, 0.04)
    _box(tbm, chair_x - 0.16, chair_y, 0.62, 0.04, 0.34, 0.40)
    for lx, ly in ((-0.13, -0.13), (0.13, -0.13), (-0.13, 0.13), (0.13, 0.13)):
        _box(tbm, chair_x + lx, chair_y + ly, 0.20, 0.035, 0.035, 0.40)
    # Globe on a short stack of books, the way the east wall is dressed.
    painted_box(cbm, ccol, desk_x - 0.16, desk_y + 0.40, desk_h + 0.04, 0.16, 0.12, 0.03, (0.26, 0.16, 0.10))
    painted_box(cbm, ccol, desk_x - 0.15, desk_y + 0.40, desk_h + 0.07, 0.14, 0.11, 0.026, (0.22, 0.20, 0.14))
    globe_stand(desk_x - 0.16, desk_y + 0.40, desk_h + 0.09, 0.055)
    mapped_globe(desk_x - 0.16, desk_y + 0.40, desk_h + 0.09 + 0.09 + 0.055, 0.055)
    scroll_roll(desk_x + 0.02, desk_y + 0.40, desk_h + 0.03, 0.16, 0.012)
    print("EASTDESK", round(desk_x, 3), round(-desk_y, 3), round(desk_h, 3), flush=True)
    def canvas_south(x, y, z, sx, sz, u0, u1, v0, v1):
        geom = bmesh.ops.create_cube(art_bm, size=1.0)
        for vert in geom["verts"]:
            vert.co.x = vert.co.x * sx + x
            vert.co.y = vert.co.y * 0.015 + y
            vert.co.z = vert.co.z * sz + z
        art_bm.normal_update()
        faces = {face for vert in geom["verts"] for face in vert.link_faces}
        for face in faces:
            for loop in face.loops:
                if face.normal.y > 0.5:
                    # Looking south, +X is on the left, so the portrait reads upright.
                    px = 1.0 - (loop.vert.co.x - (x - sx * 0.5)) / sx
                    pz = (loop.vert.co.z - (z - sz * 0.5)) / sz
                    loop[art_uv].uv = (u0 + (u1 - u0) * px, v0 + (v1 - v0) * pz)
                else:
                    loop[art_uv].uv = (0.01, 0.01)
        # Backing sits toward the south wall. The portrait faces the room.
        _box(tbm, x, y - 0.016, z, sx + 0.08, 0.028, sz + 0.08)
        _box(tbm, x, y + 0.012, z + sz * 0.5 + 0.02, sx + 0.05, 0.02, 0.028)
        _box(tbm, x, y + 0.012, z - sz * 0.5 - 0.02, sx + 0.05, 0.02, 0.028)
        _box(tbm, x - sx * 0.5 - 0.02, y + 0.012, z, 0.028, 0.02, sz)
        _box(tbm, x + sx * 0.5 + 0.02, y + 0.012, z, 0.028, 0.02, sz)

    # South wall: hanging cabinet, paintings, a seat, loose pages, one bird cage.
    # The tall cupboard and the rear desk leave the open plaster west of the cupboard.
    south_face = y_s + 0.08
    hang_x = sc_x0 - 1.85
    # Wall cabinet: carcass, raised door panels, cornice, plinth, and brass pulls.
    _box(tbm, hang_x, south_face + 0.15, 1.92, 0.94, 0.32, 0.76)
    _box(tbm, hang_x, south_face + 0.318, 1.92, 0.90, 0.022, 0.70)
    _box(tbm, hang_x, south_face + 0.348, 2.24, 0.92, 0.028, 0.036)
    _box(tbm, hang_x, south_face + 0.348, 1.60, 0.92, 0.028, 0.036)
    _box(tbm, hang_x - 0.44, south_face + 0.348, 1.92, 0.036, 0.028, 0.66)
    _box(tbm, hang_x + 0.44, south_face + 0.348, 1.92, 0.036, 0.028, 0.66)
    for side in (-1.0, 1.0):
        door_x = hang_x + side * 0.21
        _box(tbm, door_x, south_face + 0.342, 1.92, 0.38, 0.020, 0.60)
        _box(tbm, door_x, south_face + 0.328, 1.92, 0.28, 0.012, 0.46)
        _box(tbm, door_x, south_face + 0.356, 2.12, 0.30, 0.016, 0.028)
        _box(tbm, door_x, south_face + 0.356, 1.72, 0.30, 0.016, 0.028)
        _box(tbm, door_x - 0.14, south_face + 0.356, 1.92, 0.028, 0.016, 0.42)
        _box(tbm, door_x + 0.14, south_face + 0.356, 1.92, 0.028, 0.016, 0.42)
        _box(gbm, hang_x + side * 0.05, south_face + 0.378, 1.90, 0.018, 0.014, 0.018)
        _cyl(gbm, hang_x + side * 0.05, south_face + 0.390, 1.90, 0.012, 0.016, segments=8)
    _box(tbm, hang_x, south_face + 0.348, 1.92, 0.024, 0.020, 0.62)
    _box(tbm, hang_x, south_face + 0.16, 2.34, 1.08, 0.40, 0.040)
    _box(tbm, hang_x, south_face + 0.16, 2.41, 1.02, 0.36, 0.024)
    _box(tbm, hang_x, south_face + 0.16, 2.47, 0.94, 0.30, 0.018)
    _box(tbm, hang_x, south_face + 0.18, 2.30, 0.98, 0.08, 0.018)
    _box(tbm, hang_x, south_face + 0.16, 1.50, 1.02, 0.38, 0.032)
    _box(tbm, hang_x, south_face + 0.16, 1.45, 0.94, 0.32, 0.020)
    _box(tbm, hang_x - 0.42, south_face + 0.10, 1.42, 0.05, 0.08, 0.10)
    _box(tbm, hang_x + 0.42, south_face + 0.10, 1.42, 0.05, 0.08, 0.10)
    # Rolls and cases left on the cabinet top, behind the cornice.
    roll_bundle(hang_x - 0.22, south_face + 0.10, 2.48, 0.35, 611, count=3, reach=0.04)
    stock_box(hang_x + 0.20, south_face + 0.17, 2.48 + 0.030, 0.30, 0.09, 0.056, 17, (0, 1, 0), 0.12)
    stock_box(hang_x + 0.22, south_face + 0.16, 2.48 + 0.082, 0.26, 0.08, 0.044, 29, (0, 1, 0), -0.10)
    # Portraits hang flat on the plaster, each with clear wall around it. The
    # two above the cabinet are a pair with a wide gap between them.
    pic_y = y_s + 0.09
    south_art = (
        (hang_x - 1.28, 1.86, 0.46, 0.60, CELL_ELDER),
        (hang_x + 1.22, 1.80, 0.42, 0.52, CELL_WITCH_TALL),
        (hang_x - 0.40, 3.02, 0.28, 0.44, CELL_LADY),
        (hang_x + 0.40, 3.02, 0.28, 0.44, CELL_MAKER),
    )
    for ax_, az, aw, ah, (au0, au1, av0, av1) in south_art:
        canvas_south(ax_, pic_y, az, aw, ah, au0, au1, av0, av1)
    # Book piles against the wall under the left portrait and east of the chair.
    book_pile(hang_x - 1.18, y_s + 0.30, 0.088, 9, 31, yaw=0.1, lean=(hang_x - 0.98, y_s + 0.24, 1.35))
    book_pile(hang_x - 1.50, y_s + 0.34, 0.088, 5, 32, yaw=-0.4, open_top=True)
    book_pile(hang_x - 1.36, y_s + 0.60, 0.088, 3, 33, yaw=0.9)
    book_pile(hang_x + 0.98, y_s + 0.30, 0.088, 8, 34, yaw=-0.15)
    book_pile(hang_x + 1.30, y_s + 0.36, 0.088, 4, 35, yaw=0.5, lean=(hang_x + 1.50, y_s + 0.27, 1.75))
    aged_roll(hang_x + 1.12, y_s + 0.62, 0.088 + 0.027, 0.34, 0.028, yaw=0.4, seed=93)
    aged_roll(hang_x - 1.70, y_s + 0.66, 0.088 + 0.025, 0.30, 0.026, yaw=-0.7, seed=94)
    seat_x, seat_y = hang_x + 0.06, y_s + 0.64
    _box(tbm, seat_x, seat_y, 0.445, 0.46, 0.42, 0.028)
    painted_box(cbm, ccol, seat_x, seat_y, 0.468, 0.40, 0.36, 0.022, (0.28, 0.20, 0.14))
    _cyl(tbm, seat_x - 0.18, seat_y - 0.18, 0.78, 0.016, 0.62, segments=8)
    _cyl(tbm, seat_x + 0.18, seat_y - 0.18, 0.78, 0.016, 0.62, segments=8)
    _box(tbm, seat_x, seat_y - 0.18, 1.10, 0.42, 0.028, 0.040)
    _box(tbm, seat_x, seat_y - 0.18, 1.16, 0.28, 0.022, 0.028)
    _box(tbm, seat_x, seat_y - 0.175, 1.20, 0.34, 0.020, 0.022)
    _cyl(tbm, seat_x - 0.16, seat_y - 0.18, 1.18, 0.014, 0.05, segments=8)
    _cyl(tbm, seat_x + 0.16, seat_y - 0.18, 1.18, 0.014, 0.05, segments=8)
    _box(tbm, seat_x, seat_y - 0.18, 0.70, 0.38, 0.018, 0.028)
    for sx in (-0.12, -0.04, 0.04, 0.12):
        _cyl(tbm, seat_x + sx, seat_y - 0.18, 0.90, 0.011, 0.36, segments=8)
        _cyl(tbm, seat_x + sx, seat_y - 0.18, 0.90, 0.016, 0.018, segments=8)
    for lx, ly in ((-0.16, -0.14), (0.16, -0.14), (-0.16, 0.14), (0.16, 0.14)):
        _cyl(tbm, seat_x + lx, seat_y + ly, 0.22, 0.014, 0.40, segments=8)
        _cyl(tbm, seat_x + lx, seat_y + ly, 0.34, 0.020, 0.018, segments=8)
        _cyl(tbm, seat_x + lx, seat_y + ly, 0.12, 0.018, 0.016, segments=8)
        _cyl(tbm, seat_x + lx, seat_y + ly, 0.04, 0.016, 0.012, segments=8)
    _box(tbm, seat_x, seat_y - 0.14, 0.16, 0.30, 0.016, 0.016)
    _box(tbm, seat_x, seat_y + 0.14, 0.16, 0.30, 0.016, 0.016)
    _box(tbm, seat_x - 0.16, seat_y, 0.16, 0.016, 0.26, 0.016)
    _box(tbm, seat_x + 0.16, seat_y, 0.16, 0.016, 0.26, 0.016)
    for i, (px, py, yaw, sx, sy) in enumerate((
        (hang_x - 0.62, y_s + 0.72, 0.4, 0.18, 0.13),
        (hang_x - 0.38, y_s + 0.90, -0.3, 0.16, 0.12),
        (hang_x - 0.10, y_s + 0.60, 0.8, 0.15, 0.11),
        (hang_x - 0.78, y_s + 0.98, -0.6, 0.17, 0.12),
        (hang_x + 0.30, y_s + 0.76, 0.2, 0.16, 0.12),
        (hang_x - 0.48, y_s + 1.12, 1.1, 0.15, 0.11),
        (hang_x + 0.10, y_s + 1.04, -0.9, 0.16, 0.11),
        (hang_x + 0.48, y_s + 0.66, 0.55, 0.17, 0.12),
        (hang_x - 0.16, y_s + 1.24, -0.2, 0.15, 0.10),
        (hang_x + 0.56, y_s + 0.94, 0.7, 0.14, 0.10),
        (hang_x - 0.88, y_s + 0.80, -1.0, 0.16, 0.11),
        (hang_x + 0.20, y_s + 1.22, 0.15, 0.15, 0.11),
    )):
        sheet = (0.64, 0.54, 0.36) if i % 3 else (0.58, 0.48, 0.32)
        paper_box(px, py, 0.108 + (i % 3) * 0.003, sx * 1.12, sy * 1.10, 0.003, sheet, yaw=yaw, pitch=0.06 * ((i % 3) - 1))
        paper_box(px + 0.008, py - 0.006, 0.112 + (i % 3) * 0.003, sx * 0.78, 0.007, 0.0016, (0.18, 0.12, 0.08), yaw=yaw)
        paper_box(px - 0.004, py + 0.014, 0.112 + (i % 3) * 0.003, sx * 0.58, 0.006, 0.0014, (0.20, 0.14, 0.09), yaw=yaw)
        paper_box(px + 0.010, py + 0.026, 0.112 + (i % 3) * 0.003, sx * 0.46, 0.006, 0.0014, (0.22, 0.15, 0.10), yaw=yaw)
        paper_box(px - 0.012, py - 0.018, 0.112 + (i % 3) * 0.003, sx * 0.36, 0.005, 0.0013, (0.20, 0.13, 0.08), yaw=yaw)
    # One bird cage, hung from the balcony beam over the rear-door bay, the way
    # the reference hangs one off the shelving. Nothing behind it is a portrait.
    cage_x, cage_y = wall_x + 0.98, deck_s - 0.30
    cage_r = 0.17
    cage_wall = 0.40
    bracket_z = deck_z - 0.07
    cage_top = bracket_z - 0.33
    cage_base = cage_top - cage_wall - cage_r * 0.92
    # Bracket: plate on the beam, arm, scrolled brace, and the eye the chain hangs from.
    _box(gbm, cage_x, deck_s - 0.006, bracket_z - 0.03, 0.05, 0.012, 0.15)
    tube(gbm, [(cage_x, deck_s - 0.01, bracket_z), (cage_x, cage_y + 0.03, bracket_z), (cage_x, cage_y - 0.01, bracket_z - 0.006), (cage_x, cage_y - 0.04, bracket_z + 0.02), (cage_x, cage_y - 0.03, bracket_z + 0.05)], 0.011, sides=6)
    tube(gbm, [(cage_x, deck_s - 0.01, bracket_z - 0.09), (cage_x, deck_s - 0.10, bracket_z - 0.085), (cage_x, deck_s - 0.17, bracket_z - 0.05), (cage_x, deck_s - 0.21, bracket_z - 0.012)], 0.008, sides=5)
    link_z = bracket_z - 0.020
    link_i = 0
    while link_z > cage_top + 0.075:
        brass_ring(cage_x, cage_y, link_z, 0.014, 0.0036, tilt=0.0, yaw=(math.pi * 0.5 if link_i % 2 else 0.0), steps=8, sides=4)
        link_z -= 0.024
        link_i += 1
    brass_ring(cage_x, cage_y, cage_top + 0.050, 0.024, 0.005, tilt=0.0, yaw=0.0, steps=12, sides=5)
    lathe(gbm, cage_x, cage_y, cage_top - 0.012, ((0.0, 0.040), (0.012, 0.034), (0.020, 0.014), (0.034, 0.012), (0.040, 0.004)), segments=10)
    # Tray, rim, and two hoops.
    lathe(gbm, cage_x, cage_y, cage_base - 0.045, ((0.0, cage_r * 0.82), (0.012, cage_r + 0.016), (0.040, cage_r + 0.016), (0.046, cage_r + 0.004)), segments=20)
    for hoop_z in (cage_base + 0.012, cage_base + cage_wall * 0.52, cage_base + cage_wall):
        tube(gbm, [(cage_x + math.cos(k * math.tau / 20) * cage_r, cage_y + math.sin(k * math.tau / 20) * cage_r, hoop_z) for k in range(20)], 0.005, sides=4, closed=True)
    # Wires rise straight, then bend over into the dome.
    for k in range(18):
        ang = k * math.tau / 18
        ca, sa = math.cos(ang), math.sin(ang)
        path = [(cage_x + ca * cage_r, cage_y + sa * cage_r, cage_base), (cage_x + ca * cage_r, cage_y + sa * cage_r, cage_base + cage_wall)]
        for j in range(1, 6):
            bend = j / 5 * math.pi * 0.5
            rr = cage_r * math.cos(bend)
            path.append((cage_x + ca * max(rr, 0.012), cage_y + sa * max(rr, 0.012), cage_base + cage_wall + cage_r * 0.92 * math.sin(bend)))
        tube(gbm, path, 0.0032, sides=3)
    # Perch and a small stuffed bird, so the cage is not an empty drum.
    tube(gbm, [(cage_x - cage_r, cage_y, cage_base + 0.14), (cage_x + cage_r, cage_y, cage_base + 0.14)], 0.006, sides=5)
    solid_box(cbm, cage_x + 0.01, cage_y, cage_base + 0.185, 0.085, 0.045, 0.060, (0.40, 0.28, 0.16), pitch=0.35)
    solid_box(cbm, cage_x + 0.052, cage_y, cage_base + 0.222, 0.036, 0.032, 0.034, (0.46, 0.33, 0.18))
    solid_box(cbm, cage_x - 0.050, cage_y, cage_base + 0.150, 0.060, 0.026, 0.012, (0.30, 0.21, 0.12), pitch=0.5)
    print("CAGE", round(cage_x, 3), round(-cage_y, 3), round(cage_base, 3), round(bracket_z, 3), flush=True)
    if cage_y < y_s + 1.6 or cage_y < door_y + panel_half:
        raise RuntimeError("bird cage hangs in front of a portrait wall")

    curtain = (0.33, 0.47, 0.60)
    sash_rgb = (0.80, 0.72, 0.54)
    sash_dark = (0.58, 0.50, 0.34)
    cloth_rects = []

    def tied_curtain(ox, oy, top_z, bottom_z, width, along, facing, seed, tie_at=0.56, rgb=curtain):
        """One curtain: gathered on the rod, drawn to a sash at its outer edge, loose below.

        (ox, oy) is the fixed outer top corner on the wall. `along` runs from
        there toward the opening. `facing` looks into the room.
        """
        ax, ay = along
        fx, fy = facing
        rnd = random.Random(seed)
        folds = max(4, int(round(width / 0.082)))
        p1, p2, p3 = rnd.uniform(0.0, math.tau), rnd.uniform(0.0, math.tau), rnd.uniform(0.0, math.tau)
        wobble = rnd.uniform(0.5, 0.9)
        w_tie = min(0.34, max(0.16, 0.125 / width))
        w_bot = rnd.uniform(0.50, 0.60)
        height = top_z - bottom_z
        base = 0.020

        def spread(t):
            if t <= tie_at:
                k = t / tie_at
                wide = 1.0 - (1.0 - w_tie) * (k ** 1.7)
            else:
                k = min(1.0, (t - tie_at) / (1.0 - tie_at) * 2.4)
                wide = w_tie + (w_bot - w_tie) * (k * k * (3.0 - 2.0 * k))
            pinch = math.exp(-((t - tie_at) / 0.030) ** 2)
            return wide * (1.0 - 0.22 * pinch), pinch

        def point(u, t):
            wide, pinch = spread(t)
            phase = math.tau * folds * u + wobble * math.sin(math.tau * u * 1.3 + p1) + 0.35 * math.sin(t * 5.0 + p3)
            wave = math.sin(phase) + 0.22 * math.sin(2.0 * phase + p2)
            lit = 0.5 + 0.5 * max(-1.0, min(1.0, wave / 1.1))
            gather = max(0.0, (1.0 - wide) / (1.0 - w_tie))
            amp = 0.030 + 0.052 * min(1.0, gather)
            if t < 0.06:
                amp *= 0.45 + t * 9.0
            reach = u * wide * width + 0.006 * wave * (1.0 - min(1.0, gather))
            # Cloth pouches over the sash before it is pulled in.
            pouch = 0.032 * math.exp(-((t - (tie_at - 0.075)) / 0.05) ** 2) * (0.4 + 0.6 * u)
            out = base + amp * lit + pouch
            hem = 0.040 * (0.5 + 0.5 * math.sin(math.tau * u * 1.5 + p2)) * t ** 4
            # Between rod and sash the free edge hangs in a shallow swag.
            swag = 0.045 * u * math.sin(math.pi * min(1.0, t / tie_at)) if t < tie_at else 0.0
            light = (0.50 + 0.50 * lit ** 0.9) * (1.0 - 0.26 * pinch) * (1.0 - 0.10 * t)
            if t < 0.03:
                light = min(1.0, light * 1.06)
            return ox + ax * reach + fx * out, oy + ay * reach + fy * out, top_z - t * height - hem - swag, light

        cloth_sheet(max(25, folds * 5 + 1), 44, point, rgb, facing)
        # Sash: a pale band round the gathered cloth, knotted toward the room.
        wide, _pinch = spread(tie_at)
        tie_z = top_z - tie_at * height - 0.01
        bundle = wide * width
        ca = bundle * 0.5
        cd = base + 0.040
        ra = bundle * 0.5 + 0.014
        rd = 0.040 + 0.016
        steps = 18
        top_ring = []
        low_ring = []
        for k in range(steps):
            ang = k * math.tau / steps
            la = ca + math.cos(ang) * ra
            ld = cd + math.sin(ang) * rd
            dip = -0.010 * math.cos(ang)
            top_ring.append(cbm.verts.new((ox + ax * la + fx * ld, oy + ay * la + fy * ld, tie_z + 0.027 + dip)))
            low_ring.append(cbm.verts.new((ox + ax * la + fx * ld, oy + ay * la + fy * ld, tie_z - 0.027 + dip)))
        for k in range(steps):
            k2 = (k + 1) % steps
            ang = (k + 0.5) * math.tau / steps
            radial = (ax * math.cos(ang) + fx * math.sin(ang), ay * math.cos(ang) + fy * math.sin(ang), 0.0)
            face = quad_facing(cbm, (top_ring[k], top_ring[k2], low_ring[k2], low_ring[k]), radial)
            face.smooth = True
            tone = sash_rgb if math.sin(ang) > -0.2 else sash_dark
            for loop in face.loops:
                loop[ccol] = (*tone, 1.0)
        # The band runs back to a hook on the wall beside the outer edge.
        tube(
            cbm,
            [
                (ox + ax * (ca - ra) + fx * cd, oy + ay * (ca - ra) + fy * cd, tie_z),
                (ox - ax * 0.020 + fx * 0.020, oy - ay * 0.020 + fy * 0.020, tie_z + 0.006),
                (ox - ax * 0.034 + fx * 0.004, oy - ay * 0.034 + fy * 0.004, tie_z + 0.012),
            ],
            0.010,
            sides=5,
            rgb=sash_dark,
        )
        _ball(gbm, ox - ax * 0.034 + fx * 0.012, oy - ay * 0.034 + fy * 0.012, tie_z + 0.014, 0.014)
        # Knot and two hanging tails with tassels.
        knot_a = ca + ra * 0.25
        knot_d = cd + rd + 0.010
        kx = ox + ax * knot_a + fx * knot_d
        ky = oy + ay * knot_a + fy * knot_d
        solid_box(cbm, kx, ky, tie_z - 0.004, 0.044 if abs(ax) > 0.5 else 0.030, 0.030 if abs(ax) > 0.5 else 0.044, 0.050, sash_rgb)
        for tail, (shift, drop) in enumerate(((-0.014, 0.27), (0.016, 0.20))):
            tx = kx + ax * shift
            ty = ky + ay * shift
            sway = 0.012 * (1 if tail else -1)
            tube(
                cbm,
                [
                    (tx, ty, tie_z - 0.012),
                    (tx + ax * sway * 0.5 + fx * 0.006, ty + ay * sway * 0.5 + fy * 0.006, tie_z - 0.03 - drop * 0.35),
                    (tx + ax * sway, ty + ay * sway, tie_z - 0.03 - drop * 0.75),
                    (tx + ax * sway * 1.2 - fx * 0.004, ty + ay * sway * 1.2 - fy * 0.004, tie_z - 0.03 - drop),
                ],
                (0.0085, 0.0075, 0.0070, 0.0065),
                sides=5,
                rgb=sash_rgb,
            )
            ex = tx + ax * sway * 1.2 - fx * 0.004
            ey = ty + ay * sway * 1.2 - fy * 0.004
            lathe(cbm, ex, ey, tie_z - 0.03 - drop - 0.062, ((0.0, 0.016), (0.012, 0.019), (0.045, 0.014), (0.052, 0.007), (0.066, 0.011)), segments=7, rgb=sash_dark)
        cloth_rects.append((
            "x" if abs(ay) > 0.5 else "y",
            min(oy, oy + ay * width) if abs(ay) > 0.5 else min(ox, ox + ax * width),
            max(oy, oy + ay * width) if abs(ay) > 0.5 else max(ox, ox + ax * width),
            bottom_z - 0.05,
            top_z + 0.03,
            ox if abs(ay) > 0.5 else oy,
        ))

    def curtain_rod(x0, y0, x1, y1, z):
        """Wooden pole on two brackets, with turned gilt ends."""
        tube(tbm, [(x0, y0, z), (x1, y1, z)], 0.015, sides=8, smooth=False)
        _ball(gbm, x0, y0, z, 0.026)
        _ball(gbm, x1, y1, z, 0.026)

    # Curtains on the east windows: two tied panels each, hung clear of the glass.
    east_face = x_e - 0.057
    for _name, yy, zz, hw, hh in spec["windows"]:
        rod_z = zz + hh + 0.24
        hem_z = zz - hh - 0.42
        reach = hw + 0.22
        for side in (-1.0, 1.0):
            tied_curtain(east_face, yy + side * reach, rod_z, hem_z, reach - 0.015, (0.0, -side), (-1.0, 0.0), int(zz * 10) + (3 if side > 0 else 7))
        curtain_rod(east_face - 0.050, yy - reach - 0.06, east_face - 0.050, yy + reach + 0.06, rod_z + 0.012)
        for side in (-1.0, 1.0):
            _box(tbm, east_face - 0.020, yy + side * (reach + 0.03), rod_z + 0.012, 0.070, 0.022, 0.040)
    # The bow takes one panel at each jamb, tied back against the wall.
    bow_rod = 2.58
    bow_n = y_s + 1.15
    bow_w = x_e - 1.35
    tied_curtain(east_face, bow_n + 0.02, bow_rod, 0.42, 0.62, (0.0, -1.0), (-1.0, 0.0), 41)
    curtain_rod(east_face - 0.050, bow_n + 0.08, east_face - 0.050, bow_n - 0.70, bow_rod + 0.012)
    south_face_c = y_s + 0.057
    tied_curtain(bow_w - 0.02, south_face_c, bow_rod, 0.42, 0.62, (1.0, 0.0), (0.0, 1.0), 43)
    curtain_rod(bow_w - 0.08, south_face_c + 0.050, bow_w + 0.70, south_face_c + 0.050, bow_rod + 0.012)
    # Folded, tied curtains flank the glazed rear door and stay clear of the leaf.
    west_face = panel_x + 0.03
    door_rod = panel_z0 + 0.055
    door_reach = door_half + 0.60
    for side in (-1.0, 1.0):
        tied_curtain(west_face, door_y + side * door_reach, door_rod, 0.15, 0.47, (0.0, -side), (1.0, 0.0), 51 if side > 0 else 57, tie_at=0.55)
        _box(tbm, west_face + 0.020, door_y + side * (door_reach + 0.03), door_rod + 0.012, 0.070, 0.022, 0.040)
    curtain_rod(west_face + 0.050, door_y - door_reach - 0.06, west_face + 0.050, door_y + door_reach + 0.06, door_rod + 0.012)
    # No painting may sit on glass, on the door, in the bow, or behind cloth.
    east_keep_out = [(door[0] - door[1] - 0.10, door[0] + door[1] + 0.10, 0.0, door[3] + 0.06), (y_s, bow_n, 0.0, z1)]
    for _name, yy, zz, hw, hh in spec["windows"]:
        east_keep_out.append((yy - hw - 0.04, yy + hw + 0.04, zz - hh - 0.04, zz + hh + 0.04))
    for axis, lo, hi, zb, zt, plane in cloth_rects:
        if axis == "x" and abs(plane - east_face) < 0.01:
            east_keep_out.append((lo - 0.06, hi + 0.06, zb, zt))
    for ay, az, aw, ah, _uv in east_art:
        y0a, y1a = ay - aw * 0.5 - 0.045, ay + aw * 0.5 + 0.045
        z0a, z1a = az - ah * 0.5 - 0.045, az + ah * 0.5 + 0.045
        for ky0, ky1, kz0, kz1 in east_keep_out:
            if y0a < ky1 and y1a > ky0 and z0a < kz1 and z1a > kz0:
                raise RuntimeError(f"east painting at y={ay:.2f} z={az:.2f} overlaps an opening or a curtain")
    print("EASTART", [(round(-ay, 2), round(az, 2)) for ay, az, _w, _h, _uv in east_art], flush=True)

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
    walnut_bright.inputs["Bright"].default_value = 0.0
    walnut_bright.inputs["Contrast"].default_value = 0.0
    joinery_m.node_tree.links.new(walnut_tex.outputs["Color"], walnut_bright.inputs["Color"])
    # Vertex colour carries a light edge wear. White leaves the grain unchanged.
    wear_node = joinery_m.node_tree.nodes.new("ShaderNodeVertexColor")
    wear_node.layer_name = "Color"
    wear_mix = joinery_m.node_tree.nodes.new("ShaderNodeMixRGB")
    wear_mix.blend_type = "MULTIPLY"
    wear_mix.inputs["Fac"].default_value = 1.0
    joinery_m.node_tree.links.new(walnut_bright.outputs["Color"], wear_mix.inputs["Color1"])
    joinery_m.node_tree.links.new(wear_node.outputs["Color"], wear_mix.inputs["Color2"])
    joinery_m.node_tree.links.new(wear_mix.outputs["Color"], joinery_bsdf.inputs["Base Color"])
    joinery_bsdf.inputs["Roughness"].default_value = 0.96
    joinery_bsdf.inputs["Metallic"].default_value = 0.0
    rough_path = os.path.join(os.path.dirname(__file__), "..", "public", "textures", "ollivanders", "furniture_rough.jpg")
    rough_img = bpy.data.images.load(rough_path, check_existing=True)
    rough_img.colorspace_settings.name = "Non-Color"
    rough_tex = joinery_m.node_tree.nodes.new("ShaderNodeTexImage")
    rough_tex.image = rough_img
    rough_tex.extension = "REPEAT"
    joinery_m.node_tree.links.new(rough_tex.outputs["Color"], joinery_bsdf.inputs["Roughness"])
    nor_path = os.path.join(os.path.dirname(__file__), "..", "public", "textures", "ollivanders", "furniture_nor.png")
    nor_img = bpy.data.images.load(nor_path, check_existing=True)
    nor_img.colorspace_settings.name = "Non-Color"
    nor_tex = joinery_m.node_tree.nodes.new("ShaderNodeTexImage")
    nor_tex.image = nor_img
    nor_tex.extension = "REPEAT"
    nor_node = joinery_m.node_tree.nodes.new("ShaderNodeNormalMap")
    nor_node.inputs["Strength"].default_value = 0.6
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
    furn_lid = _furn("bay_ollivanders__counter_lid", lid_bm)
    lid_pivot = bpy.data.objects.new("olli_pivot_counter_lid", None)
    bpy.context.scene.collection.objects.link(lid_pivot)
    lid_pivot.location = (cx, hinge_y, top_z)
    furn_lid.parent = None
    furn_left = _furn("bay_ollivanders__furn_cabinet_left", left_bm)
    furn_lamp = _furn("bay_ollivanders__furn_cabinet_lamp", lamp_bm)
    furn_south = _furn("bay_ollivanders__furn_cabinet_south", south_bm)
    # The west end has to shade as solid wood, not as an open shell.
    for solid in (furn_lamp, furn_south):
        bm_n = bmesh.new()
        bm_n.from_mesh(solid.data)
        bmesh.ops.recalc_face_normals(bm_n, faces=list(bm_n.faces))
        bm_n.to_mesh(solid.data)
        bm_n.free()
        solid.data.update()
    # Handled edges wear a little lighter and darker than the sheltered faces.
    for solid in (furn_stock, furn_counter, furn_left, furn_lamp, furn_south, structure):
        _wear_edges(solid)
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
    stock_bsdf.inputs["Roughness"].default_value = 0.78
    stock_bsdf.inputs["Emission Strength"].default_value = 0.0
    stock_color = stock_m.node_tree.nodes.new("ShaderNodeVertexColor")
    stock_color.layer_name = "Color"
    label_path = os.path.join(os.path.dirname(__file__), "..", "public", "textures", "ollivanders", "case_surface.png")
    label_img = bpy.data.images.load(label_path, check_existing=True)
    label_tex = stock_m.node_tree.nodes.new("ShaderNodeTexImage")
    label_tex.image = label_img
    stock_mix = stock_m.node_tree.nodes.new("ShaderNodeMixRGB")
    stock_mix.blend_type = "MULTIPLY"
    stock_mix.inputs["Fac"].default_value = 0.82
    stock_m.node_tree.links.new(label_tex.outputs["Color"], stock_mix.inputs["Color1"])
    stock_m.node_tree.links.new(stock_color.outputs["Color"], stock_mix.inputs["Color2"])
    stock_m.node_tree.links.new(stock_mix.outputs["Color"], stock_bsdf.inputs["Base Color"])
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
    _promote_color(stock)
    _promote_color(cloth)
    art_m = bpy.data.materials.get("bay_ollivanders_art") or bpy.data.materials.new("bay_ollivanders_art")
    art_m.use_nodes = True
    art_bsdf = next(node for node in art_m.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    art_bsdf.inputs["Roughness"].default_value = 0.8
    atlas = bpy.data.images.load(os.path.join(os.path.dirname(__file__), "sources", "ollivanders_portraits.png"), check_existing=True)
    tex = art_m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = atlas
    art_m.node_tree.links.new(tex.outputs["Color"], art_bsdf.inputs["Base Color"])
    # The atlas is four columns wide: three of portraits, then the wand chart.
    for art_face in art_bm.faces:
        for loop in art_face.loops:
            u, v = loop[art_uv].uv
            loop[art_uv].uv = (u * 0.75, v)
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
    shade_bsdf.inputs["Emission Strength"].default_value = 0.04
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
        structure, stock, cloth, art, furn_stock, furn_counter, furn_left, furn_lamp, furn_south,
    )
