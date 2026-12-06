"""What a player can change about the wizard itself: body sex, eyes and hair.

The body ships once, in a neutral build. `Male` and `Female` are shape keys on
every mesh of the figure, measured on the MakeHuman body and carried over to
clothes, hair and eyes by the skin they sit on. The skeleton is shared, so each
sex also has one uniform scale: the shape keys hold what is left after that
scale, which keeps every joint inside its limb.
"""
from __future__ import annotations

import math
import os
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree

import layering
import mhfit
from common import ROOT

SYSTEM = ROOT / "character" / "source" / "makehuman" / "system"

GENDERS = {"male": ("bodyMasculine", "Male"), "female": ("bodyFeminine", "Female")}

# MakeHuman's own hair, in the order the menu offers it.
HAIR_STYLES = ("short01", "short02", "short03", "short04", "afro01", "bob01", "bob02", "ponytail01", "braid01", "long01")
HAIR_COLOR = (0.12, 0.07, 0.04)


def log(msg: str) -> None:
    print(f"[appearance] {msg}", flush=True)


# ── sex ─────────────────────────────────────────────────────────────────────


class GenderField:
    """How far every point near the body moves when the body changes sex."""

    def __init__(self, body):
        keys = body.data.shape_keys.key_blocks if body.data.shape_keys else None
        if keys is None:
            raise RuntimeError("body.glb carries no shape keys; the sexes come from them")
        mw = body.matrix_world
        rot = mw.to_3x3()
        basis = keys[0]
        self.points = [mw @ basis.data[i].co for i in range(len(body.data.vertices))]
        self.tree = KDTree(len(self.points))
        for i, p in enumerate(self.points):
            self.tree.insert(p, i)
        self.tree.balance()
        self.scale: dict[str, float] = {}
        self.delta: dict[str, list[Vector]] = {}
        for gender, (source, _) in GENDERS.items():
            kb = keys.get(source)
            if kb is None:
                raise RuntimeError(f"body.glb has no {source} shape key")
            target = [p + rot @ (kb.data[i].co - basis.data[i].co) for i, p in enumerate(self.points)]
            # One scale about the ground under the figure, least squares.
            s = sum(p.dot(t) for p, t in zip(self.points, target)) / sum(p.dot(p) for p in self.points)
            self.scale[gender] = s
            self.delta[gender] = [t / s - p for p, t in zip(self.points, target)]
            worst = max(d.length for d in self.delta[gender])
            height = max(t.z for t in target)
            log(f"{gender}: scale {s:.4f}, height {height:.3f} m, largest reshaping {worst * 1000:.1f} mm")

    def at(self, gender: str, p: Vector, k: int = 16) -> Vector:
        found = self.tree.find_n(p, k)
        if found[0][2] < 1e-6:
            return self.delta[gender][found[0][1]].copy()
        out = Vector((0.0, 0.0, 0.0))
        total = 0.0
        for _, i, d in found:
            w = 1.0 / (d * d + 2.5e-5)
            out += self.delta[gender][i] * w
            total += w
        return out / total


def add_gender_keys(objs, field: GenderField, smooth_rounds: int = 2) -> None:
    for obj in objs:
        mesh = obj.data
        mw = obj.matrix_world
        back = mw.to_3x3().inverted()
        world = [mw @ v.co for v in mesh.vertices]
        if mesh.shape_keys is None:
            obj.shape_key_add(name="Basis", from_mix=False)
        near = layering.neighbours(mesh)
        for gender, (_, shape) in GENDERS.items():
            exact = [False] * len(world)
            delta = []
            for i, p in enumerate(world):
                hit = field.tree.find(p)
                exact[i] = hit[2] < 1e-6
                delta.append(field.at(gender, p))
            # Clothes hang between limbs; even out what the nearest skin says.
            for _ in range(smooth_rounds):
                nxt = []
                for i, d in enumerate(delta):
                    if exact[i] or not near[i]:
                        nxt.append(d)
                        continue
                    mean = Vector((0.0, 0.0, 0.0))
                    for j in near[i]:
                        mean += delta[j]
                    nxt.append(d * 0.5 + mean * (0.5 / len(near[i])))
                delta = nxt
            kb = obj.shape_key_add(name=shape, from_mix=False)
            for i, v in enumerate(mesh.vertices):
                kb.data[i].co = v.co + back @ delta[i]
            kb.value = 0.0
    log(f"sex shape keys on {len(objs)} meshes")


