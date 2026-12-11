# Ollivanders — exterior

**Hero 1b (shopfront pass).** `tools/bay_ollivanders.py` builds `bay_ollivanders` with bevelled mid-poly parts, village stone/slate/plaster/timber maps in `ValleyMesh`, and a **full-width navy east shopfront** so High Street cannot mistake it for Quaternius kit stone.

Judge on `#inspect-ollivanders` (hard-refresh `bay.glb?v=ollivanders-hero1b`). Compare to `concept/01-exterior-music-shop.jpg`.

## Honest gap vs concept / shared HL refs

| Concept / refs | Hero 1b today |
| --- | --- |
| Organic sagging eaves, wonky ridge | Pitched slate planes + one street gable |
| Deep bay windows, leaded glass, recessed frames | Painted bay volumes + flat glass panes |
| Half-timber vernacular, weathered plaster | Bevelled plaster slab + thicker timber grid |
| Plants, hanging signs clutter, lived-in dress | Sign + lantern stubs only (no plant props yet) |
| High-poly sculpted masonry | Procedural rubble courses + quoins |

This is still **authored mid-poly**, not a finished art pass. Kit walls are suppressed on this lot; if you still see beige/stone boxes with **no navy shopfront**, you are not on `#inspect-ollivanders` or the client cache is stale.

## Build / export

```bash
blender --background --python tools/bay_kit.py
```

Writes `public/models/bay.glb`, patches `OLLIVANDERS_SHELL` in `shopAssembly.ts`, regenerates `bayManifest.ts`.

## Footprint

From [PLAN.md](./PLAN.md): x −8..0, z 10..17, doors E/W @ z 11.2. Shell centre from Blender keep() recenter.
