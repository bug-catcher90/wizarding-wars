"""Layer garments in the bind pose: keep outer layers outside inner ones and
work out which faces of an inner layer can never be seen under a set of
worn slots, so they can be hidden instead of poking through."""
from __future__ import annotations

import math
from itertools import combinations

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SLOTS = ("outfit", "shoes", "handwear", "robes", "headwear", "facewear")
SLOT_BIT = {name: 1 << i for i, name in enumerate(SLOTS)}


def world_mesh(obj):
    mw = obj.matrix_world
    verts = [mw @ v.co for v in obj.data.vertices]
    polys = [tuple(p.vertices) for p in obj.data.polygons]
    return verts, polys


def build_tree(objs):
    """One BVH over several objects. Returns the tree and the set of polygon
    indices that touch an open border, where 'inside' is not defined."""
    verts: list[Vector] = []
    polys: list[tuple[int, ...]] = []
    border: set[int] = set()
    for obj in objs:
        v, p = world_mesh(obj)
        base_v = len(verts)
        base_p = len(polys)
        verts.extend(v)
        polys.extend(tuple(i + base_v for i in poly) for poly in p)
        edge_use: dict[tuple[int, int], list[int]] = {}
        for pi, poly in enumerate(p):
            n = len(poly)
            for k in range(n):
                a, b = poly[k], poly[(k + 1) % n]
                edge_use.setdefault((min(a, b), max(a, b)), []).append(pi)
        for users in edge_use.values():
            if len(users) == 1:
                border.add(users[0] + base_p)
    return BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0), border


def neighbours(mesh):
    out = [[] for _ in mesh.vertices]
    for e in mesh.edges:
        a, b = e.vertices
        out[a].append(b)
        out[b].append(a)
    return out


def push_out(outer, inners, margin=0.004, reach=0.06, rounds=4, only=None, max_shift=0.05):
    """Move vertices of `outer` so the mesh clears every inner surface by `margin`."""
    tree, border = build_tree(inners)
    mesh = outer.data
    mw = outer.matrix_world
    imw = mw.inverted()
    near = neighbours(mesh)
    moved_total = 0
    start = [mw @ v.co for v in mesh.vertices]
    for _ in range(rounds):
        world = [mw @ v.co for v in mesh.vertices]
        disp = [Vector((0.0, 0.0, 0.0)) for _ in world]

        def need(p):
            loc, nrm, idx, dist = tree.find_nearest(p, reach)
            if loc is None:
                return None
            delta = p - loc
            s = delta.dot(nrm)
            lateral = (delta - nrm * s).length
            if idx in border and lateral > 0.002:
                return None
            if s >= margin:
                return None
            if s < -reach * 0.8:
                return None
            return (loc + nrm * margin) - p

        for i, p in enumerate(world):
            if only is not None and i not in only:
                continue
            d = need(p)
            if d is not None:
                disp[i] = d
        for poly in mesh.polygons:
            if only is not None and not all(i in only for i in poly.vertices):
                continue
            centre = sum((world[i] for i in poly.vertices), Vector()) / len(poly.vertices)
            d = need(centre)
            if d is None:
                continue
            for i in poly.vertices:
                if d.length > disp[i].length:
                    disp[i] = d
        # Feather the correction so a pushed vertex does not leave a dent ring.
        for _s in range(2):
            nxt = [d.copy() for d in disp]
            for i, d in enumerate(disp):
                if not near[i]:
                    continue
                avg = sum((disp[j] for j in near[i]), Vector()) / len(near[i])
                if avg.length > d.length:
                    nxt[i] = d.lerp(avg, 0.6)
            disp = nxt
        moved = 0
        for i, d in enumerate(disp):
            if only is not None and i not in only:
                continue
            if d.length > 1e-5:
                # A vertex never travels far: a wrong-facing inner wall must
                # not be able to drag cloth away round after round.
                total = world[i] + d - start[i]
                if total.length > max_shift:
                    total = total.normalized() * max_shift
                mesh.vertices[i].co = imw @ (start[i] + total)
                moved += 1
        moved_total += moved
        if not moved:
            break
    mesh.update()
    return moved_total


