# Pippin's — interior design

Exterior shell and room bounds: [PLAN.md](./PLAN.md). Concept: `concept/03-interior-parlor-shop.jpg`, `04-magical-stove.jpg`.

## Design of the space

Enter from the **east** door facing west. Door lane z **3.2–3.8** empty. SW stair; 0.9 m apron. Warm green-tinged tungsten; bottles and herbs are the hero props. Counter faces the lane; workbench and cookfire in the south bay.

## Ground floor — elements

| Element | Approx (x, z) | Asset / notes |
| --- | --- | --- |
| Counter | (−3.0, 6.6) | `bay_bar`, collide |
| Stool | (−3.0, 5.8) | `bay_chair` |
| Potion shelves | south / walls | `shelf` + bottle stock |
| Cookfire | (−2.4, 7.6) | `bay_cookfire` |
| Workbench | (−2.4, 5.2) | table + `bay_pot` + stock |
| Barrel / crate | south | kit props |
| Rack | (−2.0, 7.9) | `bay_rack` |
| Fills | warm + ember near cookfire | |
| Sign (exterior) | (0.55, 3.5) | `bay_sign` + `bay_bracket` |

Code: `furnishApothecary` in `src/data/valley.ts`.

## Loft

Study north, bed south, shelves on north wall. Stair apron clear.

## Agent rules

Same as Ollivanders: door-lane keep-outs, stay inside shell, reuse named bay/dress assets.
