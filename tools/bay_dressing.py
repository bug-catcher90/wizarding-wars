"""Fixtures, pictures, curtains and the east-wall breach. Loaded by tools/bay_kit.py.

Original Bellhollow pieces. Blender Z is up. The public face is Blender -Y,
which becomes Three +Z. A wall plate sits on +Y so it meets plaster when that
face points into the room.
"""

import math

import bmesh
import bpy


def _picture(name, w, h, painter, rough=0.62, metal=0.0, emit=0.0):
    img = bpy.data.images.new(name, w, h, alpha=False)
    px = [0.0] * (w * h * 4)

    def put(x, y, r, g, b):
        i = (y * w + x) * 4
        px[i] = r
        px[i + 1] = g
        px[i + 2] = b
        px[i + 3] = 1.0

    painter(w, h, put)
    img.pixels.foreach_set(px)
    img.pack()
    mat = new_mat(name, (1, 1, 1), rough, metal, emit)
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    for link in list(tree.links):
        if link.to_node == bsdf and link.to_socket.name == "Base Color":
            tree.links.remove(link)
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Linear"
    tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def _ferry(w, h, put):
    for y in range(h):
        v = y / (h - 1)
        for x in range(w):
            u = x / (w - 1)
            r, g, b = 0.62, 0.68, 0.70
            if v < 0.42:
                wave = 0.06 * math.sin(u * 28.0 + v * 12.0)
                r, g, b = 0.16 + wave, 0.42 + wave, 0.46
            if 0.16 < v < 0.22:
                r, g, b = 0.55, 0.48, 0.28
            if 0.28 < u < 0.74 and 0.14 < v < 0.58:
                r, g, b = 0.16, 0.05, 0.07
            if (u - 0.50) ** 2 / 0.02 + (v - 0.66) ** 2 / 0.028 < 1.0:
                r, g, b = 0.86, 0.68, 0.50
                if abs(v - 0.68) < 0.015 and (abs(u - 0.46) < 0.015 or abs(u - 0.55) < 0.015):
                    r, g, b = 0.12, 0.10, 0.09
                if abs(v - 0.62) < 0.01 and abs(u - 0.50) < 0.025:
                    r, g, b = 0.48, 0.30, 0.26
            if v > 0.72 and (u - 0.50) ** 2 / 0.02 + (v - 0.76) ** 2 / 0.012 < 1.0:
                r, g, b = 0.10, 0.07, 0.06
            if abs(u - 0.22) < 0.012 and 0.08 < v < 0.62:
                r, g, b = 0.38, 0.26, 0.14
            if 0.08 < u < 0.36 and 0.05 < v < 0.14:
                r, g, b = 0.32, 0.22, 0.12
            put(x, y, r, g, b)


def _river(w, h, put):
    for y in range(h):
        v = y / (h - 1)
        for x in range(w):
            u = x / (w - 1)
            r, g, b = 0.78, 0.84, 0.86
            if v < 0.55:
                wave = 0.06 * math.sin(u * 22.0 + v * 8.0)
                r, g, b = 0.12 + wave, 0.38 + wave, 0.48
            # A low stone bridge, seen from the bank. Different from the stair picture.
            arch = (u - 0.55) ** 2 / 0.08 + (v - 0.28) ** 2 / 0.02
            if 0.22 < u < 0.88 and 0.22 < v < 0.48 and arch > 1.0:
                r, g, b = 0.48, 0.46, 0.40
            if 0.22 < u < 0.32 and 0.08 < v < 0.46:
                r, g, b = 0.40, 0.38, 0.34
            if 0.78 < u < 0.88 and 0.08 < v < 0.46:
                r, g, b = 0.40, 0.38, 0.34
            if 0.18 < v < 0.24 and 0.1 < u < 0.9:
                r, g, b = 0.34, 0.48, 0.28
            put(x, y, r, g, b)


