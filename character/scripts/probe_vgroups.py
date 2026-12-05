import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="/agent/wizarding-wars/public/models/clothes/robe.glb")
mesh = next(o for o in bpy.data.objects if o.type == "MESH" and o.vertex_groups)
print("ROBE GROUPS")
for g in mesh.vertex_groups:
    print(" ", g.name)
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
print("ROBE BONES")
for b in arm.data.bones:
    print(" ", b.name, "parent", b.parent.name if b.parent else "-")
