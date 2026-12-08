"""Author the Bellhollow environment kit and export one uncompressed GLB.

Blender is Z-up. glTF export (Y-up) turns a Blender size (X, Y, Z) into a
Three.js size (X, Z, Y): width, height, depth. Pieces are fitted to the
meter sizes in KIT so the game can scale them from those bounds.

Center pivots match the valley instance placement (box centers), which is
the runtime convention. Modular widths are 2 m. No Draco: the game loader
has no decoder.

  blender --background --python tools/build_kit.py
"""

import json
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "models", "kit.glb")
MANIFEST = os.path.join(ROOT, "src", "data", "kitManifest.ts")
os.makedirs(os.path.dirname(OUT), exist_ok=True)

# Three.js size (width, height, depth) after the Y-up export.
KIT = {
    "wall_plaster": (2.0, 3.0, 0.5),
    "wall_stone": (2.0, 3.0, 0.52),
    "wall_timber": (2.0, 3.0, 0.46),
    "window": (1.2, 1.55, 0.42),
    "door": (1.35, 2.35, 0.48),
    "roof_clay": (2.0, 0.28, 2.0),
    "roof_slate": (2.0, 0.28, 2.0),
    "ridge": (0.28, 0.32, 2.0),
    "gable": (2.0, 1.2, 0.4),
    "chimney": (0.75, 2.2, 0.75),
    "arch": (2.0, 1.0, 0.42),
    "column": (0.42, 3.0, 0.42),
    "stair": (1.4, 1.2, 1.6),
    "balcony": (2.0, 1.15, 0.9),
    "railing": (2.0, 1.05, 0.16),
    "cart": (2.2, 1.25, 1.25),
    "barrel": (0.7, 0.9, 0.7),
    "crate": (0.9, 0.75, 0.9),
    "lantern": (0.28, 0.55, 0.28),
    "stall": (2.4, 2.3, 1.6),
    "shelf": (1.2, 1.9, 0.38),
    "bottle": (0.18, 0.42, 0.18),
    "table": (1.6, 0.78, 0.9),
    "bed": (1.3, 0.7, 2.05),
    "plank": (1.0, 0.16, 1.0),
    "post": (0.18, 2.4, 0.18),
    "tree_a": (3.4, 6.4, 3.4),
    "tree_b": (2.8, 5.4, 2.8),
    "tree_c": (4.0, 7.2, 4.0),
    "rock_a": (2.2, 1.5, 1.8),
    "rock_b": (1.6, 1.1, 1.4),
    "cliff": (6.0, 4.2, 3.2),
    "awning": (2.2, 0.18, 1.5),
    "crop": (1.2, 0.7, 0.8),
    "canopy": (2.6, 2.2, 2.6),
}


def noise(x, y, z=0.0):
    n = (int(x * 19.0) * 374761393 + int(y * 13.0) * 668265263 + int(z * 17.0) * 1440662683) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return ((n >> 8) & 0xFFFFFF) / 0xFFFFFF


def cube(bm, sx, sy, sz, x=0.0, y=0.0, z=0.0):
    geom = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, verts=geom["verts"], vec=(sx, sy, sz))
    bmesh.ops.translate(bm, verts=geom["verts"], vec=(x, y, z))
    return geom["verts"]


def cone(bm, r1, r2, depth, segs=8, x=0.0, y=0.0, z=0.0):
    geom = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth)
    bmesh.ops.translate(bm, verts=geom["verts"], vec=(x, y, z))
    return geom["verts"]


def ico(bm, radius, sub=2, x=0.0, y=0.0, z=0.0):
    geom = bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=radius)
    bmesh.ops.translate(bm, verts=geom["verts"], vec=(x, y, z))
    return geom["verts"]


def displace(verts, amp, seed):
    for v in verts:
        n = noise(v.co.x * 3 + seed, v.co.y * 3, v.co.z * 3 + seed)
        v.co += v.co.normalized() * amp * (n - 0.45)


