# Ollivanders — interior design

Exterior shell and room bounds: [PLAN.md](./PLAN.md).

## Concept art (what determines the inside)

| File | Role |
| --- | --- |
| `concept/03-interior-counter-shelves.jpg` | **Primary** — wand shop: floor-to-ceiling wand-box shelves, ornate counter, rolling ladder, desk lamp, crates, parchments |
| `concept/04-interior-isometrics.jpg` | **Secondary / prop mood** — denser lab clutter; hanging potted plants appear here. Use sparingly for Ollivanders (more Pippin). |

There is **no separate “interior plants” pack** beyond those stills. For the wand shop, plants are optional lived-in dress (1–2 hanging pots), not the hero. Heroes are **wand walls + counter + ladder**.

## Status

| Layer | State |
| --- | --- |
| Measured plan | Locked in [PLAN.md](./PLAN.md) — door lane z 10.9–11.5, SW stair, pad+storey loft |
| Docs | This file + PLAN + STUDIO |
| Concept | `03` + `04` in `concept/` |
| In-game furnish | **Placeholder only** — `furnishOllivanders` in `valley.ts` (bay_bar, few shelves, kit crates). **Not** concept-dense yet. |

## Design of the space

Enter from the **east** door facing west. Door lane z **10.9–11.5** stays empty (combat + walk). SW stair owns the south-west corner; keep a 0.9 m apron clear.

Warm tungsten, dusty wood, wand boxes as the hero props. Counter faces the lane; stock sits south and on wall racks. No clutter in the fight path.

## Ground floor — elements (target vs now)

| Element | Approx (x, z) | Target (from concept) | Now |
| --- | --- | --- | --- |
| Counter | (−3.2, 14.2) | Ornate carved `bay_*` counter hero | `bay_bar` placeholder |
| Stool | (−3.2, 13.35) | Staff stool on lane side | `bay_chair` |
| North wand wall | (−3.5, ~10.75) | Floor-to-ceiling box shelves | thin `shelf` rows |
| South wand wall | (−3.5, ~16.25) | Same | thin `shelf` rows |
| Rolling ladder | north or south wall | Rail + ladder hero | **missing** |
| Desk / tools | (−2.4, 13.0) | Ledger, measuring tools, lamp | table + ledger + key |
| Crates | south bay | Labeled wood crates | kit crate/barrel |
| Fills | over counter | warm tungsten | glows present |
| Hanging plant (opt.) | loft beam / arch | 0–2 pots from `04` mood | **missing** |
| Sign (exterior) | (0.55, 11.2) | bracket + board | `bay_sign` + `bay_bracket` |

Code: `furnishOllivanders` in `src/data/valley.ts`.

## Loft

Floor at pad + 3.125. Study desk toward north (−2.6, 12.6), chair, north shelves, bed south (−2.0, 15.2). Stair apron clear. Loft is secondary after ground-floor wand walls pass.

## Method — finish this building before Pippin

1. **Door aperture clear** (mesh + collision) — east/west walk both ways; no paint/timber plug in the clear.
2. **Interior Hero A — wand walls** — dense box shelves on N/S (and west if needed), keep door lane empty.
3. **Interior Hero B — counter + lamp** — replace placeholder bar with shop counter read from `03`.
4. **Interior Hero C — ladder + crates + optional hanging pots**.
5. **Loft dress** — study / bed only after ground reads.
6. Capture `#inspect-ollivanders` + inside stills; then replicate the same pack method on Pippin.

## Agent rules

- Prefer existing `bay_*` and dress props; new heroes need names in the bay kit.
- Do not block door lane solids from floor+0.4 to floor+1.5.
- Interior measures must stay inside the exterior shell inner face (wall thick 0.406).
- Interact (F) opens the hinged leaf — aperture must be empty in the shell mesh.
