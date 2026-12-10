"""The inn shell that the game draws.

Built in game metres, then centered for the bay export. Blender Y is -game Z
so a Y-up glTF lands on the valley axes without a mirror. Collision in
valley.ts uses these same faces: wall thickness 0.406, floors at the terrace
and the loft, stair treads on the dogleg solids.

  Called from tools/bay_kit.py after the atlas is seated.
"""

import math
import os

import bpy
import mathutils

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CENTER_TS = os.path.join(ROOT, "src", "data", "innAssembly.ts")
RENDERS = os.path.join(ROOT, "docs", "bellhollow", "inn", "foundation")

X0, Z0, X1, Z1 = 8.0, 6.0, 22.0, 20.0
GROUND = 2.35
STOREY = 3.125
THICK = 0.406
LOFT = GROUND + STOREY
WALL_TOP = GROUND + 2 * STOREY
WEST, EAST = X0 + THICK, X1 - THICK
NORTH, SOUTH = Z0 + THICK, Z1 - THICK
PIER_X = 15.0
GALLERY_Z = 13.42
KITCHEN_Z = 9.02
KITCHEN_RETURN = 16.62

# Same dogleg as wellAgainst(..., 'e', 'n') and dogleg() in valley.ts.
RISE = STOREY / 18
GOING = 0.28
COUNT = 9
INSET = 0.92
WELL_X0 = X1 - INSET - 2.4
WELL_Z0 = Z0 + INSET
WELL_X1 = WELL_X0 + 2.4
WELL_Z1 = WELL_Z0 + COUNT * GOING + 1.22


def game_box(bm, x, z, y, sx, sz, sy):
    add_box(bm, (x, -z, y), (sx, sz, sy))


def cut_rects(rect, holes):
    rects = [rect]
    for hole in holes:
        nxt = []
        ha0, ha1, hy0, hy1 = hole
        for ra0, ra1, ry0, ry1 in rects:
            if ha1 <= ra0 or ha0 >= ra1 or hy1 <= ry0 or hy0 >= ry1:
                nxt.append((ra0, ra1, ry0, ry1))
                continue
            if hy0 > ry0:
                nxt.append((ra0, ra1, ry0, min(ry1, hy0)))
            if hy1 < ry1:
                nxt.append((ra0, ra1, max(ry0, hy1), ry1))
            mid0, mid1 = max(ry0, hy0), min(ry1, hy1)
            if mid1 - mid0 > 0.02:
                if ha0 > ra0:
                    nxt.append((ra0, min(ra1, ha0), mid0, mid1))
                if ha1 < ra1:
                    nxt.append((max(ra0, ha1), ra1, mid0, mid1))
        rects = [item for item in nxt if item[1] - item[0] > 0.04 and item[3] - item[2] > 0.04]
    return rects


WALK = GROUND + 0.02
DOOR_HALF = 0.78
DOOR_CROWN = 2.64
WIN_HALF = 0.78
WIN_HALF_LOW = 0.80
WIN_CROWN = 2.86
WIN_CROWN_LOW = 2.72
WIN_SPRING = 2.16
DOOR_SPRING = 2.02


def frame_hole(at, y0, outer, spring, crown, sill):
    """The wall stops on the frame. Above the spring the cut follows the arch."""
    rise = max(crown - spring, 0.05)
    # The plaster face is pulled 7 cm back from every cut, so the hole has to
    # sit well inside the frame or the street shows as a slot down the jamb.
    tuck = 0.12
    holes = [(at - outer + tuck, at + outer - tuck, y0 + sill, y0 + spring)]
    z = spring
    while z < crown - 0.015:
        z1 = min(crown, z + 0.06)
        mid = (z + z1) * 0.5
        t = (mid - spring) / rise
        half = outer * math.sqrt(max(0.0, 1.0 - t * t)) - tuck
        if half > 0.05:
            holes.append((at - half, at + half, y0 + z - 0.012, y0 + z1 + 0.012))
        z = z1
    return holes


def proud_rails(timber, axis, fixed, a0, a1, y0, y1, holes, outward):
    """Horizontal members on the street face, broken where an opening passes."""
    if outward == 0:
        return
    for y in (y0 + 0.14, y0 + 1.08, y0 + 2.52, y1 - 0.07):
        blocked = [(h0, h1, y - 0.25, y + 0.25) for h0, h1, b0, b1 in holes if b0 < y < b1]
        for s0, s1, _r0, _r1 in cut_rects((a0, a1, y - 0.01, y + 0.01), blocked):
            if s1 - s0 < 0.25:
                continue
            face = fixed + outward * (THICK * 0.5 + 0.02)
            if axis == "z":
                game_box(timber, face, (s0 + s1) / 2, y, 0.06, s1 - s0, 0.09)
            else:
                game_box(timber, (s0 + s1) / 2, face, y, s1 - s0, 0.06, 0.09)


def wall_along_z(plaster, timber, x, z0, z1, y0, y1, holes, outward=0):
    thick = THICK - (0.05 if outward else 0)
    shift = -outward * 0.025 if outward else 0
    for a0, a1, b0, b1 in cut_rects((z0, z1, y0, y1), holes):
        inset0, inset1 = a0 + 0.07, a1 - 0.07
        if inset1 - inset0 > 0.05:
            game_box(plaster, x + shift, (inset0 + inset1) / 2, (b0 + b1) / 2, thick, inset1 - inset0, b1 - b0)
    posts = {z0, z1}
    for a0, a1, b0, b1 in holes:
        # Arch bands are a few centimetres tall. A post on each of them
        # would run the full storey through the glass.
        if b1 - b0 > 0.35:
            posts.add(a0)
            posts.add(a1)
    post = THICK + (0.03 if outward else 0)
    nudge = outward * 0.012
    for z in posts:
        if z0 - 0.02 <= z <= z1 + 0.02:
            game_box(timber, x + nudge, z, (y0 + y1) / 2, post, 0.14, y1 - y0)
    # Ground storey is masonry. Rails stay on the jettied upper floor.
    if outward and y0 >= LOFT - 0.2:
        proud_rails(timber, "z", x, z0, z1, y0, y1, holes, outward)


def wall_along_x(plaster, timber, z, x0, x1, y0, y1, holes, outward=0):
    thick = THICK - (0.05 if outward else 0)
    shift = -outward * 0.025 if outward else 0
    for a0, a1, b0, b1 in cut_rects((x0, x1, y0, y1), holes):
        inset0, inset1 = a0 + 0.07, a1 - 0.07
        if inset1 - inset0 > 0.05:
            game_box(plaster, (inset0 + inset1) / 2, z + shift, (b0 + b1) / 2, inset1 - inset0, thick, b1 - b0)
    posts = {x0, x1}
    for a0, a1, b0, b1 in holes:
        if b1 - b0 > 0.35:
            posts.add(a0)
            posts.add(a1)
    post = THICK + (0.03 if outward else 0)
    nudge = outward * 0.012
    for x in posts:
        if x0 - 0.02 <= x <= x1 + 0.02:
            game_box(timber, x, z + nudge, (y0 + y1) / 2, 0.14, post, y1 - y0)
    if outward and y0 >= LOFT - 0.2:
        proud_rails(timber, "x", z, x0, x1, y0, y1, holes, outward)


def transplant(src_name, bm, mapping):
    src = bpy.data.objects.get(src_name)
    if src is None:
        print("missing", src_name)
        return
    for poly in src.data.polygons:
        verts = []
        for li in poly.loop_indices:
            co = src.data.vertices[src.data.loops[li].vertex_index].co
            gx, gz, gy = mapping(co.x, co.y, co.z)
            verts.append((gx, -gz, gy))
        bm.faces.new([bm.verts.new(vert) for vert in verts])


def height_of(name):
    src = bpy.data.objects[name]
    zs = [vert.co.z for vert in src.data.vertices]
    return max(zs) - min(zs)


def windows(timber, glass, iron):
    def drop(prefix, floor, kind, at):
        src = bpy.data.objects.get(prefix + "__frame")
        if src is None:
            return
        zs = [vert.co.z for vert in src.data.vertices]
        base = GROUND + floor * STOREY + (max(zs) - min(zs)) / 2

        def mapping(x, y, z):
            if kind == "w":
                return (X0 + THICK / 2 + y, at + x, base + z)
            if kind == "e":
                return (X1 - THICK / 2 - y, at - x, base + z)
            if kind == "s":
                return (at + x, Z1 - THICK / 2 - y, base + z)
            return (at - x, Z0 + THICK / 2 + y, base + z)

        transplant(prefix + "__frame", timber, mapping)
        transplant(prefix + "__sill", timber, mapping)
        transplant(prefix + "__glass", glass, mapping)
        transplant(prefix + "__lead", iron, mapping)

    for floor, prefix in ((0, "bay_win_inn"), (1, "bay_win_inn_low")):
        for at in (8, 17):
            drop(prefix, floor, "w", at)
        for at in (12, 18):
            drop(prefix, floor, "n", at)
            drop(prefix, floor, "s", at)


