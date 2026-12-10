"""Close-range inn pieces for the tavern front. Loaded by tools/bay_kit.py.

Original Bellhollow joinery. Blender Z is up. The public face is Blender -Y,
which becomes Three +Z, so a yaw of 0 presents that face toward the room
from a north wall.
"""

import math

import bmesh
import bpy


def _frustum(bm, z0, r0, z1, r1, segs=8):
    ring0 = []
    ring1 = []
    for index in range(segs):
        ang = index * math.tau / segs
        c, s = math.cos(ang), math.sin(ang)
        ring0.append(bm.verts.new((c * r0, s * r0, z0)))
        ring1.append(bm.verts.new((c * r1, s * r1, z1)))
    for index in range(segs):
        nxt = (index + 1) % segs
        bm.faces.new((ring0[index], ring0[nxt], ring1[nxt], ring1[index]))
    return ring0, ring1


def _fan(bm, ring, z):
    center = bm.verts.new((0.0, 0.0, z))
    count = len(ring)
    for index in range(count):
        nxt = (index + 1) % count
        bm.faces.new((center, ring[index], ring[nxt]))


def turned_bottle(name, belly, shoulder, neck, height):
    """A belly, a shoulder, and a neck narrower than the belly. Not a glowing box."""
    bm = bmesh.new()
    glass = bpy.data.materials["bay_bottle_glass"]
    stations = (
        (0.0, belly * 0.62),
        (0.08 * height, belly),
        (0.56 * height, belly * 0.96),
        (0.72 * height, shoulder),
        (0.84 * height, neck),
        (height, neck * 0.92),
    )
    rings = []
    for z0, r0, z1, r1 in ((a, b, c, d) for (a, b), (c, d) in zip(stations, stations[1:])):
        left, right = _frustum(bm, z0, r0, z1, r1, 8)
        if not rings:
            rings.append(left)
        rings.append(right)
    _fan(bm, rings[0], 0.0)
    _fan(bm, list(reversed(rings[-1])), height)
    keep(name, [mesh_of(f"{name}__body", bm, glass, grain=0.0, seed=70)], "furniture")


def _panel_run(bm, x0, x1, z0, z1, y, door_w, door_h, pull=True):
    """Recessed fields that meet the stiles and rails. y is the panel center, behind the face."""
    span = x1 - x0
    n = max(1, int(round(span / 1.15)))
    step = span / n
    for i in range(n):
        cx = x0 + step * (i + 0.5)
        add_box(bm, (cx, y, z0 + door_h * 0.5), (step + 0.02, 0.012, door_h + 0.02))


def _profile_prism(bm, x, thick, profile):
    """A filled silhouette in the YZ plane, extruded along X. profile is (y, z)."""
    h = thick * 0.5
    front = [bm.verts.new((x - h, y, z)) for y, z in profile]
    back = [bm.verts.new((x + h, y, z)) for y, z in profile]
    bm.verts.ensure_lookup_table()
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))


def _tri_prism(bm, x, thick, half_w, z0, height):
    """A filled gable triangle in the YZ plane, extruded along X."""
    h = thick * 0.5
    vs = [bm.verts.new(p) for p in (
        (x - h, -half_w, z0), (x - h, half_w, z0), (x - h, 0.0, z0 + height),
        (x + h, -half_w, z0), (x + h, half_w, z0), (x + h, 0.0, z0 + height),
    )]
    bm.verts.ensure_lookup_table()
    for face in ((0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)):
        bm.faces.new([vs[i] for i in face])


