# Ollivanders (wand shop) — measured plan

Map: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Style: [VERNACULAR.md](../VERNACULAR.md). Exterior: [EXTERIOR.md](./EXTERIOR.md). Interior: [INTERIOR.md](./INTERIOR.md).

North is **−Z**. Lot id `ollivanders`. Mesh: `bay_ollivanders`. Collision in `valley.ts`.

Street face = **east**. Program: **lean twisted Hogsmeade shop** — tiny customer bay, wand wall **behind** the counter, keeper office + stairs west, full-floor bedroom above.

## Footprint (map AABB — collision)

| | |
| --- | --- |
| Outer | x **−8..0**, z **10..17** (8 × 7 m) |
| Floors | **2** |
| Storey | **3.125** |
| Wall thick | **0.406** |
| Inner | west −7.594, east −0.406, north 10.406, south 16.594 |
| Visual | Lean / twisted shell inside AABB — vertical, jettied, oriel upper windows |

## Doors (frozen)

| Door | Side | at (z) | Notes |
| --- | --- | --- | --- |
| Street | **E** | **11.2** | High Street |
| Back | **W** | **11.2** | Alley (office) |

Door lane keep-out: **z 10.9–11.5**, empty of furniture solids floor+0.4→floor+1.5.

## Stairs

**SW office well** `wellAgainst(w, s)` — ~x −7.08..−4.68, z 12.34..16.08. Lives in the **keeper office** (behind counter), not in the customer bay. Apron 0.9 m clear at mouth.

## Exterior (lean & twisted)

1. **Ground** — fieldstone; **narrow** navy bowed shopfront on east (lean massing, not a wide box). Door at z=11.2.
2. **Upper** — jetty, half-timber, **leaning** posts; **oriel / semi-round bay windows** on the east street face (Hogsmeade shop windows).
3. **Roof** — steep multi-gable, sagging ridge, crooked chimney, moss.
4. Dressing — hanging sign, lanterns, curb clutter clear of door swing.

## Interior — ground (lean)

Enter east → small **customer bay** only. Counter faces the door. **All wand shelves sit behind the counter** (west). Past the counter = **office** (desk, more shelves, stairs).

| Zone | Bounds (approx) | Contents |
| --- | --- | --- |
| Customer bay | x −2.8..−0.4, z ~10.6..13.2 | Door lane, stool, empty floor — lean |
| Counter | x ≈ −3.2, faces **east** | `bay_wand_counter` |
| Wand wall | x −7.5..−3.6 (behind counter) | Dense `bay_wand_shelf` + ladder + boxes |
| Office | west of counter, south/west | Desk, lamp, ledger, tools; SW stairs |
| Back door | W @ 11.2 | Clear through office lane |

## Interior — loft (bedroom)

Whole floor = shopkeeper lodging. Stair arrives SW. Bed, personal shelves, lamp. East wall reads exterior **oriel** windows. No public shop on loft.

## Tests

- `households.test.ts` — floors, shut doors, counter + shelves in footprint
- `traversal.test.ts` — both ground doors; stairs climb
- Stair SW; door `at` 11.2

## Concept

`concept/01` exterior · `03` counter + stuffed wand walls · `05` lean silhouettes.
