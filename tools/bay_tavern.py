"""Close-range inn pieces for the tavern front. Loaded by tools/bay_kit.py.

Original Bellhollow joinery. Blender Z is up. The public face is Blender -Y,
which becomes Three +Z, so a yaw of 0 presents that face toward the room
from a north wall.
"""

import math

import bmesh
import bpy


def _panel_run(bm, x0, x1, z0, z1, y, door_w, door_h, pull=True):
    """Closed doors between x0 and x1. Negative y is the public face."""
    span = x1 - x0
    n = max(1, int(round(span / 1.15)))
    step = span / n
    for i in range(n):
        cx = x0 + step * (i + 0.5)
        add_box(bm, (cx, y, z0 + door_h * 0.5), (step - 0.06, 0.028, door_h))
        if pull:
            add_box(bm, (cx + step * 0.28, y - 0.02, z0 + door_h * 0.55), (0.02, 0.02, 0.12))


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
    _panel_run(bm, -1.9, -0.8, 0.14, 1.0, -0.09, 0.86, 0.78)
    _panel_run(bm, -0.64, 0.54, 0.14, 1.0, -0.09, 0.9, 0.78)
    _panel_run(bm, 0.7, 1.9, 0.14, 1.0, -0.09, 0.9, 0.78)
    panels = mesh_of("bay_backbar__panel", bm, timber, grain=0.08, seed=81)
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
    for i in range(8):
        t = i / 7
        ang = 0.15 + t * 1.25
        x = 0.42 - math.sin(ang) * 1.25
        z = 0.62 - (1.0 - math.cos(ang)) * 0.48
        add_box(bm, (x, 0, z), (0.09, 0.038, 0.04))
    bracket = mesh_of("bay_sign__iron", bm, iron, grain=0.02, seed=101)
    keep("bay_sign", [board, heron, bell, bracket], "architecture")


def bind_bay_atlas():
    """Grayscale grain atlas. Material tint keeps the hue; the map supplies the break-up."""
    import bpy

    size = 256
    img = bpy.data.images.new("bay_atlas", size, size, alpha=False)
    px = [0.0] * (size * size * 4)

    def put(x, y, value):
        i = (y * size + x) * 4
        px[i] = px[i + 1] = px[i + 2] = value
        px[i + 3] = 1.0

    for y in range(size):
        for x in range(size):
            u = x / size
            v = y / size
            if v < 0.5 and u < 0.5:
                # Oak grain. Dark streaks so the multiply survives at medium settings.
                wave = 0.5 + 0.5 * math.sin(u * 160.0 + math.sin(v * 70.0) * 3.0)
                streak = 0.42 if int(v * 110) % 6 == 0 else 1.0
                put(x, y, min(1.0, (0.62 + 0.38 * wave) * streak))
            elif v < 0.5:
                mottled = 0.86 + 0.14 * math.sin(u * 34.0) * math.sin(v * 28.0)
                put(x, y, mottled)
            elif u < 0.5 and v < 0.75:
                block = 0.72 + 0.22 * (1.0 if (int(u * 8) + int(v * 6)) % 2 == 0 else 0.0)
                put(x, y, block)
            elif v < 0.75:
                scratch = 0.62 + 0.38 * math.sin(u * 150.0 + v * 18.0)
                put(x, y, scratch)
            else:
                weave = 0.78 + 0.2 * math.sin(u * 90.0) * math.sin(v * 90.0)
                put(x, y, weave)
    img.pixels.foreach_set(px)
    img.pack()

    rects = {
        "bay_oak": (0.02, 0.02, 0.48, 0.48),
        "bay_oak_dark": (0.02, 0.02, 0.48, 0.48),
        "bay_timber": (0.02, 0.02, 0.48, 0.48),
        "bay_pale": (0.02, 0.02, 0.48, 0.48),
        "bay_lime": (0.52, 0.02, 0.98, 0.48),
        "bay_heron": (0.52, 0.02, 0.98, 0.48),
        "bay_oxblood": (0.52, 0.02, 0.98, 0.48),
        "bay_dye": (0.52, 0.02, 0.98, 0.48),
        "bay_wool": (0.52, 0.52, 0.98, 0.73),
        "bay_cushion": (0.52, 0.52, 0.98, 0.73),
        "bay_teal": (0.02, 0.77, 0.98, 0.98),
        "bay_cloth": (0.02, 0.77, 0.98, 0.98),
        "bay_linen": (0.02, 0.77, 0.98, 0.98),
        "bay_linen_warm": (0.02, 0.77, 0.98, 0.98),
        "bay_wet": (0.02, 0.77, 0.98, 0.98),
        "bay_stone": (0.02, 0.52, 0.48, 0.73),
        "bay_stone_dark": (0.02, 0.52, 0.48, 0.73),
        "bay_iron": (0.52, 0.52, 0.73, 0.73),
        "bay_pewter": (0.52, 0.52, 0.73, 0.73),
        "bay_brass": (0.52, 0.52, 0.73, 0.73),
        "bay_clay": (0.02, 0.77, 0.48, 0.98),
        "bay_glaze": (0.02, 0.77, 0.48, 0.98),
        "bay_crumb": (0.02, 0.02, 0.48, 0.48),
        "bay_paper": (0.52, 0.02, 0.98, 0.48),
        "bay_soot": (0.02, 0.52, 0.48, 0.73),
    }
    skip = {"bay_glass", "bay_ember", "bay_flame", "bay_spill", "bay_pit"}

    for mat in bpy.data.materials:
        if mat.name in skip or mat.name.startswith("coll_"):
            continue
        rect = rects.get(mat.name)
        if rect is None or mat.node_tree is None:
            continue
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
        mat["bay_uv"] = rect

    for obj in bpy.data.objects:
        if obj.type != "MESH" or not obj.data.materials:
            continue
        mat = obj.data.materials[0]
        rect = mat.get("bay_uv") if mat else None
        if not rect:
            continue
        me = obj.data
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        uv = me.uv_layers.new(name="UVMap")
        u0, v0, u1, v1 = rect
        for poly in me.polygons:
            n = poly.normal
            ax = 0
            if abs(n.y) > abs(n.x) and abs(n.y) >= abs(n.z):
                ax = 1
            elif abs(n.z) > abs(n.x) and abs(n.z) > abs(n.y):
                ax = 2
            axes = [i for i in (0, 1, 2) if i != ax]
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                uu = (co[axes[0]] * 1.7 + 3.0) % 1.0
                vv = (co[axes[1]] * 1.7 + 3.0) % 1.0
                uv.data[li].uv = (u0 + uu * (u1 - u0) * 0.92, v0 + vv * (v1 - v0) * 0.92)
