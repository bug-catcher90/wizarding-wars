import json
from pathlib import Path
import bpy

path = "/agent/wizarding-wars/public/models/mixamo/anims/Neutral_Idle.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
print("OBJECTS")
for obj in bpy.data.objects:
    print(f"  {obj.type:10} {obj.name:40} parent={obj.parent.name if obj.parent else '-'}")
print("ACTIONS sample")
a = bpy.data.actions[0]
print(" first action", a.name, "fcurves", len(a.fcurves))
for fc in a.fcurves[:6]:
    print("  path", fc.data_path, "idx", fc.array_index, "keys", len(fc.keyframe_points))
print("NLA")
for obj in bpy.data.objects:
    if obj.animation_data:
        print("  anim", obj.name, "action", obj.animation_data.action.name if obj.animation_data.action else None, "nla", len(obj.animation_data.nla_tracks))
