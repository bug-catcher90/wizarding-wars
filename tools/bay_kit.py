"""Assembled wall bay for Bellhollow. Original geometry, game scale.

Blender Z is up. The room-facing side is Blender -Y, which is +Z in Three
after a Y-up export. A yaw of 0 therefore presents the bay into a room from
a north wall, and the same yaw used for the plaster modules turns it onto
the other three walls. Pieces are centered, so the loader seats them by height.

The door leaf stays in the village kit and pivots on its own hinge. This file
builds the frame, the glazed casement, the shutter, and the wall plates that
share that frame's origin. Anchors are written into bayManifest.ts.

  blender --background --python tools/bay_kit.py
"""

import json
import math
import os

import bmesh
import bpy
import mathutils

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "public", "models", "bay.glb")
MANIFEST = os.path.join(ROOT, "src", "data", "bayManifest.ts")

RECORDS = []

# Measured on the imported plaster doorway and the closed leaf.
# The wall hole stays ~1.30 m to 2.05 m, then arches shut by 2.55 m.
# The leaf stays ~1.09 m until 2.05 m and is only 0.32 m at 2.30 m.
DOOR_OPENING = 1.30
DOOR_LEAF = 1.12
DOOR_LEAF_TOP = 0.34
WIN_OPENING = 1.20
WIN_CLEAR = 1.10


# Body of the frame, then an elliptical head. The inner arch is inside the
# leaf (0.34 m at 2.30 m) and the outer arch is outside the plaster hole.
DOOR_SPRING = 2.02
DOOR_INNER_HALF = 0.44
DOOR_INNER_RISE = 0.24
DOOR_OUTER_HALF = 0.78
DOOR_OUTER_RISE = 0.62
# The village leaf is 1.12 m wide. 1.16 m clear is about 2 cm once the hinge is seated.
DOOR_BODY = 0.58


def door_inner_half(z):
    if z <= DOOR_SPRING:
        return DOOR_BODY
    t = (z - DOOR_SPRING) / DOOR_INNER_RISE
    if t >= 1.0:
        return 0.0
    return DOOR_BODY * math.sqrt(max(0.0, 1.0 - t * t))


def door_outer_half(z):
    if z <= DOOR_SPRING:
        return DOOR_OUTER_HALF
    t = (z - DOOR_SPRING) / DOOR_OUTER_RISE
    if t >= 1.0:
        return 0.0
    return DOOR_OUTER_HALF * math.sqrt(max(0.0, 1.0 - t * t))


DOOR_BANDS = []
DOOR_CLEAR = []
_z = 0.0
while _z < DOOR_SPRING + DOOR_OUTER_RISE - 1e-6:
    _z1 = min(DOOR_SPRING + DOOR_OUTER_RISE, _z + 0.1)
    DOOR_BANDS.append((_z, round(_z1, 3)))
    DOOR_CLEAR.append(round(door_inner_half((_z + _z1) * 0.5) * 2.0, 3))
    _z = _z1


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def new_mat(name, color, rough=0.72, metal=0.0, emit=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = emit
    if emit > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*color, 1)
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    tint = tree.nodes.new("ShaderNodeRGB")
    tint.outputs[0].default_value = (*color, 1)
    attr = tree.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Color"
    mix = tree.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    tree.links.new(tint.outputs[0], mix.inputs["A"])
    tree.links.new(attr.outputs["Color"], mix.inputs["B"])
    tree.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    return mat


def add_box(bm, center, size):
    geom = bmesh.ops.create_cube(bm, size=1)
    for vert in geom["verts"]:
        vert.co.x = vert.co.x * size[0] + center[0]
        vert.co.y = vert.co.y * size[1] + center[1]
        vert.co.z = vert.co.z * size[2] + center[2]


def vary(bm, amount, seed):
    layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            n = 0.5 + 0.5 * math.sin(co.x * 13.1 + co.y * 7.7 + co.z * 5.3 + seed)
            span = max(amount, 0.18) if amount > 0 else 0.0
            f = 1.0 - span * (1.0 - n)
            loop[layer] = (f, f * 0.97, f * 0.93, 1.0)


def _axis_vector(index):
    return mathutils.Vector(((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0))[index])


def author_uvs(me):
    """Metre UVs. A long face follows its long edge. A broad face follows the piece.

    Seat triangles share one direction instead of radiating. A rail or a stile
    follows its own length. The atlas bind only scales these coordinates.
    """
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    if not bm.verts:
        bm.free()
        return
    spans = []
    for index in range(3):
        coords = [vert.co[index] for vert in bm.verts]
        spans.append(max(coords) - min(coords))
    order = sorted(range(3), key=lambda index: spans[index], reverse=True)
    primary = _axis_vector(order[0])
    secondary = _axis_vector(order[1])

    def project(face, direction):
        flat = direction - face.normal * direction.dot(face.normal)
        return flat if flat.length > 0.2 else None

    for face in bm.faces:
        ranked = sorted(
            ((edge.verts[1].co - edge.verts[0].co) for edge in face.edges),
            key=lambda vector: vector.length,
            reverse=True,
        )
        tangent = None
        if len(ranked) >= 2 and ranked[0].length > ranked[1].length * 1.6 and ranked[0].length > 1e-5:
            tangent = ranked[0].normalized()
        if tangent is None:
            tangent = project(face, primary) or project(face, secondary)
        if tangent is None:
            tangent = ranked[0].normalized() if ranked and ranked[0].length > 1e-8 else mathutils.Vector((1.0, 0.0, 0.0))
        else:
            tangent = tangent.normalized()
        bitangent = face.normal.cross(tangent)
        if bitangent.length < 1e-8:
            bitangent = tangent.cross(face.normal)
        bitangent.normalize()
        for loop in face.loops:
            # Absolute metres along the face axes, so neighbouring boards share a grain.
            loop[uv_layer].uv = (loop.vert.co.dot(tangent), loop.vert.co.dot(bitangent))
    bm.to_mesh(me)
    bm.free()
    me["metres"] = 1


def mesh_of(name, bm, material, grain=0.08, seed=0.0):
    vary(bm, grain, seed)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    author_uvs(me)
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(material)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bounds(objects):
    mn = [1e9, 1e9, 1e9]
    mx = [-1e9, -1e9, -1e9]
    for obj in objects:
        for vert in obj.data.vertices:
            co = obj.matrix_world @ vert.co
            for i in range(3):
                mn[i] = min(mn[i], co[i])
                mx[i] = max(mx[i], co[i])
    return mn, mx


def center_group(objects):
    mn, mx = bounds(objects)
    delta = [-(mn[i] + mx[i]) * 0.5 for i in range(3)]
    for obj in objects:
        for vert in obj.data.vertices:
            vert.co.x += delta[0]
            vert.co.y += delta[1]
            vert.co.z += delta[2]
        obj.data.update()
    mn, mx = bounds(objects)
    return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]]


GROUPS = {
    "architecture": "Architecture",
    "furniture": "Fitted furniture",
    "cloth": "Cloth",
    "damage": "Damage",
    "furn": "Fitted furniture",
    "shutter": "Architecture",
    "plate": "Architecture",
}


def collection(name):
    col = bpy.data.collections.get(name)
    if col is None:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def keep(asset, objects, kind):
    dims = center_group(objects)
    size = [round(dims[0], 3), round(dims[2], 3), round(dims[1], 3)]
    RECORDS.append((asset, [ob.name for ob in objects], size, kind))
    col = collection(GROUPS.get(kind, "Loose props"))
    for ob in objects:
        if ob.name not in col.objects:
            col.objects.link(ob)
    print("bay", asset, size, kind)


def _quad(bm, a, b, c, d):
    bm.faces.new((bm.verts.new(a), bm.verts.new(b), bm.verts.new(c), bm.verts.new(d)))


