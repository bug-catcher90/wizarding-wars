"""Fast path: build only the Ollivanders mid-poly shell, save .blend, render stills, patch bay.glb."""

from __future__ import annotations

import math
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
KIT = os.path.join(os.path.dirname(__file__), "bay_kit.py")
OLLIE = os.path.join(os.path.dirname(__file__), "bay_ollivanders.py")
BLEND_OUT = os.path.join(ROOT, "tools", "sources", "bellhollow-ollivanders.blend")
STILL_DIR = os.path.join(ROOT, "docs", "bellhollow", "ollivanders", "stills")
BAY_GLB = os.path.join(ROOT, "public", "models", "bay.glb")
OLLIE_GLB = os.path.join(ROOT, "public", "models", "bay-ollivanders.glb")


def _clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _load_kit_helpers():
    # Minimal helpers from bay_kit without running main()
    g = {
        "bpy": bpy,
        "bmesh": __import__("bmesh"),
        "math": math,
        "os": os,
        "json": __import__("json"),
        "Vector": Vector,
        "__name__": "bay_kit_helpers",
        "__file__": KIT,
    }
    # Pull only what we need by exec-ing kit then stripping main call
    with open(KIT, encoding="utf-8") as handle:
        src = handle.read()
    # Stop before main() invocation if present at bottom
    marker = "\nif __name__"
    if marker in src:
        src = src[: src.rfind(marker)]
    # Also neutralize accidental main() at end of file body
    exec(compile(src, KIT, "exec"), g)
    return g


def _bind_mat_tex(mat_name, albedo, normal=None, scale=1.6):
    """Hook game textures into Blender materials so stills match the in-game facade."""
    mat = bpy.data.materials.get(mat_name)
    if not mat or not mat.use_nodes or not os.path.isfile(albedo):
        return
    tree = mat.node_tree
    bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return
    img = bpy.data.images.load(albedo, check_existing=True)
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Smart"
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (scale, scale, scale)
    coord = tree.nodes.new("ShaderNodeTexCoord")
    tree.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    # Multiply albedo over existing tint×vertex-color mix if present
    base_links = [lk for lk in tree.links if lk.to_socket == bsdf.inputs["Base Color"]]
    if base_links:
        prior = base_links[0].from_socket
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        tree.links.new(prior, mix.inputs["A"])
        tree.links.new(tex.outputs["Color"], mix.inputs["B"])
        tree.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if normal and os.path.isfile(normal):
        nimg = bpy.data.images.load(normal, check_existing=True)
        ntex = tree.nodes.new("ShaderNodeTexImage")
        ntex.image = nimg
        ntex.image.colorspace_settings.name = "Non-Color"
        tree.links.new(mapping.outputs["Vector"], ntex.inputs["Vector"])
        nmap = tree.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 1.35
        tree.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        tree.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])


def _bind_still_textures():
    tex = os.path.join(ROOT, "public", "textures")
    _bind_mat_tex(
        "bay_ollivanders_stone",
        os.path.join(tex, "cobble_diff.jpg"),
        os.path.join(tex, "cobble_nor.jpg"),
        scale=1.35,
    )
    _bind_mat_tex(
        "bay_ollivanders_slate",
        os.path.join(tex, "slate_diff.jpg"),
        os.path.join(tex, "slate_nor.jpg"),
        scale=2.2,
    )
    _bind_mat_tex(
        "bay_ollivanders_timber",
        os.path.join(tex, "generated", "timber.jpg"),
        scale=2.4,
    )
    _bind_mat_tex(
        "bay_ollivanders_wood",
        os.path.join(tex, "generated", "timber.jpg"),
        scale=2.0,
    )


