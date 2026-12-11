# Bellhollow Valley

War, sandbox, duel, and the menu backdrop load this valley. North is **−Z**. Playable ground −120..+120. Y is elevation.

## Start here (single sources of truth)

| Doc | Owns |
| --- | --- |
| **[bellhollow/VERNACULAR.md](./bellhollow/VERNACULAR.md)** | Visual style & architecture bible — guides **every** building |
| **[bellhollow/VILLAGE-MAP.md](./bellhollow/VILLAGE-MAP.md)** | Overall map: every lot, terrain, roads, river, plazas, what is retired |
| **[bellhollow/BUILDING-PIPELINE.md](./bellhollow/BUILDING-PIPELINE.md)** | How to design one house: pack layout, acceptance, export |
| **`src/data/villageLayout.ts`** | Machine-readable footprints (wins on number conflicts) |
| **`src/data/valley.ts`** | Live world build: solids, furnish, shell placement |

## Building packs (High Street pilots)

| Building | Pack | Status |
| --- | --- | --- |
| Inn (Three Broomsticks) | [bellhollow/inn/](./bellhollow/inn/) | Drawn shell furthest along |
| Wand shop (Ollivanders) | [bellhollow/ollivanders/](./bellhollow/ollivanders/) | Street passed; finishing interior — [NEXT.md](./bellhollow/NEXT.md) |
| Potions shop (Pippin's) | [bellhollow/pippin/](./bellhollow/pippin/) | Blockout — after Ollivanders **building** accepted |

Each pack has: `README`, `PLAN`, `concept/`, `EXTERIOR`, `INTERIOR`, `STUDIO`.

## Runtime (not art direction)

- Colliders: simplified solids in `valley.ts` (`BELLHOLLOW_SOLIDS`).
- Drawn architecture for accepted lots: `public/models/bay.glb`.
- Temporary graybox for other lots + nature: `public/models/kit.glb` (Quaternius CC0). Dress props: `dress.glb`.
- Player metrics: `BALANCE.body` — radius 0.30 m, standing 1.80 m, crouch 1.20 m.
- Localhost: `http://127.0.0.1:5173/` — see [local-demo.md](./local-demo.md).

## Retired

The farm / mill / cloister / greenhouse village plan is gone. Capture folders `bellhollow/house-pass/` and `bellhollow/households/` are **historical only** — they do not describe the live Hogsmeade-mapped village. Do not follow them for placement or art.

## Checks

`npx tsx --test src/game/bellhollow.test.ts src/game/traversal.test.ts src/game/doors.test.ts src/game/playtest.test.ts src/game/locomotion.test.ts src/game/sandbox-controls.test.ts src/game/households.test.ts`