def pull_in(inner, outers, margin=0.003, reach=0.05, rounds=3, where=None, only=None, feather=0, max_shift=None):
    """Move vertices of `inner` inside the outer surface (used for tucked hems).

    `feather` rings of untouched neighbours follow part of the way, so the
    cloth slopes under the outer edge instead of stepping down beside it.
    A vertex that would have to travel further than `max_shift` stays: cloth
    standing that far off the outer layer covers it, and dragging it down
    would only dent it."""
    tree, border = build_tree(outers)
    mesh = inner.data
    mw = inner.matrix_world
    imw = mw.inverted()
    moved_total = 0
    start = [v.co.copy() for v in mesh.vertices]
    for _ in range(rounds):
        moved = 0
        for v in mesh.vertices:
            p = mw @ v.co
            if where is not None and not where(p):
                continue
            if only is not None and v.index not in only:
                continue
            loc, nrm, idx, dist = tree.find_nearest(p, reach)
            if loc is None:
                continue
            delta = p - loc
            s = delta.dot(nrm)
            lateral = (delta - nrm * s).length
            if idx in border and lateral > 0.002:
                continue
            if s <= -margin:
                continue
            if max_shift is not None and s + margin > max_shift:
                continue
            v.co = imw @ (loc - nrm * margin)
            moved += 1
        moved_total += moved
        if not moved:
            break
    if feather:
        near = neighbours(mesh)
        disp = [v.co - start[v.index] for v in mesh.vertices]
        fixed = {i for i, d in enumerate(disp) if d.length > 1e-6}
        for _ in range(feather):
            nxt = {}
            for i, d in enumerate(disp):
                if i in fixed or not near[i]:
                    continue
                if only is not None and i not in only:
                    continue
                avg = sum((disp[j] for j in near[i]), Vector()) / len(near[i])
                if avg.length > 1e-6:
                    nxt[i] = avg * 0.85
            for i, d in nxt.items():
                disp[i] = d
            fixed |= set(nxt)
        for v in mesh.vertices:
            v.co = start[v.index] + disp[v.index]
    mesh.update()
    return moved_total