def torus(bm, major, minor, u0, u1, su=18, sv=8, x=0.0, y=0.0, z=0.0):
    verts = []
    for i in range(su):
        u = u0 + (u1 - u0) * i / max(1, su - (0 if u1 - u0 < 6 else 0))
        ring = []
        for j in range(sv):
            v = math.tau * j / sv
            # Arch stands in the XZ plane (Blender), opening along -Z after centering.
            px = (major + minor * math.cos(v)) * math.cos(u)
            pz = (major + minor * math.cos(v)) * math.sin(u)
            py = minor * math.sin(v)
            ring.append(bm.verts.new((px + x, py + y, pz + z)))
        verts.append(ring)
    closed = abs((u1 - u0) - math.tau) < 0.05
    steps = su if closed else su - 1
    for i in range(steps):
        i2 = (i + 1) % su
        for j in range(sv):
            j2 = (j + 1) % sv
            bm.faces.new((verts[i][j], verts[i2][j], verts[i2][j2], verts[i][j2]))
    return [v for ring in verts for v in ring]


def uv_project(bm):
    layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.z) >= abs(n.x) and abs(n.z) >= abs(n.y):
                loop[layer].uv = (co.x * 0.5, co.y * 0.5)
            elif abs(n.x) >= abs(n.y):
                loop[layer].uv = (co.y * 0.5, co.z * 0.5)
            else:
                loop[layer].uv = (co.x * 0.5, co.z * 0.5)


def finish(name, bm, size, smooth=False):
    uv_project(bm)
    for face in bm.faces:
        face.smooth = smooth
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.update()
    xs, ys, zs = [], [], []
    for v in me.vertices:
        xs.append(v.co.x)
        ys.append(v.co.y)
        zs.append(v.co.z)
    dx = max(max(xs) - min(xs), 1e-5)
    dy = max(max(ys) - min(ys), 1e-5)
    dz = max(max(zs) - min(zs), 1e-5)
    cx, cy, cz = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (min(zs) + max(zs)) / 2
    # Blender size (X, Y depth, Z height) from Three size (width, height, depth).
    tx, tz, ty = size
    for v in me.vertices:
        v.co.x = (v.co.x - cx) / dx * tx
        v.co.y = (v.co.y - cy) / dy * ty
        v.co.z = (v.co.z - cz) / dz * tz
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def wall(name, courses=False):
    bm = bmesh.new()
    cube(bm, 1.9, 0.34, 2.55, z=0.05)
    cube(bm, 2.05, 0.5, 0.42, z=-1.25)
    cube(bm, 2.05, 0.46, 0.22, z=1.35)
    cube(bm, 0.16, 0.42, 2.7, x=-0.9)
    cube(bm, 0.16, 0.42, 2.7, x=0.9)
    if courses:
        for i in range(6):
            cube(bm, 1.7, 0.08, 0.08, z=-0.9 + i * 0.38)
    return finish(name, bm, KIT[name])


def window():
    bm = bmesh.new()
    cube(bm, 1.15, 0.12, 0.14, z=0.68)
    cube(bm, 1.15, 0.12, 0.14, z=-0.68)
    cube(bm, 0.12, 0.12, 1.4, x=-0.52)
    cube(bm, 0.12, 0.12, 1.4, x=0.52)
    cube(bm, 1.05, 0.28, 0.1, y=0.12, z=-0.72)
    cube(bm, 0.42, 0.06, 1.15, x=-0.72, y=0.16)
    cube(bm, 0.42, 0.06, 1.15, x=0.72, y=0.16)
    cube(bm, 0.08, 0.08, 1.2, x=-0.5, y=0.2)
    cube(bm, 0.08, 0.08, 1.2, x=0.5, y=0.2)
    return finish("window", bm, KIT["window"])