def doors(timber, iron):
    frame = "bay_door_oak__frame"
    if bpy.data.objects.get(frame) is None:
        return
    half = height_of(frame) / 2

    def put(kind, at_x, at_z, floor_y):
        base = floor_y + half

        def mapping(x, y, z):
            if kind == "w":
                return (X0 + THICK / 2 + y, at_z + x, base + z)
            if kind == "e":
                return (X1 - THICK / 2 - y, at_z - x, base + z)
            # Partition leaves face the room to the south of the wall.
            sign = -1 if kind == "s" else 1
            return (at_x + x, at_z + sign * y, base + z)

        transplant(frame, timber, mapping)
        transplant("bay_door_oak__iron", iron, mapping)

    put("w", 0, 13, GROUND)
    put("e", 0, 13, GROUND)
    put("n", 15.7, KITCHEN_Z, GROUND)
    put("s", 11.14, GALLERY_Z, LOFT)
    put("s", 17.11, GALLERY_Z, LOFT)


def beam(bm, start, end, width, depth):
    """A board from start to end. start and end are game (x, z, y)."""
    pa = mathutils.Vector((start[0], -start[1], start[2]))
    pb = mathutils.Vector((end[0], -end[1], end[2]))
    delta = pb - pa
    length = delta.length
    if length < 0.05:
        return
    along = delta.normalized()
    hint = mathutils.Vector((0.0, 0.0, 1.0))
    if abs(along.dot(hint)) > 0.92:
        hint = mathutils.Vector((1.0, 0.0, 0.0))
    side = along.cross(hint).normalized()
    up = side.cross(along).normalized()
    mid = (pa + pb) * 0.5
    basis = mathutils.Matrix((
        (side.x, up.x, along.x, mid.x),
        (side.y, up.y, along.y, mid.y),
        (side.z, up.z, along.z, mid.z),
        (0.0, 0.0, 0.0, 1.0),
    ))
    tmp = bmesh.new()
    add_box(tmp, (0, 0, 0), (width, depth, length))
    tmp.transform(basis)
    copied = {vert: bm.verts.new(vert.co) for vert in tmp.verts}
    for face in tmp.faces:
        bm.faces.new([copied[vert] for vert in face.verts])
    tmp.free()


def balustrade(timber, points):
    """Newels on the tread, a sloping rail at the collision rail, balusters between."""
    if len(points) < 2:
        return
    rail = 0.90
    for point in (points[0], points[-1]):
        game_box(timber, point[0], point[1], point[2] + 0.52, 0.1, 0.1, 1.04)
    lifted = [(point[0], point[1], point[2] + rail) for point in points]
    for start, end in zip(lifted, lifted[1:]):
        beam(timber, start, end, 0.05, 0.046)
    for start, end in zip(points, points[1:]):
        span = math.hypot(end[0] - start[0], end[1] - start[1])
        count = max(1, int(span / 0.16))
        for index in range(count):
            t = (index + 0.5) / count
            x = start[0] + (end[0] - start[0]) * t
            z = start[1] + (end[1] - start[1]) * t
            y = start[2] + (end[2] - start[2]) * t
            game_box(timber, x, z, y + rail * 0.5, 0.032, 0.032, rail - 0.04)


def stairs(timber):
    """The same dogleg as valley.ts. Tread tops sit on the solids. dir is -1."""
    mouth = WELL_Z1
    direction = -1
    mid_x = (WELL_X0 + WELL_X1) / 2
    width = (WELL_X1 - WELL_X0) / 2
    skirt = INSET - THICK
    wall_inner_x = WELL_X1 + skirt
    wall_inner_z = WELL_Z0 - skirt
    lower_inner = mid_x + 0.04
    upper_inner = mid_x - 0.04
    open_x = WELL_X0
    upper_x = WELL_X0 + width * 0.5
    land_near = mouth + direction * COUNT * GOING
    land_top = GROUND + COUNT * RISE
    far_z = WELL_Z0

    def tread(x0, x1, z0, z1, top):
        xa, xb = min(x0, x1), max(x0, x1)
        za, zb = min(z0, z1), max(z0, z1)
        if xb - xa < 0.05 or zb - za < 0.05:
            return
        game_box(timber, (xa + xb) / 2, (za + zb) / 2, top - 0.045, xb - xa, zb - za, 0.09)

    def riser(x0, x1, z, y0, y1):
        if y1 - y0 < 0.02:
            return
        xa, xb = min(x0, x1), max(x0, x1)
        game_box(timber, (xa + xb) / 2, z, (y0 + y1) / 2, xb - xa, 0.028, y1 - y0)

    lower_points = []
    for i in range(COUNT):
        top = GROUND + (i + 1) * RISE
        z0 = mouth + direction * i * GOING
        z1 = mouth + direction * (i + 1) * GOING
        z_back = z0 - direction * (0.16 if i == 0 else 0.03)
        z_front = z1 + direction * 0.03
        tread(lower_inner, wall_inner_x, z_back, z_front, top)
        prev = WALK if i == 0 else GROUND + i * RISE
        riser(lower_inner, wall_inner_x, z1, prev, top)
        lower_points.append((lower_inner, mouth + direction * (i + 0.5) * GOING, top))
    lower_points.append((lower_inner, land_near, land_top))
    # The last lower nosing is the landing's near edge, so the two boards meet on a line.
    last_front = land_near + direction * 0.03
    tread(open_x, wall_inner_x, wall_inner_z, last_front, land_top)
    riser(open_x, wall_inner_x, land_near, land_top - RISE, land_top)

    upper_inner_points = [(upper_inner, land_near, land_top)]
    upper_outer_points = [(open_x, far_z, land_top), (open_x, land_near, land_top)]
    gap = 1.05
    for i in range(COUNT):
        top = GROUND + (COUNT + 1 + i) * RISE
        z0 = land_near - direction * i * GOING
        z1 = land_near - direction * (i + 1) * GOING
        z_back = z0 + direction * 0.03
        z_front = z1 - direction * 0.03
        outer = open_x + ( -0.28 if i >= COUNT - 4 else 0.0)
        tread(upper_inner, outer, z_back, z_front, top)
        riser(upper_inner, outer, z0, top - RISE, top)
        z = land_near - direction * (i + 0.5) * GOING
        upper_inner_points.append((upper_inner, z, top))
        if abs(z - mouth) >= gap - GOING:
            upper_outer_points.append((open_x, z, top))

    drop = 0.14
    first_top = GROUND + RISE
    first_z = mouth + direction * GOING * 0.5
    beam(timber, (wall_inner_x - 0.08, first_z, first_top - drop), (wall_inner_x - 0.08, land_near, land_top - drop), 0.1, 0.2)
    beam(timber, (lower_inner + 0.06, first_z, first_top - drop), (lower_inner + 0.06, land_near, land_top - drop), 0.1, 0.2)
    last = upper_inner_points[-1]
    beam(timber, (upper_x - width / 2 + 0.05, land_near, land_top - drop), (upper_x - width / 2 + 0.05, last[1], last[2] - drop), 0.1, 0.2)
    beam(timber, (upper_x + width / 2 - 0.05, land_near, land_top - drop), (upper_x + width / 2 - 0.05, last[1], last[2] - drop), 0.1, 0.2)

    balustrade(timber, lower_points)
    balustrade(timber, upper_inner_points)
    balustrade(timber, upper_outer_points)
    balustrade(timber, [(mid_x, mouth, LOFT), (WELL_X1, mouth, LOFT)])
    balustrade(timber, [(WELL_X0, far_z, LOFT), (WELL_X1, far_z, LOFT)])
    balustrade(timber, [(WELL_X1, mouth, LOFT), (WELL_X1, far_z, LOFT)])
    balustrade(timber, [(open_x, mouth + direction * gap, LOFT), (open_x, far_z, LOFT)])


