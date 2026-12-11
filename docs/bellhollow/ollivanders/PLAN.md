# Ollivanders — measured plan (HL facade + ground floor)

Map: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Style: [VERNACULAR.md](../VERNACULAR.md).
Primary refs: `concept/06` facade · `07` counter/mezzanine · `08` stairs behind counter · `09` looking to door.

## Footprint (collision AABB)

| | |
| --- | --- |
| Outer | x **−8..0**, z **10..17** |
| Floors | **2** (mezzanine gallery + loft) |
| Storey | **3.125** |
| Wall | **0.406** |
| Street face | **East** |

## Doors (frozen)

| Door | Side | at (z) |
| --- | --- | --- |
| Street | **E** | **11.2** |
| Back | **W** | **11.2** |

Door lane keep-out: **z 10.9–11.5** empty of furniture solids.

## Exterior facade (concept 06) — locked targets

1. **Stone** street mass with moss (not a navy box shopfront).
2. **Centered door** — dark wood, upper glass panes, **transom** above.
3. **Left (north)** — small protruding multi-pane bay; **dormer** above it.
4. **Right (south)** — tall **two-storey bow / semi-round bay** with dense leaded panes + warm interior glow.
5. Dark wood **fascia** with **gold** lettering: “MAKERS OF FINE WANDS / SINCE 382 B.C.” and “OLLIVANDERS”.
6. Curb: parcels, broom, wall lantern.

## Ground interior (concept 07 / 08 / 09) — locked targets

| Zone | Contents |
| --- | --- |
| Customer bay | Tiny clear floor east of counter (stool only) |
| Counter | Ornate carved dark wood, faces street door; lamp + ledger |
| Wand walls | Floor-to-ceiling **stuffed box shelves** behind counter + wrapping side walls |
| Keeper strip | Narrow lane between counter and back shelves |
| Stairs | **Behind counter** (SW well) — only program add vs pure refs |
| Mezzanine | Gallery railing overlooking shop volume; shelves continue up |
| Dress | Coat rack, birdcage, hanging bulb, books |

## Stairs

**SW behind counter** `wellAgainst(w, s)`. Visible timber dogleg. Apron clear at mouth.

## Tests

`households` · `traversal` both doors · stair climb · door lane clear.
