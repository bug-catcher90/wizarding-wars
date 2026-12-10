"""The inn shell that the game draws.

Built in game metres, then centered for the bay export. Blender Y is -game Z
so a Y-up glTF lands on the valley axes without a mirror. Collision in
valley.ts uses these same faces: wall thickness 0.406, floors at the terrace
and the loft, stair treads on the dogleg solids.

  Called from tools/bay_kit.py after the atlas is seated.
"""

import math
import os

import bmesh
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
ATTIC = GROUND + 2 * STOREY
WALL_TOP = GROUND + 3 * STOREY
RIDGE = 14.875
EAVE = 11.545
# Street gable, centred on the west door. Sixty degrees, peak above the main ridge.
GABLE_Z0 = 10.30
GABLE_Z1 = 15.70
GABLE_HALF = (GABLE_Z1 - GABLE_Z0) * 0.5
GABLE_PEAK = EAVE + GABLE_HALF * math.tan(math.radians(60.0))
WEST, EAST = X0 + THICK, X1 - THICK
NORTH, SOUTH = Z0 + THICK, Z1 - THICK
KITCHEN_Z = 9.02
YARD_DOOR = 17.6
BREACH_Z = 15.4

# Same dogleg as wellAgainst(..., 'w', 'n') and dogleg() in valley.ts.
RISE = STOREY / 18
GOING = 0.28
COUNT = 9
INSET = 0.92
WELL_X0 = X0 + INSET
WELL_Z0 = Z0 + INSET
WELL_X1 = WELL_X0 + 2.4
WELL_Z1 = WELL_Z0 + COUNT * GOING + 1.22
# Long lights on the gallery's street wall, between the north window and the oriel.
GALLERY_GLASS_Z0 = 9.02
GALLERY_GLASS_Z1 = 14.48
GALLERY_GLASS_Y0 = LOFT + 0.52
GALLERY_GLASS_Y1 = LOFT + 2.50
GALLERY_GLASS_X = 8.32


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

    for floor, prefix in ((0, "bay_win_inn"), (1, "bay_win_inn_low"), (2, "bay_win_inn_low")):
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
    put("e", 0, YARD_DOOR, GROUND)
    put("n", 15.65, KITCHEN_Z, GROUND)
    put("s", 10.8, 10.95, ATTIC)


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


