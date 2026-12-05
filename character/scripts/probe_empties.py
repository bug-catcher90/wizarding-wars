import json
from pathlib import Path

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="/agent/wizarding-wars/public/models/mixamo/anims/Neutral_Idle.glb")
rows = []
for o in bpy.data.objects:
    act = o.animation_data.action if o.animation_data else None
    rows.append({
        "name": o.name,
        "type": o.type,
        "parent": o.parent.name if o.parent else None,
        "loc": [round(x, 4) for x in o.location],
        "rotmode": o.rotation_mode,
        "quat": [round(x, 4) for x in o.rotation_quaternion],
        "action": act.name if act else None,
        "fcurves": len(act.fcurves) if act else 0,
    })
print(json.dumps(rows, indent=2))