def _shell(bm, samples, depth):
    """Sloped frame between (z, outer half, inner half) rings. Inner half 0 is solid."""
    y0 = -depth * 0.5
    y1 = depth * 0.5

    def seg(z0, oh0, ih0, z1, oh1, ih1):
        if ih0 < 0.012 and ih1 < 0.012:
            _quad(bm, (-oh0, y0, z0), (oh0, y0, z0), (oh1, y0, z1), (-oh1, y0, z1))
            _quad(bm, (-oh1, y1, z1), (oh1, y1, z1), (oh0, y1, z0), (-oh0, y1, z0))
            _quad(bm, (-oh0, y0, z0), (-oh1, y0, z1), (-oh1, y1, z1), (-oh0, y1, z0))
            _quad(bm, (oh0, y1, z0), (oh1, y1, z1), (oh1, y0, z1), (oh0, y0, z0))
            return
        ih0 = max(ih0, 0.01)
        ih1 = max(ih1, 0.01)
        _quad(bm, (-oh0, y0, z0), (-ih0, y0, z0), (-ih1, y0, z1), (-oh1, y0, z1))
        _quad(bm, (ih0, y0, z0), (oh0, y0, z0), (oh1, y0, z1), (ih1, y0, z1))
        _quad(bm, (-oh1, y1, z1), (-ih1, y1, z1), (-ih0, y1, z0), (-oh0, y1, z0))
        _quad(bm, (ih1, y1, z1), (oh1, y1, z1), (oh0, y1, z0), (ih0, y1, z0))
        _quad(bm, (-oh0, y0, z0), (-oh1, y0, z1), (-oh1, y1, z1), (-oh0, y1, z0))
        _quad(bm, (oh1, y0, z1), (oh0, y0, z0), (oh0, y1, z0), (oh1, y1, z1))
        _quad(bm, (-ih1, y0, z1), (-ih0, y0, z0), (-ih0, y1, z0), (-ih1, y1, z1))
        _quad(bm, (ih0, y0, z0), (ih1, y0, z1), (ih1, y1, z1), (ih0, y1, z0))

    for i in range(len(samples) - 1):
        z0, oh0, ih0 = samples[i]
        z1, oh1, ih1 = samples[i + 1]
        seg(z0, oh0, ih0, z1, oh1, ih1)
    z0, oh0, ih0 = samples[0]
    if ih0 < 0.012:
        _quad(bm, (-oh0, y0, z0), (oh0, y0, z0), (oh0, y1, z0), (-oh0, y1, z0))
    else:
        _quad(bm, (-oh0, y0, z0), (-ih0, y0, z0), (-ih0, y1, z0), (-oh0, y1, z0))
        _quad(bm, (ih0, y0, z0), (oh0, y0, z0), (oh0, y1, z0), (ih0, y1, z0))
    z, oh, ih = samples[-1]
    if ih < 0.012:
        _quad(bm, (-oh, y0, z), (-oh, y1, z), (oh, y1, z), (oh, y0, z))
    else:
        _quad(bm, (-oh, y1, z), (-ih, y1, z), (-ih, y0, z), (-oh, y0, z))
        _quad(bm, (ih, y1, z), (oh, y1, z), (oh, y0, z), (ih, y0, z))
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-4)


def door_frame(prefix, trim, iron, depth=0.48):
    """Straight jambs and a smooth arched head. The head stays outside the plaster hole and inside the leaf."""
    bm = bmesh.new()
    jamb = DOOR_OUTER_HALF - DOOR_BODY
    cx = DOOR_BODY + jamb * 0.5
    add_box(bm, (-cx, 0, DOOR_SPRING * 0.5), (jamb, depth, DOOR_SPRING))
    add_box(bm, (cx, 0, DOOR_SPRING * 0.5), (jamb, depth, DOOR_SPRING))
    samples = []
    z = DOOR_SPRING
    crown = DOOR_SPRING + DOOR_OUTER_RISE
    while z < crown - 1e-6:
        samples.append((z, door_outer_half(z), door_inner_half(z)))
        z = min(crown, z + 0.035)
    samples.append((crown, 0.02, 0.0))
    _shell(bm, samples, depth)
    stop = DOOR_BODY - 0.03
    add_box(bm, (-stop, -0.10, 1.00), (0.028, 0.045, 1.96))
    add_box(bm, (stop, -0.10, 1.00), (0.028, 0.045, 1.96))
    add_box(bm, (0, 0.0, 0.03), (1.40, depth + 0.02, 0.06))
    frame = mesh_of(f"{prefix}__frame", bm, trim, grain=0.08, seed=1)
    bm = bmesh.new()
    for hinge_z in (0.38, 1.12, 1.82):
        add_box(bm, (-0.62, -0.02, hinge_z), (0.09, 0.07, 0.15))
        add_box(bm, (-0.70, -0.02, hinge_z), (0.04, 0.045, 0.055))
    add_box(bm, (0.56, -0.08, 1.05), (0.055, 0.07, 0.13))
    add_box(bm, (0.52, -0.13, 1.05), (0.03, 0.035, 0.06))
    hardware = mesh_of(f"{prefix}__iron", bm, iron, grain=0.02, seed=3)
    keep(prefix, [frame, hardware], "door")


def window_bay(prefix, trim, sill_mat, iron, depth=0.46, crown=2.86, flat=False, outer_half=0.73):
    """Casement, solid head over the plaster arch, sill proud of both faces.

    The top storey sits under a roof whose underside is about 2.37 m above
    that floor, so its head stops there. Lower storeys use the full arch.
    """
    clear_half = WIN_CLEAR * 0.5
    spring = 2.16
    rise = crown - spring
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.015), (0.03, 0.03, 0.03))
    jamb = outer_half - clear_half
    cx = clear_half + jamb * 0.5
    add_box(bm, (-cx, 0, (1.08 + spring) * 0.5), (jamb, depth, spring - 1.08))
    add_box(bm, (cx, 0, (1.08 + spring) * 0.5), (jamb, depth, spring - 1.08))
    add_box(bm, (0, -0.02, 1.72), (0.05, depth * 0.55, 0.86))
    # Two sash frames, in front of the glass, with a mullion between them.
    for x in (-0.29, 0.29):
        add_box(bm, (x, -0.03, 1.33), (0.50, 0.028, 0.035))
        add_box(bm, (x, -0.03, 2.11), (0.50, 0.028, 0.035))
        add_box(bm, (x - 0.23, -0.03, 1.72), (0.03, 0.028, 0.76))
        add_box(bm, (x + 0.23, -0.03, 1.72), (0.03, 0.028, 0.76))
    samples = []
    z = spring - 0.02
    while z < spring + rise - 1e-6:
        if flat:
            oh = outer_half if z < crown - 0.04 else outer_half * 0.9
        else:
            t = max(0.0, (z - spring) / rise)
            oh = outer_half * math.sqrt(max(0.0, 1.0 - t * t))
        samples.append((z, max(oh, 0.02), 0.0))
        z += 0.04
    samples.append((crown, 0.02, 0.0))
    _shell(bm, samples, depth)
    wood = mesh_of(f"{prefix}__frame", bm, trim, grain=0.08, seed=2)
    # Two panes, each tucked behind the mullion so the opening reads as a pair.
    bm = bmesh.new()
    for x in (-0.29, 0.29):
        add_box(bm, (x, -0.018, 1.72), (0.52, 0.012, 0.74))
    glass = mesh_of(f"{prefix}__glass", bm, trim, grain=0)
    glass.data.materials.clear()
    bm = bmesh.new()
    add_box(bm, (0, -0.036, 1.72), (0.05, 0.014, 0.78))
    for x0 in (-0.52, 0.02):
        diamond_leads(bm, x0, x0 + 0.48, 1.37, 2.07, -0.034)
    add_box(bm, (0.22, -0.046, 1.55), (0.045, 0.016, 0.06))
    add_box(bm, (-0.22, -0.046, 1.55), (0.045, 0.016, 0.06))
    lead = mesh_of(f"{prefix}__lead", bm, iron, grain=0.02, seed=4)
    bm = bmesh.new()
    outer = -depth * 0.5
    add_box(bm, (0, outer - 0.05, 1.08), (outer_half * 2 + 0.24, 0.12, 0.08))
    sill = mesh_of(f"{prefix}__sill", bm, sill_mat, grain=0.08, seed=5)
    keep(prefix, [wood, glass, lead, sill], "window")


