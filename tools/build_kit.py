"""Superseded by tools/import_kit.py.

The live kit is the CC0 village and nature import plus original pieces.
Running this file would replace that kit with the older procedural meshes.
Set BELLHOLLOW_LEGACY_KIT=1 to build the procedural kit anyway.

Author the Bellhollow environment kit and export one uncompressed GLB.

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
    "wall_plaster": (2.0, 1.0, 0.46),
    "wall_stone": (2.0, 1.0, 0.5),
    "wall_timber": (2.0, 1.0, 0.42),
    "foundation_plaster": (2.0, 0.42, 0.56),
    "foundation_stone": (2.0, 0.42, 0.58),
    "foundation_timber": (2.0, 0.38, 0.5),
    "trim_plaster": (2.0, 0.16, 0.28),
    "trim_stone": (2.0, 0.16, 0.3),
    "trim_timber": (2.0, 0.14, 0.24),
    "lintel_plaster": (2.0, 0.28, 0.52),
    "lintel_stone": (2.0, 0.3, 0.54),
    "lintel_timber": (2.0, 0.26, 0.48),
    "window": (1.4, 1.7, 0.46),
    "door": (1.45, 2.3, 0.5),
    "roof_clay": (2.0, 0.36, 2.0),
    "roof_slate": (2.0, 0.36, 2.0),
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


def finish_parts(asset, pieces, size):
    """Fit every material part into one shared box. Names are asset__material."""
    named = [(f"{asset}__{material}", bm, smooth) for material, bm, smooth in pieces]
    finish_shared(named, size)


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
    """Plain infill. Plinth, border, and cornice live on their own modules."""
    bm = bmesh.new()
    cube(bm, 1.96, 0.4, 0.92)
    if courses:
        for i in range(3):
            cube(bm, 1.88, 0.045, 0.03, z=-0.28 + i * 0.28)
    return finish(name, bm, KIT[name])


def foundation(name):
    bm = bmesh.new()
    cube(bm, 1.96, 0.5, 0.26, z=0.04)
    cube(bm, 2.06, 0.58, 0.12, z=-0.12)
    return finish(name, bm, KIT[name])


def trim_band(name):
    bm = bmesh.new()
    cube(bm, 1.98, 0.22, 0.08, z=-0.02)
    cube(bm, 2.04, 0.16, 0.05, z=0.05)
    return finish(name, bm, KIT[name])


def lintel_piece(name):
    bm = bmesh.new()
    cube(bm, 1.96, 0.46, 0.16, z=-0.02)
    cube(bm, 2.06, 0.52, 0.07, z=0.08)
    return finish(name, bm, KIT[name])


def window():
    frame = bmesh.new()
    glass = bmesh.new()
    cube(frame, 0.14, 0.34, 1.5, x=-0.58)
    cube(frame, 0.14, 0.34, 1.5, x=0.58)
    cube(frame, 1.32, 0.34, 0.14, z=0.72)
    cube(frame, 1.42, 0.4, 0.12, z=-0.76)
    cube(frame, 0.08, 0.12, 1.28, x=-0.46, y=-0.06)
    cube(frame, 0.08, 0.12, 1.28, x=0.46, y=-0.06)
    cube(frame, 1.0, 0.12, 0.08, z=0.58, y=-0.06)
    for side in (-1, 1):
        geom = bmesh.ops.create_cube(frame, size=1.0)
        bmesh.ops.scale(frame, verts=geom["verts"], vec=(0.07, 0.36, 1.28))
        bmesh.ops.rotate(frame, verts=geom["verts"], cent=(0, 0, 0), matrix=Matrix.Rotation(side * 0.55, 3, "Z"))
        bmesh.ops.translate(frame, verts=geom["verts"], vec=(side * 0.64, 0.24, 0.02))
    cube(glass, 0.86, 0.02, 1.16, y=-0.1)
    return finish_parts("window", [("timber", frame, False), ("glass", glass, False)], KIT["window"])


def door():
    frame = bmesh.new()
    slab = bmesh.new()
    latch = bmesh.new()
    cube(frame, 0.14, 0.22, 2.15, x=-0.58)
    cube(frame, 0.14, 0.22, 2.15, x=0.58)
    cube(frame, 1.32, 0.22, 0.16, z=1.05)
    cube(frame, 1.4, 0.4, 0.12, z=-1.08)
    geom = bmesh.ops.create_cube(slab, size=1.0)
    bmesh.ops.scale(slab, verts=geom["verts"], vec=(0.48, 0.07, 1.95))
    bmesh.ops.rotate(slab, verts=geom["verts"], cent=(0, 0, 0), matrix=Matrix.Rotation(0.65, 3, "Z"))
    bmesh.ops.translate(slab, verts=geom["verts"], vec=(0.12, 0.26, -0.02))
    cube(slab, 0.1, 0.04, 0.55, x=-0.28, y=0.02, z=0.35)
    cube(latch, 0.06, 0.08, 0.16, x=0.18, y=0.34, z=0.05)
    return finish_parts("door", [("timber", frame, False), ("wood", slab, False), ("metal", latch, False)], KIT["door"])


def roof(name, bands, material):
    tiles = bmesh.new()
    eave = bmesh.new()
    cube(tiles, 1.96, 1.96, 0.1, z=0.04)
    for i in range(bands):
        cube(tiles, 1.98, 0.1, 0.06, y=-0.88 + i * (1.76 / max(1, bands - 1)), z=0.12)
    cube(eave, 2.12, 0.16, 0.1, y=-1.02, z=0.0)
    cube(eave, 2.16, 2.08, 0.04, z=-0.06)
    return finish_parts(name, [(material, tiles, False), ("timber", eave, False)], KIT[name])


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
    wood = bmesh.new()
    iron = bmesh.new()
    cube(wood, 1.5, 0.8, 0.12, z=0.15)
    cube(wood, 1.5, 0.08, 0.35, y=-0.36, z=0.35)
    cube(wood, 1.5, 0.08, 0.35, y=0.36, z=0.35)
    cube(wood, 0.08, 0.8, 0.35, x=-0.7, z=0.35)
    cube(wood, 1.3, 0.08, 0.08, z=-0.15)
    torus(iron, 0.28, 0.06, 0, math.tau, su=14, sv=6, x=-0.55, z=-0.35)
    torus(iron, 0.28, 0.06, 0, math.tau, su=14, sv=6, x=0.55, z=-0.35)
    return finish_parts("cart", [("wood", wood, False), ("metal", iron, True)], KIT["cart"])


def barrel():
    wood = bmesh.new()
    iron = bmesh.new()
    cone(wood, 0.32, 0.28, 0.8, 12)
    torus(iron, 0.31, 0.028, 0, math.tau, su=16, sv=6, z=0.24)
    torus(iron, 0.31, 0.028, 0, math.tau, su=16, sv=6, z=-0.24)
    torus(iron, 0.3, 0.02, 0, math.tau, su=16, sv=6, z=0.0)
    return finish_parts("barrel", [("wood", wood, True), ("metal", iron, True)], KIT["barrel"])


def crate():
    bm = bmesh.new()
    cube(bm, 0.82, 0.82, 0.62)
    cube(bm, 0.9, 0.08, 0.08, y=-0.4, z=0.28)
    cube(bm, 0.9, 0.08, 0.08, y=0.4, z=0.28)
    cube(bm, 0.08, 0.9, 0.08, x=-0.4, z=0.28)
    cube(bm, 0.08, 0.9, 0.08, x=0.4, z=0.28)
    return finish("crate", bm, KIT["crate"])


def lantern():
    iron = bmesh.new()
    glow = bmesh.new()
    cube(iron, 0.18, 0.18, 0.05, z=0.22)
    cube(iron, 0.04, 0.04, 0.32)
    cube(iron, 0.22, 0.04, 0.18, z=-0.02)
    cube(iron, 0.04, 0.22, 0.18, z=-0.02)
    cube(iron, 0.08, 0.08, 0.06, z=-0.2)
    cube(glow, 0.12, 0.12, 0.14, z=-0.02)
    return finish_parts("lantern", [("metal", iron, False), ("glow", glow, False)], KIT["lantern"])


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
    top = bmesh.new()
    legs = bmesh.new()
    cube(top, 1.55, 0.85, 0.08, z=0.28)
    for x, y in ((-0.65, -0.32), (0.65, -0.32), (-0.65, 0.32), (0.65, 0.32)):
        cube(legs, 0.08, 0.08, 0.6, x=x, y=y, z=-0.05)
    return finish_parts("table", [("wood", top, False), ("timber", legs, False)], KIT["table"])


def bed():
    frame = bmesh.new()
    cloth = bmesh.new()
    cube(frame, 1.22, 1.95, 0.14, z=-0.22)
    cube(frame, 1.18, 0.12, 0.28, y=-0.9, z=0.02)
    cube(frame, 0.08, 1.9, 0.22, x=-0.58, z=-0.05)
    cube(frame, 0.08, 1.9, 0.22, x=0.58, z=-0.05)
    cube(cloth, 1.05, 1.6, 0.14, z=-0.04)
    cube(cloth, 1.02, 0.28, 0.2, y=-0.72, z=0.12)
    return finish_parts("bed", [("wood", frame, False), ("cloth", cloth, False)], KIT["bed"])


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
    foliage3 = ico(leaves, canopy * 0.55, 1, x=-0.4, y=0.2, z=0.45)
    displace(foliage3, canopy * 0.2, seed + 12)
    finish_shared([(f"{name}_trunk", trunk, True), (name, leaves, True)], KIT[name])


def rock(name, sub, amp):
    stone = bmesh.new()
    moss = bmesh.new()
    verts = ico(stone, 1.0, sub)
    displace(verts, amp, 3.2)
    for v in stone.verts:
        if v.co.z < -0.35:
            v.co.z = -0.35 + (v.co.z + 0.35) * 0.25
    cap = ico(moss, 0.42, 1, z=0.38)
    displace(cap, 0.1, 2.4)
    return finish_parts(name, [("stone", stone, True), ("leaf", moss, True)], KIT[name])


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
    if os.environ.get("BELLHOLLOW_LEGACY_KIT") != "1":
        raise SystemExit("The live kit is tools/import_kit.py. Set BELLHOLLOW_LEGACY_KIT=1 to build the old procedural kit.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    builders = [
        lambda: wall("wall_plaster", False),
        lambda: wall("wall_stone", True),
        lambda: wall("wall_timber", False),
        lambda: foundation("foundation_plaster"),
        lambda: foundation("foundation_stone"),
        lambda: foundation("foundation_timber"),
        lambda: trim_band("trim_plaster"),
        lambda: trim_band("trim_stone"),
        lambda: trim_band("trim_timber"),
        lambda: lintel_piece("lintel_plaster"),
        lambda: lintel_piece("lintel_stone"),
        lambda: lintel_piece("lintel_timber"),
        window,
        door,
        lambda: roof("roof_clay", 7, "clay"),
        lambda: roof("roof_slate", 9, "slate"),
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
    parts = {}
    for ob in list(bpy.context.scene.objects):
        if ob.type != "MESH":
            continue
        if "__" in ob.name:
            asset, material = ob.name.split("__", 1)
            parts.setdefault(asset, []).append((ob.name, material))
            continue
        if ob.name.endswith("_trunk"):
            continue
        xs = [ob.matrix_world @ v.co for v in ob.data.vertices]
        dx = max(v.x for v in xs) - min(v.x for v in xs)
        dy = max(v.y for v in xs) - min(v.y for v in xs)
        dz = max(v.z for v in xs) - min(v.z for v in xs)
        measured[ob.name] = [round(dx, 3), round(dz, 3), round(dy, 3)]
    for name, size in KIT.items():
        if name.startswith("tree_") or name in parts:
            measured[name] = [size[0], size[1], size[2]]
        if name.startswith("tree_"):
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
        "export type KitPart = { node: string; material: string }",
        "export type KitAsset = {",
        "  id: string",
        "  node: string",
        "  size: [number, number, number]",
        "  material: string",
        "  license: string",
        "  collision: 'wall' | 'prop' | 'none'",
        "  parts?: KitPart[]",
        "}",
        "export const KIT: Record<string, KitAsset> = {",
    ]
    materials = {
        "wall_plaster": "plaster",
        "wall_stone": "stone",
        "wall_timber": "timber",
        "foundation_plaster": "plaster",
        "foundation_stone": "stone",
        "foundation_timber": "timber",
        "trim_plaster": "plaster",
        "trim_stone": "stone",
        "trim_timber": "timber",
        "lintel_plaster": "plaster",
        "lintel_stone": "stone",
        "lintel_timber": "timber",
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
        "foundation_plaster": "wall",
        "foundation_stone": "wall",
        "foundation_timber": "wall",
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
        part_src = ""
        if name in parts:
            body = ", ".join("{ node: '%s', material: '%s' }" % (node, material) for node, material in parts[name])
            part_src = f", parts: [{body}]"
        lines.append(
            f"  {name}: {{ id: '{name}', node: '{name}', size: [{size[0]}, {size[1]}, {size[2]}], material: '{mat}', license: 'original', collision: '{col}'{part_src} }},"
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