def lathe(bm, x, z, stations, sides=8):
    """A turned solid. stations are (game y, radius). Eight sides, several radii."""
    if len(stations) < 2:
        return
    rings = []
    for y, radius in stations:
        radius = max(radius, 0.004)
        ring = []
        for index in range(sides):
            ang = (index + 0.5) * math.tau / sides
            ring.append(bm.verts.new((x + math.cos(ang) * radius, -(z + math.sin(ang) * radius), y)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        for index in range(sides):
            nxt = (index + 1) % sides
            bm.faces.new((lower[index], lower[nxt], upper[nxt], upper[index]))
    bm.faces.new(tuple(reversed(rings[0])))
    bm.faces.new(tuple(rings[-1]))


def _stations(y0, y1, profile):
    span = y1 - y0
    if span < 0.04:
        return []
    return [(y0 + t * span, radius) for t, radius in profile]


SPINDLE_PROFILE = (
    (0.00, 0.020),
    (0.05, 0.030),
    (0.11, 0.012),
    (0.20, 0.026),
    (0.30, 0.011),
    (0.66, 0.012),
    (0.78, 0.025),
    (0.88, 0.010),
    (0.95, 0.016),
    (1.00, 0.014),
)
NEWEL_PROFILE = (
    (0.00, 0.044),
    (0.05, 0.052),
    (0.12, 0.036),
    (0.18, 0.048),
    (0.72, 0.040),
    (0.84, 0.048),
    (0.91, 0.028),
    (0.945, 0.020),
    (0.975, 0.038),
    (1.00, 0.008),
)


def handrail_section():
    """Mushroom rail. Not a rectangular board. u is across, v is up."""
    return (
        (0.000, 0.022),
        (0.016, 0.016),
        (0.027, 0.004),
        (0.020, -0.008),
        (0.010, -0.016),
        (-0.010, -0.016),
        (-0.020, -0.008),
        (-0.027, 0.004),
        (-0.016, 0.016),
    )


_NEWEL_KEYS = set()


def turned_newel(bm, x, z, y0, y1):
    key = (round(x, 2), round(z, 2), round(y0, 2))
    if key in _NEWEL_KEYS:
        return
    _NEWEL_KEYS.add(key)
    stations = _stations(y0, y1, NEWEL_PROFILE)
    if stations:
        lathe(bm, x, z, stations)


def balustrade(timber, points):
    """Turned newels on the tread, a molded rail at the collision rail, spindles between."""
    if len(points) < 2:
        return
    rail = 0.90
    for point in (points[0], points[-1]):
        turned_newel(timber, point[0], point[1], point[2], point[2] + 1.06)
    lifted = [(point[0], point[1], point[2] + rail) for point in points]
    for start, end in zip(lifted, lifted[1:]):
        section_beam(timber, start, end, handrail_section())
    for start, end in zip(points, points[1:]):
        span = math.hypot(end[0] - start[0], end[1] - start[1])
        margin = 0.11
        usable = span - margin * 2
        if usable < 0.06:
            continue
        count = max(1, int(usable / 0.14))
        for index in range(count):
            t = (margin + (index + 0.5) * (usable / count)) / span
            x = start[0] + (end[0] - start[0]) * t
            z = start[1] + (end[1] - start[1]) * t
            y = start[2] + (end[2] - start[2]) * t
            stations = _stations(y + 0.015, y + rail - 0.02, SPINDLE_PROFILE)
            if stations:
                lathe(timber, x, z, stations)


def stairs(timber):
    """West-well dogleg, twice. Tread tops sit on the solids. dir is -1, mouth south."""
    mouth = WELL_Z1
    direction = -1
    mid_x = (WELL_X0 + WELL_X1) / 2
    width = (WELL_X1 - WELL_X0) / 2
    skirt = INSET - THICK
    wall_inner_x = WELL_X0 - skirt
    wall_inner_z = WELL_Z0 - skirt
    lower_inner = mid_x - 0.04
    upper_inner = mid_x + 0.04
    open_x = WELL_X1
    upper_x = WELL_X0 + width * 1.5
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

    def flight(base, mouth_rail):
        land_near = mouth + direction * COUNT * GOING
        land_top = base + COUNT * RISE
        loft = base + STOREY
        lower_points = []
        for i in range(COUNT):
            top = base + (i + 1) * RISE
            z0 = mouth + direction * i * GOING
            z1 = mouth + direction * (i + 1) * GOING
            z_back = z0 - direction * (0.16 if i == 0 else 0.03)
            z_front = z1 + direction * 0.03
            tread(lower_inner, wall_inner_x, z_back, z_front, top)
            prev = base + 0.02 if i == 0 else base + i * RISE
            riser(lower_inner, wall_inner_x, z1, prev, top)
            lower_points.append((lower_inner, mouth + direction * (i + 0.5) * GOING, top))
        lower_points.append((lower_inner, land_near, land_top))
        last_front = land_near + direction * 0.03
        tread(open_x, wall_inner_x, wall_inner_z, last_front, land_top)
        riser(open_x, wall_inner_x, land_near, land_top - RISE, land_top)

        upper_inner_points = [(upper_inner, land_near, land_top)]
        upper_outer_points = [(open_x, far_z, land_top), (open_x, land_near, land_top)]
        gap = 1.05
        for i in range(COUNT):
            top = base + (COUNT + 1 + i) * RISE
            z0 = land_near - direction * i * GOING
            z1 = land_near - direction * (i + 1) * GOING
            z_back = z0 + direction * 0.03
            z_front = z1 - direction * 0.03
            outer = open_x + (0.28 if i >= COUNT - 4 else 0.0)
            tread(upper_inner, outer, z_back, z_front, top)
            riser(upper_inner, outer, z0, top - RISE, top)
            z = land_near - direction * (i + 0.5) * GOING
            upper_inner_points.append((upper_inner, z, top))
            if abs(z - mouth) >= gap - GOING:
                upper_outer_points.append((open_x, z, top))

        drop = 0.14
        first_top = base + RISE
        first_z = mouth + direction * GOING * 0.5
        beam(timber, (wall_inner_x + 0.08, first_z, first_top - drop), (wall_inner_x + 0.08, land_near, land_top - drop), 0.1, 0.2)
        beam(timber, (lower_inner - 0.06, first_z, first_top - drop), (lower_inner - 0.06, land_near, land_top - drop), 0.1, 0.2)
        last = upper_inner_points[-1]
        beam(timber, (upper_x - width / 2 + 0.05, land_near, land_top - drop), (upper_x - width / 2 + 0.05, last[1], last[2] - drop), 0.1, 0.2)
        beam(timber, (upper_x + width / 2 - 0.05, land_near, land_top - drop), (upper_x + width / 2 - 0.05, last[1], last[2] - drop), 0.1, 0.2)

        balustrade(timber, lower_points)
        balustrade(timber, upper_inner_points)
        balustrade(timber, upper_outer_points)
        if mouth_rail:
            balustrade(timber, [(WELL_X0, mouth, loft), (mid_x, mouth, loft)])
        balustrade(timber, [(WELL_X0, far_z, loft), (WELL_X1, far_z, loft)])
        balustrade(timber, [(WELL_X0, mouth, loft), (WELL_X0, far_z, loft)])
        balustrade(timber, [(open_x, mouth + direction * gap, loft), (open_x, far_z, loft)])

    flight(GROUND, False)
    flight(LOFT, True)


def void_rails(timber):
    """Spindles around the gallery void. The attic landing keeps its boarded rail."""
    _NEWEL_KEYS.clear()
    x0, x1, z0, z1 = 12.2, 18.2, 11.2, 16.2
    thick, height = 0.08, 0.9
    y = ATTIC + height / 2
    game_box(timber, (x0 + x1) / 2, z0, y, x1 - x0, thick, height)
    game_box(timber, (x0 + x1) / 2, z1, y, x1 - x0, thick, height)
    game_box(timber, x0, (z0 + z1) / 2, y, thick, z1 - z0, height)
    game_box(timber, x1, (z0 + z1) / 2, y, thick, z1 - z0, height)
    corners = ((x0, z0), (x1, z0), (x1, z1), (x0, z1), (x0, z0))
    for x, z in corners[:-1]:
        turned_newel(timber, x, z, LOFT, LOFT + 1.08)
    for (ax, az), (bx, bz) in zip(corners, corners[1:]):
        balustrade(timber, [(ax, az, LOFT), (bx, bz, LOFT)])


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

    def upper(top):
        # Stair shaft x 8–11.34, z to 10.68, and the gallery void x 12.2–18.2, z 11.2–16.2.
        boards(11.34, EAST, NORTH, 10.68, top)
        boards(WEST, EAST, 10.68, 11.2, top)
        boards(WEST, 12.2, 11.2, 16.2, top)
        boards(18.2, EAST, 11.2, 16.2, top)
        boards(WEST, EAST, 16.2, SOUTH, top)

    upper(LOFT)
    upper(ATTIC)


def roof(slate, timber):
    """Main roof, ridge running north-south. The street gable's footprint is left open."""
    ridge = RIDGE
    eave_y = EAVE
    west_x, east_x = 7.55, 22.5
    ridge_x = 15.0
    z0, z1 = 5.55, 20.55

    def quad(bm, pts, flip=False):
        order = list(reversed(pts)) if flip else pts
        bm.faces.new([bm.verts.new((x, -z, y)) for x, z, y in order])

    def y_at(x, drop):
        span = ridge_x - west_x
        t = (ridge_x - x) / span
        return ridge + (eave_y - ridge) * t - drop

    def west_faces(drop):
        y_r = y_at(ridge_x, drop)
        y_w = y_at(west_x, drop)
        # North of the gable, the sliver between the eave and the valley, south mirror, then the south run.
        return [
            [(ridge_x, z0, y_r), (ridge_x, GABLE_Z0, y_r), (west_x, GABLE_Z0, y_w), (west_x, z0, y_w)],
            [(west_x, GABLE_Z0, y_w), (ridge_x, GABLE_Z0, y_r), (ridge_x, 13.0, y_r)],
            [(west_x, GABLE_Z1, y_w), (ridge_x, 13.0, y_r), (ridge_x, GABLE_Z1, y_r)],
            [(ridge_x, GABLE_Z1, y_r), (ridge_x, z1, y_r), (west_x, z1, y_w), (west_x, GABLE_Z1, y_w)],
        ]

    for face in west_faces(0.0):
        quad(slate, face)
    quad(slate, [(ridge_x, z0, ridge), (east_x, z0, eave_y), (east_x, z1, eave_y), (ridge_x, z1, ridge)])
    for face in west_faces(0.06):
        quad(timber, face, flip=True)
    quad(
        timber,
        [(ridge_x, z0, ridge - 0.06), (east_x, z0, eave_y - 0.06), (east_x, z1, eave_y - 0.06), (ridge_x, z1, ridge - 0.06)],
        flip=True,
    )
    game_box(timber, ridge_x, (z0 + z1) / 2, ridge + 0.05, 0.18, z1 - z0 + 0.12, 0.1)
    game_box(timber, west_x, (z0 + GABLE_Z0) / 2, eave_y - 0.08, 0.07, GABLE_Z0 - z0, 0.16)
    game_box(timber, west_x, (GABLE_Z1 + z1) / 2, eave_y - 0.08, 0.07, z1 - GABLE_Z1, 0.16)
    game_box(timber, east_x, (z0 + z1) / 2, eave_y - 0.08, 0.07, z1 - z0, 0.16)
    for verge in (z0, z1):
        beam(timber, (ridge_x, verge, ridge), (west_x, verge, eave_y), 0.035, 0.14)
        beam(timber, (ridge_x, verge, ridge), (east_x, verge, eave_y), 0.035, 0.14)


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
    ridge_x, ridge, eave_y = 15.0, RIDGE, EAVE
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
        if kind == "w":
            wins.extend(frame_hole(13, GROUND, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0))
        if kind == "e":
            wins.extend(frame_hole(YARD_DOOR, GROUND, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0))
            wins.append((BREACH_Z - 1.0, BREACH_Z + 0.65, GROUND + 1.0, GROUND + 1.85))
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

    def soffit_box(x0, x1, z0, z1):
        if x1 - x0 < 0.2 or z1 - z0 < 0.2:
            return
        game_box(soot, (x0 + x1) / 2, (z0 + z1) / 2, soffit, x1 - x0, z1 - z0, 0.06)

    soffit_box(11.5, EAST - 0.3, 9.55, 10.75)
    soffit_box(WEST + 0.3, EAST - 0.3, 10.75, 11.15)
    soffit_box(WEST + 0.3, 12.05, 11.15, 16.05)
    soffit_box(18.35, EAST - 0.3, 11.15, 16.05)
    soffit_box(WEST + 0.3, EAST - 0.3, 16.25, 19.35)
    beam_y = soffit - 0.22
    for index, z in enumerate((11.2, 17.85)):
        clearance = swept_beam(
            timber,
            (WEST + 0.35, z, beam_y),
            (EAST - 0.35, z, beam_y + (0.05 if index % 2 else -0.04)),
            0.28,
            0.36,
            0.18,
        )
        print("beam", z, "clearance", round(clearance, 3))
    for z in (13.55, 15.7):
        swept_beam(timber, (WEST + 0.35, z, beam_y), (12.05, z, beam_y), 0.22, 0.28, 0.12)
        swept_beam(timber, (18.35, z, beam_y), (EAST - 0.35, z, beam_y), 0.22, 0.28, 0.12)
    swept_beam(timber, (10.6, 10.9, beam_y + 0.04), (10.6, 19.2, beam_y - 0.02), 0.22, 0.28, 0.12)
    swept_beam(timber, (16.4, 10.0, beam_y + 0.04), (16.4, 11.05, beam_y), 0.22, 0.28, 0.1)
    swept_beam(timber, (16.4, 16.35, beam_y), (16.4, 19.2, beam_y - 0.02), 0.22, 0.28, 0.1)
    # Ties under the roof, above head height, with the same sag.
    tie = WALL_TOP - 0.55
    for z in (8.15, 11.05, 16.4):
        sag(timber, (WEST + 0.2, z, tie), (EAST - 0.35, z, tie), 0.14, 0.16, 0.12)
    sag(timber, (12.1, NORTH + 0.3, tie), (12.1, 10.9, tie - 0.04), 0.12, 0.14, 0.08)
    sag(timber, (12.1, 16.4, tie), (12.1, SOUTH - 0.4, tie - 0.05), 0.12, 0.14, 0.08)
    # Paneling to the chair rail. Stiles break the wall into boards.
    panel_y = GROUND + 0.78
    panel_h = 1.35

    def panels_z(x, z0, z1, outward):
        game_box(soot, x, (z0 + z1) / 2, panel_y, 0.06, z1 - z0, panel_h)
        game_box(timber, x + outward * 0.02, (z0 + z1) / 2, GROUND + 1.48, 0.05, z1 - z0, 0.08)

    def panels_x(z, x0, x1, outward):
        game_box(soot, (x0 + x1) / 2, z, panel_y, x1 - x0, 0.06, panel_h)
        game_box(timber, (x0 + x1) / 2, z + outward * 0.02, GROUND + 1.48, x1 - x0, 0.05, 0.08)

    panels_z(WEST + 0.06, 13.9, 19.2, 1)
    panels_x(SOUTH - 0.06, 8.7, 14.2, -1)
    panels_x(SOUTH - 0.06, 16.15, 21.2, -1)
    panels_z(EAST - 0.06, 9.4, 11.5, -1)
    panels_z(EAST - 0.06, 18.85, 19.2, -1)
    panels_x(KITCHEN_Z + 0.12, 11.6, 12.4, 1)
    panels_x(KITCHEN_Z + 0.12, 13.55, 14.9, 1)
    panels_x(KITCHEN_Z + 0.12, 16.4, 17.7, 1)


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

    band_z(WEST + 0.08, 13.95, 16.05)
    band_z(WEST + 0.08, 17.95, 19.25)
    band_x(SOUTH - 0.08, 8.75, 11.05)
    band_x(SOUTH - 0.08, 12.95, 13.55)
    band_x(SOUTH - 0.08, 16.75, 17.05)
    band_x(SOUTH - 0.08, 18.95, 21.15)
    band_z(EAST - 0.08, 9.45, 11.5)
    band_z(EAST - 0.08, 18.85, 19.2)
    band_x(KITCHEN_Z + 0.18, 11.6, 12.4)
    band_x(KITCHEN_Z + 0.18, 13.6, 14.9)
    band_x(KITCHEN_Z + 0.18, 16.45, 17.7)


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
    y0, y1 = LOFT + 0.35, ATTIC - 0.28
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


def chamfer_section(width, depth, chamfer):
    """Closed section. Across is the first axis, up the second. Corners are cut."""
    hw = width * 0.5
    hd = depth * 0.5
    c = min(chamfer, hw * 0.45, hd * 0.45)
    return (
        (-hw + c, hd),
        (hw - c, hd),
        (hw, hd - c),
        (hw, -hd + c),
        (hw - c, -hd),
        (-hw + c, -hd),
        (-hw, -hd + c),
        (-hw, hd - c),
    )


def section_beam(bm, start, end, section, steps=1):
    """Sweep a closed profile from start to end. Both are game (x, z, y)."""
    pa = mathutils.Vector((start[0], -start[1], start[2]))
    pb = mathutils.Vector((end[0], -end[1], end[2]))
    delta = pb - pa
    if delta.length < 0.02:
        return
    along = delta.normalized()
    hint = mathutils.Vector((0.0, 0.0, 1.0))
    if abs(along.dot(hint)) > 0.92:
        hint = mathutils.Vector((1.0, 0.0, 0.0))
    side = along.cross(hint).normalized()
    up = side.cross(along).normalized()
    if up.z < 0.0:
        up.negate()
        side.negate()
    rings = []
    for step in range(steps + 1):
        origin = pa.lerp(pb, step / steps)
        ring = []
        for u, v in section:
            ring.append(bm.verts.new(origin + side * u + up * v))
        rings.append(ring)
    count = len(section)
    for step in range(steps):
        a = rings[step]
        b = rings[step + 1]
        for index in range(count):
            nxt = (index + 1) % count
            bm.faces.new((a[index], a[nxt], b[nxt], b[index]))
    bm.faces.new(tuple(rings[0]))
    bm.faces.new(tuple(reversed(rings[-1])))


def thick_poly(bm, pts, depth):
    """A panel. pts are game (x, z, y) on the street face. Thickness runs into the wall, +x."""
    front = [bm.verts.new((x, -z, y)) for x, z, y in pts]
    back = [bm.verts.new((x + depth, -z, y)) for x, z, y in pts]
    count = len(pts)
    bm.faces.new(tuple(front))
    bm.faces.new(tuple(reversed(back)))
    for index in range(count):
        nxt = (index + 1) % count
        bm.faces.new((front[index], front[nxt], back[nxt], back[index]))


def polyline_sweep(bm, path, y, section):
    """Sweep a closed profile along a plan polyline. Outward is away from the path's centroid."""
    cx = sum(point[0] for point in path) / len(path)
    cz = sum(point[1] for point in path) / len(path)
    dirs = []
    for index in range(len(path) - 1):
        dx = path[index + 1][0] - path[index][0]
        dz = path[index + 1][1] - path[index][1]
        length = math.hypot(dx, dz) or 1.0
        dirs.append((dx / length, dz / length))
    rings = []
    for index, (x, z) in enumerate(path):
        if index == 0:
            dx, dz = dirs[0]
        elif index == len(path) - 1:
            dx, dz = dirs[-1]
        else:
            dx = dirs[index - 1][0] + dirs[index][0]
            dz = dirs[index - 1][1] + dirs[index][1]
            length = math.hypot(dx, dz) or 1.0
            dx, dz = dx / length, dz / length
        ox, oz = -dz, dx
        if ox * (x - cx) + oz * (z - cz) < 0.0:
            ox, oz = -ox, -oz
        origin = mathutils.Vector((x, -z, y))
        side = mathutils.Vector((ox, -oz, 0.0))
        up = mathutils.Vector((0.0, 0.0, 1.0))
        ring = []
        for u, v in section:
            ring.append(bm.verts.new(origin + side * u + up * v))
        rings.append(ring)
    count = len(section)
    for index in range(len(rings) - 1):
        a = rings[index]
        b = rings[index + 1]
        for k in range(count):
            nxt = (k + 1) % count
            bm.faces.new((a[k], a[nxt], b[nxt], b[k]))
    bm.faces.new(tuple(rings[0]))
    bm.faces.new(tuple(reversed(rings[-1])))


def gable_height(z):
    return GABLE_PEAK - (GABLE_PEAK - EAVE) * abs(z - 13.0) / GABLE_HALF


def street_gable(plaster, timber, slate):
    """Steep half-timber gable on the west face. The peak clears the attic landing."""
    face_x = 7.46
    barge_x = 7.24
    panel_x = 7.56
    collar_y = EAVE + 0.42 * (GABLE_PEAK - EAVE)
    print("street gable peak", round(GABLE_PEAK, 3), "collar", round(collar_y, 3))

    def slope_z(y):
        return 13.0 - GABLE_HALF * (GABLE_PEAK - y) / (GABLE_PEAK - EAVE)

    z_collar = slope_z(collar_y)
    # Recessed plaster in the four openings, each a thick panel rather than a sheet.
    lower = [
        (panel_x, 10.72, gable_height(10.72) - 0.14),
        (panel_x, 12.72, EAVE + 0.22),
        (panel_x, 12.72, collar_y - 0.14),
        (panel_x, z_collar + 0.16, collar_y - 0.14),
    ]
    upper = [
        (panel_x, z_collar + 0.18, collar_y + 0.14),
        (panel_x, 12.78, collar_y + 0.14),
        (panel_x, 12.78, GABLE_PEAK - 0.42),
    ]
    for poly in (lower, upper):
        thick_poly(plaster, poly, 0.07)
        thick_poly(plaster, [(x, 26.0 - z, y) for x, z, y in poly], 0.07)

    rail = chamfer_section(0.16, 0.22, 0.035)
    barge = chamfer_section(0.20, 0.34, 0.045)
    stud = chamfer_section(0.12, 0.16, 0.028)
    section_beam(timber, (face_x, GABLE_Z0 + 0.06, EAVE + 0.04), (face_x, 13.0, GABLE_PEAK - 0.08), rail)
    section_beam(timber, (face_x, GABLE_Z1 - 0.06, EAVE + 0.04), (face_x, 13.0, GABLE_PEAK - 0.08), rail)
    section_beam(timber, (barge_x, GABLE_Z0 - 0.04, EAVE - 0.02), (barge_x, 13.0, GABLE_PEAK + 0.06), barge)
    section_beam(timber, (barge_x, GABLE_Z1 + 0.04, EAVE - 0.02), (barge_x, 13.0, GABLE_PEAK + 0.06), barge)
    section_beam(timber, (face_x, z_collar + 0.02, collar_y), (face_x, 26.0 - z_collar - 0.02, collar_y), chamfer_section(0.18, 0.24, 0.04))
    section_beam(timber, (face_x, 13.0, collar_y + 0.08), (face_x - 0.04, 13.0, GABLE_PEAK - 0.05), stud)
    for z_stud in (11.55, 14.45):
        top = min(collar_y - 0.16, gable_height(z_stud) - 0.16)
        section_beam(timber, (face_x, z_stud, EAVE + 0.2), (face_x, z_stud, top), stud)
    # A bead under each barge, so the rake is a moulding and not a single board.
    bead = chamfer_section(0.07, 0.06, 0.015)
    section_beam(timber, (barge_x - 0.02, GABLE_Z0 + 0.08, EAVE - 0.16), (barge_x - 0.04, 13.0, GABLE_PEAK - 0.18), bead)
    section_beam(timber, (barge_x - 0.02, GABLE_Z1 - 0.08, EAVE - 0.16), (barge_x - 0.04, 13.0, GABLE_PEAK - 0.18), bead)

    peak = (7.32, 13.0, GABLE_PEAK)
    join = (15.0, 13.0, RIDGE)
    sheet(slate, [(7.55, GABLE_Z0, EAVE), peak, join])
    sheet(slate, [(7.55, GABLE_Z1, EAVE), join, peak])
    sheet(timber, [(7.55, GABLE_Z0, EAVE - 0.06), (15.0, 13.0, RIDGE - 0.06), (7.32, 13.0, GABLE_PEAK - 0.06)])
    sheet(timber, [(7.55, GABLE_Z1, EAVE - 0.06), (7.32, 13.0, GABLE_PEAK - 0.06), (15.0, 13.0, RIDGE - 0.06)])
    section_beam(timber, (7.30, 13.0, GABLE_PEAK + 0.04), (14.55, 13.0, RIDGE + 0.1), chamfer_section(0.16, 0.10, 0.025))


def carve_line(bm, text, face_x, z, y, scale):
    """Extruded serif letters, seated just proud of a street face. The font is mesh, not a picture."""
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.object.text_add()
    ob = bpy.context.view_layer.objects.active
    font = bpy.data.fonts.load("/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf")
    ob.data.body = text
    ob.data.size = 1.0
    ob.data.extrude = 0.22
    ob.data.bevel_depth = 0.018
    ob.data.bevel_resolution = 1
    ob.data.align_x = "CENTER"
    ob.data.align_y = "CENTER"
    ob.data.font = font
    bpy.ops.object.convert(target="MESH")
    me = ob.data
    for vert in me.vertices:
        vert.co = vert.co * scale
    # +Z is the readable face. The matrix sends it toward the street (−X).
    # Seat the back of the letters just clear of the collar's street face.
    back = min(vert.co.z for vert in me.vertices)
    origin = mathutils.Vector((face_x - 0.015 + back, -z, y))
    placed = mathutils.Matrix((
        (0.0, 0.0, -1.0, origin.x),
        (-1.0, 0.0, 0.0, origin.y),
        (0.0, 1.0, 0.0, origin.z),
        (0.0, 0.0, 0.0, 1.0),
    ))
    for poly in me.polygons:
        verts = [bm.verts.new(placed @ me.vertices[index].co) for index in poly.vertices]
        try:
            bm.faces.new(verts)
        except ValueError:
            pass
    print("carved", text, "verts", len(me.vertices), "face", round(origin.x - back, 3))
    bpy.data.objects.remove(ob, do_unlink=True)


def door_truss(timber, letters):
    """Pointed frame on the west door. Feet outside the opening, collar above the crown."""
    foot_z = 1.68
    foot_y = 3.18
    peak_y = 8.48
    collar_y = 5.42
    x = 7.72
    # Crown is GROUND + 2.64. The collar beam's underside stays above it.
    crown = GROUND + DOOR_CROWN
    if collar_y - 0.23 <= crown:
        raise RuntimeError("truss collar crosses the door crown")
    north = (x, 13.0 - foot_z, foot_y)
    south = (x, 13.0 + foot_z, foot_y)
    peak = (x - 0.06, 13.0, peak_y)
    t = (collar_y - foot_y) / (peak_y - foot_y)
    half = foot_z * (1.0 - t)
    opening = 13.0 - DOOR_HALF
    if 13.0 - half + 0.1 > opening:
        raise RuntimeError("truss foot crosses the door opening")
    member = chamfer_section(0.18, 0.24, 0.04)
    section_beam(timber, north, peak, member)
    section_beam(timber, south, peak, member)
    section_beam(
        timber,
        (x, 13.0 - half, collar_y),
        (x, 13.0 + half, collar_y),
        chamfer_section(0.20, 0.46, 0.045),
    )
    # Letters share one scale so both lines are the same cap height. 0.318 fits the collar.
    # The section's street face is half the 0.20 width west of the beam centre.
    scale = 0.318
    street_face = x - 0.10
    carve_line(letters, "THE THREE", street_face, 13.0, collar_y + 0.11, scale)
    carve_line(letters, "BROOMSTICKS", street_face, 13.0, collar_y - 0.11, scale)
    print("truss collar", round(collar_y, 3), "half", round(half, 3), "crown", round(crown, 3))


def hanging_broom(timber, iron):
    """A turned handle and a flat brush, hung in the truss opening above the collar."""
    x, z = 7.48, 13.0
    y0, y1 = 6.42, 7.95
    radii = ((0.0, 0.026), (0.16, 0.034), (0.55, 0.022), (1.0, 0.028))
    rings = []
    sides = 8
    for t, radius in radii:
        y = y0 + (y1 - y0) * t
        ring = []
        for index in range(sides):
            ang = (index + 0.5) * math.tau / sides
            ring.append(timber.verts.new((x + math.cos(ang) * radius, -(z + math.sin(ang) * radius), y)))
        rings.append(ring)
    for step in range(len(rings) - 1):
        a = rings[step]
        b = rings[step + 1]
        for index in range(sides):
            nxt = (index + 1) % sides
            timber.faces.new((a[index], a[nxt], b[nxt], b[index]))
    timber.faces.new(tuple(rings[0]))
    timber.faces.new(tuple(reversed(rings[-1])))
    section_beam(iron, (x, z, y0 - 0.02), (x, z, y0 + 0.12), chamfer_section(0.09, 0.09, 0.02))
    twig = chamfer_section(0.014, 0.014, 0.003)
    for index in range(11):
        spread = (index - 5) / 5.0
        section_beam(
            timber,
            (x, z + spread * 0.035, y0 - 0.02),
            (x - 0.04, z + spread * 0.18, y0 - 0.46),
            twig,
        )


def tube_along(bm, pts, radius, sides=6):
    def frame(index):
        if index == 0:
            tangent = (pts[1] - pts[0]).normalized()
        elif index == len(pts) - 1:
            tangent = (pts[-1] - pts[-2]).normalized()
        else:
            tangent = (pts[index + 1] - pts[index - 1]).normalized()
        hint = mathutils.Vector((0.0, 0.0, 1.0))
        if abs(tangent.dot(hint)) > 0.92:
            hint = mathutils.Vector((1.0, 0.0, 0.0))
        side = tangent.cross(hint).normalized()
        up = side.cross(tangent).normalized()
        return side, up

    rings = []
    for index, point in enumerate(pts):
        side, up = frame(index)
        ring = []
        for step in range(sides):
            ang = (step + 0.5) * math.tau / sides
            ring.append(bm.verts.new(point + side * (math.cos(ang) * radius) + up * (math.sin(ang) * radius)))
        rings.append(ring)
    count = sides
    for index in range(len(rings) - 1):
        a = rings[index]
        b = rings[index + 1]
        for step in range(count):
            nxt = (step + 1) % count
            bm.faces.new((a[step], a[nxt], b[nxt], b[step]))
    bm.faces.new(tuple(rings[0]))
    bm.faces.new(tuple(reversed(rings[-1])))


def string_lights(iron, brass, flame):
    """A catenary of bulbs across the street face, sagging in front of the truss."""
    z0, z1 = 7.6, 18.4
    x = 7.08
    y_end = 8.05
    sag = 0.62
    count = 18
    pts = []
    kink = 2.6
    for index in range(count + 1):
        t = index / count
        # cosh sag: 0 at the ends, `sag` at midspan.
        ratio = (math.cosh(kink * (t - 0.5)) - math.cosh(kink * 0.5)) / (1.0 - math.cosh(kink * 0.5))
        z = z0 + (z1 - z0) * t
        y = y_end - sag * ratio
        pts.append(mathutils.Vector((x, -z, y)))
    tube_along(iron, pts, 0.011, 6)
    for index in range(1, count):
        point = pts[index]
        for bm, radius in ((brass, 0.046), (flame, 0.026)):
            geom = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=5, radius=radius)
            for vert in geom["verts"]:
                vert.co += point


def oriel(timber, glass, iron, slate):
    """Projecting bay on the gallery, south of the door. Right of the door from the street."""
    wall_x, front_x = 8.00, 7.18
    z_back_n, z_back_s = 15.15, 16.85
    z_front_n, z_front_s = 15.05, 16.95
    # The deck is the gallery floor, carried out through the wall.
    sill_y = LOFT
    head_y = LOFT + 2.05
    path = [(wall_x, z_back_n), (front_x, z_front_n), (front_x, z_front_s), (wall_x, z_back_s)]
    sill = (
        (0.00, 0.00),
        (0.05, 0.00),
        (0.10, 0.035),
        (0.15, 0.09),
        (0.16, 0.14),
        (0.11, 0.175),
        (0.04, 0.20),
        (0.00, 0.20),
    )
    cornice = (
        (0.00, 0.00),
        (0.18, 0.00),
        (0.20, 0.045),
        (0.14, 0.10),
        (0.06, 0.135),
        (0.00, 0.15),
    )
    polyline_sweep(timber, path, sill_y, sill)
    polyline_sweep(timber, path, head_y, cornice)
    post = chamfer_section(0.09, 0.09, 0.022)
    for x, z in ((front_x, z_front_n), (front_x, z_front_s), (wall_x - 0.02, z_back_n), (wall_x - 0.02, z_back_s)):
        section_beam(timber, (x, z, sill_y + 0.18), (x, z, head_y), post)
    glass_y0, glass_y1 = sill_y + 0.24, head_y - 0.04

    dull = bmesh.new()

    def pane(a, b):
        ax, az = a
        bx, bz = b
        dx, dz = bx - ax, bz - az
        length = math.hypot(dx, dz) or 1.0
        ox, oz = -dz / length, dx / length
        mid_x = (ax + bx) * 0.5
        mid_z = (az + bz) * 0.5
        if ox * (mid_x - 7.6) + oz * (mid_z - 15.4) < 0.0:
            ox, oz = -ox, -oz
        inset = 0.035
        a2 = (ax + ox * inset, az + oz * inset)
        b2 = (bx + ox * inset, bz + oz * inset)
        sheet(dull, [(*a2, glass_y0), (*b2, glass_y0), (*b2, glass_y1), (*a2, glass_y1)])
        lead = chamfer_section(0.018, 0.018, 0.004)
        section_beam(iron, (*a2, (glass_y0 + glass_y1) * 0.5), (*b2, (glass_y0 + glass_y1) * 0.5), lead)
        for step in (0.33, 0.66):
            y = glass_y0 + (glass_y1 - glass_y0) * step
            section_beam(iron, (*a2, y), (*b2, y), lead)

    pane(path[0], path[1])
    pane(path[1], path[2])
    pane(path[2], path[3])
    section_beam(
        timber,
        (front_x - 0.02, (z_front_n + z_front_s) * 0.5, glass_y0),
        (front_x - 0.02, (z_front_n + z_front_s) * 0.5, glass_y1),
        chamfer_section(0.055, 0.07, 0.015),
    )
    # A deck, not a floating cage. The soffit is what the street sees under the bay.
    deck = [
        (wall_x + 0.05, z_back_n, sill_y + 0.14),
        (front_x - 0.02, z_front_n, sill_y + 0.14),
        (front_x - 0.02, z_front_s, sill_y + 0.14),
        (wall_x + 0.05, z_back_s, sill_y + 0.14),
    ]
    sheet(timber, deck)
    sheet(timber, [(x, z, sill_y) for x, z, _y in deck])
    sheet(slate, [
        (wall_x + 0.02, z_back_n - 0.06, head_y + 0.42),
        (wall_x + 0.02, z_back_s + 0.06, head_y + 0.42),
        (front_x - 0.12, z_front_s + 0.1, head_y + 0.16),
        (front_x - 0.12, z_front_n - 0.1, head_y + 0.16),
    ])
    section_beam(
        timber,
        (front_x - 0.1, z_front_n - 0.06, head_y + 0.14),
        (front_x - 0.1, z_front_s + 0.06, head_y + 0.14),
        chamfer_section(0.08, 0.1, 0.02),
    )
    for z_foot, z_head in ((z_back_n + 0.15, z_front_n + 0.08), (z_back_s - 0.15, z_front_s - 0.08)):
        steps = 5
        points = []
        spring = sill_y - 0.95
        for index in range(steps + 1):
            t = index / steps
            bulge = math.sin(t * math.pi) * 0.22
            points.append((
                wall_x + (front_x - wall_x) * t,
                z_foot + (z_head - z_foot) * t,
                spring + (sill_y - spring) * t - bulge,
            ))
        bracket = chamfer_section(0.12, 0.14, 0.028)
        for start, end in zip(points, points[1:]):
            section_beam(timber, start, end, bracket)
    return dull


def grounded_arch(timber, stone):
    """A pointed frame on the wall. The feet stand on stone pads. The point stops under the gallery glass. No name."""
    x = 7.58
    foot_z = 1.48
    foot_y = GROUND + 0.46
    peak_y = 5.82
    collar_y = 5.12
    crown = GROUND + 2.64
    if collar_y - 0.12 <= crown:
        raise RuntimeError("door arch crosses the crown")
    if peak_y >= LOFT + 0.42:
        raise RuntimeError("door arch crosses the gallery glass")
    member = chamfer_section(0.13, 0.16, 0.028)
    for sign in (-1, 1):
        game_box(stone, x, 13.0 + sign * foot_z, GROUND + 0.23, 0.46, 0.38, 0.46)
        points = []
        for index in range(5):
            t = index / 4
            bow = math.sin(t * math.pi) * 0.34
            z = 13.0 + sign * (foot_z * (1.0 - t) + bow)
            y = foot_y + (peak_y - foot_y) * (t ** 0.65)
            points.append((x - 0.02 * t, z, y))
        for start, end in zip(points, points[1:]):
            section_beam(timber, start, end, member)
    t = (collar_y - foot_y) / (peak_y - foot_y)
    half = foot_z * (1.0 - t)
    section_beam(
        timber,
        (x, 13.0 - half, collar_y),
        (x, 13.0 + half, collar_y),
        chamfer_section(0.13, 0.18, 0.028),
    )


def entrance(timber, slate, brass, iron, plaster, glass, stone, flame):
    """Porch posts carry the plate. The door arch stands on the ground. No borrowed name."""
    z0, z1 = 11.2, 14.8
    post_x = 6.45
    wall_x = 7.9
    eave_y = GROUND + 3.15
    for z in (z0, z1):
        octagon_post(timber, post_x, z, GROUND + 1.6, 0.24, 3.25)
        porch_knee(timber, post_x, z, GROUND + 1.7, wall_x, eave_y)
    section_beam(timber, (post_x, z0, eave_y), (post_x, z1, eave_y), chamfer_section(0.2, 0.16, 0.035))
    street_gable(plaster, timber, slate)
    grounded_arch(timber, stone)
    string_lights(iron, brass, flame)
    # The oriel stays off. A thin deck still reads as a yellow box from the street.
    return bmesh.new()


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

    for floor in (0, 1, 2):
        y0 = GROUND + floor * STOREY
        y1 = y0 + STOREY
        half = WIN_HALF if floor == 0 else WIN_HALF_LOW
        crown = WIN_CROWN if floor == 0 else WIN_CROWN_LOW
        west_holes = wins((8, 17), floor, half, crown)
        east_holes = []
        if floor == 1:
            west_holes.append((
                GALLERY_GLASS_Z0 - 0.06,
                GALLERY_GLASS_Z1 + 0.06,
                GALLERY_GLASS_Y0 - 0.08,
                GALLERY_GLASS_Y1 + 0.08,
            ))
        if floor == 0:
            west_holes.extend(frame_hole(13, y0, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0))
            east_holes.extend(frame_hole(YARD_DOOR, y0, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0))
            east_holes.append((BREACH_Z - 1.0, BREACH_Z + 0.65, y0 + 1.0, y0 + 1.85))
        wall_along_z(plaster, timber, X0 + THICK / 2, Z0, Z1, y0, y1, west_holes, outward=-1)
        wall_along_z(plaster, timber, X1 - THICK / 2, Z0, Z1, y0, y1, east_holes, outward=1)
        wall_along_x(plaster, timber, Z0 + THICK / 2, X0, X1, y0, y1, wins((12, 18), floor, half, crown), outward=-1)
        wall_along_x(plaster, timber, Z1 - THICK / 2, X0, X1, y0, y1, wins((12, 18), floor, half, crown), outward=1)
    # Service room: one wall east of the stair. The hatch and the door are rectangular cuts.
    wall_along_x(
        plaster,
        timber,
        KITCHEN_Z,
        11.48,
        18.0,
        GROUND,
        LOFT,
        [
            (12.55, 13.45, GROUND + 1.02, GROUND + 1.72),
            *frame_hole(15.65, GROUND, DOOR_HALF, DOOR_SPRING, DOOR_CROWN, 0.0),
        ],
    )
    # The attic door opens onto this wall. There is no room behind it.
    wall_along_x(plaster, timber, 11.22, 10.05, 11.55, ATTIC, WALL_TOP, [])
    # Walls stop flat at the plate. Fill each gable with a sloped prism that bites the soffit.
    gable_ends(plaster)
    stone_base(stone)
    jetty_plate(timber)
    taproom(timber, soot)
    arc_brace(timber, 8.02, 7.4, 6.4, 7.55, 7.7)
    arc_brace(timber, 21.98, 7.4, 6.4, 22.45, 7.7)
    arc_brace(timber, 8.02, 18.6, 6.4, 7.55, 7.7)
    arc_brace(timber, 21.98, 18.6, 6.4, 22.45, 7.7)


REG_BRICK, REG_OAK, REG_STONE, REG_SOOT, REG_IRON, REG_CREST, REG_END = range(1, 8)

# Atlas rects (u0, v0, u1, v1) and the world metres one repeat covers.
# The crest and the log ends are unique islands, not repeats.
HEARTH_ATLAS = {
    REG_BRICK: ((0.00, 0.00, 0.50, 0.50), 0.48),
    REG_OAK: ((0.50, 0.00, 0.86, 0.42), 0.42),
    REG_STONE: ((0.00, 0.50, 0.50, 0.75), 0.62),
    REG_SOOT: ((0.50, 0.50, 0.75, 0.75), 0.30),
    REG_IRON: ((0.75, 0.50, 1.00, 0.75), 0.16),
    REG_CREST: ((0.00, 0.75, 0.50, 1.00), None),
    REG_END: ((0.88, 0.30, 0.99, 0.48), None),
}


def _qface(bm, layer, pts, region):
    try:
        face = bm.faces.new([bm.verts.new((x, -z, y)) for x, z, y in pts])
    except ValueError:
        return None
    face[layer] = region
    return face


def _solid(bm, layer, front, back, region):
    """A prism. front and back are matching rings of game (x, z, y)."""
    _qface(bm, layer, front, region)
    _qface(bm, layer, list(reversed(back)), region)
    count = len(front)
    for index in range(count):
        nxt = (index + 1) % count
        _qface(bm, layer, [front[index], front[nxt], back[nxt], back[index]], region)


def _extrude(bm, layer, front, depth, region):
    back = [(x + depth, z, y) for x, z, y in front]
    _solid(bm, layer, front, back, region)


def _hash2(a, b):
    n = (int(a) * 374761393 + int(b) * 668265263) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def _paint_hearth_maps():
    """Albedo is sRGB and unlit. Roughness and the OpenGL normal are non-color."""
    size = 1024
    count = size * size
    albedo = [0.0] * (count * 4)
    rough = [0.0] * (count * 4)
    metal = [0.0] * (count * 4)
    height = [0.55] * count

    def put(buf, x, y, r, g, b, a=1.0):
        if x < 0 or y < 0 or x >= size or y >= size:
            return
        i = (y * size + x) * 4
        buf[i] = r
        buf[i + 1] = g
        buf[i + 2] = b
        buf[i + 3] = a

    def brick_pixel(u, v):
        course_h = 0.075 / 0.48
        mortar = 0.009 / 0.48
        cy = int(v / course_h)
        fy = (v % course_h) / course_h
        shift = 0.5 if cy % 2 else 0.0
        brick_w = 0.23 / 0.48
        mort_w = 0.012 / 0.48
        period = brick_w + mort_w
        fx = ((u + shift * brick_w) % period) / period
        joint = fy < (mortar / course_h) or fx > (brick_w / period)
        if joint:
            return (0.74, 0.70, 0.64), 0.9, 0.18
        tone = 0.55 + 0.45 * _hash2(cy + 3, int((u + shift) / period) + 11)
        if (cy + int(u / period)) % 5 == 0:
            tone *= 0.82
        # Dusty orange brick. The mortar is the dark joint, so the courses read at a few metres.
        red = 0.48 + 0.22 * tone
        return (red, red * 0.62, red * 0.48), 0.82, 0.55

    def oak_pixel(u, v):
        grain = math.sin(v * 46.0 + math.sin(u * 2.2) * 1.4)
        grain += 0.45 * math.sin(v * 17.0 + u * 0.7)
        grain += (_hash2(int(u * 30), int(v * 80)) - 0.5) * 0.35
        late = 1.0 if math.sin(v * 9.0 + u * 0.4) > 0.82 else 0.0
        base = 0.22 + 0.05 * grain - 0.06 * late
        return (base * 0.85, base * 0.55, base * 0.32), 0.62 + 0.1 * late, 0.7

    def stone_pixel(u, v):
        course_h = 0.16 / 0.62
        cy = int(v / course_h)
        fy = (v % course_h) / course_h
        shift = 0.37 if cy % 2 else 0.0
        block = 0.34 / 0.62
        period = block + 0.018 / 0.62
        fx = ((u + shift) % period) / period
        joint = fy < 0.07 or fx > 0.94
        if joint:
            return (0.28, 0.27, 0.25), 0.93, 0.28
        tone = 0.62 + 0.28 * _hash2(cy + 2, int((u + shift) / period) + 4)
        grey = 0.48 + 0.18 * tone
        return (grey, grey * 0.98, grey * 0.94), 0.86, 0.78

    def soot_pixel(u, v):
        n = _hash2(int(u * 40), int(v * 40))
        g = 0.10 + 0.05 * n
        return (g, g * 0.92, g * 0.82), 0.92, 0.4

    def iron_pixel(u, v):
        n = _hash2(int(u * 24), int(v * 24))
        g = 0.16 + 0.05 * n
        return (g, g, g * 1.02), 0.34, 0.55

    def end_pixel(u, v):
        du, dv = u - 0.5, v - 0.5
        radius = math.hypot(du, dv) * 2.0
        ring = 0.5 + 0.5 * math.sin(radius * 28.0)
        bark = radius > 0.86
        base = 0.28 if bark else 0.42 + 0.1 * ring
        return (base * 0.7, base * 0.46, base * 0.28), 0.7, 0.7 if not bark else 0.4

    def crest_pixel(u, v):
        def shield(pu, pv):
            if pv < 0.10 or pv > 0.80:
                return False
            if pv > 0.52:
                half = 0.30
            else:
                half = 0.03 + 0.27 * ((pv - 0.10) / 0.42)
            return abs(pu - 0.5) < half

        def shield_edge(pu, pv):
            return shield(pu, pv) and not shield(pu * 0.92 + 0.04, (pv - 0.06) * 0.90 + 0.08)

        def broom(pu, pv, lean):
            x0, y0 = 0.50 + lean * 0.15, 0.70
            x1, y1 = 0.50 + lean, 0.30
            dx, dy = x1 - x0, y1 - y0
            length = math.hypot(dx, dy) or 1.0
            t = ((pu - x0) * dx + (pv - y0) * dy) / (length * length)
            if 0.0 <= t <= 1.0:
                px, py = x0 + dx * t, y0 + dy * t
                if math.hypot(pu - px, pv - py) < 0.012:
                    return True
            if pv < 0.34 and pv > 0.20:
                spread = (0.34 - pv) / 0.14
                if abs((pu - x1) - lean * spread * 0.15) < 0.055 * spread + 0.01 and abs(pu - x1) < 0.09:
                    return True
            return False

        field = (0.11, 0.24, 0.18)
        if shield_edge(u, v):
            return (0.42, 0.10, 0.12), 0.48, 0.7
        if shield(u, v):
            if 0.66 < v < 0.76 and abs(u - 0.5) < 0.24:
                return (0.72, 0.54, 0.20), 0.42, 0.75
            for lean in (-0.16, 0.0, 0.16):
                if broom(u, v, lean):
                    return (0.28, 0.16, 0.08), 0.66, 0.55
            return (0.93, 0.88, 0.76), 0.40, 0.85
        return field, 0.56, 0.72

    painters = {
        REG_BRICK: brick_pixel,
        REG_OAK: oak_pixel,
        REG_STONE: stone_pixel,
        REG_SOOT: soot_pixel,
        REG_IRON: iron_pixel,
        REG_END: end_pixel,
        REG_CREST: crest_pixel,
    }
    for region, painter in painters.items():
        u0, v0, u1, v1 = HEARTH_ATLAS[region][0]
        x0, x1 = int(u0 * size), int(u1 * size)
        y0, y1 = int(v0 * size), int(v1 * size)
        for y in range(y0, y1):
            v = (y - y0) / max(1, y1 - y0)
            for x in range(x0, x1):
                u = (x - x0) / max(1, x1 - x0)
                color, rough_v, high = painter(u, v)
                put(albedo, x, y, *color)
                put(rough, x, y, rough_v, rough_v, rough_v)
                metal_v = 1.0 if region == REG_IRON else 0.0
                put(metal, x, y, metal_v, metal_v, metal_v)
                height[y * size + x] = high

    def image(name, buf, data):
        img = bpy.data.images.new(name, size, size, alpha=False)
        # Colorspace has to be set before the pixels. Setting it afterwards clears the buffer.
        if data:
            img.colorspace_settings.is_data = True
        img.pixels.foreach_set(buf)
        img.pack()
        return img

    normal = [0.0] * (count * 4)
    strength = 2.6
    for y in range(size):
        for x in range(size):
            xm = x - 1 if x else x
            xp = x + 1 if x + 1 < size else x
            ym = y - 1 if y else y
            yp = y + 1 if y + 1 < size else y
            dx = (height[y * size + xp] - height[y * size + xm]) * strength
            dy = (height[yp * size + x] - height[ym * size + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            put(normal, x, y, nx / length * 0.5 + 0.5, ny / length * 0.5 + 0.5, nz / length * 0.5 + 0.5)
    return image("hearth_albedo", albedo, False), image("hearth_rough", rough, True), image("hearth_metal", metal, True), image("hearth_normal", normal, True)


def _hearth_material():
    albedo, rough, metal, normal = _paint_hearth_maps()
    mat = bpy.data.materials.new("bay_hearth")
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
    for node in list(tree.nodes):
        if node != bsdf and node.type != "OUTPUT_MATERIAL":
            tree.nodes.remove(node)

    def tex(img):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.image = img
        node.interpolation = "Linear"
        return node

    alb = tex(albedo)
    tree.links.new(alb.outputs["Color"], bsdf.inputs["Base Color"])
    rough_tex = tex(rough)
    metal_tex = tex(metal)
    split_r = tree.nodes.new("ShaderNodeSeparateColor")
    split_m = tree.nodes.new("ShaderNodeSeparateColor")
    tree.links.new(rough_tex.outputs["Color"], split_r.inputs["Color"])
    tree.links.new(metal_tex.outputs["Color"], split_m.inputs["Color"])
    tree.links.new(split_r.outputs["Red"], bsdf.inputs["Roughness"])
    tree.links.new(split_m.outputs["Red"], bsdf.inputs["Metallic"])
    normal_tex = tex(normal)
    normal_node = tree.nodes.new("ShaderNodeNormalMap")
    normal_node.space = "TANGENT"
    normal_node.inputs["Strength"].default_value = 1.0
    tree.links.new(normal_tex.outputs["Color"], normal_node.inputs["Color"])
    tree.links.new(normal_node.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def _assign_hearth_uvs(bm, layer, crest_field):
    uv_layer = bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")
    z0, z1, y0, y1 = crest_field
    for face in bm.faces:
        region = face[layer]
        rect, tile = HEARTH_ATLAS.get(region, HEARTH_ATLAS[REG_OAK])
        if region == REG_CREST:
            for loop in face.loops:
                game_z = -loop.vert.co.y
                game_y = loop.vert.co.z
                u = (game_z - z0) / max(1e-6, z1 - z0)
                v = (game_y - y0) / max(1e-6, y1 - y0)
                loop[uv_layer].uv = (rect[0] + u * (rect[2] - rect[0]), rect[1] + v * (rect[3] - rect[1]))
            continue
        if region == REG_END:
            coords_y = [vert.co.y for vert in face.verts]
            coords_z = [vert.co.z for vert in face.verts]
            span_y = max(coords_y) - min(coords_y) or 1.0
            span_z = max(coords_z) - min(coords_z) or 1.0
            for loop in face.loops:
                u = (loop.vert.co.y - min(coords_y)) / span_y
                v = (loop.vert.co.z - min(coords_z)) / span_z
                loop[uv_layer].uv = (rect[0] + u * (rect[2] - rect[0]), rect[1] + v * (rect[3] - rect[1]))
            continue
        longest = max(face.edges, key=lambda edge: (edge.verts[0].co - edge.verts[1].co).length)
        tangent = (longest.verts[1].co - longest.verts[0].co)
        if tangent.length < 1e-8:
            tangent = mathutils.Vector((1.0, 0.0, 0.0))
        tangent.normalize()
        bitangent = face.normal.cross(tangent)
        if bitangent.length < 1e-8:
            bitangent = mathutils.Vector((0.0, 0.0, 1.0))
        bitangent.normalize()
        u0, v0, u1, v1 = rect
        for loop in face.loops:
            u = (loop.vert.co.dot(tangent) / tile) % 1.0
            v = (loop.vert.co.dot(bitangent) / tile) % 1.0
            loop[uv_layer].uv = (u0 + u * (u1 - u0), v0 + v * (v1 - v0))


def _orient_west(bm):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if not bm.faces:
        return
    front = min(bm.faces, key=lambda face: sum(vert.co.x for vert in face.verts) / len(face.verts))
    if front.normal.x > 0.0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))


def _finish_hearth_part(bm, layer, crest_field, mat, name):
    if not bm.faces:
        bm.free()
        return None
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0004)
    _orient_west(bm)
    _assign_hearth_uvs(bm, layer, crest_field)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    bevel = ob.modifiers.new("Bevel", "BEVEL")
    bevel.width = 0.0035
    bevel.segments = 2
    bevel.affect = "EDGES"
    bevel.limit_method = "ANGLE"
    bevel.angle_limit = math.radians(32.0)
    bevel.use_clamp_overlap = True
    bevel.harden_normals = True
    bevel.miter_outer = "MITER_ARC"
    bevel.mark_sharp = False
    bevel.profile = 0.5
    weighted = ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    weighted.mode = "FACE_AREA"
    weighted.keep_sharp = True
    weighted.weight = 50
    with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob]):
        for mod in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    return ob


