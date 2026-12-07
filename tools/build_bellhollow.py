"""Build the Bellhollow kit in meters and export one GLB.

Game axes: X east, Y up, Z north-negative. Blender is Z-up, so a game
point (x, y, z) is placed at (x, -z, y). glTF export converts back to Y-up.

Textures are Poly Haven CC0 where named, or generated in this script.
Run with Blender 5.2 or newer:
  blender --background --python tools/build_bellhollow.py
"""

import math
import os
import random

import bmesh
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX = os.path.join(ROOT, "public", "textures")
GEN = os.path.join(TEX, "generated")
OUT = os.path.join(ROOT, "public", "models", "bellhollow.glb")
os.makedirs(GEN, exist_ok=True)
os.makedirs(os.path.dirname(OUT), exist_ok=True)

random.seed(7)


def noise(x, y):
    n = (int(x) * 374761393 + int(y) * 668265263) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n >> 8) & 0xFFFFFF) / 0xFFFFFF


def save_image(name, w, h, pixel):
    path = os.path.join(GEN, name)
    img = bpy.data.images.new(name, w, h, alpha=False)
    buf = [0.0] * (w * h * 4)
    for y in range(h):
        for x in range(w):
            r, g, b = pixel(x, y, w, h)
            i = (y * w + x) * 4
            buf[i] = r
            buf[i + 1] = g
            buf[i + 2] = b
            buf[i + 3] = 1.0
    img.pixels.foreach_set(buf)
    img.filepath_raw = path
    img.file_format = "JPEG"
    img.save()
    return path