def floors(timber):
    def boards(x0, x1, z0, z1, top):
        if x1 - x0 < 0.08 or z1 - z0 < 0.08:
            return
        z = z0
        band = 0.42
        while z < z1 - 0.02:
            depth = min(band, z1 - z)
            game_box(timber, (x0 + x1) / 2, z + depth / 2, top - 0.04, x1 - x0, depth, 0.08)
            z += depth

    boards(WEST, EAST, NORTH, SOUTH, WALK)
    # The loft hole is the one dogleg() returns, plus the flue through the south breast.
    hole_x0 = 18.66
    hole_z1 = 10.68
    flue_x0, flue_x1 = 14.5, 15.8
    boards(WEST, EAST, hole_z1, 19.15, LOFT)
    boards(WEST, flue_x0, 19.15, SOUTH, LOFT)
    boards(flue_x1, EAST, 19.15, SOUTH, LOFT)
    boards(WEST, hole_x0, NORTH, hole_z1, LOFT)


def roof(slate, timber):
    ridge = 11.75
    eave_y = 8.42
    west_x, east_x = 7.55, 22.5
    z0, z1 = 5.55, 20.55

    def quad(bm, pts, flip=False):
        order = list(reversed(pts)) if flip else pts
        bm.faces.new([bm.verts.new((x, -z, y)) for x, z, y in order])

    def slope(bm, x_eave, drop, flip=False):
        quad(bm, [
            (15, z0, ridge - drop),
            (15, z1, ridge - drop),
            (x_eave, z1, eave_y - drop),
            (x_eave, z0, eave_y - drop),
        ], flip)

    # Outer slate faces the sky. The inner sheet is timber and wound the other way so the loft sees a soffit.
    slope(slate, west_x, 0.0)
    quad(slate, [(15, z0, ridge), (east_x, z0, eave_y), (east_x, z1, eave_y), (15, z1, ridge)])
    slope(timber, west_x, 0.06, flip=True)
    quad(timber, [(15, z0, ridge - 0.06), (east_x, z0, eave_y - 0.06), (east_x, z1, eave_y - 0.06), (15, z1, ridge - 0.06)], flip=True)
    game_box(timber, 15, (z0 + z1) / 2, ridge + 0.05, 0.18, z1 - z0 + 0.12, 0.1)
    for x_eave in (west_x, east_x):
        game_box(timber, x_eave, (z0 + z1) / 2, eave_y - 0.08, 0.07, z1 - z0, 0.16)
    for verge in (z0, z1):
        beam(timber, (15, verge, ridge), (west_x, verge, eave_y), 0.035, 0.14)
        beam(timber, (15, verge, ridge), (east_x, verge, eave_y), 0.035, 0.14)


def arc_brace(timber, x0, z, y0, x1, y1):
    steps = 6
    pts = []
    for i in range(steps + 1):
        t = i / steps
        bulge = math.sin(t * math.pi) * 0.16
        pts.append((x0 + (x1 - x0) * t - bulge, z, y0 + (y1 - y0) * t))
    for start, end in zip(pts, pts[1:]):
        beam(timber, start, end, 0.07, 0.08)


def gable_ends(plaster):
    """Close the triangle above the plate. The top edge follows the roof soffit."""
    ridge_x, ridge, eave_y = 15.0, 11.75, 8.42
    west_x, east_x = 7.55, 22.5

    def roof_y(x):
        if x <= ridge_x:
            t = (ridge_x - x) / (ridge_x - west_x)
        else:
            t = (x - ridge_x) / (east_x - ridge_x)
        return ridge + (eave_y - ridge) * t

    xs = [8.05]
    x = 8.05
    while x < 21.95 - 1e-6:
        x = min(21.95, x + 0.45)
        xs.append(round(x, 4))
    if ridge_x not in xs:
        xs.append(ridge_x)
        xs.sort()
    depth = THICK + 0.08
    bot = WALL_TOP - 0.04
    for zc in (Z0 + THICK / 2, Z1 - THICK / 2):
        za, zb = zc - depth / 2, zc + depth / 2
        for x0, x1 in zip(xs, xs[1:]):
            # The plate is already at WALL_TOP. Only the triangle above it is open.
            raw0, raw1 = roof_y(x0) - 0.02, roof_y(x1) - 0.02
            if raw0 <= WALL_TOP and raw1 <= WALL_TOP:
                continue
            y0 = max(raw0, WALL_TOP)
            y1 = max(raw1, WALL_TOP)
            n0 = plaster.verts.new((x0, -za, bot))
            n1 = plaster.verts.new((x1, -za, bot))
            n2 = plaster.verts.new((x1, -za, y1))
            n3 = plaster.verts.new((x0, -za, y0))
            s0 = plaster.verts.new((x0, -zb, bot))
            s1 = plaster.verts.new((x1, -zb, bot))
            s2 = plaster.verts.new((x1, -zb, y1))
            s3 = plaster.verts.new((x0, -zb, y0))
            for loop in (
                (n0, n3, n2, n1),
                (s0, s1, s2, s3),
                (n0, n1, s1, s0),
                (n3, s3, s2, n2),
                (n0, s0, s3, n3),
                (n1, n2, s2, s1),
            ):
                plaster.faces.new(loop)


def stone_base(stone):
    """One rubble skin. Neighbours share an edge. Mortar is in the atlas, not a slot."""
    y0, y1 = GROUND, LOFT - 0.16

    def holes_for(kind):
        half = WIN_HALF
        crown = WIN_CROWN
        centers = {"w": (8, 17), "n": (12, 18), "s": (12, 18)}.get(kind, ())
        wins = []
        for at in centers:
            wins.extend(frame_hole(at, GROUND, half, WIN_SPRING, crown, 1.08))
        if kind in ("w", "e"):
            wins.extend(frame_hole(13, GROUND, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0))
        if kind == "e":
            wins.append((14.35, 15.65, GROUND + 1.0, GROUND + 1.85))
        return wins

    def lay(axis, fixed, a0, a1, outward, kind):
        holes = holes_for(kind)
        wall_thick = THICK - 0.05
        outer = fixed - outward * 0.025 + outward * (wall_thick / 2)
        # Meet the short quoin. The long quoin overlaps the first stone.
        inset = 0.12 if axis == "z" else 0.08
        run0, run1 = a0 + inset, a1 - inset
        seed = {"w": 3, "e": 11, "n": 17, "s": 23}[kind]
        y = y0
        course = 0
        while y < y1 - 0.02:
            height = 0.16 + ((seed + course * 3) % 5) * 0.028
            if y + height > y1:
                height = y1 - y
            cursor = run0 + (0.18 if course % 2 else 0.0)
            index = 0
            while cursor < run1 - 0.04:
                width = 0.32 + ((seed + course * 5 + index * 3) % 7) * 0.08
                if cursor + width > run1:
                    width = run1 - cursor
                proud = 0.025 if (index + course) % 7 == 0 else 0.0
                thick = 0.08 + proud
                center = outer + outward * (thick / 2 - 0.01)
                for s0, s1, b0, b1 in cut_rects((cursor, cursor + width, y, y + height), holes):
                    if s1 - s0 < 0.04 or b1 - b0 < 0.04:
                        continue
                    if axis == "z":
                        game_box(stone, center, (s0 + s1) / 2, (b0 + b1) / 2, thick, s1 - s0, b1 - b0)
                    else:
                        game_box(stone, (s0 + s1) / 2, center, (b0 + b1) / 2, s1 - s0, thick, b1 - b0)
                cursor += width
                index += 1
            y += height
            course += 1

    def quoin(x, z):
        y = y0
        course = 0
        while y < y1 - 0.02:
            height = 0.22 + (course % 3) * 0.04
            if y + height > y1:
                height = y1 - y
            long = course % 2 == 0
            sx = 0.46 if long else 0.28
            sz = 0.28 if long else 0.46
            game_box(stone, x, z, y + height / 2, sx, sz, height)
            y += height
            course += 1

    def voussoir_ring():
        """One ring on the street door. Inner edge is the frame's outer arch."""
        count = 11
        radial = 0.16
        x_in = X0 + THICK / 2 - 0.20
        x_out = x_in - 0.15
        spring_y = GROUND + DOOR_SPRING

        def at(theta, outer, x):
            z = 13.0 + math.sin(theta) * DOOR_HALF
            y = spring_y + math.cos(theta) * DOOR_OUTER_RISE
            if outer:
                z += math.sin(theta) * radial
                y += math.cos(theta) * radial
            return (x, -z, y)

        for index in range(count):
            t0 = -math.pi / 2 + index * math.pi / count
            t1 = -math.pi / 2 + (index + 1) * math.pi / count
            ring0 = [at(t0, False, x_in), at(t0, False, x_out), at(t0, True, x_out), at(t0, True, x_in)]
            ring1 = [at(t1, False, x_in), at(t1, False, x_out), at(t1, True, x_out), at(t1, True, x_in)]
            v0 = [stone.verts.new(co) for co in ring0]
            v1 = [stone.verts.new(co) for co in ring1]
            stone.faces.new((v0[0], v1[0], v1[3], v0[3]))
            stone.faces.new((v0[1], v0[2], v1[2], v1[1]))
            stone.faces.new((v0[0], v0[1], v1[1], v1[0]))
            stone.faces.new((v0[3], v1[3], v1[2], v0[2]))
            if index == 0:
                stone.faces.new((v0[0], v0[3], v0[2], v0[1]))
            if index == count - 1:
                stone.faces.new((v1[0], v1[1], v1[2], v1[3]))

    lay("z", X0 + THICK / 2, Z0, Z1, -1, "w")
    lay("z", X1 - THICK / 2, Z0, Z1, 1, "e")
    lay("x", Z0 + THICK / 2, X0, X1, -1, "n")
    lay("x", Z1 - THICK / 2, X0, X1, 1, "s")
    quoin(X0 - 0.06, Z0 - 0.02)
    quoin(X0 - 0.06, Z1 + 0.02)
    quoin(X1 + 0.06, Z0 - 0.02)
    quoin(X1 + 0.06, Z1 + 0.02)
    voussoir_ring()


