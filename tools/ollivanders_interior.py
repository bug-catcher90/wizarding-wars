"""Shop interior for the open ground-and-middle volume.

The attic slab is the ceiling. A balcony projects from a west partition, and
the stair to it sits on the south wall behind that partition. Shelving is the
built-in storage on the long walls. Loose props stay out of this pass.
"""

from __future__ import annotations

import math

import bmesh
import bpy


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


def build_interior(spec, timber_m, wood_m, sage_m):
    """Walls, floors, ceiling, balcony, south stair, and built-in shelves.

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

    # Openings are left out of the panels. A boolean on these thin walls was
    # deleting the plaster and leaving the stone showing.
    def remaining(rect, holes):
        rects = [rect]
        for hole in holes:
            nxt = []
            hu0, hu1, hv0, hv1 = hole
            for u0, u1, v0, v1 in rects:
                if hu1 <= u0 or hu0 >= u1 or hv1 <= v0 or hv0 >= v1:
                    nxt.append((u0, u1, v0, v1))
                    continue
                if hu0 > u0:
                    nxt.append((u0, min(hu0, u1), v0, v1))
                if hu1 < u1:
                    nxt.append((max(hu1, u0), u1, v0, v1))
                mu0, mu1 = max(u0, hu0), min(u1, hu1)
                if hv0 > v0:
                    nxt.append((mu0, mu1, v0, min(hv0, v1)))
                if hv1 < v1:
                    nxt.append((mu0, mu1, max(hv1, v0), v1))
            rects = [r for r in nxt if r[1] - r[0] > 0.04 and r[3] - r[2] > 0.04]
        return rects

    sbm = bmesh.new()

    def panel(axis, fixed, rect, holes, sign):
        """`axis` is 'x' for a north/south wall (span in x, height in z)."""
        for u0, u1, v0, v1 in remaining(rect, holes):
            if axis == "y":
                _box(sbm, fixed + sign * t * 0.5, (u0 + u1) * 0.5, (v0 + v1) * 0.5, t, u1 - u0, v1 - v0)
            else:
                _box(sbm, (u0 + u1) * 0.5, fixed + sign * t * 0.5, (v0 + v1) * 0.5, u1 - u0, t, v1 - v0)

    door = spec["door_e"]
    wdoor = spec["door_w"]
    bow = spec["bow"]
    chim = spec["chimney"]
    chim_x1 = chim[0] + chim[2] * 0.5 + 0.06
    chim_y0 = chim[1] - chim[3] * 0.5 - 0.06
    # East wall stops short of the bow. Door and the two north windows are open.
    east_holes = [
        (door[0] - door[1] - 0.04, door[0] + door[1] + 0.04, z0, door[2] + door[3] * 0.5 + 0.04),
    ]
    for _name, yy, zz, hw, hh in spec["windows"]:
        east_holes.append((yy - hw - 0.04, yy + hw + 0.04, zz - hh - 0.02, zz + hh + 0.02))
    panel("y", x_e, (y_s + 1.15, y_n - t, z0, z1), east_holes, -1)
    panel("y", x_w, (y_s + t, chim_y0, z0, z1), [
        (wdoor[0] - wdoor[1] - 0.04, wdoor[0] + wdoor[1] + 0.04, z0, wdoor[2] + wdoor[3] * 0.5 + 0.04),
    ], 1)
    panel("x", y_n, (chim_x1, x_e - t, z0, z1), [], -1)
    panel("x", y_s, (x_w + t, x_e - 1.35, z0, z1), [], 1)
    lining = _obj_from_bm("olli_in_lining", sbm, sage_m)

    # Partition behind the balcony. The stair is on its west side.
    part_x = x_w + 2.35
    part_t = 0.08
    door_y0, door_y1 = y_s + 1.15, y_s + 2.05
    part_top = z1 - 0.02
    panels = [
        _cube("olli_in_part_s", (part_x, (y_s + 0.08 + door_y0) * 0.5, (deck_z + part_top) * 0.5), (part_t, door_y0 - (y_s + 0.08), part_top - deck_z), sage_m),
        _cube("olli_in_part_n", (part_x, (door_y1 + (y_n - 1.55)) * 0.5, (deck_z + part_top) * 0.5), (part_t, (y_n - 1.55) - door_y1, part_top - deck_z), sage_m),
        _cube("olli_in_part_h", (part_x, (door_y0 + door_y1) * 0.5, (deck_z + 1.95 + part_top) * 0.5), (part_t, door_y1 - door_y0, part_top - (deck_z + 1.95)), sage_m),
    ]
    sage = _join([lining] + panels, "bay_ollivanders__sage", sage_m)

    # Floors. Ground and attic only — the middle storey stays open.
    floor = _cube(
        "olli_in_floor",
        ((x_e + x_w) * 0.5, (y_n + y_s) * 0.5, 0.045),
        (x_e - x_w - 0.02, y_n - y_s - 0.02, 0.07),
        wood_m,
    )
    bow_floor = _cube(
        "olli_in_bow_floor",
        (bow[0] + 0.15, bow[1] - 0.05, 0.045),
        (1.15, 1.15, 0.07),
        wood_m,
    )
    attic = _cube(
        "olli_in_attic_floor",
        ((x_e + x_w) * 0.5, (y_n + y_s) * 0.5, spec["attic"] + 0.035),
        (x_e - x_w + 0.08, y_n - y_s + 0.08, 0.07),
        wood_m,
    )
    # Balcony deck, east of the partition, stopping at the shelf fronts.
    deck_e = part_x + 1.85
    shelf_n = y_n - 0.50
    shelf_s = y_s + 0.50
    deck = _cube(
        "olli_in_deck",
        ((part_x + deck_e) * 0.5, (shelf_n + shelf_s) * 0.5, deck_z - 0.04),
        (deck_e - part_x, shelf_n - shelf_s, 0.08),
        wood_m,
    )
    # Only the turn of the stair, against the west wall. The flights stay open.
    land_x1 = x_w + 0.95
    landing = _cube(
        "olli_in_landing",
        ((x_w + 0.08 + land_x1) * 0.5, (y_s + 0.12 + door_y1) * 0.5, deck_z * 0.5 + z0 * 0.5 - 0.04),
        (land_x1 - (x_w + 0.08), door_y1 - (y_s + 0.12), 0.08),
        wood_m,
    )
    wood = _join([floor, bow_floor, attic, deck, landing], "bay_ollivanders__wood", wood_m)
    _uv_floor(wood)

    tbm = bmesh.new()
    bbm = bmesh.new()

    def post(x, y, z_a, z_b, sx=0.07, sy=0.07):
        _box(tbm, x, y, (z_a + z_b) * 0.5, sx, sy, z_b - z_a)

    def rail(x0, x1, y0, y1, z, sx, sy, sz):
        _box(tbm, (x0 + x1) * 0.5, (y0 + y1) * 0.5, z, abs(x1 - x0) + sx, abs(y1 - y0) + sy, sz)

    # Perimeter plate and the two rails that frame the blue plaster.
    for z, sz in ((z0 + 0.08, 0.12), (2.55, 0.09), (4.55, 0.08), (z1 - 0.06, 0.12)):
        rail(x_w, x_e, y_n, y_n, z, 0.0, 0.08, sz)
        rail(x_w, x_e, y_s, y_s, z, 0.0, 0.08, sz)
        rail(x_w, x_w, y_s, y_n, z, 0.08, 0.0, sz)
        rail(x_e, x_e, y_s, y_n, z, 0.08, 0.0, sz)

    # Ceiling joists, north-south, under the attic floor.
    x = x_w + 0.45
    while x < x_e - 0.3:
        _box(tbm, x, (y_n + y_s) * 0.5, z1 - 0.12, 0.07, (y_n - y_s) - 0.2, 0.14)
        x += 0.85
    for y in (y_n - (y_n - y_s) * 0.33, y_n - (y_n - y_s) * 0.66):
        _box(tbm, (x_e + x_w) * 0.5, y, z1 - 0.22, (x_e - x_w) - 0.3, 0.12, 0.16)

    # Balcony railing on the east edge and the short returns.
    rail_z = deck_z + 0.03
    y = shelf_s + 0.08
    while y < shelf_n - 0.05:
        post(deck_e, y, rail_z, rail_z + 0.92, 0.035, 0.035)
        y += 0.13
    rail(deck_e, deck_e, shelf_s, shelf_n, rail_z + 0.90, 0.05, 0.0, 0.04)
    rail(deck_e, deck_e, shelf_s, shelf_n, rail_z + 0.48, 0.03, 0.0, 0.03)
    for y_end in (shelf_s, shelf_n):
        post(part_x + 0.15, y_end, rail_z, rail_z + 0.92, 0.05, 0.05)
        post(deck_e, y_end, rail_z, rail_z + 0.92, 0.05, 0.05)
        rail(part_x, deck_e, y_end, y_end, rail_z + 0.90, 0.0, 0.045, 0.04)

    # Partition jambs and head.
    post(part_x, door_y0, deck_z, part_top, 0.07, 0.07)
    post(part_x, door_y1, deck_z, part_top, 0.07, 0.07)
    rail(part_x, part_x, door_y0, door_y1, deck_z + 1.98, 0.07, 0.0, 0.08)
    post(part_x, y_s + 0.12, deck_z, part_top, 0.07, 0.07)
    post(part_x, y_n - 1.6, deck_z, part_top, 0.07, 0.07)

    # South stair, west of the partition. Two steep flights and a landing.
    rise_n = 16
    rise = (deck_z - z0) / rise_n
    going = 0.185
    sw = 0.74
    flight_y = y_s + 0.48
    # First flight climbs west.
    x = part_x - 0.12
    for i in range(8):
        top = z0 + rise * (i + 1)
        # Treads overlap so the building lean cannot open a gap between them.
        _box(tbm, x - going * 0.5, flight_y, top - 0.03, going + 0.10, sw, 0.06)
        _box(tbm, x - going * 0.02, flight_y, top - rise * 0.5, 0.06, sw, rise + 0.04)
        x -= going
    turn_x = x
    # Landing nosing into the return flight.
    ret_y = flight_y + sw * 0.5 + 0.08 + sw * 0.5
    # Second flight climbs east and lands on the balcony.
    x = turn_x + going
    for i in range(8):
        top = z0 + rise * (8 + i + 1)
        _box(tbm, x + going * 0.5, ret_y, top - 0.03, going + 0.10, sw, 0.06)
        if i < 7:
            _box(tbm, x + going * 0.02, ret_y, top - rise * 0.5, 0.06, sw, rise + 0.04)
        x += going
    # Handrail along the first flight.
    run = 8 * going
    rail(
        part_x - 0.05,
        part_x - 0.12 - run,
        flight_y - sw * 0.5 - 0.02,
        flight_y - sw * 0.5 - 0.02,
        z0 + rise * 4 + 0.72,
        0.0,
        0.04,
        0.04,
    )
    post(part_x - 0.08, flight_y, z0, z0 + 0.95, 0.06, 0.06)
    post(turn_x, flight_y, z0 + rise * 8, z0 + rise * 8 + 0.9, 0.06, 0.06)

    def shelf_run(x0, x1, y_back, depth, z_lo, z_hi, sign):
        """A run of bays. `sign` is the direction from the wall into the room."""
        if x1 - x0 < 0.4:
            return
        bay = 0.9
        upright = 0.045
        back = 0.02
        n = max(1, int(round((x1 - x0) / bay)))
        step = (x1 - x0) / n
        front = y_back + sign * depth
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * back * 0.5, (z_lo + z_hi) * 0.5, x1 - x0, back, z_hi - z_lo)
        # Plinth and a door panel per bay.
        _box(tbm, (x0 + x1) * 0.5, y_back + sign * depth * 0.5, z_lo + 0.36, x1 - x0, depth, 0.72)
        zs = []
        z = z_lo + 0.86
        while z < z_hi - 0.18:
            zs.append(z)
            z += 0.36
        for i in range(n + 1):
            px = x0 + step * i
            post_y = y_back + sign * depth * 0.5
            _box(tbm, px, post_y, (z_lo + z_hi) * 0.5, upright, depth * 0.92, z_hi - z_lo)
        for i in range(n):
            bx0 = x0 + step * i + upright
            bx1 = x0 + step * (i + 1) - upright * 0.2
            if bx1 - bx0 < 0.25:
                continue
            panel_y = y_back + sign * (depth - 0.02)
            _box(tbm, (bx0 + bx1) * 0.5, panel_y, z_lo + 0.40, bx1 - bx0 - 0.06, 0.02, 0.52)
            for sz in zs:
                _box(tbm, (bx0 + bx1) * 0.5, y_back + sign * depth * 0.5, sz, bx1 - bx0, depth * 0.96, 0.028)
                # Two rows of boxes on each shelf.
                slots = max(1, int((bx1 - bx0) / 0.28))
                gap = (bx1 - bx0) / slots
                for s in range(slots):
                    cx = bx0 + gap * (s + 0.5)
                    jitter = 0.85 + 0.15 * (math.sin(cx * 3.1 + sz * 2.2) * 0.5 + 0.5)
                    bw = min(0.24, gap - 0.03) * jitter
                    bh = 0.16 + 0.05 * (math.sin(cx * 1.7 + sz) * 0.5 + 0.5)
                    for row, deep in ((0.34, 0.16), (0.68, 0.15)):
                        by = y_back + sign * depth * row
                        _box(bbm, cx, by, sz + 0.02 + bh * 0.5, bw, deep, bh)

    # North and south storage. They stop for the chimney, the bow, and the stair.
    chim_x1 = chim[0] + chim[2] * 0.5 + 0.08
    shelf_run(chim_x1, x_e - 0.35, y_n - 0.02, 0.46, z0, z1 - 0.18, -1.0)
    shelf_run(part_x + 0.08, x_e - 1.55, y_s + 0.02, 0.46, z0, z1 - 0.18, 1.0)
    # Upper shelves on the partition, the storage you see behind the railing.
    # Built as a short east-facing run by swapping axes: reuse x as the span along Y.
    # A dedicated strip of uprights is clearer than rotating the helper.
    py0, py1 = door_y1 + 0.15, y_n - 1.7
    if py1 - py0 > 0.5:
        _box(tbm, part_x + 0.28, (py0 + py1) * 0.5, (deck_z + 0.15 + z1) * 0.5, 0.42, py1 - py0, z1 - deck_z - 0.25)
        z = deck_z + 0.45
        while z < z1 - 0.35:
            _box(tbm, part_x + 0.28, (py0 + py1) * 0.5, z, 0.40, py1 - py0 - 0.04, 0.028)
            z += 0.36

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
        "stair door",
        round(door_y0, 2),
        round(door_y1, 2),
        "partition x",
        round(part_x, 2),
    )
    return sage, wood, [structure, boxes]
