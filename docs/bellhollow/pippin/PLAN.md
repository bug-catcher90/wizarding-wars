# Pippin's (potions / apothecary) — measured plan

Map lot: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Exterior brief: [EXTERIOR.md](./EXTERIOR.md). Interior design: [INTERIOR.md](./INTERIOR.md).

North is **−Z**. Metres. Lot id `apothecary`. Drawn mesh: `bay_pippin` (provisional until EXTERIOR acceptance). Collision stays in `valley.ts`.

West High Street terrace, **south** of Ollivanders (same x stack). Street face = **east**, toward High Street.

## Footprint

| | |
| --- | --- |
| Outer | x **−8..0**, z **2..9.8** (8 × 7.8 m) |
| Floors | **2** |
| Storey | **3.125** |
| Wall thick | **0.406** |
| Inner | west −7.594, east −0.406, north 2.406, south 9.394 |
| Pad Y | terraced (`Building.y`); Blender ground at **0** |

## Doors (frozen)

| Door | Side | at (z) | Notes |
| --- | --- | --- | --- |
| Street | **E** | **3.5** | Toward High Street |
| Back | **W** | **3.5** | Alley |

SW stair well owns ~x −7.08..−4.68, z ~4.74..8.48. Door lane: **z 3.2–3.8**, x −7.6..−0.4 clear of furniture solids floor+0.4..floor+1.5.

## Exterior (concept: apothecary green shopfront + jettied loft)

1. **Ground** — fieldstone; **east** face has a deep **apothecary-green** shopfront (depth ~1.2 m) with small-pane glass, mullions, and a cloth valance. Green door leaf in the street bay at z=3.5.
2. **Upper** — cream limewash + dark half-timber; **jetty 0.70 m** over the east street face.
3. **Roof** — steep multi-gable slate; street gable; west dormer; crooked chimney toward SW ridge.
4. **Dressing** — mortar & pestle hanging sign on east; lanterns; planter boxes under shop windows (clear of door swing).

## Interior — ground

Enter from east facing west. Left = south, right = north.

| Zone | Bounds (approx) | Contents |
| --- | --- | --- |
| Door lane | z 3.2–3.8 | Empty |
| Counter | centre ~ (−3.0, 6.6) | `bay_bar` facing north toward lane; stool on lane side |
| Potion shelves | south wall | Bottles, jars, labels |
| Workbench / cookfire | ~(−2.4, 5.2) / (−2.4, 7.6) | Mortar props, herbs, lamp; cookfire south bay |
| Stair apron | SW well | Empty 0.9 m |

Warm green-tinged fill over the counter. No combat props in the lane.

## Interior — loft

Floor at pad + 3.125. Stair SW. Study toward north, bed south, shelves north wall. Apron clear.

## Tests that freeze this plan

- `households.test.ts`, `traversal.test.ts`
- Stair corner SW; door `at` 3.5

## Concept art

See `concept/` and README captions.
