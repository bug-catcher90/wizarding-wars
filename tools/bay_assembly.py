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


def wall_along_z(plaster, timber, x, z0, z1, y0, y1, holes):
    for a0, a1, b0, b1 in cut_rects((z0, z1, y0, y1), holes):
        inset0, inset1 = a0 + 0.04, a1 - 0.04
        if inset1 - inset0 > 0.05:
            game_box(plaster, x, (inset0 + inset1) / 2, (b0 + b1) / 2, THICK, inset1 - inset0, b1 - b0)
    posts = {z0, z1}
    for a0, a1, _b0, _b1 in holes:
        posts.add(a0)
        posts.add(a1)
    for z in posts:
        if z0 - 0.02 <= z <= z1 + 0.02:
            game_box(timber, x, z, (y0 + y1) / 2, THICK, 0.12, y1 - y0)


def wall_along_x(plaster, timber, z, x0, x1, y0, y1, holes):
    for a0, a1, b0, b1 in cut_rects((x0, x1, y0, y1), holes):
        inset0, inset1 = a0 + 0.04, a1 - 0.04
        if inset1 - inset0 > 0.05:
            game_box(plaster, (inset0 + inset1) / 2, z, (b0 + b1) / 2, inset1 - inset0, THICK, b1 - b0)
    posts = {x0, x1}
    for a0, a1, _b0, _b1 in holes:
        posts.add(a0)
        posts.add(a1)
    for x in posts:
        if x0 - 0.02 <= x <= x1 + 0.02:
            game_box(timber, x, z, (y0 + y1) / 2, 0.12, THICK, y1 - y0)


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


def stairs(timber):
    """Boards whose tops are the dogleg solids. dir is -1, the east-wall well."""
    mouth = WELL_Z1
    direction = -1
    mid_x = (WELL_X0 + WELL_X1) / 2
    skirt = INSET - THICK
    wall_inner_x = WELL_X1 + skirt
    wall_inner_z = WELL_Z0 - skirt
    lower_inner = mid_x + 0.04
    upper_inner = mid_x - 0.04
    open_x = WELL_X1
    land_near = mouth + direction * COUNT * GOING
    land_top = GROUND + COUNT * RISE

    def tread(x0, x1, z0, z1, top):
        xa, xb = min(x0, x1), max(x0, x1)
        za, zb = min(z0, z1), max(z0, z1)
        if xb - xa < 0.05 or zb - za < 0.05:
            return
        game_box(timber, (xa + xb) / 2, (za + zb) / 2, top - 0.03, xb - xa, zb - za, 0.06)

    for i in range(COUNT):
        top = GROUND + (i + 1) * RISE
        z0 = mouth + direction * i * GOING
        z1 = mouth + direction * (i + 1) * GOING
        z_back = z0 - direction * (0.16 if i == 0 else 0.03)
        z_front = z1 + direction * 0.03
        tread(lower_inner, wall_inner_x, z_back, z_front, top)
    land_a = land_near - direction * 0.04
    tread(open_x, wall_inner_x, land_a, wall_inner_z, land_top)
    for i in range(COUNT):
        top = GROUND + (COUNT + 1 + i) * RISE
        z0 = land_near - direction * i * GOING
        z1 = land_near - direction * (i + 1) * GOING
        z_back = z0 + direction * 0.03
        z_front = z1 - direction * 0.03
        outer = open_x - 0.28 if i >= COUNT - 4 else open_x
        tread(upper_inner, outer, z_back, z_front, top)
    # Rail on the open side of the lower flight, and the loft mouth.
    game_box(timber, lower_inner, (mouth + land_near) / 2, (GROUND + land_top) / 2 + 0.45, 0.06, abs(mouth - land_near), 0.08)
    game_box(timber, (WELL_X0 + open_x) / 2, WELL_Z1, LOFT + 0.5, open_x - WELL_X0, 0.06, 0.08)
    for x, z in ((lower_inner, mouth), (lower_inner, land_near), (WELL_X0, WELL_Z1), (open_x, WELL_Z1)):
        game_box(timber, x, z, LOFT * 0.5 + GROUND * 0.15, 0.08, 0.08, 1.05)