def _setup_render():
    scene = bpy.context.scene
    try:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 32
        scene.cycles.use_denoising = True
    except Exception:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"
    if "World" in bpy.data.worlds:
        world = bpy.data.worlds["World"]
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = (0.52, 0.55, 0.58, 1.0)
            bg.inputs[1].default_value = 0.9
    # Lights
    bpy.ops.object.light_add(type="SUN", location=(8, -6, 14))
    sun = bpy.context.active_object
    sun.data.energy = 4.5
    sun.rotation_euler = (math.radians(48), math.radians(10), math.radians(25))
    bpy.ops.object.light_add(type="AREA", location=(6, -8, 5))
    area = bpy.context.active_object
    area.data.energy = 200
    area.data.size = 8
    area.data.color = (1.0, 0.92, 0.8)
    bpy.ops.object.light_add(type="AREA", location=(-6, -4, 4))
    fill = bpy.context.active_object
    fill.data.energy = 90
    fill.data.size = 5
    # Warm interior fill so glass reads orange
    bpy.ops.object.light_add(type="POINT", location=(0.0, 0.0, -1.0))
    warm = bpy.context.active_object
    warm.data.energy = 180
    warm.data.color = (1.0, 0.65, 0.3)


def _cam(name, loc, target, lens=32):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    cam = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    direction = Vector(target) - Vector(loc)
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


def _render_stills():
    os.makedirs(STILL_DIR, exist_ok=True)
    _setup_render()
    # keep() recenters the shell on the origin — SE corner bow sits toward +X/−Y.
    # After keep(): SE corner bow sits toward +X / −Y; fascia near mid height 0.
    # After keep(): shell centered at origin; SE bow toward +X/−Y; fascia ~y mid.
    shots = {
        "01-street-3q": ((8.5, -6.0, 2.2), (1.2, -1.8, 0.4), 28),
        "02-street-front": ((10.0, -2.2, 1.6), (1.0, -1.8, 0.2), 26),
        "03-bow-close": ((5.8, -5.2, 0.4), (2.6, -3.2, -0.6), 32),
        "04-door-fascia": ((7.2, 0.2, 0.2), (1.8, 0.0, -0.2), 34),
        "05-high-3q": ((9.0, -7.0, 6.5), (0.8, -1.5, 0.5), 26),
        "06-alley-west": ((-8.5, 0.5, 2.2), (-2.5, 0.0, 0.0), 30),
        "07-roof": ((4.0, -5.0, 9.5), (0.0, -1.2, 2.0), 28),
        "08-south-party": ((3.5, -9.0, 2.0), (1.8, -3.0, 0.0), 30),
        "09-rear-north": ((-2.5, 8.5, 2.5), (-1.0, 1.2, 0.0), 28),
        "10-low-street": ((7.5, -5.0, -1.2), (2.0, -2.5, -0.4), 30),
    }
    for name, (loc, look, lens) in shots.items():
        cam = _cam(name, loc, look, lens)
        bpy.context.scene.camera = cam
        path = os.path.join(STILL_DIR, f"{name}.png")
        bpy.context.scene.render.filepath = path
        print("rendering", path, flush=True)
        bpy.ops.render.render(write_still=True)


def main():
    _clear()
    g = _load_kit_helpers()
    # Ensure RECORDS exists
    if "RECORDS" not in g:
        g["RECORDS"] = []
    with open(OLLIE, encoding="utf-8") as handle:
        exec(compile(handle.read(), OLLIE, "exec"), g)
    print("building ollivanders…", flush=True)
    parts, center = g["build_ollivanders"]()
    print("parts", [p.name for p in parts], "center", center, flush=True)

    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print("saved", BLEND_OUT, flush=True)

    # Export dedicated ollivanders glb
    keep_names = {p.name for p in parts}
    for ob in list(bpy.data.objects):
        if ob.name not in keep_names and ob.type == "MESH":
            # hide non-parts from export by deleting helpers
            if ob.name.startswith("olli_") or ob.name.startswith("Camera") or ob.name.startswith("Light"):
                continue
    bpy.ops.export_scene.gltf(
        filepath=OLLIE_GLB,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
        use_selection=False,
    )
    print("exported", OLLIE_GLB, flush=True)

    _bind_still_textures()
    _render_stills()
    # Re-save blend with cameras/lights for inspection
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print("done", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        import traceback

        traceback.print_exc()
        sys.exit(1)