def smooth_borders(obj, rounds=6, factor=0.5, pick=None, corner=math.radians(75)) -> int:
    """Straighten the open edges of a garment along themselves. Pushing layers
    apart moves edge vertices by different amounts, which leaves a hem wavy.
    A vertex whose two edge neighbours meet sharper than `corner` is a real
    corner of the pattern and stays."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    mw = obj.matrix_world
    chain = {}
    for v in bm.verts:
        if not v.is_boundary:
            continue
        nb = [e.other_vert(v) for e in v.link_edges if e.is_boundary]
        if len(nb) != 2:
            continue
        if pick is not None and not pick(mw @ v.co):
            continue
        a, b = nb[0].co - v.co, nb[1].co - v.co
        if a.length < 1e-7 or b.length < 1e-7 or a.angle(b) < corner:
            continue
        chain[v] = nb
    for _ in range(rounds):
        moved = {v: v.co.lerp((nb[0].co + nb[1].co) * 0.5, factor) for v, nb in chain.items()}
        for v, co in moved.items():
            v.co = co
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(chain)


def _cone(normal: Vector):
    """Directions over the outward hemisphere of a face."""
    n = normal.normalized()
    ref = Vector((0, 0, 1)) if abs(n.z) < 0.9 else Vector((1, 0, 0))
    t = n.cross(ref).normalized()
    b = n.cross(t)
    out = [n]
    for tilt, count in ((math.radians(40), 6), (math.radians(72), 8)):
        ct, st = math.cos(tilt), math.sin(tilt)
        for k in range(count):
            a = 2 * math.pi * (k + 0.5 * (count == 8)) / count
            out.append((n * ct + (t * math.cos(a) + b * math.sin(a)) * st).normalized())
    return out


def cover_rules(inner, coverers: dict[str, list], tight=0.035, far=0.25, tight_by_slot=None, keep=None, mouths=None, mouth_reach=0.07):
    """For every polygon of `inner`, the smallest sets of worn slots that hide it.

    A face is hidden when the ray along its normal meets a worn garment within
    `tight` and no direction over its outward hemisphere escapes. Loose cloth
    hanging away from the face never hides it, so a leg can still leave a robe.

    `mouths` maps a slot to points round a wide opening of its garment, such
    as the end of a bell sleeve. One can look into such an opening, so that
    slot hides nothing within `mouth_reach` of those points.
    """
    from mathutils.kdtree import KDTree

    slots = [s for s in SLOTS if s in coverers]
    mouth_tree = {}
    for s, pts in (mouths or {}).items():
        if s in slots and pts:
            kd = KDTree(len(pts))
            for i, q in enumerate(pts):
                kd.insert(q, i)
            kd.balance()
            mouth_tree[s] = kd
    trees = {s: build_tree(coverers[s])[0] for s in slots}
    limit = {s: (tight_by_slot or {}).get(s, tight) for s in slots}
    self_tree = build_tree([inner])[0]
    verts, _ = world_mesh(inner)
    mesh = inner.data
    mw3 = inner.matrix_world.to_3x3()
    rules: list[tuple[int, ...]] = []
    subsets = []
    for size in range(1, len(slots) + 1):
        subsets.extend(combinations(slots, size))
    for poly in mesh.polygons:
        normal = (mw3 @ poly.normal).normalized()
        centre = sum((verts[i] for i in poly.vertices), Vector()) / len(poly.vertices)
        if keep is not None and keep(centre):
            rules.append(())
            continue
        samples = [centre] + [centre.lerp(verts[i], 0.7) for i in poly.vertices]
        origins = [p + normal * 0.0006 for p in samples]
        central = {s: [] for s in slots}
        any_hit = False
        open_slots = {s for s, kd in mouth_tree.items() if kd.find(centre)[2] < mouth_reach}
        for s in slots:
            if s in open_slots:
                central[s] = [None] * len(origins)
                continue
            for origin in origins:
                h = trees[s].ray_cast(origin, normal, limit[s])
                central[s].append(h[3] if h[0] is not None else None)
                any_hit = any_hit or h[0] is not None
        if not any_hit:
            rules.append(())
            continue
        dirs = _cone(normal)[1:]
        own = [[self_tree.ray_cast(o + d * 0.002, d, far)[0] is not None for d in dirs] for o in origins]
        side = {
            s: [[s not in open_slots and trees[s].ray_cast(o, d, far)[0] is not None for d in dirs] for o in origins]
            for s in slots
        }
        minimal: list[int] = []
        for combo in subsets:
            bits = 0
            for s in combo:
                bits |= SLOT_BIT[s]
            if any((bits & m) == m for m in minimal):
                continue
            covered = True
            for si in range(len(origins)):
                if not any(central[s][si] is not None for s in combo):
                    covered = False
                    break
                for di in range(len(dirs)):
                    if own[si][di]:
                        continue
                    if not any(side[s][si][di] for s in combo):
                        covered = False
                        break
                if not covered:
                    break
            if covered:
                minimal.append(bits)
        rules.append(tuple(sorted(minimal)))
    return rules


def minimal_rules(masks) -> tuple[int, ...]:
    out: list[int] = []
    for m in sorted(set(masks), key=lambda x: bin(x).count("1")):
        if not any((m & k) == k for k in out):
            out.append(m)
    return tuple(sorted(out))


def delete_faces(obj, doomed: set[int]) -> int:
    if not doomed:
        return 0
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in doomed], context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(doomed)


def count_poking(inner, outers, reach=0.03) -> int:
    """Inner vertices lying outside the outer surface they should be under."""
    tree, border = build_tree(outers)
    mw = inner.matrix_world
    n = 0
    for v in inner.data.vertices:
        p = mw @ v.co
        loc, nrm, idx, dist = tree.find_nearest(p, reach)
        if loc is None or idx in border:
            continue
        delta = p - loc
        s = delta.dot(nrm)
        if s > 0.0005 and (delta - nrm * s).length < 0.002:
            n += 1
    return n


def merge_rare_rules(rules, min_faces=12):
    """Fold tiny rule groups into the nearest larger group that hides in no
    more situations, so a handful of faces does not become its own mesh."""
    count: dict[tuple, int] = {}
    for r in rules:
        count[r] = count.get(r, 0) + 1
    big = [r for r, n in count.items() if n >= min_faces]
    remap = {}
    for r, n in count.items():
        if n >= min_faces:
            continue
        options = [b for b in big if all(any((m & k) == k for k in r) for m in b)]
        remap[r] = max(options, key=lambda b: (len(b), count[b])) if options else ()
    return [remap.get(r, r) for r in rules]


def split_by_rules(obj, rules, base_name: str):
    """Split `obj` into one object per distinct rule set, keeping its shading
    normals so the pieces show no seam. Returns [(object, rule tuple)]."""
    mesh = obj.data
    corner = [n.vector.copy() for n in mesh.corner_normals]
    face_normals = [[corner[i] for i in p.loop_indices] for p in mesh.polygons]
    keys = sorted(set(rules), key=lambda k: (len(k), k))
    made = []
    bm = bmesh.new()
    bm.from_mesh(mesh)
    tag = bm.faces.layers.int.new("ww_face")
    bm.faces.ensure_lookup_table()
    for f in bm.faces:
        f[tag] = f.index
    for key in keys:
        part = bm.copy()
        part.faces.ensure_lookup_table()
        doomed = [f for f in part.faces if rules[f.index] != key]
        bmesh.ops.delete(part, geom=doomed, context="FACES")
        loose = [v for v in part.verts if not v.link_faces]
        bmesh.ops.delete(part, geom=loose, context="VERTS")
        if not part.faces:
            part.free()
            continue
        new_mesh = mesh.copy()
        part.to_mesh(new_mesh)
        part.free()
        new_obj = obj.copy()
        new_obj.data = new_mesh
        bpy.context.collection.objects.link(new_obj)
        ids = new_mesh.attributes["ww_face"].data
        loops = []
        for poly in new_mesh.polygons:
            loops.extend(face_normals[ids[poly.index].value])
        new_mesh.normals_split_custom_set([tuple(v) for v in loops])
        new_mesh.attributes.remove(new_mesh.attributes["ww_face"])
        made.append((new_obj, key))
    bm.free()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    for n, (new_obj, _) in enumerate(made):
        name = base_name if len(made) == 1 else f"{base_name}_p{n}"
        new_obj.name = name
        new_obj.data.name = name
    return made