def make_textures():
    def plaster(x, y, w, h):
        n = noise(x // 3, y // 3) * 0.08 + noise(x, y) * 0.03
        dirt = max(0, 1 - y / (h * 0.22)) * 0.18
        return (0.78 - dirt + n, 0.72 - dirt + n * 0.8, 0.62 - dirt * 0.7)

    def clay(x, y, w, h):
        row = (y // 10) % 2
        seam = y % 10 < 1 or (x + row * 8) % 16 < 1
        n = noise(x, y) * 0.06
        if seam:
            return (0.28, 0.14, 0.1)
        return (0.55 + n, 0.22 + n * 0.4, 0.16)

    def timber(x, y, w, h):
        grain = 0.04 * math.sin(y * 0.35) + noise(x // 2, y // 8) * 0.08
        knot = noise(x // 6, y // 6)
        if knot > 0.92:
            grain += 0.12
        return (0.38 + grain, 0.24 + grain * 0.6, 0.13)

    def dirt(x, y, w, h):
        n = noise(x // 2, y // 2) * 0.12 + noise(x, y) * 0.05
        return (0.34 + n, 0.28 + n * 0.7, 0.16)

    def grass(x, y, w, h):
        n = noise(x, y) * 0.15
        patch = noise(x // 8, y // 8)
        return (0.22 + n, 0.38 + patch * 0.12 + n, 0.16)

    def cloth(x, y, w, h):
        weave = 0.04 if (x // 2 + y // 2) % 2 == 0 else 0
        n = noise(x, y) * 0.05
        return (0.48 + weave + n, 0.16 + n, 0.2)

    def mark(x, y, w, h):
        cx, cy = w * 0.5, h * 0.46
        dx, dy = (x - cx) / w, (y - cy) / h
        bell = (dx * dx) / 0.055 + ((dy + 0.02) * (dy + 0.02)) / 0.12 < 1 and dy < 0.16
        clapper = abs(dx) < 0.025 and 0.02 < dy < 0.26
        band = y < h * 0.1 or y > h * 0.9
        if band:
            return (0.25, 0.14, 0.09)
        if bell or clapper:
            return (0.18, 0.13, 0.1)
        n = noise(x, y) * 0.04
        return (0.74 + n, 0.66 + n, 0.5)

    paths = {
        "plaster": save_image("plaster.jpg", 512, 512, plaster),
        "clay": save_image("clay.jpg", 512, 256, clay),
        "timber": save_image("timber.jpg", 512, 512, timber),
        "dirt": save_image("dirt.jpg", 512, 512, dirt),
        "grass": save_image("grass.jpg", 512, 512, grass),
        "cloth": save_image("cloth.jpg", 256, 256, cloth),
        "mark": save_image("mark.jpg", 256, 128, mark),
    }
    paths["stone"] = os.path.join(TEX, "stone_diff.jpg")
    paths["stone_n"] = os.path.join(TEX, "stone_nor.jpg")
    paths["stone_r"] = os.path.join(TEX, "stone_rough.jpg")
    paths["cobble"] = os.path.join(TEX, "cobble_diff.jpg")
    paths["cobble_n"] = os.path.join(TEX, "cobble_nor.jpg")
    paths["cobble_r"] = os.path.join(TEX, "cobble_rough.jpg")
    paths["slate"] = os.path.join(TEX, "slate_diff.jpg")
    paths["slate_n"] = os.path.join(TEX, "slate_nor.jpg")
    return paths


PATHS = make_textures()
MATS = {}
GROUPS = {}


def material(name, albedo, rough=0.72, normal=None, roughness_map=None, alpha=1, emit=0, color=(1, 1, 1)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    if alpha < 1:
        # Blender 4.2+ / 5.x replaced blend_method with the surface render method.
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "BLENDED"
        else:
            m.blend_method = "BLEND"
            m.show_transparent_back = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
    if emit:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*color, 1)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emit
    if albedo:
        img = bpy.data.images.load(albedo)
        if img.size[0] > 1024:
            img.scale(1024, 1024)
        img.pack()
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if normal and os.path.exists(normal):
        img = bpy.data.images.load(normal)
        img.colorspace_settings.name = "Non-Color"
        if img.size[0] > 1024:
            img.scale(1024, 1024)
        img.pack()
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.55
        nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    if roughness_map and os.path.exists(roughness_map):
        img = bpy.data.images.load(roughness_map)
        img.colorspace_settings.name = "Non-Color"
        if img.size[0] > 1024:
            img.scale(1024, 1024)
        img.pack()
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])
    MATS[name] = m
    GROUPS[name] = []
    return m


def boot_materials():
    material("stone", PATHS["stone"], 0.82, PATHS["stone_n"], PATHS["stone_r"])
    material("plaster", PATHS["plaster"], 0.86)
    material("timber", PATHS["timber"], 0.7)
    material("clay", PATHS["clay"], 0.64)
    material("slate", PATHS["slate"], 0.55, PATHS["slate_n"])
    material("cobble", PATHS["cobble"], 0.9, PATHS["cobble_n"], PATHS["cobble_r"])
    material("dirt", PATHS["dirt"], 0.95)
    material("grass", PATHS["grass"], 0.9)
    material("cloth", PATHS["cloth"], 0.8)
    material("sign", PATHS["mark"], 0.75)
    material("glass", None, 0.08, alpha=0.35, color=(0.65, 0.85, 0.75))
    material("water", None, 0.12, alpha=0.62, color=(0.15, 0.42, 0.55))
    material("metal", None, 0.35, color=(0.22, 0.2, 0.18))
    material("leaf", PATHS["grass"], 0.8, color=(0.7, 0.85, 0.55))
    material("glow", None, 0.4, emit=6, color=(1.0, 0.62, 0.28))
    material("bottle", None, 0.15, alpha=0.55, emit=0.4, color=(0.35, 0.75, 0.55))


def add(kind, gx, gy, gz, sx, sy, sz, rot=(0.0, 0.0, 0.0), primitive="cube"):
    loc = (gx, -gz, gy)
    if primitive == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
        ob = bpy.context.active_object
        ob.scale = (max(0.02, sx), max(0.02, sz), max(0.02, sy))
    elif primitive == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=1, vertices=10, location=loc)
        ob = bpy.context.active_object
        ob.scale = (max(0.02, sx), max(0.02, sx), max(0.02, sy))
    elif primitive == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=10, ring_count=6, location=loc)
        ob = bpy.context.active_object
        ob.scale = (max(0.02, sx), max(0.02, sz), max(0.02, sy))
    else:
        raise ValueError(primitive)
    ob.rotation_euler = rot
    ob.data.materials.append(MATS[kind])
    GROUPS[kind].append(ob)
    return ob


def spans(a0, a1, holes):
    cursor = a0
    out = []
    for center, gap in sorted(holes, key=lambda h: h[0]):
        lo = center - gap / 2
        hi = center + gap / 2
        if lo > cursor + 0.25:
            out.append((cursor, min(lo, a1)))
        cursor = max(cursor, hi)
    if a1 > cursor + 0.25:
        out.append((cursor, a1))
    return [(s, e) for s, e in out if e - s > 0.25]


def window(x, z, y, outward, wall):
    """A framed window proud of the plaster, so it is not buried in the wall."""
    ox, oz = outward
    face = 0.3
    px = x + ox * face
    pz = z + oz * face
    along_x = abs(oz) > abs(ox)
    recess_w, recess_d = (0.92, 0.08) if along_x else (0.08, 0.92)
    glass_w, glass_d = (0.62, 0.03) if along_x else (0.03, 0.62)
    frame_w, frame_d = (1.08, 0.1) if along_x else (0.1, 1.08)
    sill_w, sill_d = (1.15, 0.18) if along_x else (0.18, 1.15)
    shut_w, shut_d = (0.22, 0.06) if along_x else (0.06, 0.22)
    add("timber", px, y + 0.58, pz, recess_w, 1.15, recess_d)
    add("glass", px + ox * 0.06, y + 0.62, pz + oz * 0.06, glass_w, 0.86, glass_d)
    add("stone", px + ox * 0.1, y, pz + oz * 0.1, sill_w, 0.09, sill_d)
    if along_x:
        add("timber", px - 0.48, y + 0.58, pz + oz * 0.08, 0.1, 1.22, 0.1)
        add("timber", px + 0.48, y + 0.58, pz + oz * 0.08, 0.1, 1.22, 0.1)
        add("timber", px, y + 1.16, pz + oz * 0.08, 1.05, 0.1, 0.1)
        add("timber", px - 0.72, y + 0.58, pz + oz * 0.12, shut_w, 1.05, shut_d)
        add("timber", px + 0.72, y + 0.58, pz + oz * 0.12, shut_w, 1.05, shut_d)
    else:
        add("timber", px + ox * 0.08, y + 0.58, pz - 0.48, 0.1, 1.22, 0.1)
        add("timber", px + ox * 0.08, y + 0.58, pz + 0.48, 0.1, 1.22, 0.1)
        add("timber", px + ox * 0.08, y + 1.16, pz, 0.1, 0.1, 1.05)
        add("timber", px + ox * 0.12, y + 0.58, pz - 0.72, shut_w, 1.05, shut_d)
        add("timber", px + ox * 0.12, y + 0.58, pz + 0.72, shut_w, 1.05, shut_d)


def wall_along_x(x0, x1, z, h, thick, kind, holes, outward):
    for s, e in spans(x0, x1, holes):
        mid = (s + e) / 2
        length = e - s
        add("stone", mid, 0.22, z, length, 0.44, thick + 0.06)
        add(kind, mid, 0.4 + (h - 0.4) / 2, z, length, h - 0.4, thick)
        add("timber", mid, h - 0.08, z, length, 0.16, thick + 0.08)
        if length > 2.15:
            window(mid, z, 1.15, outward, kind)


def wall_along_z(z0, z1, x, h, thick, kind, holes, outward):
    for s, e in spans(z0, z1, holes):
        mid = (s + e) / 2
        length = e - s
        add("stone", x, 0.22, mid, thick + 0.06, 0.44, length)
        add(kind, x, 0.4 + (h - 0.4) / 2, mid, thick, h - 0.4, length)
        add("timber", x, h - 0.08, mid, thick + 0.08, 0.16, length)
        if length > 2.15:
            window(x, mid, 1.15, outward, kind)


def gable_roof(x0, z0, x1, z1, y0, kind):
    dx = x1 - x0
    dz = z1 - z0
    overhang = 0.42
    rise = max(1.15, min(abs(dx), abs(dz)) * 0.34)
    if abs(dx) >= abs(dz):
        half = abs(dz) / 2 + overhang
        slope = math.hypot(half, rise)
        angle = math.atan2(rise, half)
        length = abs(dx) + overhang * 2
        cx = (x0 + x1) / 2
        zmid = (z0 + z1) / 2
        add(kind, cx, y0 + rise * 0.5, (zmid + z1 + overhang) / 2 if z1 > z0 else (zmid + z0 - overhang) / 2, length, 0.14, slope, rot=(angle if z1 > zmid else -angle, 0, 0))
        add(kind, cx, y0 + rise * 0.5, (zmid + z0 - overhang) / 2 if z0 < zmid else (zmid + z1 + overhang) / 2, length, 0.14, slope, rot=(-angle if z0 < zmid else angle, 0, 0))
        # The formula above is messy if z1>z0 which we guarantee. Redo cleanly.
    # Clean placement, assuming x0<x1 and z0<z1.
    x0, x1 = min(x0, x1), max(x0, x1)
    z0, z1 = min(z0, z1), max(z0, z1)
    # Remove the speculative adds by not using them. Recompute below only.
    return


def roof(x0, z0, x1, z1, y0, kind):
    x0, x1 = min(x0, x1), max(x0, x1)
    z0, z1 = min(z0, z1), max(z0, z1)
    dx = x1 - x0
    dz = z1 - z0
    overhang = 0.45
    rise = max(1.05, min(dx, dz) * 0.32)
    if dx >= dz:
        half = dz / 2 + overhang
        slope = math.hypot(half, rise)
        angle = math.atan2(rise, half)
        length = dx + overhang * 2
        cx = (x0 + x1) / 2
        zmid = (z0 + z1) / 2
        add(kind, cx, y0 + rise * 0.45, zmid + half * 0.5, length, 0.16, slope, rot=(angle, 0, 0))
        add(kind, cx, y0 + rise * 0.45, zmid - half * 0.5, length, 0.16, slope, rot=(-angle, 0, 0))
        add("timber", cx, y0 + rise + 0.06, zmid, length, 0.14, 0.18)
        add("plaster", x0 - 0.02, y0 + rise * 0.28, zmid, 0.1, rise * 0.5, dz * 0.7)
        add("plaster", x1 + 0.02, y0 + rise * 0.28, zmid, 0.1, rise * 0.5, dz * 0.7)
    else:
        half = dx / 2 + overhang
        slope = math.hypot(half, rise)
        angle = math.atan2(rise, half)
        length = dz + overhang * 2
        cz = (z0 + z1) / 2
        xmid = (x0 + x1) / 2
        add(kind, xmid + half * 0.5, y0 + rise * 0.45, cz, slope, 0.16, length, rot=(0, angle, 0))
        add(kind, xmid - half * 0.5, y0 + rise * 0.45, cz, slope, 0.16, length, rot=(0, -angle, 0))
        add("timber", xmid, y0 + rise + 0.06, cz, 0.18, 0.14, length)
        add("plaster", xmid, y0 + rise * 0.28, z0 - 0.02, dx * 0.7, rise * 0.5, 0.1)
        add("plaster", xmid, y0 + rise * 0.28, z1 + 0.02, dx * 0.7, rise * 0.5, 0.1)


def house(x0, z0, x1, z1, h, wall, roof_kind, doors, interior):
    x0, x1 = min(x0, x1), max(x0, x1)
    z0, z1 = min(z0, z1), max(z0, z1)
    t = 0.4
    def holes(side):
        return [(d["at"], d.get("gap", 1.7)) for d in doors if d["side"] == side]

    wall_along_x(x0, x1, z0, h, t, wall, holes("n"), (0, -1))
    wall_along_x(x0, x1, z1, h, t, wall, holes("s"), (0, 1))
    wall_along_z(z0, z1, x0, h, t, wall, holes("w"), (-1, 0))
    wall_along_z(z0, z1, x1, h, t, wall, holes("e"), (1, 0))
    for px, pz in ((x0, z0), (x1, z0), (x0, z1), (x1, z1)):
        add("timber", px, h * 0.5, pz, 0.28, h, 0.28)
    add("timber", (x0 + x1) / 2, 0.06, (z0 + z1) / 2, (x1 - x0) - 0.8, 0.08, (z1 - z0) - 0.8)
    add("timber", (x0 + x1) / 2, h - 0.12, (z0 + z1) / 2, (x1 - x0) - 1.0, 0.08, (z1 - z0) - 1.0)
    roof(x0, z0, x1, z1, h, roof_kind)
    for door in doors:
        swung_door(x0, z0, x1, z1, door)
    interior(x0, z0, x1, z1, h)


def swung_door(x0, z0, x1, z1, door):
    gap = door.get("gap", 1.7)
    at = door["at"]
    side = door["side"]
    if side == "n":
        add("timber", at + gap * 0.28, 1.15, z0 + 0.35, 0.08, 2.15, gap * 0.7)
    elif side == "s":
        add("timber", at - gap * 0.28, 1.15, z1 - 0.35, 0.08, 2.15, gap * 0.7)
    elif side == "w":
        add("timber", x0 + 0.35, 1.15, at + gap * 0.28, gap * 0.7, 2.15, 0.08)
    else:
        add("timber", x1 - 0.35, 1.15, at - gap * 0.28, gap * 0.7, 2.15, 0.08)


def shop_interior(x0, z0, x1, z1, h):
    add("timber", x0 + 1.35, 1.0, (z0 + z1) / 2, 0.6, 1.05, (z1 - z0) - 2.2)
    add("timber", x0 + 1.35, 1.65, (z0 + z1) / 2, 0.55, 0.08, (z1 - z0) - 2.4)
    add("cloth", x0 + 1.35, 1.78, (z0 + z1) / 2 - 0.4, 0.4, 0.12, 0.35)
    add("timber", (x0 + x1) / 2 + 0.4, 0.42, z1 - 1.15, (x1 - x0) - 3.2, 0.75, 0.65)
    add("timber", x1 - 1.15, 0.32, z0 + 1.15, 0.55, 0.55, 0.55)
    add("bottle", x0 + 1.35, 1.9, (z0 + z1) / 2 + 0.5, 0.08, 0.22, 0.08, primitive="cyl")
    add("glow", (x0 + x1) / 2, h - 0.4, (z0 + z1) / 2, 0.28, 0.36, 0.28)


def forge_interior(x0, z0, x1, z1, h):
    add("stone", x1 - 1.7, 0.65, z0 + 1.6, 1.6, 1.2, 1.3)
    add("glow", x1 - 1.7, 1.1, z0 + 1.6, 0.8, 0.4, 0.55)
    add("metal", x1 - 1.7, 1.5, z0 + 1.6, 0.16, 0.85, 0.16)
    add("metal", x1 - 2.5, 0.45, z0 + 1.6, 0.55, 0.7, 0.35)
    add("timber", x0 + 1.5, 0.9, (z0 + z1) / 2, 0.75, 0.95, 2.6)
    add("timber", x0 + 1.5, 1.45, (z0 + z1) / 2, 0.9, 0.08, 2.4)
    add("metal", x0 + 1.5, 1.58, (z0 + z1) / 2 - 0.6, 0.35, 0.08, 0.12)
    add("timber", (x0 + x1) / 2, 0.38, z1 - 1.25, 1.8, 0.55, 0.7)
    add("glow", (x0 + x1) / 2, h - 0.45, (z0 + z1) / 2, 0.24, 0.32, 0.24)


def apothecary_interior(x0, z0, x1, z1, h):
    # Shelves stay on the north wall, west of the privacy screen that crosses x=48.
    for x in (x0 + 2.0, x0 + 4.6):
        for upright in (-0.95, 0.95):
            add("timber", x + upright, 1.0, z0 + 0.7, 0.08, 1.85, 0.08)
        for shelf_y in (0.5, 1.05, 1.55):
            add("timber", x, shelf_y, z0 + 1.05, 2.05, 0.06, 0.42)
        add("bottle", x - 0.45, 0.72, z0 + 1.05, 0.1, 0.28, 0.1, primitive="cyl")
        add("bottle", x + 0.2, 0.7, z0 + 1.05, 0.09, 0.24, 0.09, primitive="cyl")
        add("bottle", x - 0.15, 1.28, z0 + 1.05, 0.1, 0.3, 0.1, primitive="cyl")
        add("bottle", x + 0.45, 1.26, z0 + 1.05, 0.08, 0.22, 0.08, primitive="cyl")
        add("bottle", x, 1.78, z0 + 1.05, 0.09, 0.26, 0.09, primitive="cyl")
    add("timber", 45.2, 0.78, -6.2, 1.8, 0.9, 0.9)
    add("bottle", 44.7, 1.38, -6.0, 0.1, 0.24, 0.1, primitive="cyl")
    add("leaf", 45.7, 1.32, -6.15, 0.32, 0.14, 0.22)
    add("dirt", 43.2, 0.28, -9.2, 0.45, 0.4, 0.45, primitive="cyl")
    add("leaf", 43.2, 0.62, -9.2, 0.28, 0.28, 0.28, primitive="sphere")
    add("glow", 45, h - 0.38, -6.5, 0.3, 0.38, 0.3)


def mill_interior(x0, z0, x1, z1, h):
    add("timber", 70, 1.45, 75.2, 0.32, 2.7, 0.32)
    add("timber", 74, 2.35, 75.2, 8, 0.24, 0.28)
    add("timber", 76.5, 2.05, 76, 6.2, 0.22, 0.22)
    add("timber", 83.6, 2.05, 76, 2.4, 0.2, 0.2)
    add("cloth", 67.2, 0.42, 74.2, 0.75, 0.7, 0.55)
    add("cloth", 68.4, 0.55, 74.6, 0.6, 0.85, 0.5)
    add("cloth", 67.6, 0.95, 74.4, 0.5, 0.45, 0.45)
    add("timber", 71.5, 0.85, 74.4, 1.6, 0.9, 0.7)
    add("timber", 74, 2.95, 80, 11.2, 0.18, 5.0)
    add("cloth", 76, 3.4, 80.4, 0.7, 0.55, 0.5)
    add("timber", 70.5, 3.4, 81.2, 1.1, 0.55, 0.55)
    add("glow", 68, h - 0.5, 74.5, 0.24, 0.32, 0.24)


def shed_interior(x0, z0, x1, z1, h):
    add("timber", x1 - 1.2, 0.4, z1 - 1.2, 0.7, 0.7, 0.7)
    add("timber", x1 - 1.3, 0.85, z1 - 1.15, 0.45, 0.35, 0.45)
    add("timber", x0 + 1.3, 0.55, (z0 + z1) / 2, 0.5, 0.9, 1.4)
    add("glow", (x0 + x1) / 2, h - 0.45, (z0 + z1) / 2, 0.18, 0.25, 0.18)


def garden_interior(x0, z0, x1, z1, h):
    add("timber", x0 + 1.35, 0.85, (z0 + z1) / 2, 0.7, 0.95, (z1 - z0) - 2.0)
    add("dirt", x1 - 1.3, 0.32, z0 + 1.4, 0.5, 0.45, 0.5, primitive="cyl")
    add("leaf", x1 - 1.3, 0.7, z0 + 1.4, 0.32, 0.32, 0.32, primitive="sphere")
    add("dirt", x1 - 1.3, 0.28, z1 - 1.4, 0.42, 0.4, 0.42, primitive="cyl")
    add("leaf", x1 - 1.3, 0.6, z1 - 1.4, 0.26, 0.28, 0.26, primitive="sphere")
    add("glow", (x0 + x1) / 2, h - 0.42, (z0 + z1) / 2, 0.2, 0.28, 0.2)


def balcony(x, z, w, d, y=3.05):
    add("timber", x, y, z, w, 0.12, d)
    add("timber", x, y + 0.55, z - d / 2, w, 0.9, 0.08)
    add("timber", x - w / 2, y + 0.45, z, 0.08, 0.8, d)
    add("timber", x + 0.4, y + 0.38, z + d * 0.2, 0.7, 0.42, 0.4)
    add("dirt", x - 0.7, y + 0.22, z + 0.4, 0.4, 0.28, 0.4, primitive="cyl")
    add("leaf", x - 0.7, y + 0.5, z + 0.4, 0.28, 0.28, 0.28, primitive="sphere")


def stall(x, z):
    add("timber", x, 0.55, z, 2.2, 1.05, 1.2)
    add("cloth", x, 2.15, z, 2.6, 0.08, 1.8, rot=(0.35, 0, 0))
    add("timber", x - 1.05, 1.15, z - 0.55, 0.08, 2.2, 0.08)
    add("timber", x + 1.05, 1.15, z - 0.55, 0.08, 2.2, 0.08)
    add("timber", x, 1.15, z, 0.35, 0.28, 0.35)


def tree(x, z, h=4.2):
    add("timber", x, h * 0.22, z, 0.18, h * 0.45, 0.18, primitive="cyl")
    add("leaf", x, h * 0.62, z, h * 0.28, h * 0.42, h * 0.28, primitive="sphere")
    add("leaf", x + 0.35, h * 0.5, z - 0.2, h * 0.18, h * 0.28, h * 0.18, primitive="sphere")


def lantern(x, z, y=2.4):
    add("metal", x, y * 0.5, z, 0.08, y, 0.08)
    add("metal", x, y, z, 0.35, 0.08, 0.08)
    add("glow", x + 0.22, y - 0.05, z, 0.16, 0.22, 0.16)


def barrel(x, z):
    add("timber", x, 0.38, z, 0.28, 0.7, 0.28, primitive="cyl")
    add("metal", x, 0.55, z, 0.3, 0.05, 0.3, primitive="cyl")


def crate(x, z):
    add("timber", x, 0.32, z, 0.58, 0.58, 0.58)


def sign(x, z, y=2.5, sx=1.1, sz=0.08):
    add("sign", x, y, z, sx, 0.62, sz)
    add("metal", x, y - 0.5, z, 0.06, 0.75, 0.06)


def herb(x, z):
    add("dirt", x, 0.12, z, 1.1, 0.18, 0.7)
    add("leaf", x, 0.35, z, 0.7, 0.35, 0.08)
    add("leaf", x, 0.32, z, 0.08, 0.32, 0.6)


def bridge(x, z):
    add("cobble", x, 0.12, z, 3.6, 0.16, 6.2)
    add("stone", x - 1.5, 0.45, z, 0.28, 0.7, 6.2)
    add("stone", x + 1.5, 0.45, z, 0.28, 0.7, 6.2)


def wheel(x, z):
    add("timber", x, 2.1, z, 1.7, 1.7, 0.25, primitive="cyl")
    add("timber", x, 2.1, z, 0.18, 3.3, 0.18)
    add("timber", x, 2.1, z, 3.3, 0.18, 0.18)
    for i in range(8):
        a = i * math.pi / 4
        add("timber", x + math.cos(a) * 1.55, 2.1 + math.sin(a) * 1.55, z, 0.12, 0.45, 0.35)


def fountain():
    add("stone", 0, 0.35, 0, 3.2, 0.7, 3.2, primitive="cyl")
    add("stone", 0, 1.15, 0, 1.1, 1.5, 1.1, primitive="cyl")
    add("water", 0, 0.72, 0, 2.3, 0.08, 2.3, primitive="cyl")


def arch(gx, gz, rot_z):
    """Upper half of a torus, so the opening reads as an arch rather than a ring."""
    bpy.ops.mesh.primitive_torus_add(
        major_radius=1.7,
        minor_radius=0.22,
        major_segments=24,
        minor_segments=8,
        location=(gx, -gz, 0.08),
        rotation=(math.pi / 2, 0, rot_z),
    )
    ob = bpy.context.active_object
    ob.data.materials.append(MATS["stone"])
    bpy.ops.object.mode_set(mode="EDIT")
    bm = bmesh.from_edit_mesh(ob.data)
    world = ob.matrix_world
    doomed = [v for v in bm.verts if (world @ v.co).z < 0.2]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    bmesh.update_edit_mesh(ob.data)
    bpy.ops.object.mode_set(mode="OBJECT")
    GROUPS["stone"].append(ob)
    span_x = abs(rot_z) < 0.2
    if span_x:
        add("stone", gx - 1.55, 1.15, gz, 0.46, 2.3, 0.5)
        add("stone", gx + 1.55, 1.15, gz, 0.46, 2.3, 0.5)
    else:
        add("stone", gx, 1.15, gz - 1.55, 0.5, 2.3, 0.46)
        add("stone", gx, 1.15, gz + 1.55, 0.5, 2.3, 0.46)


def flight(x, z, direction, axis, steps, width=1.7):
    """Stone treads on the same rise and run as the walkable stair collision."""
    rise = 0.3
    run = 0.7
    for i in range(1, steps + 1):
        h = round(i * rise, 2)
        along = direction * (i - 0.5) * run
        px = x + along if axis == "x" else x
        pz = z + along if axis == "z" else z
        sx = run * 0.98 if axis == "x" else width
        sz = run * 0.98 if axis == "z" else width
        add("stone", px, h - rise * 0.5, pz, sx, rise * 0.92, sz)


def run_wall(x0, z0, x1, z1, thick, h, kind, holes):
    horiz = abs(x1 - x0) >= abs(z1 - z0)
    a0 = min(x0, x1) if horiz else min(z0, z1)
    a1 = max(x0, x1) if horiz else max(z0, z1)
    fixed = (z0 + z1) / 2 if horiz else (x0 + x1) / 2
    for start, end in spans(a0, a1, holes):
        mid = (start + end) / 2
        length = end - start
        if horiz:
            add(kind, mid, h * 0.5, fixed, length, h, thick)
            add("stone", mid, h + 0.1, fixed, length + 0.12, 0.18, thick + 0.18)
        else:
            add(kind, fixed, h * 0.5, mid, thick, h, length)
            add("stone", fixed, h + 0.1, mid, thick + 0.18, 0.18, length + 0.12)


def screen(x, z, w, d, h=4.4):
    add("stone", x, h * 0.5, z, w, h, d)
    add("slate", x, h + 0.1, z, w + 0.25, 0.16, d + 0.25)


def cart(x, z):
    add("timber", x, 0.55, z, 2.05, 0.4, 1.15)
    add("timber", x, 0.9, z - 0.48, 2.05, 0.55, 0.1)
    add("timber", x - 0.85, 0.28, z + 0.35, 0.28, 0.5, 0.12)
    add("timber", x + 0.85, 0.28, z + 0.35, 0.28, 0.5, 0.12)


def column(x, z, h=3.5):
    add("stone", x, h * 0.5, z, 0.55, h, 0.55, primitive="cyl")
    add("stone", x, h + 0.12, z, 0.8, 0.22, 0.8)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    boot_materials()

    # Ground. Cobbles in the streets, grass in the yards, dirt by the canal.
    add("cobble", 0, 0.01, 0, 170, 0.04, 170)
    add("grass", -72, 0.03, -70, 26, 0.05, 24)
    add("grass", -70, 0.03, 70, 26, 0.05, 22)
    add("dirt", 72, 0.03, -72, 24, 0.05, 24)
    add("grass", 58, 0.03, 8, 26, 0.05, 20)
    add("dirt", 8, 0.03, 67, 100, 0.04, 8)

    # Representative market street, then the same kit across every district.
    house(-60, -14, -48, -2, 3.35, "plaster", "clay", [{"side": "e", "at": -8}, {"side": "n", "at": -54}], shop_interior)
    balcony(-45.6, -8, 3.4, 5.2, 3.05)
    house(-46, 2, -36, 14, 3.3, "plaster", "clay", [{"side": "w", "at": 8}, {"side": "s", "at": -41}], shop_interior)
    for sx, sz in ((-58, 4), (-52, 6), (-40, -6), (-36, 0)):
        stall(sx, sz)
    for px, pz in ((-57, -1), (-50, 0.5), (-43, -1), (-38, 1)):
        barrel(px, pz)
        crate(px + 0.7, pz + 0.4)
    lantern(-54, -1)
    lantern(-42, 1)
    sign(-48.2, -8, 2.7, 1.3, 0.08)
    sign(-46.2, 2.2, 2.6, 0.08, 1.0)
    flight(-46.2, -2.2, 1, "z", 10, 1.6)
    # Covered alley between the two shops. Posts sit off the stall row.
    add("cloth", -49, 2.85, 0, 3.4, 0.06, 4.2)
    for px, pz in ((-50.4, -1.4), (-47.6, -1.4), (-50.4, 1.4), (-47.6, 1.4)):
        add("timber", px, 1.45, pz, 0.12, 2.7, 0.12)
    herb(-55, -12)
    herb(-44, 12)

    house(-82, -80, -70, -70, 3.15, "plaster", "clay", [{"side": "e", "at": -75}, {"side": "s", "at": -76}], shed_interior)
    for tx, tz, th in ((-68, -78, 4.6), (-63, -76, 3.8), (-80, -63, 4.1), (-66, -74, 3.4), (-76, -66, 4.4)):
        tree(tx, tz, th)
    crate(-78, -66)
    barrel(-76, -67)
    add("stone", -66, 0.57, -76, 1.1, 1.15, 8)
    add("stone", -74, 0.55, -64.5, 8, 1.1, 1.0)
    cart(-78, -66)
    tree(-78, -48, 4.0)
    tree(-58, -82, 3.6)

    house(66, -82, 82, -70, 3.5, "timber", "slate", [{"side": "w", "at": -76}, {"side": "s", "at": 78}], forge_interior)
    add("timber", 74, 1.6, -76, 0.28, 3.2, 0.16)
    house(70, -68, 82, -60, 3.15, "timber", "slate", [{"side": "w", "at": -64}], shed_interior)
    for px, pz in ((64, -74), (63, -78), (68, -64)):
        crate(px, pz)
    add("timber", 70, 0.52, -76, 2.2, 1.05, 1.1)
    cart(64, -74)
    tree(78, -50, 3.8)

    house(40, -12, 54, 0, 3.3, "plaster", "clay", [{"side": "w", "at": -6}, {"side": "e", "at": -6}], apothecary_interior)
    # Greenhouse frame and glass. Panes do not match the solid posts.
    for x in (56, 68):
        for z in (-2, 10):
            add("timber", x, 1.6, z, 0.28, 3.2, 0.28)
    add("glass", 62, 1.45, -2, 12, 2.5, 0.06)
    add("glass", 62, 1.45, 10, 12, 2.5, 0.06)
    add("glass", 56, 1.45, 4, 0.06, 2.5, 12)
    add("glass", 68, 1.45, 4, 0.06, 2.5, 12)
    add("timber", 62, 1.6, 4, 0.16, 3.0, 8)
    add("timber", 62, 1.6, 4, 8, 3.0, 0.16)
    for hx, hz in ((58, 2), (66, 6), (60, 8), (64, 1)):
        herb(hx, hz)
    add("timber", 60, 0.28, 7.2, 2.6, 0.42, 0.85)
    add("dirt", 60, 0.52, 7.2, 2.3, 0.1, 0.6)
    add("leaf", 60, 0.72, 7.2, 2.0, 0.28, 0.45)
    herb(48, 6)
    herb(52, 8)
    herb(60, 14)
    add("stone", 48, 0.52, 6, 8, 1.05, 1)
    add("stone", 60, 0.52, 14, 10, 1.05, 1)
    add("stone", 66, 0.52, -8, 1, 1.05, 6)

    house(-82, 68, -72, 78, 3.15, "plaster", "clay", [{"side": "n", "at": -77}, {"side": "e", "at": 73}], garden_interior)
    for hx, hz in ((-68, 70), (-64, 74), (-66, 66), (-72, 64), (-60, 68)):
        herb(hx, hz)
    tree(-64, 78, 3.6)
    tree(-68, 66, 3.3)
    add("stone", -66, 0.52, 74, 1, 1.05, 10)
    add("stone", -74, 0.52, 64, 10, 1.05, 1)
    tree(-78, 48, 3.7)

    house(62, 72, 82, 84, 3.55, "timber", "slate", [{"side": "n", "at": 72}, {"side": "w", "at": 78}], mill_interior)
    wheel(85.2, 76)
    for bx in (-22, 4, 32):
        bridge(bx, 67)
    run_wall(-46, 64.5, 50, 64.5, 0.45, 1.05, "stone", [(-22, 3.4), (4, 3.4), (32, 3.4)])
    run_wall(-46, 69.5, 50, 69.5, 0.45, 1.05, "stone", [(-22, 3.4), (4, 3.4), (32, 3.4)])
    add("water", 2, 0.05, 67, 96, 0.08, 5.2)
    flight(64.2, 76, 1, "x", 10, 1.7)
    lantern(8, 62, 2.2)

    house(-4.2, -54, 4.2, -46, 7.2, "stone", "slate", [{"side": "s", "at": 0}, {"side": "w", "at": -50}], shed_interior)
    add("stone", 0, 4.95, -43.2, 11, 0.28, 3.2)
    add("timber", 0, 5.55, -43.2, 10.4, 0.85, 0.08)
    flight(-16.5, -50, 1, "x", 17, 1.8)
    flight(16.5, -50, -1, "x", 17, 1.8)

    fountain()
    # Broken pier the player can mantle. Same footprint as MANTLE_LEDGE.
    add("stone", 12, 1.1, 4, 2.6, 2.2, 2.6)
    add("stone", 12, 2.32, 4, 2.9, 0.22, 2.9)
    for px, pz in ((-14, -14), (14, -14), (-14, 14), (14, 14), (-16, 0), (16, 0), (0, -16), (0, 16)):
        column(px, pz, 3.4)
    run_wall(-18, -20, 18, -20, 0.8, 3.4, "stone", [(-8, 4), (6, 3.5)])
    run_wall(-18, 20, 18, 20, 0.8, 3.4, "stone", [(-6, 4), (8, 3.5)])
    run_wall(-20, -18, -20, 18, 0.8, 3.4, "stone", [(-8, 4), (7, 4)])
    run_wall(20, -18, 20, 18, 0.8, 3.4, "stone", [(-7, 4), (8, 4)])
    for gx, gz, rot in (
        (-8, -20, 0), (6, -20, 0), (-6, 20, 0), (8, 20, 0),
        (-20, -8, math.pi / 2), (-20, 7, math.pi / 2),
        (20, -7, math.pi / 2), (20, 8, math.pi / 2),
    ):
        arch(gx, gz, rot)
    for gx, inner in ((17.2, 15.85), (-17.2, -15.85)):
        add("stone", gx, 2.88, 0, 2.3, 0.34, 17.4)
        add("timber", inner, 3.42, 0, 0.08, 0.8, 15.5)
    flight(17.2, 12, -1, "z", 10, 1.8)
    flight(17.2, -12, 1, "z", 10, 1.8)
    flight(-17.2, 12, -1, "z", 10, 1.8)
    flight(-17.2, -12, 1, "z", 10, 1.8)

    for x, z in ((-40, -40), (40, -40), (-40, 40), (40, 40)):
        add("cloth", x, 1.8, z, 0.7, 2.4, 0.7)
        add("glow", x, 2.6, z, 0.35, 0.2, 0.35)

    for x, z in ((-28, -30), (-8, -30), (12, -30), (30, -28), (-30, 28), (8, 30), (28, 28), (-30, 0), (30, 2), (0, -30), (0, 32)):
        cart(x, z)
        barrel(x + 1.3, z)
    screen(0, -72, 24, 8)
    screen(0, 74, 24, 10)
    screen(-69, 0, 12, 32)
    # East occluder stops at the apothecary walls so it does not fill that room.
    screen(52, 5.5, 8, 11)
    screen(55, -5.5, 2, 11)

    # Perimeter cliff wall, so the playable edge reads as stone.
    add("stone", 0, 3.2, -86, 172, 6.4, 2.2)
    add("stone", 0, 3.2, 86, 172, 6.4, 2.2)
    add("stone", -86, 3.2, 0, 2.2, 6.4, 172)
    add("stone", 86, 3.2, 0, 2.2, 6.4, 172)
    add("water", 48, 4, 96, 16, 12, 1.2)

    finish()


def finish():
    for name, objs in GROUPS.items():
        if not objs:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for ob in objs:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.cube_project(cube_size=2.2, correct_aspect=True)
        bpy.ops.object.mode_set(mode="OBJECT")
        ob.name = f"bellhollow_{name}"
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True, export_yup=True)
    print("WROTE", OUT, os.path.getsize(OUT))


if __name__ == "__main__":
    build()
