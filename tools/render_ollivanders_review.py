"""Review stills for the eight Ollivanders corrections.

Loads the saved blend and only moves cameras and casement pivots.
Does not save the blend, so the export stays with the leaves closed.

  blender -b tools/sources/bellhollow-ollivanders.blend --python tools/render_ollivanders_review.py

OLLI_ENGINE=BLENDER_EEVEE_NEXT  fast placement check
OLLI_REVIEW=east,lettering       optional comma-separated shot filter
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "docs", "bellhollow", "ollivanders", "stills", "review")


def _world_bounds(obs):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for ob in obs:
        for corner in ob.bound_box:
            world = ob.matrix_world @ Vector(corner)
            mn = Vector((min(mn[i], world[i]) for i in range(3)))
            mx = Vector((max(mx[i], world[i]) for i in range(3)))
    return mn, mx


def _vert_bounds(ob, pred):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    hit = 0
    for vert in ob.data.vertices:
        world = ob.matrix_world @ vert.co
        if not pred(world):
            continue
        hit += 1
        mn = Vector((min(mn[i], world[i]) for i in range(3)))
        mx = Vector((max(mx[i], world[i]) for i in range(3)))
    if hit == 0:
        return None
    return mn, mx, hit


def _cam(name, loc, target, lens=50, ortho=None, clip=None):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.02
    data.clip_end = 400.0
    if ortho is not None:
        data.type = "ORTHO"
        data.ortho_scale = ortho
    if clip is not None:
        data.clip_start, data.clip_end = clip
    cam = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


def _fit_distance(width, height, lens, margin):
    scene = bpy.context.scene
    sensor_w = 36.0
    sensor_h = 36.0 * (scene.render.resolution_y / scene.render.resolution_x)
    return max(width * margin * lens / sensor_w, height * margin * lens / sensor_h)


def _pivots():
    found = [ob for ob in bpy.data.objects if ob.name.startswith("olli_pivot_")]
    found.sort(key=lambda ob: ob.name)
    return found


def _set_open(radians):
    for ob in _pivots():
        sign = float(ob.get("open_sign", 1.0))
        base = float(ob.get("review_yaw", ob.rotation_euler.z))
        ob["review_yaw"] = base
        ob.rotation_euler.z = base + sign * radians
    bpy.context.view_layer.update()


def _area(name, loc, target, energy, size, color):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = energy
    light.size = size
    light.color = color
    ob = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    aim = Vector(target) - Vector(loc)
    ob.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()


def main():
    meshes = [
        ob
        for ob in bpy.data.objects
        if ob.type == "MESH" and len(ob.data.vertices) > 0 and "cut" not in ob.name.lower()
    ]
    by_name = {ob.name: ob for ob in meshes}
    timber = by_name["bay_ollivanders__timber"]
    glass = by_name["bay_ollivanders__glass"]
    slate = by_name["bay_ollivanders__slate"]
    gold = by_name["bay_ollivanders__gold"]
    plaster = by_name["bay_ollivanders__plaster"]

    mn, mx = _world_bounds(meshes)
    center = (mn + mx) * 0.5
    size = mx - mn
    print(
        "bounds",
        tuple(round(v, 3) for v in mn),
        tuple(round(v, 3) for v in mx),
        "pivots",
        len(_pivots()),
        flush=True,
    )

    scene = bpy.context.scene
    engine = os.environ.get("OLLI_ENGINE", "CYCLES")
    scene.render.engine = engine
    if engine == "CYCLES":
        scene.cycles.samples = int(os.environ.get("OLLI_SAMPLES", "28"))
        scene.cycles.use_denoising = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 960
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    _area("review_fill_north", (center.x, mx.y + 8.0, center.z + 2.0), center, 220, 14, (0.78, 0.84, 1.0))
    _area("review_fill_west", (mn.x - 8.0, center.y, center.z + 1.5), center, 130, 12, (0.92, 0.86, 0.76))

    lens = 32
    margin = 1.18
    d_x = _fit_distance(size.y, size.z, lens, margin)
    d_y = _fit_distance(size.x, size.z, lens, margin)
    d_z = _fit_distance(size.x, size.y, lens, 1.22)
    radius = size.length * 0.5
    sensor_h = 36.0 * (scene.render.resolution_y / scene.render.resolution_x)
    half = min(math.atan((36.0 / 2.0) / lens), math.atan((sensor_h / 2.0) / lens))
    corner_dist = (radius / math.sin(half)) * 1.08
    look = Vector((center.x, center.y, center.z - size.z * 0.04))
    elev = math.radians(26)

    shots = []

    def add(name, loc, target, lens_mm=50, ortho=None, clip=None):
        shots.append((name, Vector(loc), Vector(target), lens_mm, ortho, clip))

    add("east", (mx.x + d_x, center.y, look.z), look, 32)
    add("west", (mn.x - d_x, center.y, look.z), look, 32)
    add("south", (center.x, mn.y - d_y, look.z), look, 32)
    add("north", (center.x, mx.y + d_y, look.z), look, 32)
    add(
        "top",
        (center.x + size.x * 0.05, center.y - size.y * 0.08, mx.z + d_z),
        (center.x, center.y, mx.z - size.z * 0.35),
        32,
    )
    horiz = Vector((1.0, -1.0, 0.0)).normalized()
    offset = Vector((horiz.x * math.cos(elev), horiz.y * math.cos(elev), math.sin(elev)))
    add("corner-se", center + offset * corner_dist, look, 32)

    # South W braces sit on the southern middle storey.
    braces = _vert_bounds(
        timber,
        lambda p: -4.3 < p.y < -2.6 and 0.05 < p.z < 2.45 and p.x < 3.4,
    )
    if braces:
        bmn, bmx, nhit = braces
        print("braces", nhit, tuple(round(v, 2) for v in bmn), tuple(round(v, 2) for v in bmx), flush=True)
        mid = (bmn + bmx) * 0.5
        add("brace-edge", (mid.x, bmn.y - 0.55, mid.z), (mid.x, bmx.y + 0.05, mid.z), 85)
        add(
            "brace-se",
            (bmx.x + 1.15, bmn.y - 1.35, mid.z + 0.15),
            (bmx.x - 0.35, mid.y + 0.15, mid.z),
            48,
        )
        add(
            "brace-joint",
            (mid.x + 0.15, bmn.y - 0.85, bmx.z + 0.05),
            (mid.x, mid.y + 0.05, bmx.z - 0.12),
            70,
        )

    # Curved bands and the ground-floor bay, southeast.
    bands = _vert_bounds(timber, lambda p: p.x > 3.2 and p.y < -1.6 and p.z < 0.2)
    if bands:
        cmn, cmx, nhit = bands
        print("bands", nhit, tuple(round(v, 2) for v in cmn), tuple(round(v, 2) for v in cmx), flush=True)
        mid = (cmn + cmx) * 0.5
        add("bands", (cmx.x + 1.5, cmn.y - 1.6, mid.z), mid, 55)
        slab_z = (cmn.z + cmx.z) * 0.5
        cam_z = slab_z + 6.0
        add(
            "bay-section",
            (mid.x, mid.y, cam_z),
            (mid.x, mid.y, slab_z),
            50,
            ortho=3.4,
            clip=(5.55, 6.45),
        )

    gmn, gmx = _world_bounds([gold])
    print("gold", tuple(round(v, 3) for v in gmn), tuple(round(v, 3) for v in gmx), flush=True)
    gmid = (gmn + gmx) * 0.5
    add("lettering", (gmx.x + 2.4, gmid.y, gmid.z), gmid, 58)
    add(
        "ne-joint",
        (gmx.x + 1.3, gmx.y + 1.15, gmid.z + 0.35),
        (gmn.x + 0.05, gmx.y - 0.08, gmid.z),
        48,
    )

    # East and west gables: plaster high on each end.
    for side, name in ((1, "gable-e"), (-1, "gable-w")):
        face = mx.x - 0.4 if side > 0 else mn.x + 0.4
        found = _vert_bounds(
            plaster,
            lambda p, face=face, side=side: (p.x - face) * side > -0.8 and p.z > 2.2 and abs(p.y) < 4.2,
        )
        if not found:
            continue
        pmn, pmx, nhit = found
        print(name, nhit, tuple(round(v, 2) for v in pmn), tuple(round(v, 2) for v in pmx), flush=True)
        pmid = (pmn + pmx) * 0.5
        add(name, (pmid.x + side * 3.4, pmid.y, pmid.z), pmid, 42)

    # North eave from above the north slope.
    roof = _vert_bounds(slate, lambda p: p.y > center.y and p.z > center.z)
    if roof:
        rmn, rmx, nhit = roof
        print("north-roof", nhit, tuple(round(v, 2) for v in rmn), tuple(round(v, 2) for v in rmx), flush=True)
        mid = (rmn + rmx) * 0.5
        add(
            "roof-north",
            (mid.x, rmx.y + 2.2, rmx.z + 1.1),
            (mid.x, mid.y, mid.z - 0.4),
            38,
        )

    east_mid = [ob for ob in _pivots() if "east_mid" in ob.name]
    if len(east_mid) == 2:
        emn, emx = _world_bounds(east_mid)
        # Include the swing so an open leaf stays in frame.
        emid = (emn + emx) * 0.5
        add("case-east-closed", (emx.x + 1.7, emid.y, emid.z), emid, 48)
        add("case-east-partial", (emx.x + 1.7, emid.y - 0.15, emid.z), emid, 48)
        add("case-east-open", (emx.x + 2.0, emid.y - 0.2, emid.z + 0.05), emid, 42)

    def gable_case(token, side):
        leaves = [ob for ob in _pivots() if token in ob.name]
        if len(leaves) < 2:
            return
        lmn, lmx = _world_bounds(leaves)
        mid = (lmn + lmx) * 0.5
        add(f"case-{token}-closed", (mid.x + side * 2.2, mid.y, mid.z), mid, 46)
        add(f"case-{token}-open", (mid.x + side * 2.5, mid.y, mid.z + 0.05), mid, 42)

    gable_case("east_attic_s", 1)
    gable_case("west_attic_n", -1)

    def dorm_case(token, side_y):
        leaves = [ob for ob in _pivots() if token in ob.name]
        if len(leaves) < 2:
            return
        lmn, lmx = _world_bounds(leaves)
        mid = (lmn + lmx) * 0.5
        add(f"case-{token}-closed", (mid.x, mid.y + side_y * 1.6, mid.z), mid, 55)
        add(f"case-{token}-open", (mid.x + 0.15, mid.y + side_y * 1.7, mid.z), mid, 48)

    dorm_case("dorm_s_w", -1)
    dorm_case("dorm_n_w", 1)

    only = {item for item in os.environ.get("OLLI_REVIEW", "").split(",") if item}
    os.makedirs(OUT, exist_ok=True)
    open_for = {
        "case-east-partial": 0.62,
        "case-east-open": 1.35,
        "case-east_attic_s-open": 1.25,
        "case-west_attic_n-open": 1.25,
        "case-dorm_s_w-open": 1.15,
        "case-dorm_n_w-open": 1.15,
    }
    for name, loc, target, lens_mm, ortho, clip in shots:
        if only and name not in only:
            continue
        _set_open(open_for.get(name, 0.0))
        cam = _cam(f"review_{name}", loc, target, lens_mm, ortho, clip)
        scene.camera = cam
        path = os.path.join(OUT, f"{name}.png")
        scene.render.filepath = path
        print("rendering", name, flush=True)
        bpy.ops.render.render(write_still=True)
        print("wrote", path, flush=True)
    _set_open(0.0)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
