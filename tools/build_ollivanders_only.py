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


def _bind_mat_tex(
    mat_name,
    albedo,
    normal=None,
    rough=None,
    scale=1.0,
    nor_strength=1.0,
    replace_base=True,
    height=None,
    bump=0.12,
    bump_distance=0.02,
    use_vcol=False,
):
    """Hook game textures into Blender materials so stills match the in-game facade."""
    mat = bpy.data.materials.get(mat_name)
    if not mat or not mat.use_nodes or not os.path.isfile(albedo):
        return
    tree = mat.node_tree
    bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return
    # Clear prior image textures on this tree (rebuild clean for materials pass)
    for n in list(tree.nodes):
        if n.type in {"TEX_IMAGE", "MAPPING", "TEX_COORD", "NORMAL_MAP", "MIX"} and n != bsdf:
            tree.nodes.remove(n)
    img = bpy.data.images.load(albedo, check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Smart"
    mapping = tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (scale, scale, scale)
    coord = tree.nodes.new("ShaderNodeTexCoord")
    tree.links.new(coord.outputs["UV"], mapping.inputs["Vector"])
    tree.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    if replace_base:
        tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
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
        nimg.colorspace_settings.name = "Non-Color"
        ntex = tree.nodes.new("ShaderNodeTexImage")
        ntex.image = nimg
        ntex.interpolation = "Smart"
        tree.links.new(mapping.outputs["Vector"], ntex.inputs["Vector"])
        nmap = tree.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = nor_strength
        tree.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        tree.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    if rough and os.path.isfile(rough):
        rimg = bpy.data.images.load(rough, check_existing=True)
        rimg.colorspace_settings.name = "Non-Color"
        rtex = tree.nodes.new("ShaderNodeTexImage")
        rtex.image = rimg
        rtex.interpolation = "Smart"
        tree.links.new(mapping.outputs["Vector"], rtex.inputs["Vector"])
        tree.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    if height and os.path.isfile(height):
        himg = bpy.data.images.load(height, check_existing=True)
        himg.colorspace_settings.name = "Non-Color"
        htex = tree.nodes.new("ShaderNodeTexImage")
        htex.image = himg
        htex.interpolation = "Smart"
        tree.links.new(mapping.outputs["Vector"], htex.inputs["Vector"])
        bumpn = tree.nodes.new("ShaderNodeBump")
        bumpn.inputs["Strength"].default_value = bump
        bumpn.inputs["Distance"].default_value = bump_distance
        tree.links.new(htex.outputs["Color"], bumpn.inputs["Height"])
        # Keep the normal map as the bump's reference so both read, without a second full normal
        normal_link = next((lk for lk in tree.links if lk.to_socket == bsdf.inputs["Normal"]), None)
        if normal_link:
            tree.links.new(normal_link.from_socket, bumpn.inputs["Normal"])
            tree.links.remove(normal_link)
        tree.links.new(bumpn.outputs["Normal"], bsdf.inputs["Normal"])
    if use_vcol:
        vcol = tree.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = "Color"
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        base_link = next((lk for lk in tree.links if lk.to_socket == bsdf.inputs["Base Color"]), None)
        if base_link:
            src = base_link.from_socket
            tree.links.remove(base_link)
            tree.links.new(src, mix.inputs["A"])
            tree.links.new(vcol.outputs["Color"], mix.inputs["B"])
            tree.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])