def floors(timber):
    def boards(x0, x1, z0, z1, top):
        z = z0
        band = 0.42
        while z < z1 - 0.02:
            depth = min(band, z1 - z)
            game_box(timber, (x0 + x1) / 2, z + depth / 2, top - 0.04, x1 - x0, depth, 0.08)
            z += depth

    boards(WEST, EAST, NORTH, SOUTH, GROUND + 0.02)
    # Loft stops at the stair well. The well is the hole dogleg() returns.
    boards(WEST, EAST, 10.75, SOUTH, LOFT)
    boards(WEST, 18.55, NORTH, 10.75, LOFT)


def roof(slate, timber, stone):
    ridge = 11.75
    eave_y = 8.42
    west_x, east_x = 7.55, 22.5
    z0, z1 = 5.55, 20.55

    def quad(bm, pts):
        bm.faces.new([bm.verts.new((x, -z, y)) for x, z, y in pts])

    quad(slate, [(15, z0, ridge), (15, z1, ridge), (west_x, z1, eave_y), (west_x, z0, eave_y)])
    quad(slate, [(15, z0, ridge), (east_x, z0, eave_y), (east_x, z1, eave_y), (15, z1, ridge)])
    game_box(timber, 15, (z0 + z1) / 2, ridge + 0.04, 0.16, z1 - z0, 0.08)
    game_box(stone, 15, 20.25, 10.15, 0.7, 0.55, 3.1)


def shell_walls(plaster, timber):
    win = lambda centers, floor: [
        (at - 1.0, at + 1.0, GROUND + floor * STOREY + 1.25, GROUND + floor * STOREY + 2.35) for at in centers
    ]
    for floor in (0, 1):
        y0 = GROUND + floor * STOREY
        y1 = y0 + STOREY
        west_holes = win((8, 17), floor)
        east_holes = []
        if floor == 0:
            west_holes.append((12.0, 14.0, y0, y0 + 2.2))
            east_holes.append((12.0, 14.0, y0, y0 + 2.2))
            east_holes.append((14.35, 15.65, y0 + 1.0, y0 + 1.85))
        wall_along_z(plaster, timber, X0 + THICK / 2, Z0, Z1, y0, y1, west_holes)
        wall_along_z(plaster, timber, X1 - THICK / 2, Z0, Z1, y0, y1, east_holes)
        wall_along_x(plaster, timber, Z0 + THICK / 2, X0, X1, y0, y1, win((12, 18), floor))
        wall_along_x(plaster, timber, Z1 - THICK / 2, X0, X1, y0, y1, win((12, 18), floor))
    # Kitchen, gallery, bedroom pier. Openings match the solids in furnishInn.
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
            (15.12, 16.28, GROUND, GROUND + 2.32),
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
        [(10.55, 11.73, LOFT, LOFT + 2.32), (16.52, 17.7, LOFT, LOFT + 2.32)],
    )
    wall_along_z(plaster, timber, PIER_X, GALLERY_Z + 0.2, SOUTH, LOFT, WALL_TOP, [])
    game_box(plaster, PIER_X, SOUTH - 0.12, (LOFT + WALL_TOP) / 2, 0.36, 0.28, WALL_TOP - LOFT)


def foundation(stone):
    game_box(stone, (X0 + X1) / 2, (Z0 + Z1) / 2, GROUND - 0.22, (X1 - X0) + 0.3, (Z1 - Z0) + 0.3, 0.48)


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
    plaster = bmesh.new()
    timber = bmesh.new()
    stone = bmesh.new()
    roof_bm = bmesh.new()
    glass = bmesh.new()
    iron = bmesh.new()
    shell_walls(plaster, timber)
    floors(timber)
    stairs(timber)
    roof(roof_bm, timber, stone)
    foundation(stone)
    windows(timber, glass, iron)
    doors(timber, iron)
    parts = [
        mesh_of("bay_inn__plaster", plaster, plaster_m, grain=0.04, seed=1),
        mesh_of("bay_inn__timber", timber, timber_m, grain=0.06, seed=2),
        mesh_of("bay_inn__stone", stone, stone_m, grain=0.04, seed=3),
        mesh_of("bay_inn__slate", roof_bm, slate, grain=0.03, seed=4),
        mesh_of("bay_inn__glass", glass, bpy.data.materials["bay_glass"], grain=0),
        mesh_of("bay_inn__iron", iron, bpy.data.materials["bay_iron"], grain=0.02, seed=5),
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
    bpy.data.objects.remove(fill_obj, do_unlink=True)
    for obj in bpy.data.objects:
        obj.hide_render = False
    write_center(parts)
    keep("bay_inn", parts, "architecture")