def jetty_plate(timber):
    """The storey line, broken into lengths that step in and out."""
    y = LOFT - 0.02

    def run(axis, fixed, a0, a1, outward):
        cursor = a0
        index = 0
        while cursor < a1 - 0.35:
            width = 0.9 + (index % 4) * 0.38
            if cursor + width > a1:
                width = a1 - cursor
            proud = 0.28 + (index % 3) * 0.08
            lift = ((index % 2) - 0.5) * 0.035
            face = fixed + outward * proud
            if axis == "z":
                game_box(timber, face, cursor + width / 2, y + lift, 0.16, width - 0.04, 0.2 + (index % 3) * 0.02)
            else:
                game_box(timber, cursor + width / 2, face, y + lift, width - 0.04, 0.16, 0.2 + (index % 3) * 0.02)
            cursor += width
            index += 1

    run("z", X0, Z0, Z1, -1)
    run("z", X1, Z0, Z1, 1)
    run("x", Z0, X0, X1, -1)
    run("x", Z1, X0, X1, 1)


def swept_beam(bm, start, end, width, depth, drop, chamfer=0.04, haunch=0.08, steps=14):
    """One chamfered timber. The underside dips in a single curve and deepens at the wall."""
    pa = mathutils.Vector((start[0], -start[1], start[2]))
    pb = mathutils.Vector((end[0], -end[1], end[2]))
    delta = pb - pa
    length = delta.length
    if length < 0.05:
        return
    along = delta.normalized()
    hint = mathutils.Vector((0.0, 0.0, 1.0))
    if abs(along.dot(hint)) > 0.92:
        hint = mathutils.Vector((1.0, 0.0, 0.0))
    side = along.cross(hint).normalized()
    up = side.cross(along).normalized()
    hw = width * 0.5
    hd = depth * 0.5
    c = min(chamfer, hw * 0.45, hd * 0.45)
    shape = (
        (-hw, hd, False),
        (hw, hd, False),
        (hw, -hd + c, True),
        (hw - c, -hd, True),
        (-(hw - c), -hd, True),
        (-hw, -hd + c, True),
    )
    rings = []
    lowest = 1e9
    for index in range(steps + 1):
        t = index / steps
        sag_drop = 4.0 * t * (1.0 - t) * drop
        extra = (1.0 - math.sin(math.pi * t)) * haunch
        origin = pa.lerp(pb, t) + mathutils.Vector((0.0, 0.0, -sag_drop))
        ring = []
        for sx, uy, lower in shape:
            uy2 = uy - extra if lower else uy
            co = origin + side * sx + up * uy2
            lowest = min(lowest, co.z)
            ring.append(bm.verts.new(co))
        rings.append(ring)
    count = len(shape)
    for index in range(steps):
        a = rings[index]
        b = rings[index + 1]
        for k in range(count):
            j = (k + 1) % count
            bm.faces.new((a[k], a[j], b[j], b[k]))
    bm.faces.new(tuple(rings[0]))
    bm.faces.new(tuple(reversed(rings[-1])))
    return lowest - GROUND


def sag(timber, a, b, width, depth, drop):
    """Two boards that meet lower than their ends, so the line is not dead straight."""
    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 - drop)
    # Kick the middle sideways a few centimetres. Each span picks its own side.
    kick = 0.06 if (int(a[0] * 10 + a[1] * 3) % 2) else -0.06
    if abs(b[0] - a[0]) >= abs(b[1] - a[1]):
        mid = (mid[0], mid[1] + kick, mid[2])
    else:
        mid = (mid[0] + kick, mid[1], mid[2])
    beam(timber, a, mid, width, depth)
    beam(timber, mid, b, width, depth)


def taproom(timber, soot):
    """A dark plank ceiling, beams deep enough to read, and paneled walls."""
    soffit = LOFT - 0.16
    game_box(soot, (WEST + EAST) / 2, (9.55 + 19.35) / 2, soffit, EAST - WEST - 0.55, 19.35 - 9.55, 0.06)
    beam_y = soffit - 0.22
    for index, z in enumerate((11.2, 13.55, 15.7, 17.85)):
        clearance = swept_beam(
            timber,
            (WEST + 0.35, z, beam_y),
            (EAST - 0.35, z, beam_y + (0.05 if index % 2 else -0.04)),
            0.28,
            0.36,
            0.18,
        )
        print("beam", z, "clearance", round(clearance, 3))
    for x in (10.6, 16.4):
        clearance = swept_beam(timber, (x, 10.0, beam_y + 0.04), (x, 19.2, beam_y - 0.02), 0.28, 0.36, 0.18)
        print("beam", x, "clearance", round(clearance, 3))
    # Ties under the roof, above head height, with the same sag.
    tie = WALL_TOP - 0.55
    for z in (8.15, 11.05, 16.4):
        sag(timber, (WEST + 0.2, z, tie), (EAST - 0.35, z, tie), 0.14, 0.16, 0.12)
    sag(timber, (12.1, NORTH + 0.3, tie), (12.1, SOUTH - 0.4, tie - 0.05), 0.12, 0.14, 0.1)
    # Paneling to the chair rail. Stiles break the wall into boards.
    panel_y = GROUND + 0.78
    panel_h = 1.35

    def panels_z(x, z0, z1, outward):
        game_box(soot, x, (z0 + z1) / 2, panel_y, 0.06, z1 - z0, panel_h)
        game_box(timber, x + outward * 0.02, (z0 + z1) / 2, GROUND + 1.48, 0.05, z1 - z0, 0.08)

    def panels_x(z, x0, x1, outward):
        game_box(soot, (x0 + x1) / 2, z, panel_y, x1 - x0, 0.06, panel_h)
        game_box(timber, (x0 + x1) / 2, z + outward * 0.02, GROUND + 1.48, x1 - x0, 0.05, 0.08)

    panels_z(WEST + 0.06, 9.35, 12.15, 1)
    panels_z(WEST + 0.06, 13.9, 19.2, 1)
    panels_x(SOUTH - 0.06, 8.7, 14.2, -1)
    panels_x(SOUTH - 0.06, 16.15, 21.2, -1)
    panels_z(EAST - 0.06, 9.4, 13.6, -1)
    panels_z(EAST - 0.06, 16.3, 19.2, -1)
    panels_x(KITCHEN_Z + 0.12, 8.7, 12.7, 1)
    panels_x(KITCHEN_Z + 0.12, 14.15, 14.95, 1)


