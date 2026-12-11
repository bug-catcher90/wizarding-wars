# Ollivanders — interior design

Exterior shell and room bounds: [PLAN.md](./PLAN.md). Concept: `concept/03-interior-counter-shelves.jpg`, `04-interior-isometrics.jpg`.

## Design of the space

Enter from the **east** door facing west. Door lane z **10.9–11.5** stays empty (combat + walk). SW stair owns the south-west corner; keep a 0.9 m apron clear.

Warm tungsten, dusty wood, wand boxes as the hero props. Counter faces the lane; stock sits south and on wall racks. No clutter in the fight path.

## Ground floor — elements

| Element | Approx (x, z) | Asset / notes |
| --- | --- | --- |
| Counter | (−3.2, 14.2) | `bay_bar`, collide |
| Stool | (−3.2, 13.35) | `bay_chair` |
| North wand rack | (−3.5, ~10.75) | `shelf` rows |
| South wand rack | (−3.5, ~16.25) | `shelf` rows |
| Desk | (−2.4, 13.0) | table + `bay_ledger_open` + `bay_key` |
| Crates / barrel | south bay | kit props, clear of stair |
| Fills | (−4, y+2.3, 13.5) etc. | warm `#ffc48a` / `#ffb060` |
| Sign (exterior) | (0.55, 11.2) | `bay_sign` + `bay_bracket` |

Code: `furnishOllivanders` in `src/data/valley.ts`.

## Loft

Floor at pad + 3.125. Study desk toward north (−2.6, 12.6), chair, north shelves, bed south (−2.0, 15.2). Stair apron clear.

## Agent rules

- Prefer existing `bay_*` and dress props; new heroes need names in the bay kit.
- Do not block door lane solids from floor+0.4 to floor+1.5.
- Interior measures must stay inside the exterior shell inner face (wall thick 0.406).
