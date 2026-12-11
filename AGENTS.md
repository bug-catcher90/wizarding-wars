# Agent instructions — Bellhollow village

Read these before changing the village map or any building.

## Authority (do not invent a parallel map)

1. **[docs/bellhollow/VILLAGE-MAP.md](docs/bellhollow/VILLAGE-MAP.md)** — where buildings and terrain go.
2. **[docs/bellhollow/BUILDING-PIPELINE.md](docs/bellhollow/BUILDING-PIPELINE.md)** — how a house pack is built and what “done” means.
3. **`src/data/villageLayout.ts`** — exact footprints; wins if a doc disagrees.
4. The building’s pack under `docs/bellhollow/<name>/` — `PLAN`, `EXTERIOR`, `INTERIOR`, `STUDIO`, `concept/`.

## Hard rules

- Target look: Hogwarts Legacy **Hogsmeade vernacular** (original meshes). No ripped HL assets.
- Stacked boxes / Quaternius kit wall modules are **combat graybox**, not finished houses.
- Do not move lot AABBs, door `at` values, or stair corners without updating VILLAGE-MAP + PLAN + tests together.
- Do not follow `docs/bellhollow/house-pass/` or `households/` for live layout — those are archived captures of an old farm village.
- Shops never use `facade: 'inn'`.

## Pilot packs

- Inn: `docs/bellhollow/inn/`
- Wand shop: `docs/bellhollow/ollivanders/`
- Potions shop: `docs/bellhollow/pippin/`

**Next fidelity work:** [docs/bellhollow/NEXT.md](docs/bellhollow/NEXT.md) — Ollivanders exterior Hero 1 (mid-poly + PBR). Do not ship more `game_box` stacks as finished houses.

## Export

`blender --background --python tools/bay_kit.py` → `public/models/bay.glb`.

## Localhost

`http://127.0.0.1:5173/` — `#inspect-inn`, `#inspect-street`, `#inspect-apothecary`, `#sandbox`.