def assign_glass(obj, material):
    obj.data.materials.clear()
    obj.data.materials.append(material)


def _prism(bm, a, b, y, half=0.007, lift=0.012):
    """A thin came from (x,z) a to (x,z) b, standing on y."""
    dx = b[0] - a[0]
    dz = b[1] - a[1]
    length = math.hypot(dx, dz) or 1.0
    px = -dz / length * half
    pz = dx / length * half
    y0 = y
    y1 = y + lift
    _quad(bm, (a[0] - px, y0, a[1] - pz), (a[0] + px, y0, a[1] + pz), (b[0] + px, y0, b[1] + pz), (b[0] - px, y0, b[1] - pz))
    _quad(bm, (a[0] - px, y1, a[1] - pz), (b[0] - px, y1, b[1] - pz), (b[0] + px, y1, b[1] + pz), (a[0] + px, y1, a[1] + pz))
    _quad(bm, (a[0] - px, y0, a[1] - pz), (b[0] - px, y0, b[1] - pz), (b[0] - px, y1, b[1] - pz), (a[0] - px, y1, a[1] - pz))
    _quad(bm, (a[0] + px, y0, a[1] + pz), (a[0] + px, y1, a[1] + pz), (b[0] + px, y1, b[1] + pz), (b[0] + px, y0, b[1] + pz))


def diamond_leads(bm, x0, x1, z0, z1, y):
    """Slim diagonal cames across one seated pane."""
    step = 0.18
    span = (x1 - x0) + (z1 - z0) + step

    def clip(family):
        t = -span
        while t < span:
            pts = []
            for x in (x0, x1):
                z = (x - t) if family == 0 else (t - x)
                if z0 - 1e-6 <= z <= z1 + 1e-6:
                    pts.append((x, z))
            for z in (z0, z1):
                x = (z + t) if family == 0 else (t - z)
                if x0 - 1e-6 <= x <= x1 + 1e-6:
                    pts.append((x, z))
            uniq = []
            for p in pts:
                if not any(abs(p[0] - q[0]) < 1e-4 and abs(p[1] - q[1]) < 1e-4 for q in uniq):
                    uniq.append(p)
            if len(uniq) >= 2:
                uniq.sort()
                if math.hypot(uniq[-1][0] - uniq[0][0], uniq[-1][1] - uniq[0][1]) > 0.05:
                    _prism(bm, uniq[0], uniq[-1], y, 0.0055, 0.009)
            t += step

    clip(0)
    clip(1)


def ring_wall(bm, r_out, r_in, z0, z1, segs=16, ox=0.0, oy=0.0):
    """Open cylinder. r_in 0 closes the bottom only."""
    angles = [i * math.tau / segs for i in range(segs)]

    def at(r, z, i):
        return (ox + r * math.cos(angles[i]), oy + r * math.sin(angles[i]), z)

    for i in range(segs):
        j = (i + 1) % segs
        _quad(bm, at(r_out, z0, i), at(r_out, z0, j), at(r_out, z1, j), at(r_out, z1, i))
        if r_in > 0.001:
            _quad(bm, at(r_in, z1, i), at(r_in, z1, j), at(r_in, z0, j), at(r_in, z0, i))
            _quad(bm, at(r_out, z1, i), at(r_in, z1, i), at(r_in, z1, j), at(r_out, z1, j))
            _quad(bm, at(r_in, z0, i), at(r_out, z0, i), at(r_out, z0, j), at(r_in, z0, j))
        else:
            _quad(bm, at(0, z0, i), at(r_out, z0, i), at(r_out, z0, j), at(0, z0, j))


def handle_loop(bm, cx, cz, radius, tube, segs=12, cy=0.0):
    """A handle in the XZ plane with a real opening. The loop sits on +X."""
    angles = []
    a = -0.55 * math.pi
    while a < 0.55 * math.pi + 1e-6:
        angles.append(a)
        a += (1.1 * math.pi) / segs
    rings = []
    for ang in angles:
        center = (cx + math.cos(ang) * radius, cy, cz + math.sin(ang) * radius)
        ring = []
        for k in range(8):
            t = k * math.tau / 8
            # Tube cross-section in the plane normal to the arc's tangent.
            rx = math.cos(ang)
            rz = math.sin(ang)
            ring.append((
                center[0] + math.cos(t) * tube * rx,
                center[1] + math.sin(t) * tube,
                center[2] + math.cos(t) * tube * rz,
            ))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a_ring = rings[i]
        b_ring = rings[i + 1]
        for k in range(8):
            n = (k + 1) % 8
            _quad(bm, a_ring[k], b_ring[k], b_ring[n], a_ring[n])


def cloth_drape(bm, width, length, folds, amp, hem=0.04, thick=0.012, cols=12, rows=16):
    """Cloth hanging from z=length. Folds grow toward a broken hem."""
    layers = []
    for side in (0, 1):
        grid = []
        y_base = (side - 0.5) * thick
        for j in range(rows + 1):
            v = j / rows
            row = []
            sag = v * v
            for i in range(cols + 1):
                u = i / cols
                x = (u - 0.5) * width * (1.0 - 0.06 * sag)
                wave = math.sin((u * folds + side) * math.pi) * amp * sag
                flare = math.sin(u * math.pi * 2.0 + j) * hem * max(0.0, v - 0.72) / 0.28
                z = length * (1.0 - v) - max(0.0, flare)
                row.append((x, y_base + wave, z))
            grid.append(row)
        layers.append(grid)
    for grid in layers:
        for j in range(rows):
            for i in range(cols):
                _quad(bm, grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])
    # Collar, the hook passes through this.
    add_box(bm, (0, 0, length + 0.02), (0.10, 0.04, 0.05))
    add_box(bm, (0, 0, length + 0.045), (0.04, 0.04, 0.04))


def add_pitched(bm, center, size, pitch):
    """A box rotated about local X, used for roof slopes and an open ledger."""
    geom = bmesh.ops.create_cube(bm, size=1)
    c = math.cos(pitch)
    s = math.sin(pitch)
    for vert in geom["verts"]:
        x = vert.co.x * size[0]
        y = vert.co.y * size[1]
        z = vert.co.z * size[2]
        vert.co.x = x + center[0]
        vert.co.y = y * c - z * s + center[1]
        vert.co.z = y * s + z * c + center[2]