def _sweep_profile(bm, layer, path, y, profile, region):
    cx = sum(point[0] for point in path) / len(path)
    cz = sum(point[1] for point in path) / len(path)
    dirs = []
    for index in range(len(path) - 1):
        dx = path[index + 1][0] - path[index][0]
        dz = path[index + 1][1] - path[index][1]
        length = math.hypot(dx, dz) or 1.0
        dirs.append((dx / length, dz / length))
    rings = []
    for index, (x, z) in enumerate(path):
        if index == 0:
            dx, dz = dirs[0]
        elif index == len(path) - 1:
            dx, dz = dirs[-1]
        else:
            dx = dirs[index - 1][0] + dirs[index][0]
            dz = dirs[index - 1][1] + dirs[index][1]
            length = math.hypot(dx, dz) or 1.0
            dx, dz = dx / length, dz / length
        ox, oz = -dz, dx
        if ox * (x - cx) + oz * (z - cz) < 0.0:
            ox, oz = -ox, -oz
        rings.append([(x + ox * u, z + oz * u, y + v) for u, v in profile])
    count = len(profile)
    for index in range(len(rings) - 1):
        a, b = rings[index], rings[index + 1]
        for step in range(count):
            nxt = (step + 1) % count
            _qface(bm, layer, [a[step], a[nxt], b[nxt], b[step]], region)
    _qface(bm, layer, rings[0], region)
    _qface(bm, layer, list(reversed(rings[-1])), region)


