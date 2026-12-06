"""Fit MakeHuman .mhclo garments onto the hm08 body inside Blender.

The nude body is the unmodified hm08 base mesh at 0.1 scale, so a garment
vertex is the weighted sum of three base vertices plus its stored offset.
Skin weights are interpolated from the same three body vertices, which keeps
every layer on the deformation of the skin underneath it.
"""
from __future__ import annotations

from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.kdtree import KDTree

BODY_VERTS = 13380
UNIT = 0.1


def parse_base(path: Path):
    """hm08 base.obj → vertex list in MakeHuman space plus helper group ranges."""
    verts = []
    groups: dict[str, set[int]] = {}
    current = "body"
    for line in path.read_text().splitlines():
        if line.startswith("v "):
            p = line.split()
            verts.append((float(p[1]), float(p[2]), float(p[3])))
        elif line.startswith("g "):
            current = line.split()[1]
        elif line.startswith("f "):
            bucket = groups.setdefault(current, set())
            for tok in line.split()[1:]:
                bucket.add(int(tok.split("/")[0]) - 1)
    return verts, groups


def to_blender(p, lift: float) -> Vector:
    return Vector((p[0] * UNIT, -p[2] * UNIT, p[1] * UNIT + lift))


class Base:
    """hm08 with helpers, expressed in the Blender space of the body object."""

    def __init__(self, base_obj: Path, body):
        raw, self.groups = parse_base(base_obj)
        world = [body.matrix_world @ v.co for v in body.data.vertices]
        floor = min(p.z for p in world)
        raw_floor = min(v[1] for v in raw[:BODY_VERTS])
        self.lift = floor - raw_floor * UNIT
        self.raw = raw
        self.co = [to_blender(v, self.lift) for v in raw]
        tree = KDTree(len(world))
        for i, p in enumerate(world):
            tree.insert(p, i)
        tree.balance()
        self.body_tree = tree
        self.body = body
        # hm08 index → body mesh vertex. UV seams duplicate vertices in the GLB,
        # every duplicate carries the same weights, so the nearest one is enough.
        self.hm_to_body = []
        worst = 0.0
        for i in range(BODY_VERTS):
            _, idx, dist = tree.find(self.co[i])
            worst = max(worst, dist)
            self.hm_to_body.append(idx)
        self.match_error = worst
        hm_tree = KDTree(BODY_VERTS)
        for i in range(BODY_VERTS):
            hm_tree.insert(self.co[i], i)
        hm_tree.balance()
        self.hm_tree = hm_tree
        self.body_hm = [hm_tree.find(p)[1] for p in world]
        names = {g.index: g.name for g in body.vertex_groups}
        self.body_weights = []
        for v in body.data.vertices:
            self.body_weights.append({names[g.group]: g.weight for g in v.groups if g.weight > 1e-5})

    def weights_at(self, hm: int, point: Vector | None = None) -> dict[str, float]:
        if hm < BODY_VERTS:
            return self.body_weights[self.hm_to_body[hm]]
        # Helper geometry has no skin weights: borrow them from the skin nearby.
        p = point if point is not None else self.co[hm]
        out: dict[str, float] = {}
        total = 0.0
        for _, idx, dist in self.body_tree.find_n(p, 8):
            k = 1.0 / (dist * dist + 1e-6)
            total += k
            for name, w in self.body_weights[idx].items():
                out[name] = out.get(name, 0.0) + w * k
        return {n: w / total for n, w in out.items()}


def parse_mhclo(path: Path) -> dict:
    info: dict = {"path": path, "verts": [], "delete": set(), "scale": {}, "tags": []}
    mode = None
    for raw in path.read_text(errors="replace").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("#"):
            low = line.lower()
            for key in ("author", "license"):
                if low.lstrip("# ").startswith(key):
                    info[key] = line.lstrip("# ")[len(key):].lstrip(": ").strip()
            continue
        head = line.split()[0]
        if head == "verts":
            mode = "verts"
            continue
        if head == "delete_verts":
            mode = "delete"
            continue
        if head[0].isalpha():
            # Some assets put header keys between "verts 0" and the table.
            if not (mode == "verts" and not info["verts"]):
                mode = None
            parts = line.split(None, 1)
            value = parts[1] if len(parts) > 1 else ""
            if head in ("x_scale", "y_scale", "z_scale"):
                a, b, ref = value.split()
                info["scale"]["xyz".index(head[0])] = (int(a), int(b), float(ref))
            elif head == "tag":
                info["tags"].append(value)
            else:
                info[head] = value
            continue
        nums = line.split()
        if mode == "verts":
            if len(nums) == 1:
                i = int(nums[0])
                info["verts"].append(((i, i, i), (1.0, 0.0, 0.0), (0.0, 0.0, 0.0)))
            elif len(nums) >= 9:
                info["verts"].append((
                    (int(nums[0]), int(nums[1]), int(nums[2])),
                    (float(nums[3]), float(nums[4]), float(nums[5])),
                    (float(nums[6]), float(nums[7]), float(nums[8])),
                ))
        elif mode == "delete":
            i = 0
            while i < len(nums):
                if i + 2 < len(nums) and nums[i + 1] == "-":
                    info["delete"].update(range(int(nums[i]), int(nums[i + 2]) + 1))
                    i += 3
                else:
                    info["delete"].add(int(nums[i]))
                    i += 1
    return info


