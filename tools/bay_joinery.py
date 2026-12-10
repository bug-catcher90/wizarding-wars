"""Finished Bellhollow joinery. Replaces the first-draft chair, trestle and cupboard.

Blender Z is up. The public face is -Y, which becomes +Z in Three after the
Y-up export, matching the rest of the bay kit. Grain direction is written
after the atlas bind, in aim_joinery_grain().
"""

import math

import bmesh
import bpy
import mathutils


def _drop(asset):
    RECORDS[:] = [row for row in RECORDS if row[0] != asset]
    for ob in list(bpy.data.objects):
        if ob.name == asset or ob.name.startswith(asset + "__"):
            mesh = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            if mesh and mesh.users == 0:
                bpy.data.meshes.remove(mesh)


def _cross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def _norm(v):
    length = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) or 1.0
    return (v[0] / length, v[1] / length, v[2] / length)


def _ring_at(origin, axis, radius, segs):
    tmp = (0.0, 0.0, 1.0) if abs(axis[2]) < 0.85 else (1.0, 0.0, 0.0)
    tx = _norm(_cross(axis, tmp))
    ty = _norm(_cross(axis, tx))
    pts = []
    for i in range(segs):
        ang = i * math.tau / segs
        pts.append(
            (
                origin[0] + (tx[0] * math.cos(ang) + ty[0] * math.sin(ang)) * radius,
                origin[1] + (tx[1] * math.cos(ang) + ty[1] * math.sin(ang)) * radius,
                origin[2] + (tx[2] * math.cos(ang) + ty[2] * math.sin(ang)) * radius,
            )
        )
    return pts


def _join(bm, ring_a, ring_b, segs):
    for i in range(segs):
        j = (i + 1) % segs
        _quad(bm, ring_a[i], ring_a[j], ring_b[j], ring_b[i])


def _cap(bm, ring, center, segs, flip):
    for i in range(segs):
        j = (i + 1) % segs
        if flip:
            _tri(bm, center, ring[j], ring[i])
        else:
            _tri(bm, center, ring[i], ring[j])


def _rod(bm, a, b, r0, r1, segs=10):
    """A gentle turning, not a cabriole. Shared direction keeps the silhouette straight."""
    ax = _norm((b[0] - a[0], b[1] - a[1], b[2] - a[2]))
    length = math.dist(a, b)
    stations = (0.0, 0.16, 0.5, 0.84, 1.0)
    radii = (r0, r0 * 1.06, (r0 + r1) * 0.5, r1, r1 * 0.92)
    rings = []
    for t, radius in zip(stations, radii):
        origin = (a[0] + ax[0] * length * t, a[1] + ax[1] * length * t, a[2] + ax[2] * length * t)
        rings.append(_ring_at(origin, ax, radius, segs))
    for ring_a, ring_b in zip(rings, rings[1:]):
        _join(bm, ring_a, ring_b, segs)
    _cap(bm, rings[0], a, segs, True)
    _cap(bm, rings[-1], b, segs, False)


def _sweep(bm, points, radius, segs=8):
    """One continuous rail. Separate rods left a knuckle at every sample."""
    rings = []
    axes = []
    for i, point in enumerate(points):
        if i == 0:
            axis = _norm(tuple(points[1][k] - point[k] for k in range(3)))
        elif i == len(points) - 1:
            axis = _norm(tuple(point[k] - points[i - 1][k] for k in range(3)))
        else:
            axis = _norm(tuple(points[i + 1][k] - points[i - 1][k] for k in range(3)))
        axes.append(axis)
        rings.append(_ring_at(point, axis, radius, segs))
    for ring_a, ring_b in zip(rings, rings[1:]):
        _join(bm, ring_a, ring_b, segs)
    _cap(bm, rings[0], points[0], segs, True)
    _cap(bm, rings[-1], points[-1], segs, False)


def _tri(bm, a, b, c):
    bm.faces.new((bm.verts.new(a), bm.verts.new(b), bm.verts.new(c)))


