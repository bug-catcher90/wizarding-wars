"""Layer 1 (outfit, shoes, handwear, facewear, headwear) and Layer 2 (robes).

Every garment is a MakeHuman community asset fitted to the hm08 body with
mhfit, or built here (hat, vest cut, robe lining). The garments are layered in
the bind pose, the faces of each inner layer that a worn slot covers are split
into their own meshes, and wardrobe.json tells the runtime which meshes a
loadout shows. Nothing is cut or moved in the browser.
"""
from __future__ import annotations

import json
import math
import os
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import appearance
import layering
import looks
import mhfit
from common import OUT_DIR, ROOT

SRC = ROOT / "character" / "source" / "makehuman"
WARDROBE_JSON = OUT_DIR / "wardrobe.json"
ICON_DIR = ROOT / "public" / "ui" / "wardrobe"

ASSETS = {
    "Shirt": "elvs_male_shirt_tie_tucked1/elvs_male_shirt_tie_tucked1.mhclo",
    "Trousers": "mindfront_female_trousers_1/mindfront_female_trousers_1.mhclo",
    "Vest": "mindfront_knitted_sweater_01/mindfront_knitted_sweater_01.mhclo",
    "Boots": "culturalibre_male_boots/culturalibre_male_boots.mhclo",
    "Gloves": "toigo_gloves_short/toigo_gloves_short.mhclo",
    "GlassesFrame": "toigo_round_glasses_leopard/toigo_round_glasses_leopard.mhclo",
    "Robe": "mindfront_cardigan_long_open_front/mindfront_cardigan_long_open_front.mhclo",
}

# Which slot wears each exported mesh.
SLOT_OF = {
    "Shirt": "outfit",
    "Tie": "outfit",
    "Vest": "outfit",
    "Trousers": "outfit",
    "Boots": "shoes",
    "Gloves": "handwear",
    "GlassesFrame": "facewear",
    "GlassesLens": "facewear",
    "Hat": "headwear",
    "HatBand": "headwear",
    "Robe": "robes",
    "RobeLining": "robes",
    "RobeTrim": "robes",
    "RobeClasp": "robes",
    "Hood": "robes",
}

HEAD = "mixamorig:Head"


def log(msg: str) -> None:
    print(f"[wardrobe] {msg}", flush=True)


# ── mesh helpers ────────────────────────────────────────────────────────────


def weld(obj, dist=1e-5) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def loose_parts(obj) -> list[set[int]]:
    mesh = obj.data
    near = layering.neighbours(mesh)
    seen = [False] * len(mesh.vertices)
    parts = []
    for start in range(len(mesh.vertices)):
        if seen[start]:
            continue
        seen[start] = True
        stack = [start]
        part = set()
        while stack:
            a = stack.pop()
            part.add(a)
            for b in near[a]:
                if not seen[b]:
                    seen[b] = True
                    stack.append(b)
        parts.append(part)
    parts.sort(key=len, reverse=True)
    return parts


def bounds(obj, verts=None):
    mw = obj.matrix_world
    pts = [mw @ obj.data.vertices[i].co for i in (verts if verts is not None else range(len(obj.data.vertices)))]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def split_off(obj, face_test, name: str):
    """Move the faces that pass `face_test(face)` into a new object."""
    src = bmesh.new()
    src.from_mesh(obj.data)
    src.faces.ensure_lookup_table()
    picked = {f.index for f in src.faces if face_test(f)}
    if not picked:
        src.free()
        return None
    part = src.copy()
    part.faces.ensure_lookup_table()
    bmesh.ops.delete(part, geom=[f for f in part.faces if f.index not in picked], context="FACES")
    bmesh.ops.delete(src, geom=[f for f in src.faces if f.index in picked], context="FACES")
    new = obj.copy()
    new.data = obj.data.copy()
    new.name = name
    new.data.name = name
    bpy.context.collection.objects.link(new)
    part.to_mesh(new.data)
    src.to_mesh(obj.data)
    part.free()
    src.free()
    return new


def pin_to(obj, bone: str) -> None:
    for vg in list(obj.vertex_groups):
        obj.vertex_groups.remove(vg)
    vg = obj.vertex_groups.new(name=bone)
    vg.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")


def flat_material(name: str, color, roughness=0.8, metallic=0.0, alpha=1.0, two_sided=True):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1.0:
        mat.blend_method = "BLEND"
    mat.use_backface_culling = not two_sided
    return mat


def set_material(obj, mat) -> None:
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.material_index = 0


def weight_of(obj, vert, names) -> float:
    total = 0.0
    lookup = {g.index: g.name for g in obj.vertex_groups}
    for g in vert.groups:
        if any(n in lookup[g.group] for n in names):
            total += g.weight
    return total


# ── garment shaping ─────────────────────────────────────────────────────────


def subdivide(obj, levels=1) -> None:
    mod = obj.modifiers.new("Subdiv", "SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    mod.subdivision_type = "CATMULL_CLARK"
    mod.boundary_smooth = "PRESERVE_CORNERS"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)


V_APEX = 1.235
V_TOP = 1.435
V_HALF = 0.115


def cut_tie(tie) -> None:
    """The tie runs under the vest: keep what the V-neck shows."""
    bm = bmesh.new()
    bm.from_mesh(tie.data)
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector((0, 0, V_APEX - 0.02)), plane_no=Vector((0, 0, -1)), clear_outer=True)
    bm.to_mesh(tie.data)
    bm.free()
    tie.data.update()


