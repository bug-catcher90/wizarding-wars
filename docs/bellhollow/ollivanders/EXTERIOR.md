# Ollivanders — exterior

**Street passed (Hero 1d).** `tools/bay_ollivanders.py` builds `bay_ollivanders` with:

- Recessed **leaded** shop + upper windows (iron muntin grids)
- **Plant dress** — sill boxes, hanging baskets, climbing ivy clumps, roof moss
- **Wonky multi-bay roof** — sagging ridge segments, steeper street gable + crooked finial
- Full-width navy east shopfront with **door aperture cut out** (1c had painted over the clear — read as a blue block)
- Village stone/slate/plaster/timber maps in `ValleyMesh`

Judge on `#inspect-ollivanders` (hard-refresh `bay.glb?v=ollivanders-final2`). Open the east door (F) and walk in. Compare street to `concept/01-exterior-music-shop.jpg` and [VERNACULAR.md](../VERNACULAR.md).

## Honest gap vs concept / shared HL refs

| Concept / refs | Hero 1c today |
| --- | --- |
| Organic sagging eaves, wonky ridge | Multi-bay sagging pitches + crooked finial — still planar slate |
| Deep bay windows, leaded glass | Recessed frames + iron muntins — not sculpted lead came |
| Half-timber vernacular | Bevelled plaster + thicker timber grid |
| Plants / lived-in dress | Mesh foliage clumps + boxes (not high-poly plant cards) |
| High-poly sculpted masonry | Procedural rubble courses + quoins |

Still **authored mid-poly**, not a finished art pass. Next after street accept: Pippin Hero path (`docs/bellhollow/NEXT.md`).

## Build / export

```bash
blender --background --python tools/bay_kit.py
```

Writes `public/models/bay.glb`, patches `OLLIVANDERS_SHELL` in `shopAssembly.ts`, regenerates `bayManifest.ts`.

## Footprint

From [PLAN.md](./PLAN.md): x −8..0, z 10..17, doors E/W @ z 11.2. Shell centre from Blender keep() recenter.
