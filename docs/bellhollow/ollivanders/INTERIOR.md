# Ollivanders — interior design

Style: [VERNACULAR.md](../VERNACULAR.md). Shell measures: [PLAN.md](./PLAN.md).

## Concept art (purpose-aligned)

| File | Role |
| --- | --- |
| `concept/03-interior-counter-shelves.jpg` | **Primary** — floor-to-ceiling **wand boxes**, ornate counter, rolling ladder, lamp, crates, parchments |
| `concept/04-interior-isometrics.jpg` | Secondary mood only (hanging pots). Not potion bottles. |

**Wrong:** glass bottle shelves (`shelf()`). **Right:** dense wand-box walls (`wandWall`).

## Consistency

| PLAN says | Game must have |
| --- | --- |
| 2 floors | Loft floor + **visible** SW dogleg stairs + loft furnish |
| Wand shop | Wand-box walls on N / S / west — not apothecary glass |
| Door lane z 10.9–11.5 | Empty of furniture solids |
| SW stair well | 0.9 m apron clear |

## Ground floor

| Element | Approx | Asset / notes |
| --- | --- | --- |
| North wand wall | z≈10.6, run ~5.6 m | `wandWall` timber boxes |
| South wand wall | z≈16.4, run ~4.2 m (stair gap) | `wandWall` |
| West wand wall | x≈−7.4, north of stair | `wandWall` |
| Ladder | north wall | `wandLadder` stand-in |
| Counter | (−3.2, 14.2) | `bay_bar` (Hero B: carved counter later) |
| Desk | (−2.4, 12.85) | table + ledger + key |
| Crates / barrel | south of counter | kit props |
| Fills | warm tungsten | glows |

Code: `furnishOllivanders` in `src/data/valley.ts`. Inspect: `#inspect-ollivanders-inside`.

## Loft

Pad + 3.125. Study desk north, north wand rack, bed south. Climb SW stairs.

## Agent rules

- Re-read VERNACULAR + this file + `03` before changing furnish.
- Prefer wand boxes / books; never bottle `shelf()` in this shop.
- Do not suppress stair meshes on a multi-storey PLAN.
