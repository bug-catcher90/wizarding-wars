#!/usr/bin/env python3
"""Assemble the canonical Mixamo-rigged wizard and export one GLB."""
from __future__ import annotations

import json
import sys
from copy import deepcopy
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (  # noqa: E402
    BLEND,
    CLIPS_JSON,
    FPS,
    GLB,
    MIXAMO_CLIPS,
    OUT_DIR,
    PUBLIC,
    ROOT,
    UE_TO_MIXAMO,
    UPPER_BONES,
)

ARM_NAME = "WizardArmature"
BODY_PATH = PUBLIC / "human" / "body.glb"
HAIR_PATH = PUBLIC / "human" / "hair.glb"
BROW_PATH = PUBLIC / "human" / "eyebrows.glb"
CLOTHES = {
    "Tunic": PUBLIC / "clothes" / "shirt.glb",
    "Trousers": PUBLIC / "clothes" / "trousers.glb",
    "Boots": PUBLIC / "clothes" / "shoes.glb",
    "Robe": PUBLIC / "clothes" / "robe.glb",
}

ARM_BONE_NAMES = [
    "mixamorig:LeftShoulder",
    "mixamorig:LeftArm",
    "mixamorig:LeftForeArm",
    "mixamorig:LeftHand",
    "mixamorig:RightShoulder",
    "mixamorig:RightArm",
    "mixamorig:RightForeArm",
    "mixamorig:RightHand",
]
FINGER_SIDES = ("Left", "Right")
FINGER_PARTS = (
    "HandThumb",
    "HandIndex",
    "HandMiddle",
    "HandRing",
    "HandPinky",
)