def build_inn_pieces(oak, timber, stone, stone_dark, iron, linen, clay, pewter, brass):
    """Inn counter, kitchen, privy, and the supper that was left behind. Meters, Z up."""
    pale = new_mat("bay_pale", (0.74, 0.61, 0.40), 0.55)
    soot = new_mat("bay_soot", (0.14, 0.12, 0.11), 0.9)
    ember = new_mat("bay_ember", (0.85, 0.32, 0.08), 0.5, 0.0, emit=1.4)
    paper = new_mat("bay_paper", (0.78, 0.72, 0.58), 0.8)
    wet = new_mat("bay_spill", (0.18, 0.10, 0.08), 0.15, 0.05)
    pit = new_mat("bay_pit", (0.02, 0.02, 0.018), 0.95)

    # Long counter. One nosing on the top. Recessed fields stay on __recess.
    # Customer front is Blender -Y. West end is closed. East end is open.
    # Fields stay darker than the frame even before the inn recolors the stiles.
    recess_mat = new_mat("bay_longbar_recess", (0.08, 0.05, 0.03), 0.74)
    top_bm = bmesh.new()
    profile = [(0.43, 1.043), (-0.41, 1.043)]
    for step in range(1, 5):
        ang = step * (math.pi / 2) / 4
        profile.append((-0.41 - 0.02 * math.sin(ang), 1.023 + 0.02 * math.cos(ang)))
    profile.extend([(-0.43, 1.013), (-0.40, 1.013), (-0.40, 0.998), (0.43, 0.998)])
    count = len(profile)
    west = [top_bm.verts.new((-2.70, y, z)) for y, z in profile]
    east = [top_bm.verts.new((2.70, y, z)) for y, z in profile]
    top_bm.faces.new(west)
    top_bm.faces.new(list(reversed(east)))
    for index in range(count):
        nxt = (index + 1) % count
        top_bm.faces.new((west[index], east[index], east[nxt], west[nxt]))
    top = mesh_of("bay_longbar__top", top_bm, timber, grain=0.05, seed=41)
    bm = bmesh.new()
    panels = bmesh.new()
    bays = 8
    step = (5.4 - 0.064) / bays
    stile_xs = [-2.70 + 0.032 + index * step for index in range(bays + 1)]
    for x in stile_xs:
        add_box(bm, (x, -0.378, 0.525), (0.064, 0.044, 0.91))
    add_box(bm, (0, -0.378, 0.93), (5.40, 0.044, 0.10))
    add_box(bm, (0, -0.378, 0.12), (5.40, 0.044, 0.10))
    for index in range(bays):
        cx = (stile_xs[index] + stile_xs[index + 1]) * 0.5
        opening = step - 0.064
        # Stile front is y=-0.400. The panel face sits 40 mm behind it.
        add_box(panels, (cx, -0.354, 0.525), (opening + 0.02, 0.012, 0.73))
    add_box(bm, (-2.66, 0.0, 0.50), (0.07, 0.70, 0.96))
    for leg in (-2.2, -0.7, 0.7, 2.25):
        add_box(bm, (leg, 0.28, 0.48), (0.08, 0.08, 0.96))
    add_box(bm, (0, -0.30, 0.50), (5.05, 0.04, 0.78))
    add_box(bm, (0, 0.32, 0.14), (4.6, 0.045, 0.045))
    add_box(bm, (0, -0.36, 0.18), (4.9, 0.035, 0.035))
    wood = mesh_of("bay_longbar__wood", bm, bpy.data.materials["bay_oxblood"], grain=0.08, seed=40)
    recess = mesh_of("bay_longbar__recess", panels, recess_mat, grain=0.06, seed=40.5)
    keep("bay_longbar", [wood, recess, top], "furniture")

    bm = bmesh.new()
    add_box(bm, (0, -0.15, 1.01), (0.7, 0.78, 0.07))
    add_box(bm, (0, -0.5, 0.5), (0.64, 0.06, 0.94))
    add_box(bm, (-0.32, -0.1, 0.5), (0.06, 0.7, 0.94))
    add_box(bm, (0, 0.16, 0.16), (0.5, 0.04, 0.04))
    keep("bay_return", [mesh_of("bay_return__wood", bm, oak, grain=0.08, seed=42)], "furniture")

    bm = bmesh.new()
    for z0, z1, radius in ((0.02, 0.14, 0.2), (0.14, 0.32, 0.26), (0.32, 0.5, 0.26), (0.5, 0.64, 0.2)):
        ring_wall(bm, radius, radius - 0.018, z0, z1, 14)
    ring_wall(bm, 0.18, 0, 0.0, 0.025, 12)
    ring_wall(bm, 0.18, 0, 0.64, 0.665, 12)
    staves = mesh_of("bay_cask__wood", bm, oak, grain=0.1, seed=43)
    bm = bmesh.new()
    for hoop in (0.1, 0.32, 0.54):
        ring_wall(bm, 0.275, 0.25, hoop, hoop + 0.022, 14)
    add_box(bm, (0.3, 0, 0.3), (0.1, 0.028, 0.028))
    add_box(bm, (0.34, 0, 0.25), (0.028, 0.028, 0.08))
    keep("bay_cask", [staves, mesh_of("bay_cask__iron", bm, iron, grain=0.02, seed=44)], "furniture")

    bm = bmesh.new()
    add_box(bm, (-0.42, 0.05, 0.42), (0.16, 0.72, 0.84))
    add_box(bm, (0.42, 0.05, 0.42), (0.16, 0.72, 0.84))
    add_box(bm, (0, 0.05, 0.1), (0.68, 0.72, 0.2))
    add_box(bm, (0, 0.32, 0.55), (0.68, 0.14, 0.7))
    add_box(bm, (0, 0.08, 1.2), (0.78, 0.62, 0.55))
    add_box(bm, (0, 0.08, 1.75), (0.32, 0.32, 0.55))
    cheeks = mesh_of("bay_cookfire__stone", bm, stone, grain=0.06, seed=45)
    bm = bmesh.new()
    add_box(bm, (0, -0.02, 0.4), (0.46, 0.36, 0.42))
    mouth = mesh_of("bay_cookfire__soot", bm, soot, grain=0.02, seed=46)
    bm = bmesh.new()
    add_box(bm, (0, -0.02, 0.16), (0.28, 0.2, 0.04))
    coals = mesh_of("bay_cookfire__ember", bm, ember, grain=0.0, seed=47)
    bm = bmesh.new()
    ring_wall(bm, 0.16, 0.13, 0.22, 0.4, 12)
    ring_wall(bm, 0.18, 0.14, 0.4, 0.46, 12)
    add_box(bm, (0.22, 0, 0.95), (0.04, 0.04, 0.7))
    add_box(bm, (0.12, -0.16, 0.62), (0.04, 0.28, 0.04))
    pot = mesh_of("bay_cookfire__iron", bm, iron, grain=0.02, seed=48)
    keep("bay_cookfire", [cheeks, mouth, coals, pot], "furniture")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.55), (0.42, 0.36, 0.7))
    add_box(bm, (0, 0, 0.95), (0.46, 0.4, 0.06))
    keep("bay_flour", [mesh_of("bay_flour__wood", bm, timber, grain=0.08, seed=49)], "furniture")

    bm = bmesh.new()
    ring_wall(bm, 0.34, 0.3, 0.02, 0.28, 14)
    ring_wall(bm, 0.36, 0.3, 0.26, 0.32, 14)
    keep("bay_tub", [mesh_of("bay_tub__wood", bm, oak, grain=0.08, seed=50)], "furniture")

    # Privy. Door opening is on Blender -Y, which faces south in the yard at yaw 0.
    bm = bmesh.new()
    add_box(bm, (-0.8, 0, 1.05), (0.1, 1.55, 2.1))
    add_box(bm, (0.8, 0, 1.05), (0.1, 1.55, 2.1))
    add_box(bm, (-0.55, 0.72, 0.9), (0.55, 0.1, 1.8))
    add_box(bm, (0.55, 0.72, 0.9), (0.55, 0.1, 1.8))
    add_box(bm, (0, 0.72, 0.48), (0.55, 0.1, 0.96))
    add_box(bm, (0, 0.72, 2.05), (0.55, 0.1, 0.22))
    add_box(bm, (-0.73, -0.72, 1.02), (0.24, 0.1, 2.04))
    add_box(bm, (0.73, -0.72, 1.02), (0.24, 0.1, 2.04))
    add_box(bm, (0, -0.72, 2.1), (1.22, 0.1, 0.18))
    add_pitched(bm, (0, -0.28, 2.45), (0.95, 0.08, 0.7), 0.55)
    add_pitched(bm, (0, 0.28, 2.45), (0.95, 0.08, 0.7), -0.55)
    add_box(bm, (0, 0, 2.72), (1.7, 0.12, 0.08))
    shell = mesh_of("bay_privy__timber", bm, timber, grain=0.1, seed=51)
    bm = bmesh.new()
    add_box(bm, (0, 0.42, 0.42), (0.7, 0.42, 0.08))
    add_box(bm, (0, 0.42, 0.18), (0.28, 0.22, 0.28))
    seat = mesh_of("bay_privy__seat", bm, oak, grain=0.08, seed=52)
    bm = bmesh.new()
    add_box(bm, (0, 0.42, 0.22), (0.22, 0.16, 0.16))
    add_box(bm, (0.48, -0.62, 1.15), (0.08, 0.04, 0.04))
    keep("bay_privy", [shell, seat, mesh_of("bay_privy__pit", bm, pit, grain=0.0, seed=53)], "architecture")

    # The projecting bell board is built in tools/bay_tavern.py so the street bracket
    # and the two painted faces stay with the rest of the frontage.

    bm = bmesh.new()
    add_box(bm, (-0.14, 0, 0.62), (0.24, 0.045, 1.1))
    add_box(bm, (0.16, 0.06, 0.28), (0.22, 0.04, 0.62))
    add_box(bm, (0.02, 0.02, 0.55), (0.06, 0.02, 0.7))
    add_box(bm, (0, 0.05, 1.05), (0.28, 0.02, 0.08))
    leaf = mesh_of("bay_shutter_split__leaf", bm, pale, grain=0.12, seed=56)
    bm = bmesh.new()
    add_box(bm, (0, 0.02, 0.95), (0.08, 0.02, 0.28))
    add_box(bm, (0.1, 0.05, 0.78), (0.16, 0.015, 0.04))
    keep("bay_shutter_split", [leaf, mesh_of("bay_shutter_split__iron", bm, iron, grain=0.02, seed=57)], "damage")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.02), (0.7, 0.02, 0.85))
    keep("bay_scorch", [mesh_of("bay_scorch__soot", bm, soot, grain=0.04, seed=58)], "damage")

    bm = bmesh.new()
    add_box(bm, (-0.08, 0.02, 0.02), (0.16, 0.04, 0.03))
    add_box(bm, (0.1, -0.04, 0.015), (0.08, 0.03, 0.02))
    add_box(bm, (0.0, 0.1, 0.012), (0.05, 0.1, 0.015))
    add_box(bm, (-0.12, -0.06, 0.02), (0.04, 0.07, 0.02))
    keep("bay_splinters", [mesh_of("bay_splinters__wood", bm, pale, grain=0.1, seed=59)], "damage")

    bm = bmesh.new()
    ring_wall(bm, 0.22, 0, 0.0, 0.012, 14)
    ring_wall(bm, 0.08, 0, 0.008, 0.02, 10, ox=0.06)
    keep("bay_spill", [mesh_of("bay_spill__wet", bm, wet, grain=0.0, seed=60)], "damage")

    bm = bmesh.new()
    add_pitched(bm, (-0.16, 0, 0.02), (0.18, 0.14, 0.008), 0.15)
    add_pitched(bm, (0.16, 0, 0.02), (0.18, 0.14, 0.008), -0.15)
    add_box(bm, (0, 0, 0.015), (0.02, 0.28, 0.02))
    add_box(bm, (0.22, 0.02, 0.03), (0.012, 0.16, 0.012))
    keep("bay_ledger_open", [mesh_of("bay_ledger_open__paper", bm, paper, grain=0.03, seed=61)], "furniture")

    bm = bmesh.new()
    ring_wall(bm, 0.11, 0.09, 0.02, 0.1, 12)
    ring_wall(bm, 0.13, 0.09, 0.1, 0.14, 12)
    handle_loop(bm, 0.1, 0.08, 0.035, 0.006, 8)
    keep("bay_pot", [mesh_of("bay_pot__clay", bm, clay, grain=0.05, seed=62)], "furniture")

    bm = bmesh.new()
    ring_wall(bm, 0.045, 0, 0.0, 0.008, 10)
    add_box(bm, (0, 0, 0.012), (0.02, 0.012, 0.004))
    keep("bay_token", [mesh_of("bay_token__brass", bm, brass, grain=0.0, seed=63)], "furniture")

    bm = bmesh.new()
    add_box(bm, (0.05, 0, 0.16), (0.42, 0.04, 0.32))
    add_box(bm, (-0.18, 0.02, 0.28), (0.04, 0.04, 0.28))
    add_box(bm, (-0.18, 0.02, 0.44), (0.04, 0.04, 0.28))
    add_box(bm, (-0.18, 0.02, 0.6), (0.04, 0.04, 0.22))
    add_box(bm, (0.22, 0.01, 0.22), (0.04, 0.36, 0.04))
    add_box(bm, (0.22, 0.01, 0.48), (0.04, 0.36, 0.04))
    keep("bay_chair_down", [mesh_of("bay_chair_down__wood", bm, oak, grain=0.08, seed=64)], "damage")

    bm = bmesh.new()
    for row in range(2):
        for i in range(4):
            add_box(bm, ((i % 2) * 0.06 - 0.03, row * 0.2 - 0.1, 0.07 + i * 0.12), (0.92, 0.18, 0.1))
    keep("bay_logs", [mesh_of("bay_logs__wood", bm, timber, grain=0.12, seed=65)], "furniture")

    wool = new_mat("bay_wool", (0.50, 0.17, 0.14), 0.78)
    dye = new_mat("bay_dye", (0.40, 0.14, 0.16), 0.74)
    # A quilt dragged off the east bed. Most of it stays at mattress height; one corner reaches the floor.
    bm = bmesh.new()
    cols, rows = 10, 8
    grid = []
    for j in range(rows + 1):
        v = j / rows
        row = []
        for i in range(cols + 1):
            u = i / cols
            sag = max(0.0, u - 0.42) ** 1.15 * max(0.0, v - 0.15)
            z = 0.5 - sag * 1.2 + math.sin(u * 6.0 + v * 3.0) * 0.012
            row.append(((u - 0.5) * 0.9, (v - 0.5) * 1.15, z))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            _quad(bm, grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])
            _quad(bm, grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1])
    keep("bay_quilt", [mesh_of("bay_quilt__wool", bm, wool, grain=0.05, seed=66)], "cloth")

    bm = bmesh.new()
    cloth_drape(bm, 1.05, 1.55, 5.0, 0.16, hem=0.09, thick=0.014, cols=14, rows=18)
    keep("bay_curtain", [mesh_of("bay_curtain__wool", bm, dye, grain=0.05, seed=67)], "cloth")

    bm = bmesh.new()
    ring_wall(bm, 0.16, 0.12, 0.02, 0.14, 12)
    ring_wall(bm, 0.2, 0.15, 0.14, 0.26, 12)
    add_box(bm, (0.05, 0, 0.2), (0.12, 0.08, 0.04))
    keep("bay_bag_open", [mesh_of("bay_bag_open__cloth", bm, linen, grain=0.08, seed=68)], "cloth")