def pose_gender(arm, field: GenderField, gender: str | None) -> None:
    """Preview one sex in Blender the way the game shows it."""
    for obj in bpy.data.objects:
        if obj.type != "MESH" or obj.data.shape_keys is None:
            continue
        for g, (_, shape) in GENDERS.items():
            kb = obj.data.shape_keys.key_blocks.get(shape)
            if kb:
                kb.value = 1.0 if g == gender else 0.0
    s = field.scale[gender] if gender else 1.0
    arm.scale = tuple(c / (arm.get("ww_scale", 1.0)) * s for c in arm.scale)
    arm["ww_scale"] = s
    bpy.context.view_layer.update()


# ── materials ───────────────────────────────────────────────────────────────


def flat(name: str, color, roughness=0.6, two_sided=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    mat.use_backface_culling = not two_sided
    return mat


def textured(name: str, image: Path, alpha=False, roughness=0.6):
    """Preview only: the game loads these pictures itself, per player."""
    mat = flat(name, (1, 1, 1), roughness, two_sided=alpha)
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(image))
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha:
        mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    return mat


def set_material(obj, mat) -> None:
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def previewing() -> bool:
    return bool(os.environ.get("WW_PREVIEW_ONLY"))


def skin_picture(gender: str | None, tone: str = "light") -> Path:
    sex = gender or "female"
    painted = ROOT / "public" / "models" / "character" / "skin" / f"{tone}-{sex}.jpg"
    if painted.exists():
        return painted
    folk = "caucasian" if tone == "light" else "african"
    return SYSTEM / "skins" / f"young_{folk}_{sex}" / f"young_{tone}skinned_{sex}_diffuse.png"


# ── eyes ────────────────────────────────────────────────────────────────────


