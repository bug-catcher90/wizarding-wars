"""Build public/models/kit.glb from CC0 kits plus original pieces.

Sources (CC0 1.0, Quaternius), adapted in Blender 5.2:
  Medieval Village MegaKit standard — walls, roofs, doors, floors, props
  Stylized Nature MegaKit standard — trees, rocks, plants

Center pivots. glTF Y-up, no Draco, no meshopt. Materials stay on the
meshes so the loader can instance each material part. A Blender size
(X, Y, Z) becomes a Three.js size (X, Z, Y): width, height, depth.

  blender --background --python tools/import_kit.py
"""

import math
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "models", "kit.glb")
MANIFEST = os.path.join(ROOT, "src", "data", "kitManifest.ts")
CACHE = os.path.join(ROOT, "tools", "cache")


def source_dir(name):
    """Prefer tools/cache/<name>/glTF, then the legacy /tmp/assets path."""
    candidates = [
        os.path.join(CACHE, name, "glTF"),
        f"/tmp/assets/{name}/glTF",
    ]
    for path in candidates:
        if os.path.isdir(path):
            return path
    raise SystemExit(
        "Missing kit sources for "
        + name
        + ". Unpack the CC0 Quaternius pack into "
        + os.path.join(CACHE, name)
        + " so its glTF folder is present, then rerun this script. "
        + "See tools/cache/SOURCES.md. Refusing to write a partial kit."
    )


VILLAGE = source_dir("village")
NATURE = source_dir("nature")

# asset id, source file, kind
IMPORTS = [
    ("wall_plaster", f"{VILLAGE}/Wall_Plaster_Straight.gltf", "village"),
    ("wall_stone", f"{VILLAGE}/Wall_UnevenBrick_Straight.gltf", "village"),
    ("wall_timber", f"{VILLAGE}/Wall_Plaster_WoodGrid.gltf", "village"),
    ("win_plaster", f"{VILLAGE}/Wall_Plaster_Window_Wide_Round.gltf", "village"),
    ("win_stone", f"{VILLAGE}/Wall_UnevenBrick_Window_Wide_Round.gltf", "village"),
    ("win_timber", f"{VILLAGE}/Wall_Plaster_Window_Thin_Round.gltf", "village"),
    ("door_plaster", f"{VILLAGE}/Wall_Plaster_Door_Round.gltf", "door"),
    ("door_stone", f"{VILLAGE}/Wall_UnevenBrick_Door_Round.gltf", "door"),
    ("door_timber", f"{VILLAGE}/Wall_Plaster_Door_Flat.gltf", "door"),
    ("roof_66", f"{VILLAGE}/Roof_RoundTiles_6x6.gltf", "village"),
    ("roof_68", f"{VILLAGE}/Roof_RoundTiles_6x8.gltf", "village"),
    ("roof_88", f"{VILLAGE}/Roof_RoundTiles_8x8.gltf", "village"),
    ("roof_810", f"{VILLAGE}/Roof_RoundTiles_8x10.gltf", "village"),
    ("roof_812", f"{VILLAGE}/Roof_RoundTiles_8x12.gltf", "village"),
    ("roof_814", f"{VILLAGE}/Roof_RoundTiles_8x14.gltf", "village"),
    ("roof_tower", f"{VILLAGE}/Roof_Tower_RoundTiles.gltf", "village"),
    ("chimney", f"{VILLAGE}/Prop_Chimney.gltf", "village"),
    ("crate", f"{VILLAGE}/Prop_Crate.gltf", "village"),
    ("cart", f"{VILLAGE}/Prop_Wagon.gltf", "wagon"),
    ("railing", f"{VILLAGE}/Prop_WoodenFence_Single.gltf", "village"),
    ("post", f"{VILLAGE}/Corner_Exterior_Wood.gltf", "village"),
    ("floor", f"{VILLAGE}/Floor_WoodDark.gltf", "village"),
    ("tree_a", f"{NATURE}/CommonTree_2.gltf", "tree"),
    ("tree_b", f"{NATURE}/CommonTree_4.gltf", "tree"),
    ("tree_c", f"{NATURE}/Pine_2.gltf", "tree"),
    ("rock_a", f"{NATURE}/Rock_Medium_1.gltf", "nature"),
    ("rock_b", f"{NATURE}/Rock_Medium_3.gltf", "nature"),
    ("canopy", f"{NATURE}/Bush_Common.gltf", "nature"),
    ("crop", f"{NATURE}/Plant_1_Big.gltf", "nature"),
    ("door_leaf", f"{VILLAGE}/Door_1_Round.gltf", "village"),
    ("shutter", f"{VILLAGE}/WindowShutters_Wide_Round_Open.gltf", "village"),
    ("foundation", f"{VILLAGE}/Wall_BottomCover.gltf", "village"),
]

LICENSE = {
    "village": "CC0-1.0 Quaternius Medieval Village MegaKit (standard)",
    "door": "CC0-1.0 Quaternius Medieval Village MegaKit (standard)",
    "wagon": "CC0-1.0 Quaternius Medieval Village MegaKit (standard)",
    "tree": "CC0-1.0 Quaternius Stylized Nature MegaKit (standard)",
    "nature": "CC0-1.0 Quaternius Stylized Nature MegaKit (standard)",
    "original": "original",
}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_meshes(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before and o.type == "MESH"]