def build_arch_leaf():
    """Street leaf. Full width in the jambs, then the inner arch, as four boards."""
    mat = bpy.data.materials.get("bay_leaf") or new_mat("bay_leaf", (0.239, 0.141, 0.078), 0.72)
    bm = bmesh.new()
    crown = DOOR_SPRING + DOOR_INNER_RISE * 0.96
    fracs = (
        (-1.00, 0.026),
        (-0.56, 0.026),
        (-0.50, 0.014),
        (-0.44, 0.026),
        (-0.06, 0.026),
        (0.00, 0.014),
        (0.06, 0.026),
        (0.44, 0.026),
        (0.50, 0.014),
        (0.56, 0.026),
        (1.00, 0.026),
    )

    def half_width(z):
        return max(0.0, min(0.56, door_inner_half(z) - 0.02))

    zs = [index * 0.07 for index in range(int(crown / 0.07) + 1)]
    if not zs or zs[-1] < crown - 0.01:
        zs.append(crown)
    stations = []
    for z in zs:
        width = half_width(z)
        if width < 0.03:
            continue
        front = []
        back = []
        for frac, thick in fracs:
            x = frac * width
            front.append(bm.verts.new((x, -thick, z)))
            back.append(bm.verts.new((x, thick, z)))
        stations.append(front + list(reversed(back)))
    if len(stations) < 2:
        bm.free()
        return
    count = len(stations[0])
    for index in range(len(stations) - 1):
        a = stations[index]
        b = stations[index + 1]
        for k in range(count):
            nxt = (k + 1) % count
            bm.faces.new((a[k], a[nxt], b[nxt], b[k]))
    bm.faces.new(tuple(stations[0]))
    bm.faces.new(tuple(reversed(stations[-1])))
    leaf = mesh_of("bay_arch_leaf__wood", bm, mat, grain=0.08, seed=2)
    keep("bay_arch_leaf", [leaf], "door")
    zs = [vert.co.z for vert in leaf.data.vertices]
    shift = -1.159 - min(zs)
    for vert in leaf.data.vertices:
        vert.co.z += shift
    leaf.data.update()