def taproom_wash(teal, timber):
    """Teal above the chair rail, on the room side only. The street face stays limewash."""
    y0, y1 = GROUND + 1.62, LOFT - 0.18
    mid, height = (y0 + y1) / 2, y1 - y0

    def band_z(x, z0, z1):
        if z1 - z0 > 0.25:
            game_box(teal, x, (z0 + z1) / 2, mid, 0.045, z1 - z0, height)

    def band_x(z, x0, x1):
        if x1 - x0 > 0.25:
            game_box(teal, (x0 + x1) / 2, z, mid, x1 - x0, 0.045, height)

    band_z(WEST + 0.08, 9.4, 12.05)
    band_z(WEST + 0.08, 13.95, 16.05)
    band_z(WEST + 0.08, 17.95, 19.25)
    band_x(SOUTH - 0.08, 8.75, 11.05)
    band_x(SOUTH - 0.08, 12.95, 13.55)
    band_x(SOUTH - 0.08, 16.75, 17.05)
    band_x(SOUTH - 0.08, 18.95, 21.15)
    band_z(EAST - 0.08, 9.45, 13.9)
    band_z(EAST - 0.08, 16.15, 19.2)
    band_x(KITCHEN_Z + 0.18, 8.75, 14.85)
    band_x(KITCHEN_Z + 0.18, 16.95, 21.15)

    def frame(x, z, y, w, h, along):
        t, d = 0.04, 0.028
        if along == "x":
            game_box(timber, x, z, y + h / 2 - t / 2, w, d, t)
            game_box(timber, x, z, y - h / 2 + t / 2, w, d, t)
            game_box(timber, x - w / 2 + t / 2, z, y, t, d, h - t)
            game_box(timber, x + w / 2 - t / 2, z, y, t, d, h - t)
        else:
            game_box(timber, x, z, y + h / 2 - t / 2, d, w, t)
            game_box(timber, x, z, y - h / 2 + t / 2, d, w, t)
            game_box(timber, x, z - w / 2 + t / 2, y, d, t, h - t)
            game_box(timber, x, z + w / 2 - t / 2, y, d, t, h - t)

    for x, y, w, h in (
        (9.7, GROUND + 2.35, 0.38, 0.5),
        (10.55, GROUND + 2.15, 0.46, 0.34),
        (19.55, GROUND + 2.4, 0.4, 0.52),
        (20.45, GROUND + 2.15, 0.34, 0.42),
    ):
        frame(x, SOUTH - 0.1, y, w, h, "x")
    for z, y, w, h in (
        (11.2, GROUND + 2.3, 0.36, 0.48),
        (15.0, GROUND + 2.2, 0.42, 0.36),
        (18.2, GROUND + 2.45, 0.34, 0.5),
    ):
        frame(WEST + 0.1, z, y, w, h, "z")


def crooked_openings(timber):
    """Lintels and jambs that lean, outside the straight opening the glass sits in."""

    def lintel(face_axis, face, at, y, half, lean):
        if face_axis == "z":
            beam(timber, (face, at - half, y), (face, at + half, y + lean), 0.07, 0.09)
        else:
            beam(timber, (at - half, face, y), (at + half, face, y + lean), 0.07, 0.09)

    def jamb(face_axis, face, at, y0, y1, lean):
        if face_axis == "z":
            beam(timber, (face, at, y0), (face, at + lean, y1), 0.055, 0.07)
        else:
            beam(timber, (at, face, y0), (at + lean, face, y1), 0.055, 0.07)

    west = X0 - 0.05
    for at, lean in ((8, 0.07), (17, -0.06)):
        lintel("z", west, at, GROUND + WIN_CROWN + 0.08, WIN_HALF + 0.18, lean)
        jamb("z", west, at - WIN_HALF - 0.1, GROUND + 0.95, GROUND + WIN_CROWN, 0.05 if lean > 0 else -0.04)
        jamb("z", west, at + WIN_HALF + 0.1, GROUND + 0.95, GROUND + WIN_CROWN, -0.04 if lean > 0 else 0.05)
        lintel("z", west, at, LOFT + WIN_CROWN_LOW + 0.06, WIN_HALF_LOW + 0.16, -lean)
    south = Z1 + 0.05
    for at, lean in ((12, -0.06), (18, 0.08)):
        lintel("x", south, at, GROUND + WIN_CROWN + 0.08, WIN_HALF + 0.16, lean)
        jamb("x", south, at - WIN_HALF - 0.08, GROUND + 1.0, GROUND + WIN_CROWN, 0.045)
        lintel("x", south, at, LOFT + WIN_CROWN_LOW + 0.05, WIN_HALF_LOW + 0.14, -lean * 0.8)


def swept_brace(bm, start, end, outward):
    """One octagonal timber. The centreline sags 38 cm in the plane of the wall.

    A bow toward the street does not change the outline the player sees, so the
    sag is the in-plane direction, downward. start and end are game (x, z, y)
    and stay put. outward is the wall normal in game (x, z, y): west is -X,
    south is +Z. Vertices sit on a 14 cm circle, the same chamfer as porch_knee.
    Blender is (x, -z, y).
    """
    sag = 0.38
    radius = 0.07
    steps = 12
    count = 8

    def game(x, z, y):
        return mathutils.Vector((x, -z, y))

    origin = game(*start)
    chord = game(*end) - origin
    if chord.length < 0.05:
        return
    wall = game(*outward).normalized()
    bow = wall.cross(chord)
    if bow.length < 1e-5:
        return
    bow.normalize()
    # Game Y is Blender Z. A negative Z component is a sag, which reads at 4 m.
    if bow.z > 0:
        bow.negate()
    binormal = chord.cross(bow).normalized()
    rings = []
    for step in range(steps + 1):
        t = step / steps
        bulge = math.sin(t * math.pi) * sag
        db = math.cos(t * math.pi) * sag * math.pi
        centre = origin + chord * t + bow * bulge
        tangent = (chord + bow * db).normalized()
        normal = binormal.cross(tangent).normalized()
        ring = []
        for index in range(count):
            ang = (index + 0.5) * math.tau / count
            co = centre + normal * (math.cos(ang) * radius) + binormal * (math.sin(ang) * radius)
            ring.append(bm.verts.new(co))
        rings.append(ring)
    for step in range(steps):
        for index in range(count):
            nxt = (index + 1) % count
            bm.faces.new((
                rings[step][index],
                rings[step][nxt],
                rings[step + 1][nxt],
                rings[step + 1][index],
            ))
    bm.faces.new(tuple(rings[0]))
    bm.faces.new(tuple(reversed(rings[-1])))


def street_braces(timber):
    """Upper-floor braces, each one timber bowed out from the wall."""
    y0, y1 = LOFT + 0.35, WALL_TOP - 0.28
    west = X0 - 0.06
    for z0, z1, up in ((9.05, 12.15, True), (14.05, 16.35, False), (17.95, 19.45, True)):
        if up:
            swept_brace(timber, (west, z0, y0), (west, z1, y1), (-1.0, 0.0, 0.0))
        else:
            swept_brace(timber, (west, z0, y1), (west, z1, y0), (-1.0, 0.0, 0.0))
    south = Z1 + 0.06
    for x0, x1, up in ((8.7, 11.15, False), (13.15, 16.7, True), (18.95, 21.15, False)):
        if up:
            swept_brace(timber, (x0, south, y0), (x1, south, y1), (0.0, 1.0, 0.0))
        else:
            swept_brace(timber, (x0, south, y1), (x1, south, y0), (0.0, 1.0, 0.0))


def sheet(bm, pts):
    bm.faces.new([bm.verts.new((x, -z, y)) for x, z, y in pts])
    bm.faces.new([bm.verts.new((x, -z, y)) for x, z, y in reversed(pts)])


def octagon_post(bm, x, z, y, across, height):
    """Chamfered post. across is the width flat to flat, center stays put."""
    radius = across * 0.5
    count = 8
    rings = []
    for lift in (y - height * 0.5, y + height * 0.5):
        ring = []
        for index in range(count):
            ang = (index + 0.5) * math.tau / count
            ring.append(bm.verts.new((x + math.cos(ang) * radius, -(z + math.sin(ang) * radius), lift)))
        rings.append(ring)
    for index in range(count):
        nxt = (index + 1) % count
        bm.faces.new((rings[0][index], rings[0][nxt], rings[1][nxt], rings[1][index]))
    bm.faces.new(tuple(rings[0]))
    bm.faces.new(tuple(reversed(rings[1])))