def door():
    bm = bmesh.new()
    cube(bm, 1.3, 0.16, 0.16, z=1.05)
    cube(bm, 0.14, 0.16, 2.2, x=-0.58)
    cube(bm, 0.14, 0.16, 2.2, x=0.58)
    cube(bm, 1.35, 0.36, 0.12, z=-1.1)
    # Door slab, ajar toward +Y.
    geom = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, verts=geom["verts"], vec=(0.5, 0.08, 2.0))
    bmesh.ops.rotate(bm, verts=geom["verts"], cent=(0, 0, 0), matrix=Matrix.Rotation(0.7, 3, "Z"))
    bmesh.ops.translate(bm, verts=geom["verts"], vec=(0.15, 0.28, -0.05))
    return finish("door", bm, KIT["door"])


def roof(name, bands):
    bm = bmesh.new()
    cube(bm, 2.0, 2.0, 0.16, z=0)
    for i in range(bands):
        cube(bm, 1.96, 0.12, 0.08, y=-0.9 + i * (1.8 / max(1, bands - 1)), z=0.1)
    cube(bm, 2.15, 2.15, 0.06, z=-0.1)
    return finish(name, bm, KIT[name])


def gable():
    bm = bmesh.new()
    # Triangle in XZ.
    v0 = bm.verts.new((-1, -0.15, -0.6))
    v1 = bm.verts.new((1, -0.15, -0.6))
    v2 = bm.verts.new((0, -0.15, 0.6))
    v3 = bm.verts.new((-1, 0.15, -0.6))
    v4 = bm.verts.new((1, 0.15, -0.6))
    v5 = bm.verts.new((0, 0.15, 0.6))
    bm.faces.new((v0, v1, v2))
    bm.faces.new((v5, v4, v3))
    bm.faces.new((v0, v3, v5, v2))
    bm.faces.new((v1, v2, v5, v4))
    bm.faces.new((v0, v1, v4, v3))
    return finish("gable", bm, KIT["gable"])


def chimney():
    bm = bmesh.new()
    cube(bm, 0.7, 0.7, 1.8, z=-0.1)
    cube(bm, 0.9, 0.9, 0.18, z=0.85)
    cube(bm, 0.55, 0.55, 0.25, z=1.0)
    return finish("chimney", bm, KIT["chimney"])


def arch():
    bm = bmesh.new()
    torus(bm, 0.9, 0.12, 0, math.pi, su=16, sv=8)
    cube(bm, 0.22, 0.28, 0.7, x=-0.9, z=-0.35)
    cube(bm, 0.22, 0.28, 0.7, x=0.9, z=-0.35)
    return finish("arch", bm, KIT["arch"])


def column():
    bm = bmesh.new()
    cone(bm, 0.16, 0.13, 2.4, 10, z=0)
    cube(bm, 0.36, 0.36, 0.16, z=-1.2)
    cube(bm, 0.4, 0.4, 0.18, z=1.25)
    cube(bm, 0.28, 0.28, 0.1, z=1.38)
    return finish("column", bm, KIT["column"])


def stair():
    bm = bmesh.new()
    for i in range(4):
        cube(bm, 1.3, 0.36, 0.18, y=-0.6 + i * 0.4, z=-0.45 + i * 0.28)
    return finish("stair", bm, KIT["stair"])


def balcony():
    bm = bmesh.new()
    cube(bm, 2.0, 0.9, 0.12, z=-0.45)
    for x in (-0.9, 0.9):
        cube(bm, 0.08, 0.08, 1.0, x=x, y=0.4, z=0.05)
    cube(bm, 1.9, 0.08, 0.08, y=0.4, z=0.5)
    return finish("balcony", bm, KIT["balcony"])


def railing():
    bm = bmesh.new()
    cube(bm, 2.0, 0.08, 0.08, z=0.4)
    for i in range(5):
        cube(bm, 0.07, 0.07, 0.9, x=-0.8 + i * 0.4, z=-0.05)
    return finish("railing", bm, KIT["railing"])