def build():
    reset()
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.context.scene.unit_settings.scale_length = 1.0
    oak = new_mat("bay_oak", (0.45, 0.28, 0.14), 0.66)
    new_mat("bay_oak_dark", (0.20, 0.11, 0.06), 0.74)
    timber = new_mat("bay_timber", (0.55, 0.36, 0.18), 0.7)
    stone = new_mat("bay_stone", (0.55, 0.52, 0.46), 0.9)
    stone_dark = new_mat("bay_stone_dark", (0.32, 0.30, 0.27), 0.88)
    new_mat("bay_slate", (0.34, 0.36, 0.40), 0.78)
    iron = new_mat("bay_iron", (0.28, 0.29, 0.31), 0.35, 0.7)
    glass = new_mat("bay_glass", (0.72, 0.86, 0.8), 0.08, 0.04, alpha=0.45)
    cloth = new_mat("bay_cloth", (0.40, 0.18, 0.16), 0.82)
    cloth_wet = new_mat("bay_wet", (0.22, 0.24, 0.32), 0.55)
    brass = new_mat("bay_brass", (0.62, 0.48, 0.22), 0.4, 0.55)
    oxblood = new_mat("bay_oxblood", (0.42, 0.13, 0.11), 0.48, 0.04)

    door_frame("bay_door_oak", oak, iron)
    door_frame("bay_door_timber", timber, iron, depth=0.44)
    door_frame("bay_door_stone", stone, iron, depth=0.52)
    build_arch_leaf()
    window_bay("bay_win_oak", oak, oak, iron)
    window_bay("bay_win_timber", timber, timber, iron, depth=0.40)
    window_bay("bay_win_stone", stone, stone_dark, iron, depth=0.52)
    # Thin enough to stay inside the wall, so the crown can pass the roof underside without entering the room.
    window_bay("bay_win_oak_low", oak, oak, iron, depth=0.34, crown=2.72, outer_half=0.80)
    window_bay("bay_win_timber_low", timber, timber, iron, depth=0.32, crown=2.72, outer_half=0.80)
    window_bay("bay_win_stone_low", stone, stone_dark, iron, depth=0.36, crown=2.72, outer_half=0.80)
    for obj in bpy.data.objects:
        if obj.name.endswith("__glass"):
            assign_glass(obj, glass)

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.60), (0.50, 0.055, 1.18))
    add_box(bm, (0, 0.01, 0.60), (0.42, 0.02, 0.04))
    add_box(bm, (0, 0.01, 0.95), (0.42, 0.02, 0.04))
    add_box(bm, (-0.23, 0, 0.35), (0.06, 0.07, 0.16))
    add_box(bm, (-0.23, 0, 0.85), (0.06, 0.07, 0.16))
    keep("bay_shutter", [mesh_of("bay_shutter__leaf", bm, oak, grain=0.1, seed=6)], "shutter")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.06), (1.0, 0.10, 0.12))
    keep("bay_sole", [mesh_of("bay_sole__plate", bm, oak, grain=0.08, seed=7)], "plate")

    bm = bmesh.new()
    add_box(bm, (0, 0, 1.45), (0.12, 0.10, 2.90))
    keep("bay_post", [mesh_of("bay_post__timber", bm, oak, grain=0.1, seed=8)], "post")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.16), (1.0, 0.18, 0.32))
    add_box(bm, (0, 0.02, 0.30), (1.0, 0.10, 0.04))
    keep("bay_plinth", [mesh_of("bay_plinth__stone", bm, stone, grain=0.06, seed=9)], "plinth")

    # Traveler's settle. Front faces Blender -Y.
    bm = bmesh.new()
    add_box(bm, (0, 0.02, 0.24), (1.52, 0.48, 0.08))
    add_box(bm, (0, 0.22, 0.62), (1.52, 0.08, 0.78))
    add_box(bm, (-0.70, 0, 0.42), (0.08, 0.50, 0.78))
    add_box(bm, (0.70, 0, 0.42), (0.08, 0.50, 0.78))
    add_box(bm, (-0.62, -0.16, 0.18), (0.08, 0.08, 0.36))
    add_box(bm, (0.62, -0.16, 0.18), (0.08, 0.08, 0.36))
    add_box(bm, (-0.62, 0.16, 0.18), (0.08, 0.08, 0.36))
    add_box(bm, (0.62, 0.16, 0.18), (0.08, 0.08, 0.36))
    keep("bay_settle", [mesh_of("bay_settle__wood", bm, oak, grain=0.1, seed=10)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.04), (0.62, 0.36, 0.05))
    add_box(bm, (0, 0, 0.08), (0.58, 0.32, 0.02))
    keep("bay_boots", [mesh_of("bay_boots__tray", bm, timber, grain=0.08, seed=11)], "furn")

    pewter = new_mat("bay_pewter", (0.66, 0.68, 0.70), 0.22, 0.82)
    clay = new_mat("bay_clay", (0.55, 0.30, 0.18), 0.58)
    glaze = new_mat("bay_glaze", (0.22, 0.38, 0.32), 0.18, 0.25)
    linen = new_mat("bay_linen", (0.32, 0.42, 0.58), 0.84)
    bread_m = new_mat("bay_crumb", (0.74, 0.52, 0.26), 0.72)
    crust = new_mat("bay_crust", (0.55, 0.32, 0.14), 0.66)

    # Pewter tankard: hollow, thick rim, handle you can see through.
    bm = bmesh.new()
    ring_wall(bm, 0.046, 0.038, 0.0, 0.105, 16)
    ring_wall(bm, 0.052, 0.036, 0.098, 0.112, 16)
    handle_loop(bm, 0.046, 0.058, 0.032, 0.008, 10)
    keep("bay_tankard", [mesh_of("bay_tankard__pewter", bm, pewter, grain=0.02, seed=12)], "furn")

    # Clay pitcher with a pouring lip and an open handle.
    bm = bmesh.new()
    ring_wall(bm, 0.055, 0.046, 0.0, 0.045, 16)
    ring_wall(bm, 0.048, 0.040, 0.045, 0.13, 16)
    ring_wall(bm, 0.034, 0.026, 0.13, 0.175, 14)
    # Lip
    _quad(bm, (0.02, -0.03, 0.16), (0.055, -0.01, 0.155), (0.07, 0.0, 0.145), (0.03, 0.02, 0.15))
    _quad(bm, (0.02, -0.03, 0.175), (0.03, 0.02, 0.17), (0.07, 0.0, 0.16), (0.055, -0.01, 0.17))
    handle_loop(bm, 0.04, 0.09, 0.038, 0.009, 10, cy=0.0)
    keep("bay_pitcher", [mesh_of("bay_pitcher__clay", bm, clay, grain=0.04, seed=13)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.015), (0.36, 0.26, 0.03))
    add_box(bm, (0.02, 0.01, 0.04), (0.30, 0.20, 0.008))
    keep("bay_ledger", [mesh_of("bay_ledger__paper", bm, new_mat("bay_paper", (0.82, 0.74, 0.58), 0.9), grain=0.04, seed=14)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0.10, 0.04), (0.16, 0.06, 0.16))
    add_box(bm, (0, -0.02, 0.0), (0.22, 0.04, 0.04))
    keep("bay_bracket", [mesh_of("bay_bracket__iron", bm, iron, grain=0.02, seed=15)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.08), (0.10, 0.03, 0.16))
    add_box(bm, (0.02, -0.04, 0.02), (0.015, 0.06, 0.015))
    add_box(bm, (0.02, -0.07, -0.02), (0.04, 0.015, 0.07))
    keep("bay_key", [mesh_of("bay_key__brass", bm, brass, grain=0.02, seed=16)], "furn")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.08), (0.08, 0.08, 0.16))
    for i in range(4):
        add_box(bm, (0, 0, 0.20 + i * 0.16), (0.025, 0.025, 0.14))
    keep("bay_chain", [mesh_of("bay_chain__iron", bm, iron, grain=0.02, seed=17)], "furn")

    # Wet cloak. The collar is the top of the mesh so hang() seats the hook.
    bm = bmesh.new()
    cloth_drape(bm, 0.62, 1.15, 4.0, 0.055, hem=0.06, thick=0.016, cols=12, rows=16)
    keep("bay_wetcloak", [mesh_of("bay_wetcloak__cloth", bm, cloth_wet, grain=0.1, seed=18)], "furn")

    # Working bar. Length along X, customer front is Blender -Y (Three +Z).
    # The back is open so a keeper can stand behind it and turn to the wall.
    bm = bmesh.new()
    # Stiles and rails on the public face.
    for x in (-1.16, -0.58, 0.0, 0.58, 1.16):
        add_box(bm, (x, -0.30, 0.48), (0.07, 0.06, 0.92))
    add_box(bm, (0, -0.30, 0.90), (2.40, 0.06, 0.07))
    add_box(bm, (0, -0.30, 0.08), (2.40, 0.06, 0.08))
    # Inset panels, recessed behind the stiles.
    for x in (-0.87, -0.29, 0.29, 0.87):
        add_box(bm, (x, -0.255, 0.48), (0.50, 0.025, 0.74))
    # Top, lip proud of the public face, worn darker second mesh below.
    add_box(bm, (0, -0.02, 0.99), (2.62, 0.74, 0.07))
    add_box(bm, (0, -0.40, 0.955), (2.50, 0.06, 0.035))
    # Back legs and stretcher. No back panel.
    for x in (-1.16, 1.16):
        add_box(bm, (x, 0.28, 0.46), (0.07, 0.07, 0.92))
    add_box(bm, (0, 0.28, 0.10), (2.28, 0.05, 0.06))
    add_box(bm, (0, 0.0, 0.12), (2.20, 0.05, 0.045))
    # Closed return at +X (north once the bar is yawed π/2). South end stays open.
    add_box(bm, (1.22, 0.0, 0.48), (0.045, 0.58, 0.90))
    # Foot rail on the public side.
    add_box(bm, (0, -0.40, 0.16), (2.10, 0.035, 0.035))
    bar_body = mesh_of("bay_bar__wood", bm, oak, grain=0.1, seed=21)
    bm = bmesh.new()
    add_box(bm, (0, -0.02, 1.005), (2.40, 0.62, 0.012))
    bar_top = mesh_of("bay_bar__top", bm, timber, grain=0.06, seed=22)
    keep("bay_bar", [bar_body, bar_top], "furn")

    # Linen runner. The ripples change the outline at gameplay distance.
    bm = bmesh.new()
    cols, rows = 8, 18
    grid = []
    for j in range(rows + 1):
        v = j / rows
        row = []
        for i in range(cols + 1):
            u = i / cols
            x = (v - 0.5) * 1.15
            y = (u - 0.5) * 0.34
            z = 0.012 + math.sin(v * math.pi * 4.0) * 0.012 * math.sin(u * math.pi)
            row.append((x, y, z))
        grid.append(row)
    for j in range(rows):
        for i in range(cols):
            _quad(bm, grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])
    keep("bay_runner", [mesh_of("bay_runner__linen", bm, linen, grain=0.05, seed=23)], "furn")

    # Cut loaf, board and the knife that belongs with it.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.015), (0.42, 0.26, 0.025))
    board = mesh_of("bay_board__wood", bm, timber, grain=0.08, seed=24)
    bm = bmesh.new()
    geom = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.07)
    for vert in geom["verts"]:
        vert.co.x *= 1.7
        vert.co.y *= 0.85
        vert.co.z *= 0.7
        vert.co.z += 0.07
        vert.co.x -= 0.02
        if vert.co.x > 0.045:
            vert.co.x = 0.045
    loaf = mesh_of("bay_board__crumb", bm, bread_m, grain=0.04, seed=25)
    bm = bmesh.new()
    add_box(bm, (0.09, 0.02, 0.045), (0.16, 0.012, 0.008))
    add_box(bm, (0.16, 0.02, 0.05), (0.07, 0.016, 0.012))
    knife = mesh_of("bay_board__knife", bm, iron, grain=0.02, seed=26)
    keep("bay_board", [board, loaf, knife], "furn")

    # Wiping cloth, draped so the hem is not a rectangle.
    bm = bmesh.new()
    cloth_drape(bm, 0.28, 0.22, 3.0, 0.02, hem=0.015, thick=0.008, cols=8, rows=8)
    keep("bay_cloth", [mesh_of("bay_cloth__linen", bm, linen, grain=0.05, seed=27)], "furn")

    # Open travel bag for the slept-in bed.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.10), (0.42, 0.22, 0.16))
    add_box(bm, (-0.12, 0, 0.20), (0.16, 0.16, 0.08))
    add_box(bm, (0.08, 0.02, 0.22), (0.22, 0.10, 0.04))
    add_box(bm, (0, 0, 0.26), (0.06, 0.16, 0.10))
    keep("bay_bag", [mesh_of("bay_bag__cloth", bm, cloth, grain=0.08, seed=28)], "furn")

    # Wash jug. Hollow mouth, handle.
    bm = bmesh.new()
    ring_wall(bm, 0.055, 0.0, 0.0, 0.02, 14)
    ring_wall(bm, 0.05, 0.04, 0.02, 0.14, 14)
    ring_wall(bm, 0.038, 0.028, 0.14, 0.19, 12)
    handle_loop(bm, 0.04, 0.09, 0.03, 0.007, 8)
    keep("bay_jug", [mesh_of("bay_jug__clay", bm, glaze, grain=0.04, seed=29)], "furn")

    bm = bmesh.new()
    cloth_drape(bm, 0.22, 0.32, 3.0, 0.018, hem=0.02, thick=0.008, cols=8, rows=10)
    keep("bay_towel", [mesh_of("bay_towel__linen", bm, linen, grain=0.05, seed=30)], "furn")

    build_inn_pieces(oak, timber, stone, stone_dark, iron, linen, clay, pewter, brass)
    path = os.path.join(os.path.dirname(__file__), "bay_tavern.py")
    with open(path, encoding="utf-8") as handle:
        exec(compile(handle.read(), path, "exec"), globals())
    build_tavern_front(oak, timber, stone, iron, linen, clay, pewter, brass, oxblood)
    dress_path = os.path.join(os.path.dirname(__file__), "bay_dressing.py")
    with open(dress_path, encoding="utf-8") as handle:
        exec(compile(handle.read(), dress_path, "exec"), globals())
    build_inn_dressing(oak, timber, stone, iron, linen, clay, pewter, brass, oxblood)
    join_path = os.path.join(os.path.dirname(__file__), "bay_joinery.py")
    with open(join_path, encoding="utf-8") as handle:
        exec(compile(handle.read(), join_path, "exec"), globals())
    build_inn_joinery(oak, timber, iron, oxblood)
    wand_path = os.path.join(os.path.dirname(__file__), "bay_wand_shop.py")
    with open(wand_path, encoding="utf-8") as handle:
        exec(compile(handle.read(), wand_path, "exec"), globals())
    build_wand_shop_props(oak, timber, iron, brass, linen, glass)
    replace_with_cc0()
    del crust


