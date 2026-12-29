"""Interior stills of the open shop. Cameras stay inside the lining.

  blender -b tools/sources/bellhollow-ollivanders.blend --python tools/render_ollivanders_interior.py
"""
import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.environ.get("OLLI_OUT") or os.path.join(ROOT, "docs", "bellhollow", "ollivanders", "stills", "interior")


# build_ollivanders() recentres the shell on this point (x, up, south).
CENTER = (-4.384296298027039, 3.819999933242798, 14.197971820831299)


def _lean(x, y, z, amount=0.22, seed=19):
    """The shell lean from bay_ollivanders._whimsy_offset, for camera placement."""
    x0, x1, z0, z1, wall_top = -9.0, 0.0, 11.7, 17.05, 10.45
    h = min(1.0, max(0.0, z / wall_top))
    hh = h * h
    cx, cy = (x0 + x1) / 2, -((z0 + z1) / 2)
    dx, dy = x - cx, y - cy
    tip_x = amount * (1.6 * hh + 1.1 * hh * math.sin((y - cy) * 0.32 + seed * 0.2))
    tip_y = -amount * (1.1 * h + 0.9 * hh * math.sin((x - cx) * 0.28 + seed * 0.5))
    theta = amount * 1.15 * h
    c, s = math.cos(theta), math.sin(theta)
    rx = dx * c - dy * s - dx
    ry = dx * s + dy * c - dy
    wave_x = amount * 0.55 * h * math.sin(y * 0.58 + seed * 0.19)
    wave_y = amount * 0.55 * h * math.sin(x * 0.47 + seed * 0.73)
    sway = amount * 0.35 * hh * math.sin(x * 0.85 + y * 0.65 + seed)
    return x + tip_x + rx + wave_x + sway, y + tip_y + ry + wave_y - sway * 0.55, z