def make_eyes(base: mhfit.Base, arm, bind_mesh):
    """MakeHuman's eyeballs, which carry the UVs its iris pictures are painted for."""
    old = bpy.data.objects.get("Eyes")
    if old is not None:
        bpy.data.objects.remove(old, do_unlink=True)
    eyes, _ = mhfit.build_garment("Eyes", SYSTEM / "eyes" / "high-poly" / "high-poly.mhclo", base, None)
    # The outer shell is a clear cornea, mapped to the empty corner of the
    # picture. An opaque eye does not need it.
    mesh = eyes.data
    uv = mesh.uv_layers.active.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    doomed = []
    for poly in mesh.polygons:
        us = [uv[i].uv for i in poly.loop_indices]
        if all(u.x > 0.84 and u.y < 0.16 for u in us):
            doomed.append(bm.faces[poly.index])
    bmesh.ops.delete(bm, geom=doomed, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    for g in list(eyes.vertex_groups):
        eyes.vertex_groups.remove(g)
    eyes.vertex_groups.new(name="mixamorig:Head").add([v.index for v in mesh.vertices], 1.0, "REPLACE")
    if previewing():
        set_material(eyes, textured("Eyes", SYSTEM / "eyes" / "materials" / f"{os.environ.get('WW_EYES', 'brown')}_eye.png", roughness=0.25))
    else:
        set_material(eyes, flat("Eyes", (0.85, 0.83, 0.8), roughness=0.25))
    bind_mesh(eyes, arm, "Eyes")
    log(f"eyes: {len(mesh.vertices)} verts, cornea shell dropped ({len(doomed)} faces)")
    return eyes


# ── hair ────────────────────────────────────────────────────────────────────


def hair_picture(style: str) -> Path:
    folder = SYSTEM / "hair" / style
    return next(iter(sorted(folder.glob("*diffuse.png"))))


def make_hair(base: mhfit.Base, arm, bind_mesh, hat_local, robe_parts, under=()) -> dict:
    """Fit every hair style, and split each by what a hat or a robe hides.
    Returns {style: {mesh name: [hide masks]}} for wardrobe.json."""
    bit = layering.SLOT_BIT
    out: dict[str, dict[str, list[int]]] = {"bald": {}, "buzz": {"Hair": []}}
    tree = None
    if robe_parts:
        tree, _ = layering.build_tree(robe_parts)
    cap = bpy.data.objects.get("HairCap")
    cap_points = [cap.matrix_world @ v.co for v in cap.data.vertices] if cap else []
    cap_normals = [(cap.matrix_world.to_3x3() @ v.normal).normalized() for v in cap.data.vertices] if cap else []
    bare = set()
    for style in HAIR_STYLES:
        name = f"Hair_{style}"
        obj, info = mhfit.build_garment(name, SYSTEM / "hair" / style / f"{style}.mhclo", base, None)
        mesh = obj.data
        cover, _ = layering.build_tree([obj])
        bare |= {
            i for i, p in enumerate(cap_points)
            if cover.find_nearest(p, 0.012)[0] is None and cover.ray_cast(p, cap_normals[i], 0.09)[0] is None
        }
        if previewing():
            set_material(obj, textured(name, hair_picture(style), alpha=True, roughness=0.5))
        else:
            set_material(obj, flat(name, HAIR_COLOR, roughness=0.5, two_sided=True))
        if under:
            # Long hair lies on the back of whatever is worn, so it is fitted
            # over the shirt and vest once and for all.
            low = {v.index for v in mesh.vertices if (obj.matrix_world @ v.co).z < 1.42}
            moved = layering.push_out(obj, list(under), margin=0.004, rounds=3, only=low) if low else 0
            if moved:
                log(f"hair {style} over the outfit: {moved}")
        mw = obj.matrix_world
        rules = []
        tucked = 0
        for poly in mesh.polygons:
            pts = [mw @ mesh.vertices[i].co for i in poly.vertices]
            masks = []
            # Under the crown of the hat: everything above the brim.
            if all(hat_local(p).z > -0.004 for p in pts):
                masks.append(bit["headwear"])
            # Below the collar a robe and its hood take the room hair hangs in.
            centre = sum(pts, Vector()) / len(pts)
            if tree is not None and centre.z < 1.47 and centre.y > -0.02:
                hit = tree.find_nearest(centre, 0.045)
                if hit[0] is not None:
                    masks.append(bit["robes"])
                    tucked += 1
            rules.append(tuple(sorted(masks)))
        pieces = layering.split_by_rules(obj, rules, name)
        out[style] = {"HairCap": []} if cap else {}
        for piece, key in pieces:
            bind_mesh(piece, arm, piece.name)
            out[style][piece.name] = list(key)
        verts = sum(len(piece.data.vertices) for piece, _ in pieces)
        log(f"hair {style}: {verts} verts in {len(pieces)} pieces, {tucked} faces tuck under a robe")
    if cap:
        # The cap only fills partings, so it keeps to the scalp every style covers.
        bm = bmesh.new()
        bm.from_mesh(cap.data)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[i] for i in bare], context="VERTS")
        bm.to_mesh(cap.data)
        bm.free()
        log(f"hair cap: {len(cap.data.vertices)} verts kept, {len(bare)} outside some hairline")
    return out


def dump_skin_regions(body, path: Path) -> None:
    """Where the trunk is on the skin picture, for painting the underclothes
    (appearance_textures.py). One record per triangle corner."""
    import numpy as np

    mesh = body.data
    mw = body.matrix_world
    trunk_bones = {"Hips", "Spine", "Spine1", "Spine2", "LeftUpLeg", "RightUpLeg"}
    trunk_groups = {g.index for g in body.vertex_groups if g.name.split(":")[-1] in trunk_bones}
    trunk = []
    for v in mesh.vertices:
        total = sum(g.weight for g in v.groups) or 1.0
        trunk.append(sum(g.weight for g in v.groups if g.group in trunk_groups) / total)
    uv = mesh.uv_layers.active.data
    mesh.calc_loop_triangles()
    uvs, pos, weight = [], [], []
    for tri in mesh.loop_triangles:
        uvs.append([tuple(uv[i].uv) for i in tri.loops])
        pos.append([tuple(mw @ mesh.vertices[i].co) for i in tri.vertices])
        weight.append([trunk[i] for i in tri.vertices])
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, uv=np.array(uvs, dtype=np.float32), pos=np.array(pos, dtype=np.float32), trunk=np.array(weight, dtype=np.float32))
    log(f"skin regions: {len(uvs)} triangles -> {path}")


HAIR_ICON_DIR = ROOT / "public" / "ui" / "appearance"