def _bind_still_textures():
    tex = os.path.join(ROOT, "public", "textures", "ollivanders")
    # UVs are already in tile units (stone ~20 cm courses, grain along each beam)
    _bind_mat_tex(
        "bay_ollivanders_stone",
        os.path.join(tex, "stone_diff.jpg"),
        os.path.join(tex, "stone_nor.png"),
        rough=os.path.join(tex, "stone_rough.jpg"),
        height=os.path.join(tex, "stone_height.png"),
        scale=1.0,
        nor_strength=0.62,
        bump=0.32,
        bump_distance=0.01,
        use_vcol=True,
    )
    _bind_mat_tex(
        "bay_ollivanders_slate",
        os.path.join(tex, "slate_diff.jpg"),
        os.path.join(tex, "slate_nor.png"),
        rough=os.path.join(tex, "slate_rough.jpg"),
        height=os.path.join(tex, "slate_height.png"),
        scale=1.0,
        nor_strength=0.9,
        bump=0.14,
        use_vcol=True,
    )
    slate = bpy.data.materials.get("bay_ollivanders_slate")
    if slate:
        slate.use_backface_culling = True
    _bind_mat_tex(
        "bay_ollivanders_timber",
        os.path.join(tex, "timber_diff.jpg"),
        os.path.join(tex, "timber_nor.png"),
        rough=os.path.join(tex, "timber_rough.jpg"),
        height=os.path.join(tex, "timber_height.png"),
        scale=1.0,
        nor_strength=0.85,
        bump=0.35,
        bump_distance=0.006,
        use_vcol=True,
    )
    _bind_mat_tex(
        "bay_ollivanders_wood",
        os.path.join(tex, "timber_diff.jpg"),
        os.path.join(tex, "timber_nor.png"),
        rough=os.path.join(tex, "timber_rough.jpg"),
        height=os.path.join(tex, "timber_height.png"),
        scale=1.0,
        nor_strength=0.5,
        bump=0.06,
        use_vcol=True,
    )
    _bind_mat_tex(
        "bay_ollivanders_paint",
        os.path.join(tex, "timber_diff.jpg"),
        os.path.join(tex, "timber_nor.png"),
        rough=os.path.join(tex, "timber_rough.jpg"),
        scale=1.0,
        nor_strength=0.4,
    )
    _bind_mat_tex(
        "bay_ollivanders_sage",
        os.path.join(tex, "plaster_diff.jpg"),
        os.path.join(tex, "plaster_nor.png"),
        rough=os.path.join(tex, "plaster_rough.jpg"),
        height=os.path.join(tex, "plaster_height.png"),
        scale=1.0,
        nor_strength=0.35,
        bump=0.08,
        bump_distance=0.002,
        use_vcol=True,
    )
    _bind_mat_tex(
        "bay_ollivanders_plaster",
        os.path.join(tex, "plaster_diff.jpg"),
        os.path.join(tex, "plaster_nor.png"),
        rough=os.path.join(tex, "plaster_rough.jpg"),
        height=os.path.join(tex, "plaster_height.png"),
        scale=1.0,
        nor_strength=0.4,
        bump=0.16,
        bump_distance=0.003,
        use_vcol=True,
    )
    _bind_mat_tex(
        "bay_ollivanders_boxes",
        os.path.join(tex, "timber_diff.jpg"),
        os.path.join(tex, "timber_nor.png"),
        scale=0.9,
        nor_strength=0.5,
    )
    # Historic glass: light grey-green, sharp sky reflections, dirt only at the pane edge.
    glass = bpy.data.materials.get("bay_ollivanders_glass")
    if glass and glass.use_nodes:
        bsdf = next((n for n in glass.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.78, 0.86, 0.80, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.02
            bsdf.inputs["Metallic"].default_value = 0.0
            if "IOR" in bsdf.inputs:
                bsdf.inputs["IOR"].default_value = 1.5
            if "Transmission Weight" in bsdf.inputs:
                bsdf.inputs["Transmission Weight"].default_value = 1.0
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = 0.0
            if "Alpha" in bsdf.inputs:
                bsdf.inputs["Alpha"].default_value = 1.0
            if "Specular IOR Level" in bsdf.inputs:
                bsdf.inputs["Specular IOR Level"].default_value = 0.42
            bsdf.inputs["Roughness"].default_value = 0.04
            tree = glass.node_tree
            if tree.nodes.get("olli_glass_bump") is None:
                noise = tree.nodes.new("ShaderNodeTexNoise")
                noise.name = "olli_glass_noise"
                noise.inputs["Scale"].default_value = 1.4
                noise.inputs["Detail"].default_value = 2.0
                noise.inputs["Roughness"].default_value = 0.35
                bump = tree.nodes.new("ShaderNodeBump")
                bump.name = "olli_glass_bump"
                bump.inputs["Strength"].default_value = 0.004
                bump.inputs["Distance"].default_value = 0.001
                tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
                tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
            rough_path = os.path.join(tex, "glass_rough.jpg")
            if os.path.isfile(rough_path):
                rimg = bpy.data.images.load(rough_path, check_existing=True)
                rimg.colorspace_settings.name = "Non-Color"
                rtex = tree.nodes.new("ShaderNodeTexImage")
                rtex.image = rimg
                rtex.interpolation = "Smart"
                coord = tree.nodes.new("ShaderNodeTexCoord")
                tree.links.new(coord.outputs["UV"], rtex.inputs["Vector"])
                tree.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
        if hasattr(glass, "blend_method"):
            glass.blend_method = "BLEND"
        try:
            glass.surface_render_method = "BLENDED"
        except Exception:
            pass
    _bind_mat_tex(
        "bay_ollivanders_iron",
        os.path.join(tex, "iron_diff.jpg"),
        rough=os.path.join(tex, "iron_rough.jpg"),
        scale=1.4,
        nor_strength=0.0,
    )
    iron = bpy.data.materials.get("bay_ollivanders_iron")
    if iron and iron.use_nodes:
        bsdf = next((n for n in iron.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Metallic"].default_value = 0.86


def _setup_render(studio=True):
    """Studio presentation like house-beauty refs: solid backdrop, soft key/fill/rim."""
    scene = bpy.context.scene
    try:
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 48
        scene.cycles.use_denoising = True
    except Exception:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1200
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False
    # Factory settings are an empty scene — there is no world until one is made.
    world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg is None:
        bg = world.node_tree.nodes.new("ShaderNodeBackground")
    out = world.node_tree.nodes.get("World Output")
    if out is None:
        out = world.node_tree.nodes.new("ShaderNodeOutputWorld")
    linked = any(link.to_node == out and link.to_socket == out.inputs[0] for link in world.node_tree.links)
    if not linked:
        world.node_tree.links.new(bg.outputs[0], out.inputs[0])
    # A real sky, so glass reflects clouds instead of a flat grey and giant lamps.
    hdr_path = os.path.join(
        ROOT, "public", "textures", "ollivanders", "src", "kloofendal_48d_partly_cloudy_puresky_1k.hdr"
    )
    if os.path.isfile(hdr_path):
        env = world.node_tree.nodes.get("olli_sky")
        if env is None:
            env = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
            env.name = "olli_sky"
        hdr = bpy.data.images.load(hdr_path, check_existing=True)
        for space in ("Linear Rec.709", "Linear", "Non-Color"):
            try:
                hdr.colorspace_settings.name = space
                break
            except (TypeError, ValueError):
                continue
        env.image = hdr
        world.node_tree.links.new(env.outputs["Color"], bg.inputs["Color"])
    # Clear old lights
    for ob in list(bpy.data.objects):
        if ob.type == "LIGHT":
            bpy.data.objects.remove(ob, do_unlink=True)
    # Small warm sun. A huge area light flattens stone relief and milks the glass.
    bpy.ops.object.light_add(type="SUN", location=(14, -9, 11))
    key = bpy.context.active_object
    key.data.energy = 3.2
    key.data.angle = math.radians(2.2)
    key.data.color = (1.0, 0.93, 0.82)
    aim = Vector((0.4, -1.2, -2.0)) - Vector(key.location)
    key.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    # Dim cool fill so shade stays readable without washing the joints
    bpy.ops.object.light_add(type="AREA", location=(-8, -3, 7))
    fill = bpy.context.active_object
    fill.data.energy = 180
    fill.data.size = 8
    fill.data.color = (0.72, 0.80, 1.0)
    bpy.ops.object.light_add(type="AREA", location=(1.5, 10.0, 6.5))
    rim = bpy.context.active_object
    rim.data.energy = 140
    rim.data.size = 8
    rim.data.color = (0.74, 0.82, 1.0)
    aim = Vector((-0.2, 1.5, -0.4)) - Vector(rim.location)
    rim.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    bg.inputs[1].default_value = 0.72 if studio else 0.85
    print("world hdr", os.path.isfile(hdr_path), "strength", bg.inputs[1].default_value, flush=True)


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
    """Studio beauty stills of the Blender house (presentation format, not in-game)."""
    os.makedirs(STILL_DIR, exist_ok=True)
    _setup_render(studio=True)
    # After keep(): shell centered; SE bow toward +X/−Y. Full-house three-quarter shots.
    # Taller 3-storey mass — cameras framed for full HL facade height
    shots = {
        # keep() centers XYZ — ground ≈ -7, fascia ≈ -4, mid ≈ -1, attic ≈ +2, ridge ≈ +7.
        # Pull back for full 3-storey street read; SE bow ≈ (+3, -3).
        # Deeper X footprint — pull back so south side reads wide
        "01-beauty-3q": ((12.5, -10.0, -1.2), (0.5, -1.5, -1.2), 24),
        "02-beauty-front": ((13.0, -2.0, -1.8), (0.2, -1.8, -1.6), 24),
        "03-beauty-bow": ((7.0, -8.0, -3.2), (3.0, -3.2, -2.8), 30),
        "04-beauty-door": ((9.5, -0.2, -3.8), (0.8, -0.5, -3.2), 32),
        "05-beauty-high": ((12.0, -9.5, 4.0), (0.2, -1.5, 0.0), 24),
        "06-beauty-west": ((-14.0, -2.0, -1.0), (-4.5, -1.5, -1.0), 26),
        "07-beauty-roof": ((5.0, -7.0, 10.0), (0.0, -1.0, 2.5), 26),
        "08-beauty-south": ((3.5, -12.0, -1.5), (1.5, -3.0, -1.2), 28),
        "09-beauty-north": ((1.0, 12.0, -0.5), (-0.5, 1.0, -1.0), 26),
        "10-beauty-low": ((9.0, -6.5, -5.2), (2.0, -2.8, -3.2), 30),
        # Dedicated attic + roof close-ups for feedback
        "12-attic-east": ((11.5, -4.0, 4.2), (0.3, -1.5, 3.0), 28),
        "13-attic-west": ((-13.0, -2.5, 4.0), (-4.2, -1.5, 2.8), 26),
        "14-roof-ridge": ((1.0, -12.0, 10.0), (0.0, -1.0, 3.8), 26),
        "15-attic-se": ((9.5, -9.0, 5.0), (1.5, -2.5, 3.2), 28),
        # Material close-ups before the clay pass, which strips the materials.
        "16-close-stone": ((8.4, -3.6, -2.2), (4.2, -1.2, -2.6), 58),
        "17-close-timber": ((8.6, -0.15, -3.05), (4.5, -0.45, -3.35), 64),
        "18-close-plaster": ((2.4, -7.2, 3.2), (0.2, -1.6, 3.4), 52),
        "19-close-glass": ((8.8, -7.2, -1.6), (3.0, -2.4, -2.4), 42),
        "20-close-glass-bow": ((6.4, -9.6, -2.2), (3.1, -4.2, -2.6), 46),
        "21-close-fascia": ((9.4, -1.4, -3.4), (2.2, -0.5, -4.05), 68),
        "11-clay-3q": ((12.5, -10.0, -1.2), (0.5, -1.5, -1.2), 24),
    }
    only = os.environ.get("OLLI_ONLY", "")
    if only == "close":
        shots = {k: v for k, v in shots.items() if int(k.split("-")[0]) >= 16}
    elif only == "fix":
        shots = {k: v for k, v in shots.items() if k.startswith("17") or k.startswith("19")}
    elif only:
        shots = {k: v for k, v in shots.items() if k.startswith(only)}
    for name, (loc, look, lens) in shots.items():
        if name.startswith("11-clay"):
            # Flat clay override for silhouette/gap QA (also kill normals/emission so crevices ≠ holes)
            for mat in bpy.data.materials:
                if not mat.use_nodes:
                    continue
                bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if not bsdf:
                    continue
                for link in list(mat.node_tree.links):
                    if link.to_socket == bsdf.inputs["Base Color"] or link.to_socket == bsdf.inputs.get("Normal"):
                        mat.node_tree.links.remove(link)
                bsdf.inputs["Base Color"].default_value = (0.62, 0.62, 0.62, 1.0)
                bsdf.inputs["Roughness"].default_value = 0.9
                if "Emission Strength" in bsdf.inputs:
                    bsdf.inputs["Emission Strength"].default_value = 0.0
                if "Alpha" in bsdf.inputs:
                    bsdf.inputs["Alpha"].default_value = 1.0
                if hasattr(mat, "blend_method"):
                    mat.blend_method = "OPAQUE"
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
        export_extras=True,
        export_vertex_color="NAME",
        export_vertex_color_name="Color",
        export_all_vertex_colors=False,
        use_selection=False,
    )
    print("exported", OLLIE_GLB, flush=True)

    _bind_still_textures()
    if os.environ.get("OLLI_SKIP_STILLS") != "1":
        _render_stills()
    # The clay still flattens every shader. Put the scanned materials back before saving.
    _bind_still_textures()
    _setup_render(studio=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print("done", flush=True)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        import traceback

        traceback.print_exc()
        sys.exit(1)