def cart():
    bm = bmesh.new()
    cube(bm, 1.5, 0.8, 0.12, z=0.15)
    cube(bm, 1.5, 0.08, 0.35, y=-0.36, z=0.35)
    cube(bm, 1.5, 0.08, 0.35, y=0.36, z=0.35)
    cube(bm, 0.08, 0.8, 0.35, x=-0.7, z=0.35)
    cube(bm, 1.3, 0.08, 0.08, z=-0.15)
    torus(bm, 0.28, 0.06, 0, math.tau, su=14, sv=6, x=-0.55, z=-0.35)
    torus(bm, 0.28, 0.06, 0, math.tau, su=14, sv=6, x=0.55, z=-0.35)
    return finish("cart", bm, KIT["cart"])


def barrel():
    bm = bmesh.new()
    cone(bm, 0.32, 0.28, 0.8, 12)
    torus(bm, 0.3, 0.025, 0, math.tau, su=14, sv=6, z=0.22)
    torus(bm, 0.3, 0.025, 0, math.tau, su=14, sv=6, z=-0.22)
    return finish("barrel", bm, KIT["barrel"], smooth=True)


def crate():
    bm = bmesh.new()
    cube(bm, 0.82, 0.82, 0.62)
    cube(bm, 0.9, 0.08, 0.08, y=-0.4, z=0.28)
    cube(bm, 0.9, 0.08, 0.08, y=0.4, z=0.28)
    cube(bm, 0.08, 0.9, 0.08, x=-0.4, z=0.28)
    cube(bm, 0.08, 0.9, 0.08, x=0.4, z=0.28)
    return finish("crate", bm, KIT["crate"])


def lantern():
    bm = bmesh.new()
    cube(bm, 0.16, 0.16, 0.06, z=0.22)
    cube(bm, 0.05, 0.05, 0.28)
    cube(bm, 0.2, 0.2, 0.16, z=-0.05)
    cube(bm, 0.08, 0.08, 0.08, z=-0.2)
    return finish("lantern", bm, KIT["lantern"])


def stall():
    bm = bmesh.new()
    for x, y in ((-1, -0.6), (1, -0.6), (-1, 0.6), (1, 0.6)):
        cube(bm, 0.08, 0.08, 2.0, x=x, y=y, z=-0.1)
    cube(bm, 2.3, 1.5, 0.08, z=0.95)
    cube(bm, 1.6, 0.7, 0.1, z=-0.55)
    return finish("stall", bm, KIT["stall"])


def shelf():
    bm = bmesh.new()
    cube(bm, 0.08, 0.32, 1.8, x=-0.55)
    cube(bm, 0.08, 0.32, 1.8, x=0.55)
    for z in (-0.55, 0.1, 0.7):
        cube(bm, 1.15, 0.32, 0.06, z=z)
    return finish("shelf", bm, KIT["shelf"])


def bottle():
    bm = bmesh.new()
    cone(bm, 0.07, 0.05, 0.22, 8, z=-0.06)
    cone(bm, 0.025, 0.02, 0.16, 8, z=0.14)
    return finish("bottle", bm, KIT["bottle"], smooth=True)


def table():
    bm = bmesh.new()
    cube(bm, 1.55, 0.85, 0.08, z=0.28)
    for x, y in ((-0.65, -0.32), (0.65, -0.32), (-0.65, 0.32), (0.65, 0.32)):
        cube(bm, 0.08, 0.08, 0.6, x=x, y=y, z=-0.05)
    return finish("table", bm, KIT["table"])


def bed():
    bm = bmesh.new()
    cube(bm, 1.2, 1.9, 0.16, z=-0.2)
    cube(bm, 1.15, 1.7, 0.12, z=-0.05)
    cube(bm, 1.15, 0.35, 0.22, y=-0.75, z=0.1)
    return finish("bed", bm, KIT["bed"])


def plank():
    bm = bmesh.new()
    cube(bm, 1.0, 1.0, 0.12)
    cube(bm, 0.96, 0.06, 0.04, y=-0.42, z=0.06)
    cube(bm, 0.96, 0.06, 0.04, y=0.42, z=0.06)
    return finish("plank", bm, KIT["plank"])