def _bridge(w, h, put):
    for y in range(h):
        v = y / (h - 1)
        for x in range(w):
            u = x / (w - 1)
            r, g, b = 0.58, 0.66, 0.70
            if v < 0.46:
                r, g, b = 0.20, 0.36, 0.40
            # Close arch filling the panel, with a timber rail. Not the river view.
            if 0.12 < u < 0.88 and 0.18 < v < 0.72:
                hole = (u - 0.5) ** 2 / 0.06 + (v - 0.34) ** 2 / 0.035
                if hole > 1.0:
                    r, g, b = 0.46, 0.42, 0.36
            if 0.15 < v < 0.22:
                r, g, b = 0.34, 0.24, 0.14
            if abs(u - 0.22) < 0.03 and 0.2 < v < 0.7:
                r, g, b = 0.36, 0.34, 0.30
            if abs(u - 0.78) < 0.03 and 0.2 < v < 0.7:
                r, g, b = 0.36, 0.34, 0.30
            put(x, y, r, g, b)


def _mirror_face(w, h, put):
    for y in range(h):
        v = y / (h - 1)
        for x in range(w):
            u = x / (w - 1)
            r = g = b = 0.55 + 0.08 * v
            # A soft window patch, offset so it reads as a reflection rather than a lamp.
            du = u - 0.62
            dv = v - 0.58
            if du * du / 0.04 + dv * dv / 0.08 < 1.0:
                r, g, b = 0.78, 0.84, 0.86
            if du * du / 0.012 + dv * dv / 0.03 < 1.0:
                r, g, b = 0.90, 0.93, 0.92
            put(x, y, r, g, b)


def _uv_picture(bm):
    """Map X/Z across the canvas so the painted image is the front face."""
    layer = bm.loops.layers.uv.new("UVMap")
    xs = [vert.co.x for vert in bm.verts]
    zs = [vert.co.z for vert in bm.verts]
    xmin, xmax = min(xs), max(xs)
    zmin, zmax = min(zs), max(zs)
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = 0.0 if xmax == xmin else (co.x - xmin) / (xmax - xmin)
            v = 0.0 if zmax == zmin else (co.z - zmin) / (zmax - zmin)
            if face.normal.y > 0.5:
                u = 1.0 - u
            loop[layer].uv = (u, v)


def _frame(bm, w, h, depth, lip):
    t = 0.062
    add_box(bm, (0, 0.0, 0), (w, depth, t))
    add_box(bm, (0, 0.0, h), (w, depth, t))
    add_box(bm, (-w / 2, 0.0, h / 2), (t, depth, h))
    add_box(bm, (w / 2, 0.0, h / 2), (t, depth, h))
    add_box(bm, (0, -depth * 0.35, h / 2), (w - t, 0.012, h - t))
    # Inner lip.
    add_box(bm, (0, -depth * 0.55, t * 0.8), (w - t * 1.4, 0.012, 0.018))
    add_box(bm, (0, -depth * 0.55, h - t * 0.8), (w - t * 1.4, 0.012, 0.018))
    # Wall cleat behind the top rail.
    add_box(bm, (0, depth * 0.7, h - 0.02), (0.08, 0.03, 0.04))


def _painting(asset, painter, w, h, oak, brass, iron):
    paint = _picture(f"{asset}__paintmat", 96, 128, painter)
    bm = bmesh.new()
    _frame(bm, w, h, 0.045, 0.02)
    frame = mesh_of(f"{asset}__frame", bm, oak, grain=0.06, seed=110)
    bm = bmesh.new()
    add_box(bm, (w * 0.36, -0.03, h * 0.82), (0.05, 0.012, 0.04))
    gilt = mesh_of(f"{asset}__gilt", bm, brass, grain=0.0, seed=111)
    bm = bmesh.new()
    add_box(bm, (0, -0.028, h * 0.5), (w - 0.09, 0.008, h - 0.09))
    _uv_picture(bm)
    canvas = mesh_of(f"{asset}__canvas", bm, paint, grain=0.0, seed=112)
    bm = bmesh.new()
    add_box(bm, (0, 0.04, h + 0.02), (0.04, 0.02, 0.03))
    nail = mesh_of(f"{asset}__nail", bm, iron, grain=0.0, seed=113)
    keep(asset, [frame, gilt, canvas, nail], "architecture")