def _arch_point(t, x, half, rise, z_c, y_spring):
    ang = math.pi * (1.0 - t)
    return (x, z_c + math.cos(ang) * half, y_spring + math.sin(ang) * rise)


def build_hearth():
    """East-wall bay as one shaped mesh. The mouth at x 18.2 stays empty of solids.

    Collision is the posts, the lintel and the breast already in valley.ts.
    This node is bay_inn__hearth so the inn tint does not repaint the brick or the crest.
    """
    mat = _hearth_material()
    z_c = 13.0
    x_front = 20.90
    x_back = 21.50
    x_wall = 21.62
    half_i = 0.46
    half_o = 0.64
    half_breast = 0.84
    y_base = GROUND + 0.02
    y_hearth = GROUND + 0.20
    y_spring = GROUND + 0.72
    rise_i = 0.26
    rise_o = 0.40
    y_top = GROUND + 1.40
    z_l = z_c - half_breast
    z_r = z_c + half_breast
    crest_z0, crest_z1 = z_c - 0.25, z_c + 0.25
    crest_y0 = y_top + 0.236
    crest_y1 = crest_y0 + 0.46
    crest_field = (crest_z0, crest_z1, crest_y0, crest_y1)

    def part():
        bm = bmesh.new()
        layer = bm.faces.layers.int.new("region")
        return bm, layer

    brick, brick_layer = part()
    # Hob, the raised sill of the firebox. It stops inside the jambs.
    _extrude(
        brick, brick_layer,
        [
            (x_front, z_c - half_i - 0.02, y_base),
            (x_front, z_c + half_i + 0.02, y_base),
            (x_front, z_c + half_i + 0.02, y_hearth),
            (x_front, z_c - half_i - 0.02, y_hearth),
        ],
        x_back - x_front,
        REG_BRICK,
    )
    # Jambs, splayed so the opening is wider at the room.
    for sign in (-1, 1):
        z_outer = z_l if sign < 0 else z_r
        z_in = z_c + sign * half_i
        z_in_back = z_c + sign * (half_i - 0.05)
        front = [
            (x_front, z_outer, y_base),
            (x_front, z_in, y_base),
            (x_front, z_in, y_spring),
            (x_front, z_outer, y_spring),
        ]
        back = [
            (x_wall, z_outer, y_base),
            (x_wall, z_in_back, y_base),
            (x_wall, z_in_back, y_spring),
            (x_wall, z_outer, y_spring),
        ]
        if sign > 0:
            front.reverse()
            back.reverse()
        _solid(brick, brick_layer, front, back, REG_BRICK)
        # Haunch beside the arch, from the outer arch spring up to the shelf.
        z_arch = z_c + sign * half_o
        _extrude(
            brick, brick_layer,
            [
                (x_front, z_outer, y_spring),
                (x_front, z_arch, y_spring),
                (x_front, z_arch, y_top),
                (x_front, z_outer, y_top),
            ] if sign < 0 else [
                (x_front, z_arch, y_spring),
                (x_front, z_outer, y_spring),
                (x_front, z_outer, y_top),
                (x_front, z_arch, y_top),
            ],
            x_wall - x_front,
            REG_BRICK,
        )
    steps = 12
    for index in range(steps):
        t0 = index / steps
        t1 = (index + 1) / steps
        o0 = _arch_point(t0, x_front, half_o, rise_o, z_c, y_spring)
        o1 = _arch_point(t1, x_front, half_o, rise_o, z_c, y_spring)
        i0 = _arch_point(t0, x_front, half_i, rise_i, z_c, y_spring)
        i1 = _arch_point(t1, x_front, half_i, rise_i, z_c, y_spring)
        # Spandrel above the outer arch.
        _extrude(
            brick, brick_layer,
            [o0, o1, (x_front, o1[1], y_top), (x_front, o0[1], y_top)],
            x_wall - x_front,
            REG_BRICK,
        )
        # Voussoir face, only as deep as the front ring. The vault continues it.
        _extrude(brick, brick_layer, [o0, o1, i1, i0], 0.09, REG_BRICK)
        b0 = _arch_point(t0, x_back, half_i - 0.05, rise_i - 0.04, z_c, y_spring)
        b1 = _arch_point(t1, x_back, half_i - 0.05, rise_i - 0.04, z_c, y_spring)
        f0 = _arch_point(t0, x_front + 0.09, half_i, rise_i, z_c, y_spring)
        f1 = _arch_point(t1, x_front + 0.09, half_i, rise_i, z_c, y_spring)
        # Brick vault. The outer skin is the radial thickness; the inner skin is the soffit.
        radial = 0.07

        def thicken(point, t):
            ang = math.pi * (1.0 - t)
            return (
                point[0],
                point[1] + math.cos(ang) * radial,
                point[2] + math.sin(ang) * radial,
            )

        _solid(
            brick, brick_layer,
            [f0, f1, b1, b0],
            [thicken(f0, t0), thicken(f1, t1), thicken(b1, t1), thicken(b0, t0)],
            REG_BRICK,
        )
    # Fireback, brick, with a soot recess.
    back_half = half_i - 0.05
    _extrude(
        brick, brick_layer,
        [
            (x_back, z_c - back_half, y_hearth),
            (x_back, z_c + back_half, y_hearth),
            (x_back, z_c + back_half, y_spring),
            (x_back, z_c - back_half, y_spring),
        ],
        0.06,
        REG_BRICK,
    )
    for index in range(steps):
        t0 = index / steps
        t1 = (index + 1) / steps
        b0 = _arch_point(t0, x_back, back_half, rise_i - 0.04, z_c, y_spring)
        b1 = _arch_point(t1, x_back, back_half, rise_i - 0.04, z_c, y_spring)
        _extrude(
            brick, brick_layer,
            [b0, b1, (x_back, b1[1], y_spring), (x_back, b0[1], y_spring)],
            0.06,
            REG_BRICK,
        )

    soot, soot_layer = part()
    _extrude(
        soot, soot_layer,
        [
            (x_back - 0.018, z_c - 0.28, y_hearth + 0.04),
            (x_back - 0.018, z_c + 0.28, y_hearth + 0.04),
            (x_back - 0.018, z_c + 0.28, y_spring + 0.08),
            (x_back - 0.018, z_c - 0.28, y_spring + 0.08),
        ],
        0.012,
        REG_SOOT,
    )

    oak, oak_layer = part()
    # Mantel. Outward is into the room. The profile is a cove, an ovolo, a fascia and a shelf.
    mantel = (
        (0.000, 0.000),
        (0.016, 0.000),
        (0.028, 0.014),
        (0.024, 0.036),
        (0.046, 0.058),
        (0.058, 0.086),
        (0.084, 0.108),
        (0.076, 0.128),
        (0.108, 0.146),
        (0.132, 0.176),
        (0.168, 0.198),
        (0.164, 0.222),
        (0.000, 0.222),
    )
    _sweep_profile(
        oak, oak_layer,
        [(x_wall - 0.02, z_l - 0.02), (x_front, z_l - 0.02), (x_front, z_r + 0.02), (x_wall - 0.02, z_r + 0.02)],
        y_top + 0.004,
        mantel,
        REG_OAK,
    )
    # Posts at the mouth, the same centres the solids use, and a lintel across them.
    post_top = GROUND + 2.55
    for pz in (11.85, 14.15):
        radius = 0.125
        rings = []
        for y in (y_base, post_top - 0.10):
            ring = []
            for index in range(8):
                ang = (index + 0.5) * math.tau / 8
                ring.append((18.2 + math.cos(ang) * radius, pz + math.sin(ang) * radius, y))
            rings.append(ring)
        for index in range(8):
            nxt = (index + 1) % 8
            _qface(oak, oak_layer, [rings[0][index], rings[0][nxt], rings[1][nxt], rings[1][index]], REG_OAK)
        _qface(oak, oak_layer, rings[0], REG_OAK)
        _qface(oak, oak_layer, list(reversed(rings[1])), REG_OAK)
        cap_r = 0.155
        cap = []
        for y, rad in ((post_top - 0.10, radius), (post_top - 0.04, cap_r), (post_top, cap_r * 0.92)):
            ring = []
            for index in range(8):
                ang = (index + 0.5) * math.tau / 8
                ring.append((18.2 + math.cos(ang) * rad, pz + math.sin(ang) * rad, y))
            cap.append(ring)
        for step in range(len(cap) - 1):
            for index in range(8):
                nxt = (index + 1) % 8
                _qface(oak, oak_layer, [cap[step][index], cap[step][nxt], cap[step + 1][nxt], cap[step + 1][index]], REG_OAK)
        _qface(oak, oak_layer, list(reversed(cap[-1])), REG_OAK)
    lintel = chamfer_section(0.24, 0.30, 0.028)
    section_beam(oak, (18.2, 11.72, GROUND + 2.70), (18.2, 14.28, GROUND + 2.70), lintel)
    for face in list(oak.faces):
        if face[oak_layer] == 0:
            face[oak_layer] = REG_OAK
    bead = chamfer_section(0.07, 0.055, 0.012)
    section_beam(oak, (18.08, 11.78, GROUND + 2.50), (18.08, 14.22, GROUND + 2.50), bead)
    for face in oak.faces:
        if face[oak_layer] == 0:
            face[oak_layer] = REG_OAK
    # Crest frame. The painted field is its own island so the shield stays put.
    frame = 0.055
    x_crest = 20.85
    z0p, z1p = z_c - 0.33, z_c + 0.33
    y0p, y1p = crest_y0 - 0.02, crest_y1 + 0.02
    borders = (
        [(x_crest, z0p, y0p), (x_crest, z1p, y0p), (x_crest, z1p, y0p + frame), (x_crest, z0p, y0p + frame)],
        [(x_crest, z0p, y1p - frame), (x_crest, z1p, y1p - frame), (x_crest, z1p, y1p), (x_crest, z0p, y1p)],
        [(x_crest, z0p, y0p + frame), (x_crest, z0p + frame, y0p + frame), (x_crest, z0p + frame, y1p - frame), (x_crest, z0p, y1p - frame)],
        [(x_crest, z1p - frame, y0p + frame), (x_crest, z1p, y0p + frame), (x_crest, z1p, y1p - frame), (x_crest, z1p - frame, y1p - frame)],
    )
    for border in borders:
        _extrude(oak, oak_layer, border, 0.10, REG_OAK)
    # Log stacks just outside the posts. The mouth between z 11.99 and 14.01 stays clear.
    def add_log(x0, x1, z, y, radius):
        rings = []
        for x in (x0, x1):
            ring = []
            for index in range(10):
                ang = (index + 0.5) * math.tau / 10
                ring.append((x, z + math.sin(ang) * radius, y + math.cos(ang) * radius))
            rings.append(ring)
        for index in range(10):
            nxt = (index + 1) % 10
            _qface(oak, oak_layer, [rings[0][index], rings[0][nxt], rings[1][nxt], rings[1][index]], REG_OAK)
        _qface(oak, oak_layer, rings[0], REG_END)
        _qface(oak, oak_layer, list(reversed(rings[1])), REG_END)

    for side in (-1, 1):
        base_z = 11.42 if side < 0 else 14.58
        add_log(18.22, 18.82, base_z - 0.09, 2.37 + 0.082, 0.082)
        add_log(18.24, 18.80, base_z + 0.09, 2.37 + 0.082, 0.082)
        add_log(18.28, 18.76, base_z, 2.37 + 0.082 + 0.145, 0.078)

    crest, crest_layer = part()
    _extrude(
        crest, crest_layer,
        [
            (x_crest + 0.016, crest_z0, crest_y0),
            (x_crest + 0.016, crest_z1, crest_y0),
            (x_crest + 0.016, crest_z1, crest_y1),
            (x_crest + 0.016, crest_z0, crest_y1),
        ],
        0.02,
        REG_CREST,
    )

    stone, stone_layer = part()
    # Flags only inside the bay, east of the posts, with a worn top and a bullnose toward the room.
    x0f, x1f = 18.50, x_front - 0.02
    z0f, z1f = 12.08, 13.92
    nx, nz = 8, 6

    def flag_top(x, z):
        u = (x - x0f) / (x1f - x0f)
        v = (z - z0f) / (z1f - z0f)
        dish = math.sin(u * math.pi) * math.sin(v * math.pi) * 0.008
        nose = (1.0 - math.sin(min(1.0, u / 0.07) * math.pi * 0.5)) * 0.04 if u < 0.07 else 0.0
        return 2.405 - dish - nose

    grid = []
    for k in range(nz + 1):
        row = []
        for i in range(nx + 1):
            x = x0f + (x1f - x0f) * i / nx
            z = z0f + (z1f - z0f) * k / nz
            row.append((x, z, flag_top(x, z)))
        grid.append(row)
    for k in range(nz):
        for i in range(nx):
            _qface(stone, stone_layer, [grid[k][i], grid[k][i + 1], grid[k + 1][i + 1], grid[k + 1][i]], REG_STONE)
    skirt = 2.345
    for k in range(nz):
        a, b = grid[k][0], grid[k + 1][0]
        _qface(stone, stone_layer, [a, b, (b[0], b[1], skirt), (a[0], a[1], skirt)], REG_STONE)
    for i in range(nx):
        a, b = grid[0][i], grid[0][i + 1]
        _qface(stone, stone_layer, [(b[0], b[1], skirt), (a[0], a[1], skirt), a, b], REG_STONE)
        a, b = grid[nz][i], grid[nz][i + 1]
        _qface(stone, stone_layer, [a, b, (b[0], b[1], skirt), (a[0], a[1], skirt)], REG_STONE)
    for k in range(nz):
        a, b = grid[k][nx], grid[k + 1][nx]
        _qface(stone, stone_layer, [b, a, (a[0], a[1], skirt), (b[0], b[1], skirt)], REG_STONE)

    # Chimney breast behind the crest, tapering to a cap above the ridge line.
    def pier_ring(y, x_west, x_east, half_z, chamfer):
        hw = (x_east - x_west) * 0.5
        cx = (x_east + x_west) * 0.5
        c = min(chamfer, hw * 0.4, half_z * 0.4)
        section = (
            (-hw + c, -half_z),
            (hw - c, -half_z),
            (hw, -half_z + c),
            (hw, half_z - c),
            (hw - c, half_z),
            (-hw + c, half_z),
            (-hw, half_z - c),
            (-hw, -half_z + c),
        )
        return [(cx + u, z_c + v, y) for u, v in section]

    y_cap = RIDGE + 0.28
    rings = [
        pier_ring(y_top + 0.01, 20.93, 21.68, 0.50, 0.06),
        pier_ring(crest_y1 + 0.08, 21.05, 21.66, 0.46, 0.05),
        pier_ring(y_cap, 21.22, 21.64, 0.36, 0.04),
    ]
    for a, b in zip(rings, rings[1:]):
        for index in range(8):
            nxt = (index + 1) % 8
            _qface(stone, stone_layer, [a[index], a[nxt], b[nxt], b[index]], REG_STONE)
    _qface(stone, stone_layer, list(reversed(rings[0])), REG_STONE)
    cap = pier_ring(y_cap + 0.07, 21.16, 21.70, 0.42, 0.045)
    for index in range(8):
        nxt = (index + 1) % 8
        _qface(stone, stone_layer, [rings[-1][index], rings[-1][nxt], cap[nxt], cap[index]], REG_STONE)
    _qface(stone, stone_layer, cap, REG_STONE)

    iron, iron_layer = part()
    dog = chamfer_section(0.028, 0.028, 0.006)
    for bar in (-0.30, 0.30):
        section_beam(iron, (21.02, z_c + bar, y_hearth + 0.04), (21.38, z_c + bar, y_hearth + 0.04), dog)
        section_beam(iron, (21.08, z_c + bar, y_hearth + 0.04), (21.08, z_c + bar, y_hearth + 0.18), dog)
    for face in iron.faces:
        if face[iron_layer] == 0:
            face[iron_layer] = REG_IRON

    pieces = []
    for bm, layer, name in (
        (brick, brick_layer, "hearth_brick"),
        (soot, soot_layer, "hearth_soot"),
        (oak, oak_layer, "hearth_oak"),
        (crest, crest_layer, "hearth_crest"),
        (stone, stone_layer, "hearth_stone"),
        (iron, iron_layer, "hearth_iron"),
    ):
        ob = _finish_hearth_part(bm, layer, crest_field, mat, name)
        if ob is not None:
            pieces.append(ob)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in pieces:
        ob.select_set(True)
    with bpy.context.temp_override(active_object=pieces[0], selected_editable_objects=pieces, object=pieces[0]):
        bpy.ops.object.join()
    joined = pieces[0]
    joined.name = "bay_inn__hearth"
    joined.data.name = "bay_inn__hearth"
    custom = bool(getattr(joined.data, "has_custom_normals", False))
    print(
        "hearth",
        joined.name,
        "verts",
        len(joined.data.vertices),
        "faces",
        len(joined.data.polygons),
        "normals",
        custom,
    )
    if bpy.context.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    return joined