def clear_doorway(obj):
    """Drop the sill that sits in the walk line. The arch jambs stay."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    drop = []
    for face in bm.faces:
        c = face.calc_center_median()
        if abs(c.x) < 0.64 and c.z < 0.58 and abs(c.y) < 0.36:
            drop.append(face)
    if drop:
        bmesh.ops.delete(bm, geom=drop, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(obj.data)
    obj.data.update()
    bm.free()


def split_slots(obj):
    mesh = obj.data
    used = {}
    for poly in mesh.polygons:
        used.setdefault(poly.material_index, []).append(poly.index)
    if len(used) <= 1:
        return [obj]
    made = []
    slots = list(obj.material_slots)
    for idx, poly_ids in used.items():
        bm = bmesh.new()
        bm.from_mesh(mesh)
        keep = set(poly_ids)
        drop = [f for f in bm.faces if f.index not in keep]
        bmesh.ops.delete(bm, geom=drop, context="FACES")
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context="VERTS")
        me = bpy.data.meshes.new(f"{obj.name}_{idx}")
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(f"{obj.name}_{idx}", me)
        if idx < len(slots) and slots[idx].material:
            ob.data.materials.append(slots[idx].material)
        bpy.context.scene.collection.objects.link(ob)
        made.append(ob)
    bpy.data.objects.remove(obj, do_unlink=True)
    return made


def world_bounds(objects):
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for obj in objects:
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mn.x, mn.y, mn.z = min(mn.x, w.x), min(mn.y, w.y), min(mn.z, w.z)
            mx.x, mx.y, mx.z = max(mx.x, w.x), max(mx.y, w.y), max(mx.z, w.z)
    return mn, mx


def center_parts(objects):
    from mathutils import Matrix

    for obj in objects:
        baked = obj.matrix_world.copy()
        obj.parent = None
        obj.data.transform(baked)
        obj.matrix_world = Matrix.Identity(4)
    mn, mx = world_bounds(objects)
    delta = -((mn + mx) * 0.5)
    for obj in objects:
        for vert in obj.data.vertices:
            vert.co += delta
        obj.data.update()
    return mx - mn


def part_key(obj):
    mat = obj.data.materials[0] if obj.data.materials else None
    name = (mat.name if mat else "plain").lower()
    if "leaf" in name:
        return "leaf"
    if "bark" in name:
        return "bark"
    if "plaster" in name:
        return "plaster"
    if "wood" in name:
        return "wood"
    if "roundtile" in name or "tile" in name:
        return "tile"
    if "brick" in name:
        return "brick"
    if "rock" in name:
        return "rock"
    if "vine" in name:
        return "vine"
    return "part"


def adopt(asset, path, kind, rotate_z=0.0):
    meshes = load_meshes(path)
    if not meshes:
        raise RuntimeError(f"no mesh in {path}")
    if kind == "door":
        for mesh in meshes:
            clear_doorway(mesh)
    if abs(rotate_z) > 1e-6:
        for mesh in meshes:
            mesh.rotation_euler.z += rotate_z
    parts = []
    for mesh in meshes:
        parts.extend(split_slots(mesh))
    dims = center_parts(parts)
    named = []
    counts = {}
    leaves = []
    bark = []
    for part in parts:
        key = part_key(part)
        if kind == "tree" and key == "leaf":
            leaves.append(part)
        elif kind == "tree":
            bark.append(part)
        else:
            n = counts.get(key, 0)
            counts[key] = n + 1
            part.name = asset if n == 0 and len(parts) == 1 else f"{asset}__{key}" if n == 0 else f"{asset}__{key}{n}"
            named.append(part)
    if kind == "tree":
        # Trunk and canopy share the centered bounds and are placed as a pair.
        for i, part in enumerate(leaves):
            part.name = asset if i == 0 else f"{asset}__leaf{i}"
        for i, part in enumerate(bark):
            part.name = f"{asset}_trunk" if i == 0 else f"{asset}_trunk__bark{i}"
        named = leaves + bark
    groups = {}
    for part in named:
        base = part.name.split("__")[0]
        groups.setdefault(base, []).append(part)
    records = []
    for base, group in groups.items():
        records.append((base, group, dims, kind))
    return records


def image_key(img):
    name = img.name
    if ".png" in name:
        return name.split(".png")[0]
    return name.split(".")[0]


def unify_images():
    canon = {}
    for img in list(bpy.data.images):
        if img.size[0] == 0:
            continue
        key = image_key(img)
        keep = canon.get(key)
        if keep is None:
            if max(img.size[0], img.size[1]) > 1024:
                img.scale(1024, 1024)
            canon[key] = img
            continue
        try:
            img.user_remap(keep)
            if img.users == 0:
                bpy.data.images.remove(img)
        except RuntimeError:
            pass


def find_mat(token):
    token = token.lower()
    for mat in bpy.data.materials:
        if token in mat.name.lower():
            return mat
    return None


def new_mat(name, color, rough=0.8, metal=0.0, emit=None, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emit:
        color = (*emit, 1)
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = color
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = color
        bsdf.inputs["Emission Strength"].default_value = 3.5
    return mat


def uv_band(bm, u_scale, v_center, v_span):
    layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.z) >= abs(n.x) and abs(n.z) >= abs(n.y):
                a, b = co.x, co.y
            elif abs(n.x) >= abs(n.y):
                a, b = co.y, co.z
            else:
                a, b = co.x, co.z
            loop[layer].uv = ((a * u_scale) % 1.0, v_center + ((b * 0.17) % v_span) - v_span * 0.5)


def uv_tile(bm, scale):
    layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.z) >= abs(n.x) and abs(n.z) >= abs(n.y):
                a, b = co.x, co.y
            elif abs(n.x) >= abs(n.y):
                a, b = co.y, co.z
            else:
                a, b = co.x, co.z
            loop[layer].uv = ((a * scale) % 1.0, (b * scale) % 1.0)


def finish_mesh(name, bm, mat, smooth=False, tile=None, band=True):
    if tile:
        uv_tile(bm, tile)
    elif band:
        uv_band(bm, 0.42, 0.88, 0.08)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for poly in me.polygons:
        poly.use_smooth = smooth
    ob = bpy.data.objects.new(name, me)
    if mat:
        ob.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def add_box(bm, center, size):
    geom = bmesh.ops.create_cube(bm, size=1)
    verts = geom["verts"]
    for vert in verts:
        vert.co.x = vert.co.x * size[0] + center[0]
        vert.co.y = vert.co.y * size[1] + center[1]
        vert.co.z = vert.co.z * size[2] + center[2]
    return verts


def make_table(wood):
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.32), (1.6, 0.9, 0.07))
    for x in (-0.68, 0.68):
        for y in (-0.32, 0.32):
            add_box(bm, (x, y, -0.02), (0.08, 0.08, 0.64))
    add_box(bm, (0, 0, -0.12), (1.25, 0.08, 0.06))
    return finish_mesh("table", bm, wood)


def make_bed(wood, cloth):
    bm = bmesh.new()
    add_box(bm, (0, -0.85, -0.02), (1.3, 0.08, 0.55))
    add_box(bm, (0, 0.9, 0.08), (1.3, 0.1, 0.42))
    add_box(bm, (-0.58, 0, -0.08), (0.08, 1.9, 0.28))
    add_box(bm, (0.58, 0, -0.08), (0.08, 1.9, 0.28))
    frame = finish_mesh("bed__wood", bm, wood)
    bm = bmesh.new()
    add_box(bm, (0, 0.05, 0.12), (1.05, 1.7, 0.16))
    add_box(bm, (0, 0.78, 0.22), (0.7, 0.28, 0.1))
    mattress = finish_mesh("bed__cloth", bm, cloth, band=False)
    return [("bed", [frame, mattress], None, "original")]


def make_shelf(wood):
    bm = bmesh.new()
    add_box(bm, (-0.54, 0, 0), (0.06, 0.38, 1.9))
    add_box(bm, (0.54, 0, 0), (0.06, 0.38, 1.9))
    for z in (-0.7, -0.05, 0.6):
        add_box(bm, (0, 0, z), (1.08, 0.34, 0.05))
    return finish_mesh("shelf", bm, wood)


def make_barrel(wood, metal):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.32, radius2=0.36, depth=0.9)
    staves = finish_mesh("barrel__wood", bm, wood, smooth=True)
    bm = bmesh.new()
    for z in (-0.28, 0.28):
        ring = bmesh.ops.create_cone(bm, cap_ends=False, segments=12, radius1=0.37, radius2=0.37, depth=0.05)
        for vert in ring["verts"]:
            vert.co.z += z
    hoops = finish_mesh("barrel__metal", bm, metal, smooth=True, band=False)
    return [("barrel", [staves, hoops], None, "original")]


def make_lantern(metal, glow):
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.16), (0.22, 0.22, 0.04))
    add_box(bm, (0, 0, -0.16), (0.22, 0.22, 0.04))
    for x in (-0.09, 0.09):
        for y in (-0.09, 0.09):
            add_box(bm, (x, y, 0), (0.025, 0.025, 0.32))
    frame = finish_mesh("lantern__metal", bm, metal, band=False)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0), (0.1, 0.1, 0.16))
    bulb = finish_mesh("lantern__glow", bm, glow, band=False)
    return [("lantern", [frame, bulb], None, "original")]


def make_bottle(glass):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.07, radius2=0.05, depth=0.28)
    neck = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.02, radius2=0.018, depth=0.12)
    for vert in neck["verts"]:
        vert.co.z += 0.18
    return finish_mesh("bottle", bm, glass, smooth=True, band=False)


def make_stall(wood, cloth):
    bm = bmesh.new()
    for x in (-1.05, 1.05):
        for y in (-0.65, 0.65):
            add_box(bm, (x, y, 0.15), (0.08, 0.08, 2.0))
    add_box(bm, (0, 0.55, 0.15), (2.0, 0.08, 0.9))
    add_box(bm, (0, -0.15, -0.15), (1.7, 0.08, 0.08))
    frame = finish_mesh("stall__wood", bm, wood)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.95), (2.3, 1.45, 0.05))
    add_box(bm, (0, 0.7, 0.55), (2.2, 0.04, 0.7))
    awning = finish_mesh("stall__cloth", bm, cloth, band=False)
    return [("stall", [frame, awning], None, "original")]


def make_plank(wood):
    bm = bmesh.new()
    add_box(bm, (0, 0, 0), (1.0, 1.0, 0.16))
    return finish_mesh("plank", bm, wood)


def make_column(stone):
    bm = bmesh.new()
    add_box(bm, (0, 0, -2.05), (0.78, 0.78, 0.28))
    add_box(bm, (0, 0, 0.05), (0.62, 0.62, 3.9))
    add_box(bm, (0, 0, 2.1), (0.84, 0.84, 0.22))
    return finish_mesh("column", bm, stone, tile=0.55)


def make_tower(stone):
    bm = bmesh.new()
    t = 0.28
    h = 6.4
    w = 2.4
    add_box(bm, (0, w / 2 - t / 2, 0), (w, t, h))
    add_box(bm, (0, -w / 2 + t / 2, 0), (w, t, h))
    add_box(bm, (w / 2 - t / 2, 0, 0), (t, w - t * 2, h))
    add_box(bm, (-w / 2 + t / 2, 0, 0), (t, w - t * 2, h))
    return finish_mesh("tower", bm, stone, tile=0.4)


def make_cliff(rock):
    bm = bmesh.new()
    specs = [((0, 0, 0.1), 1.35), ((1.1, 0.4, -0.15), 0.95), ((-0.9, 0.2, -0.2), 0.8), ((0.2, -0.8, 0.35), 0.7)]
    for center, radius in specs:
        geom = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radius)
        for vert in geom["verts"]:
            vert.co.x += center[0]
            vert.co.y += center[1]
            vert.co.z += center[2]
            vert.co.z *= 0.72
    return finish_mesh("cliff", bm, rock, smooth=True, tile=0.35)


def make_wheel(wood, _metal):
    bm = bmesh.new()
    # Axis along X. Y-up export stands the wheel in the Three.js YZ plane.
    rim = bmesh.ops.create_cone(bm, cap_ends=False, segments=18, radius1=1.2, radius2=1.2, depth=0.16)
    for vert in rim["verts"]:
        x, y, z = vert.co.x, vert.co.y, vert.co.z
        vert.co.x, vert.co.y, vert.co.z = z, x, y
    hub = bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.14, radius2=0.14, depth=0.28)
    for vert in hub["verts"]:
        x, y, z = vert.co.x, vert.co.y, vert.co.z
        vert.co.x, vert.co.y, vert.co.z = z, x, y
    for i in range(6):
        ang = i * math.pi / 3
        ca, sa = math.cos(ang), math.sin(ang)
        spoke = add_box(bm, (0, 0, 0), (0.08, 1.05, 0.08))
        for vert in spoke:
            y, z = vert.co.y, vert.co.z
            vert.co.y = y * ca - z * sa
            vert.co.z = y * sa + z * ca
    for i in range(8):
        ang = i * math.pi / 4
        ca, sa = math.cos(ang), math.sin(ang)
        paddle = add_box(bm, (0, 1.22 * ca, 1.22 * sa), (0.36, 0.22, 0.1))
        for vert in paddle:
            y = vert.co.y - 1.22 * ca
            z = vert.co.z - 1.22 * sa
            vert.co.y = 1.22 * ca + y * ca - z * sa
            vert.co.z = 1.22 * sa + y * sa + z * ca
    return finish_mesh("wheel", bm, wood)


def three_size(dims):
    # Blender (X, Y, Z-up) -> Three (X, Z, Y).
    return (round(dims.x, 3), round(dims.z, 3), round(dims.y, 3))


def copy_parts(objects, prefix):
    made = []
    for src in objects:
        me = src.data.copy()
        ob = bpy.data.objects.new(prefix + src.name.split("__", 1)[-1] if "__" in src.name else prefix, me)
        if src.data.materials:
            for mat in src.data.materials:
                if mat.name not in [m.name for m in ob.data.materials]:
                    ob.data.materials.append(mat)
        bpy.context.scene.collection.objects.link(ob)
        made.append(ob)
    return made


def clip_fit(objects, length, source_width=2.0):
    """Keep a native-width slice. UVs stay; the piece is not scaled."""
    x_cut = -source_width / 2 + length
    for obj in objects:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
        bmesh.ops.bisect_plane(
            bm,
            geom=geom,
            plane_co=(x_cut, 0, 0),
            plane_no=(1, 0, 0),
            clear_outer=True,
        )
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context="VERTS")
        bm.to_mesh(obj.data)
        obj.data.update()
        bm.free()
    return objects


def tile_scale():
    """World-to-UV scale of the round-tile roof, so new roofs match the kit."""
    ratios = []
    for obj in bpy.data.objects:
        if obj.type != "MESH" or "roof_66__tile" not in obj.name:
            continue
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        uv = bm.loops.layers.uv.active
        if uv is not None:
            for face in bm.faces:
                for loop in face.loops:
                    nxt = loop.link_loop_next
                    world = (loop.vert.co - nxt.vert.co).length
                    if world < 0.25:
                        continue
                    du = loop[uv].uv - nxt[uv].uv
                    ratios.append(du.length / world)
        bm.free()
    if not ratios:
        return 0.42
    ratios.sort()
    return ratios[len(ratios) // 2]


def assign_uv(bm, scale):
    layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.z) >= 0.45:
                u, v = co.x, co.y
            elif abs(n.x) >= abs(n.y):
                u, v = co.y, co.z
            else:
                u, v = co.x, co.z
            loop[layer].uv = (u * scale, v * scale)


def make_hip(name, width, depth, tile_mat, wood_mat, scale):
    """Closed hip roof. Plate (z=0) sits on the wall top; eaves hang outside and below."""
    hx, hy = width / 2, depth / 2
    overhang = 0.85
    ox, oy = hx + overhang, hy + overhang
    pitch = 0.72
    rise = min(hx, hy) * pitch
    eave_z = -pitch * overhang
    if hx >= hy:
        ridge = [(-(hx - hy), 0.0, rise), (hx - hy, 0.0, rise)]
    else:
        ridge = [(0.0, -(hy - hx), rise), (0.0, hy - hx, rise)]
    corners = [(-ox, -oy, eave_z), (ox, -oy, eave_z), (ox, oy, eave_z), (-ox, oy, eave_z)]
    r0, r1 = ridge

    def face(bm, coords, mat_index=0):
        verts = [bm.verts.new(c) for c in coords]
        bm.faces.new(verts)

    bm = bmesh.new()
    # Long slopes and hips. Winding is corrected after the fact.
    if abs(hx - hy) < 0.05:
        apex = (0.0, 0.0, rise)
        for i in range(4):
            face(bm, [apex, corners[i], corners[(i + 1) % 4]])
    elif hx > hy:
        face(bm, [r0, r1, corners[2], corners[3]])
        face(bm, [r1, r0, corners[0], corners[1]])
        face(bm, [r1, corners[1], corners[2]])
        face(bm, [r0, corners[3], corners[0]])
    else:
        face(bm, [r0, corners[0], corners[1], r1])
        face(bm, [r1, corners[2], corners[3], r0])
        face(bm, [r1, corners[1], corners[2]])
        face(bm, [r0, corners[3], corners[0]])
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    up = sum((f.normal.z for f in bm.faces), 0.0)
    if up < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.09)
    assign_uv(bm, scale)
    me = bpy.data.meshes.new(name + "__tile")
    bm.to_mesh(me)
    bm.free()
    tile = bpy.data.objects.new(name + "__tile", me)
    tile.data.materials.append(tile_mat)
    tile["rise"] = rise
    bpy.context.scene.collection.objects.link(tile)

    # Fascia along the eave so the edge reads as timber, not a paper cut.
    bm = bmesh.new()
    fascia = 0.14
    eave_edges = [
        (corners[0], corners[1]),
        (corners[1], corners[2]),
        (corners[2], corners[3]),
        (corners[3], corners[0]),
    ]
    for a, b in eave_edges:
        a = Vector(a)
        b = Vector(b)
        down = Vector((0, 0, -fascia))
        face(bm, [a, b, b + down, a + down])
    assign_uv(bm, scale * 0.8)
    me = bpy.data.meshes.new(name + "__wood")
    bm.to_mesh(me)
    bm.free()
    wood = bpy.data.objects.new(name + "__wood", me)
    wood.data.materials.append(wood_mat)
    bpy.context.scene.collection.objects.link(wood)
    return [tile, wood]


def make_arch(name, span, clear, mat, spring=2.15):
    """A fitted multi-bay arch. The clear width is the walkable rectangle under the spring line."""
    height = 3.123
    thick = 0.406
    half = clear / 2
    rise = min(0.85, 0.30 * (clear / 1.24))
    crown = min(height - 0.08, spring + rise)
    samples = 10
    arch = []
    for i in range(samples + 1):
        ang = math.pi * i / samples
        arch.append((math.cos(ang) * half, spring + math.sin(ang) * (crown - spring)))

    def quad(bm, pts):
        verts = [bm.verts.new((p[0], -thick / 2, p[1])) for p in pts]
        bm.faces.new(verts)

    bm = bmesh.new()
    # Jambs, full height, outside the opening.
    quad(bm, [(-span / 2, 0), (-half, 0), (-half, height), (-span / 2, height)])
    quad(bm, [(half, 0), (span / 2, 0), (span / 2, height), (half, height)])
    # Wall above the arch.
    for i in range(samples):
        x0, z0 = arch[i]
        x1, z1 = arch[i + 1]
        quad(bm, [(x0, z0), (x1, z1), (x1, height), (x0, height)])
    geom = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    verts = [v for v in geom["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=verts, vec=(0, thick, 0))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    assign_uv(bm, 0.48)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def make_sign(wood):
    bm = bmesh.new()
    add_box(bm, (0, 0, 0), (1.05, 0.06, 0.48))
    add_box(bm, (0, 0.02, 0.28), (0.08, 0.08, 0.16))
    return finish_mesh("sign", bm, wood)


def make_bench(wood):
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.02), (1.5, 0.42, 0.07))
    add_box(bm, (0, -0.16, 0.22), (1.5, 0.06, 0.36))
    for x in (-0.62, 0.62):
        add_box(bm, (x, 0.08, -0.16), (0.07, 0.07, 0.32))
        add_box(bm, (x, -0.12, -0.08), (0.07, 0.07, 0.28))
    return finish_mesh("bench", bm, wood)


def make_sack(cloth):
    bm = bmesh.new()
    geom = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.28)
    for vert in geom["verts"]:
        vert.co.z *= 0.72
        vert.co.z -= 0.08
        vert.co.x *= 1.15
    return finish_mesh("sack", bm, cloth, smooth=True, band=False)


def make_pane(glass):
    bm = bmesh.new()
    add_box(bm, (0, 0, 0), (1.08, 0.02, 1.05))
    return finish_mesh("pane", bm, glass, band=False)


def make_arch_pane(glass):
    """Glass that follows the wide-round window, from the sill up into the crown."""
    half = 0.52
    spring = 0.62
    crown = 1.18
    samples = 14
    # Bottom edge left to right, then the arch from the right jamb over to the left.
    outline = [(-half, 0.0), (half, 0.0)]
    for i in range(samples + 1):
        ang = math.pi * i / samples
        outline.append((math.cos(ang) * half, spring + math.sin(ang) * (crown - spring)))
    bm = bmesh.new()
    verts = [bm.verts.new((x, 0.0, z)) for x, z in outline]
    bm.faces.new(verts)
    geom = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    extruded = [v for v in geom["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=extruded, vec=(0, 0.02, 0))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return finish_mesh("pane_arch", bm, glass, band=False)


def make_corner(name, mat):
    """L-shaped return. Legs run toward +X and +Y from the outer corner before centering."""
    thick = 0.406
    leg = 0.62
    height = 3.123
    bm = bmesh.new()
    add_box(bm, (leg / 2, thick / 2, height / 2), (leg, thick, height))
    add_box(bm, (thick / 2, thick + (leg - thick) / 2, height / 2), (thick, leg - thick, height))
    return finish_mesh(name, bm, mat, tile=0.45)


def make_step(wood):
    """One tread. Rise matches a 3.125 m storey split into ten steps; run is 0.70 m."""
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.08), (1.4, 0.7, 0.16))
    return finish_mesh("step", bm, wood, tile=0.9)


def make_mountain(rock):
    """Low ridge for the horizon. About 88 m long and 26 m tall."""
    bm = bmesh.new()
    cols, rows = 18, 5
    length, depth, peak = 88.0, 22.0, 26.0
    grid = []
    for j in range(rows):
        row = []
        v = j / (rows - 1)
        for i in range(cols):
            u = i / (cols - 1)
            ridge = math.sin(u * math.pi) ** 1.15
            notch = 0.72 + 0.28 * math.sin(u * math.pi * 4.0 + 0.4)
            edge = math.sin(v * math.pi)
            height = peak * ridge * notch * (0.25 + 0.75 * edge)
            x = (u - 0.5) * length
            y = (v - 0.5) * depth
            row.append(bm.verts.new((x, y, height)))
        grid.append(row)
    for j in range(rows - 1):
        for i in range(cols - 1):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return finish_mesh("mountain", bm, rock, smooth=True, tile=0.08)


def make_cliff_face(rock):
    """A sloping quarry face. The tall edge is the front, so it reads as a cliff rather than a crate."""
    bm = bmesh.new()
    cols, rows = 9, 5
    width, depth, height = 9.0, 4.2, 6.2
    grid = []
    for j in range(rows):
        row = []
        v = j / (rows - 1)
        for i in range(cols):
            u = i / (cols - 1)
            face = (1.0 - v) ** 1.35
            jag = 0.78 + 0.22 * math.sin(u * math.pi * 3.0 + j * 0.7)
            x = (u - 0.5) * width + math.sin(v * 4.0 + i) * 0.15
            y = (v - 0.2) * depth
            row.append(bm.verts.new((x, y, height * face * jag)))
        grid.append(row)
    for j in range(rows - 1):
        for i in range(cols - 1):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return finish_mesh("cliff_face", bm, rock, smooth=True, tile=0.18)


def mark_seat(parts, hx, hy):
    """Local Z of the wall plate after centering. glTF Y-up stores that as Three.js Y."""
    tile = next((obj for obj in parts if "__tile" in obj.name), parts[0])
    rise = float(tile.get("rise", 0.0))
    peak = max((vert.co.z for vert in tile.data.vertices), default=0.0)
    # The original peak stays at `rise` above the plate. Solidify can add a lower shell.
    seat = peak - rise
    for obj in parts:
        obj["seat"] = seat
    return seat, round(hx, 2), round(hy, 2)


def write_manifest(records):
    lines = [
        "/** Generated by tools/import_kit.py. Sizes are meters in Three.js (width, height, depth). */",
        "export const KIT_FILE = '/models/kit.glb'",
        "export type KitPart = { node: string; material: string }",
        "export type KitAsset = {",
        "  id: string",
        "  node: string",
        "  size: [number, number, number]",
        "  material: string",
        "  license: string",
        "  collision: 'wall' | 'prop' | 'none'",
        "  parts?: KitPart[]",
        "  /** Local Y of the wall-plate, after the mesh is centered. Roofs only. */",
        "  seat?: number",
        "}",
        "export const KIT: Record<string, KitAsset> = {",
    ]
    # Palette materials are the ones we still drive from the Three.js library.
    palette = {"glow": "glow", "bottle": "bottle", "cloth": "cloth", "metal": "metal", "glass": "glass"}
    for asset, parts, dims, kind in records:
        size = three_size(dims)
        part_lines = []
        for part in parts:
            key = "source"
            if part.data.materials:
                token = part.data.materials[0].name.lower()
                for name, mapped in palette.items():
                    if name in token:
                        key = mapped
            part_lines.append(f"{{ node: '{part.name}', material: '{key}' }}")
        primary = "source"
        if "glow" in part_lines[0]:
            primary = "glow"
        node = parts[0].name
        collision = "prop" if asset.startswith("tree") or asset.startswith("rock") or asset == "cliff" else "none"
        if asset.startswith("wall") or asset.startswith("door") or asset.startswith("win"):
            collision = "wall"
        lic = LICENSE.get(kind, "original")
        parts_s = ", ".join(part_lines)
        seat = parts[0].get("seat")
        seat_s = f", seat: {round(float(seat), 3)}" if seat is not None else ""
        lines.append(
            f"  {asset}: {{ id: '{asset}', node: '{node}', size: [{size[0]}, {size[1]}, {size[2]}], material: '{primary}', license: '{lic}', collision: '{collision}', parts: [{parts_s}]{seat_s} }},"
        )
    # Inn openings reuse the plaster meshes and leave out the loose rock and brick inserts.
    lines.append(
        "  door_plaster_lime: { id: 'door_plaster_lime', node: 'door_plaster__wood', size: [2.0, 3.123, 0.406], material: 'source', license: 'CC0-1.0 Quaternius Medieval Village MegaKit (standard)', collision: 'wall', parts: [{ node: 'door_plaster__plaster', material: 'source' }, { node: 'door_plaster__wood', material: 'source' }] },"
    )
    lines.append(
        "  win_plaster_lime: { id: 'win_plaster_lime', node: 'win_plaster__wood', size: [2.0, 3.123, 0.406], material: 'source', license: 'CC0-1.0 Quaternius Medieval Village MegaKit (standard)', collision: 'wall', parts: [{ node: 'win_plaster__plaster', material: 'source' }, { node: 'win_plaster__wood', material: 'source' }] },"
    )
    lines.append("}")
    lines.append("")
    with open(MANIFEST, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


def main():
    reset()
    records = []
    for asset, path, kind in IMPORTS:
        if not os.path.exists(path):
            print("missing", path)
            continue
        rotate = math.pi / 2 if kind == "wagon" else 0.0
        records.extend(adopt(asset, path, kind, rotate))
        print("adopted", asset)

    unify_images()
    wood = find_mat("wood")
    stone = find_mat("uneven") or find_mat("brick") or find_mat("rocktrim")
    rock = find_mat("rocks") or find_mat("rock")
    metal = new_mat("M_Metal", (0.35, 0.34, 0.32), 0.45, 0.65)
    cloth = new_mat("M_Cloth", (0.55, 0.16, 0.18), 0.84, 0.0)
    glow = new_mat("M_Glow", (1.0, 0.72, 0.42), 0.4, 0.0, emit=(1.0, 0.62, 0.22))
    glass = new_mat("M_Bottle", (0.35, 0.75, 0.55), 0.15, 0.0, alpha=0.82)
    # Rename so the manifest palette check sees the token.
    metal.name = "metal_trim"
    cloth.name = "cloth_awning"
    glow.name = "glow_lantern"
    glass.name = "bottle_glass"

    scale = tile_scale()
    print("tile scale", round(scale, 4))
    plaster = find_mat("plaster") or wood
    brick = find_mat("brick") or stone or plaster
    roofs = [
        ("roof_10x12", 10, 12),
        ("roof_12x12", 12, 12),
        ("roof_12x16", 12, 16),
        ("roof_14x14", 14, 14),
        ("roof_16x14", 16, 14),
        ("roof_16x16", 16, 16),
    ]
    for asset, width, depth in roofs:
        records.append((asset, make_hip(asset, width, depth, find_mat("roundtile") or find_mat("tile") or wood, wood, scale), None, "original"))
    records.append(("arch_timber", [make_arch("arch_timber", 4.0, 2.8, wood)], None, "original"))
    records.append(("arch_stone", [make_arch("arch_stone", 4.0, 3.4, brick or plaster)], None, "original"))
    for asset in ("wall_plaster", "wall_stone", "wall_timber", "foundation"):
        parts = [
            obj
            for obj in bpy.data.objects
            if obj.type == "MESH" and (obj.name == asset or obj.name.startswith(asset + "__")) and "_fit" not in obj.name
        ]
        cloned = []
        for src in parts:
            suffix = src.name[len(asset) :]
            me = src.data.copy()
            ob = bpy.data.objects.new(asset + "_fit" + suffix, me)
            for mat in src.data.materials:
                ob.data.materials.append(mat)
            bpy.context.scene.collection.objects.link(ob)
            cloned.append(ob)
        clip_fit(cloned, 1.188)
        records.append((asset + "_fit", cloned, None, "village"))
    for length, suffix in ((0.594, "c059"), (1.0, "c100"), (1.5, "c150"), (1.594, "c159")):
        for asset in ("wall_plaster", "wall_stone", "wall_timber", "foundation"):
            parts = [
                obj
                for obj in bpy.data.objects
                if obj.type == "MESH" and (obj.name == asset or obj.name.startswith(asset + "__")) and "_fit" not in obj.name and "_c" not in obj.name
            ]
            cloned = []
            for src in parts:
                suffix_name = src.name[len(asset) :]
                me = src.data.copy()
                ob = bpy.data.objects.new(f"{asset}_{suffix}{suffix_name}", me)
                for mat in src.data.materials:
                    ob.data.materials.append(mat)
                bpy.context.scene.collection.objects.link(ob)
                cloned.append(ob)
            clip_fit(cloned, length)
            records.append((f"{asset}_{suffix}", cloned, None, "village"))
    pane_glass = new_mat("glass_pane", (0.78, 0.9, 0.86), 0.08, 0.04, alpha=0.45)
    records.append(("table", [make_table(wood)], None, "original"))
    records.extend(make_bed(wood, cloth))
    records.append(("shelf", [make_shelf(wood)], None, "original"))
    records.extend(make_barrel(wood, metal))
    records.extend(make_lantern(metal, glow))
    records.append(("bottle", [make_bottle(glass)], None, "original"))
    records.extend(make_stall(wood, cloth))
    records.append(("plank", [make_plank(wood)], None, "original"))
    records.append(("column", [make_column(stone)], None, "original"))
    records.append(("tower", [make_tower(stone)], None, "original"))
    records.append(("cliff", [make_cliff(rock)], None, "original"))
    records.append(("wheel", [make_wheel(wood, metal)], None, "original"))
    records.append(("sign", [make_sign(wood)], None, "original"))
    records.append(("bench", [make_bench(wood)], None, "original"))
    records.append(("sack", [make_sack(cloth)], None, "original"))
    records.append(("pane", [make_pane(pane_glass)], None, "original"))
    records.append(("pane_arch", [make_arch_pane(pane_glass)], None, "original"))
    records.append(("arch_tower", [make_arch("arch_tower", 3.0, 2.2, brick or plaster)], None, "original"))
    records.append(("step", [make_step(wood)], None, "original"))
    records.append(("corner_plaster", [make_corner("corner_plaster", plaster)], None, "original"))
    records.append(("corner_stone", [make_corner("corner_stone", brick or plaster)], None, "original"))
    records.append(("corner_timber", [make_corner("corner_timber", wood)], None, "original"))
    records.append(("mountain", [make_mountain(rock or plaster)], None, "original"))
    records.append(("cliff_face", [make_cliff_face(rock or plaster)], None, "original"))
    shutter_src = [obj for obj in bpy.data.objects if obj.type == "MESH" and obj.name.startswith("shutter")]
    if shutter_src:
        cloned = []
        for src in shutter_src:
            me = src.data.copy()
            ob = bpy.data.objects.new("shutter_fit" + src.name[len("shutter") :], me)
            for mat in src.data.materials:
                ob.data.materials.append(mat)
            bpy.context.scene.collection.objects.link(ob)
            cloned.append(ob)
        clip_fit(cloned, 1.92, source_width=2.303)
        records.append(("shutter_fit", cloned, None, "village"))

    # Originals stored their dims as None; measure after centering.
    measured = []
    for asset, parts, dims, kind in records:
        if dims is None:
            dims = center_parts(parts)
        if asset.startswith("roof_") and "x" in asset and not asset.startswith("roof_6") and not asset.startswith("roof_8") and asset != "roof_tower":
            width, depth = asset.split("_", 1)[1].split("x")
            seat = mark_seat(parts, float(width) / 2, float(depth) / 2)[0]
            print("seat", asset, round(seat, 3))
        measured.append((asset, parts, dims, kind))
    records = measured

    export = []
    for _asset, parts, _dims, _kind in records:
        export.extend(parts)
    for obj in bpy.data.objects:
        obj.select_set(False)
    for obj in export:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = export[0]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="AUTO",
        export_draco_mesh_compression_enable=False,
        export_skins=False,
        export_animations=False,
        export_lights=False,
        export_cameras=False,
    )
    write_manifest(records)
    print("kit", os.path.getsize(OUT), "assets", len(records))


if __name__ == "__main__":
    main()
