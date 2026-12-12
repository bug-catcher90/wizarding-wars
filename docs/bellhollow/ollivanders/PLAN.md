# Ollivanders — measured plan (HL facade + ground floor)

Map: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Style: [VERNACULAR.md](../VERNACULAR.md).
Primary refs: `concept/06` facade · `07` counter/mezzanine · `08` stairs behind counter · `09` looking to door.

## Footprint (collision AABB) — thin tall shop

| | |
| --- | --- |
| Outer | x **−9..0**, z **12..16.5** (9.0 × 4.5 m — deeper sides, same door frontage) |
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

1. **Stone** floors 1–2 — mossy green-grey cobble (not warm orange rubble).
2. **Door** — dark aged wood, upper glass; sits between left flats and SE bow.
3. **Left (north)** — flat multi-pane windows in stone (ground + mid).
4. **Right (SE corner)** — two-tier bow glass **is the wall** (no stone behind panes). Low stone plinth under sill only.
5. **Floor 3** — cream half-timber jetty + twin oriels (not mid-storey Tudor).
6. **Full-width** dark wood **fascia** + IP-safe gold (“MAKERS OF FINE WANDS” only).
7. Steep slate roof; street dress: lantern + curb flowers only.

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
