# Building packs — how a Bellhollow house is designed

Map position is **not** decided here. Read [VILLAGE-MAP.md](./VILLAGE-MAP.md) first. This doc is the pack standard for one building’s art and interior.

## Honest status

| Lot | Pack | Exterior | Interior |
| --- | --- | --- | --- |
| Inn (`inn`) | [inn/](./inn/) | Drawn `bay_inn` — furthest along; still judged against HL street read | Mapped + furnished |
| Wand shop (`ollivanders`) | [ollivanders/](./ollivanders/) | **v1 vernacular shell** (pitched roof, rubble, navy shopfront, jetty) — iterate heroes | Mapped + furnished placeholders |
| Potions (`apothecary`) | [pippin/](./pippin/) | **v1 vernacular shell** (pitched roof, rubble, green shopfront, planters) — iterate heroes | Mapped + furnished placeholders |

v1 shells are the design baseline in `tools/bay_shops.py`. Keep iterating heroes against `#inspect-street` / `#inspect-apothecary` until each pack’s EXTERIOR acceptance checklist passes.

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
2. **Exterior** from ~12 m on the street reads as a Hogsmeade vernacular house (asymmetric roof, jetty or real shopfront depth, material break stone/plaster/timber/slate) — **not** a stack of axis-aligned boxes or Quaternius kit modules.
3. Door apertures in the mesh match frozen door centres; doors walk both ways in tests.
4. **Interior** plan matches the exterior shell; furniture keep-outs leave door lanes and stair aprons clear.
5. `STUDIO.md` acceptance stills captured from `#inspect-*` / `#sandbox`.
6. Collision remains on TypeScript solids, not the render mesh.

## Order of work (agents)

1. Confirm lot on [VILLAGE-MAP.md](./VILLAGE-MAP.md) — do not move it.
2. Lock / update `PLAN.md` (exterior measures + every interior room).
3. Curate `concept/` from approved vernacular refs (original art / licensed stills we own — never HL rips).
4. Write / refresh `EXTERIOR.md` and model the shell in Blender (mid-poly, bevels, real materials). Load `.cursor/skills` blender hard-surface + PBR + export.
5. Write / refresh `INTERIOR.md` and place props via `valley.ts` furnish + `bay_*` / dress assets.
6. Export: `blender --background --python tools/bay_kit.py` (cache-bust `BAY_FILE`).
7. Place one mesh instance; suppress kit facade (`facade: 'mesh'` for shops, `'inn'` for inn only).
8. Evidence stills before claiming acceptance.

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