def build_tavern_front(oak, timber, stone, iron, linen, clay, pewter, brass, oxblood):
    """Backbar, three tables, storage, porch, gable and the worn step."""
    # Fitted dresser. Depth stays shallow so the staff aisle remains a metre.
    # Lower doors, then unequal open shelves, then a crown.
    width, depth, height = 4.2, 0.22, 2.84
    dark = bpy.data.materials["bay_oak_dark"]
    bm = bmesh.new()
    for x in (-1.98, -0.72, 0.62, 1.98):
        add_box(bm, (x, 0.0, height * 0.5), (0.1, depth, height))
    add_box(bm, (0, 0.0, 0.055), (width, depth, 0.11))
    add_box(bm, (0, -0.02, 1.04), (width, depth + 0.03, 0.08))
    # Unequal bays: a low display, a tall one, a tight one under the crown.
    for z, span, lip in ((1.32, 3.85, 0.045), (1.86, 3.4, 0.04), (2.38, 4.0, 0.045), (2.66, 3.1, 0.035)):
        add_box(bm, (0, -0.02, z), (span, depth - 0.02, lip))
    add_box(bm, (0, -0.03, height - 0.045), (width + 0.08, depth + 0.05, 0.08))
    add_box(bm, (0, 0.0, height - 0.11), (width, 0.04, 0.05))
    # A pair of shallow curves under the crown, echoing the street bracket.
    for side in (-1.15, 1.15):
        for i in range(5):
            t = i / 4
            ang = -0.55 + t * 1.1
            add_box(bm, (side + math.sin(ang) * 0.28, -0.09, 2.42 + math.cos(ang) * 0.12), (0.055, 0.03, 0.05))
    wood = mesh_of("bay_backbar__wood", bm, oak, grain=0.11, seed=80)
    bm = bmesh.new()
    # Dark ground behind the open bays so the shelves and pots separate from the wall.
    add_box(bm, (0, depth * 0.32, height * 0.5), (width - 0.08, 0.03, height - 0.12))
    shadow = mesh_of("bay_backbar__back", bm, dark, grain=0.05, seed=80.4)
    bm = bmesh.new()
    _panel_run(bm, -1.9, -0.8, 0.08, 1.0, -0.100, 0.9, 0.90)
    _panel_run(bm, -0.64, 0.54, 0.08, 1.0, -0.100, 0.9, 0.90)
    _panel_run(bm, 0.7, 1.9, 0.08, 1.0, -0.100, 0.9, 0.90)
    panels = mesh_of("bay_backbar__recess", bm, dark, grain=0.08, seed=81)
    bm = bmesh.new()
    for x in (-1.35, -0.15, 1.25):
        add_box(bm, (x, -0.07, 0.52), (0.02, 0.025, 0.12))
    iron_part = mesh_of("bay_backbar__iron", bm, iron, grain=0.02, seed=82)
    keep("bay_backbar", [wood, shadow, panels, iron_part], "furniture")

    # Communal trestle. The A-frames and pegs are the silhouette from the door.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.735), (2.4, 0.78, 0.05))
    add_box(bm, (-1.16, 0, 0.735), (0.09, 0.82, 0.055))
    add_box(bm, (1.16, 0, 0.735), (0.09, 0.82, 0.055))
    for x in (-0.78, 0.78):
        add_box(bm, (x, -0.26, 0.36), (0.065, 0.065, 0.66))
        add_box(bm, (x, 0.26, 0.36), (0.065, 0.065, 0.66))
        add_box(bm, (x, 0, 0.64), (0.07, 0.58, 0.055))
        add_box(bm, (x, 0, 0.14), (0.07, 0.58, 0.055))
        add_box(bm, (x + 0.06, 0, 0.64), (0.14, 0.03, 0.03))
        add_box(bm, (x - 0.06, 0, 0.14), (0.14, 0.03, 0.03))
    add_box(bm, (0, 0, 0.3), (1.35, 0.055, 0.055))
    keep("bay_trestle", [mesh_of("bay_trestle__wood", bm, oak, grain=0.1, seed=82)], "furniture")

    # Window supper table. Square legs and a low stretcher, not a second trestle.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.71), (1.36, 0.72, 0.04))
    add_box(bm, (0, 0, 0.67), (1.22, 0.58, 0.035))
    for x in (-0.58, 0.58):
        for y in (-0.28, 0.28):
            add_box(bm, (x, y, 0.34), (0.055, 0.055, 0.66))
    add_box(bm, (0, -0.28, 0.16), (1.05, 0.035, 0.035))
    add_box(bm, (0, 0.28, 0.16), (1.05, 0.035, 0.035))
    add_box(bm, (-0.58, 0, 0.16), (0.035, 0.5, 0.035))
    add_box(bm, (0.58, 0, 0.16), (0.035, 0.5, 0.035))
    keep("bay_suppers", [mesh_of("bay_suppers__wood", bm, timber, grain=0.09, seed=83)], "furniture")

    # Drop-leaf for the settle. The wall side is +Y. One gate leg, a hinge knuckle.
    bm = bmesh.new()
    add_box(bm, (0, 0.12, 0.72), (1.12, 0.28, 0.04))
    add_box(bm, (0, -0.1, 0.7), (1.05, 0.22, 0.028))
    add_box(bm, (0, 0.02, 0.7), (0.9, 0.03, 0.03))
    add_box(bm, (0, 0.22, 0.48), (1.0, 0.04, 0.42))
    add_box(bm, (0, -0.08, 0.36), (0.05, 0.05, 0.66))
    add_box(bm, (-0.48, 0.16, 0.36), (0.04, 0.16, 0.64))
    add_box(bm, (0.48, 0.16, 0.36), (0.04, 0.16, 0.64))
    keep("bay_dropleaf", [mesh_of("bay_dropleaf__wood", bm, oak, grain=0.09, seed=84)], "furniture")

    # Spindle chair. The back is +Y so a yaw of pi faces the sitter toward -Y.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.46), (0.4, 0.38, 0.035))
    for x in (-0.16, 0.16):
        for y in (-0.15, 0.15):
            add_box(bm, (x, y, 0.23), (0.035, 0.035, 0.44))
    add_box(bm, (-0.16, 0.16, 0.7), (0.03, 0.03, 0.48))
    add_box(bm, (0.16, 0.16, 0.7), (0.03, 0.03, 0.48))
    add_box(bm, (0, 0.16, 0.92), (0.36, 0.03, 0.04))
    for x in (-0.08, 0.0, 0.08):
        add_box(bm, (x, 0.155, 0.7), (0.018, 0.018, 0.4))
    keep("bay_chair", [mesh_of("bay_chair__wood", bm, oak, grain=0.1, seed=85)], "furniture")

    bm = bmesh.new()
    add_box(bm, (0, 0, 0.46), (2.05, 0.32, 0.04))
    add_box(bm, (0, 0.1, 0.62), (2.05, 0.045, 0.28))
    for x in (-0.92, 0.92):
        add_box(bm, (x, 0, 0.24), (0.07, 0.3, 0.46))
        add_box(bm, (x, 0, 0.48), (0.09, 0.34, 0.06))
    add_box(bm, (0, 0, 0.14), (1.7, 0.04, 0.04))
    keep("bay_bench", [mesh_of("bay_bench__wood", bm, oak, grain=0.1, seed=86)], "furniture")

    # Hearth service cupboard. Open bowl shelf above closed doors.
    bm = bmesh.new()
    add_box(bm, (0, 0.08, 0.42), (1.22, 0.36, 0.78))
    add_box(bm, (-0.28, -0.12, 0.4), (0.5, 0.02, 0.62))
    add_box(bm, (0.28, -0.12, 0.4), (0.5, 0.02, 0.62))
    add_box(bm, (0, -0.1, 0.86), (1.18, 0.38, 0.04))
    add_box(bm, (0, 0.0, 0.96), (1.1, 0.28, 0.025))
    add_box(bm, (-0.5, -0.08, 0.95), (0.03, 0.22, 0.08))
    add_box(bm, (0.5, -0.08, 0.95), (0.03, 0.22, 0.08))
    body = mesh_of("bay_cupboard__wood", bm, oak, grain=0.1, seed=87)
    bm = bmesh.new()
    add_box(bm, (-0.08, -0.15, 0.4), (0.015, 0.02, 0.08))
    add_box(bm, (0.46, -0.15, 0.4), (0.015, 0.02, 0.08))
    keep("bay_cupboard", [body, mesh_of("bay_cupboard__iron", bm, iron, grain=0.02, seed=88)], "furniture")

    # Ventilated larder. Slats on the upper doors, solid below, clear of the flame.
    bm = bmesh.new()
    add_box(bm, (0, 0.08, 0.78), (0.78, 0.36, 1.5))
    add_box(bm, (0, -0.1, 0.32), (0.66, 0.02, 0.5))
    for i in range(5):
        add_box(bm, (-0.16, -0.12, 0.95 + i * 0.1), (0.28, 0.02, 0.035))
        add_box(bm, (0.16, -0.12, 0.95 + i * 0.1), (0.28, 0.02, 0.035))
    add_box(bm, (0, 0, 1.52), (0.82, 0.4, 0.04))
    keep("bay_larder", [mesh_of("bay_larder__wood", bm, timber, grain=0.1, seed=89)], "furniture")

    # Plate rack. Grooved shelf and three rims.
    bm = bmesh.new()
    add_box(bm, (0, 0.04, 0.34), (0.92, 0.16, 0.64))
    add_box(bm, (0, -0.02, 0.16), (0.84, 0.1, 0.025))
    add_box(bm, (0, -0.02, 0.48), (0.84, 0.08, 0.02))
    wood = mesh_of("bay_rack__wood", bm, oak, grain=0.08, seed=90)
    bm = bmesh.new()
    for x in (-0.26, 0.0, 0.26):
        ring_wall(bm, 0.09, 0.075, 0.2, 0.215, 12, ox=x, oy=-0.04)
    keep("bay_rack", [wood, mesh_of("bay_rack__clay", bm, clay, grain=0.04, seed=91)], "furniture")

    # Hollow serving bowl, thick rim.
    bm = bmesh.new()
    ring_wall(bm, 0.09, 0.0, 0.0, 0.012, 14)
    ring_wall(bm, 0.1, 0.082, 0.012, 0.045, 14)
    ring_wall(bm, 0.108, 0.09, 0.04, 0.055, 14)
    keep("bay_bowl", [mesh_of("bay_bowl__clay", bm, clay, grain=0.04, seed=92)], "furniture")

    # Oak porch. Street is Blender -X, width is Blender Y, so a yaw of 0
    # puts the canopy on the west wall. Posts sit close to the wall so the
    # market approach beside the door stays clear.
    bm = bmesh.new()
    for y in (-1.05, 1.05):
        add_box(bm, (-0.42, y, 1.15), (0.12, 0.12, 2.3))
        add_box(bm, (-0.24, y * 0.62, 1.9), (0.32, 0.07, 0.07))
    add_box(bm, (-0.08, 0, 2.32), (0.14, 2.4, 0.12))
    add_box(bm, (-0.28, 0, 2.48), (0.42, 2.2, 0.08))
    add_pitched(bm, (-0.32, -0.55, 2.55), (0.07, 1.2, 0.06), 0.42)
    add_pitched(bm, (-0.32, 0.55, 2.55), (0.07, 1.2, 0.06), -0.42)
    posts = mesh_of("bay_porch__wood", bm, oak, grain=0.1, seed=93)
    bm = bmesh.new()
    add_box(bm, (-0.32, 0, 2.68), (0.46, 2.15, 0.045))
    add_box(bm, (-0.48, -1.05, 1.7), (0.07, 0.14, 0.7))
    add_box(bm, (-0.48, 1.05, 1.7), (0.07, 0.14, 0.7))
    paint = mesh_of("bay_porch__paint", bm, oxblood, grain=0.04, seed=94)
    keep("bay_porch", [posts, paint], "architecture")

    # Crooked guest-floor gable. One eave has settled, the other was lifted,
    # and a carved knee carries the street projection.
    bm = bmesh.new()
    add_box(bm, (0.02, -0.05, 0.1), (0.34, 3.45, 0.18))
    _profile_prism(bm, 0.0, 0.22, (
        (-1.82, 0.04),
        (-0.85, 0.28),
        (0.42, 1.82),
        (1.2, 1.05),
        (1.72, 0.62),
    ))
    # Knee brace under the low eave, carved where it leaves the wall.
    add_box(bm, (0.1, -1.35, 0.42), (0.18, 0.16, 0.7))
    add_box(bm, (-0.16, -1.55, 0.16), (0.34, 0.2, 0.18))
    add_box(bm, (-0.02, -1.22, 0.72), (0.12, 0.26, 0.1))
    frame = mesh_of("bay_gable__wood", bm, timber, grain=0.08, seed=95)
    bm = bmesh.new()
    add_pitched(bm, (-0.12, -0.85, 0.85), (0.07, 1.7, 0.08), 0.55)
    add_pitched(bm, (-0.12, 0.85, 1.05), (0.07, 1.35, 0.08), -0.85)
    add_box(bm, (-0.14, 0.15, 1.62), (0.08, 0.2, 0.12))
    keep("bay_gable", [frame, mesh_of("bay_gable__paint", bm, oxblood, grain=0.04, seed=96)], "architecture")

    # Worn threshold. A shallow dished stone, not a step that stops a foot.
    bm = bmesh.new()
    add_box(bm, (0, 0, 0.035), (1.45, 0.62, 0.05))
    add_box(bm, (0.05, 0.02, 0.055), (0.7, 0.28, 0.02))
    keep("bay_step", [mesh_of("bay_step__stone", bm, stone, grain=0.06, seed=97)], "architecture")

    # Low oak dado. Public face is -Y.
    bm = bmesh.new()
    add_box(bm, (0, 0.02, 0.48), (1.75, 0.05, 0.92))
    for x in (-0.55, 0.0, 0.55):
        add_box(bm, (x, -0.012, 0.48), (0.42, 0.012, 0.7))
    add_box(bm, (0, 0.0, 0.92), (1.78, 0.07, 0.045))
    keep("bay_dado", [mesh_of("bay_dado__wood", bm, oak, grain=0.1, seed=98)], "architecture")

    # Projecting two-sided bell board. Wall plate is +X, the board faces ±Y
    # (north and south on the street) and the bracket runs west.
    bm = bmesh.new()
    # Thin in Y so the two faces look north and south along the market.
    add_box(bm, (-0.95, 0, 0.15), (0.62, 0.05, 0.96))
    add_box(bm, (-0.95, 0, 0.66), (0.7, 0.06, 0.06))
    add_box(bm, (-0.95, 0, -0.36), (0.7, 0.06, 0.06))
    add_box(bm, (-1.24, 0, 0.15), (0.06, 0.06, 1.0))
    add_box(bm, (-0.66, 0, 0.15), (0.06, 0.06, 1.0))
    board = mesh_of("bay_sign__board", bm, oxblood, grain=0.05, seed=99)
    heron_mat = bpy.data.materials.get("bay_heron") or new_mat("bay_heron", (0.90, 0.86, 0.74), 0.55)
    bm = bmesh.new()
    # A wading heron with a room key, large enough to read from the market.
    for y in (-0.048, 0.048):
        add_box(bm, (-0.98, y, 0.02), (0.28, 0.018, 0.22))
        add_box(bm, (-0.84, y, 0.22), (0.055, 0.014, 0.28))
        add_box(bm, (-0.76, y, 0.38), (0.1, 0.014, 0.07))
        add_box(bm, (-0.66, y, 0.34), (0.12, 0.01, 0.028))
        add_box(bm, (-1.06, y, -0.16), (0.02, 0.01, 0.26))
        add_box(bm, (-0.9, y, -0.16), (0.02, 0.01, 0.26))
        add_box(bm, (-0.58, y, 0.28), (0.055, 0.01, 0.055))
        add_box(bm, (-0.54, y, 0.18), (0.016, 0.01, 0.12))
        add_box(bm, (-0.5, y, 0.13), (0.05, 0.008, 0.016))
    heron = mesh_of("bay_sign__heron", bm, heron_mat, grain=0.0, seed=100)
    bm = bmesh.new()
    ring_wall(bm, 0.07, 0.03, -0.58, -0.46, 10, ox=-0.95)
    ring_wall(bm, 0.11, 0.07, -0.46, -0.3, 10, ox=-0.95)
    add_box(bm, (-0.95, 0, -0.22), (0.025, 0.025, 0.08))
    bell = mesh_of("bay_sign__bell", bm, brass, grain=0.0, seed=100.2)
    bm = bmesh.new()
    add_box(bm, (0.58, 0, 0.2), (0.05, 0.16, 0.24))
    add_box(bm, (0.58, 0.05, 0.28), (0.02, 0.02, 0.02))
    add_box(bm, (0.58, -0.05, 0.12), (0.02, 0.02, 0.02))
    for i in range(16):
        t = i / 15
        ang = 0.15 + t * 1.25
        x = 0.42 - math.sin(ang) * 1.25
        z = 0.62 - (1.0 - math.cos(ang)) * 0.48
        add_box(bm, (x, 0, z), (0.16, 0.04, 0.07))
    bracket = mesh_of("bay_sign__iron", bm, iron, grain=0.02, seed=101)
    keep("bay_sign", [board, heron, bell, bracket], "architecture")

    if bpy.data.materials.get("bay_bottle_glass") is None:
        new_mat("bay_bottle_glass", (0.490, 0.871, 0.686), 0.12, 0.0, emit=0.0, alpha=0.72)
    turned_bottle("bay_bottle_tall", 0.045, 0.028, 0.014, 0.34)
    turned_bottle("bay_bottle_mid", 0.052, 0.032, 0.016, 0.26)
    turned_bottle("bay_bottle_short", 0.040, 0.024, 0.012, 0.20)