def porch_knee(bm, post_x, z, y0, wall_x, y1):
    """One octagonal timber from the post face up to the wall plate.

    The centreline leaves the chord by 38 cm at midspan, on the upward side,
    so the brace is an arch. Vertices sit on a 14 cm circle, flats inboard,
    the same chamfer as octagon_post. A centreline on post_x would run through
    the post, so the springing is held a few millimetres clear of its east flat.
    """
    sag = 0.38
    radius = 0.07
    steps = 12
    count = 8
    post_face = post_x + 0.12 * math.cos(math.pi / count)
    apothem = radius * math.cos(math.pi / count)
    gap = 0.004

    def sample(x0, t):
        dx = wall_x - x0
        dy = y1 - y0
        length = math.hypot(dx, dy)
        px, py = -dy / length, dx / length
        if py < 0:
            px, py = -px, -py
        bulge = math.sin(t * math.pi) * sag
        db = math.cos(t * math.pi) * sag * math.pi
        return (
            x0 + dx * t + px * bulge,
            y0 + dy * t + py * bulge,
            dx + px * db,
            dy + py * db,
        )

    x0 = post_face + apothem
    for _ in range(4):
        _x, _y, tx, ty = sample(x0, 0.0)
        reach = (ty / math.hypot(tx, ty)) * apothem
        x0 = post_face + reach + gap

    binormal = mathutils.Vector((0.0, -1.0, 0.0))
    rings = []
    for step in range(steps + 1):
        x, y, tx, ty = sample(x0, step / steps)
        tangent = mathutils.Vector((tx, 0.0, ty)).normalized()
        normal = binormal.cross(tangent)
        centre = mathutils.Vector((x, -z, y))
        ring = []
        for index in range(count):
            ang = (index + 0.5) * math.tau / count
            co = centre + normal * (math.cos(ang) * radius) + binormal * (math.sin(ang) * radius)
            ring.append(bm.verts.new(co))
        rings.append(ring)
    for step in range(steps):
        for index in range(count):
            nxt = (index + 1) % count
            bm.faces.new((
                rings[step][index],
                rings[step][nxt],
                rings[step + 1][nxt],
                rings[step + 1][index],
            ))
    bm.faces.new(tuple(rings[0]))
    bm.faces.new(tuple(reversed(rings[-1])))


def porch_lamps(brass):
    """A sagging run of bulbs across the street, the way the tavern front is lit."""
    for index in range(7):
        t = index / 6
        x = 5.55 + t * 1.7
        z = 10.5 + t * 5.0
        sag = math.sin(math.pi * t) * 0.42
        y = GROUND + 5.2 - sag
        game_box(brass, x, z, y, 0.08, 0.08, 0.1)
        if index < 6:
            t2 = (index + 1) / 6
            beam(
                brass,
                (x, z, y),
                (5.55 + t2 * 1.7, 10.5 + t2 * 5.0, GROUND + 5.2 - math.sin(math.pi * t2) * 0.42),
                0.015,
                0.015,
            )


def entrance(timber, paint, slate, brass):
    """A porch with its own steep gable, and a pointed timber frame over the door."""
    z0, z1 = 11.2, 14.8
    post_x = 6.45
    wall_x = 7.9
    eave_y = GROUND + 3.15
    ridge_y = GROUND + 5.05
    for z in (z0, z1):
        octagon_post(timber, post_x, z, GROUND + 1.6, 0.24, 3.25)
        porch_knee(timber, post_x, z, GROUND + 1.7, wall_x, eave_y)
    game_box(timber, post_x, 13, eave_y, 0.26, z1 - z0 + 0.2, 0.22)
    game_box(timber, (post_x + wall_x) / 2, z0, eave_y - 0.02, wall_x - post_x, 0.18, 0.16)
    game_box(timber, (post_x + wall_x) / 2, z1, eave_y - 0.02, wall_x - post_x, 0.18, 0.16)
    game_box(paint, post_x - 0.08, 13, eave_y + 0.16, 0.05, z1 - z0 + 0.35, 0.14)
    north = [
        (post_x - 0.15, 13, ridge_y),
        (wall_x, 13, ridge_y - 0.15),
        (wall_x, z0 - 0.25, eave_y),
        (post_x - 0.15, z0 - 0.25, eave_y),
    ]
    south = [
        (post_x - 0.15, 13, ridge_y),
        (post_x - 0.15, z1 + 0.25, eave_y),
        (wall_x, z1 + 0.25, eave_y),
        (wall_x, 13, ridge_y - 0.15),
    ]
    sheet(slate, north)
    sheet(slate, south)
    beam(timber, (post_x - 0.15, 13, ridge_y), (post_x - 0.15, z0 - 0.2, eave_y), 0.1, 0.2)
    beam(timber, (post_x - 0.15, 13, ridge_y), (post_x - 0.15, z1 + 0.2, eave_y), 0.1, 0.2)
    game_box(timber, post_x - 0.05, 13, (ridge_y + eave_y) / 2 + 0.15, 0.08, 0.16, 0.7)
    # The street reads this frame first: two rafters, a collar, a broom in the opening.
    # Feet sit outside the door (z 12.22–13.78) and the collar is above the crown.
    foot_y = GROUND + 1.9
    peak = (6.12, 13.0, GROUND + 5.85)
    beam(timber, (6.32, 11.15, foot_y), peak, 0.18, 0.26)
    beam(timber, (6.32, 14.85, foot_y), peak, 0.18, 0.26)
    collar_y = GROUND + 4.05
    beam(timber, (6.22, 11.85, collar_y), (6.22, 14.15, collar_y), 0.22, 0.16)
    beam(timber, (6.18, 13.0, collar_y + 0.04), peak, 0.12, 0.16)
    beam(timber, (6.02, 13.0, collar_y - 0.06), (6.02, 13.0, GROUND + 3.15), 0.045, 0.045)
    for side in (-1, 1):
        beam(timber, (6.02, 13.0, GROUND + 3.22), (6.02, 13.0 + side * 0.32, GROUND + 2.92), 0.03, 0.09)
    porch_lamps(brass)


def leaded(iron, x, z, y0, y1, half):
    span = y1 - y0
    for index in range(-3, 4):
        game_box(iron, x, z + index * (half / 3.2), (y0 + y1) / 2, 0.025, 0.02, span)
    for step in range(1, 5):
        game_box(iron, x, z, y0 + span * step / 5, 0.025, half * 2, 0.02)


def bay_windows(timber, glass, iron, slate):
    """Projecting leaded bays on the street wall, and a muntin grid in every opening."""
    face = X0 - 0.02
    for z in (8.0, 17.0):
        depth = 0.58
        half = 0.7
        front = face - depth
        y0, y1 = GROUND + 0.95, GROUND + 2.72
        game_box(timber, (face + front) / 2, z, y0, depth + 0.12, half * 2 + 0.2, 0.12)
        for side in (-1, 1):
            game_box(timber, (face + front) / 2, z + side * half, (y0 + y1) / 2, depth, 0.09, y1 - y0)
        game_box(timber, front - 0.02, z, y1, 0.08, half * 2 + 0.16, 0.1)
        game_box(glass, front, z, (y0 + y1) / 2 + 0.02, 0.03, half * 2 - 0.12, y1 - y0 - 0.16)
        leaded(iron, front - 0.03, z, y0 + 0.08, y1 - 0.06, half - 0.08)
        sheet(slate, [
            (front - 0.08, z - half - 0.08, y1 + 0.02),
            (front - 0.08, z + half + 0.08, y1 + 0.02),
            (face + 0.05, z + half + 0.08, y1 + 0.42),
            (face + 0.05, z - half - 0.08, y1 + 0.42),
        ])
        # Upper window, same bay, shallower, so the street front is two storeys of glass.
        uy0, uy1 = LOFT + 0.85, LOFT + 2.35
        ufront = face - 0.28
        game_box(glass, ufront, z, (uy0 + uy1) / 2, 0.03, 1.15, uy1 - uy0)
        leaded(iron, ufront - 0.03, z, uy0, uy1, 0.58)
        game_box(timber, ufront, z, uy1 + 0.04, 0.1, 1.35, 0.08)
        game_box(timber, ufront, z, uy0 - 0.02, 0.12, 1.4, 0.08)