CC0_LICENSE = {
    "bay_tankard": "cc0-quaternius",
    "bay_jug": "cc0-quaternius",
    "bay_cask": "cc0-quaternius",
    "bay_bottle_tall": "cc0-kenney",
    "bay_bottle_mid": "cc0-kenney",
    "bay_bottle_short": "cc0-kenney",
}


def _piece_tag(mat_name):
    low = mat_name.lower()
    if "metal" in low:
        return "iron"
    if "prop" in low:
        return "clay"
    if "furn" in low or "wood" in low:
        return "stave"
    return "body"


def adopt_glb(path, asset, node, height, kind="furn"):
    """Seat a CC0 glTF, scaled to `height` metres. One material stays `node`. Extra materials become their own parts so the metal band is not painted with the wood."""
    before = {ob.name for ob in bpy.data.objects}
    bpy.ops.import_scene.gltf(filepath=path)
    imported = [ob for ob in bpy.data.objects if ob.name not in before and ob.type == "MESH"]
    if not imported:
        raise RuntimeError(path)
    for ob in imported:
        if ob.parent is not None:
            world = ob.matrix_world.copy()
            ob.parent = None
            ob.matrix_world = world
    bpy.ops.object.select_all(action="DESELECT")
    for ob in imported:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = imported[0]
    if len(imported) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    zs = [(ob.matrix_world @ vert.co).z for vert in ob.data.vertices]
    span = max(max(zs) - min(zs), 1e-4)
    factor = height / span
    ob.scale = (factor, factor, factor)
    bpy.ops.object.transform_apply(scale=True)
    pieces = [ob]
    if len(ob.data.materials) > 1:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.separate(type="MATERIAL")
        bpy.ops.object.mode_set(mode="OBJECT")
        pieces = [piece for piece in bpy.context.selected_objects if piece.type == "MESH"]
    used = set()
    for piece in pieces:
        if len(pieces) == 1:
            name = node
        else:
            mat = piece.data.materials[0].name if piece.data.materials else "body"
            name = f"{asset}__{_piece_tag(mat)}"
            n = 2
            while name in used:
                name = f"{asset}__{_piece_tag(mat)}{n}"
                n += 1
        used.add(name)
        piece.name = name
        piece.data.name = name
    for obj in list(bpy.data.objects):
        if obj.name not in before and obj not in pieces:
            bpy.data.objects.remove(obj, do_unlink=True)
    keep(asset, pieces, kind)