def _disc(bm, z, rx, ry, rise, segs=18, dip=0.012):
    """Saddle seat. The rim is higher than the centre."""
    rim_top = []
    rim_bot = []
    for i in range(segs):
        ang = i * math.tau / segs
        x = math.cos(ang) * rx
        y = math.sin(ang) * ry
        rim_top.append((x, y, z + rise))
        rim_bot.append((x, y, z))
    crown = (0.0, 0.0, z + rise - dip)
    sole = (0.0, 0.0, z)
    for i in range(segs):
        j = (i + 1) % segs
        _tri(bm, crown, rim_top[i], rim_top[j])
        _tri(bm, sole, rim_bot[j], rim_bot[i])
        _quad(bm, rim_bot[i], rim_bot[j], rim_top[j], rim_top[i])


def _ring_pull(bm, x, y, z, radius=0.028, tube=0.005, segs=10):
    """A ring in the XZ plane, hanging on the -Y face."""
    for i in range(segs):
        a0 = i * math.tau / segs
        a1 = (i + 1) * math.tau / segs
        for k in range(6):
            b0 = k * math.tau / 6
            b1 = (k + 1) * math.tau / 6
            def at(a, b):
                cr = radius + tube * math.cos(b)
                return (x + cr * math.cos(a), y + tube * math.sin(b), z + cr * math.sin(a))
            _quad(bm, at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1))


