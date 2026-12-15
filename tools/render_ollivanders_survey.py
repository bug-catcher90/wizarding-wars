"""Full-building review stills: N, S, E, W, overhead, and the four corners.

Loads the saved Ollivanders blend and only moves cameras. Geometry, materials,
and the blend file stay as they are.

  blender -b tools/sources/bellhollow-ollivanders.blend --python tools/render_ollivanders_survey.py
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "docs", "bellhollow", "ollivanders", "stills", "survey")


def _meshes():
    found = []
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        name = ob.name.lower()
        if "cut" in name or name.startswith("camera") or name.startswith("light"):
            continue
        if len(ob.data.vertices) == 0:
            continue
        found.append(ob)
    return found


def _bounds(meshes):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for ob in meshes:
        for corner in ob.bound_box:
            world = ob.matrix_world @ Vector(corner)
            mn = Vector((min(mn[i], world[i]) for i in range(3)))
            mx = Vector((max(mx[i], world[i]) for i in range(3)))
    return mn, mx


def _fit_distance(width, height, lens, margin):
    scene = bpy.context.scene
    sensor_w = 36.0
    sensor_h = 36.0 * (scene.render.resolution_y / scene.render.resolution_x)
    return max(width * margin * lens / sensor_w, height * margin * lens / sensor_h)


def _cam(name, loc, target, lens):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.05
    data.clip_end = 400.0
    cam = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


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
    return ob


def main():
    meshes = _meshes()
    if not meshes:
        print("no meshes", flush=True)
        sys.exit(1)
    mn, mx = _bounds(meshes)
    center = (mn + mx) * 0.5
    size = mx - mn
    print(
        "bounds min",
        tuple(round(v, 3) for v in mn),
        "max",
        tuple(round(v, 3) for v in mx),
        "size",
        tuple(round(v, 3) for v in size),
        "meshes",
        len(meshes),
        flush=True,
    )
    if max(size) > 80 or min(size) < 0.2:
        print("bounds look wrong, aborting", flush=True)
        sys.exit(1)

    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1200
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    # Soft fill on the shaded north and west so timber and stone stay readable.
    _area(
        "survey_fill_north",
        (center.x, mx.y + 8.0, center.z + 2.0),
        center,
        240,
        14,
        (0.78, 0.84, 1.0),
    )
    _area(
        "survey_fill_west",
        (mn.x - 8.0, center.y, center.z + 1.5),
        center,
        140,
        12,
        (0.92, 0.86, 0.76),
    )

    lens = 32
    margin = 1.18
    d_x = _fit_distance(size.y, size.z, lens, margin)
    d_y = _fit_distance(size.x, size.z, lens, margin)
    d_z = _fit_distance(size.x, size.y, lens, 1.22)
    radius = size.length * 0.5
    sensor_h = 36.0 * (scene.render.resolution_y / scene.render.resolution_x)
    half = min(
        math.atan((36.0 / 2.0) / lens),
        math.atan((sensor_h / 2.0) / lens),
    )
    corner_dist = (radius / math.sin(half)) * 1.08

    look = Vector((center.x, center.y, center.z - size.z * 0.04))
    elev = math.radians(26)
    shots = {
        "east": (Vector((mx.x + d_x, center.y, look.z)), look),
        "west": (Vector((mn.x - d_x, center.y, look.z)), look),
        "south": (Vector((center.x, mn.y - d_y, look.z)), look),
        "north": (Vector((center.x, mx.y + d_y, look.z)), look),
        "top": (
            Vector((center.x + size.x * 0.05, center.y - size.y * 0.08, mx.z + d_z)),
            Vector((center.x, center.y, mx.z - size.z * 0.35)),
        ),
    }
    for name, (sx, sy) in {
        "corner-se": (1.0, -1.0),
        "corner-sw": (-1.0, -1.0),
        "corner-ne": (1.0, 1.0),
        "corner-nw": (-1.0, 1.0),
    }.items():
        horiz = Vector((sx, sy, 0.0)).normalized()
        offset = Vector(
            (
                horiz.x * math.cos(elev),
                horiz.y * math.cos(elev),
                math.sin(elev),
            )
        )
        shots[name] = (center + offset * corner_dist, look)

    os.makedirs(OUT, exist_ok=True)
    only = os.environ.get("OLLI_SURVEY", "")
    for name, (loc, target) in shots.items():
        if only and not name.startswith(only):
            continue
        cam = _cam(f"survey_{name}", loc, target, lens)
        scene.camera = cam
        path = os.path.join(OUT, f"{name}.png")
        scene.render.filepath = path
        print("rendering", name, "at", tuple(round(v, 2) for v in loc), flush=True)
        bpy.ops.render.render(write_still=True)
        print("wrote", path, flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