def bind_bay_atlas():
    """Shared grayscale atlas. Each material keeps the UVs authored on its mesh.

    The map is a set of seamless tiles. Tint stays the hue. Roughness and metal
    are the surface, not another copy of the grain. UVs are seated afterwards
    from the metre coordinates written in mesh_of().
    """
    import bpy

    size = 512
    img = bpy.data.images.new("bay_atlas", size, size, alpha=False)
    px = [1.0] * (size * size * 4)

    def put(x, y, value):
        i = (y * size + x) * 4
        value = min(1.0, max(0.0, value))
        px[i] = px[i + 1] = px[i + 2] = value
        px[i + 3] = 1.0

    def tile(u0, v0, u1, v1, fn):
        x0 = int(u0 * size)
        x1 = int(u1 * size)
        y0 = int(v0 * size)
        y1 = int(v1 * size)
        for y in range(y0, y1):
            t = (y - y0) / max(1, y1 - y0)
            for x in range(x0, x1):
                s = (x - x0) / max(1, x1 - x0)
                put(x, y, fn(s, t))

    tau = math.tau

    def hash2(ix, iy):
        n = (ix * 374761393 + iy * 668265263) & 0x7FFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0x7FFFFFFF
        return (n & 1023) / 1023.0

    def vnoise(s, t, freq):
        """Value noise that wraps `freq` times across the tile."""
        x = s * freq
        y = t * freq
        ix = int(math.floor(x))
        iy = int(math.floor(y))
        fx = x - ix
        fy = y - iy
        sx = fx * fx * (3.0 - 2.0 * fx)
        sy = fy * fy * (3.0 - 2.0 * fy)
        ix %= freq
        iy %= freq

        def h(a, b):
            return hash2(a % freq, b % freq)

        return (
            h(ix, iy) * (1.0 - sx) * (1.0 - sy)
            + h(ix + 1, iy) * sx * (1.0 - sy)
            + h(ix, iy + 1) * (1.0 - sx) * sy
            + h(ix + 1, iy + 1) * sx * sy
        )

    def oak(s, t):
        # Latewood is the last quarter of each ring. No sine.
        wander = 0.33 * (vnoise(s, t, 3) - 0.5)
        ring = t * 8.0 + wander
        frac = ring - math.floor(ring)
        base = 0.45 if frac >= 0.75 else 0.82
        pore = (vnoise(s, t, 18) - 0.5) * 0.10
        cell = 7
        cx = int(math.floor(s * cell))
        cy = int(math.floor(t * cell))
        fx = s * cell - cx
        fy = t * cell - cy
        ray = 0.0
        if hash2(cx, cy) > 0.78 and abs(fx - 0.5) < 0.08 and abs(fy - 0.5) < 0.22:
            ray = 0.07
        return min(1.0, max(0.0, base + pore + ray))

    def paint(s, t):
        # Limewash. Soft cloud, no stripes.
        mottling = vnoise(s, t, 4) - 0.5
        return 0.9 + 0.08 * mottling

    def cloth(s, t):
        warp = vnoise(s, t, 16) - 0.5
        weft = vnoise(t, s, 16) - 0.5
        return 0.78 + 0.08 * warp * weft + 0.05 * (vnoise(s, t, 8) - 0.5)

    course_edges = [0.0]
    course_i = 0
    while course_edges[-1] < 1.0 - 1e-6 and course_i < 24:
        course_edges.append(course_edges[-1] + 0.07 + 0.10 * hash2(course_i, 19))
        course_i += 1
    course_scale = course_edges[-1]
    course_edges = [edge / course_scale for edge in course_edges]

    def stone(s, t):
        # Variable rubble courses. Mortar is a dark line in the tile.
        cy = 0
        while cy < len(course_edges) - 2 and t >= course_edges[cy + 1]:
            cy += 1
        y0 = course_edges[cy]
        y1 = course_edges[cy + 1]
        fy = (t - y0) / max(1e-6, y1 - y0)
        first = 0.16 + 0.22 * hash2(cy + 3, 5)
        shift = first * 0.5 if cy % 2 else 0.0
        pos = -shift
        block = 0
        x0, x1 = pos, pos + first
        while block < 24 and x1 <= s:
            block += 1
            width = 0.16 + 0.22 * hash2(cy + 3, block + 5)
            x0 = x1
            x1 = x0 + width
        fx = (s - x0) / max(1e-6, x1 - x0)
        mortar = fy < 0.08 or fx < 0.06
        mott = (vnoise(s, t, 8) - 0.5) * 0.05
        if mortar:
            return 0.48 + mott
        face = 0.78 + 0.18 * hash2(block + 2, cy + 4)
        if (block + cy) % 7 == 0:
            face = 0.62 + 0.35 * (face - 0.62)
        return min(1.0, max(0.0, face + mott))

    def slate(s, t):
        # Two courses per tile so the joints stagger. Each course is half the tile.
        course = 0 if t < 0.5 else 1
        fy = (t * 2.0) - course
        shift = 0.5 if course else 0.0
        block = (s + shift) * 2.0
        fx = block - math.floor(block)
        if fy < 0.12:
            return 0.35 + 0.03 * (vnoise(s, t, 4) - 0.5)
        if fx < 0.045:
            return 0.40
        return 0.65 + 0.25 * hash2(int(math.floor(block)) + course * 7, course + 3)

    def metal(s, t):
        return 0.72 + 0.16 * vnoise(s, t, 12)

    tile(0.02, 0.02, 0.48, 0.48, oak)
    tile(0.52, 0.02, 0.98, 0.48, paint)
    tile(0.02, 0.52, 0.48, 0.73, stone)
    tile(0.52, 0.52, 0.74, 0.73, cloth)
    tile(0.78, 0.52, 0.98, 0.73, metal)
    tile(0.02, 0.77, 0.48, 0.98, paint)
    tile(0.52, 0.77, 0.74, 0.98, slate)
    tile(0.76, 0.77, 0.98, 0.98, cloth)
    img.pixels.foreach_set(px)
    img.pack()

    # OpenGL normal from the same height field. Grooves in the tile become the normal.
    normal_px = [0.5] * (size * size * 4)
    tiles = (
        (0.02, 0.02, 0.48, 0.48),
        (0.52, 0.02, 0.98, 0.48),
        (0.02, 0.52, 0.48, 0.73),
        (0.52, 0.52, 0.74, 0.73),
        (0.78, 0.52, 0.98, 0.73),
        (0.02, 0.77, 0.48, 0.98),
        (0.52, 0.77, 0.74, 0.98),
        (0.76, 0.77, 0.98, 0.98),
    )

    def height_at(x, y):
        return px[(y * size + x) * 4]

    strength = 2.4
    for u0, v0, u1, v1 in tiles:
        x0, x1 = int(u0 * size), int(u1 * size) - 1
        y0, y1 = int(v0 * size), int(v1 * size) - 1
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                xm = x - 1 if x > x0 else x
                xp = x + 1 if x < x1 else x
                ym = y - 1 if y > y0 else y
                yp = y + 1 if y < y1 else y
                dx = (height_at(xp, y) - height_at(xm, y)) * strength
                dy = (height_at(x, yp) - height_at(x, ym)) * strength
                nx, ny, nz = -dx, -dy, 1.0
                length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
                i = (y * size + x) * 4
                normal_px[i] = nx / length * 0.5 + 0.5
                normal_px[i + 1] = ny / length * 0.5 + 0.5
                normal_px[i + 2] = nz / length * 0.5 + 0.5
                normal_px[i + 3] = 1.0
    normal_img = bpy.data.images.new("bay_normal", size, size, alpha=False)
    normal_img.colorspace_settings.name = "Non-Color"
    normal_img.pixels.foreach_set(normal_px)
    normal_img.pack()

    # (rect, along-metres, across-metres, roughness, metal)
    # Wood grain repeats slowly along the board and every few centimetres across it.
    wood = ((0.02, 0.02, 0.48, 0.48), 0.8, 0.12, 0.58, 0.0)
    painted = ((0.52, 0.02, 0.98, 0.48), 0.55, 0.55, 0.4, 0.02)
    wool = ((0.52, 0.52, 0.74, 0.73), 0.12, 0.12, 0.9, 0.0)
    weave = ((0.76, 0.77, 0.98, 0.98), 0.1, 0.1, 0.86, 0.0)
    rock = ((0.02, 0.52, 0.48, 0.73), 1.1, 1.0, 0.86, 0.0)
    iron = ((0.78, 0.52, 0.98, 0.73), 0.06, 0.06, 0.38, 0.84)
    clay = ((0.02, 0.77, 0.48, 0.98), 0.18, 0.18, 0.62, 0.0)
    specs = {
        "bay_oak": wood,
        "bay_oak_dark": ((0.02, 0.02, 0.48, 0.48), 0.8, 0.12, 0.64, 0.0),
        "bay_timber": ((0.02, 0.02, 0.48, 0.48), 0.8, 0.12, 0.68, 0.0),
        "bay_pale": wood,
        "bay_leaf": wood,
        "bay_crumb": wood,
        "bay_lime": ((0.52, 0.02, 0.98, 0.48), 2.6, 2.6, 0.84, 0.0),
        "bay_slate": ((0.52, 0.77, 0.74, 0.98), 0.55, 0.44, 0.78, 0.0),
        "bay_heron": painted,
        "bay_oxblood": painted,
        "bay_dye": painted,
        "bay_paper": painted,
        "bay_wool": wool,
        "bay_cushion": ((0.52, 0.52, 0.74, 0.73), 0.16, 0.16, 0.92, 0.0),
        "bay_teal": weave,
        "bay_cloth": weave,
        "bay_linen": weave,
        "bay_linen_warm": weave,
        "bay_wet": ((0.52, 0.77, 0.98, 0.98), 0.2, 0.2, 0.28, 0.0),
        "bay_stone": rock,
        "bay_stone_dark": rock,
        "bay_soot": ((0.02, 0.52, 0.48, 0.73), 0.2, 0.2, 0.9, 0.0),
        "bay_iron": iron,
        "bay_pewter": ((0.78, 0.52, 0.98, 0.73), 0.05, 0.05, 0.32, 0.78),
        "bay_brass": ((0.78, 0.52, 0.98, 0.73), 0.05, 0.05, 0.26, 0.9),
        "bay_clay": clay,
        "bay_glaze": ((0.02, 0.77, 0.48, 0.98), 0.16, 0.16, 0.34, 0.04),
    }
    skip = {"bay_glass", "bay_ember", "bay_flame", "bay_spill", "bay_pit"}

    for mat in bpy.data.materials:
        if mat.name in skip or mat.name.startswith("coll_"):
            continue
        spec = specs.get(mat.name)
        if spec is None or mat.node_tree is None:
            continue
        rect, tile_u, tile_v, rough, metal = spec
        tree = mat.node_tree
        bsdf = next((n for n in tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf is None:
            continue
        tint = next((n for n in tree.nodes if n.type == "RGB"), None)
        if tint is None:
            continue
        for link in list(tree.links):
            if link.to_node == bsdf and link.to_socket.name == "Base Color":
                tree.links.remove(link)
        # Constant tint × grain. The glTF exporter keeps the RGB node as
        # baseColorFactor and the image as the texture. A vertex-color mix
        # in front of the texture exports as white.
        tex = tree.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.interpolation = "Linear"
        mix = tree.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        tree.links.new(tex.outputs["Color"], mix.inputs[6])
        tree.links.new(tint.outputs[0], mix.inputs[7])
        tree.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        normal_tex = tree.nodes.new("ShaderNodeTexImage")
        normal_tex.image = normal_img
        normal_tex.interpolation = "Linear"
        normal_node = tree.nodes.new("ShaderNodeNormalMap")
        normal_node.inputs["Strength"].default_value = 0.85
        tree.links.new(normal_tex.outputs["Color"], normal_node.inputs["Color"])
        tree.links.new(normal_node.outputs["Normal"], bsdf.inputs["Normal"])
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
        mat["bay_uv"] = rect
        mat["bay_tile"] = (tile_u, tile_v)


def seat_authored_uvs():
    """Fold metre UVs into that material's atlas tile. Faces shorter than a tile do not wrap."""
    import bpy

    for obj in bpy.data.objects:
        if obj.type != "MESH" or not obj.data.materials:
            continue
        me = obj.data
        if not me.get("metres") or not me.uv_layers:
            continue
        mat = obj.data.materials[0]
        rect = mat.get("bay_uv") if mat else None
        tile = mat.get("bay_tile") if mat else None
        if not rect or not tile:
            continue
        uv = me.uv_layers[0]
        u0, v0, u1, v1 = rect
        tile_u, tile_v = tile
        du = u1 - u0
        dv = v1 - v0
        for poly in me.polygons:
            for li in poly.loop_indices:
                # Stay inside the tile. The tiles repeat on an integer cycle, so a wrap is not a seam.
                fu = (uv.data[li].uv[0] / tile_u) % 1.0
                fv = (uv.data[li].uv[1] / tile_v) % 1.0
                uv.data[li].uv = (u0 + fu * du, v0 + fv * dv)
        me["metres"] = 0