def _socket(obj_name):
    ob = bpy.data.objects.get(obj_name)
    if ob is None or len(ob.data.vertices) == 0:
        return
    c = [0.0, 0.0, 0.0]
    n = len(ob.data.vertices)
    for vert in ob.data.vertices:
        c[0] += vert.co.x
        c[1] += vert.co.y
        c[2] += vert.co.z
    print(f"SOCKET {obj_name} {c[0] / n:.3f} {c[2] / n:.3f} {-c[1] / n:.3f}")


def _gathered(bm, width, length, amp, shift, torn=False):
    """Cloth pinched at the rod and released toward the hem, tied toward +X."""
    cols, rows = 12, 16
    for side in (0, 1):
        grid = []
        y_base = (side - 0.5) * 0.012
        for j in range(rows + 1):
            v = j / rows
            row = []
            for i in range(cols + 1):
                u = i / cols
                gather = 0.55 + 0.45 * v
                x = shift + (u - 0.55) * width * gather
                wave = math.sin((u * 3.5 + side * 0.4) * math.pi) * amp * (0.15 + 0.85 * v * v)
                hem = 0.0
                if torn and u > 0.55:
                    hem = length * 0.62 * (u - 0.55)
                z = length * (1.0 - v) - hem
                row.append((x, y_base + wave, max(0.02, z)))
            grid.append(row)
        for j in range(rows):
            for i in range(cols):
                u = i / cols
                v = j / rows
                # A tear is missing cloth, not a shorter rectangle.
                if torn and u > 0.58 and v > 0.28 and ((i * 3 + j) % 5) > 1:
                    continue
                _quad(bm, grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])


def _curtain(name, width, length, amp, linen, iron, torn=False, mend=None):
    bm = bmesh.new()
    add_box(bm, (0, 0.04, length + 0.04), (width + 0.22, 0.02, 0.02))
    add_box(bm, (-width / 2 - 0.04, 0.07, length + 0.04), (0.05, 0.05, 0.06))
    add_box(bm, (width / 2 + 0.04, 0.07, length + 0.04), (0.05, 0.05, 0.06))
    rings = max(3, int(width / 0.16))
    for i in range(rings):
        x = -width / 2 + 0.08 + i * (width - 0.16) / max(1, rings - 1)
        add_box(bm, (x, 0.025, length + 0.01), (0.014, 0.014, 0.03))
    rod = mesh_of(f"{name}__rod", bm, iron, grain=0.02, seed=120)
    bm = bmesh.new()
    _gathered(bm, width * 0.9, length, amp, width * 0.16, torn)
    cloth = mesh_of(f"{name}__cloth", bm, linen, grain=0.04, seed=121)
    parts = [rod, cloth]
    if mend is not None:
        bm = bmesh.new()
        add_box(bm, (-width * 0.22, -0.02, length * 0.45), (0.16, 0.012, 0.12))
        parts.append(mesh_of(f"{name}__mend", bm, mend, grain=0.05, seed=122))
    bm = bmesh.new()
    add_box(bm, (width * 0.28, -0.035, length * 0.48), (0.09, 0.016, 0.02))
    parts.append(mesh_of(f"{name}__tie", bm, linen, grain=0.02, seed=123))
    keep(name, parts, "cloth")