def parse_obj(path: Path):
    verts, uvs, faces = [], [], []
    for line in path.read_text(errors="replace").splitlines():
        if line.startswith("v "):
            p = line.split()
            verts.append((float(p[1]), float(p[2]), float(p[3])))
        elif line.startswith("vt "):
            p = line.split()
            uvs.append((float(p[1]), float(p[2])))
        elif line.startswith("f "):
            face = []
            for tok in line.split()[1:]:
                bits = tok.split("/")
                vi = int(bits[0]) - 1
                ti = int(bits[1]) - 1 if len(bits) > 1 and bits[1] else -1
                face.append((vi, ti))
            faces.append(face)
    return verts, uvs, faces


def parse_mhmat(path: Path) -> dict:
    out = {}
    if not path.exists():
        return out
    for raw in path.read_text(errors="replace").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or line.startswith("//"):
            continue
        parts = line.split(None, 1)
        if len(parts) == 2:
            out[parts[0]] = parts[1].strip()
    return out


def fit_positions(info: dict, base: Base) -> list[Vector]:
    raw = base.raw
    scale = [1.0, 1.0, 1.0]
    for axis, (a, b, ref) in info["scale"].items():
        if ref > 1e-6:
            scale[axis] = abs(raw[a][axis] - raw[b][axis]) / ref
    out = []
    for (i0, i1, i2), (w0, w1, w2), (dx, dy, dz) in info["verts"]:
        a, b, c = raw[i0], raw[i1], raw[i2]
        p = (
            a[0] * w0 + b[0] * w1 + c[0] * w2 + dx * scale[0],
            a[1] * w0 + b[1] * w1 + c[1] * w2 + dy * scale[1],
            a[2] * w0 + b[2] * w1 + c[2] * w2 + dz * scale[2],
        )
        out.append(to_blender(p, base.lift))
    return out


def build_garment(name: str, mhclo_path: Path, base: Base, arm=None):
    """Create a fitted, skinned mesh object for one .mhclo asset."""
    info = parse_mhclo(mhclo_path)
    folder = mhclo_path.parent
    obj_verts, obj_uvs, obj_faces = parse_obj(folder / info["obj_file"])
    if len(obj_verts) != len(info["verts"]):
        raise RuntimeError(f"{name}: obj has {len(obj_verts)} verts, mhclo {len(info['verts'])}")
    co = fit_positions(info, base)
    drift = 0.0
    for p, o in zip(co, obj_verts):
        drift = max(drift, (p - to_blender(o, base.lift)).length)
    info["drift"] = drift

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(p) for p in co], [], [[vi for vi, _ in f] for f in obj_faces])
    mesh.update()
    if obj_uvs:
        layer = mesh.uv_layers.new(name="UVMap")
        k = 0
        for f in obj_faces:
            for _, ti in f:
                if ti >= 0:
                    layer.data[k].uv = obj_uvs[ti]
                k += 1
    for poly in mesh.polygons:
        poly.use_smooth = True
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)

    groups: dict[str, bpy.types.VertexGroup] = {}
    for vi, ((i0, i1, i2), (w0, w1, w2), _) in enumerate(info["verts"]):
        mix: dict[str, float] = {}
        for hm, w in ((i0, w0), (i1, w1), (i2, w2)):
            if abs(w) < 1e-6:
                continue
            for bone, bw in base.weights_at(hm, co[vi] if hm >= BODY_VERTS else None).items():
                mix[bone] = mix.get(bone, 0.0) + bw * w
        mix = {b: w for b, w in mix.items() if w > 1e-4}
        total = sum(mix.values()) or 1.0
        for bone, w in mix.items():
            g = groups.get(bone)
            if g is None:
                g = groups[bone] = ob.vertex_groups.new(name=bone)
            g.add([vi], w / total, "REPLACE")
    if arm is not None:
        ob.parent = arm
        mod = ob.modifiers.new("Armature", "ARMATURE")
        mod.object = arm
    info["material_info"] = parse_mhmat(folder / info["material"]) if info.get("material") else {}
    info["folder"] = folder
    return ob, info