def build_inn_joinery(oak, timber, iron, oxblood):
    dark = bpy.data.materials["bay_oak_dark"]
    cushion = new_mat("bay_cushion", (0.34, 0.42, 0.30), 0.9)
    teal = new_mat("bay_teal", (0.27, 0.40, 0.42), 0.88)

    _drop("bay_chair")
    bm = bmesh.new()
    _disc(bm, 0.45, 0.22, 0.20, 0.035)
    feet = ((-0.15, -0.13), (0.15, -0.13), (-0.15, 0.14), (0.15, 0.14))
    for x, y in feet:
        _rod(
            bm,
            (x, y, 0.45),
            (x + math.copysign(0.02, x), y + math.copysign(0.015, y), 0.02),
            0.02,
            0.015,
            10,
        )
    def at_height(x, y, z):
        t = (0.45 - z) / (0.45 - 0.02)
        return (x + math.copysign(0.02, x) * t, y + math.copysign(0.015, y) * t, z)
    # Stretchers meet the splayed leg, not the seat position.
    z_rung = 0.15
    front = [at_height(x, y, z_rung) for x, y in feet[:2]]
    back = [at_height(x, y, z_rung) for x, y in feet[2:]]
    _rod(bm, front[0], front[1], 0.01, 0.01, 6)
    _rod(bm, back[0], back[1], 0.01, 0.01, 6)
    mid_front = ((front[0][0] + front[1][0]) * 0.5, (front[0][1] + front[1][1]) * 0.5, z_rung)
    mid_back = ((back[0][0] + back[1][0]) * 0.5, (back[0][1] + back[1][1]) * 0.5, z_rung)
    _rod(bm, mid_front, mid_back, 0.01, 0.01, 6)
    crest = []
    for i in range(16):
        t = i / 15
        crest.append((-0.18 + t * 0.36, 0.155, 0.70 + math.sin(t * math.pi) * 0.22))
    _sweep(bm, crest, 0.014, 8)
    def crest_z(x):
        t = min(1.0, max(0.0, (x + 0.18) / 0.36))
        return 0.70 + math.sin(t * math.pi) * 0.22

    for i in range(7):
        t = i / 6
        x = -0.145 + t * 0.29
        _rod(bm, (x * 0.9, 0.05, 0.485), (x, 0.15, crest_z(x) - 0.008), 0.007, 0.006, 6)
    _rod(bm, (-0.17, 0.02, 0.50), crest[0], 0.012, 0.012, 6)
    _rod(bm, (0.17, 0.02, 0.50), crest[-1], 0.012, 0.012, 6)
    wood = mesh_of("bay_chair__wood", bm, oak, grain=0.1, seed=85)
    bm = bmesh.new()
    _disc(bm, 0.485, 0.17, 0.15, 0.028, segs=16, dip=0.006)
    pad = mesh_of("bay_chair__pad", bm, cushion, grain=0.04, seed=86)
    keep("bay_chair", [wood, pad], "furniture")

    _drop("bay_chair_down")
    tipped = []
    spin = mathutils.Matrix.Rotation(1.25, 4, "X")
    for ob, name in ((wood, "bay_chair_down__wood"), (pad, "bay_chair_down__pad")):
        me = ob.data.copy()
        me.transform(spin)
        me.name = name
        copy = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(copy)
        tipped.append(copy)
    keep("bay_chair_down", tipped, "furniture")

    _drop("bay_trestle")
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.735), (2.16, 0.68, 0.055))
    # Breadboard ends, a few millimetres proud so the joint reads.
    add_box(bm, (-1.16, 0, 0.735), (0.09, 0.72, 0.062))
    add_box(bm, (1.16, 0, 0.735), (0.09, 0.72, 0.062))
    top = mesh_of("bay_trestle__top", bm, timber, grain=0.08, seed=82)
    bm = bmesh.new()
    for x in (-0.82, 0.82):
        # Shaped trestle: feet wider than the waist, an open arch between.
        add_box(bm, (x, -0.24, 0.36), (0.055, 0.07, 0.64))
        add_box(bm, (x, 0.24, 0.36), (0.055, 0.07, 0.64))
        add_box(bm, (x, -0.24, 0.06), (0.06, 0.16, 0.07))
        add_box(bm, (x, 0.24, 0.06), (0.06, 0.16, 0.07))
        add_box(bm, (x, 0, 0.66), (0.06, 0.56, 0.055))
        add_box(bm, (x, 0, 0.16), (0.045, 0.16, 0.04))
    # The stretcher passes through both trestles. A cross tie at each end meets the feet.
    add_box(bm, (0, 0, 0.28), (1.72, 0.05, 0.05))
    for x in (-0.82, 0.82):
        add_box(bm, (x, 0, 0.28), (0.055, 0.52, 0.05))
    frame = mesh_of("bay_trestle__wood", bm, oak, grain=0.1, seed=83)
    keep("bay_trestle", [top, frame], "furniture")

    _drop("bay_cupboard")
    bm = bmesh.new()
    # The carcase front sits behind the panels, so the recess is wood and not a hole.
    add_box(bm, (0, 0.08, 0.46), (1.10, 0.32, 0.74))
    add_box(bm, (0, 0.03, 0.05), (1.08, 0.38, 0.09))
    add_box(bm, (0, -0.01, 0.90), (1.22, 0.48, 0.045))
    # Front frame. -Y is the face that turns into the room.
    for x in (-0.54, 0.0, 0.54):
        add_box(bm, (x, -0.20, 0.46), (0.055, 0.028, 0.74))
    for z in (0.14, 0.80):
        add_box(bm, (0, -0.20, z), (1.08, 0.028, 0.05))
    add_box(bm, (0, -0.20, 0.48), (1.02, 0.022, 0.04))
    body = mesh_of("bay_cupboard__wood", bm, oxblood, grain=0.06, seed=87)
    bm = bmesh.new()
    # Panels sit inside the frame. They used to stick out at the corners as dark squares.
    add_box(bm, (-0.27, -0.188, 0.47), (0.44, 0.012, 0.58))
    add_box(bm, (0.27, -0.188, 0.47), (0.44, 0.012, 0.58))
    panels = mesh_of("bay_cupboard__panel", bm, dark, grain=0.05, seed=88)
    bm = bmesh.new()
    _ring_pull(bm, -0.08, -0.23, 0.42)
    _ring_pull(bm, 0.08, -0.23, 0.42)
    pulls = mesh_of("bay_cupboard__iron", bm, iron, grain=0.02, seed=89)
    keep("bay_cupboard", [body, panels, pulls], "furniture")

    # One finished casement. Deeper than the wall so the jamb reads as a reveal.
    window_bay("bay_win_inn", oak, oak, iron, depth=0.56, outer_half=0.78)
    window_bay("bay_win_inn_low", oak, oak, iron, depth=0.36, crown=2.72, outer_half=0.80)
    glass = bpy.data.materials["bay_glass"]
    for obj in bpy.data.objects:
        if obj.name.startswith("bay_win_inn") and obj.name.endswith("__glass"):
            assign_glass(obj, glass)

    # A pair, tied back to either side of that casement. Teal, not the bar linen.
    bm = bmesh.new()
    add_box(bm, (0, 0.05, 1.18), (1.42, 0.028, 0.028))
    add_box(bm, (-0.68, 0.08, 1.18), (0.05, 0.05, 0.07))
    add_box(bm, (0.68, 0.08, 1.18), (0.05, 0.05, 0.07))
    for i in range(8):
        x = -0.55 + i * (1.1 / 7)
        add_box(bm, (x, 0.03, 1.15), (0.016, 0.016, 0.03))
    rod = mesh_of("bay_drape_teal__rod", bm, iron, grain=0.02, seed=130)
    bm = bmesh.new()
    # Negative width mirrors the gather so the pair ties back to either jamb.
    _gathered(bm, -0.50, 1.05, 0.06, -0.46)
    _gathered(bm, 0.50, 1.05, 0.06, 0.46)
    cloth = mesh_of("bay_drape_teal__cloth", bm, teal, grain=0.04, seed=131)
    bm = bmesh.new()
    add_box(bm, (-0.42, -0.04, 0.55), (0.10, 0.016, 0.022))
    add_box(bm, (0.42, -0.04, 0.55), (0.10, 0.016, 0.022))
    ties = mesh_of("bay_drape_teal__tie", bm, teal, grain=0.02, seed=132)
    keep("bay_drape_teal", [rod, cloth, ties], "cloth")