def foundation(stone, timber):
    """A base course outside the boards. The walking surface stays the floor at 2.37."""
    top = 2.36
    height = 0.18
    cy = top - height / 2
    skirt = 0.22
    west0, west1 = 13 - DOOR_HALF, 13 + DOOR_HALF
    east0, east1 = YARD_DOOR - DOOR_HALF, YARD_DOOR + DOOR_HALF

    def course(x0, x1, z0, z1):
        if x1 - x0 < 0.05 or z1 - z0 < 0.05:
            return
        game_box(stone, (x0 + x1) / 2, (z0 + z1) / 2, cy, x1 - x0, z1 - z0, height)

    course(X0 - skirt, WEST - 0.01, Z0 - skirt, west0)
    course(X0 - skirt, WEST - 0.01, west1, Z1 + skirt)
    course(EAST + 0.01, X1 + skirt, Z0 - skirt, east0)
    course(EAST + 0.01, X1 + skirt, east1, Z1 + skirt)
    course(WEST, EAST, Z0 - skirt, NORTH - 0.01)
    course(WEST, EAST, SOUTH + 0.01, Z1 + skirt)
    game_box(timber, (X0 - 0.28 + WEST) / 2, 13, WALK - 0.03, WEST - (X0 - 0.28), DOOR_HALF * 2, 0.06)
    game_box(timber, (EAST + X1 + 0.28) / 2, YARD_DOOR, WALK - 0.03, (X1 + 0.28) - EAST, DOOR_HALF * 2, 0.06)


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


