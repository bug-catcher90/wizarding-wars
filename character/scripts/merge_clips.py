#!/usr/bin/env python3
"""Copy Mixamo glTF clips onto wizard.glb and author 1H wand spells in Mixamo space."""
from __future__ import annotations

import json
import math
import struct
from copy import deepcopy
from pathlib import Path

ROOT = Path("/agent/wizarding-wars")
GLB = ROOT / "public" / "models" / "character" / "wizard.glb"
CLIPS_JSON = ROOT / "public" / "models" / "character" / "clips.json"
MIXAMO = ROOT / "public" / "models" / "mixamo" / "anims"

SOURCES = {
    "idle": MIXAMO / "Neutral_Idle.glb",
    "walk": MIXAMO / "Walking.glb",
    "run": MIXAMO / "Slow_Run.glb",
    "jump": MIXAMO / "Jump.glb",
    "crouch_idle": MIXAMO / "Crouch_Idle.glb",
    "crouch_walk": MIXAMO / "Crouch_Walking.glb",
    "roll": MIXAMO / "Dive_Roll.glb",
}

SPELLS = {
    "spell1": {
        "duration": 1.2667,
        "release": 0.42,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.22, (0.03, 0.10, 0.04), (0.08, 0.22, -0.10), (-0.02, 0, 0.02), (0.12, 0.16, -0.18)),
            (0.42, (0.00, -0.08, -0.12), (-0.06, -0.20, 0.10), (-0.05, 0, -0.02), (0.20, -0.16, 0.18)),
            (0.64, (0.00, -0.04, -0.08), (-0.03, -0.10, 0.05), (-0.03, 0, -0.01), (0.10, -0.06, 0.08)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
    "spell2": {
        "duration": 1.2667,
        "release": 0.46,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.24, (0.02, -0.04, -0.10), (0.04, -0.10, 0.14), (-0.04, 0, -0.02), (0.12, -0.06, 0.10)),
            (0.46, (0.04, 0.10, 0.05), (0.10, 0.20, -0.16), (-0.02, 0, 0.02), (0.04, 0.18, -0.16)),
            (0.66, (0.02, 0.05, 0.02), (0.05, 0.10, -0.08), (-0.01, 0, 0.01), (0.03, 0.08, -0.08)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
    "spell3": {
        "duration": 1.0667,
        "release": 0.40,
        "keys": [
            (0.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
            (0.22, (0.02, 0.02, -0.12), (0.03, 0.04, 0.12), (-0.04, 0, -0.02), (0.14, 0.04, 0.08)),
            (0.40, (0.02, 0.02, -0.14), (0.02, 0.03, 0.14), (-0.05, 0, -0.03), (0.20, -0.10, 0.14)),
            (0.60, (0.02, 0.02, -0.10), (0.02, 0.02, 0.08), (-0.03, 0, -0.02), (0.10, -0.04, 0.08)),
            (1.0, (0, 0, 0), (0, 0, 0), (0, 0, 0), (0, 0, 0)),
        ],
    },
    "levioso": {
        "duration": 1.8,
        "release": 0.58,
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
        "duration": 1.4667,
        "release": 0.56,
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

READY = {
    "mixamorig:RightShoulder": [(-0.03, (1, 0, 0))],
    "mixamorig:RightArm": [(-0.10, (0, 0, 1)), (0.04, (0, 1, 0))],
    "mixamorig:RightForeArm": [(-0.18, (0, 0, 1)), (-0.42, (0, 1, 0))],
    "mixamorig:RightHand": [(0.32, (1, 0, 0)), (0.08, (0, 1, 0)), (-0.10, (0, 0, 1))],
}

WAVE_BONES = {
    "arm": "mixamorig:RightArm",
    "fore": "mixamorig:RightForeArm",
    "sh": "mixamorig:RightShoulder",
    "hand": "mixamorig:RightHand",
}


def log(msg: str) -> None:
    print(f"[merge] {msg}", flush=True)


def load_glb(path: Path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    if magic != b"glTF":
        raise RuntimeError(f"not glb: {path}")
    off = 12
    js = None
    bin_chunk = b""
    while off + 8 <= length:
        clen, ctype = struct.unpack_from("<I4s", data, off)
        payload = data[off + 8 : off + 8 + clen]
        off += 8 + clen
        if ctype.startswith(b"JSON"):
            js = json.loads(payload)
        elif ctype.startswith(b"BIN"):
            bin_chunk = payload
    return js, bytearray(bin_chunk)


def save_glb(path: Path, js: dict, blob: bytes) -> None:
    json_bytes = json.dumps(js, separators=(",", ":")).encode("utf-8")
    json_bytes += b" " * ((4 - len(json_bytes) % 4) % 4)
    blob = blob + b"\x00" * ((4 - len(blob) % 4) % 4)
    js.setdefault("buffers", [{}])
    js["buffers"][0]["byteLength"] = len(blob)
    total = 12 + 8 + len(json_bytes) + 8 + len(blob)
    out = bytearray()
    out += struct.pack("<4sII", b"glTF", 2, total)
    out += struct.pack("<I4s", len(json_bytes), b"JSON")
    out += json_bytes
    out += struct.pack("<I4s", len(blob), b"BIN\x00")
    out += blob
    path.write_bytes(out)
    log(f"wrote {path} ({len(out)} bytes)")


def node_index(js: dict) -> dict[str, int]:
    return {n.get("name", f"node{i}"): i for i, n in enumerate(js.get("nodes", []))}


def pad4(n: int) -> int:
    return (4 - n % 4) % 4


def append_f32(js: dict, blob: bytearray, values, count: int, stride: int, type_name: str) -> int:
    raw = struct.pack("<" + "f" * len(values), *values)
    blob.extend(b"\x00" * pad4(len(blob)))
    view = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(raw)}
    js.setdefault("bufferViews", []).append(view)
    blob.extend(raw)
    acc = {
        "bufferView": len(js["bufferViews"]) - 1,
        "componentType": 5126,
        "count": count,
        "type": type_name,
    }
    js.setdefault("accessors", []).append(acc)
    return len(js["accessors"]) - 1


def read_accessor(js: dict, blob: bytes, acc_idx: int):
    acc = js["accessors"][acc_idx]
    view = js["bufferViews"][acc["bufferView"]]
    off = (view.get("byteOffset") or 0) + (acc.get("byteOffset") or 0)
    buf_i = view.get("buffer", 0)
    if buf_i != 0:
        raise RuntimeError("multi-buffer clip not supported")
    n = acc["count"]
    typ = acc["type"]
    stride = {"SCALAR": 1, "VEC3": 3, "VEC4": 4}[typ]
    fmt = "<" + "f" * (n * stride)
    vals = struct.unpack_from(fmt, blob, off)
    return list(vals), n, stride


def copy_animation(dst_js, dst_blob, src_js, src_blob, src_anim, dest_name, dst_nodes, plant="xz"):
    src_nodes = node_index(src_js)
    channels = []
    samplers = []
    for ch in src_anim["channels"]:
        src_node = src_js["nodes"][ch["target"]["node"]]
        name = src_node.get("name")
        if name not in dst_nodes:
            continue
        samp = src_anim["samplers"][ch["sampler"]]
        times, nt, _ = read_accessor(src_js, src_blob, samp["input"])
        outs, no, stride = read_accessor(src_js, src_blob, samp["output"])
        path = ch["target"]["path"]
        if path == "translation" and name == "mixamorig:Hips":
            outs = plant_translation(outs, plant)
        in_acc = append_f32(dst_js, dst_blob, times, nt, 1, "SCALAR")
        typ = {1: "SCALAR", 3: "VEC3", 4: "VEC4"}[stride]
        out_acc = append_f32(dst_js, dst_blob, outs, no, stride, typ)
        samplers.append({"input": in_acc, "output": out_acc, "interpolation": samp.get("interpolation", "LINEAR")})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": dst_nodes[name], "path": path}})
    anim = {"name": dest_name, "samplers": samplers, "channels": channels}
    dst_js.setdefault("animations", []).append(anim)
    duration = times[-1] if times else 0
    log(f"merged {dest_name} channels={len(channels)} duration={duration:.3f}")
    return duration


def plant_translation(values: list[float], mode: str) -> list[float]:
    if not values:
        return values
    x0, y0, z0 = values[0], values[1], values[2]
    out = list(values)
    for i in range(0, len(out), 3):
        if mode in ("xz", "xyz"):
            out[i] = x0
            out[i + 2] = z0
        if mode == "xyz":
            out[i + 1] = y0
        # keep Y bob / crouch drop relative to first frame? keep absolute Y for crouch.
    return out


def quat_mul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    )


def axis_angle(axis, radians):
    x, y, z = axis
    s = math.sin(radians * 0.5)
    return (x * s, y * s, z * s, math.cos(radians * 0.5))


def lerp3(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def eval_keys(keys, u):
    u = max(0.0, min(1.0, u))
    i = 0
    while i < len(keys) - 2 and keys[i + 1][0] < u:
        i += 1
    a, b = keys[i], keys[i + 1]
    t = (u - a[0]) / max(1e-4, b[0] - a[0])
    t = t * t * (3 - 2 * t)
    return [lerp3(a[k], b[k], t) for k in range(1, 5)]


def apply_ready(q, bone, k=1.0):
    for rad, axis in READY.get(bone, []):
        q = quat_mul(q, axis_angle(axis, rad * k))
    return q


def apply_wave_vec(q, vec):
    q = quat_mul(q, axis_angle((1, 0, 0), vec[0]))
    q = quat_mul(q, axis_angle((0, 1, 0), vec[1]))
    q = quat_mul(q, axis_angle((0, 0, 1), vec[2]))
    return q


def find_rotation_track(js, blob, anim, bone):
    nodes = js["nodes"]
    for ch in anim["channels"]:
        if ch["target"]["path"] != "rotation":
            continue
        if nodes[ch["target"]["node"]].get("name") != bone:
            continue
        samp = anim["samplers"][ch["sampler"]]
        times, _, _ = read_accessor(js, blob, samp["input"])
        quats, n, _ = read_accessor(js, blob, samp["output"])
        return times, quats
    return None, None


def sample_quat(times, quats, t):
    if t <= times[0]:
        return tuple(quats[0:4])
    if t >= times[-1]:
        i = (len(times) - 1) * 4
        return tuple(quats[i : i + 4])
    lo = 0
    hi = len(times) - 1
    while lo + 1 < hi:
        mid = (lo + hi) // 2
        if times[mid] <= t:
            lo = mid
        else:
            hi = mid
    u = (t - times[lo]) / max(1e-6, times[hi] - times[lo])
    a = quats[lo * 4 : lo * 4 + 4]
    b = quats[hi * 4 : hi * 4 + 4]
    if a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0:
        b = [-x for x in b]
    return tuple(a[i] + (b[i] - a[i]) * u for i in range(4))


def slice_anim(dst_js, dst_blob, src_js, src_blob, src_anim, dest_name, t0, t1, dst_nodes, loop=False):
    """Copy a time window of an animation, shifted to start at 0."""
    channels = []
    samplers = []
    duration = t1 - t0
    for ch in src_anim["channels"]:
        src_node = src_js["nodes"][ch["target"]["node"]]
        name = src_node.get("name")
        if name not in dst_nodes:
            continue
        samp = src_anim["samplers"][ch["sampler"]]
        times, nt, _ = read_accessor(src_js, src_blob, samp["input"])
        outs, no, stride = read_accessor(src_js, src_blob, samp["output"])
        path = ch["target"]["path"]
        new_t = []
        new_o = []
        for i, t in enumerate(times):
            if t < t0 - 1e-4 or t > t1 + 1e-4:
                continue
            new_t.append(max(0.0, t - t0))
            new_o.extend(outs[i * stride : (i + 1) * stride])
        if len(new_t) < 2:
            continue
        if path == "translation" and name == "mixamorig:Hips":
            new_o = plant_translation(new_o, "xyz")
        in_acc = append_f32(dst_js, dst_blob, new_t, len(new_t), 1, "SCALAR")
        typ = {1: "SCALAR", 3: "VEC3", 4: "VEC4"}[stride]
        out_acc = append_f32(dst_js, dst_blob, new_o, len(new_t), stride, typ)
        samplers.append({"input": in_acc, "output": out_acc, "interpolation": "LINEAR"})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": dst_nodes[name], "path": path}})
    dst_js["animations"].append({"name": dest_name, "samplers": samplers, "channels": channels})
    log(f"sliced {dest_name} {t0:.2f}-{t1:.2f} ch={len(channels)}")
    return duration


def author_spell(dst_js, dst_blob, idle_js, idle_blob, idle_anim, name, spec, dst_nodes):
    fps = 30
    duration = spec["duration"]
    n = max(2, int(round(duration * fps)))
    times = [i * duration / (n - 1) for i in range(n)]
    idle_tracks = {}
    for bone in ("mixamorig:RightArm", "mixamorig:RightForeArm", "mixamorig:RightShoulder", "mixamorig:RightHand"):
        t, q = find_rotation_track(idle_js, idle_blob, idle_anim, bone)
        if t is None:
            log(f"missing idle rot {bone}")
            continue
        idle_tracks[bone] = (t, q)
    channels = []
    samplers = []
    mapping = [("arm", "mixamorig:RightArm"), ("fore", "mixamorig:RightForeArm"), ("sh", "mixamorig:RightShoulder"), ("hand", "mixamorig:RightHand")]
    for key_i, bone in mapping:
        if bone not in idle_tracks or bone not in dst_nodes:
            continue
        tsrc, qsrc = idle_tracks[bone]
        quats = []
        for t in times:
            u = t / duration
            q = sample_quat(tsrc, qsrc, tsrc[0])  # hold idle frame 0, overlay gesture
            q = apply_ready(q, bone, 1.0)
            arm, fore, sh, hand = eval_keys(spec["keys"], u)
            vec = {"arm": arm, "fore": fore, "sh": sh, "hand": hand}[key_i]
            q = apply_wave_vec(q, vec)
            # normalize
            ln = math.sqrt(sum(c * c for c in q)) or 1
            quats.extend([c / ln for c in q])
        in_acc = append_f32(dst_js, dst_blob, times, len(times), 1, "SCALAR")
        out_acc = append_f32(dst_js, dst_blob, quats, len(times), 4, "VEC4")
        samplers.append({"input": in_acc, "output": out_acc, "interpolation": "LINEAR"})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": dst_nodes[bone], "path": "rotation"}})
    dst_js["animations"].append({"name": name, "samplers": samplers, "channels": channels})
    log(f"authored {name} ch={len(channels)} duration={duration}")
    return duration


def blend_pose(dst_js, dst_blob, a_js, a_blob, a_anim, b_js, b_blob, b_anim, name, frames, dst_nodes):
    times = [i / 30.0 for i in range(frames + 1)]
    bones = [n for n in dst_nodes if n.startswith("mixamorig:")]
    channels = []
    samplers = []
    for bone in bones:
        ta, qa = find_rotation_track(a_js, a_blob, a_anim, bone)
        tb, qb = find_rotation_track(b_js, b_blob, b_anim, bone)
        if ta is None or tb is None or bone not in dst_nodes:
            continue
        q0 = sample_quat(ta, qa, ta[0])
        q1 = sample_quat(tb, qb, tb[0])
        if sum(q0[i] * q1[i] for i in range(4)) < 0:
            q1 = tuple(-c for c in q1)
        quats = []
        for i, t in enumerate(times):
            u = i / frames
            u = u * u * (3 - 2 * u)
            q = tuple(q0[k] + (q1[k] - q0[k]) * u for k in range(4))
            ln = math.sqrt(sum(c * c for c in q)) or 1
            quats.extend([c / ln for c in q])
        in_acc = append_f32(dst_js, dst_blob, times, len(times), 1, "SCALAR")
        out_acc = append_f32(dst_js, dst_blob, quats, len(times), 4, "VEC4")
        samplers.append({"input": in_acc, "output": out_acc, "interpolation": "LINEAR"})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": dst_nodes[bone], "path": "rotation"}})
    dst_js["animations"].append({"name": name, "samplers": samplers, "channels": channels})
    log(f"blend {name} ch={len(channels)}")
    return times[-1]


def main():
    dst_js, dst_blob = load_glb(GLB)
    dst_nodes = node_index(dst_js)
    keep_spells = False
    dst_js["animations"] = []

    durations = {}
    loaded = {}
    for name, path in SOURCES.items():
        src_js, src_blob = load_glb(path)
        anim = src_js["animations"][0]
        plant = "xyz" if name in ("jump", "roll") else "xz"
        durations[name] = copy_animation(dst_js, dst_blob, src_js, bytes(src_blob), anim, name, dst_nodes, plant)
        loaded[name] = (src_js, src_blob, anim)

    idle_js, idle_blob, idle_anim = loaded["idle"]
    jump_js, jump_blob, jump_anim = loaded["jump"]
    roll_js, roll_blob, roll_anim = loaded["roll"]
    crouch_js, crouch_blob, crouch_anim = loaded["crouch_idle"]

    jt, _, _ = read_accessor(jump_js, bytes(jump_blob), jump_anim["samplers"][0]["input"])
    jump_dur = jt[-1]
    durations["jump_takeoff"] = slice_anim(dst_js, dst_blob, jump_js, bytes(jump_blob), jump_anim, "jump_takeoff", 0, jump_dur * 0.30, dst_nodes)
    durations["jump_air"] = slice_anim(dst_js, dst_blob, jump_js, bytes(jump_blob), jump_anim, "jump_air", jump_dur * 0.30, jump_dur * 0.62, dst_nodes)
    durations["jump_land"] = slice_anim(dst_js, dst_blob, jump_js, bytes(jump_blob), jump_anim, "jump_land", jump_dur * 0.62, jump_dur, dst_nodes)

    rt, _, _ = read_accessor(roll_js, bytes(roll_blob), roll_anim["samplers"][0]["input"])
    roll_dur = rt[-1]
    durations["roll_recover"] = slice_anim(dst_js, dst_blob, roll_js, bytes(roll_blob), roll_anim, "roll_recover", roll_dur * 0.62, roll_dur, dst_nodes)

    durations["crouch_enter"] = blend_pose(dst_js, dst_blob, idle_js, bytes(idle_blob), idle_anim, crouch_js, bytes(crouch_blob), crouch_anim, "crouch_enter", 10, dst_nodes)
    durations["crouch_exit"] = blend_pose(dst_js, dst_blob, crouch_js, bytes(crouch_blob), crouch_anim, idle_js, bytes(idle_blob), idle_anim, "crouch_exit", 10, dst_nodes)

    for name, spec in SPELLS.items():
        durations[name] = author_spell(dst_js, dst_blob, idle_js, bytes(idle_blob), idle_anim, name, spec, dst_nodes)

    meta = {}
    loops = {"idle", "walk", "run", "crouch_idle", "crouch_walk", "jump_air"}
    for name, dur in durations.items():
        rec = {"duration": round(dur, 4), "loop": name in loops}
        if name in SPELLS:
            rec["release"] = SPELLS[name]["release"]
            rec["releaseTime"] = round(SPELLS[name]["release"] * dur, 4)
        meta[name] = rec
    CLIPS_JSON.write_text(json.dumps(meta, indent=2))
    save_glb(GLB, dst_js, bytes(dst_blob))
    log("done " + ", ".join(a["name"] for a in dst_js["animations"]))


if __name__ == "__main__":
    main()