SPELLS = {
    "spell1": {
        "frames": 38,
        "release": 0.42,
        "ready": 1.0,
        "scale": 1.0,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.22, (0.03, 0.10, 0.04), (0.08, 0.22, -0.10), (-0.02, 0, 0.02), (0.12, 0.16, -0.18)),
            (0.42, (0.00, -0.08, -0.12), (-0.06, -0.20, 0.10), (-0.05, 0, -0.02), (0.20, -0.16, 0.18)),
            (0.64, (0.00, -0.04, -0.08), (-0.03, -0.10, 0.05), (-0.03, 0, -0.01), (0.10, -0.06, 0.08)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
    "spell2": {
        "frames": 38,
        "release": 0.46,
        "ready": 1.0,
        "scale": 1.0,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.24, (0.02, -0.04, -0.10), (0.04, -0.10, 0.14), (-0.04, 0, -0.02), (0.12, -0.06, 0.10)),
            (0.46, (0.04, 0.10, 0.05), (0.10, 0.20, -0.16), (-0.02, 0, 0.02), (0.04, 0.18, -0.16)),
            (0.66, (0.02, 0.05, 0.02), (0.05, 0.10, -0.08), (-0.01, 0, 0.01), (0.03, 0.08, -0.08)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
    "spell3": {
        "frames": 32,
        "release": 0.40,
        "ready": 1.0,
        "scale": 1.0,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.22, (0.02, 0.02, -0.12), (0.03, 0.04, 0.12), (-0.04, 0, -0.02), (0.14, 0.04, 0.08)),
            (0.40, (0.02, 0.02, -0.14), (0.02, 0.03, 0.14), (-0.05, 0, -0.03), (0.20, -0.10, 0.14)),
            (0.60, (0.02, 0.02, -0.10), (0.02, 0.02, 0.08), (-0.03, 0, -0.02), (0.10, -0.04, 0.08)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
    "levioso": {
        "frames": 54,
        "release": 0.58,
        "ready": 1.0,
        "scale": 1.0,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.16, (0.04, 0.06, 0.05), (0.08, 0.10, -0.10), (-0.02, 0, 0.02), (0.08, 0.14, -0.12)),
            (0.42, (0.02, 0.06, -0.14), (0.03, 0.12, -0.04), (-0.06, 0, -0.02), (0.08, 0.08, -0.04)),
            (0.58, (0.00, 0.04, -0.10), (-0.04, 0.08, 0.05), (-0.05, 0, -0.02), (0.16, -0.10, 0.12)),
            (0.78, (0.00, 0.03, -0.10), (-0.02, 0.05, 0.02), (-0.04, 0, -0.02), (0.08, -0.04, 0.06)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
    "descendo": {
        "frames": 44,
        "release": 0.56,
        "ready": 1.0,
        "scale": 1.0,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.30, (0.02, 0.05, -0.14), (0.03, 0.08, -0.04), (-0.06, 0, -0.02), (0.08, 0.06, -0.06)),
            (0.42, (0.02, 0.05, -0.16), (0.02, 0.06, 0.02), (-0.07, 0, -0.03), (0.10, 0.04, -0.04)),
            (0.56, (0.05, -0.05, 0.08), (0.10, -0.10, 0.10), (0.02, 0, 0.02), (0.16, -0.16, 0.12)),
            (0.74, (0.02, -0.02, 0.03), (0.05, -0.05, 0.05), (0.01, 0, 0.01), (0.06, -0.06, 0.06)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
}


def log(msg: str) -> None:
    print(f"[wizard] {msg}", flush=True)


def scene():
    return bpy.context.scene


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scn = scene()
    scn.render.fps = FPS
    scn.render.fps_base = 1.0
    scn.frame_start = 0
    scn.frame_current = 0


def import_glb(path: Path) -> list:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return [o for o in bpy.data.objects if o not in before]


def norm_name(name: str) -> str:
    return name.replace("mixamorig:", "").replace("mixamorig", "").replace(":", "")


def find_armature(objects=None):
    pool = objects if objects is not None else bpy.data.objects
    for o in pool:
        if o.type == "ARMATURE":
            return o
    return None


def meshes_of(objects) -> list:
    return [o for o in objects if o.type == "MESH"]


def select_only(obj) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def parent_first_pose_bones(arm) -> list:
    ordered = []

    def walk(pb):
        ordered.append(pb)
        for child in pb.children:
            walk(child)

    for pb in arm.pose.bones:
        if pb.parent is None:
            walk(pb)
    return ordered


def add_axis(pb, axis, radians: float) -> None:
    if abs(radians) < 1e-8:
        return
    extra = Quaternion(Vector(axis), radians)
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = pb.rotation_quaternion @ extra


def pose_wand_ready(arm, k: float = 1.0) -> None:
    s = max(0.2, k)
    bones = arm.pose.bones
    if "mixamorig:RightShoulder" in bones:
        add_axis(bones["mixamorig:RightShoulder"], (1, 0, 0), -0.03 * s)
    if "mixamorig:RightArm" in bones:
        add_axis(bones["mixamorig:RightArm"], (0, 0, 1), -0.10 * s)
        add_axis(bones["mixamorig:RightArm"], (0, 1, 0), 0.04 * s)
    if "mixamorig:RightForeArm" in bones:
        add_axis(bones["mixamorig:RightForeArm"], (0, 0, 1), -0.18 * s)
        add_axis(bones["mixamorig:RightForeArm"], (0, 1, 0), -0.42 * s)
    if "mixamorig:RightHand" in bones:
        add_axis(bones["mixamorig:RightHand"], (1, 0, 0), 0.32 * s)
        add_axis(bones["mixamorig:RightHand"], (0, 1, 0), 0.08 * s)
        add_axis(bones["mixamorig:RightHand"], (0, 0, 1), -0.10 * s)


def pose_wand_grip(arm, tightness: float = 1.0) -> None:
    t = tightness
    for finger, a1, a2, a3 in (
        ("Thumb", 0.22, 0.18, 0.10),
        ("Index", 0.28, 0.36, 0.22),
        ("Middle", 0.32, 0.40, 0.24),
        ("Ring", 0.34, 0.42, 0.26),
        ("Pinky", 0.30, 0.38, 0.22),
    ):
        for i, amt in enumerate((a1, a2, a3), start=1):
            name = f"mixamorig:RightHand{finger}{i}"
            if name in arm.pose.bones:
                add_axis(arm.pose.bones[name], (0, 0, 1), amt * t)
    if "mixamorig:RightHand" in arm.pose.bones:
        add_axis(arm.pose.bones["mixamorig:RightHand"], (1, 0, 0), 0.08 * t)
        add_axis(arm.pose.bones["mixamorig:RightHand"], (0, 1, 0), 0.05 * t)
        add_axis(arm.pose.bones["mixamorig:RightHand"], (0, 0, 1), -0.10 * t)


def pose_open_crouch(arm) -> None:
    bones = arm.pose.bones
    if "mixamorig:Spine" in bones:
        add_axis(bones["mixamorig:Spine"], (1, 0, 0), -0.32)
    if "mixamorig:Spine1" in bones:
        add_axis(bones["mixamorig:Spine1"], (1, 0, 0), -0.06)
    if "mixamorig:Spine2" in bones:
        add_axis(bones["mixamorig:Spine2"], (1, 0, 0), -0.10)
    if "mixamorig:Neck" in bones:
        add_axis(bones["mixamorig:Neck"], (1, 0, 0), 0.14)
    if "mixamorig:Head" in bones:
        add_axis(bones["mixamorig:Head"], (1, 0, 0), 0.16)


def lerp3(a, b, t):
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    )


def eval_wave(keys, u: float):
    u = max(0.0, min(1.0, u))
    i = 0
    while i < len(keys) - 2 and keys[i + 1][0] < u:
        i += 1
    a = keys[i]
    b = keys[i + 1]
    span = max(1e-4, b[0] - a[0])
    t = (u - a[0]) / span
    t = t * t * (3.0 - 2.0 * t)
    return (
        lerp3(a[1], b[1], t),
        lerp3(a[2], b[2], t),
        lerp3(a[3], b[3], t),
        lerp3(a[4], b[4], t),
    )


def apply_wave(arm, keys, u: float, scale: float) -> None:
    arm_e, fore, sh, hand = eval_wave(keys, u)
    bones = arm.pose.bones
    mapping = (
        ("mixamorig:RightArm", arm_e),
        ("mixamorig:RightForeArm", fore),
        ("mixamorig:RightShoulder", sh),
        ("mixamorig:RightHand", hand),
    )
    for name, vec in mapping:
        if name not in bones:
            continue
        add_axis(bones[name], (1, 0, 0), vec[0] * scale)
        add_axis(bones[name], (0, 1, 0), vec[1] * scale)
        add_axis(bones[name], (0, 0, 1), vec[2] * scale)


def capture_quats(arm, names) -> dict:
    out = {}
    for n in names:
        if n in arm.pose.bones:
            out[n] = arm.pose.bones[n].rotation_quaternion.copy()
    return out


def apply_quats(arm, quats: dict) -> None:
    for n, q in quats.items():
        if n in arm.pose.bones:
            arm.pose.bones[n].rotation_mode = "QUATERNION"
            arm.pose.bones[n].rotation_quaternion = q.copy()


def all_finger_bones(arm) -> list:
    names = []
    for side in FINGER_SIDES:
        for part in FINGER_PARTS:
            for i in (1, 2, 3):
                n = f"mixamorig:{side}{part}{i}"
                if n in arm.pose.bones:
                    names.append(n)
    return names


def key_bones(arm, names, frame: int, location=False) -> None:
    for n in names:
        pb = arm.pose.bones.get(n)
        if not pb:
            continue
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        if location:
            pb.keyframe_insert("location", frame=frame)


def ensure_action(arm, name: str):
    action = bpy.data.actions.get(name)
    if action is None:
        action = bpy.data.actions.new(name)
    if arm.animation_data is None:
        arm.animation_data_create()
    arm.animation_data.action = action
    return action


def delete_action_if_exists(name: str) -> None:
    action = bpy.data.actions.get(name)
    if action:
        bpy.data.actions.remove(action)


def action_frame_range(action) -> tuple[int, int]:
    if not action.fcurves:
        return 0, 0
    lo, hi = action.frame_range
    return int(round(lo)), int(round(hi))


def hip_abs(action) -> tuple[float, float, float]:
    loc = [0.0, 0.0, 0.0]
    for fcu in action.fcurves:
        if "mixamorig:Hips" not in fcu.data_path or not fcu.data_path.endswith("location"):
            continue
        if fcu.keyframe_points:
            loc[fcu.array_index] = fcu.keyframe_points[0].co[1]
    return tuple(loc)


def plant_hips(action, idle_abs: tuple[float, float, float], plant_up: bool) -> dict:
    """Mixamo empty locations are absolute joint translations. Pose location is
    an offset from rest, so subtract idle-frame absolute loc first. Then zero
    the horizontal travel axes so the movement controller owns XZ displacement."""
    stats = {"x": [0, 0], "y": [0, 0], "z": [0, 0]}
    for fcu in action.fcurves:
        if "mixamorig:Hips" not in fcu.data_path or not fcu.data_path.endswith("location"):
            continue
        if not fcu.keyframe_points:
            continue
        base = idle_abs[fcu.array_index]
        for kp in fcu.keyframe_points:
            kp.co[1] = kp.co[1] - base
        # After Blender import, Mixamo forward travel lives on Y (index 1). X is
        # sway. Z is up. Always plant X/Y travel; plant Z when the controller owns height.
        if fcu.array_index in (0, 1) or plant_up:
            for kp in fcu.keyframe_points:
                kp.co[1] = 0.0
        fcu.update()
        vals = [kp.co[1] for kp in fcu.keyframe_points]
        axis = "xyz"[fcu.array_index]
        stats[axis] = [round(min(vals), 4), round(max(vals), 4)]
    return stats


def copy_fcurve_action(src, name: str):
    dst = src.copy()
    dst.name = name
    return dst


def slice_action(src, name: str, f0: int, f1: int):
    dst = src.copy()
    dst.name = name
    for fcu in list(dst.fcurves):
        keep = []
        for kp in fcu.keyframe_points:
            f = kp.co[0]
            if f0 - 0.1 <= f <= f1 + 0.1:
                keep.append((f - f0, kp.co[1], kp.handle_left.copy(), kp.handle_right.copy(), kp.interpolation))
        fcu.keyframe_points.clear()
        if not keep:
            dst.fcurves.remove(fcu)
            continue
        fcu.keyframe_points.add(len(keep))
        for i, (f, v, hl, hr, interp) in enumerate(keep):
            kp = fcu.keyframe_points[i]
            kp.co = (f, v)
            kp.handle_left = (hl.x - f0, hl.y)
            kp.handle_right = (hr.x - f0, hr.y)
            kp.interpolation = interp
        fcu.update()
    return dst


def remap_vertex_groups(obj) -> int:
    renamed = 0
    mapping = {k.lower(): v for k, v in UE_TO_MIXAMO.items()}
    temps = []
    for vg in obj.vertex_groups:
        key = vg.name.lower()
        if key in mapping:
            temps.append((vg, mapping[key]))
    for vg, dest in temps:
        vg.name = f"__tmp__{dest}"
        renamed += 1
    for vg in obj.vertex_groups:
        if vg.name.startswith("__tmp__"):
            vg.name = vg.name[len("__tmp__") :]
    return renamed


def bind_mesh(obj, arm, name: str) -> None:
    obj.name = name
    obj.data.name = name
    for mod in list(obj.modifiers):
        if mod.type == "ARMATURE":
            obj.modifiers.remove(mod)
    obj.parent = arm
    obj.parent_type = "OBJECT"
    obj.matrix_parent_inverse = arm.matrix_world.inverted() @ obj.matrix_world
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    mod.use_vertex_groups = True
    mod.use_deform_preserve_volume = True


def duplicate_mesh(obj, name: str):
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    copy.data.name = name
    bpy.context.collection.objects.link(copy)
    return copy


def mask_covered_body(obj) -> int:
    keep_tokens = ("Head", "Neck", "Hand", "ForeArm", "Arm", "Shoulder", "Eye", "Jaw", "Teeth", "Tongue")
    cover_tokens = ("Hips", "Spine", "UpLeg", "Leg", "Foot", "Toe")
    vgroups = obj.vertex_groups
    keep_idx = [g.index for g in vgroups if any(t in g.name for t in keep_tokens)]
    cover_idx = [
        g.index
        for g in vgroups
        if any(t in g.name for t in cover_tokens) and g.index not in keep_idx
    ]
    delete = []
    for v in obj.data.vertices:
        keep_w = 0.0
        cover_w = 0.0
        for g in v.groups:
            if g.group in keep_idx:
                keep_w = max(keep_w, g.weight)
            if g.group in cover_idx:
                cover_w = max(cover_w, g.weight)
        if cover_w > 0.42 and keep_w < 0.38:
            delete.append(v.index)
    if not delete:
        return 0
    select_only(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="DESELECT")
    bpy.ops.object.mode_set(mode="OBJECT")
    for i in delete:
        obj.data.vertices[i].select = True
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.delete(type="VERT")
    bpy.ops.object.mode_set(mode="OBJECT")
    return len(delete)


def add_garment_bones(arm) -> list[str]:
    select_only(arm)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    created = []

    def add(name, parent, head, tail):
        if name in eb:
            return eb[name]
        b = eb.new(name)
        b.parent = eb[parent]
        b.use_deform = True
        b.use_connect = False
        b.head = Vector(head)
        b.tail = Vector(tail)
        created.append(name)
        return b

    def mid(bone, t=0.55):
        return bone.head.lerp(bone.tail, t)

    lfa = eb.get("mixamorig:LeftForeArm")
    rfa = eb.get("mixamorig:RightForeArm")
    hips = eb.get("mixamorig:Hips")
    if lfa:
        h = mid(lfa)
        add("garmentSleeveL", "mixamorig:LeftForeArm", h, h + Vector((0.10, -0.16, -0.05)))
    if rfa:
        h = mid(rfa)
        add("garmentSleeveR", "mixamorig:RightForeArm", h, h + Vector((-0.10, -0.16, -0.05)))
    if hips:
        origin = hips.head.copy()
        add("garmentSkirtL", "mixamorig:Hips", origin + Vector((0.08, 0.02, -0.06)), origin + Vector((0.16, -0.04, -0.38)))
        add("garmentSkirtR", "mixamorig:Hips", origin + Vector((-0.08, 0.02, -0.06)), origin + Vector((-0.16, -0.04, -0.38)))
        add("garmentSkirtBack", "mixamorig:Hips", origin + Vector((0.0, -0.06, -0.05)), origin + Vector((0.0, -0.14, -0.40)))
        add("garmentHem", "mixamorig:Hips", origin + Vector((0.0, 0.04, -0.20)), origin + Vector((0.0, 0.02, -0.46)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return created


def transfer_garment_weights(mesh, created: list[str]) -> None:
    if mesh.name != "Robe" or not created:
        return
    groups = {g.name: g for g in mesh.vertex_groups}

    def ensure(name):
        if name not in groups:
            groups[name] = mesh.vertex_groups.new(name=name)
        return groups[name]

    sleeve_l = ensure("garmentSleeveL") if "garmentSleeveL" in created else None
    sleeve_r = ensure("garmentSleeveR") if "garmentSleeveR" in created else None
    skirt_l = ensure("garmentSkirtL") if "garmentSkirtL" in created else None
    skirt_r = ensure("garmentSkirtR") if "garmentSkirtR" in created else None
    skirt_b = ensure("garmentSkirtBack") if "garmentSkirtBack" in created else None
    hem = ensure("garmentHem") if "garmentHem" in created else None

    index_of = {g.index: g.name for g in mesh.vertex_groups}

    def weight_of(v, names):
        w = 0.0
        want = set(names)
        for g in v.groups:
            n = index_of.get(g.group)
            if n in want:
                w = max(w, g.weight)
        return w

    for v in mesh.data.vertices:
        co = v.co
        lw = weight_of(v, ("mixamorig:LeftArm", "mixamorig:LeftForeArm"))
        rw = weight_of(v, ("mixamorig:RightArm", "mixamorig:RightForeArm"))
        hw = weight_of(v, ("mixamorig:Hips", "mixamorig:Spine", "mixamorig:Spine1"))
        if sleeve_l and lw > 0.22 and co.z < 1.15:
            sleeve_l.add([v.index], min(1.0, lw * 0.55), "REPLACE")
        if sleeve_r and rw > 0.22 and co.z < 1.15:
            sleeve_r.add([v.index], min(1.0, rw * 0.55), "REPLACE")
        if hw > 0.18 and co.z < 0.95:
            side = max(-1.0, min(1.0, co.x / 0.18))
            back = 1.0 if co.y < -0.02 else 0.0
            if skirt_l:
                skirt_l.add([v.index], max(0.0, hw * 0.45 * (0.5 + side)), "REPLACE")
            if skirt_r:
                skirt_r.add([v.index], max(0.0, hw * 0.45 * (0.5 - side)), "REPLACE")
            if skirt_b and back:
                skirt_b.add([v.index], hw * 0.5, "REPLACE")
            if hem and co.z < 0.55:
                hem.add([v.index], min(1.0, hw * 0.7), "REPLACE")


def garment_corrective(arm, kind: str) -> None:
    bones = arm.pose.bones
    if kind in ("crouch_idle", "crouch_walk", "crouch_enter"):
        if "garmentSkirtL" in bones:
            add_axis(bones["garmentSkirtL"], (1, 0, 0), 0.55)
            add_axis(bones["garmentSkirtL"], (0, 0, 1), 0.12)
        if "garmentSkirtR" in bones:
            add_axis(bones["garmentSkirtR"], (1, 0, 0), 0.55)
            add_axis(bones["garmentSkirtR"], (0, 0, 1), -0.12)
        if "garmentSkirtBack" in bones:
            add_axis(bones["garmentSkirtBack"], (1, 0, 0), 0.72)
        if "garmentHem" in bones:
            add_axis(bones["garmentHem"], (1, 0, 0), 0.48)
        if "garmentSleeveL" in bones:
            add_axis(bones["garmentSleeveL"], (1, 0, 0), 0.25)
        if "garmentSleeveR" in bones:
            add_axis(bones["garmentSleeveR"], (1, 0, 0), 0.25)
    elif kind in ("roll", "roll_recover"):
        if "garmentSkirtBack" in bones:
            add_axis(bones["garmentSkirtBack"], (1, 0, 0), 0.9)
        if "garmentHem" in bones:
            add_axis(bones["garmentHem"], (1, 0, 0), 0.7)
        if "garmentSkirtL" in bones:
            add_axis(bones["garmentSkirtL"], (1, 0, 0), 0.8)
        if "garmentSkirtR" in bones:
            add_axis(bones["garmentSkirtR"], (1, 0, 0), 0.8)
        if "garmentSleeveL" in bones:
            add_axis(bones["garmentSleeveL"], (0, 1, 0), 0.4)
        if "garmentSleeveR" in bones:
            add_axis(bones["garmentSleeveR"], (0, 1, 0), -0.4)
    else:
        if "garmentSleeveL" in bones:
            add_axis(bones["garmentSleeveL"], (1, 0, 0), 0.08)
        if "garmentSleeveR" in bones:
            add_axis(bones["garmentSleeveR"], (1, 0, 0), 0.08)


def make_wand(arm) -> None:
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.009, depth=0.34, location=(0, 0, 0))
    wand = bpy.context.object
    wand.name = "Wand"
    mat = bpy.data.materials.new("WandMat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.23, 0.14, 0.07, 1)
        bsdf.inputs["Roughness"].default_value = 0.42
    wand.data.materials.append(mat)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.016, location=(0, 0, 0.18))
    tip = bpy.context.object
    tip.name = "WandTip"
    tip_mat = bpy.data.materials.new("WandTipMat")
    tip_mat.use_nodes = True
    bsdf = tip_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.55, 0.82, 1.0, 1)
        bsdf.inputs["Emission Color"].default_value = (0.45, 0.75, 1.0, 1)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 6.0
    tip.data.materials.append(tip_mat)
    tip.parent = wand
    wand.parent = arm
    wand.parent_type = "BONE"
    wand.parent_bone = "mixamorig:RightHand"
    # Bone +Y is wrist → fingers. Sit the shaft in the thumb–index web, not
    # across the palm where the middle fingers would wrap it.
    wand.location = (0.026, 0.068, 0.008)
    wand.rotation_euler = Euler((1.42, 0.48, 0.22), "XYZ")


def collect_empties(objects) -> dict:
    out = {}
    for o in objects:
        if o.type == "EMPTY":
            out[norm_name(o.name)] = o
    return out


def _copy_points(src_fcu, dst_fcu) -> None:
    dst_fcu.keyframe_points.add(len(src_fcu.keyframe_points))
    for i, kp in enumerate(src_fcu.keyframe_points):
        d = dst_fcu.keyframe_points[i]
        d.co = kp.co.copy()
        d.handle_left = kp.handle_left.copy()
        d.handle_right = kp.handle_right.copy()
        d.interpolation = kp.interpolation
    dst_fcu.update()


def bake_from_empties(arm, empties: dict, action_name: str, frame_end: int) -> None:
    """Copy Mixamo empty local quaternion/location fcurves onto pose bones.

    Clip GLBs store one animated empty per Mixamo joint. Those local rotations
    already match Mixamo bone space. Baking world matrices onto pose_bone.matrix
    ignores rest-axis differences and lays the bind pose on its side.
    """
    delete_action_if_exists(action_name)
    action = ensure_action(arm, action_name)
    bone_names = {norm_name(pb.name): pb.name for pb in arm.pose.bones}
    copied = 0
    matched = 0
    for key, empty in empties.items():
        bone = bone_names.get(key)
        if not bone:
            continue
        src = empty.animation_data.action if empty.animation_data else None
        if src is None:
            continue
        matched += 1
        for fcu in src.fcurves:
            if fcu.data_path == "location" and bone != "mixamorig:Hips":
                continue
            if fcu.data_path not in ("rotation_quaternion", "location"):
                continue
            pose_path = f'pose.bones["{bone}"].{fcu.data_path}'
            dst = action.fcurves.new(data_path=pose_path, index=fcu.array_index)
            _copy_points(fcu, dst)
            copied += 1
    log(f"copied {copied} fcurves into {action_name} matched_bones={matched}/{len(bone_names)}")
    arm.animation_data.action = action
    scene().frame_start = 0
    scene().frame_end = frame_end


def bake_from_src_armature(arm, src_arm, action_name: str, frame_end: int) -> None:
    delete_action_if_exists(action_name)
    action = ensure_action(arm, action_name)
    src_lookup = {norm_name(pb.name): pb for pb in src_arm.pose.bones}
    order = parent_first_pose_bones(arm)
    for f in range(0, frame_end + 1):
        scene().frame_set(f)
        bpy.context.view_layer.update()
        arm_inv = arm.matrix_world.inverted()
        for pb in order:
            src = src_lookup.get(norm_name(pb.name))
            if src is None:
                continue
            pb.matrix = arm_inv @ src_arm.matrix_world @ src.matrix
        bpy.context.view_layer.update()
        for pb in order:
            if src_lookup.get(norm_name(pb.name)) is None:
                continue
            pb.keyframe_insert("rotation_quaternion", frame=f)
            if pb.name == "mixamorig:Hips":
                pb.keyframe_insert("location", frame=f)
    arm.animation_data.action = action


def import_and_bake_clip(arm, path: Path, action_name: str) -> int:
    imported = import_glb(path)
    src_arm = find_armature(imported)
    actions = []
    for obj in imported:
        if obj.animation_data and obj.animation_data.action:
            actions.append(obj.animation_data.action)
    frame_end = 0
    for act in actions:
        frame_end = max(frame_end, int(round(act.frame_range[1])))
    if frame_end <= 0:
        frame_end = 30
    log(f"bake {action_name} from {path.name} frames=0..{frame_end} imported={len(imported)} src_arm={src_arm.name if src_arm else '-'}")
    if src_arm is not None and src_arm != arm:
        bake_from_src_armature(arm, src_arm, action_name, frame_end)
    else:
        empties = collect_empties(imported)
        bake_from_empties(arm, empties, action_name, frame_end)
    for obj in imported:
        bpy.data.objects.remove(obj, do_unlink=True)
    return frame_end


def overlay_idle_arms(arm, action_name: str, idle_arm_quats: dict, open_crouch=False, ready=0.55) -> None:
    action = bpy.data.actions.get(action_name)
    if not action:
        return
    ensure_action(arm, action_name)
    lo, hi = action_frame_range(action)
    names = list(idle_arm_quats.keys())
    garment = [n for n in ("garmentSleeveL", "garmentSleeveR", "garmentSkirtL", "garmentSkirtR", "garmentSkirtBack", "garmentHem") if n in arm.pose.bones]
    for f in range(lo, hi + 1):
        scene().frame_set(f)
        bpy.context.view_layer.update()
        apply_quats(arm, idle_arm_quats)
        pose_wand_ready(arm, ready)
        pose_wand_grip(arm, 0.85)
        if open_crouch:
            pose_open_crouch(arm)
        garment_corrective(arm, action_name)
        key_bones(arm, names + garment + ["mixamorig:Spine", "mixamorig:Spine1", "mixamorig:Spine2", "mixamorig:Neck", "mixamorig:Head"], f)


def overlay_idle_ready(arm, action_name: str, ready=1.0) -> None:
    action = bpy.data.actions.get(action_name)
    if not action:
        return
    ensure_action(arm, action_name)
    lo, hi = action_frame_range(action)
    names = ARM_BONE_NAMES + all_finger_bones(arm)
    garment = [n for n in ("garmentSleeveL", "garmentSleeveR") if n in arm.pose.bones]
    for f in range(lo, hi + 1):
        scene().frame_set(f)
        bpy.context.view_layer.update()
        pose_wand_ready(arm, ready)
        pose_wand_grip(arm, 0.9)
        garment_corrective(arm, action_name)
        key_bones(arm, names + garment, f)


def author_spell(arm, idle_name: str, spell_name: str, spec: dict) -> None:
    src = bpy.data.actions.get(idle_name)
    if src is None:
        raise RuntimeError(f"missing {idle_name} for spell {spell_name}")
    delete_action_if_exists(spell_name)
    action = ensure_action(arm, spell_name)
    frames = spec["frames"]
    names = ARM_BONE_NAMES + all_finger_bones(arm)
    names += [n for n in ("garmentSleeveL", "garmentSleeveR") if n in arm.pose.bones]
    scene().frame_start = 0
    scene().frame_end = frames
    idle_action = src
    for f in range(0, frames + 1):
        u = f / max(1, frames)
        # Sample idle at looping time so the hanging left arm stays alive.
        idle_lo, idle_hi = action_frame_range(idle_action)
        idle_span = max(1, idle_hi - idle_lo)
        scene().frame_set(idle_lo + (f % idle_span))
        if arm.animation_data:
            arm.animation_data.action = idle_action
        bpy.context.view_layer.update()
        pose_wand_ready(arm, spec["ready"])
        apply_wave(arm, spec["keys"], u, spec["scale"])
        pose_wand_grip(arm, 0.95)
        garment_corrective(arm, spell_name)
        if arm.animation_data:
            arm.animation_data.action = action
        key_bones(arm, names, f)
    log(f"authored {spell_name} frames={frames} release={spec['release']}")


def blend_pose_action(arm, name: str, from_action, to_action, frames: int, from_frame=0, to_frame=0, kind="") -> None:
    delete_action_if_exists(name)
    action = ensure_action(arm, name)
    names = [pb.name for pb in arm.pose.bones]
    start_quats = {}
    start_locs = {}
    end_quats = {}
    end_locs = {}
    if arm.animation_data:
        arm.animation_data.action = from_action
    scene().frame_set(from_frame)
    bpy.context.view_layer.update()
    for pb in arm.pose.bones:
        start_quats[pb.name] = pb.rotation_quaternion.copy()
        start_locs[pb.name] = pb.location.copy()
    if arm.animation_data:
        arm.animation_data.action = to_action
    scene().frame_set(to_frame)
    bpy.context.view_layer.update()
    for pb in arm.pose.bones:
        end_quats[pb.name] = pb.rotation_quaternion.copy()
        end_locs[pb.name] = pb.location.copy()
    arm.animation_data.action = action
    for f in range(0, frames + 1):
        t = f / max(1, frames)
        t = t * t * (3.0 - 2.0 * t)
        for pb in arm.pose.bones:
            q0 = start_quats[pb.name]
            q1 = end_quats[pb.name]
            if q0.dot(q1) < 0:
                q1 = q1.copy()
                q1.negate()
            pb.rotation_quaternion = q0.slerp(q1, t)
            pb.location = start_locs[pb.name].lerp(end_locs[pb.name], t)
        garment_corrective(arm, kind or name)
        key_bones(arm, names, f, location=True)
    log(f"blend {name} {frames}f")


def rest_hair_to_head(obj, arm) -> None:
    if not obj.vertex_groups:
        vg = obj.vertex_groups.new(name="mixamorig:Head")
        vg.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")
        return
    remap_vertex_groups(obj)
    if "mixamorig:Head" not in [g.name for g in obj.vertex_groups]:
        vg = obj.vertex_groups.new(name="mixamorig:Head")
        vg.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")


def pin_mesh_to_head(obj) -> None:
    for vg in list(obj.vertex_groups):
        obj.vertex_groups.remove(vg)
    vg = obj.vertex_groups.new(name="mixamorig:Head")
    vg.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")


def cranium_points(body):
    vg = body.vertex_groups.get("mixamorig:Head")
    pts = []
    for v in body.data.vertices:
        w = 0.0
        if vg:
            for g in v.groups:
                if g.group == vg.index:
                    w = g.weight
                    break
        if w < 0.28:
            continue
        p = body.matrix_world @ v.co
        if p.z < 1.46:
            continue
        if p.y < -0.12 and p.z < 1.555:
            continue
        if abs(p.x) > 0.086 and p.z < 1.56 and abs(p.y) < 0.04:
            continue
        pts.append(p)
    return pts


def fit_hair_to_skull(hair, body) -> None:
    """Cover the crown, temples, nape and hairline — not a bald cap."""
    bpy.context.view_layer.update()
    skull = cranium_points(body)
    if len(skull) < 20:
        log("hair: no cranium points")
        return
    origin = Vector((
        sum(p.x for p in skull) / len(skull),
        sum(p.y for p in skull) / len(skull),
        sum(p.z for p in skull) / len(skull),
    ))
    top = max(p.z for p in skull)
    front = min(p.y for p in skull)
    mw = hair.matrix_world.copy()
    imw = mw.inverted()
    world = [mw @ v.co for v in hair.data.vertices]
    htop = max(p.z for p in world)
    hfront = min(p.y for p in world)
    dz = (top + 0.008) - htop
    dy = (front - 0.012) - hfront
    for p in world:
        p.z += dz
        p.y += dy * 0.55
    for p in world:
        nearest = min(skull, key=lambda s, q=p: (s - q).length_squared)
        offset = p - origin
        r = offset.length or 1e-4
        target = max((nearest - origin).length * 1.08, 0.085)
        if r < target:
            p.xyz = origin + offset.normalized() * target
        if p.y < -0.03 and p.z > 1.56:
            p.z = min(p.z, 1.59)
        if p.y > 0.02 and p.z > 1.52:
            p.y += 0.008
    for v, p in zip(hair.data.vertices, world):
        v.co = imw @ p
    hair.data.update()
    log(f"hair fitted over {len(skull)} skull pts")


def make_scalp(body, arm) -> None:
    """Buzz-cut shell covering forehead to nape so no scalp shows."""
    bpy.context.view_layer.update()
    vg = body.vertex_groups.get("mixamorig:Head")
    if not vg:
        return
    keep = set()
    for v in body.data.vertices:
        w = 0.0
        for g in v.groups:
            if g.group == vg.index:
                w = g.weight
                break
        if w < 0.18:
            continue
        p = body.matrix_world @ v.co
        if p.z < 1.46:
            continue
        if p.y < -0.12 and p.z < 1.555:
            continue
        if abs(p.x) > 0.086 and p.z < 1.56 and abs(p.y) < 0.04:
            continue
        keep.add(v.index)
    if len(keep) < 40:
        log(f"scalp skipped ({len(keep)} verts)")
        return
    scalp = body.copy()
    scalp.data = body.data.copy()
    bpy.context.collection.objects.link(scalp)
    bm = bmesh.new()
    bm.from_mesh(scalp.data)
    bm.verts.ensure_lookup_table()
    doomed = [v for v in bm.verts if v.index not in keep]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    bm.verts.ensure_lookup_table()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for v in bm.verts:
        v.co += v.normal * 0.012
    bm.to_mesh(scalp.data)
    bm.free()
    pin_mesh_to_head(scalp)
    scalp.data.materials.clear()
    mat = bpy.data.materials.new("ScalpMat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.12, 0.07, 0.04, 1)
        bsdf.inputs["Roughness"].default_value = 0.58
    scalp.data.materials.append(mat)
    bind_mesh(scalp, arm, "HairScalp")
    log(f"scalp {len(scalp.data.vertices)} verts")


def fit_clothes_scale(body, cloth) -> None:
    def dims(o):
        xs = [v.co.x for v in o.data.vertices]
        ys = [v.co.y for v in o.data.vertices]
        zs = [v.co.z for v in o.data.vertices]
        return max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs)

    bw, bd, bh = dims(body)
    cw, cd, ch = dims(cloth)
    if ch < 1e-4 or bh < 1e-4:
        return
    ratio = bh / ch
    if 0.82 <= ratio <= 1.18:
        return
    # Only correct large mismatches; Mixamo/UE clothes are often a few percent off.
    if ratio < 0.7 or ratio > 1.45:
        log(f"scale {cloth.name} by {ratio:.3f} (body {bh:.3f} cloth {ch:.3f})")
        cloth.scale *= ratio
        bpy.context.view_layer.update()
        select_only(cloth)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def cleanup_unused() -> None:
    keep = set()
    for obj in bpy.data.objects:
        if obj.type == "ARMATURE" and obj.animation_data and obj.animation_data.action:
            keep.add(obj.animation_data.action)
        if obj.animation_data and obj.animation_data.nla_tracks:
            for track in obj.animation_data.nla_tracks:
                for strip in track.strips:
                    if strip.action:
                        keep.add(strip.action)
    # Keep named character actions even if not assigned.
    named = (
        "idle",
        "walk",
        "run",
        "jump",
        "jump_takeoff",
        "jump_air",
        "jump_land",
        "crouch_idle",
        "crouch_walk",
        "crouch_enter",
        "crouch_exit",
        "roll",
        "roll_recover",
        "spell1",
        "spell2",
        "spell3",
        "levioso",
        "descendo",
    )
    for n in named:
        a = bpy.data.actions.get(n)
        if a:
            keep.add(a)
    for action in list(bpy.data.actions):
        if action not in keep:
            bpy.data.actions.remove(action)


def push_nla(arm) -> None:
    if arm.animation_data is None:
        arm.animation_data_create()
    ad = arm.animation_data
    # Clear leftover NLA.
    while ad.nla_tracks:
        ad.nla_tracks.remove(ad.nla_tracks[0])
    start = 0
    for name in (
        "idle",
        "walk",
        "run",
        "jump",
        "jump_takeoff",
        "jump_air",
        "jump_land",
        "crouch_idle",
        "crouch_walk",
        "crouch_enter",
        "crouch_exit",
        "roll",
        "roll_recover",
        "spell1",
        "spell2",
        "spell3",
        "levioso",
        "descendo",
    ):
        action = bpy.data.actions.get(name)
        if not action:
            continue
        track = ad.nla_tracks.new()
        track.name = name
        lo, hi = action_frame_range(action)
        strip = track.strips.new(name, start, action)
        strip.action_frame_start = lo
        strip.action_frame_end = hi
        start += max(1, hi - lo + 2)


def export_glb(arm, animations: bool = True) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for obj in bpy.data.objects:
        if obj.type == "MESH":
            obj.select_set(True)
    bpy.context.view_layer.objects.active = arm
    kwargs = dict(
        filepath=str(GLB),
        export_format="GLB",
        use_selection=True,
        export_skins=True,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_animations=animations,
        export_frame_range=False,
        export_force_sampling=True,
        export_nla_strips=True,
        export_anim_single_armature=True,
        export_reset_pose_bones=True,
    )
    # Blender 4.2 prefers ACTIONS so each action becomes a named clip.
    try:
        bpy.ops.export_scene.gltf(export_animation_mode="ACTIONS", **kwargs)
    except TypeError:
        bpy.ops.export_scene.gltf(**kwargs)
    log(f"exported {GLB} size={GLB.stat().st_size}")


def write_clips_json() -> None:
    meta = {}
    for name in (
        "idle",
        "walk",
        "run",
        "jump",
        "jump_takeoff",
        "jump_air",
        "jump_land",
        "crouch_idle",
        "crouch_walk",
        "crouch_enter",
        "crouch_exit",
        "roll",
        "roll_recover",
        "spell1",
        "spell2",
        "spell3",
        "levioso",
        "descendo",
    ):
        action = bpy.data.actions.get(name)
        if not action:
            continue
        lo, hi = action_frame_range(action)
        duration = max(0.01, (hi - lo) / float(FPS))
        rec = {
            "frames": hi - lo,
            "duration": round(duration, 4),
            "loop": name in ("idle", "walk", "run", "crouch_idle", "crouch_walk", "jump_air"),
        }
        if name in SPELLS:
            rec["release"] = SPELLS[name]["release"]
            rec["releaseTime"] = round(SPELLS[name]["release"] * duration, 4)
        meta[name] = rec
    CLIPS_JSON.write_text(json.dumps(meta, indent=2))
    log(f"wrote {CLIPS_JSON}")


def build() -> None:
    reset_scene()
    log("import body")
    body_objs = import_glb(BODY_PATH)
    arm = find_armature(body_objs)
    if arm is None:
        raise RuntimeError("body.glb has no Mixamo armature")
    arm.name = ARM_NAME
    body_meshes = meshes_of(body_objs)
    body = None
    for m in body_meshes:
        n = m.name.lower()
        if "body" in n or n.startswith("high-poly"):
            body = m
            break
    if body is None:
        body = max(body_meshes, key=lambda o: len(o.data.vertices))
    bind_mesh(body, arm, "Body")
    for m in body_meshes:
        if m == body:
            continue
        label = m.name
        low = label.lower()
        if "eye" in low:
            bind_mesh(m, arm, "Eyes")
        elif "tooth" in low or "teeth" in low:
            bind_mesh(m, arm, "Teeth")
        elif "tongue" in low:
            bind_mesh(m, arm, "Tongue")
        else:
            bind_mesh(m, arm, label.replace(".", "_"))

    if HAIR_PATH.exists():
        hair_objs = import_glb(HAIR_PATH)
        hair_arm = find_armature(hair_objs)
        for m in meshes_of(hair_objs):
            if "ico" in m.name.lower() or m.name in ("0", "Icosphere"):
                bpy.data.objects.remove(m, do_unlink=True)
                continue
            rest_hair_to_head(m, arm)
            fit_hair_to_skull(m, body)
            pin_mesh_to_head(m)
            bind_mesh(m, arm, "Hair")
        if hair_arm:
            bpy.data.objects.remove(hair_arm, do_unlink=True)
        make_scalp(body, arm)
        overlay = bpy.data.objects.get("Hair")
        scalp = bpy.data.objects.get("HairScalp")
        if overlay and scalp:
            overlay.name = "HairOverlay"
            overlay.data.name = "HairOverlay"
            bpy.data.objects.remove(overlay, do_unlink=True)
            bind_mesh(scalp, arm, "Hair")
    if BROW_PATH.exists():
        brow_objs = import_glb(BROW_PATH)
        brow_arm = find_armature(brow_objs)
        for m in meshes_of(brow_objs):
            rest_hair_to_head(m, arm)
            bind_mesh(m, arm, "Eyebrows")
        if brow_arm:
            bpy.data.objects.remove(brow_arm, do_unlink=True)

    created = add_garment_bones(arm)
    log(f"garment bones {created}")

    for mesh_name, path in CLOTHES.items():
        log(f"import {mesh_name}")
        imported = import_glb(path)
        src_arm = find_armature(imported)
        cloth_meshes = meshes_of(imported)
        if not cloth_meshes:
            log(f"WARNING no mesh in {path}")
            continue
        cloth = max(cloth_meshes, key=lambda o: len(o.data.vertices))
        renamed = remap_vertex_groups(cloth)
        log(f"{mesh_name} vgroups remapped={renamed} verts={len(cloth.data.vertices)} scale={tuple(round(x, 4) for x in cloth.scale)}")
        bind_mesh(cloth, arm, mesh_name)
        transfer_garment_weights(cloth, created)
        for extra in cloth_meshes:
            if extra != cloth:
                bpy.data.objects.remove(extra, do_unlink=True)
        if src_arm:
            bpy.data.objects.remove(src_arm, do_unlink=True)

    for junk in list(bpy.data.objects):
        if junk.type != "MESH":
            continue
        if junk.name in ("Icosphere", "HairOverlay") or junk.name == "0":
            bpy.data.objects.remove(junk, do_unlink=True)

    masked = duplicate_mesh(body, "BodyMasked")
    deleted = mask_covered_body(masked)
    log(f"BodyMasked deleted {deleted} covered verts")
    bind_mesh(masked, arm, "BodyMasked")

    make_wand(arm)

    # Mixamo clips and original spell actions are merged in merge_clips.py
    # from the Mixamo glTF files (Y-up bone space). Baking those clips
    # through Blender empties flips limb axes. Bind-pose meshes only here.
    cleanup_unused()
    BLEND.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND), compress=True)
    log(f"saved {BLEND}")
    export_glb(arm, animations=False)
    log("done bind")



if __name__ == "__main__":
    build()