def aim_joinery_grain():
    """Grain follows the piece, not each polygon.

    The oak atlas draws its dark lines across V. V at about 1.6 per metre
    puts those lines a few centimetres apart. U runs along the piece so the
    lines follow the length instead of ringing a disc or striping a top.
    """
    prefixes = ("bay_chair", "bay_trestle", "bay_cupboard", "bay_win_inn", "bay_drape_teal", "bay_longbar")
    for obj in bpy.data.objects:
        if obj.type != "MESH" or not any(obj.name.startswith(prefix) for prefix in prefixes):
            continue
        if not obj.data.materials:
            continue
        mat = obj.data.materials[0]
        rect = mat.get("bay_uv") if mat else None
        if not rect:
            continue
        me = obj.data
        if not me.uv_layers:
            me.uv_layers.new(name="UVMap")
        uv = me.uv_layers[0]
        u0, v0, u1, v1 = rect
        extent = [0.0, 0.0, 0.0]
        if me.vertices:
            for axis in range(3):
                coords = [vert.co[axis] for vert in me.vertices]
                extent[axis] = max(coords) - min(coords)
        grain = max(range(3), key=lambda axis: extent[axis])
        lows = [min(vert.co[axis] for vert in me.vertices) for axis in range(3)]
        for poly in me.polygons:
            normal = poly.normal
            dominant = max(range(3), key=lambda axis: abs(normal[axis]))
            plane = [axis for axis in range(3) if axis != dominant]
            if grain in plane:
                along, cross = grain, plane[0] if plane[1] == grain else plane[1]
            else:
                along, cross = plane
            span = extent[along] or 1.0
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                # One tile along the piece, so the wave does not seam through the middle.
                # Across the grain, start at the piece's edge. The repeat is periodic and
                # stays outside anything narrower than about 0.7 m.
                uu = (co[along] - lows[along]) / span * 0.88
                vv = (co[cross] - lows[cross]) * 1.35
                uv.data[li].uv = (u0 + uu * (u1 - u0), v0 + vv * (v1 - v0))
