"""Measured shell of the Bellhollow inn, in one Blender scene.

Coordinates match src/data/valley.ts. Blender X is game X, Blender Y is game Z,
Blender Z is height. The bedroom wall and the kitchen return are the corrected
junctions: each ends on a solid pier, not in a window opening.

  blender --background --python tools/bay_shell.py
"""

import os

import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT = os.path.join(ROOT, "tools", "sources", "bellhollow-inn-shell.blend")
RENDERS = os.path.join(ROOT, "docs", "bellhollow", "inn", "shell")

# Recorded from valley.ts. Ground is the terrace at the inn's centre.
X0, Z0, X1, Z1 = 8.0, 6.0, 22.0, 20.0
GROUND = 2.35
STOREY = 3.125
THICK = 0.406
LOFT = GROUND + STOREY
WALL_TOP = GROUND + STOREY * 2
WEST = X0 + THICK
EAST = X1 - THICK
NORTH = Z0 + THICK
SOUTH = Z1 - THICK
# South windows x 11–13 and 17–19. The pier between them is the bedroom wall.
PIER_X = 15.0
GALLERY_Z = 13.42
KITCHEN_Z = 9.02
KITCHEN_RETURN = 16.62
STAIR = (18.68, 6.92, 21.08, 10.66)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color):
    slot = bpy.data.materials.new(name)
    slot.use_nodes = True
    bsdf = next(node for node in slot.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = 0.8
    return slot


def cube(name, x0, y0, z0, x1, y1, z1, material):
    """x, y are game x, z. z here is height."""
    bpy.ops.mesh.primitive_cube_add(location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = ((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def hole(host, x0, y0, z0, x1, y1, z1):
    cutter = cube("_cut", x0, y0, z0, x1, y1, z1, host.data.materials[0])
    modifier = host.modifiers.new("Hole", "BOOLEAN")
    modifier.operation = "DIFFERENCE"
    modifier.object = cutter
    modifier.solver = "FLOAT"
    bpy.context.view_layer.objects.active = host
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def note(name, location):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.25
    empty.location = location
    bpy.context.scene.collection.objects.link(empty)


def build():
    reset()
    plaster = mat("plaster", (0.62, 0.54, 0.44))
    timber = mat("timber", (0.38, 0.24, 0.13))
    stone = mat("stone", (0.45, 0.43, 0.40))
    slate = mat("slate", (0.22, 0.24, 0.27))
    opening = mat("opening", (0.08, 0.07, 0.06))

    foundation = cube("foundation", X0 - 0.15, Z0 - 0.15, GROUND - 0.55, X1 + 0.15, Z1 + 0.15, GROUND + 0.08, stone)

    west_wall = cube("wall-west", X0, Z0, GROUND, X0 + THICK, Z1, WALL_TOP, plaster)
    east_wall = cube("wall-east", X1 - THICK, Z0, GROUND, X1, Z1, WALL_TOP, plaster)
    north_wall = cube("wall-north", X0, Z0, GROUND, X1, Z0 + THICK, WALL_TOP, plaster)
    south_wall = cube("wall-south", X0, Z1 - THICK, GROUND, X1, Z1, WALL_TOP, plaster)

    def window_holes(wall, axis):
        """Two storeys. axis 'x' cuts a south/north wall, 'z' cuts an east/west wall."""
        centers = (12, 18) if axis == "x" else (8, 17)
        for floor in (0, 1):
            sill = GROUND + floor * STOREY + 1.05
            head = GROUND + floor * STOREY + 2.55
            for at in centers:
                if axis == "x":
                    hole(wall, at - 0.62, Z0 - 0.2, sill, at + 0.62, Z1 + 0.2, head)
                else:
                    hole(wall, X0 - 0.2, at - 0.62, sill, X1 + 0.2, at + 0.62, head)

    window_holes(west_wall, "z")
    window_holes(north_wall, "x")
    window_holes(south_wall, "x")
    # Doors, west and east, centred at z=13. No upstairs door.
    hole(west_wall, X0 - 0.2, 12.0, GROUND, X0 + THICK + 0.2, 14.0, GROUND + 2.2)
    hole(east_wall, X1 - THICK - 0.2, 12.0, GROUND, X1 + 0.2, 14.0, GROUND + 2.2)
    # The strike is the ground-floor east bay at z=15, not a second window.
    hole(east_wall, X1 - THICK - 0.2, 14.35, GROUND + 1.0, X1 + 0.2, 15.65, GROUND + 1.85)

    cube("floor-ground", WEST, NORTH, GROUND, EAST, SOUTH, GROUND + 0.06, timber)
    loft = cube("floor-loft", WEST, NORTH, LOFT, EAST, SOUTH, LOFT + 0.08, timber)
    sx0, sz0, sx1, sz1 = STAIR
    hole(loft, sx0, sz0, LOFT - 0.05, sx1, sz1, LOFT + 0.2)

    # Gallery closes the bedrooms. It meets the west and east walls, and the doors are openings.
    cube("partition-gallery-west", WEST, GALLERY_Z - THICK / 2, LOFT, 10.55, GALLERY_Z + THICK / 2, WALL_TOP, plaster)
    cube("partition-gallery-mid", 11.73, GALLERY_Z - THICK / 2, LOFT, 16.52, GALLERY_Z + THICK / 2, WALL_TOP, plaster)
    cube("partition-gallery-east", 17.7, GALLERY_Z - THICK / 2, LOFT, EAST, GALLERY_Z + THICK / 2, WALL_TOP, plaster)
    # Bedroom wall. Centre x=15, from the gallery to the south pier. It does not enter either window.
    cube("partition-bedrooms", PIER_X - THICK / 2, GALLERY_Z + 0.2, LOFT, PIER_X + THICK / 2, SOUTH, WALL_TOP, plaster)
    cube("junction-flue", PIER_X - 0.18, SOUTH - 0.28, LOFT, PIER_X + 0.18, SOUTH, WALL_TOP, stone)

    # Kitchen. The return meets the north pier, clear of the window at x=18.
    cube("partition-kitchen", WEST, KITCHEN_Z - THICK / 2, GROUND, 13.05, KITCHEN_Z + THICK / 2, LOFT, plaster)
    cube("partition-kitchen-hatch", 13.97, KITCHEN_Z - THICK / 2, GROUND, 15.12, KITCHEN_Z + THICK / 2, LOFT, plaster)
    cube("partition-kitchen-doorhead", 15.12, KITCHEN_Z - THICK / 2, GROUND + 2.15, 16.28, KITCHEN_Z + THICK / 2, LOFT, plaster)
    cube("partition-kitchen-east", 16.28, KITCHEN_Z - THICK / 2, GROUND, KITCHEN_RETURN, KITCHEN_Z + THICK / 2, LOFT, plaster)
    cube(
        "partition-kitchen-return",
        KITCHEN_RETURN - THICK / 2,
        NORTH,
        GROUND,
        KITCHEN_RETURN + THICK / 2,
        KITCHEN_Z,
        LOFT,
        plaster,
    )

    # Dogleg shown as the two flights and the landing, so the well is not an empty hole.
    cube("stair-lower", sx0, sz0, GROUND, sx0 + 1.2, sz1, GROUND + 0.2, timber)
    cube("stair-landing", sx0, sz1 - 1.22, GROUND + STOREY * 0.5, sx1, sz1, GROUND + STOREY * 0.5 + 0.08, timber)
    cube("stair-upper", sx0 + 1.2, sz0, GROUND + STOREY * 0.5, sx1, sz1, GROUND + STOREY * 0.5 + 0.2, timber)

    # Two slopes along the long axis. The ridge is the line the gable and the chimney share.
    def slope(name, ridge_z, eave_x, eave_z):
        mesh = bpy.data.meshes.new(name)
        y0, y1 = Z0 - 0.35, Z1 + 0.45
        verts = [
            (15.0, y0, ridge_z),
            (15.0, y1, ridge_z),
            (eave_x, y1, eave_z),
            (eave_x, y0, eave_z),
        ]
        mesh.from_pydata(verts, [], [(0, 1, 2, 3), (3, 2, 1, 0)])
        mesh.update()
        ob = bpy.data.objects.new(name, mesh)
        ob.data.materials.append(slate)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    slope("roof-west", 10.55, 6.7, 8.35)
    slope("roof-east", 10.35, 23.1, 8.45)
    cube("gable-projection", 6.85, 11.15, GROUND + 2.35, 8.2, 14.85, 9.45, timber)
    cube("chimney", 14.75, 19.9, WALL_TOP + 0.15, 15.6, 20.55, 11.5, stone)

    # The numbers live in the scene, not only in this script.
    note(f"FOOTPRINT x {X0:.0f} to {X1:.0f}, z {Z0:.0f} to {Z1:.0f}, wall {THICK:.3f}", (15, 13, GROUND))
    note(f"FLOORS ground {GROUND:.2f}, loft {LOFT:.3f}, wall top {WALL_TOP:.2f}, storey {STOREY:.3f}", (15, 13, LOFT))
    note("DOORS west and east centred z 13, opening z 12 to 14, head +2.2", (8, 13, 3.4))
    note("WINDOWS west z 8 and 17; south and north x 12 and 18; each bay spans 2, clear about 1.24", (12, 20, 4.5))
    note(f"STAIR well x {sx0:.2f} to {sx1:.2f}, z {sz0:.2f} to {sz1:.2f}", (sx0, sz0, LOFT))
    note(f"GALLERY z {GALLERY_Z:.2f} from x {WEST:.3f} to {EAST:.3f}, doors x 10.55-11.73 and 16.52-17.70", (14, GALLERY_Z, LOFT + 1))
    note(
        f"BEDROOM PARTITION x {PIER_X:.0f} from z {GALLERY_Z + 0.2:.2f} to south face {SOUTH:.3f}. "
        "Previously x 14.9 ending z 19.45, short of the pier. Windows stay at x 11-13 and 17-19.",
        (PIER_X, 16.5, LOFT + 1.4),
    )
    note(
        f"KITCHEN RETURN x {KITCHEN_RETURN:.2f} from z {NORTH:.3f} to {KITCHEN_Z:.2f}. "
        "Previously x 17.22, which entered the north window at x 17-19.",
        (KITCHEN_RETURN, 7.6, 3.2),
    )
    bpy.context.scene["record"] = (
        "Bellhollow inn shell. X game-x, Y game-z, Z height. "
        "Bedroom partition and kitchen return terminate on piers."
    )
def look(camera, target):
    direction = target - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def shoot(name, location, target, scale):
    cam_data = bpy.data.cameras.new(name)
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = scale
    cam = bpy.data.objects.new(name, cam_data)
    cam.location = location
    bpy.context.scene.collection.objects.link(cam)
    look(cam, target)
    scene = bpy.context.scene
    scene.camera = cam
    scene.render.filepath = os.path.join(RENDERS, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("rendered", scene.render.filepath)


def main():
    build()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    os.makedirs(RENDERS, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    world = bpy.data.worlds.new("paper")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.72, 0.66, 0.56, 1)
        bg.inputs["Strength"].default_value = 0.85
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 3.2
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = (0.9, 0.2, 0.6)
    bpy.context.scene.collection.objects.link(sun)
    centre = __import__("mathutils").Vector((15, 13, 6.2))
    def show(names, visible):
        for name in names:
            obj = bpy.data.objects.get(name)
            if obj:
                obj.hide_render = not visible

    show(["wall-east"], False)
    shoot("front", __import__("mathutils").Vector((-2, 13, 6.4)), centre, 20)
    show(["wall-east"], True)
    show(["wall-west"], False)
    shoot("rear", __import__("mathutils").Vector((34, 13, 6.4)), centre, 20)
    show(["wall-west"], True)
    show(["wall-north"], False)
    shoot("side", __import__("mathutils").Vector((15, 36, 6.6)), centre, 22)
    show(["wall-north"], True)
    # South wall hidden so the cutaway shows the partitions, the stair and the pier.
    south = bpy.data.objects["wall-south"]
    south.hide_render = True
    shoot("cutaway", __import__("mathutils").Vector((15, 34, 8.2)), __import__("mathutils").Vector((15, 12, 5.5)), 20)
    south.hide_render = False
    bpy.ops.wm.save_as_mainfile(filepath=OUT)
    print("saved", OUT)


if __name__ == "__main__":
    main()
