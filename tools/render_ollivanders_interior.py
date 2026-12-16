"""Interior stills of the open shop. Cameras stay inside the lining.

  blender -b tools/sources/bellhollow-ollivanders.blend --python tools/render_ollivanders_interior.py
"""
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "docs", "bellhollow", "ollivanders", "stills", "interior")


def _bounds(ob):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for corner in ob.bound_box:
        world = ob.matrix_world @ Vector(corner)
        mn = Vector((min(mn[i], world[i]) for i in range(3)))
        mx = Vector((max(mx[i], world[i]) for i in range(3)))
    return mn, mx


def _cam(name, loc, target, lens):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.04
    data.clip_end = 80.0
    cam = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = Vector(loc)
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


def _point(name, loc, energy, color):
    light = bpy.data.lights.new(name, "POINT")
    light.energy = energy
    light.color = color
    light.shadow_soft_size = 0.08
    ob = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = Vector(loc)
    return ob


def _area(name, loc, target, energy, size, color):
    light = bpy.data.lights.new(name, "AREA")
    light.energy = energy
    light.size = size
    light.color = color
    ob = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = Vector(loc)
    aim = Vector(target) - ob.location
    ob.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    return ob


def main():
    sage = bpy.data.objects.get("bay_ollivanders__sage")
    if sage is None:
        print("no interior lining", flush=True)
        sys.exit(1)
    mn, mx = _bounds(sage)
    center = (mn + mx) * 0.5
    print(
        "interior bounds",
        tuple(round(v, 2) for v in mn),
        tuple(round(v, 2) for v in mx),
        flush=True,
    )
    eye = mn.z + 1.62
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1200
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    # A little daylight at the door. The two lamps carry the room.
    _area("shop_day", (mx.x - 0.15, center.y, eye + 0.6), (center.x, center.y, eye), 70, 1.6, (0.86, 0.91, 1.0))
    _area("shop_fill", (center.x, center.y, mx.z - 0.45), (center.x, center.y, mn.z + 1.2), 28, 3.2, (1.0, 0.9, 0.75))
    for name, energy in (("bay_ollivanders__lamp_roof", 520), ("bay_ollivanders__lamp_north", 90), ("bay_ollivanders__lamp_desk", 46)):
        bulb = bpy.data.objects.get(name)
        if bulb is None:
            print("missing", name, flush=True)
            continue
        verts = [bulb.matrix_world @ v.co for v in bulb.data.vertices]
        at = sum(verts, Vector()) / len(verts)
        bulb.visible_shadow = False
        print("lamp light", name, tuple(round(c, 3) for c in at), flush=True)
        _point(name + "_light", at, energy, (1.0, 0.68, 0.36))

    shots = {
        "look-west": ((mx.x - 1.05, center.y + 0.12, eye), (center.x - 0.35, center.y + 0.05, eye + 0.2), 28),
        "look-east": ((mn.x + 2.6, center.y - 0.1, eye), (mx.x - 0.15, center.y, eye + 0.15), 28),
        "door": ((mx.x - 2.4, center.y - 0.35, eye - 0.05), (mx.x - 0.05, center.y + 0.05, eye - 0.15), 32),
        "south-wall": ((center.x + 0.4, center.y + 0.15, eye), (center.x - 0.2, mn.y + 0.2, eye - 0.15), 30),
        "north-wall": ((center.x - 0.3, center.y - 0.2, eye), (center.x + 0.2, mx.y - 0.15, eye - 0.1), 30),
        "north-stair": (
            (mx.x - 2.4, center.y - 0.35, eye + 0.2),
            (center.x + 0.6, mx.y - 0.45, eye + 1.35),
            24,
        ),
        "balcony": ((mx.x - 2.8, center.y, eye), (mn.x + 1.6, center.y, mn.z + 3.4), 26),
        "gallery": (
            (center.x + 0.6, center.y - 0.9, mn.z + 1.85),
            (mn.x + 2.6, center.y + 0.7, mn.z + 3.7),
            24,
        ),
        "mezzanine": (
            (center.x + 0.2, center.y - 0.15, mn.z + 4.55),
            (mn.x + 0.7, mx.y - 0.12, mn.z + 4.7),
            24,
        ),
        "arc": (
            (center.x + 0.15, center.y + 0.55, eye + 0.05),
            (mx.x - 0.35, mn.y + 0.05, eye + 0.15),
            26,
        ),
    }
    os.makedirs(OUT, exist_ok=True)
    only = {s for s in os.environ.get("OLLI_INTERIOR", "").split(",") if s}
    for name, (loc, target, lens) in shots.items():
        if only and name not in only:
            continue
        cam = _cam(f"interior_{name}", loc, target, lens)
        scene.camera = cam
        path = os.path.join(OUT, f"{name}.png")
        scene.render.filepath = path
        print("rendering", name, tuple(round(v, 2) for v in loc), flush=True)
        bpy.ops.render.render(write_still=True)
        print("wrote", path, flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