def post():
    bm = bmesh.new()
    cube(bm, 0.16, 0.16, 2.3)
    cube(bm, 0.22, 0.22, 0.08, z=1.15)
    return finish("post", bm, KIT["post"])


def finish_shared(named, size):
    meshes = []
    for name, bm, smooth in named:
        uv_project(bm)
        for face in bm.faces:
            face.smooth = smooth
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        meshes.append(me)
    xs, ys, zs = [], [], []
    for me in meshes:
        for v in me.vertices:
            xs.append(v.co.x)
            ys.append(v.co.y)
            zs.append(v.co.z)
    dx = max(max(xs) - min(xs), 1e-5)
    dy = max(max(ys) - min(ys), 1e-5)
    dz = max(max(zs) - min(zs), 1e-5)
    cx, cy, cz = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (min(zs) + max(zs)) / 2
    tx, tz, ty = size
    for me in meshes:
        for v in me.vertices:
            v.co.x = (v.co.x - cx) / dx * tx
            v.co.y = (v.co.y - cy) / dy * ty
            v.co.z = (v.co.z - cz) / dz * tz
        me.update()
        ob = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(ob)


def tree(name, seed, canopy):
    trunk = bmesh.new()
    leaves = bmesh.new()
    wood = cone(trunk, 0.16, 0.07, 2.6, 7, z=-1.3)
    displace(wood, 0.03, seed)
    for i, (x, y, z, h) in enumerate(((-0.15, 0.05, 0.2, 1.1), (0.2, -0.1, 0.55, 0.9), (0.0, 0.15, 0.9, 0.7))):
        branch = cone(trunk, 0.05, 0.02, h, 5, x=x, y=y, z=z)
        displace(branch, 0.02, seed + i)
    foliage = ico(leaves, canopy, 2, z=0.7)
    displace(foliage, canopy * 0.35, seed + 4)
    foliage2 = ico(leaves, canopy * 0.72, 1, x=0.35, z=1.15)
    displace(foliage2, canopy * 0.25, seed + 8)
    finish_shared([(f"{name}_trunk", trunk, True), (name, leaves, True)], KIT[name])


def rock(name, sub, amp):
    bm = bmesh.new()
    verts = ico(bm, 1.0, sub)
    displace(verts, amp, 3.2)
    # Flatten the bottom so it sits.
    for v in bm.verts:
        if v.co.z < -0.35:
            v.co.z = -0.35 + (v.co.z + 0.35) * 0.25
    return finish(name, bm, KIT[name], smooth=True)


def cliff():
    bm = bmesh.new()
    verts = ico(bm, 1.2, 2)
    displace(verts, 0.55, 9.0)
    for v in verts:
        v.co.x *= 1.8
        v.co.y *= 0.7
        if v.co.z < -0.2:
            v.co.z *= 0.4
    return finish("cliff", bm, KIT["cliff"], smooth=True)


def awning():
    bm = bmesh.new()
    cube(bm, 2.1, 1.4, 0.06, z=0.2)
    cube(bm, 2.1, 0.08, 0.12, y=-0.66)
    return finish("awning", bm, KIT["awning"])


