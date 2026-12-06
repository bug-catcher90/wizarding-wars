"""Surface looks for the wardrobe: procedural cloth, knit and leather baked to
textures in Blender, so the browser only has to draw them.

Each garment gets a throwaway Cycles material (colour, bump, the asset's own
normal map where it has one). Colour, ambient occlusion and tangent normals
are baked to PNG, compose_textures.py folds them into the JPEGs that ship
inside the GLB, and the garment ends up with one plain PBR material.
"""
from __future__ import annotations

import hashlib
import math
import struct
import subprocess
from pathlib import Path

import bmesh
import bpy

from common import ROOT

CACHE = ROOT / "character" / "build" / "wardrobe"
COMPOSE = Path(__file__).resolve().parent / "compose_textures.py"
VERSION = "8"


def log(msg: str) -> None:
    print(f"[looks] {msg}", flush=True)


# ── node helpers ────────────────────────────────────────────────────────────


class Graph:
    def __init__(self, name: str):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.nt = self.mat.node_tree
        self.bsdf = self.nt.nodes["Principled BSDF"]
        self.bsdf.inputs["Roughness"].default_value = 0.8
        self._coord = None

    def node(self, kind: str, **props):
        n = self.nt.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, a, b) -> None:
        self.nt.links.new(a, b)

    def coord(self, scale=1.0, rot=(0.0, 0.0, 0.0)):
        if self._coord is None:
            self._coord = self.node("ShaderNodeTexCoord")
        m = self.node("ShaderNodeMapping")
        m.inputs["Scale"].default_value = (scale, scale, scale) if isinstance(scale, (int, float)) else scale
        m.inputs["Rotation"].default_value = rot
        self.link(self._coord.outputs["Object"], m.inputs["Vector"])
        return m.outputs["Vector"]

    def noise(self, scale, detail=4.0, rough=0.55, coord_scale=1.0, rot=(0.0, 0.0, 0.0), stretch=None):
        n = self.node("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        self.link(self.coord(stretch if stretch else coord_scale, rot), n.inputs["Vector"])
        return n.outputs["Fac"]

    def ramp(self, fac, stops, constant=False):
        r = self.node("ShaderNodeValToRGB")
        cr = r.color_ramp
        cr.interpolation = "CONSTANT" if constant else "LINEAR"
        while len(cr.elements) < len(stops):
            cr.elements.new(0.5)
        for el, (pos, col) in zip(cr.elements, stops):
            el.position = pos
            el.color = (*col, 1.0) if len(col) == 3 else col
        self.link(fac, r.inputs["Fac"])
        return r.outputs["Color"]

    def mix(self, fac, a, b, blend="MIX"):
        m = self.node("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        for sock, val in ((m.inputs[0], fac), (m.inputs[6], a), (m.inputs[7], b)):
            if hasattr(val, "links"):
                self.link(val, sock)
            elif isinstance(val, (int, float)):
                sock.default_value = val
            else:
                sock.default_value = (*val, 1.0)
        return m.outputs[2]

    def math(self, op, a, b=None):
        m = self.node("ShaderNodeMath", operation=op)
        for sock, val in ((m.inputs[0], a), (m.inputs[1], b)):
            if val is None:
                continue
            if hasattr(val, "links"):
                self.link(val, sock)
            else:
                sock.default_value = val
        return m.outputs[0]

    def attribute(self, name: str):
        a = self.node("ShaderNodeAttribute", attribute_name=name)
        return a.outputs["Fac"]

    def position(self, axis: int):
        if self._coord is None:
            self._coord = self.node("ShaderNodeTexCoord")
        sep = self.node("ShaderNodeSeparateXYZ")
        self.link(self._coord.outputs["Object"], sep.inputs[0])
        return sep.outputs[axis]

    def color(self, value) -> None:
        if hasattr(value, "links"):
            self.link(value, self.bsdf.inputs["Base Color"])
        else:
            self.bsdf.inputs["Base Color"].default_value = (*value, 1.0)

    def surface(self, height=None, strength=0.3, distance=0.002, normal_map: Path | None = None, map_strength=1.0) -> None:
        normal = None
        if normal_map is not None:
            tex = self.node("ShaderNodeTexImage")
            tex.image = bpy.data.images.load(str(normal_map), check_existing=True)
            tex.image.colorspace_settings.name = "Non-Color"
            nm = self.node("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = map_strength
            self.link(tex.outputs["Color"], nm.inputs["Color"])
            normal = nm.outputs["Normal"]
        if height is not None:
            bump = self.node("ShaderNodeBump")
            bump.inputs["Strength"].default_value = strength
            bump.inputs["Distance"].default_value = distance
            self.link(height, bump.inputs["Height"])
            if normal is not None:
                self.link(normal, bump.inputs["Normal"])
            normal = bump.outputs["Normal"]
        if normal is not None:
            self.link(normal, self.bsdf.inputs["Normal"])


# ── mesh attributes ─────────────────────────────────────────────────────────


def edge_distance(obj, name: str, pick=None, limit=0.12) -> None:
    """Point attribute: distance to the open border (or the part of it
    `pick(world_position)` accepts). Straight-line distance to the border
    segments, so bands drawn from it run parallel to the edge."""
    import numpy as np

    mesh = obj.data
    mw = obj.matrix_world
    bm = bmesh.new()
    bm.from_mesh(mesh)
    segs = []
    for e in bm.edges:
        if not e.is_boundary:
            continue
        a, b = mw @ e.verts[0].co, mw @ e.verts[1].co
        if pick is None or (pick(a) and pick(b)):
            segs.append((a[:], b[:]))
    bm.free()
    pts = np.array([(mw @ v.co)[:] for v in mesh.vertices], dtype=np.float64)
    dist = np.full(len(pts), float(limit))
    for a, b in segs:
        a = np.array(a)
        ab = np.array(b) - a
        t = np.clip(((pts - a) @ ab) / max(float(ab @ ab), 1e-12), 0.0, 1.0)
        dist = np.minimum(dist, np.linalg.norm(pts - (a + t[:, None] * ab), axis=1))
    attr = mesh.attributes.get(name) or mesh.attributes.new(name, "FLOAT", "POINT")
    attr.data.foreach_set("value", dist.tolist())


# ── baking ──────────────────────────────────────────────────────────────────


def smart_uv(obj, margin=0.004, angle=66.0) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    mesh = obj.data
    while mesh.uv_layers:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    mesh.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def mesh_hash(obj, extra: str) -> str:
    h = hashlib.sha1()
    h.update(VERSION.encode())
    h.update(extra.encode())
    for v in obj.data.vertices:
        h.update(struct.pack("3f", round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4)))
    h.update(str(len(obj.data.polygons)).encode())
    return h.hexdigest()[:16]


def bake(obj, key: str, graphs, size: int, spec: str, ao=0.75, ao_samples=24, normal_size=None, ao_distance=10.0):
    """Bake `obj` with one Graph per material slot. Returns (base.jpg, normal.jpg)."""
    CACHE.mkdir(parents=True, exist_ok=True)
    digest = mesh_hash(obj, f"{key}|{size}|{normal_size}|{ao}|{ao_distance}|{spec}")
    base_jpg = CACHE / f"{key}_{digest}_base.jpg"
    normal_jpg = CACHE / f"{key}_{digest}_normal.jpg"
    if base_jpg.exists() and normal_jpg.exists():
        log(f"{key}: cached")
        return base_jpg, normal_jpg
    for old in CACHE.glob(f"{key}_*"):
        old.unlink()

    scn = bpy.context.scene
    scn.render.engine = "CYCLES"
    scn.cycles.device = "CPU"
    scn.cycles.use_denoising = False
    scn.render.bake.margin = 12
    if scn.world is None:
        scn.world = bpy.data.worlds.new("bake")
    # Short rays keep occlusion to real contact; long ones shade whole folds.
    scn.world.light_settings.distance = ao_distance
    scn.render.bake.use_clear = True
    hidden = {}
    for other in bpy.data.objects:
        if other.type == "MESH":
            hidden[other.name] = other.hide_render
            other.hide_render = other != obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    images = {}
    for kind, colorspace in (("color", "sRGB"), ("ao", "Non-Color"), ("normal", "Non-Color")):
        img = bpy.data.images.new(f"{key}_{kind}", size, size, alpha=False)
        img.colorspace_settings.name = colorspace
        images[kind] = img
    targets = []
    for g in graphs:
        node = g.node("ShaderNodeTexImage")
        targets.append(node)

    def run(kind: str, samples: int, **kwargs) -> Path:
        for g, node in zip(graphs, targets):
            node.image = images[kind]
            g.nt.nodes.active = node
        scn.cycles.samples = samples
        bpy.ops.object.bake(**kwargs)
        path = CACHE / f"{key}_{kind}.png"
        images[kind].filepath_raw = str(path)
        images[kind].file_format = "PNG"
        images[kind].save()
        return path

    color = run("color", 4, type="DIFFUSE", pass_filter={"COLOR"})
    occl = run("ao", ao_samples, type="AO")
    normal = run("normal", 4, type="NORMAL", normal_space="TANGENT")
    for g, node in zip(graphs, targets):
        g.nt.nodes.remove(node)
    for img in images.values():
        bpy.data.images.remove(img)
    for name, was in hidden.items():
        o = bpy.data.objects.get(name)
        if o is not None:
            o.hide_render = was
    subprocess.run(
        ["python3", str(COMPOSE), str(color), str(occl), str(normal), str(base_jpg), str(normal_jpg), str(ao), str(normal_size or size)],
        check=True,
    )
    for tmp in (color, occl, normal):
        tmp.unlink()
    log(f"{key}: baked {size}px")
    return base_jpg, normal_jpg


def final_material(
    name: str,
    base: Path | None,
    normal: Path | None,
    factor=(1.0, 1.0, 1.0),
    roughness=0.8,
    metallic=0.0,
    sheen=0.0,
    sheen_tint=(1.0, 1.0, 1.0),
    two_sided=True,
    alpha=1.0,
    normal_strength=1.0,
):
    """Plain glTF-shaped PBR material: texture × factor, optional normal map."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Alpha"].default_value = alpha
    if sheen > 0.0:
        # glTF carries only a sheen colour, so the weight is folded into it.
        bsdf.inputs["Sheen Weight"].default_value = 1.0
        bsdf.inputs["Sheen Roughness"].default_value = 0.5
        bsdf.inputs["Sheen Tint"].default_value = (*(c * sheen for c in sheen_tint), 1.0)
    if base is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(base), check_existing=True)
        if tuple(factor) == (1.0, 1.0, 1.0):
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        else:
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs[0].default_value = 1.0
            nt.links.new(tex.outputs["Color"], mix.inputs[6])
            mix.inputs[7].default_value = (*factor, 1.0)
            nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*factor, 1.0)
    if normal is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(normal), check_existing=True)
        tex.image.colorspace_settings.name = "Non-Color"
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_strength
        nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if alpha < 1.0:
        mat.blend_method = "BLEND"
    mat.use_backface_culling = not two_sided
    return mat


def assign(obj, mats) -> None:
    obj.data.materials.clear()
    for m in mats:
        obj.data.materials.append(m.mat if isinstance(m, Graph) else m)
