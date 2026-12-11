# Building packs — how a Bellhollow house is designed

Map position is **not** decided here. Read [VILLAGE-MAP.md](./VILLAGE-MAP.md) first.
**Visual style** is **not** decided here — read **[VERNACULAR.md](./VERNACULAR.md)** first. This doc is the pack standard for one building’s art and interior.

## Honest status

| Lot | Pack | Exterior | Interior |
| --- | --- | --- | --- |
| Inn (`inn`) | [inn/](./inn/) | Drawn `bay_inn` — furthest along; still judged against vernacular | Mapped + furnished |
| Wand shop (`ollivanders`) | [ollivanders/](./ollivanders/) | Mid-poly shell final2 — judge vs vernacular | Authored interior heroes — building accept pending ([NEXT.md](./NEXT.md)) |
| Potions (`apothecary`) | [pippin/](./pippin/) | **Blockout** — after Ollivanders building accepted | Mapped + furnished placeholders |

**Do not** treat flat `game_box` stacks as progress. Style bible: [VERNACULAR.md](./VERNACULAR.md). Next: [NEXT.md](./NEXT.md).

## Required pack layout

Every building lives under `docs/bellhollow/<folder>/`:

```
<folder>/
  README.md      — status, links, inspect camera, game hooks
  PLAN.md        — measured exterior + interior (one plan; interiors match the shell)
  concept/       — ≥2 exterior + ≥2 interior refs, captioned in README
  EXTERIOR.md    — 3D exterior brief: silhouette, materials, heroes, Blender path, export
  INTERIOR.md    — room-by-room design: furniture list (x,z), assets, lighting, keep-outs
  STUDIO.md      — agent roles, order of work, acceptance shots, skills to load
```

The inn keeps historical names (`THREE-BROOMSTICKS.md`, `as-built.md`, `HEROES.md`) and points to them from `EXTERIOR.md` / `INTERIOR.md` so agents have one entry path.

## What “done” means

A building is **accepted** only when all of these are true:

1. Pack files above exist and match [VILLAGE-MAP.md](./VILLAGE-MAP.md) footprints/doors.
2. Exterior judged against **[VERNACULAR.md](./VERNACULAR.md)** from ~12 m — not flat boxes / kit walls.
3. Door apertures in the mesh match frozen door centres; doors walk both ways in tests.
4. **Every storey in PLAN is reachable** with **visible** stairs; loft/ground furnish present.
5. **Interior props match building purpose + concept** (wand shop → wand boxes, not bottles).
6. Keep-outs leave door lanes and stair aprons clear.
7. `STUDIO.md` acceptance stills from `#inspect-*` / `#sandbox`.
8. Collision on TypeScript solids, not the render mesh.

## Order of work (agents)

1. Read [VERNACULAR.md](./VERNACULAR.md).
2. Confirm lot on [VILLAGE-MAP.md](./VILLAGE-MAP.md) — do not move it.
3. Lock / update `PLAN.md` (exterior measures + every interior room + stairs).
4. Curate `concept/` captions tied to building purpose.
5. Write / refresh `EXTERIOR.md` and model the shell in Blender (mid-poly, bevels, real materials).
6. Write / refresh `INTERIOR.md` and place purpose-aligned props via `valley.ts`.
7. Export: `blender --background --python tools/bay_kit.py` (cache-bust `BAY_FILE`).
8. Place one mesh instance; suppress kit facade (`facade: 'mesh'` for shops, `'inn'` for inn only).
9. Walk every door and climb every storey; capture stills before claiming acceptance.

## Hard rules

- **No ripped Hogwarts Legacy meshes** or trademarked fan rips in the repo.
- **Do not** call `game_box` / stacked primitives a finished exterior.
- **Do not** use `facade: 'inn'` on shops (inn breach solids leak).
- **Do not** move door `at`, stair corner, or lot AABB without map + plan + tests together.
- Combat graybox (`kit.glb` modules) is allowed **only** for lots without an accepted shell.

## Export

```bash
cd wizarding-wars
blender --background --python tools/bay_kit.py
```

Writes `public/models/bay.glb`, `src/data/bayManifest.ts`, and shop centres in `shopAssembly.ts`.
