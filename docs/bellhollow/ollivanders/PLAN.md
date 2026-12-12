# Ollivanders — measured plan (HL facade + ground floor)

Map: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Style: [VERNACULAR.md](../VERNACULAR.md).
Primary refs: `concept/06` facade · `07` counter/mezzanine · `08` stairs behind counter · `09` looking to door.

## Footprint (collision AABB) — thin tall shop

| | |
| --- | --- |
| Outer | x **−5..0**, z **12..16.5** (5.0 × 4.5 m) |
| Floors | **3** street storeys (HL facade) + loft interior |
| Storey | **3.125** |
| Wall | **0.406** |
| Street face | **East** |

Isolation gaps (temporary): Pippin ends z=8.5; Cauldrons starts z=19.5. Pippin bay mesh is not placed while testing.

## Doors (frozen)

| Door | Side | at (z) |
| --- | --- | --- |
| Street | **E** | **13.6** |
| Back | **W** | **13.6** |

Door lane keep-out: **z 13.3–13.9** empty of furniture solids.

## Exterior facade (concept 06) — locked targets

1. **Stone** street mass — grey pavement-like rocky rubble (cobble maps).
2. **Centered door** — dark wood, upper glass, transom.
3. **Left (north)** — small protruding multi-pane bay; dormer above.
4. **Right (south / SE corner)** — **sealed** two-tier bow wall on a solid stone plinth (glass fills openings; nobody walks into the frames). Interior floor stops inside the glass.
5. **Full-width** dark wood **fascia** + original-IP gold lettering only (“MAKERS OF FINE WANDS” — never HL names/dates).
6. Steep **dense shaggy** slate roof (HL wizarding pitch), bent/wonky massing.
7. Street dress: wall lantern + curb flowers only (no crate/barrel/parcel/broom at the door).

## Ground interior (concept 07 / 08 / 09)

| Zone | Contents |
| --- | --- |
| Customer bay | Tiny clear floor east of counter |
| Counter | Faces street door; lamp + ledger |
| Wand walls | Shelves behind counter + wrap |
| Stairs | **SW behind counter** |
| Mezzanine | Gallery railing; loft living above |

## Tests

`households` · `traversal` both doors · stair climb · door lane clear.