def build_inn_dressing(oak, timber, stone, iron, linen, clay, pewter, brass, oxblood):
    """Lights with mounts, pictures, the keeper's shelf, cloth and the breach."""
    lime = new_mat("bay_lime", (0.46, 0.39, 0.30), 0.88)
    heron = bpy.data.materials.get("bay_heron") or new_mat("bay_heron", (0.90, 0.86, 0.74), 0.55)
    cloth = new_mat("bay_linen_warm", (0.74, 0.66, 0.50), 0.9)
    flame_mat = new_mat("bay_flame", (1.0, 0.62, 0.18), 0.45, 0.0, emit=0.7)
    tree = flame_mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    tint = next(n for n in tree.nodes if n.type == "RGB")
    for link in list(tree.links):
        if link.to_node == bsdf and link.to_socket.name == "Base Color":
            tree.links.remove(link)
    tree.links.new(tint.outputs[0], bsdf.inputs["Base Color"])
    ember = bpy.data.materials["bay_ember"]
    soot = bpy.data.materials["bay_soot"]
    dark = bpy.data.materials["bay_oak_dark"]

    # Exterior cresset. Wall plate is +X. The arm projects toward the street (-X).
    bm = bmesh.new()
    add_box(bm, (0.0, 0, 0.05), (0.02, 0.2, 0.28))
    add_box(bm, (0.012, 0.06, 0.14), (0.012, 0.018, 0.018))
    add_box(bm, (0.012, -0.06, -0.04), (0.012, 0.018, 0.018))
    for i in range(7):
        t = i / 6
        ang = t * 1.05
        x = -math.sin(ang) * 0.58
        z = 0.14 + (1 - math.cos(ang)) * 0.16
        add_box(bm, (x, 0, z), (0.08, 0.036, 0.036))
    arm = mesh_of("bay_cresset__iron", bm, iron, grain=0.02, seed=130)
    bm = bmesh.new()
    ring_wall(bm, 0.12, 0.09, 0.02, 0.18, 10, ox=-0.55)
    add_box(bm, (-0.55, 0, 0.02), (0.24, 0.24, 0.016))
    for ang in (0.4, 1.6, 2.8, 4.2):
        add_box(bm, (-0.55 + math.cos(ang) * 0.1, math.sin(ang) * 0.1, 0.1), (0.016, 0.016, 0.16))
    basket = mesh_of("bay_cresset__basket", bm, iron, grain=0.02, seed=131)
    bm = bmesh.new()
    add_box(bm, (-0.55, 0, 0.12), (0.04, 0.04, 0.22))
    brand = mesh_of("bay_cresset__brand", bm, timber, grain=0.08, seed=132)
    bm = bmesh.new()
    add_box(bm, (-0.55, 0, 0.26), (0.06, 0.05, 0.1))
    add_box(bm, (-0.55, 0, 0.33), (0.032, 0.026, 0.05))
    flame = mesh_of("bay_cresset__flame", bm, flame_mat, grain=0.0, seed=133)
    keep("bay_cresset", [arm, basket, brand, flame], "architecture")
    _socket("bay_cresset__flame")

    # Wall candle. Plate on +Y, flame toward the room.
    bm = bmesh.new()
    add_box(bm, (0, 0.035, 0.04), (0.16, 0.02, 0.24))
    add_box(bm, (0.055, 0.05, 0.11), (0.018, 0.012, 0.018))
    add_box(bm, (-0.055, 0.05, -0.04), (0.018, 0.012, 0.018))
    add_box(bm, (0, -0.02, 0.02), (0.032, 0.11, 0.032))
    plate = mesh_of("bay_sconce__iron", bm, iron, grain=0.02, seed=134)
    bm = bmesh.new()
    ring_wall(bm, 0.065, 0.0, -0.015, 0.012, 12, oy=-0.11)
    pan = mesh_of("bay_sconce__pan", bm, iron, grain=0.02, seed=135)
    bm = bmesh.new()
    add_box(bm, (0, -0.11, 0.1), (0.026, 0.026, 0.16))
    wax = mesh_of("bay_sconce__wax", bm, heron, grain=0.0, seed=136)
    bm = bmesh.new()
    add_box(bm, (0, -0.11, 0.2), (0.02, 0.016, 0.055))
    add_box(bm, (0, -0.11, 0.24), (0.012, 0.01, 0.028))
    flame = mesh_of("bay_sconce__flame", bm, flame_mat, grain=0.0, seed=137)
    keep("bay_sconce", [plate, pan, wax, flame], "furniture")
    _socket("bay_sconce__flame")

    # Movable chamberstick. Bottom sits on the table.
    bm = bmesh.new()
    ring_wall(bm, 0.055, 0.0, 0.0, 0.008, 12)
    ring_wall(bm, 0.012, 0.0, 0.008, 0.07, 8)
    ring_wall(bm, 0.042, 0.0, 0.07, 0.082, 12)
    handle_loop(bm, 0.02, 0.045, 0.028, 0.006, 8)
    stick = mesh_of("bay_stick__pewter", bm, pewter, grain=0.02, seed=138)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.15), (0.016, 0.016, 0.12))
    wax = mesh_of("bay_stick__wax", bm, heron, grain=0.0, seed=139)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.23), (0.018, 0.014, 0.045))
    add_box(bm, (0, 0, 0.26), (0.01, 0.008, 0.02))
    flame = mesh_of("bay_stick__flame", bm, flame_mat, grain=0.0, seed=140)
    keep("bay_stick", [stick, wax, flame], "furniture")
    _socket("bay_stick__flame")

    bm = bmesh.new()
    ring_wall(bm, 0.05, 0.0, 0.0, 0.008, 12)
    ring_wall(bm, 0.011, 0.0, 0.008, 0.055, 8)
    ring_wall(bm, 0.036, 0.0, 0.055, 0.066, 12)
    base = mesh_of("bay_spent__pewter", bm, pewter, grain=0.02, seed=141)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.1), (0.015, 0.015, 0.07))
    add_box(bm, (0, 0, 0.14), (0.01, 0.01, 0.012))
    wick = mesh_of("bay_spent__wick", bm, soot, grain=0.0, seed=142)
    keep("bay_spent", [base, wick], "furniture")

    # Two heights come from scale. The socket is the flame, the foot is the table.
    bm = bmesh.new()
    ring_wall(bm, 0.042, 0.0, 0.0, 0.01, 10)
    add_box(bm, (0, 0, 0.11), (0.016, 0.016, 0.16))
    wax = mesh_of("bay_taper__wax", bm, heron, grain=0.0, seed=143)
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.2), (0.016, 0.012, 0.04))
    add_box(bm, (0, 0, 0.23), (0.009, 0.008, 0.02))
    flame = mesh_of("bay_taper__flame", bm, flame_mat, grain=0.0, seed=144)
    keep("bay_taper", [wax, flame], "furniture")
    _socket("bay_taper__flame")

    _painting("bay_portrait", _ferry, 0.62, 0.86, dark, brass, iron)
    _painting("bay_river", _river, 0.78, 0.52, dark, brass, iron)
    _painting("bay_bridge", _bridge, 0.42, 0.34, dark, brass, iron)

    glass = _picture("bay_mirror__face", 64, 96, _mirror_face, rough=0.22, metal=0.88, emit=0.18)
    bm = bmesh.new()
    _frame(bm, 0.36, 0.48, 0.04, 0.015)
    frame = mesh_of("bay_mirror__frame", bm, oak, grain=0.05, seed=145)
    bm = bmesh.new()
    add_box(bm, (0, -0.026, 0.24), (0.28, 0.008, 0.38))
    _uv_picture(bm)
    face = mesh_of("bay_mirror__glass", bm, glass, grain=0.0, seed=146)
    keep("bay_mirror", [frame, face], "furniture")

    _curtain("bay_drape", 0.92, 1.28, 0.07, cloth, iron)
    _curtain("bay_drape_short", 0.7, 0.82, 0.055, cloth, iron, mend=dark)
    _curtain("bay_drape_half", 0.78, 0.55, 0.05, cloth, iron)
    _curtain("bay_drape_torn", 0.7, 1.05, 0.13, cloth, iron, torn=True)

    # Keeper's plate shelf. Wall is +Y. A gap in the plates, mugs at hand height.
    bm = bmesh.new()
    add_box(bm, (0, 0.03, 0.7), (1.15, 0.02, 0.04))
    add_box(bm, (0, -0.02, 0.95), (1.12, 0.16, 0.028))
    add_box(bm, (0, -0.015, 1.38), (1.05, 0.14, 0.024))
    for x in (-0.42, 0.42):
        add_box(bm, (x, 0.0, 0.78), (0.04, 0.1, 0.28))
        add_box(bm, (x, -0.06, 0.9), (0.035, 0.08, 0.03))
    add_box(bm, (0, -0.1, 1.08), (0.9, 0.012, 0.014))
    wood = mesh_of("bay_shelf__wood", bm, oak, grain=0.08, seed=150)
    bm = bmesh.new()
    for x in (-0.38, -0.12, 0.16, 0.4):
        ring_wall(bm, 0.045, 0.032, 0.96, 1.04, 8, ox=x, oy=-0.05)
    for x in (-0.46, -0.22, 0.22):
        ring_wall(bm, 0.055, 0.0, 1.1, 1.118, 10, ox=x, oy=-0.05)
    # The missing plate is the gap between -0.22 and 0.22.
    ring_wall(bm, 0.04, 0.028, 1.4, 1.52, 8, ox=-0.28, oy=-0.04)
    ring_wall(bm, 0.035, 0.0, 1.4, 1.5, 8, ox=0.2, oy=-0.04)
    clay_part = mesh_of("bay_shelf__clay", bm, clay, grain=0.04, seed=151)
    keep("bay_shelf", [wood, clay_part], "furniture")

    # Curved bressummer, the indoor echo of the sign bracket.
    bm = bmesh.new()
    for i in range(7):
        t = i / 6
        ang = -0.7 + t * 1.4
        x = math.sin(ang) * 0.72
        z = 0.12 + math.cos(ang) * 0.1
        add_box(bm, (x, 0, z), (0.12, 0.08, 0.07))
    add_box(bm, (-0.62, 0, 0.02), (0.08, 0.1, 0.16))
    add_box(bm, (0.62, 0, 0.02), (0.08, 0.1, 0.16))
    keep("bay_bress", [mesh_of("bay_bress__wood", bm, timber, grain=0.08, seed=152)], "architecture")

    # The breach is the inn's own plaster bay with a hole cut through it, so the
    # diagonal sheathing matches the bays on either side. Local heights are metres
    # above the foot of that mesh. The sightline is (0, 1.40).
    def _open(x, height):
        # One irregular hole, about shoulder width. The centre stays clear.
        pts = (
            (-0.06, 1.00),
            (0.18, 0.96),
            (0.30, 1.2),
            (0.16, 1.42),
            (0.26, 1.66),
            (0.04, 1.86),
            (-0.16, 1.72),
            (-0.30, 1.46),
            (-0.2, 1.16),
        )
        inside = False
        j = len(pts) - 1
        for i in range(len(pts)):
            xi, zi = pts[i]
            xj, zj = pts[j]
            if (zi > height) != (zj > height) and x < (xj - xi) * (height - zi) / (zj - zi) + xi:
                inside = not inside
            j = i
        return inside

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "public", "models", "kit.glb"))
    imported = [ob for ob in bpy.data.objects if ob not in before]

    def _clone(src_name, new_name):
        src = bpy.data.objects[src_name]
        ob = bpy.data.objects.new(new_name, src.data.copy())
        bpy.context.scene.collection.objects.link(ob)
        ob.matrix_world = src.matrix_world.copy()
        return ob

    plaster = _clone("wall_plaster__plaster", "bay_breach__plaster")
    trim = _clone("wall_plaster__wood", "bay_breach__trim")
    for ob in imported:
        bpy.data.objects.remove(ob, do_unlink=True)
    # Drop the rest of the kit. Leave materials alone: bay_lime is still used below.
    for block in (bpy.data.meshes, bpy.data.images):
        names = [item.name for item in block if item.users == 0]
        for name in names:
            item = block.get(name)
            if item is not None and item.users == 0:
                block.remove(item)

    z_floor = -1.562

    def _cut_plaster(ob):
        """Replace each plaster triangle with a grid so the hole is actually open."""
        src = ob.data
        uv_src = src.uv_layers.active
        originals = []
        for face in src.polygons:
            corners = []
            uvs = []
            for li in face.loop_indices:
                loop = src.loops[li]
                corners.append(src.vertices[loop.vertex_index].co.copy())
                uvs.append(tuple(uv_src.data[li].uv))
            originals.append((corners, uvs))
        bm = bmesh.new()
        uv_layer = bm.loops.layers.uv.new("UVMap")
        steps = 16
        for corners, uvs in originals:
            grid = {}
            for i in range(steps + 1):
                for j in range(steps + 1 - i):
                    k = steps - i - j
                    a, b, c = i / steps, j / steps, k / steps
                    co = corners[0] * a + corners[1] * b + corners[2] * c
                    uv = (
                        uvs[0][0] * a + uvs[1][0] * b + uvs[2][0] * c,
                        uvs[0][1] * a + uvs[1][1] * b + uvs[2][1] * c,
                    )
                    grid[(i, j)] = (bm.verts.new(co), uv)

            def emit(keys):
                pts = [grid[key] for key in keys]
                cx = sum(p[0].co.x for p in pts) / 3
                height = sum(p[0].co.z for p in pts) / 3 - z_floor
                if _open(cx, height):
                    return
                face = bm.faces.new([p[0] for p in pts])
                for loop, p in zip(face.loops, pts):
                    loop[uv_layer].uv = p[1]

            for i in range(steps):
                for j in range(steps - i):
                    emit([(i, j), (i + 1, j), (i, j + 1)])
                    if i + j < steps - 1:
                        emit([(i + 1, j), (i + 1, j + 1), (i, j + 1)])
        loose = [vert for vert in bm.verts if not vert.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context="VERTS")
        bm.to_mesh(ob.data)
        bm.free()

    _cut_plaster(plaster)

    def _z(height):
        return z_floor + height

    bm = bmesh.new()
    # Broken ends stop inside the opening. They do not bar it like a window.
    add_box(bm, (-0.18, 0.0, _z(1.3)), (0.14, 0.05, 0.04))
    add_box(bm, (0.18, 0.0, _z(1.52)), (0.12, 0.045, 0.038))
    lath = mesh_of("bay_breach__lath", bm, timber, grain=0.1, seed=161)
    bm = bmesh.new()
    add_box(bm, (0.06, 0.0, _z(1.74)), (0.1, 0.08, 0.12))
    add_box(bm, (-0.12, 0.0, _z(1.18)), (0.08, 0.06, 0.05))
    char = mesh_of("bay_breach__char", bm, soot, grain=0.02, seed=162)
    keep("bay_breach", [plaster, trim, lath, char], "damage")

    bm = bmesh.new()
    add_box(bm, (0.0, 0.0, 0.05), (0.16, 0.1, 0.04))
    add_box(bm, (0.07, 0.03, 0.02), (0.08, 0.05, 0.03))
    add_box(bm, (-0.05, -0.02, 0.035), (0.1, 0.04, 0.025))
    add_box(bm, (0.02, 0.04, 0.07), (0.06, 0.03, 0.02))
    chunk = mesh_of("bay_rubble__plaster", bm, lime, grain=0.05, seed=164)
    bm = bmesh.new()
    add_box(bm, (0.04, 0.01, 0.03), (0.14, 0.025, 0.03))
    add_box(bm, (-0.02, 0.02, 0.02), (0.08, 0.02, 0.02))
    splinter = mesh_of("bay_rubble__wood", bm, soot, grain=0.04, seed=165)
    keep("bay_rubble", [chunk, splinter], "damage")