def shell_walls(plaster, timber, stone, paint, soot):
    def wins(centers, floor, half, crown):
        y0 = GROUND + floor * STOREY
        holes = []
        for at in centers:
            holes.extend(frame_hole(at, y0, half, WIN_SPRING, crown, 1.08))
        return holes

    for floor in (0, 1):
        y0 = GROUND + floor * STOREY
        y1 = y0 + STOREY
        half = WIN_HALF if floor == 0 else WIN_HALF_LOW
        crown = WIN_CROWN if floor == 0 else WIN_CROWN_LOW
        west_holes = wins((8, 17), floor, half, crown)
        east_holes = []
        if floor == 0:
            west_holes.extend(frame_hole(13, y0, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0))
            east_holes.extend(frame_hole(13, y0, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0))
            east_holes.append((14.35, 15.65, y0 + 1.0, y0 + 1.85))
        wall_along_z(plaster, timber, X0 + THICK / 2, Z0, Z1, y0, y1, west_holes, outward=-1)
        wall_along_z(plaster, timber, X1 - THICK / 2, Z0, Z1, y0, y1, east_holes, outward=1)
        wall_along_x(plaster, timber, Z0 + THICK / 2, X0, X1, y0, y1, wins((12, 18), floor, half, crown), outward=-1)
        wall_along_x(plaster, timber, Z1 - THICK / 2, X0, X1, y0, y1, wins((12, 18), floor, half, crown), outward=1)
    # Interior openings use the oak frame's outer arch, not the leaf gap.
    wall_along_x(
        plaster,
        timber,
        KITCHEN_Z,
        WEST,
        KITCHEN_RETURN,
        GROUND,
        LOFT,
        [
            (13.05, 13.97, GROUND + 1.02, GROUND + 1.72),
            *frame_hole(15.7, GROUND, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0),
        ],
    )
    wall_along_z(plaster, timber, KITCHEN_RETURN, NORTH, KITCHEN_Z, GROUND, LOFT, [])
    wall_along_x(
        plaster,
        timber,
        GALLERY_Z,
        WEST,
        EAST,
        LOFT,
        WALL_TOP,
        [
            *frame_hole(11.14, LOFT, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0),
            *frame_hole(17.11, LOFT, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0),
        ],
    )
    wall_along_z(plaster, timber, PIER_X, GALLERY_Z + 0.2, SOUTH, LOFT, WALL_TOP, [])
    # Walls stop flat at the plate. Fill each gable with a sloped prism that bites the soffit.
    gable_ends(plaster)
    stone_base(stone)
    jetty_plate(timber)
    taproom(timber, soot)
    crooked_openings(timber)
    arc_brace(timber, 8.02, 7.4, 6.4, 7.55, 7.7)
    arc_brace(timber, 21.98, 7.4, 6.4, 22.45, 7.7)
    arc_brace(timber, 8.02, 18.6, 6.4, 7.55, 7.7)
    arc_brace(timber, 21.98, 18.6, 6.4, 22.45, 7.7)


def fireplace(stone, timber, iron, soot):
    """South breast. The hearth sits on the floor; the shaft uses the loft hole."""
    cx = 15.15
    face = SOUTH
    game_box(stone, cx, face - 0.36, 2.415, 1.7, 0.78, 0.23)
    game_box(stone, cx - 0.62, face - 0.28, 3.15, 0.32, 0.62, 1.35)
    game_box(stone, cx + 0.62, face - 0.28, 3.15, 0.32, 0.62, 1.35)
    game_box(stone, cx, face - 0.22, 3.72, 1.7, 0.5, 0.22)
    game_box(stone, cx, face - 0.08, 3.95, 1.15, 0.28, 0.55)
    for x in (cx - 0.55, cx + 0.55):
        game_box(stone, x, face - 0.48, 3.58, 0.16, 0.22, 0.16)
    game_box(timber, cx, face - 0.55, 3.82, 2.35, 0.46, 0.16)
    game_box(soot, cx, face - 0.18, 3.05, 0.86, 0.28, 0.85)
    game_box(timber, cx, face - 0.28, 2.64, 0.58, 0.13, 0.13)
    game_box(timber, cx + 0.04, face - 0.26, 2.76, 0.46, 0.11, 0.11)
    game_box(timber, cx - 0.08, face - 0.3, 2.7, 0.12, 0.34, 0.11)
    for x in (-0.2, 0.2):
        game_box(iron, cx + x, face - 0.28, 2.6, 0.025, 0.3, 0.18)
        game_box(iron, cx + x, face - 0.4, 2.54, 0.025, 0.1, 0.06)
    for x in (-0.12, -0.02, 0.08, 0.16):
        game_box(iron, cx + x, face - 0.28, 2.56, 0.016, 0.26, 0.016)
    game_box(soot, cx, face - 0.28, 2.54, 0.72, 0.34, 0.045)
    # Coursed breast. Each band steps so the shaft reads as built stone, seated on the mantel.
    for y0, y1, width, depth in (
        (3.68, 4.2, 1.28, 0.64),
        (4.15, 5.15, 1.08, 0.5),
        (5.1, 6.25, 1.18, 0.58),
        (6.2, 7.4, 1.02, 0.48),
        (7.35, WALL_TOP, 1.14, 0.56),
    ):
        game_box(stone, cx, face - 0.14, (y0 + y1) / 2, width, depth, y1 - y0)
    game_box(stone, cx, face + 0.02, 10.35, 0.7, 0.52, 3.7)
    # Two posts and a lintel, so the fire sits in a bay the way the taproom is framed.
    for hx in (13.9, 16.4):
        game_box(timber, hx, 17.7, GROUND + 1.45, 0.28, 0.28, 2.9)
    game_box(timber, cx, 17.7, GROUND + 2.78, 2.78, 0.22, 0.2)


def foundation(stone, timber):
    """A base course outside the boards. The walking surface stays the floor at 2.37."""
    top = 2.36
    height = 0.18
    cy = top - height / 2
    skirt = 0.22
    door0, door1 = 13 - DOOR_HALF, 13 + DOOR_HALF

    def course(x0, x1, z0, z1):
        if x1 - x0 < 0.05 or z1 - z0 < 0.05:
            return
        game_box(stone, (x0 + x1) / 2, (z0 + z1) / 2, cy, x1 - x0, z1 - z0, height)

    course(X0 - skirt, WEST - 0.01, Z0 - skirt, door0)
    course(X0 - skirt, WEST - 0.01, door1, Z1 + skirt)
    course(EAST + 0.01, X1 + skirt, Z0 - skirt, door0)
    course(EAST + 0.01, X1 + skirt, door1, Z1 + skirt)
    course(WEST, EAST, Z0 - skirt, NORTH - 0.01)
    course(WEST, EAST, SOUTH + 0.01, Z1 + skirt)
    # Thresholds through the two street doors, flush with the interior floor.
    for x0, x1 in ((X0 - 0.28, WEST), (EAST, X1 + 0.28)):
        game_box(timber, (x0 + x1) / 2, 13, WALK - 0.03, x1 - x0, DOOR_HALF * 2, 0.06)


def group_span(prefix):
    xs, ys, zs = [], [], []
    for obj in bpy.data.objects:
        if obj.type != "MESH" or not obj.name.startswith(prefix):
            continue
        for vert in obj.data.vertices:
            xs.append(vert.co.x)
            ys.append(vert.co.y)
            zs.append(vert.co.z)
    if not xs:
        return None
    return (max(xs) - min(xs), max(zs) - min(zs), max(ys) - min(ys))


def embed_parts(prefix, gx, gy, gz, targets):
    for obj in bpy.data.objects:
        if obj.type != "MESH" or not obj.name.startswith(prefix):
            continue
        mat_name = obj.data.materials[0].name if obj.data.materials else "bay_timber"
        bm = targets.get(mat_name) or targets.get("bay_timber")
        if bm is None:
            continue
        for poly in obj.data.polygons:
            verts = []
            for li in poly.loop_indices:
                co = obj.data.vertices[obj.data.loops[li].vertex_index].co
                verts.append((gx + co.x, -gz + co.y, gy + co.z))
            try:
                bm.faces.new([bm.verts.new(vert) for vert in verts])
            except ValueError:
                pass


def frontage(targets):
    sign = group_span("bay_sign__")
    # The street porch and gablet are built with the shell. The hanging board stays.
    if sign:
        embed_parts("bay_sign__", 6.55, GROUND + 3.55, 11.55, targets)


def hearth_flame():
    flame_mat = bpy.data.materials.get("bay_flame")
    ember_mat = bpy.data.materials.get("bay_ember")
    if flame_mat is None or ember_mat is None:
        return
    bm = bmesh.new()
    add_box(bm, (0.0, 0.0, 0.16), (0.1, 0.06, 0.28))
    add_box(bm, (-0.12, 0.02, 0.1), (0.06, 0.04, 0.16))
    add_box(bm, (0.11, -0.015, 0.09), (0.05, 0.035, 0.14))
    flame = mesh_of("bay_hearthflame__flame", bm, flame_mat, grain=0.0, seed=7)
    bm = bmesh.new()
    add_box(bm, (0.0, 0.0, 0.02), (0.42, 0.22, 0.03))
    ember = mesh_of("bay_hearthflame__ember", bm, ember_mat, grain=0.0, seed=8)
    keep("bay_hearthflame", [flame, ember], "furniture")


