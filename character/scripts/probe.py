"""Print armature / mesh info for the source GLBs."""
import json
from pathlib import Path

import bpy

ROOT = Path("/agent/wizarding-wars")
FILES = [
    ROOT / "public/models/human/body.glb",
    ROOT / "public/models/human/hair.glb",
    ROOT / "public/models/clothes/shirt.glb",
    ROOT / "public/models/clothes/trousers.glb",
    ROOT / "public/models/clothes/shoes.glb",
    ROOT / "public/models/clothes/robe.glb",
    ROOT / "public/models/mixamo/anims/Neutral_Idle.glb",
    ROOT / "public/models/mixamo/anims/Jump.glb",
    ROOT / "public/models/mixamo/anims/Crouch_Idle.glb",
    ROOT / "public/models/mixamo/anims/Dive_Roll.glb",
    ROOT / "public/models/mixamo/anims/Walking.glb",
    ROOT / "public/models/mixamo/anims/Crouch_Walking.glb",
    ROOT / "public/models/mixamo/anims/Slow_Run.glb",
]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def dump_file(path: Path):
    reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    out = {"file": path.name, "objects": [], "armatures": [], "actions": []}
    for obj in bpy.data.objects:
        rec = {
            "name": obj.name,
            "type": obj.type,
            "verts": len(obj.data.vertices) if obj.type == "MESH" else 0,
            "vgroup_n": len(obj.vertex_groups) if obj.type == "MESH" else 0,
            "vgroups_head": [g.name for g in obj.vertex_groups][:6] if obj.type == "MESH" else [],
            "parent": obj.parent.name if obj.parent else None,
            "mods": [m.type for m in obj.modifiers],
        }
        out["objects"].append(rec)
        if obj.type == "ARMATURE":
            names = [b.name for b in obj.data.bones]
            hips = obj.data.bones.get("mixamorigHips") or obj.data.bones.get("mixamorig:Hips")
            head = None
            if hips:
                h = hips.head_local
                head = [round(h.x, 3), round(h.y, 3), round(h.z, 3)]
            out["armatures"].append({"name": obj.name, "n": len(names), "sample": names[:8], "hips": head})
    for a in bpy.data.actions:
        out["actions"].append({"name": a.name, "fcurves": len(a.fcurves), "frames": [round(a.frame_range[0], 2), round(a.frame_range[1], 2)]})
    print(json.dumps(out))


for f in FILES:
    dump_file(f)
