"""Render multi-angle stills of the Ollivanders shell from Blender.

Run after bay_kit (or alone with --python bay_kit then this). Writes PNG stills
into docs/bellhollow/ollivanders/stills/ and saves tools/sources/bellhollow-ollivanders.blend.
"""

from __future__ import annotations

import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
STILL_DIR = os.path.join(ROOT, "docs", "bellhollow", "ollivanders", "stills")
BLEND_OUT = os.path.join(ROOT, "tools", "sources", "bellhollow-ollivanders.blend")
GLB = os.path.join(ROOT, "public", "models", "bay.glb")


def _setup_world():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in dir(bpy.types) else "BLENDER_EEVEE"
    try:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 32
        scene.cycles.use_denoising = True
    except Exception:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    # Grey ground
    if "World" in bpy.data.worlds:
        world = bpy.data.worlds["World"]
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = (0.55, 0.58, 0.62, 1.0)
            bg.inputs[1].default_value = 0.8


def _camera_at(name, loc, target, lens=35):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens
    cam = bpy.data.objects.new(name, cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


def main():
    os.makedirs(STILL_DIR, exist_ok=True)
    # Import current glb if scene empty of ollivanders
    has = any("ollivanders" in o.name.lower() for o in bpy.data.objects)
    if not has and os.path.isfile(GLB):
        bpy.ops.import_scene.gltf(filepath=GLB)
    # Isolate ollivanders parts
    for ob in bpy.data.objects:
        ob.hide_render = "ollivanders" not in ob.name.lower() and "bay_wand" not in ob.name.lower()
        if "coll_" in ob.name:
            ob.hide_render = True

    _setup_world()
    # Light
    bpy.ops.object.light_add(type="SUN", location=(6, -4, 12))
    sun = bpy.context.active_object
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(45), math.radians(15), math.radians(30))
    bpy.ops.object.light_add(type="AREA", location=(-2, -12, 4))
    area = bpy.context.active_object
    area.data.energy = 80
    area.data.size = 4

    # Target center of shop
    target = (-2.5, -13.0, 4.0)
    shots = {
        "01-street-3q": ((6.5, -10.5, 3.2), target, 32),
        "02-street-front": ((7.5, -13.0, 3.0), (-1.0, -13.0, 3.5), 30),
        "03-bow-close": ((3.5, -14.2, 2.8), (0.5, -14.0, 3.5), 40),
        "04-door-fascia": ((3.2, -11.5, 2.6), (0.0, -11.2, 2.8), 45),
        "05-high-3q": ((8.0, -9.0, 7.5), (-2.5, -13.0, 3.0), 28),
        "06-alley-west": ((-10.0, -13.0, 3.5), (-4.0, -13.0, 3.5), 32),
        "07-roof": ((2.0, -13.0, 14.0), (-2.5, -13.0, 5.0), 28),
        "08-interior-east": ((-1.2, -12.5, 1.6), (-4.0, -13.5, 1.8), 35),
    }
    for name, (loc, look, lens) in shots.items():
        cam = _camera_at(name, loc, look, lens)
        bpy.context.scene.camera = cam
        path = os.path.join(STILL_DIR, f"{name}.png")
        bpy.context.scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print("still", path)

    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print("saved", BLEND_OUT)


if __name__ == "__main__":
    main()
