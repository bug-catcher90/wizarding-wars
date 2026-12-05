import json
from pathlib import Path

import bpy

bpy.ops.wm.open_mainfile(filepath="/agent/wizarding-wars/character/blender/wizard.blend")
bpy.context.view_layer.update()

out = {"meshes": [], "actions": [], "bones": []}
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
out["armature"] = arm.name
out["bones"] = [b.name for b in arm.data.bones]
for obj in bpy.data.objects:
    if obj.type != "MESH":
        continue
    bpy.context.view_layer.update()
    xs, ys, zs = [], [], []
    mw = obj.matrix_world
    for v in obj.data.vertices:
        w = mw @ v.co
        xs.append(w.x)
        ys.append(w.y)
        zs.append(w.z)
    out["meshes"].append({
        "name": obj.name,
        "data": obj.data.name,
        "verts": len(obj.data.vertices),
        "vgroups": len(obj.vertex_groups),
        "parent": obj.parent.name if obj.parent else None,
        "parent_type": obj.parent_type,
        "parent_bone": obj.parent_bone,
        "loc": [round(x, 4) for x in obj.location],
        "scale": [round(x, 4) for x in obj.scale],
        "world": {
            "min": [round(min(xs), 3), round(min(ys), 3), round(min(zs), 3)],
            "max": [round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)],
            "size": [round(max(xs) - min(xs), 3), round(max(ys) - min(ys), 3), round(max(zs) - min(zs), 3)],
        },
    })
for a in bpy.data.actions:
    out["actions"].append({
        "name": a.name,
        "fcurves": len(a.fcurves),
        "frames": [round(a.frame_range[0], 2), round(a.frame_range[1], 2)],
        "bones": len({c.data_path.split('"')[1] for c in a.fcurves if 'pose.bones[' in c.data_path}),
    })
print(json.dumps(out, indent=2))