def chandelier():
    """An iron ring of candles. The wheel is about 0.84 tall so a center at +2.55 clears a head."""
    iron_m = bpy.data.materials["bay_iron"]
    wax_m = bpy.data.materials["bay_pale"]
    flame_m = bpy.data.materials.get("bay_flame")
    if flame_m is None:
        return
    bm = bmesh.new()
    major, minor, segs, sides = 0.42, 0.018, 18, 8
    rings = []
    for index in range(segs):
        ang = index * math.tau / segs
        center = (math.cos(ang) * major, math.sin(ang) * major, 0.22)
        axis = (-math.sin(ang), math.cos(ang), 0.0)
        rings.append(_ring_at(center, axis, minor, sides))
    for index in range(segs):
        _join(bm, rings[index], rings[(index + 1) % segs], sides)
    for link in range(4):
        z0 = 0.28 + link * 0.13
        ring_wall(bm, 0.035, 0.022, z0, z0 + 0.07, 8)
    iron = mesh_of("bay_chandelier__iron", bm, iron_m, grain=0.02, seed=40)
    bm = bmesh.new()
    for index in range(6):
        ang = index / 6 * math.tau
        ring_wall(bm, 0.016, 0.0, 0.24, 0.40, 8, ox=math.cos(ang) * 0.42, oy=math.sin(ang) * 0.42)
    wax = mesh_of("bay_chandelier__wax", bm, wax_m, grain=0.02, seed=41)
    bm = bmesh.new()
    for index in range(6):
        ang = index / 6 * math.tau
        add_box(bm, (math.cos(ang) * 0.42, math.sin(ang) * 0.42, 0.44), (0.018, 0.018, 0.07))
    flame = mesh_of("bay_chandelier__flame", bm, flame_m, grain=0.0, seed=42)
    keep("bay_chandelier", [iron, wax, flame], "furniture")


def look(camera, target):
    direction = target - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_still(name, location, target, lens=36):
    os.makedirs(RENDERS, exist_ok=True)
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam = bpy.data.objects.new(name, cam_data)
    cam.location = location
    bpy.context.scene.collection.objects.link(cam)
    look(cam, mathutils.Vector(target))
    scene = bpy.context.scene
    scene.camera = cam
    scene.render.filepath = os.path.join(RENDERS, name + ".png")
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.device = "CPU"
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.0
    if scene.world is None:
        scene.world = bpy.data.worlds.new("neutral")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.62, 0.64, 0.66, 1)
        bg.inputs["Strength"].default_value = 0.55
    if bpy.data.objects.get("assembly-sun") is None:
        sun_data = bpy.data.lights.new("assembly-sun", "SUN")
        sun_data.energy = 3.4
        sun_data.angle = 0.15
        sun = bpy.data.objects.new("assembly-sun", sun_data)
        sun.rotation_euler = (0.85, 0.15, 0.7)
        bpy.context.scene.collection.objects.link(sun)
    bpy.ops.render.render(write_still=True)
    print("rendered", scene.render.filepath)


def render_isolates():
    saved = {obj.name: obj.hide_render for obj in bpy.data.objects}

    def show(prefixes):
        for obj in bpy.data.objects:
            if obj.type != "MESH":
                obj.hide_render = True
                continue
            obj.hide_render = not any(obj.name.startswith(prefix) for prefix in prefixes)

    shots = (
        ("chair", ("bay_chair__",), (1.55, -2.35, 0.78), (0, 0, 0.42), 30),
        ("cupboard", ("bay_cupboard__",), (1.9, -2.3, 0.70), (0, 0, 0.45), 34),
        ("window", ("bay_win_inn__",), (2.4, -2.8, 1.20), (0, 0, 1.15), 28),
    )
    for name, prefixes, loc, target, lens in shots:
        show(prefixes)
        render_still(name, mathutils.Vector(loc), target, lens)
    for obj in bpy.data.objects:
        if obj.name in saved:
            obj.hide_render = saved[obj.name]


def write_center(objects):
    mn, mx = bounds(objects)
    center = ((mn[0] + mx[0]) / 2, (mn[2] + mx[2]) / 2, -((mn[1] + mx[1]) / 2))
    text = (
        "/** Generated by tools/bay_assembly.py. Center of bay_inn in game metres. */\n"
        f"export const INN_SHELL = {{ x: {center[0]:.4f}, y: {center[1]:.4f}, z: {center[2]:.4f} }}\n"
    )
    with open(CENTER_TS, "w", encoding="utf-8") as handle:
        handle.write(text)
    print("inn center", center)


def build_inn_assembly():
    render_isolates()
    plaster_m = bpy.data.materials["bay_lime"]
    timber_m = bpy.data.materials["bay_timber"]
    stone_m = bpy.data.materials["bay_stone"]
    slate = bpy.data.materials["bay_slate"]
    for mat in (plaster_m, timber_m, slate):
        mat.use_backface_culling = False
    plaster = bmesh.new()
    timber = bmesh.new()
    stone = bmesh.new()
    roof_bm = bmesh.new()
    glass = bmesh.new()
    iron = bmesh.new()
    soot = bmesh.new()
    paint = bmesh.new()
    heron = bmesh.new()
    brass = bmesh.new()
    shell_walls(plaster, timber, stone, paint, soot)
    floors(timber)
    stairs(timber)
    roof(roof_bm, timber)
    foundation(stone, timber)
    fireplace(stone, timber, iron, soot)
    windows(timber, glass, iron)
    doors(timber, iron)
    entrance(timber, paint, roof_bm, brass)
    teal = bmesh.new()
    taproom_wash(teal, timber)
    frontage({
        "bay_oak": timber,
        "bay_timber": timber,
        "bay_lime": plaster,
        "bay_oxblood": paint,
        "bay_heron": heron,
        "bay_brass": brass,
        "bay_iron": iron,
        "bay_stone": stone,
    })
    hearth_flame()
    parts = [
        mesh_of("bay_inn__plaster", plaster, plaster_m, grain=0.04, seed=1),
        mesh_of("bay_inn__timber", timber, timber_m, grain=0.06, seed=2),
        mesh_of("bay_inn__stone", stone, stone_m, grain=0.04, seed=3),
        mesh_of("bay_inn__slate", roof_bm, slate, grain=0.03, seed=4),
        mesh_of("bay_inn__glass", glass, bpy.data.materials["bay_glass"], grain=0),
        mesh_of("bay_inn__iron", iron, bpy.data.materials["bay_iron"], grain=0.02, seed=5),
        mesh_of("bay_inn__soot", soot, bpy.data.materials["bay_soot"], grain=0.02, seed=6),
        mesh_of("bay_inn__paint", paint, bpy.data.materials["bay_oxblood"], grain=0.04, seed=9),
        mesh_of("bay_inn__heron", heron, bpy.data.materials["bay_heron"], grain=0.0, seed=10),
        mesh_of("bay_inn__brass", brass, bpy.data.materials["bay_brass"], grain=0.0, seed=11),
        mesh_of("bay_inn__teal", teal, plaster_m, grain=0.02, seed=12),
    ]
    for obj in bpy.data.objects:
        obj.hide_render = obj not in parts
    # Street corner: west face and south face, roof included.
    render_still("shell-front", mathutils.Vector((-4, -30, 3.2)), (14, -14, 5.5), 28)
    fill = bpy.data.lights.new("assembly-fill", "POINT")
    fill.energy = 80
    fill.shadow_soft_size = 1.2
    fill.use_shadow = False
    fill_obj = bpy.data.objects.new("assembly-fill", fill)
    fill_obj.location = (14, -14, 4.2)
    bpy.context.scene.collection.objects.link(fill_obj)
    # Public room, ground floor, looking north toward the kitchen wall.
    render_still("shell-room", mathutils.Vector((13, -17.2, 3.5)), (14.5, -10.5, 3.8), 24)
    render_still("shell-stair", mathutils.Vector((16.2, -12.4, 3.6)), (20.2, -8.2, 4.4), 28)
    render_still("shell-hearth", mathutils.Vector((15.1, -16.4, 3.3)), (15.15, -19.4, 3.2), 32)
    render_still("shell-door", mathutils.Vector((2.4, -16.5, 2.6)), (8.1, -13.0, 4.2), 32)
    bpy.data.objects.remove(fill_obj, do_unlink=True)
    for obj in bpy.data.objects:
        obj.hide_render = False
    write_center(parts)
    keep("bay_inn", parts, "architecture")
    chandelier()