def _clip_poly(poly, z0, z1, y0, y1):
    def lerp(a, b, t):
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

    def clip_edge(pts, inside, cross):
        if not pts:
            return []
        out = []
        prev = pts[-1]
        prev_in = inside(prev)
        for cur in pts:
            cur_in = inside(cur)
            if cur_in:
                if not prev_in:
                    out.append(cross(prev, cur))
                out.append(cur)
            elif prev_in:
                out.append(cross(prev, cur))
            prev, prev_in = cur, cur_in
        return out

    def edge(a, b, value, index):
        den = b[index] - a[index]
        t = 0.0 if abs(den) < 1e-9 else (value - a[index]) / den
        return lerp(a, b, max(0.0, min(1.0, t)))

    pts = poly
    pts = clip_edge(pts, lambda p: p[0] >= z0 - 1e-6, lambda a, b: edge(a, b, z0, 0))
    pts = clip_edge(pts, lambda p: p[0] <= z1 + 1e-6, lambda a, b: edge(a, b, z1, 0))
    pts = clip_edge(pts, lambda p: p[1] >= y0 - 1e-6, lambda a, b: edge(a, b, y0, 1))
    pts = clip_edge(pts, lambda p: p[1] <= y1 + 1e-6, lambda a, b: edge(a, b, y1, 1))
    return pts


