# Ollivanders (wand shop) — measured plan

Map lot: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Exterior brief: [EXTERIOR.md](./EXTERIOR.md). Interior design: [INTERIOR.md](./INTERIOR.md).

North is **−Z**. Metres. Lot id `ollivanders`. Drawn mesh: `bay_ollivanders` (provisional until EXTERIOR acceptance). Collision stays in `valley.ts`.

West High Street terrace, middle of the N–S stack (Pippin south, Cauldrons north). Street face = **east**, toward the inn / High Street.

## Footprint

| | |
| --- | --- |
| Outer | x **−8..0**, z **10..17** (8 × 7 m) |
| Floors | **2** |
| Storey | **3.125** |
| Wall thick | **0.406** |
| Inner | west −7.594, east −0.406, north 10.406, south 16.594 |
| Pad Y | terraced (`Building.y`); Blender ground authored at **0** |

## Doors (frozen)

| Door | Side | at (z) | Notes |
| --- | --- | --- | --- |
| Street | **E** | **11.2** | Toward High Street / inn |
| Back | **W** | **11.2** | Alley |

SW stair well: `wellAgainst(w, s)` — owns ~x −7.08..−4.68, z 12.34..16.08. Door lane keep-out: **z 10.9–11.5**, x −7.6..−0.4, empty of furniture solids from floor+0.4 to floor+1.5.

## Exterior (concept: crooked music-shop / jettied silhouettes)

1. **Ground** — irregular fieldstone; **east** face has a **bowed navy shopfront** (3 bays, depth 0.9–1.25 m) with leaded glass and a cloth valance. Door leaf sits in the street bay at z=11.2.
2. **Upper** — limewash + dark half-timber; **jetty 0.70 m** over the east street face; timber sole plate at loft line.
3. **Roof** — steep multi-gable slate; secondary street gable over the door; one dormer on the west pitch; **crooked chimney** near SW ridge.
4. **Dressing** — iron bracket + hanging sign on east; twin lanterns; curb barrels clear of the door swing.

## Interior — ground

Enter from east facing west. Left = south, right = north.

| Zone | Bounds (approx) | Contents |
| --- | --- | --- |
| Door lane | z 10.9–11.5 | Empty |
| Counter | centre ~ (−3.2, 14.2) | `bay_bar` facing north toward lane; stool on lane side |
| Wand racks | north wall z≈10.6; south wall z≈16.4 | Tall shelves, boxes, labels |
| Desk | ~(−2.4, 13.0) | Ledger, key, lamp — south of lane |
| Stair apron | SW well | Empty 0.9 m in front of mouth |

Warm fill over the counter. No combat props in the lane.

## Interior — loft

Floor at pad + 3.125. Stair arrives SW. Study desk toward north, bed toward south, shelves on north wall. Stair apron clear.

## Tests that freeze this plan

- `households.test.ts` — lot floors, shut doors, counter instance inside footprint
- `traversal.test.ts` — both ground doors walk both ways; interiors connect
- Stair corner SW; door `at` 11.2

## Concept art

See `concept/` and README captions.