def cut_vest(vest) -> None:
    """Knitted sweater → sleeveless V-neck vest."""
    bm = bmesh.new()
    bm.from_mesh(vest.data)

    for side in (1.0, -1.0):
        # Armhole: a plane across the shoulder cap, leaning in towards the armpit.
        point = Vector((0.142 * side, 0.0, 1.40))
        normal = Vector((0.96 * side, 0.0, 0.28)).normalized()
        geom = []
        for f in bm.faces:
            c = f.calc_center_median()
            if c.x * side > 0.09 and (c.z > 1.18 or c.x * side > 0.2):
                geom.append(f)
        # Ordered, not sets: the cut must come out the same on every build.
        geom += list(dict.fromkeys(e for f in geom for e in f.edges)) + list(dict.fromkeys(v for f in geom for v in f.verts))
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=point, plane_no=normal, clear_outer=True)

    apex = Vector((0.0, 0.0, V_APEX))
    for side in (1.0, -1.0):
        edge = Vector((V_HALF * side, 0.0, V_TOP - apex.z))
        normal = Vector((edge.z * side, 0.0, -edge.x * side)).normalized()
        geom = [f for f in bm.faces if f.calc_center_median().y < 0.0 and f.calc_center_median().z > 1.2]
        geom += list(dict.fromkeys(e for f in geom for e in f.edges)) + list(dict.fromkeys(v for f in geom for v in f.verts))
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=apex, plane_no=normal)
    inside = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.y > 0.0 or c.z < apex.z:
            continue
        half = V_HALF * (c.z - apex.z) / (V_TOP - apex.z)
        if abs(c.x) < half:
            inside.append(f)
    bmesh.ops.delete(bm, geom=inside, context="FACES")
    # The sweater's crew neck climbs the throat; a vest sits under the collar.
    neck = [f for f in bm.faces if f.calc_center_median().z > 1.385 and math.hypot(f.calc_center_median().x, f.calc_center_median().y - 0.005) < 0.082]
    bmesh.ops.delete(bm, geom=neck, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(vest.data)
    bm.free()
    vest.data.update()


def shape_robe(robe) -> None:
    """Cardigan → robe: longer skirt and bell sleeves."""
    mw = robe.matrix_world
    imw = mw.inverted()
    waist = 0.98
    for v in robe.data.vertices:
        p = mw @ v.co
        arm = weight_of(robe, v, ("ForeArm", "Hand"))
        if p.z < waist and arm < 0.2:
            t = (waist - p.z) / (waist - 0.264)
            p.z = waist - (waist - p.z) * 1.07
            flare = 1.0 + 0.10 * t * t
            p.x *= flare
            p.y = p.y * flare + 0.012 * t
        v.co = imw @ p
    for side in (1.0, -1.0):
        shoulder = Vector((0.168 * side, -0.025, 1.392))
        wrist = Vector((0.431 * side, -0.176, 1.063))
        axis = wrist - shoulder
        length = axis.length
        axis.normalize()
        for v in robe.data.vertices:
            p = mw @ v.co
            if p.x * side < 0.12 or weight_of(robe, v, ("Arm", "ForeArm", "Hand")) < 0.35:
                continue
            along = (p - shoulder).dot(axis)
            if along < -0.02:
                continue
            t = min(1.15, max(0.0, along / length))
            centre = shoulder + axis * along
            radial = p - centre
            # Cover the shirt from the shoulder; only the cuff bells out.
            widen = 1.0 + 0.06 * t + 0.68 * t * t
            p = centre + radial * widen + Vector((0.0, 0.0, -0.02 * t * t))
            v.co = imw @ p
    robe.data.update()


def inflate(obj, amount: float) -> None:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * amount
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def flatten_tie(tie, shirt_under) -> None:
    """Press the lower end of the tie thin against the shirt so the vest closes
    over it without a bump. Front stays in front of back."""
    tree, _ = layering.build_tree([shirt_under])
    mw = tie.matrix_world
    imw = mw.inverted()
    found = []
    for v in tie.data.vertices:
        p = mw @ v.co
        t = min(1.0, max(0.0, (V_APEX + 0.075 - p.z) / 0.055))
        if t <= 0.0:
            continue
        loc, nrm, _, _ = tree.find_nearest(p, 0.08)
        if loc is None:
            continue
        found.append((v, p, loc, nrm, (p - loc).dot(nrm), t * t * (3.0 - 2.0 * t)))
    if not found:
        return
    lo = min(f[4] for f in found)
    hi = max(f[4] for f in found)
    for v, p, loc, nrm, s, t in found:
        flat = 0.0015 + 0.003 * (s - lo) / max(hi - lo, 1e-6)
        v.co = imw @ (p + nrm * (flat - s) * t)
    tie.data.update()


def thin_at_neck(vest, body, floor=1.335, band=0.045, gap=0.0035) -> None:
    """The vest is loosened to hide the chest under it. Round the neck that
    bulk would swallow the shirt collar, so there it lies close to the body."""
    tree, _ = layering.build_tree([body])
    mw = vest.matrix_world
    imw = mw.inverted()
    for v in vest.data.vertices:
        p = mw @ v.co
        t = min(1.0, max(0.0, (p.z - floor) / band))
        if t <= 0.0 or abs(p.x) > 0.16:
            continue
        loc, nrm, _, _ = tree.find_nearest(p, 0.06)
        if loc is None or (p - loc).dot(nrm) <= gap:
            continue
        t = t * t * (3.0 - 2.0 * t)
        v.co = imw @ p.lerp(loc + nrm * gap, t)
    vest.data.update()


def armhole_rim_tree(vest, top=math.inf):
    """KD tree of the vest's armhole edge vertices below `top`."""
    from mathutils.kdtree import KDTree

    mw = vest.matrix_world
    used = {}
    for p in vest.data.polygons:
        for key in p.edge_keys:
            used[key] = used.get(key, 0) + 1
    rim = set()
    for (a, b), n in used.items():
        if n != 1:
            continue
        for i in (a, b):
            co = mw @ vest.data.vertices[i].co
            if abs(co.x) > 0.11 and 1.17 < co.z < top:
                rim.add(i)
    tree = KDTree(len(rim))
    for i in sorted(rim):
        tree.insert(mw @ vest.data.vertices[i].co, i)
    tree.balance()
    return tree


def armhole_band(vest, width=0.03, floor=1.29, fade=0.04) -> dict[int, float]:
    """Vertices of the vest within `width` of its armhole edges, with how
    close each is: 1 on the edge, 0 at `width`.

    Only the shoulder half counts, fading out towards `floor`: under the arm
    the sleeve runs out along the arm, and a vest edge that followed it there
    would flare into a wing."""
    from mathutils.kdtree import KDTree

    mw = vest.matrix_world
    tree = armhole_rim_tree(vest)
    out = {}
    for v in vest.data.vertices:
        co = mw @ v.co
        dist = tree.find(co)[2]
        amount = max(0.0, 1.0 - dist / width) * max(0.0, min(1.0, (co.z - floor) / fade))
        if amount > 0.0:
            out[v.index] = amount
    return out


def borrow_weights(src, dst, amount: dict[int, float]) -> None:
    """Blend the skin weights of `dst` towards those of the `src` surface
    under it, by `amount` per vertex.

    The vest and the shirt are fitted to the body separately, so around the
    shoulder their weights differ enough to slide the armhole edge into the
    sleeve when the arm comes down. Sharing weights at the edge locks it."""
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform

    mesh = src.data
    mesh.calc_loop_triangles()
    smw = src.matrix_world
    points = [smw @ v.co for v in mesh.vertices]
    tris = [tuple(t.vertices) for t in mesh.loop_triangles]
    tree = BVHTree.FromPolygons(points, tris)
    src_names = {g.index: g.name for g in src.vertex_groups}
    dst_names = {g.index: g.name for g in dst.vertex_groups}
    groups = {g.name: g for g in dst.vertex_groups}
    unit = (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
    dmw = dst.matrix_world
    for index, t in amount.items():
        v = dst.data.vertices[index]
        t = t * t * (3.0 - 2.0 * t)
        loc, _normal, face, _dist = tree.find_nearest(dmw @ v.co)
        corners = tris[face]
        bary = barycentric_transform(loc, *(points[i] for i in corners), *unit)
        theirs: dict[str, float] = {}
        for i, b in zip(corners, bary):
            for grp in mesh.vertices[i].groups:
                theirs[src_names[grp.group]] = theirs.get(src_names[grp.group], 0.0) + grp.weight * max(b, 0.0)
        scale = sum(theirs.values()) or 1.0
        own = {dst_names[grp.group]: grp.weight for grp in v.groups}
        own_scale = sum(own.values()) or 1.0
        for name in set(own) | set(theirs):
            w = own.get(name, 0.0) / own_scale * (1.0 - t) + theirs.get(name, 0.0) / scale * t
            if name not in groups:
                groups[name] = dst.vertex_groups.new(name=name)
            if w < 0.003:
                if name in own:
                    groups[name].remove([index])
            else:
                groups[name].add([index], w, "REPLACE")


def face_copy(obj, keep, name: str):
    """Copy of `obj` holding only the faces whose index passes `keep`."""
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.collection.objects.link(copy)
    layering.delete_faces(copy, {p.index for p in copy.data.polygons if not keep(p.index)})
    return copy


def relax(obj, rounds=8, factor=0.5) -> None:
    """Smooth away the anatomy a skin-tight asset copies from the body."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    inner = [v for v in bm.verts if not v.is_boundary]
    for _ in range(rounds):
        bmesh.ops.smooth_vert(bm, verts=inner, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def fit_skirt(robe, legs, top=0.90, clearance=0.035) -> None:
    """Widen the skirt so it hangs around both legs of the bind pose."""
    mw = robe.matrix_world
    imw = mw.inverted()
    step = 0.04
    rows = int(top / step) + 2
    leg_w = [0.0] * rows
    robe_w = [0.0] * rows
    robe_n = [0] * rows
    for obj in legs:
        for v in obj.data.vertices:
            p = obj.matrix_world @ v.co
            if p.z < top + step and abs(p.x) < 0.33:
                k = max(0, int(p.z / step))
                leg_w[k] = max(leg_w[k], abs(p.x))
    for v in robe.data.vertices:
        p = mw @ v.co
        if p.z < top + step and weight_of(robe, v, ("Arm", "Hand")) < 0.2:
            k = max(0, int(p.z / step))
            robe_w[k] = max(robe_w[k], abs(p.x))
            robe_n[k] += 1
    valid = [k for k in range(rows) if robe_w[k] > 0.05 and robe_n[k] >= 6]
    lowest = min(valid)
    gain = []
    for k in range(rows):
        j = max(k, lowest)
        g = (leg_w[j] + clearance) / robe_w[j] if robe_w[j] > 0.05 else 1.0
        gain.append(min(1.9, max(1.0, g)))
    for _ in range(3):
        gain = [max(gain[k], (gain[max(0, k - 1)] + gain[k] + gain[min(rows - 1, k + 1)]) / 3) for k in range(rows)]
    for v in robe.data.vertices:
        p = mw @ v.co
        if p.z >= top + step or weight_of(robe, v, ("Arm", "Hand")) >= 0.2:
            continue
        f = p.z / step
        k = max(0, min(rows - 2, int(f)))
        t = f - k
        g = gain[k] * (1 - t) + gain[k + 1] * t
        blend = min(1.0, max(0.0, (top + step - p.z) / 0.12))
        p.x *= 1.0 + (g - 1.0) * blend
        p.y = -0.01 + (p.y + 0.01) * (1.0 + (g - 1.0) * 0.5 * blend)
        v.co = imw @ p
    robe.data.update()
    log("skirt widening by height: " + " ".join(f"{g:.2f}" for g in gain))


def add_lining(obj, name: str, inset=0.0008):
    """Inward-facing copy, so the inside can carry its own colour."""
    lining = obj.copy()
    lining.data = obj.data.copy()
    lining.name = name
    lining.data.name = name
    bpy.context.collection.objects.link(lining)
    bm = bmesh.new()
    bm.from_mesh(lining.data)
    bm.normal_update()
    for v in bm.verts:
        if not v.is_boundary:
            v.co -= v.normal * inset
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(lining.data)
    bm.free()
    lining.data.update()
    return lining


def face_collar_out(shirt) -> int:
    """A folded collar shows the inside of the shirt cloth, so the asset's
    faces there point every which way. Turn them all away from the neck."""
    mw = shirt.matrix_world
    mw3 = mw.to_3x3()
    bm = bmesh.new()
    bm.from_mesh(shirt.data)
    zone = [f for f in bm.faces if (mw @ f.calc_center_median()).z > 1.33 and abs((mw @ f.calc_center_median()).x) < 0.14]
    if not zone:
        bm.free()
        return 0
    cx = sum((mw @ f.calc_center_median()).x for f in zone) / len(zone)
    cy = sum((mw @ f.calc_center_median()).y for f in zone) / len(zone)
    flipped = 0
    for f in zone:
        c = mw @ f.calc_center_median()
        out = Vector((c.x - cx, c.y - cy, 0.0))
        if out.length < 1e-6:
            continue
        out = out.normalized() + Vector((0.0, 0.0, 0.6))
        if (mw3 @ f.normal).dot(out) < 0.0:
            f.normal_flip()
            flipped += 1
    bm.to_mesh(shirt.data)
    bm.free()
    shirt.data.update()
    return flipped


def free_collar(shirt) -> None:
    """Cut the collar wings loose along their fold. Folded over the collar
    stand they share its unwrap, and the stand's shadow bakes onto them."""
    flap = collar_flap_verts(shirt)
    bm = bmesh.new()
    bm.from_mesh(shirt.data)
    wing = {f for f in bm.faces if all(v.index in flap for v in f.verts)}
    fold = [e for e in bm.edges if len(e.link_faces) == 2 and (e.link_faces[0] in wing) != (e.link_faces[1] in wing)]
    bmesh.ops.split_edges(bm, edges=fold)
    bm.to_mesh(shirt.data)
    bm.free()
    shirt.data.update()
    log(f"collar wings cut free along {len(fold)} fold edges")


def collar_flap_verts(shirt) -> set[int]:
    """Collar wings: shirt vertices that sit on top of another shirt surface."""
    tree, _ = layering.build_tree([shirt])
    mw = shirt.matrix_world
    mw3 = mw.to_3x3()
    out = set()
    for v in shirt.data.vertices:
        p = mw @ v.co
        if p.z < 1.33 or abs(p.x) > 0.13:
            continue
        n = (mw3 @ v.normal).normalized()
        hit = tree.ray_cast(p - n * 0.0015, -n, 0.03)
        if hit[0] is not None:
            out.add(v.index)
    return out


# ── hood ────────────────────────────────────────────────────────────────────


def spline(keys, t: float) -> float:
    """Smooth curve through (t, value) keys."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, a), (t1, b) in zip(keys, keys[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            return a + (b - a) * k * k * (3.0 - 2.0 * k)
    return keys[-1][1]


def copy_weights(src, dst, k=4) -> None:
    """Skin `dst` like the nearest vertices of `src`."""
    from mathutils.kdtree import KDTree

    tree = KDTree(len(src.data.vertices))
    smw = src.matrix_world
    for v in src.data.vertices:
        tree.insert(smw @ v.co, v.index)
    tree.balance()
    names = {g.index: g.name for g in src.vertex_groups}
    for vg in list(dst.vertex_groups):
        dst.vertex_groups.remove(vg)
    groups = {}
    dmw = dst.matrix_world
    for v in dst.data.vertices:
        total: dict[str, float] = {}
        weight_sum = 0.0
        for _co, index, dist in tree.find_n(dmw @ v.co, k):
            w = 1.0 / (dist + 0.004)
            weight_sum += w
            for grp in src.data.vertices[index].groups:
                total[names[grp.group]] = total.get(names[grp.group], 0.0) + grp.weight * w
        for name, w in total.items():
            w /= weight_sum
            if w < 0.01:
                continue
            if name not in groups:
                groups[name] = dst.vertex_groups.new(name=name)
            groups[name].add([v.index], w, "REPLACE")


def make_hood(robe, backing):
    """Hood worn down: a soft pouch of the robe's cloth from the nape to
    between the shoulder blades, shaped over whatever lies under it."""
    tree, _ = layering.build_tree(backing)
    mw = robe.matrix_world
    nape = max((mw @ v.co).z for v in robe.data.vertices if abs((mw @ v.co).x) < 0.03 and (mw @ v.co).y > 0.0)
    top = nape + 0.014
    nu, nv = 26, 34
    # Down the middle: height and how far the cloth stands off the back.
    # A rolled rim at the nape, a dip under it, then the bag of the hood.
    drop = [(0.0, -0.03), (0.07, 0.012), (0.16, -0.012), (0.27, -0.06), (0.55, -0.165), (0.85, -0.255), (1.0, -0.29)]
    lift = [(0.0, 0.004), (0.07, 0.05), (0.16, 0.074), (0.27, 0.04), (0.55, 0.062), (0.85, 0.03), (1.0, 0.004)]
    half = [(0.0, 0.1), (0.16, 0.128), (0.5, 0.108), (0.85, 0.055), (1.0, 0.01)]

    def back_at(x: float, z: float):
        hit = tree.ray_cast(Vector((x, 0.6, z)), Vector((0.0, -1.0, 0.0)), 1.0)
        return hit[0].y if hit[0] is not None else None

    rows = []
    for j in range(nv + 1):
        v = j / nv
        row = []
        for i in range(nu + 1):
            u = -1.0 + 2.0 * i / nu
            x = u * spline(half, v)
            z = top + spline(drop, v) - 0.03 * u * u * (1.0 - v)
            row.append([x, back_at(x, z), z, u, v])
        rows.append(row)
    # Past the side of the neck there is nothing behind the cloth: carry the
    # depth over from the row below.
    for j in range(nv - 1, -1, -1):
        for i in range(nu + 1):
            if rows[j][i][1] is None:
                rows[j][i][1] = rows[j + 1][i][1]
    for j in range(nv + 1):
        for i in range(nu + 1):
            if rows[j][i][1] is None:
                known = [r[1] for r in rows[j] if r[1] is not None]
                rows[j][i][1] = max(known) if known else 0.1
    for _ in range(2):
        smooth = [[r[1] for r in row] for row in rows]
        for j in range(nv + 1):
            for i in range(nu + 1):
                near = [smooth[b][a] for a in (i - 1, i, i + 1) for b in (j - 1, j, j + 1) if 0 <= a <= nu and 0 <= b <= nv]
                rows[j][i][1] = max(smooth[j][i], sum(near) / len(near))

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    grid = []
    for row in rows:
        line = []
        for x, y, z, u, v in row:
            round_off = (1.0 - u * u) ** 0.6
            folds = 0.011 * math.cos(3.0 * math.pi * u) * math.sin(math.pi * min(1.0, v * 1.15)) * (1.0 - u * u) * min(1.0, v / 0.25)
            off = 0.004 + (spline(lift, v) - 0.004) * round_off + folds
            line.append((bm.verts.new(Vector((x, y + off, z))), (0.5 + 0.5 * u, 1.0 - v)))
        grid.append(line)
    for j in range(nv):
        for i in range(nu):
            quad = (grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1])
            face = bm.faces.new([q[0] for q in quad])
            face.smooth = True
            for loop, q in zip(face.loops, quad):
                loop[uv_layer].uv = q[1]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Hood")
    bm.to_mesh(mesh)
    bm.free()
    hood = bpy.data.objects.new("Hood", mesh)
    bpy.context.collection.objects.link(hood)
    # Normals must face away from the back.
    centre_normal = mesh.polygons[(nv // 3) * nu + nu // 2].normal
    if centre_normal.y < 0.0:
        mesh.flip_normals()
    log(f"hood over robe: {layering.push_out(hood, [robe], margin=0.003, rounds=3)}")
    copy_weights(robe, hood)
    return hood


# ── hat ─────────────────────────────────────────────────────────────────────

HAT_SEGMENTS = 40


HAT_ORIGIN = Vector((0.0, -0.022, 1.634))
HAT_TILT = math.radians(-9.0)  # brim lower at the back


def hat_local(p):
    """A point in the hat's own frame: z is height above the brim."""
    ct, st = math.cos(HAT_TILT), math.sin(HAT_TILT)
    d = p - HAT_ORIGIN
    return Vector((d.x, d.y * ct + d.z * st, -d.y * st + d.z * ct))


def make_hat(body, hair):
    """Pointed felt hat built around this head and its hair, so nothing pokes out."""
    origin = HAT_ORIGIN
    ct, st = math.cos(HAT_TILT), math.sin(HAT_TILT)
    to_local = hat_local

    def to_world(q):
        return origin + Vector((q.x, q.y * ct - q.z * st, q.y * st + q.z * ct))

    pts = []
    for obj in (body, hair):
        if obj is None:
            continue
        mw = obj.matrix_world
        for v in obj.data.vertices:
            p = mw @ v.co
            if p.z > 1.5:
                pts.append(to_local(p))

    seg = HAT_SEGMENTS

    def hull(z_lo, z_hi):
        out = [0.0] * seg
        for q in pts:
            if z_lo <= q.z <= z_hi:
                a = math.atan2(q.y, q.x) % (2 * math.pi)
                r = math.hypot(q.x, q.y)
                k = int(a / (2 * math.pi) * seg) % seg
                for j in (k - 1, k, k + 1):
                    out[j % seg] = max(out[j % seg], r)
        return out

    def smooth(ring, passes=2):
        for _ in range(passes):
            ring = [max(ring[i], 0.25 * ring[i - 1] + 0.5 * ring[i] + 0.25 * ring[(i + 1) % seg]) for i in range(seg)]
        return ring

    band = smooth([r * 1.02 + 0.006 for r in hull(-0.03, 0.035)])
    mean_band = sum(band) / seg
    height = 0.37

    bm = bmesh.new()
    felt_faces = []

    def ring_verts(radii, centre: Vector, z_wave=None):
        out = []
        for i in range(seg):
            a = 2 * math.pi * (i + 0.5) / seg
            q = Vector((centre.x + radii[i] * math.cos(a), centre.y + radii[i] * math.sin(a), centre.z + (z_wave(a) if z_wave else 0.0)))
            out.append(bm.verts.new(to_world(q)))
        return out

    def bridge(a, b):
        for i in range(seg):
            felt_faces.append(bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i])))

    # Brim, from the outer edge in to the band.
    brim = []
    for s in (1.0, 0.8, 0.58, 0.36, 0.16, 0.0):
        radii = [band[i] + 0.118 * s * (1.0 + 0.06 * math.sin(3 * (2 * math.pi * i / seg) + 0.7)) for i in range(seg)]
        wave = (lambda a, s=s: 0.016 * s * s * math.sin(2 * a + 0.5) - 0.022 * s * s + 0.004 * s * math.sin(5 * a))
        brim.append(ring_verts(radii, Vector((0, 0, 0)), wave))
    for a, b in zip(brim, brim[1:]):
        bridge(a, b)

    # Crown: never tighter than the head and hair under it, then a bent cone.
    rings = [brim[-1]]
    steps = 16
    for k in range(1, steps + 1):
        t = k / steps
        z = height * (t - 0.10 * t ** 3)
        cover = hull(z - 0.012, z + 0.03)
        cone = (1.0 - t) ** 0.9
        slump = 1.0 + 0.05 * math.sin(9.0 * t + 0.8) * (1.0 - t)
        radii = []
        for i in range(seg):
            a = 2 * math.pi * (i + 0.5) / seg
            crumple = 1.0 + 0.035 * math.sin(3 * a + 7.0 * t) * math.sin(math.pi * t)
            radii.append(max(cover[i] * 1.02 + 0.007 if cover[i] > 0 else 0.0, band[i] * cone * slump * crumple, 0.004))
        radii = smooth(radii, 1)
        lean = Vector((0.018 * t * t, 0.13 * t ** 2.4, z))
        rings.append(ring_verts(radii, lean))
    for a, b in zip(rings, rings[1:]):
        bridge(a, b)
    tip = bm.verts.new(to_world(Vector((0.02, 0.145, height * 0.9 + 0.004))))
    last = rings[-1]
    for i in range(seg):
        felt_faces.append(bm.faces.new((last[i], last[(i + 1) % seg], tip)))

    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("Hat")
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    hat = bpy.data.objects.new("Hat", mesh)
    bpy.context.collection.objects.link(hat)

    # Band: a ribbon hugging the base of the crown, with a buckle at the front.
    bm = bmesh.new()
    lo_ring, mid_ring, hi_ring = [], [], []
    for i in range(seg):
        lo = hat.data.vertices[rings_index(5, i, seg)].co
        mid = hat.data.vertices[rings_index(6, i, seg)].co
        top = hat.data.vertices[rings_index(7, i, seg)].co
        hi = mid.lerp(top, 0.55)
        axis = to_world(Vector((0, 0, 0.02)))
        out_lo = (lo - axis)
        out_lo.z = 0
        out_lo.normalize()
        lo_ring.append(bm.verts.new(lo + out_lo * 0.003 + Vector((0, 0, 0.003))))
        mid_ring.append(bm.verts.new(mid + out_lo * 0.003))
        hi_ring.append(bm.verts.new(hi + out_lo * 0.003))
    for i in range(seg):
        j = (i + 1) % seg
        bm.faces.new((lo_ring[i], lo_ring[j], mid_ring[j], mid_ring[i]))
        bm.faces.new((mid_ring[i], mid_ring[j], hi_ring[j], hi_ring[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    band_mesh = bpy.data.meshes.new("HatBand")
    bm.to_mesh(band_mesh)
    bm.free()
    for poly in band_mesh.polygons:
        poly.use_smooth = True
    band_obj = bpy.data.objects.new("HatBand", band_mesh)
    bpy.context.collection.objects.link(band_obj)

    for obj in (hat, band_obj):
        pin_to(obj, HEAD)
    log(f"hat: band radius {mean_band:.3f}, {len(mesh.vertices)} verts")
    return hat, band_obj


def rings_index(ring: int, i: int, seg: int) -> int:
    return ring * seg + i


# ── build ───────────────────────────────────────────────────────────────────


def fit_garments(body) -> dict:
    base = mhfit.Base(SRC / "hm08_base.obj", body)
    log(f"hm08 match error {base.match_error:.2e} lift {base.lift:.5f}")
    if base.match_error > 1e-4:
        raise RuntimeError("body.glb is no longer the hm08 default mesh")
    out = {"__base__": base, "__delete__": {}}
    for name, rel in ASSETS.items():
        obj, info = mhfit.build_garment(name, SRC / rel, base, None)
        weld(obj)
        out[name] = obj
        out["__delete__"][name] = info["delete"]
        log(f"fit {name}: {len(obj.data.vertices)} verts, {len(obj.data.polygons)} faces, {info.get('license')} by {info.get('author')}")
    return out


def separate_parts(g: dict) -> None:
    shirt = g["Shirt"]
    parts = loose_parts(shirt)
    tie_part = None
    for part in parts[1:]:
        lo, hi = bounds(shirt, part)
        if abs(lo.x + hi.x) < 0.02 and hi.z - lo.z > 0.3:
            tie_part = part
    if tie_part is None:
        raise RuntimeError("shirt asset has no tie")
    g["Tie"] = split_off(shirt, lambda f: all(v.index in tie_part for v in f.verts), "Tie")
    # Cuff studs are dense little spheres that would sit inside the gloves.
    cloth = max(loose_parts(shirt), key=len)
    layering.delete_faces(shirt, {p.index for p in shirt.data.polygons if not all(i in cloth for i in p.vertices)})

    trousers = g["Trousers"]
    parts = loose_parts(trousers)
    part_of = {}
    for n, part in enumerate(parts):
        lo, hi = bounds(trousers, part)
        kind = 0
        if n > 0 and hi.x - lo.x > 0.25:
            kind = 1  # belt
        elif n > 0 and abs(lo.x + hi.x) < 0.05 and lo.y < -0.1 and len(part) < 60:
            kind = 2  # buckle
        for i in part:
            part_of[i] = kind
    for poly in trousers.data.polygons:
        poly.material_index = part_of[poly.vertices[0]]
    while len(trousers.data.materials) < 3:
        trousers.data.materials.append(None)

    robe = g["Robe"]
    parts = loose_parts(robe)

    def span(part):
        lo, hi = bounds(robe, part)
        return (hi - lo).length

    cloth = max(parts, key=span)
    g["RobeClasp"] = split_off(robe, lambda f: not all(v.index in cloth for v in f.verts), "RobeClasp")

    frame = g["GlassesFrame"]
    # The asset keeps its lenses in the top band of the UV square.
    uv = frame.data.uv_layers.active.data
    lens_faces = set()
    for poly in frame.data.polygons:
        v = sum(uv[i].uv.y for i in poly.loop_indices) / poly.loop_total
        if v > 0.675:
            lens_faces.add(poly.index)
    g["GlassesLens"] = split_off(frame, lambda f: f.index in lens_faces, "GlassesLens")
    log(f"glasses lens faces {len(lens_faces)}")
    for name in ("GlassesFrame", "GlassesLens"):
        if g.get(name):
            pin_to(g[name], HEAD)


def layer_garments(g: dict, body) -> None:
    shirt, tie, vest = g["Shirt"], g["Tie"], g["Vest"]
    trousers, boots, gloves = g["Trousers"], g["Boots"], g["Gloves"]
    robe, clasp = g["Robe"], g["RobeClasp"]

    cut_vest(vest)
    layering.smooth_borders(vest, rounds=5, pick=lambda p: p.z > 1.36 and p.y > 0.0)
    inflate(vest, 0.012)
    relax(vest, rounds=6)
    subdivide(vest)
    cut_tie(tie)

    log(f"shirt over body: {layering.push_out(shirt, [body], margin=0.002)}")
    log(f"gloves over body: {layering.push_out(gloves, [body], margin=0.0012)}")
    log(f"glove cuffs over shirt cuffs: {layering.push_out(gloves, [shirt], margin=0.002)}")
    log(f"trousers over shirt: {layering.push_out(trousers, [body, shirt], margin=0.003)}")
    log(f"boots over trousers: {layering.push_out(boots, [body, trousers], margin=0.003)}")
    log(f"tie over shirt: {layering.push_out(tie, [shirt], margin=0.002)}")

    # Collar wings keep the shape their author gave them: the vest goes under
    # them and the rest of the shirt goes under the vest.
    log(f"collar faces turned outwards: {face_collar_out(shirt)}")
    flap = collar_flap_verts(shirt)
    flap_faces = {p.index for p in shirt.data.polygons if all(i in flap for i in p.vertices)}
    log(f"collar flap: {len(flap)} verts, {len(flap_faces)} faces")
    under = face_copy(shirt, lambda i: i not in flap_faces, "ShirtUnderTmp")
    wings = face_copy(shirt, lambda i: i in flap_faces, "ShirtWingsTmp")
    flatten_tie(tie, under)
    log(f"vest over body: {layering.push_out(vest, [body, trousers], margin=0.006, rounds=6)}")
    relax(vest, rounds=2, factor=0.35)
    log(f"vest over body again: {layering.push_out(vest, [body, trousers], margin=0.004, rounds=6)}")
    mw = vest.matrix_world
    placket = {v.index for v in vest.data.vertices if abs((mw @ v.co).x) < 0.075 and (mw @ v.co).y < 0.0 and (mw @ v.co).z > 1.12}
    log(f"vest over tie: {layering.push_out(vest, [under, tie], margin=0.0045, rounds=4, only=placket)}")
    # The shirt's sleeve head is fuller than the vest's shoulder: without
    # this the armhole edge sinks into the sleeve.
    armhole = armhole_band(vest)
    log(f"vest armholes over sleeves: {layering.push_out(vest, [under], margin=0.006, rounds=6, only=set(armhole))}")
    thin_at_neck(vest, body)
    log(f"vest under collar: {layering.pull_in(vest, [wings], margin=0.004, where=lambda p: p.z > 1.33 and abs(p.x) < 0.15)}")
    body_verts = {v.index for v in shirt.data.vertices if v.index not in flap}
    # Under the arm the sleeve stands well clear of the vest and simply covers
    # its edge; dragging it down to the vest there would dent the sleeve.
    armpit = armhole_rim_tree(vest, top=1.33)
    clear = lambda p: armpit.find(p)[2] > 0.035
    log(f"shirt under vest: {layering.pull_in(shirt, [vest], margin=0.002, rounds=5, only=body_verts, feather=3, where=clear)}")
    log(f"shirt under its collar: {layering.pull_in(shirt, [wings], margin=0.009, only=body_verts, where=lambda p: p.z > 1.33)}")
    settled = face_copy(shirt, lambda i: i not in flap_faces, "ShirtSettledTmp")
    log(f"vest armholes clear of sleeves: {layering.push_out(vest, [settled], margin=0.003, rounds=4, only=set(armhole))}")
    borrow_weights(settled, vest, armhole_band(vest, width=0.06, floor=1.10, fade=0.02))
    bpy.data.objects.remove(settled, do_unlink=True)
    log(f"trousers under vest: {layering.pull_in(trousers, [vest], margin=0.002)}")
    log(f"vest edges smoothed: {layering.smooth_borders(vest, rounds=8)}")
    for tmp in (under, wings):
        bpy.data.objects.remove(tmp, do_unlink=True)

    shape_robe(robe)
    fit_skirt(robe, [body, trousers, boots])
    subdivide(robe)
    mw = robe.matrix_world
    # Leave the open cuff alone — pushing it off the hands tears the bell.
    cuff = {
        v.index
        for v in robe.data.vertices
        if weight_of(robe, v, ("Hand",)) > 0.4
        or ((mw @ v.co).z < 1.04 and abs((mw @ v.co).x) > 0.44)
    }
    keep = {v.index for v in robe.data.vertices if v.index not in cuff}
    shafts = boot_shells(boots)
    inner = [body, shirt, vest, trousers, shafts]
    log(f"robe over outfit: {layering.push_out(robe, inner, margin=0.008, rounds=8, only=keep)}")
    sleeve = {
        v.index
        for v in robe.data.vertices
        if v.index in keep and weight_of(robe, v, ("Arm", "ForeArm")) > 0.35
    }
    log(f"robe sleeves over shirt: {layering.push_out(robe, [shirt, gloves, body], margin=0.008, rounds=8, only=sleeve)}")
    wrap_sleeves(robe, [shirt, gloves, body])
    bpy.data.objects.remove(shafts, do_unlink=True)
    g["Hood"] = make_hood(robe, [robe, shirt, body])
    log(f"clasp moved forward {shift_clear(clasp, [vest, shirt, tie], Vector((0.0, -1.0, 0.0))) * 1000:.1f} mm")
    for name in ("Shirt", "Vest", "Trousers", "Gloves"):
        log(f"  {name} poking through robe: {layering.count_poking(g[name], [robe])}")
    log(f"  shirt poking through vest: {layering.count_poking(shirt, [vest])}")


def shift_clear(obj, inners, direction: Vector, margin=0.002, limit=0.03) -> float:
    """Slide a small rigid piece along `direction` until it clears the layers
    under it. Pushing its vertices one by one would crumple it."""
    tree, _ = layering.build_tree(inners)
    mw = obj.matrix_world
    need = 0.0
    for v in obj.data.vertices:
        p = mw @ v.co
        loc, nrm, _idx, _dist = tree.find_nearest(p, 0.05)
        if loc is None:
            continue
        s = (p - loc).dot(nrm)
        facing = nrm.dot(direction)
        if s < margin and facing > 0.3:
            need = max(need, (margin - s) / facing)
    need = min(need, limit)
    if need > 0.0:
        step = mw.inverted().to_3x3() @ (direction * need)
        for v in obj.data.vertices:
            v.co += step
        obj.data.update()
    return need


def boot_shells(boots):
    """Outward-facing wall of each boot shaft. The boots are double-walled, and
    the inner wall would push cloth into the boot instead of off it."""
    mw = boots.matrix_world
    mw3 = mw.to_3x3()
    copy = boots.copy()
    copy.data = boots.data.copy()
    copy.name = "BootShellsTmp"
    bpy.context.collection.objects.link(copy)
    doomed = set()
    for poly in copy.data.polygons:
        c = mw @ poly.center
        side = 1.0 if c.x > 0 else -1.0
        knee = Vector((0.158 * side, -0.032, 0.449))
        ankle = Vector((0.220 * side, 0.001, 0.074))
        t = (c.z - ankle.z) / (knee.z - ankle.z)
        axis = ankle.lerp(knee, t)
        out = c - axis
        out.z = 0.0
        if c.z < 0.12 or out.length < 1e-5 or (mw3 @ poly.normal).dot(out.normalized()) < 0.2:
            doomed.add(poly.index)
    layering.delete_faces(copy, doomed)
    return copy


def upper_copy(obj, floor: float, name: str):
    """The part of a robe that lies on the body; the skirt hangs free."""
    mw = obj.matrix_world
    copy = obj.copy()
    copy.data = obj.data.copy()
    copy.name = name
    bpy.context.collection.objects.link(copy)
    doomed = {p.index for p in copy.data.polygons if (mw @ p.center).z < floor}
    layering.delete_faces(copy, doomed)
    return copy


def wrap_sleeves(robe, inners) -> None:
    """Keep the sleeve on the arm: close at the shoulder, open at the cuff."""
    mw = robe.matrix_world
    imw = mw.inverted()
    tree, _ = layering.build_tree(inners)
    moved = 0
    for v in robe.data.vertices:
        arm = weight_of(robe, v, ("Arm", "ForeArm"))
        if arm < 0.35 or weight_of(robe, v, ("Hand",)) > 0.4:
            continue
        p = mw @ v.co
        loc, nrm, _idx, _dist = tree.find_nearest(p, 0.09)
        if loc is None:
            continue
        s = (p - loc).dot(nrm)
        t = min(1.0, max(0.0, weight_of(robe, v, ("ForeArm",))))
        gap = 0.007 + 0.045 * t * t
        slack = gap + 0.008 + 0.07 * t * t
        if s < gap:
            v.co = imw @ (loc + nrm * gap)
            moved += 1
        elif s > slack:
            v.co = imw @ (p + nrm * (gap - s) * 0.72)
            moved += 1
    robe.data.update()
    log(f"robe sleeves wrapped: {moved} verts")


def hide_sleeves_under_robes(obj, rules, cut=0.4) -> None:
    """Shirt sleeves are always under a worn robe, even if the bell hangs off."""
    bit = layering.SLOT_BIT["robes"]
    for poly in obj.data.polygons:
        w = max(weight_of(obj, obj.data.vertices[i], ("Arm", "ForeArm")) for i in poly.vertices)
        if w > cut:
            rules[poly.index] = layering.minimal_rules(list(rules[poly.index]) + [bit])


def sleeve_mouths(robe) -> list:
    """Edge of each bell sleeve: the arm inside it can be seen from the hand end."""
    mw = robe.matrix_world
    bm = bmesh.new()
    bm.from_mesh(robe.data)
    pts = [mw @ v.co for v in bm.verts if v.is_boundary and abs((mw @ v.co).x) > 0.3]
    bm.free()
    return pts


def collar_zone(p) -> bool:
    """Round the neck the layers overlap loosely and are seen from above, so
    nothing there is ever hidden."""
    return p.z > 1.355 and abs(p.x) < 0.15


def hide_static(inner, coverers, label: str) -> None:
    rules = layering.cover_rules(inner, {"outfit": coverers}, tight=0.03, keep=collar_zone)
    doomed = {i for i, r in enumerate(rules) if r}
    layering.delete_faces(inner, doomed)
    log(f"{label}: removed {len(doomed)} faces that are always covered")


def mask_and_split(g: dict, body, hair, arm, bind_mesh) -> dict:
    """Split every inner layer by the slots that hide it. Returns wardrobe.json."""
    base = g["__base__"]
    deletes = g["__delete__"]
    shirt, tie, vest, trousers = g["Shirt"], g["Tie"], g["Vest"], g["Trousers"]
    boots, gloves, robe = g["Boots"], g["Gloves"], g["Robe"]

    hide_static(shirt, [vest, trousers], "shirt under vest and trousers")
    hide_static(trousers, [vest], "trousers under vest")
    hide_static(tie, [vest], "tie under vest")

    upper = upper_copy(robe, 1.0, "RobeUpperTmp")
    bit = layering.SLOT_BIT
    plan = {
        "Body": {"outfit": [shirt, vest, trousers], "shoes": [boots], "handwear": [gloves], "robes": [upper]},
        "Shirt": {"handwear": [gloves], "robes": [upper]},
        "Vest": {"robes": [upper]},
        "Trousers": {"shoes": [boots], "robes": [upper]},
        "Tie": {"robes": [upper]},
        "Gloves": {"robes": [upper]},
    }
    tight = {"robes": 0.055, "outfit": 0.035, "shoes": 0.035, "handwear": 0.02}
    mouths = {"robes": sleeve_mouths(robe)}
    meta = {"slots": list(layering.SLOTS), "meshes": {}}
    sources = {"Body": body, **{k: g[k] for k in plan if k != "Body"}}
    all_rules = {}
    for name, coverers in plan.items():
        obj = sources[name]
        rules = layering.cover_rules(
            obj,
            coverers,
            tight_by_slot=tight,
            keep=None if name == "Body" else collar_zone,
            mouths=mouths,
            mouth_reach=0.018,
        )
        if name == "Shirt":
            hide_sleeves_under_robes(obj, rules)
        if name == "Body":
            # The garment authors list the skin each piece hides.
            by_slot = {
                "outfit": deletes["Shirt"] | deletes["Trousers"],
                "shoes": deletes["Boots"],
                "handwear": deletes["Gloves"],
            }
            for poly in obj.data.polygons:
                extra = [bit[s] for s, hidden in by_slot.items() if all(base.body_hm[i] in hidden for i in poly.vertices)]
                if extra:
                    rules[poly.index] = layering.minimal_rules(list(rules[poly.index]) + extra)
        all_rules[name] = layering.merge_rare_rules(rules)
    for name, rules in all_rules.items():
        pieces = layering.split_by_rules(sources[name], rules, name)
        slot = SLOT_OF.get(name, "body")
        for piece, key in pieces:
            bind_mesh(piece, arm, piece.name)
            meta["meshes"][piece.name] = {"slot": slot, "hide": list(key), "faces": len(piece.data.polygons)}
        log(f"{name}: {len(pieces)} pieces " + ", ".join(f"{p.name}:{len(p.data.polygons)}{list(k)}" for p, k in pieces))
    bpy.data.objects.remove(upper, do_unlink=True)
    for name, slot in SLOT_OF.items():
        if name in plan:
            continue
        obj = g.get(name)
        if obj is not None:
            meta["meshes"][name] = {"slot": slot, "hide": [], "faces": len(obj.data.polygons)}
    return meta


def join(objs) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()


# Linear colours. Meshes in a tint group take their colour from the material
# factor, so the game can recolour robes and accents per wizard.
ROBE_COLOR = (0.030, 0.030, 0.037)
ACCENT_COLOR = (0.38, 0.018, 0.028)
GOLD = (0.78, 0.56, 0.2)
TINT_GROUP = {"Robe": "robe", "Hood": "robe", "Hat": "robe", "RobeLining": "accent", "HatBand": "accent"}


def grey(v):
    return (v, v, v)


def look_wool(name: str, normal_map=None, map_strength=1.0, lo=0.55, hi=0.86):
    g = looks.Graph(name)
    cloud = g.noise(7.0, detail=3.0)
    fibre = g.noise(520.0, detail=2.0, rough=0.7)
    col = g.ramp(cloud, [(0.3, grey(lo)), (0.72, grey(hi))])
    col = g.mix(0.35, col, g.ramp(fibre, [(0.3, grey(0.62)), (0.7, grey(1.0))]), "MULTIPLY")
    g.color(col)
    g.surface(height=fibre, strength=0.22, distance=0.001, normal_map=normal_map, map_strength=map_strength)
    return g


def look_vest():
    g = looks.Graph("bake_vest")
    heather = g.noise(640.0, detail=2.0, rough=0.7)
    cloud = g.noise(9.0, detail=2.0)
    base = g.ramp(heather, [(0.28, (0.2, 0.205, 0.22)), (0.75, (0.34, 0.345, 0.365))])
    base = g.mix(0.3, base, g.ramp(cloud, [(0.3, grey(0.8)), (0.7, grey(1.0))]), "MULTIPLY")
    d = g.attribute("ww_stripe")
    k = 1.0 / 0.12
    crimson, gold = (0.36, 0.02, 0.03), (0.72, 0.46, 0.09)
    stripes = g.ramp(g.math("MULTIPLY", d, k), [
        (0.0, crimson), (0.026 * k, gold), (0.033 * k, crimson), (0.044 * k, crimson),
    ], constant=True)
    mask = g.ramp(g.math("MULTIPLY", d, k), [(0.0, grey(0.0)), (0.015 * k, grey(1.0)), (0.044 * k, grey(0.0))], constant=True)
    col = g.mix(mask, base, g.mix(0.25, stripes, base, "MULTIPLY"))
    rib = g.attribute("ww_edge")
    col = g.mix(g.ramp(g.math("MULTIPLY", rib, k), [(0.0, grey(0.22)), (0.016 * k, grey(0.0))]), col, grey(0.0))
    g.color(col)
    g.surface(height=heather, strength=0.2, distance=0.001, normal_map=SRC / "mindfront_knitted_sweater_01" / "Knitted_Sweater_01_NRM.jpg", map_strength=1.6)
    return g


def look_shirt():
    g = looks.Graph("bake_shirt")
    weave = g.noise(900.0, detail=2.0, rough=0.6)
    cloud = g.noise(14.0, detail=2.0)
    col = g.ramp(cloud, [(0.3, (0.80, 0.80, 0.78)), (0.7, (0.93, 0.93, 0.91))])
    g.color(col)
    g.surface(height=weave, strength=0.12, distance=0.0006)
    return g


def look_tie():
    g = looks.Graph("bake_tie")
    x, z = g.position(0), g.position(2)
    diag = g.math("FRACT", g.math("MULTIPLY", g.math("ADD", x, z), 30.0))
    col = g.ramp(diag, [
        (0.0, (0.40, 0.015, 0.022)), (0.50, (0.74, 0.47, 0.08)), (0.60, (0.40, 0.015, 0.022)),
        (0.66, (0.74, 0.47, 0.08)), (0.76, (0.40, 0.015, 0.022)),
    ], constant=True)
    twill = g.noise(1100.0, detail=1.0, stretch=(1.0, 1.0, 0.25), rot=(0.0, 0.78, 0.0))
    g.color(g.mix(0.18, col, g.ramp(twill, [(0.3, grey(0.6)), (0.7, grey(1.0))]), "MULTIPLY"))
    g.surface(height=twill, strength=0.15, distance=0.0005)
    return g


def look_trousers():
    out = []
    g = looks.Graph("bake_trousers")
    fibre = g.noise(700.0, detail=2.0, rough=0.7)
    stripe = g.math("FRACT", g.math("MULTIPLY", g.position(0), 52.0))
    col = g.ramp(fibre, [(0.3, (0.030, 0.031, 0.036)), (0.72, (0.062, 0.064, 0.074))])
    # A faint chalk stripe keeps the wool from reading as flat black.
    col = g.mix(g.ramp(stripe, [(0.0, grey(0.0)), (0.9, grey(0.0)), (0.95, grey(0.35)), (1.0, grey(0.0))]), col, (0.16, 0.16, 0.18))
    g.color(col)
    g.surface(height=fibre, strength=0.18, distance=0.0008, normal_map=SRC / "mindfront_female_trousers_1" / "F_Trousers_01_NRM.jpg", map_strength=1.2)
    out.append(g)
    belt = looks.Graph("bake_belt")
    grain = belt.noise(260.0, detail=3.0)
    belt.color(belt.ramp(grain, [(0.3, (0.07, 0.035, 0.018)), (0.75, (0.16, 0.085, 0.04))]))
    belt.surface(height=grain, strength=0.3, distance=0.001)
    out.append(belt)
    buckle = looks.Graph("bake_buckle")
    buckle.color((0.72, 0.52, 0.2))
    out.append(buckle)
    return out


def look_leather(name: str, dark, light, sole=False, scale=240.0):
    g = looks.Graph(name)
    grain = g.noise(scale, detail=4.0, rough=0.6)
    patch = g.noise(11.0, detail=3.0)
    col = g.ramp(patch, [(0.25, dark), (0.75, light)])
    col = g.mix(0.4, col, g.ramp(grain, [(0.3, grey(0.55)), (0.75, grey(1.0))]), "MULTIPLY")
    if sole:
        z = g.position(2)
        col = g.mix(g.ramp(z, [(0.0, grey(1.0)), (0.016, grey(1.0)), (0.021, grey(0.0))]), col, (0.012, 0.011, 0.010))
    g.color(col)
    g.surface(height=grain, strength=0.35, distance=0.0012)
    return g


def dress(g: dict) -> None:
    """Bake every garment's look and give it its final material."""
    robe, hood, hat = g["Robe"], g["Hood"], g["Hat"]
    vest, shirt, tie, trousers = g["Vest"], g["Shirt"], g["Tie"], g["Trousers"]
    boots, gloves = g["Boots"], g["Gloves"]

    free_collar(shirt)
    for obj in (shirt, tie, boots, gloves, hat):
        looks.smart_uv(obj)

    looks.edge_distance(vest, "ww_edge")
    looks.edge_distance(vest, "ww_stripe", pick=lambda p: p.z < 1.05 or (abs(p.x) < 0.14 and p.z > 1.2))

    def one(obj, key, graphs, size, **kw):
        graphs = graphs if isinstance(graphs, list) else [graphs]
        looks.assign(obj, graphs)
        if len(graphs) == 1:
            for poly in obj.data.polygons:
                poly.material_index = 0
        return looks.bake(obj, key, graphs, size, spec=key, **kw)

    cardigan = SRC / "mindfront_cardigan_long_open_front" / "F_Cardigan_Long_Open_Front_NRM_folds.jpg"
    base, normal = one(robe, "robe", look_wool("bake_robe", cardigan, 1.3), 2048, ao=0.85, normal_size=1024)
    set_material(robe, looks.final_material("RobeCloth", base, normal, factor=ROBE_COLOR, roughness=0.86, sheen=0.13, sheen_tint=(0.6, 0.62, 0.7), two_sided=False))
    g["__robe_base__"] = base

    base, normal = one(hood, "hood", look_wool("bake_hood"), 1024, ao=0.85, normal_size=512)
    set_material(hood, looks.final_material("HoodCloth", base, normal, factor=ROBE_COLOR, roughness=0.86, sheen=0.13, sheen_tint=(0.6, 0.62, 0.7)))

    base, normal = one(hat, "hat", look_wool("bake_hat", lo=0.6, hi=0.9), 1024, ao=0.8, normal_size=512)
    set_material(hat, looks.final_material("HatFelt", base, normal, factor=ROBE_COLOR, roughness=0.9, sheen=0.13, sheen_tint=(0.6, 0.62, 0.7)))

    base, normal = one(vest, "vest", look_vest(), 1024)
    set_material(vest, looks.final_material("VestKnit", base, normal, roughness=0.92, sheen=0.25))

    base, normal = one(shirt, "shirt", look_shirt(), 1024, normal_size=512, ao=0.4, ao_distance=0.03)
    set_material(shirt, looks.final_material("ShirtCotton", base, normal, roughness=0.72))

    base, normal = one(tie, "tie", look_tie(), 512, ao=0.5)
    set_material(tie, looks.final_material("TieSilk", base, normal, roughness=0.42, sheen=0.3))

    base, normal = one(trousers, "trousers", look_trousers(), 1024)
    set_material(trousers, looks.final_material("TrouserWool", base, normal, roughness=0.84))

    base, normal = one(boots, "boots", look_leather("bake_boots", (0.05, 0.024, 0.012), (0.13, 0.066, 0.03), sole=True), 1024, ao=0.9)
    set_material(boots, looks.final_material("BootLeather", base, normal, roughness=0.5))

    base, normal = one(gloves, "gloves", look_leather("bake_gloves", (0.16, 0.085, 0.035), (0.30, 0.17, 0.075), scale=420.0), 1024, ao=0.85, normal_size=512)
    set_material(gloves, looks.final_material("GloveLeather", base, normal, roughness=0.58))


def finish_robe(g: dict) -> None:
    """Lining in the accent colour and gold piping round every edge of the robe."""
    robe = g["Robe"]
    lining = add_lining(robe, "RobeLining")
    set_material(lining, looks.final_material("RobeLining", g["__robe_base__"], None, factor=ACCENT_COLOR, roughness=0.5, sheen=0.25, sheen_tint=(1.0, 0.7, 0.7), two_sided=False))
    g["RobeLining"] = lining
    mesh = robe.data
    border = set()
    edge_use: dict[tuple[int, int], int] = {}
    for poly in mesh.polygons:
        for a, b in poly.edge_keys:
            edge_use[(a, b)] = edge_use.get((a, b), 0) + 1
    for (a, b), n in edge_use.items():
        if n == 1:
            border.update((a, b))
    trim_faces = {p.index for p in mesh.polygons if any(i in border for i in p.vertices)}
    trim = split_off(robe, lambda f: f.index in trim_faces, "RobeTrim")
    set_material(trim, flat_material("GoldTrim", GOLD, roughness=0.38, metallic=0.75))
    g["RobeTrim"] = trim
    set_material(g["RobeClasp"], flat_material("GoldClasp", GOLD, roughness=0.3, metallic=0.85))


def build_wardrobe(arm, body, hair, bind_mesh, field) -> dict:
    g = fit_garments(body)
    separate_parts(g)
    layer_garments(g, body)
    hat, band = make_hat(body, hair)
    g["Hat"], g["HatBand"] = hat, band
    dress(g)
    finish_robe(g)
    set_material(band, flat_material("HatBand", ACCENT_COLOR, roughness=0.5))
    set_material(g["GlassesFrame"], flat_material("GlassesGold", GOLD, roughness=0.28, metallic=0.85))
    set_material(g["GlassesLens"], flat_material("GlassesLens", (0.75, 0.88, 0.95), roughness=0.05, alpha=0.14))
    for name in SLOT_OF:
        bind_mesh(g[name], arm, name)
    appearance.make_eyes(g["__base__"], arm, bind_mesh)
    hair_meta = appearance.make_hair(g["__base__"], arm, bind_mesh, hat_local, [g["Robe"], g["Hood"]], under=[g["Vest"], g["Shirt"]])
    meta = mask_and_split(g, body, hair, arm, bind_mesh)
    for name, rec in meta["meshes"].items():
        root = name.split("_p")[0]
        if root in TINT_GROUP:
            rec["tint"] = TINT_GROUP[root]
    sole = min((g["Boots"].matrix_world @ v.co).z for v in g["Boots"].data.vertices)
    meta["lift"] = {"shoes": round(max(0.0, -sole), 4)}
    figure = [o for o in bpy.data.objects if o.type == "MESH" and o.parent == arm]
    appearance.add_gender_keys(figure, field)
    meta["appearance"] = {
        "genders": {g_: {"shape": appearance.GENDERS[g_][1], "scale": round(field.scale[g_], 5)} for g_ in appearance.GENDERS},
        "hair": hair_meta,
    }
    WARDROBE_JSON.write_text(json.dumps(meta, indent=1))
    log(f"wrote {WARDROBE_JSON}")
    return meta


def show_loadout(meta: dict, worn) -> None:
    """Hide meshes in renders the way the runtime does for a loadout."""
    mask = 0
    for s in worn:
        mask |= layering.SLOT_BIT[s]
    for name, rec in meta["meshes"].items():
        obj = bpy.data.objects.get(name)
        if obj is None:
            continue
        visible = rec["slot"] == "body" or rec["slot"] in worn
        if visible and any((mask & m) == m for m in rec["hide"]):
            visible = False
        obj.hide_render = not visible
    appearance.show_hair(meta["appearance"]["hair"], os.environ.get("WW_HAIR", "buzz"), worn)


def render_previews(out_dir: Path, views, hide=(), size=(520, 760), target=(0, 0, 0.9), dist=3.4, tag="pv") -> None:
    scn = bpy.context.scene
    scn.render.engine = "CYCLES"
    scn.cycles.samples = 24
    scn.cycles.use_denoising = False
    scn.render.resolution_x, scn.render.resolution_y = size
    scn.render.film_transparent = False
    world = bpy.data.worlds.get("pv") or bpy.data.worlds.new("pv")
    scn.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.42, 0.44, 0.5, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    sun = bpy.data.objects.get("pv_sun")
    if sun is None:
        light = bpy.data.lights.new("pv_sun", "SUN")
        light.energy = 3.0
        sun = bpy.data.objects.new("pv_sun", light)
        scn.collection.objects.link(sun)
    cam = bpy.data.objects.get("pv_cam")
    if cam is None:
        data = bpy.data.cameras.new("pv_cam")
        data.lens = 70
        cam = bpy.data.objects.new("pv_cam", data)
        scn.collection.objects.link(cam)
    scn.camera = cam
    if hide:
        for o in bpy.data.objects:
            if o.type == "MESH":
                o.hide_render = any(o.name.startswith(h) for h in hide)
    dirs = {"front": (0, -1), "back": (0, 1), "side": (1, 0), "q": (0.7, -0.7), "qb": (0.7, 0.7), "left": (-1, 0)}
    tgt = Vector(target)
    for v in views:
        d = dirs[v]
        cam.location = tgt + Vector((d[0], d[1], 0.12)).normalized() * dist
        cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
        sun.rotation_euler = (math.radians(55), 0, math.atan2(d[0], -d[1]) + math.radians(-30))
        scn.render.filepath = str(out_dir / f"{tag}_{v}.png")
        bpy.ops.render.render(write_still=True)


PREVIEW_SETS = {
    "nude": (),
    "outfit": ("outfit", "shoes", "handwear", "facewear", "headwear"),
    "full": layering.SLOTS,
    "robe": ("robes",),
    "noshoes": ("outfit", "robes"),
}


def preview_sheets(meta: dict, out_dir: Path) -> None:
    """WW_PREVIEW_SETS='full:front,q,back@0,0,0.9,3.4;outfit:front' renders loadouts."""
    out_dir.mkdir(parents=True, exist_ok=True)
    spec = os.environ.get("WW_PREVIEW_SETS", "full:front,q,back;outfit:front,q,back")
    for n, item in enumerate(spec.split(";")):
        frame = None
        if "@" in item:
            item, frame = item.split("@")
        name, views = item.split(":")
        show_loadout(meta, PREVIEW_SETS[name])
        kwargs = {}
        if frame:
            x, y, z, d = (float(v) for v in frame.split(","))
            kwargs = {"target": (x, y, z), "dist": d}
        render_previews(out_dir, views.split(","), tag=f"{n}_{name}", **kwargs)


ICON_VIEW = {
    "headwear": (0.45, -1.0, 0.18),
    "facewear": (0.35, -1.0, 0.1),
    "handwear": (-0.2, -1.0, 0.9),
    "robes": (0.35, -1.0, 0.12),
    "outfit": (0.35, -1.0, 0.12),
    "shoes": (0.95, -0.55, 0.22),
}


def render_icons(meta: dict, size=320) -> None:
    """One picture per slot for the gear menu, rendered from the real meshes."""
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    scn = bpy.context.scene
    scn.render.engine = "CYCLES"
    scn.cycles.samples = 64
    scn.cycles.use_denoising = False
    scn.render.film_transparent = True
    scn.render.resolution_x = scn.render.resolution_y = size
    scn.render.image_settings.file_format = "PNG"
    scn.render.image_settings.color_mode = "RGBA"
    scn.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.get("icons") or bpy.data.worlds.new("icons")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.86, 0.8, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.1
    scn.world = world
    lights = []
    for name, energy, rot in (("icon_key", 4.0, (0.9, 0.0, -0.7)), ("icon_rim", 2.5, (1.2, 0.0, 2.6))):
        data = bpy.data.lights.new(name, "SUN")
        data.energy = energy
        obj = bpy.data.objects.new(name, data)
        obj.rotation_euler = rot
        scn.collection.objects.link(obj)
        lights.append(obj)
    cam_data = bpy.data.cameras.new("icon_cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("icon_cam", cam_data)
    scn.collection.objects.link(cam)
    scn.camera = cam
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    was = {o.name: o.hide_render for o in meshes}
    for slot, view in ICON_VIEW.items():
        names = {n for n, rec in meta["meshes"].items() if rec["slot"] == slot}
        lo = Vector((1e9, 1e9, 1e9))
        hi = Vector((-1e9, -1e9, -1e9))
        for o in meshes:
            o.hide_render = o.name not in names
            if o.name in names:
                for v in o.data.vertices:
                    p = o.matrix_world @ v.co
                    if slot == "handwear" and p.x < 0.0:
                        continue  # one glove fills the picture
                    lo = Vector((min(lo.x, p.x), min(lo.y, p.y), min(lo.z, p.z)))
                    hi = Vector((max(hi.x, p.x), max(hi.y, p.y), max(hi.z, p.z)))
        centre = (lo + hi) / 2
        d = Vector(view).normalized()
        cam.location = centre + d * 4.0
        cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
        right = Vector((0, 0, 1)).cross(d).normalized()
        up = d.cross(right)
        ext = hi - lo
        corners = [Vector((sx * ext.x, sy * ext.y, sz * ext.z)) / 2 for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
        cam_data.ortho_scale = 2.16 * max(max(abs(c.dot(right)), abs(c.dot(up))) for c in corners)
        scn.render.filepath = str(ICON_DIR / f"{slot}.png")
        bpy.ops.render.render(write_still=True)
    for o in meshes:
        o.hide_render = was[o.name]
    for obj in lights + [cam]:
        bpy.data.objects.remove(obj, do_unlink=True)
    scn.render.film_transparent = False
    log(f"icons in {ICON_DIR}")