def render_hair_icons(hair_meta: dict, field: GenderField | None = None, arm=None, size=224) -> None:
    """One portrait per hair style and sex. The face is a dark outline so the hair reads."""
    HAIR_ICON_DIR.mkdir(parents=True, exist_ok=True)
    scn = bpy.context.scene
    scn.render.engine = "CYCLES"
    scn.cycles.samples = 36
    scn.cycles.use_denoising = False
    scn.cycles.transparent_max_bounces = 24
    scn.render.film_transparent = True
    scn.render.resolution_x = scn.render.resolution_y = size
    scn.render.image_settings.file_format = "PNG"
    scn.render.image_settings.color_mode = "RGBA"
    scn.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.get("icons") or bpy.data.worlds.new("icons")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.04, 0.035, 0.03, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    scn.world = world
    extra = []
    for name, energy, rot in (("hair_key", 9.0, (0.95, 0.0, -0.6)), ("hair_rim", 12.0, (1.2, 0.0, 2.6))):
        data = bpy.data.lights.new(name, "SUN")
        data.energy = energy
        obj = bpy.data.objects.new(name, data)
        obj.rotation_euler = rot
        scn.collection.objects.link(obj)
        extra.append(obj)
    cam_data = bpy.data.cameras.new("hair_cam")
    cam_data.lens = 110
    cam = bpy.data.objects.new("hair_cam", cam_data)
    scn.collection.objects.link(cam)
    extra.append(cam)
    scn.camera = cam
    target = Vector((0.0, 0.0, 1.535))
    cam.location = target + Vector((0.5, -1.0, 0.12)).normalized() * 1.75
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    was = {o.name: (o.hide_render, list(o.data.materials)) for o in meshes}
    head = ("Body", "Eyes", "Eyebrows", "Teeth", "Tongue")
    hair_names = {n for m in hair_meta.values() for n in m}
    skin = flat("IconSkin", (0.01, 0.009, 0.008), roughness=1.0)
    eye = flat("IconEye", (0.012, 0.012, 0.012), roughness=1.0)
    brow = flat("IconBrow", (0.012, 0.012, 0.012), roughness=1.0)
    for o in meshes:
        if o.name.startswith("Body"):
            set_material(o, skin)
        elif o.name == "Eyes":
            set_material(o, eye)
        elif o.name == "Eyebrows":
            set_material(o, brow)
    genders = ("female", "male") if field is not None and arm is not None else (None,)
    for gender in genders:
        if gender and field is not None and arm is not None:
            pose_gender(arm, field, gender)
        tag = f"-{gender}" if gender else ""
        for style, pieces in hair_meta.items():
            mats = []
            for o in meshes:
                if o.name in hair_names:
                    o.hide_render = o.name not in pieces
                    if o.name in pieces and o.name.startswith("Hair_"):
                        mat = textured(f"Icon_{o.name}_{gender or 'x'}", hair_picture(style), alpha=True, roughness=0.5)
                        set_material(o, mat)
                        mats.append(mat)
                    elif o.name in pieces:
                        # Scalp fill is a beige band; the dark head already reads the skull.
                        o.hide_render = True
                else:
                    o.hide_render = not o.name.startswith(head)
            scn.render.filepath = str(HAIR_ICON_DIR / f"hair-{style}{tag}.png")
            bpy.ops.render.render(write_still=True)
            for mat in mats:
                for node in mat.node_tree.nodes:
                    if node.type == "TEX_IMAGE" and node.image and node.image.users <= 1:
                        bpy.data.images.remove(node.image)
                bpy.data.materials.remove(mat)
    if field is not None and arm is not None:
        pose_gender(arm, field, "female")
    for o in meshes:
        o.hide_render, mats = was[o.name]
        o.data.materials.clear()
        for m in mats:
            o.data.materials.append(m)
    for obj in extra:
        bpy.data.objects.remove(obj, do_unlink=True)
    for mat in list(bpy.data.materials):
        if mat.name.startswith("Icon"):
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image and node.image.users <= 1:
                    bpy.data.images.remove(node.image)
            bpy.data.materials.remove(mat)
    scn.render.film_transparent = False
    log(f"hair icons in {HAIR_ICON_DIR}")


def show_hair(hair_meta: dict, style: str, worn) -> None:
    """Preview one hair style under a loadout."""
    mask = 0
    for s in worn:
        mask |= layering.SLOT_BIT[s]
    names = {n for meshes in hair_meta.values() for n in meshes}
    chosen = hair_meta.get(style, {})
    for name in names:
        obj = bpy.data.objects.get(name)
        if obj is None:
            continue
        hide = chosen.get(name)
        obj.hide_render = hide is None or any((mask & m) == m for m in hide)