def _shop(x, y, z):
    """Authored shop coordinates (ollivanders_interior.py) to this file's space."""
    lx, ly, lz = _lean(x, y, z)
    return (lx - CENTER[0], ly + CENTER[2], lz - CENTER[1])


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
    scene.cycles.samples = int(os.environ.get("OLLI_SAMPLES", "32"))
    scene.cycles.use_denoising = True
    scene.render.resolution_x = int(os.environ.get("OLLI_RES_X", "1600"))
    scene.render.resolution_y = int(os.environ.get("OLLI_RES_Y", "1200"))
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    # A little daylight at the door. The two lamps carry the room.
    _area("shop_day", (mx.x - 0.15, center.y, eye + 0.6), (center.x, center.y, eye), 70, 1.6, (0.86, 0.91, 1.0))
    _area("shop_fill", (center.x, center.y, mx.z - 0.45), (center.x, center.y, mn.z + 1.2), 48, 3.2, (1.0, 0.9, 0.75))
    # Lift the gallery underside so the rear stock and door stay readable.
    _area("gallery_fill", (center.x - 0.4, center.y, mn.z + 2.55), (mn.x + 1.4, center.y, mn.z + 1.4), 62, 2.6, (1.0, 0.86, 0.7))
    _area("rear_fill", (mn.x + 1.6, center.y - 0.2, mn.z + 1.7), (mn.x + 0.3, center.y, mn.z + 1.15), 28, 1.8, (1.0, 0.88, 0.74))
    _area("west_end_fill", (-1.66, 0.50, mn.z + 1.88), (-0.94, 1.32, mn.z + 1.16), 140, 1.6, (1.0, 0.92, 0.8))
    # Counter front and the right-hand shelves need enough light to read the joinery.
    _area("counter_front_fill", (mx.x - 1.6, center.y + 0.2, eye + 0.15), (1.4, center.y, mn.z + 0.55), 22, 1.4, (1.0, 0.9, 0.78))
    _area("shelf_fill", (mx.x - 2.4, mx.y - 1.15, eye + 0.1), (2.8, mx.y - 0.4, mn.z + 1.2), 64, 2.0, (1.0, 0.88, 0.72))
    # Staff side: drawer fronts and the lamp cabinet base.
    _area("staff_fill", (0.4, -1.3, mn.z + 1.15), (0.5, 1.2, mn.z + 0.55), 28, 1.6, (1.0, 0.86, 0.7))
    # Close-ups of the writing group and the open case need the counter top readable.
    _area("counter_top_fill", (1.55, -0.45, mn.z + 1.55), (1.02, -0.50, mn.z + 0.98), 36, 0.9, (1.0, 0.9, 0.76))
    desk_at = None
    for name, energy in (("bay_ollivanders__lamp_roof", 220), ("bay_ollivanders__lamp_desk", 16)):
        bulb = bpy.data.objects.get(name)
        if bulb is None:
            print("missing", name, flush=True)
            continue
        verts = [bulb.matrix_world @ v.co for v in bulb.data.vertices]
        at = sum(verts, Vector()) / len(verts)
        bulb.visible_shadow = False
        print("lamp light", name, tuple(round(c, 3) for c in at), flush=True)
        _point(name + "_light", at, energy, (1.0, 0.68, 0.36))
        if name.endswith("lamp_desk"):
            desk_at = at
    shade = bpy.data.objects.get("bay_ollivanders__shade")
    if shade is not None:
        shade.visible_shadow = False

    shots = {
        "look-west": ((mx.x - 1.05, center.y + 0.12, eye), (center.x - 0.35, center.y + 0.05, eye + 0.2), 28),
        "counter-front": ((3.55, -0.12, eye), (1.42, -0.08, mn.z + 0.62), 26),
        "staff-left": ((0.28, -1.08, mn.z + 1.35), (0.28, -2.22, mn.z + 0.68), 34),
        "staff-lamp": ((0.05, 0.15, mn.z + 1.05), (0.95, 1.48, mn.z + 0.62), 30),
        "right-shelves": ((2.85, -0.15, eye), (2.85, 1.82, mn.z + 1.15), 24),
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
        "west-end": ((-1.62, 0.18, mn.z + 1.52), (-0.82, 1.28, mn.z + 1.02), 28),
        "entrance": ((mx.x - 0.62, center.y - 0.42, eye), (center.x - 0.15, center.y - 0.85, eye - 0.18), 24),
        "deck-above": ((-2.35, -1.55, mn.z + 4.55), (-1.55, 0.35, mn.z + 3.05), 26),
        "portraits": ((0.05, -1.62, eye), (-4.40, -1.58, mn.z + 2.22), 28),
        "open-case": ((1.32, -0.06, mn.z + 1.24), (0.88, -0.34, mn.z + 0.99), 42),
        "writing-set": ((1.50, -0.50, mn.z + 1.28), (1.04, -0.83, mn.z + 1.01), 40),
        "globe-close": ((1.58, -2.18, mn.z + 2.98), (1.06, -2.60, mn.z + 2.74), 38),
        "balcony-stock": ((-0.72, -1.52, mn.z + 4.15), (-0.55, -2.58, mn.z + 3.52), 32),
        "counter-top": ((1.00, -0.58, mn.z + 1.70), (1.00, -0.58, mn.z + 0.98), 30),
        "behind-counter": ((-0.15, -1.55, eye), (-4.35, -1.62, mn.z + 1.85), 26),
        "deck-below": ((-1.85, -1.15, mn.z + 1.42), (-1.15, 0.15, mn.z + 3.05), 28),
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
    # Review views for the 27 Dec reference, in authored shop coordinates.
    review = {
        "review-west-wide": ((-2.45, -15.80, 1.74), (-8.98, -15.95, 2.40), 15),
        "review-west-near": ((-4.70, -15.75, 1.66), (-8.98, -15.80, 2.55), 14),
        "review-south-wall": ((-5.85, -13.45, 1.66), (-5.85, -17.04, 1.95), 15),
        "review-window-wall": ((-4.45, -14.45, 1.75), (0.0, -14.20, 2.70), 14),
        "review-shelves": ((-5.05, -13.75, 1.50), (-7.06, -13.72, 1.42), 20),
        "review-shelves-near": ((-5.75, -13.35, 1.52), (-7.06, -13.85, 1.40), 28),
        "review-coat-stand": ((-1.55, -14.55, 1.45), (-1.95, -16.75, 0.95), 20),
        "review-desk": ((-6.55, -15.55, 1.45), (-8.45, -16.55, 0.85), 24),
        "review-curtain": ((-2.0, -14.1, 1.55), (-0.05, -13.45, 1.45), 30),
    }
    for name, (loc, target, lens) in review.items():
        shots[name] = (_shop(*loc), _shop(*target), lens)
        _area(name + "_fill", _shop(*loc), _shop(*target), 90, 2.4, (1.0, 0.92, 0.80))
    if desk_at is not None:
        shots["lamp-side"] = (
            (desk_at.x + 0.72, desk_at.y - 0.55, desk_at.z + 0.04),
            (desk_at.x - 0.02, desk_at.y + 0.02, desk_at.z - 0.08),
            38,
        )
        shots["lamp-depth"] = (
            (desk_at.x + 0.55, desk_at.y - 1.45, desk_at.z + 0.02),
            (desk_at.x - 0.2, desk_at.y + 0.35, desk_at.z - 0.08),
            34,
        )
    left = bpy.data.objects.get("bay_ollivanders__furn_cabinet_left")
    if left is not None:
        pts = [left.matrix_world @ v.co for v in left.data.vertices]
        lx0, lx1 = min(p.x for p in pts), max(p.x for p in pts)
        ly0, ly1 = min(p.y for p in pts), max(p.y for p in pts)
        lz0, lz1 = min(p.z for p in pts), max(p.z for p in pts)
        shots["left-cabinet"] = (
            ((lx0 + lx1) * 0.5, ly1 + 0.85, lz1 + 0.18),
            ((lx0 + lx1) * 0.5, (ly0 + ly1) * 0.5, (lz0 + lz1) * 0.5),
            34,
        )
        print("left cabinet", tuple(round(v, 2) for v in (lx0, lx1, ly0, ly1, lz0, lz1)), flush=True)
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

    if not only or "plan" in only:
        data = bpy.data.cameras.new("plan_cam")
        data.type = "ORTHO"
        data.ortho_scale = 7.4
        cam = bpy.data.objects.new("plan_cam", data)
        bpy.context.scene.collection.objects.link(cam)
        # Just under the balcony deck, so the plan shows the counter floor and not the roof.
        cam.location = (-1.8, -0.7, -1.02)
        cam.rotation_euler = (0.0, 0.0, 0.0)
        data.clip_start = 0.02
        data.clip_end = 8.0
        scene.camera = cam
        path = os.path.join(OUT, "plan.png")
        scene.render.filepath = path
        print("rendering plan", tuple(round(v, 3) for v in cam.location), data.ortho_scale, flush=True)
        bpy.ops.render.render(write_still=True)
        print("wrote", path, flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