def _poly_area(pts):
    area = 0.0
    for index in range(len(pts)):
        z0, y0 = pts[index]
        z1, y1 = pts[(index + 1) % len(pts)]
        area += z0 * y1 - z1 * y0
    return abs(area) * 0.5


def _shrink(pts, amount):
    if len(pts) < 3:
        return pts
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    out = []
    for z, y in pts:
        dz, dy = z - cx, y - cy
        dist = math.hypot(dz, dy)
        if dist < 1e-6:
            continue
        scale = max(0.0, dist - amount) / dist
        out.append((cx + dz * scale, cy + dy * scale))
    return out


def _pane(bm, x, pts):
    if len(pts) < 3:
        return
    orders = []
    if len(pts) == 3:
        orders = [pts, list(reversed(pts))]
    else:
        for index in range(1, len(pts) - 1):
            orders.append((pts[0], pts[index], pts[index + 1]))
            orders.append((pts[index + 1], pts[index], pts[0]))
    for order in orders:
        try:
            bm.faces.new([bm.verts.new((x, -z, y)) for z, y in order])
        except ValueError:
            pass


def _clip_segment(width, height, hw, hh, k, family):
    hits = []
    for z in (0.0, width):
        y = hh * (z / hw - k) if family == "A" else hh * (k - z / hw)
        if -1e-5 <= y <= height + 1e-5:
            hits.append((z, min(height, max(0.0, y))))
    for y in (0.0, height):
        z = hw * (k + y / hh) if family == "A" else hw * (k - y / hh)
        if -1e-5 <= z <= width + 1e-5:
            hits.append((min(width, max(0.0, z)), y))
    unique = []
    for hit in hits:
        if all(math.hypot(hit[0] - other[0], hit[1] - other[1]) > 0.01 for other in unique):
            unique.append(hit)
    if len(unique) < 2:
        return None
    unique.sort()
    return unique[0], unique[-1]


def _outside_circle(p, q, center, radius):
    """Parts of segment pq that stay outside the circle."""
    cx, cy = center
    dx, dy = q[0] - p[0], q[1] - p[1]
    fx, fy = p[0] - cx, p[1] - cy
    a = dx * dx + dy * dy
    if a < 1e-8:
        return []
    b = 2 * (fx * dx + fy * fy)
    c = fx * fx + fy * fy - radius * radius
    disc = b * b - 4 * a * c
    if disc <= 0:
        if c > 0:
            return [(p, q)]
        return []
    root = math.sqrt(disc)
    t0 = max(0.0, min(1.0, (-b - root) / (2 * a)))
    t1 = max(0.0, min(1.0, (-b + root) / (2 * a)))
    if t0 > t1:
        t0, t1 = t1, t0

    def at(t):
        return (p[0] + dx * t, p[1] + dy * t)

    parts = []
    if t0 > 0.02:
        parts.append((p, at(t0)))
    if t1 < 0.98:
        parts.append((at(t1), q))
    if not parts and c > 0:
        parts.append((p, q))
    return [(a, b) for a, b in parts if math.hypot(b[0] - a[0], b[1] - a[1]) > 0.025]


def _sill_section():
    """Room nosing is -u. section_beam maps +u toward the street on a +z sweep."""
    return (
        (0.11, 0.040),
        (0.02, 0.040),
        (-0.04, 0.024),
        (-0.10, 0.004),
        (-0.06, -0.020),
        (0.04, -0.028),
        (0.11, -0.008),
    )


def _came():
    w, d = 0.007, 0.009
    return ((-w, d), (w, d), (w, -d), (-w, -d))


QUARRY_COLORS = (
    ("amber", (0.58, 0.40, 0.18)),
    ("honey", (0.52, 0.34, 0.16)),
    ("straw", (0.64, 0.46, 0.22)),
    ("wine", (0.40, 0.18, 0.14)),
)