def crop():
    bm = bmesh.new()
    for i in range(7):
        x = -0.4 + (i % 4) * 0.28
        y = -0.2 + (i // 4) * 0.3
        cone(bm, 0.05, 0.0, 0.55, 4, x=x, y=y, z=0.05)
    return finish("crop", bm, KIT["crop"])


def canopy():
    bm = bmesh.new()
    verts = ico(bm, 1.0, 2)
    displace(verts, 0.28, 2.2)
    return finish("canopy", bm, KIT["canopy"], smooth=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    builders = [
        lambda: wall("wall_plaster", False),
        lambda: wall("wall_stone", True),
        lambda: wall("wall_timber", False),
        window,
        door,
        lambda: roof("roof_clay", 7),
        lambda: roof("roof_slate", 9),
        lambda: finish("ridge", _ridge(), KIT["ridge"]),
        gable,
        chimney,
        arch,
        column,
        stair,
        balcony,
        railing,
        cart,
        barrel,
        crate,
        lantern,
        stall,
        shelf,
        bottle,
        table,
        bed,
        plank,
        post,
        lambda: tree("tree_a", 1.0, 1.15),
        lambda: tree("tree_b", 4.0, 0.95),
        lambda: tree("tree_c", 8.0, 1.35),
        lambda: rock("rock_a", 2, 0.45),
        lambda: rock("rock_b", 1, 0.35),
        cliff,
        awning,
        crop,
        canopy,
    ]
    for build in builders:
        build()
    measured = {}
    for ob in list(bpy.context.scene.objects):
        if ob.name.endswith("_trunk"):
            continue
        xs = [ob.matrix_world @ v.co for v in ob.data.vertices]
        dx = max(v.x for v in xs) - min(v.x for v in xs)
        dy = max(v.y for v in xs) - min(v.y for v in xs)
        dz = max(v.z for v in xs) - min(v.z for v in xs)
        measured[ob.name] = [round(dx, 3), round(dz, 3), round(dy, 3)]
    for name, size in KIT.items():
        if name.startswith("tree_"):
            measured[name] = [size[0], size[1], size[2]]
            measured[f"{name}_trunk"] = [size[0], size[1], size[2]]
    path = OUT
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="NONE",
        export_draco_mesh_compression_enable=False,
        export_animations=False,
    )
    lines = [
        "/** Generated by tools/build_kit.py. Sizes are meters in Three.js (width, height, depth). */",
        "export const KIT_FILE = '/models/kit.glb'",
        "export type KitAsset = {",
        "  id: string",
        "  node: string",
        "  size: [number, number, number]",
        "  material: string",
        "  license: string",
        "  collision: 'wall' | 'prop' | 'none'",
        "}",
        "export const KIT: Record<string, KitAsset> = {",
    ]
    materials = {
        "wall_plaster": "plaster",
        "wall_stone": "stone",
        "wall_timber": "timber",
        "window": "timber",
        "door": "timber",
        "roof_clay": "clay",
        "roof_slate": "slate",
        "ridge": "clay",
        "gable": "timber",
        "chimney": "stone",
        "arch": "stone",
        "column": "stone",
        "stair": "timber",
        "balcony": "timber",
        "railing": "timber",
        "cart": "wood",
        "barrel": "wood",
        "crate": "wood",
        "lantern": "glow",
        "stall": "wood",
        "shelf": "timber",
        "bottle": "bottle",
        "table": "wood",
        "bed": "wood",
        "plank": "wood",
        "post": "timber",
        "tree_a": "leaf",
        "tree_b": "leaf",
        "tree_c": "leaf",
        "tree_a_trunk": "timber",
        "tree_b_trunk": "timber",
        "tree_c_trunk": "timber",
        "rock_a": "stone",
        "rock_b": "stone",
        "cliff": "stone",
        "awning": "cloth",
        "crop": "wheat",
        "canopy": "leaf",
    }
    colliders = {
        "wall_plaster": "wall",
        "wall_stone": "wall",
        "wall_timber": "wall",
        "rock_a": "prop",
        "rock_b": "prop",
        "cliff": "prop",
        "tree_a": "prop",
        "tree_b": "prop",
        "tree_c": "prop",
        "tree_a_trunk": "prop",
        "tree_b_trunk": "prop",
        "tree_c_trunk": "prop",
    }
    for name, size in measured.items():
        mat = materials.get(name, "wood")
        col = colliders.get(name, "none")
        lines.append(
            f"  {name}: {{ id: '{name}', node: '{name}', size: [{size[0]}, {size[1]}, {size[2]}], material: '{mat}', license: 'original', collision: '{col}' }},"
        )
    lines.append("}")
    lines.append("")
    with open(MANIFEST, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))
    print("kit", os.path.getsize(path), "assets", len(measured))


def _ridge():
    bm = bmesh.new()
    cube(bm, 0.28, 2.0, 0.22)
    return bm


if __name__ == "__main__":
    main()