def replace_with_cc0():
    """Swap the box props for CC0 models. Node names must not end in wood, top, or panel, or the inn stain flattens the texture."""
    swaps = (
        ("bay_tankard", "quaternius/tankard.glb", "bay_tankard__body", 0.13),
        ("bay_jug", "quaternius/jar.glb", "bay_jug__body", 0.22),
        ("bay_cask", "quaternius/barrel.glb", "bay_cask__body", 0.66),
        ("bay_bottle_tall", "pirate/bottle-large.glb", "bay_bottle_tall__body", 0.32),
        ("bay_bottle_mid", "pirate/bottle.glb", "bay_bottle_mid__body", 0.24),
        ("bay_bottle_short", "pirate/bottle.glb", "bay_bottle_short__body", 0.18),
    )
    names = {asset for asset, *_rest in swaps}
    old_nodes = [node for asset, nodes, _size, _kind in RECORDS if asset in names for node in nodes]
    for name in old_nodes:
        ob = bpy.data.objects.get(name)
        if ob is not None:
            bpy.data.objects.remove(ob, do_unlink=True)
    RECORDS[:] = [record for record in RECORDS if record[0] not in names]
    root = os.path.join(os.path.dirname(__file__), "cc0")
    for asset, rel, node, height in swaps:
        adopt_glb(os.path.join(root, rel), asset, node, height, "furn")


def write_manifest():
    lines = [
        "/** Generated by tools/bay_kit.py. Sizes are meters in Three.js (width, height, depth). */",
        "export const BAY_FILE = '/models/bay.glb?v=ollivanders-corner1'",
        "export type BayPart = { node: string; material: 'source' | 'glass' }",
        "export type BayAsset = {",
        "  id: string",
        "  node: string",
        "  size: [number, number, number]",
        "  material: 'source'",
        "  license: string",
        "  collision: 'none'",
        "  parts: BayPart[]",
        "}",
        "/** Clear widths the frame leaves at each height. The shut leaf fits with a few centimetres of clearance. */",
        "export const BAY_DOOR = {",
        f"  opening: {DOOR_OPENING},",
        f"  leaf: {DOOR_LEAF},",
        f"  leafAtArch: {DOOR_LEAF_TOP},",
        "  outer: 1.52,",
        "  bands: [",
    ]
    for (z0, z1), clear in zip(DOOR_BANDS, DOOR_CLEAR):
        lines.append(f"    {{ y0: {z0}, y1: {z1}, clear: {clear} }},")
    lines += [
        "  ],",
        "  hinge: { x: -0.66, z: [0.38, 1.12, 1.82] },",
        "  latch: { x: 0.66, y: 1.05 },",
        "}",
        "export const BAY_WINDOW = {",
        f"  opening: {WIN_OPENING},",
        "  outer: 1.46,",
        f"  clear: {WIN_CLEAR},",
        "  pane: [0.56, 0.32],"
        "  mullion: 0.055,",
        "  sillProjection: 0.46,",
        "}",
        "export const BAY: Record<string, BayAsset> = {",
    ]
    for asset, nodes, size, _kind in RECORDS:
        parts = []
        for node in nodes:
            mat = "glass" if node.endswith("__glass") else "source"
            parts.append(f"{{ node: '{node}', material: '{mat}' }}")
        joined = ", ".join(parts)
        license = CC0_LICENSE.get(asset, "original")
        lines.append(
            f"  {asset}: {{ id: '{asset}', node: '{nodes[0]}', size: [{size[0]}, {size[1]}, {size[2]}], material: 'source', license: '{license}', collision: 'none', parts: [{joined}] }},"
        )
    lines.append("}")
    lines.append("")
    with open(MANIFEST, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines))


def collision_proxies():
    """Boxes the game's solids follow. They stay in the blend and are not exported."""
    col = collection("Collision")
    for asset in ("bay_longbar", "bay_privy", "bay_cookfire"):
        record = next((item for item in RECORDS if item[0] == asset), None)
        if record is None:
            continue
        _name, _nodes, size, _kind = record
        bm = bmesh.new()
        add_box(bm, (0, 0, 0), (size[0], size[2], size[1]))
        proxy = mesh_of(f"coll_{asset}", bm, new_mat(f"coll_{asset}", (0.9, 0.2, 0.2), 0.8))
        proxy.display_type = "WIRE"
        proxy.hide_render = True
        if proxy.name not in col.objects:
            col.objects.link(proxy)
        bpy.context.scene.collection.objects.unlink(proxy)


def main():
    build()
    bind_bay_atlas()
    seat_authored_uvs()
    assembly_path = os.path.join(os.path.dirname(__file__), "bay_assembly.py")
    with open(assembly_path, encoding="utf-8") as handle:
        exec(compile(handle.read(), assembly_path, "exec"), globals())
    build_inn_assembly()
    ollie_path = os.path.join(os.path.dirname(__file__), "bay_ollivanders.py")
    with open(ollie_path, encoding="utf-8") as handle:
        exec(compile(handle.read(), ollie_path, "exec"), globals())
    build_ollivanders()
    shops_path = os.path.join(os.path.dirname(__file__), "bay_shops.py")
    with open(shops_path, encoding="utf-8") as handle:
        exec(compile(handle.read(), shops_path, "exec"), globals())
    build_high_street_shops()
    seat_authored_uvs()
    collision_proxies()
    source = os.path.join(ROOT, "tools", "sources")
    os.makedirs(source, exist_ok=True)
    bpy.context.scene["credits"] = "Bellhollow inn kit. Original metres, Z up. Collision proxies are the wire boxes."
    blend = os.path.join(source, "bellhollow-inn.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    print("saved", blend)
    keep_names = {node for _, nodes, _, _ in RECORDS for node in nodes}
    for obj in list(bpy.data.objects):
        if obj.name not in keep_names:
            bpy.data.objects.remove(obj, do_unlink=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    write_manifest()
    # Force the glass material to blend. Some exporters drop alpha on a linked color.
    data = open(OUT, "rb").read()
    magic, version, _length = __import__("struct").unpack_from("<III", data, 0)
    import struct

    jlen, jtype = struct.unpack_from("<I4s", data, 12)
    document = json.loads(data[20 : 20 + jlen])
    rest = data[20 + jlen :]
    for material in document.get("materials", []):
        name = material.get("name") or ""
        if name == "bay_glass" or name.startswith("bay_quarry_"):
            material["alphaMode"] = "BLEND"
            material["doubleSided"] = True
    payload = json.dumps(document, separators=(",", ":")).encode()
    payload += b" " * ((4 - len(payload) % 4) % 4)
    total = 12 + 8 + len(payload) + len(rest)
    out = struct.pack("<III", magic, version, total)
    out += struct.pack("<I", len(payload)) + jtype + payload + rest
    open(OUT, "wb").write(out)
    print("wrote", OUT)


if __name__ == "__main__":
    main()
