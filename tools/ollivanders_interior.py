"""Shop interior for the open ground-and-middle volume.

The attic slab is the ceiling. An open balcony floor sits at the middle
height. A stone ladder on the north wall, behind the bow, climbs to that
floor and then continues up the same wall to the attic. The bow and the
balcony's back wall are shelves. Loose props stay out of this pass.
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
    lining.name = "bay_ollivanders__sage"
    sage = lining

    # Stone ladder on the north wall, behind the bow. It climbs west to the
    # balcony, then keeps climbing the same wall to the attic.
    stair_w = 0.68
    going = 0.22
    n_low, n_high = 14, 14
    attic_top = spec["attic"] + 0.07
    rise_low = (deck_z - z0) / n_low
    rise_high = (attic_top - deck_z) / n_high
    x_stair0 = x_e - 0.95
    x_mid = x_stair0 - n_low * going
    x_top = x_mid - n_high * going
    stair_y = y_n - 0.08 - stair_w * 0.5
    stair_south = y_n - 0.08 - stair_w
    shelf_s = y_s + 0.52
    # Shelf wall just east of the chimney, the back wall of the open balcony.
    shelf_x = chim_x1 + 0.08
    shelf_d = 0.44
    deck_w = shelf_x + shelf_d + 0.06
    deck_e = x_mid + 0.22

    # Floors. Ground stays open. The attic is notched along the upper flight.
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
    attic_z = spec["attic"] + 0.035
    attic = _cube(
        "olli_in_attic_floor",
        ((x_e + x_w) * 0.5, (y_s + stair_south) * 0.5, attic_z),
        (x_e - x_w + 0.08, stair_south - y_s + 0.04, 0.07),
        wood_m,
    )
    attic_east = _cube(
        "olli_in_attic_east",
        ((x_stair0 + 0.25 + x_e) * 0.5, (stair_south + y_n - 0.04) * 0.5, attic_z),
        (x_e - (x_stair0 + 0.25), (y_n - 0.04) - stair_south, 0.07),
        wood_m,
    )
    attic_west = _cube(
        "olli_in_attic_west",
        ((x_w + x_top - 0.2) * 0.5, (stair_south + y_n - 0.04) * 0.5, attic_z),
        ((x_top - 0.2) - x_w, (y_n - 0.04) - stair_south, 0.07),
        wood_m,
    )
    # Landing at the top of the ladder, joined to the attic floor.
    land = _cube(
        "olli_in_attic_land",
        (x_top + 0.10, (stair_south - 0.10 + stair_y) * 0.5, attic_z),
        (0.55, stair_y - (stair_south - 0.10), 0.07),
        wood_m,
    )
    deck = _cube(
        "olli_in_deck",
        ((deck_w + deck_e) * 0.5, (shelf_s + stair_south) * 0.5, deck_z - 0.04),
        (deck_e - deck_w, stair_south - shelf_s, 0.08),
        wood_m,
    )
    wood = _join(
        [floor, bow_floor, attic, attic_east, attic_west, land, deck],
        "bay_ollivanders__wood",
        wood_m,
    )
    _uv_floor(wood)

    tbm = bmesh.new()
    bbm = bmesh.new()

    def post(x, y, z_a, z_b, sx=0.07, sy=0.07):
        _box(tbm, x, y, (z_a + z_b) * 0.5, sx, sy, z_b - z_a)

    def rail(x0, x1, y0, y1, z, sx, sy, sz):
        _box(tbm, (x0 + x1) * 0.5, (y0 + y1) * 0.5, z, abs(x1 - x0) + sx, abs(y1 - y0) + sy, sz)

    # Perimeter plate and the rails that frame the plaster. The north rails
    # stop for the ladder so they do not cut through the treads.
    for z, sz in ((z0 + 0.08, 0.12), (2.55, 0.09), (4.55, 0.08), (z1 - 0.06, 0.12)):
        if z < 1.0:
            rail(x_w, x_e, y_n, y_n, z, 0.0, 0.08, sz)
        else:
            rail(x_w, x_top - 0.2, y_n, y_n, z, 0.0, 0.08, sz)
            rail(x_stair0 + 0.25, x_e, y_n, y_n, z, 0.0, 0.08, sz)
        rail(x_w, x_e, y_s, y_s, z, 0.0, 0.08, sz)
        rail(x_w, x_w, y_s, y_n, z, 0.08, 0.0, sz)
        rail(x_e, x_e, y_s + 1.2, y_n, z, 0.08, 0.0, sz)

    # Ceiling joists stop short of the ladder well.
    x = x_w + 0.45
    while x < x_e - 0.3:
        if x_top - 0.3 < x < x_stair0 + 0.3:
            y_lo, y_hi = y_s + 0.15, stair_south - 0.05
            _box(tbm, x, (y_lo + y_hi) * 0.5, z1 - 0.12, 0.07, y_hi - y_lo, 0.14)
        else:
            _box(tbm, x, (y_n + y_s) * 0.5, z1 - 0.12, 0.07, (y_n - y_s) - 0.2, 0.14)
        x += 0.85
    for y in (y_s + (stair_south - y_s) * 0.38, y_s + (stair_south - y_s) * 0.72):
        _box(tbm, (x_e + x_w) * 0.5, y, z1 - 0.22, (x_e - x_w) - 0.3, 0.12, 0.16)

    # Railing on the open east edge of the balcony, with a gap at the ladder.
    rail_z = deck_z + 0.03
    y = shelf_s + 0.08
    arrive = stair_south - 0.75
    while y < arrive:
        post(deck_e, y, rail_z, rail_z + 0.92, 0.035, 0.035)
        y += 0.13
    rail(deck_e, deck_e, shelf_s, arrive, rail_z + 0.90, 0.05, 0.0, 0.04)
    rail(deck_e, deck_e, shelf_s, arrive, rail_z + 0.48, 0.03, 0.0, 0.03)
    post(deck_w + 0.08, shelf_s, rail_z, rail_z + 0.92, 0.05, 0.05)
    post(deck_e, shelf_s, rail_z, rail_z + 0.92, 0.05, 0.05)
    rail(deck_w, deck_e, shelf_s, shelf_s, rail_z + 0.90, 0.0, 0.045, 0.04)

    # Stone ladder. Treads overlap so the building lean cannot open a gap.
    sbm_stone = bmesh.new()

    def stone_flight(x_from, count, z_from, rise):
        for i in range(count):
            top = z_from + rise * (i + 1)
            cx = x_from - (i + 0.5) * going
            _box(sbm_stone, cx, stair_y, top - 0.05, going + 0.14, stair_w, 0.10)
            _box(
                sbm_stone,
                cx,
                y_n - 0.09,
                top - rise * 0.5,
                going * 0.85,
                0.16,
                rise + 0.04,
            )

    def stone_stringer(x_from, count, z_from, rise):
        run = count * going
        height = count * rise
        _box_rot(
            sbm_stone,
            x_from - run * 0.5,
            y_n - 0.11,
            z_from + height * 0.5,
            math.hypot(run, height) * 0.94,
            0.18,
            0.22,
            (0.0, math.pi + math.atan2(height, run), 0.0),
        )

    stone_flight(x_stair0, n_low, z0, rise_low)
    stone_stringer(x_stair0, n_low, z0, rise_low)
    stone_flight(x_mid, n_high, deck_z, rise_high)
    stone_stringer(x_mid, n_high, deck_z, rise_high)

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

    # South wall, the short north bay east of the ladder, the balcony's
    # back wall, and the bow.
    shelf_run(x_stair0 + 0.30, x_e - 0.30, y_n - 0.02, 0.40, z0, z1 - 0.18, -1.0)
    shelf_run(x_w + 0.20, x_e - 1.70, y_s + 0.02, 0.46, z0, z1 - 0.18, 1.0)
    shelf_run_y(shelf_s, stair_south - 0.05, shelf_x, shelf_d, deck_z + 0.02, z1 - 0.15, 1.0)
    arc_shelves()

    structure = _obj_from_bm("olli_in_structure", tbm, timber_m)
    boxes = _obj_from_bm("olli_in_boxes", bbm, timber_m)
    stair = _obj_from_bm("olli_in_stair", sbm_stone, stone_m)
    _mark(structure, 1.0)
    _mark(boxes, 2.0)
    print(
        "interior lining",
        len(sage.data.polygons),
        "structure",
        len(structure.data.polygons),
        "boxes",
        len(boxes.data.polygons),
        "stair",
        len(stair.data.polygons),
        "x",
        round(x_stair0, 2),
        round(x_mid, 2),
        round(x_top, 2),
        "y",
        round(stair_south, 2),
        round(stair_y, 2),
    )
    return sage, wood, [structure, boxes], stair