def gallery_dress(timber, iron):
    """Stained-glass lights on the gallery street wall, and two rugs over the void rail."""
    meshes = {name: bmesh.new() for name, _color in QUARRY_COLORS}
    x = GALLERY_GLASS_X
    z0, z1 = GALLERY_GLASS_Z0, GALLERY_GLASS_Z1
    y0, y1 = GALLERY_GLASS_Y0, GALLERY_GLASS_Y1
    # A timber reveal on the street face, so the glass sits in a hole instead of on the wall.
    face = 8.02
    game_box(timber, face, (z0 + z1) / 2, y0 - 0.05, 0.12, z1 - z0 + 0.16, 0.1)
    game_box(timber, face, (z0 + z1) / 2, y1 + 0.05, 0.12, z1 - z0 + 0.16, 0.1)
    game_box(timber, face, z0 - 0.05, (y0 + y1) / 2, 0.12, 0.1, y1 - y0)
    game_box(timber, face, z1 + 0.05, (y0 + y1) / 2, 0.12, 0.1, y1 - y0)
    count = 8
    mullion = 0.07
    light_w = (z1 - z0 - mullion * (count - 1)) / count
    post = chamfer_section(0.066, 0.16, 0.014)
    for index in range(count + 1):
        z = z0 + index * (light_w + mullion)
        if index == count:
            z = z1
        section_beam(timber, (x, z, y0 + 0.02), (x, z, y1 - 0.02), post)
    section_beam(timber, (x, z0, y0), (x, z1, y0), _sill_section())
    section_beam(timber, (x, z0, y1), (x, z1, y1), _sill_section())
    came = _came()
    roundels = {2, 5}

    field = ("amber", "honey", "straw")

    def color_of(key):
        return meshes[field[key % 3]]

    for light in range(count):
        z_mull = z0 + light * (light_w + mullion)
        z_next = z1 if light == count - 1 else z0 + (light + 1) * (light_w + mullion)
        za, zb = z_mull + 0.02, z_next - 0.02
        ya, yb = y0 + 0.07, y1 - 0.06
        width, height = zb - za, yb - ya
        cols, rows = 2, 5
        hw, hh = width / cols, height / rows
        center = (width * 0.5, height * 0.52)
        roundel = light in roundels
        radius = 0.26 if roundel else 0.0

        def world(p):
            return (za + p[0], ya + p[1])

        k0 = math.floor(-height / hh) - 1
        k1 = math.ceil(width / hw) + 1
        m1 = math.ceil(width / hw + height / hh) + 1
        for family, start, stop in (("A", k0, k1), ("B", k0, m1)):
            for key in range(start, stop + 1):
                seg = _clip_segment(width, height, hw, hh, key, family)
                if seg is None:
                    continue
                parts = _outside_circle(seg[0], seg[1], center, radius) if roundel else [seg]
                for a, b in parts:
                    wa, wb = world(a), world(b)
                    section_beam(iron, (x, wa[0], wa[1]), (x, wb[0], wb[1]), came)
        for k in range(k0, k1 + 1):
            for m in range(k0, m1 + 1):
                quad = []
                for dk, dm in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    kk, mm = k + dk, m + dm
                    quad.append((hw * (kk + mm) / 2, hh * (mm - kk) / 2))
                clipped = _clip_poly(quad, 0.0, width, 0.0, height)
                if _poly_area(clipped) < 0.0035:
                    continue
                cz = sum(p[0] for p in clipped) / len(clipped)
                cy = sum(p[1] for p in clipped) / len(clipped)
                if roundel and math.hypot(cz - center[0], cy - center[1]) < radius - 0.01:
                    continue
                shrunk = _shrink(clipped, 0.008)
                if _poly_area(shrunk) < 0.002:
                    continue
                _pane(color_of(k * 3 + m * 2 + light), x, [world(p) for p in shrunk])
        if not roundel:
            continue
        _roundel(meshes, iron, x, za + center[0], ya + center[1], came)

    extras = []
    for name, color in QUARRY_COLORS:
        bm = meshes[name]
        if not bm.faces:
            bm.free()
            continue
        mat = new_mat(f"bay_quarry_{name}", color, 0.2, 0.0, 0.38, 0.72)
        if hasattr(mat, "use_backface_culling"):
            mat.use_backface_culling = False
        extras.append(mesh_of(f"bay_inn__quarry_{name}", bm, mat, grain=0))
    extras.extend(_gallery_rugs())
    return extras


def _roundel(meshes, iron, x, zc, yc, came):
    """A butterbeer mug in a ring of quarries. Geometry, not a pasted picture."""

    def disc(name, radius, z_shift, y_shift, scale_z, scale_y, nx, lift):
        pts = []
        for index in range(nx):
            ang = index * math.tau / nx
            pts.append((zc + z_shift + math.cos(ang) * radius * scale_z, yc + y_shift + math.sin(ang) * radius * scale_y))
        _pane(meshes[name], x + lift, pts)

    def ring(r0, r1, nx, names):
        for index in range(nx):
            a0 = index * math.tau / nx
            a1 = (index + 1) * math.tau / nx
            pts = []
            for radius, ang in ((r0, a0), (r0, a1), (r1, a1), (r1, a0)):
                pts.append((zc + math.cos(ang) * radius, yc + math.sin(ang) * radius))
            _pane(meshes[names[index % len(names)]], x, pts)

    disc("wine", 0.172, 0.0, 0.0, 1.0, 1.0, 14, 0.0)
    ring(0.176, 0.255, 16, ("wine", "straw"))
    body = [(-0.078, 0.072), (-0.084, 0.012), (-0.078, -0.034)]
    for index in range(1, 8):
        ang = math.pi + index * math.pi / 8
        body.append((math.cos(ang) * 0.078, -0.034 + math.sin(ang) * 0.062))
    body.extend(((0.078, -0.034), (0.084, 0.012), (0.078, 0.072)))
    _pane(meshes["amber"], x + 0.004, [(zc + dz, yc + dy) for dz, dy in body])
    _pane(meshes["straw"], x + 0.006, [
        (zc - 0.080, yc + 0.052),
        (zc + 0.080, yc + 0.052),
        (zc + 0.082, yc + 0.078),
        (zc - 0.082, yc + 0.078),
    ])
    disc("honey", 0.100, 0.0, 0.100, 1.05, 0.40, 12, 0.008)
    handle = []
    for index in range(7):
        ang = -1.15 + index * 2.3 / 6
        handle.append((0.070 + (math.cos(ang) - 0.41) * 0.11, math.sin(ang) * 0.068))
    for a, b in zip(handle, handle[1:]):
        section_beam(iron, (x + 0.006, zc + a[0], yc + a[1]), (x + 0.006, zc + b[0], yc + b[1]), came)
    for step in range(18):
        a0 = step * math.tau / 18
        a1 = (step + 1) * math.tau / 18
        section_beam(
            iron,
            (x, zc + math.cos(a0) * 0.255, yc + math.sin(a0) * 0.255),
            (x, zc + math.cos(a1) * 0.255, yc + math.sin(a1) * 0.255),
            came,
        )


def _rug_prism(bm, corners, thick=0.014):
    def blender(p):
        return mathutils.Vector((p[0], -p[1], p[2]))

    va, vb, vc, vd = (blender(p) for p in corners)
    normal = (vb - va).cross(vd - va)
    if normal.length < 1e-8:
        return
    normal.normalize()
    normal *= thick
    front = [bm.verts.new(p) for p in (va, vb, vc, vd)]
    back = [bm.verts.new(p - normal) for p in (va, vb, vc, vd)]
    try:
        bm.faces.new(front)
        bm.faces.new(tuple(reversed(back)))
        for index in range(4):
            nxt = (index + 1) % 4
            bm.faces.new((front[index], back[index], back[nxt], front[nxt]))
    except ValueError:
        pass


def _gallery_rugs():
    """Two cloths over the gallery's west void rail, the long tail hanging into the taproom."""
    field_mats = {
        "crimson": new_mat("bay_rug_crimson", (0.50, 0.12, 0.10), 0.86),
        "moss": new_mat("bay_rug_moss", (0.22, 0.34, 0.22), 0.88),
    }
    border_mats = {
        "crimson": new_mat("bay_rug_gold", (0.62, 0.46, 0.16), 0.8),
        "moss": new_mat("bay_rug_cream", (0.76, 0.68, 0.48), 0.84),
    }
    fields = {name: bmesh.new() for name in field_mats}
    borders = {name: bmesh.new() for name in border_mats}
    rail_x = 12.2
    rail_top = LOFT + 0.93
    # across is +x, into the void. Keys are (across, dy).
    keys = (
        (-0.46, -0.90),
        (-0.24, -0.86),
        (-0.10, -0.32),
        (-0.03, -0.04),
        (0.00, 0.04),
        (0.06, 0.01),
        (0.10, -0.28),
        (0.14, -0.70),
        (0.11, -1.05),
        (0.18, -1.32),
    )

    def sample(v, hang):
        scaled = [(across, dy * hang) for across, dy in keys]
        pos = v * (len(scaled) - 1)
        index = min(int(pos), len(scaled) - 2)
        t = pos - index
        a, b = scaled[index], scaled[index + 1]
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

    def lay(name, z0, z1, hang):
        along = 12
        drop = 18
        grid = []
        for i in range(along):
            u = i / (along - 1)
            z = z0 + (z1 - z0) * u
            row = []
            for j in range(drop):
                v = j / (drop - 1)
                across, dy = sample(v, hang)
                sway = math.sin(u * math.pi) * (0.02 + 0.05 * v)
                fold = math.sin((u * 2 + v) * math.pi) * 0.018 * math.sin(v * math.pi)
                row.append((rail_x + across + sway, z + fold, rail_top + dy))
            grid.append(row)
        for i in range(along - 1):
            for j in range(drop - 1):
                corners = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
                edge = i == 0 or i == along - 2 or j >= drop - 3
                _rug_prism(borders[name] if edge else fields[name], corners)
        hem = grid[0][-1][2]
        for i in range(1, along - 1, 2):
            x, z, y = grid[i][-1]
            lathe(borders[name], x, z, _stations(y - 0.09, hem, (
                (0.00, 0.012),
                (0.35, 0.016),
                (0.7, 0.010),
                (1.00, 0.004),
            )))

    lay("crimson", 12.55, 13.45, 1.0)
    lay("moss", 14.05, 14.85, 1.08)
    extras = []
    for name in field_mats:
        if fields[name].faces:
            extras.append(mesh_of(f"bay_inn__rug_{name}", fields[name], field_mats[name], grain=0.05, seed=21))
        else:
            fields[name].free()
        if borders[name].faces:
            extras.append(mesh_of(f"bay_inn__rug_{name}_edge", borders[name], border_mats[name], grain=0.04, seed=22))
        else:
            borders[name].free()
    return extras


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
    void_rails(timber)
    stairs(timber)
    roof(roof_bm, timber)
    foundation(stone, timber)
    hearth = build_hearth()
    windows(timber, glass, iron)
    doors(timber, iron)
    flame = bmesh.new()
    oriel_glass = entrance(timber, roof_bm, brass, iron, plaster, glass, stone, flame)
    teal = bmesh.new()
    # One continuous coat on each public wall, above the chair rail. Paint, not a stack of slabs.
    def coat(x, z, y, sx, sz, sy):
        game_box(teal, x, z, y, sx, sz, sy)

    y_paint = GROUND + 2.15
    h_paint = 2.4
    coat(15.0, SOUTH - 0.012, y_paint, 12.2, 0.012, h_paint)
    coat(EAST - 0.012, 10.3, y_paint, 0.012, 2.4, h_paint)
    coat(EAST - 0.012, 16.8, y_paint, 0.012, 4.6, h_paint)
    coat(WEST + 0.012, 10.2, y_paint, 0.012, 2.2, h_paint)
    coat(WEST + 0.012, 16.6, y_paint, 0.012, 5.2, h_paint)
    extras = gallery_dress(timber, iron)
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
        hearth,
    ]
    if teal.faces:
        parts.append(mesh_of("bay_inn__teal", teal, plaster_m, grain=0.02, seed=12))
    else:
        teal.free()
    if oriel_glass.faces:
        oriel_mat = new_mat("bay_oriel_glass", (0.42, 0.30, 0.16), 0.18, 0.0, 0.06, 0.88)
        parts.append(mesh_of("bay_inn__oriel", oriel_glass, oriel_mat, grain=0))
    else:
        oriel_glass.free()
    parts.extend(extras)
    if flame.faces:
        parts.append(mesh_of("bay_inn__flame", flame, bpy.data.materials["bay_flame"], grain=0.0, seed=13))
    else:
        flame.free()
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
    render_still("shell-stair", mathutils.Vector((14.2, -12.2, 4.4)), (10.1, -8.4, 5.4), 28)
    render_still("shell-hearth", mathutils.Vector((15.2, -13.0, 3.4)), (20.8, -13.0, 3.3), 32)
    render_still("shell-door", mathutils.Vector((2.4, -16.5, 2.6)), (8.1, -13.0, 4.2), 32)
    bpy.data.objects.remove(fill_obj, do_unlink=True)
    for obj in bpy.data.objects:
        obj.hide_render = False
    write_center(parts)
    keep("bay_inn", parts, "architecture")
    chandelier()
