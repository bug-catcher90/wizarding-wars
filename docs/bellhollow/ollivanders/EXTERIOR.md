# Ollivanders — exterior 3D brief

Lot: `ollivanders` on [VILLAGE-MAP.md](../VILLAGE-MAP.md). Measures: [PLAN.md](./PLAN.md). Concept: [concept/](./concept/).

## Status

**Still blockout.** `bay_ollivanders` is box-stack massing (`tools/bay_shops.py`). That is **not** a Hogsmeade read — see [NEXT.md](../NEXT.md).

**Next:** Exterior Hero 1 — mid-poly east street silhouette + pitched roof + rubble with stone/slate PBR maps; judge at `#inspect-street` before more heroes.

## Target read (from High Street ~12 m)

- East street face: bowed **navy** shopfront, leaded glass, cloth valance, clear door at z=11.2.
- Jettied upper storey (~0.70 m) with limewash + dark half-timber.
- Steep multi-gable **slate**, secondary gable over the door, west dormer, crooked SW chimney.
- Fieldstone ground course; iron bracket + hanging sign; lanterns. Asymmetric, top-heavy, not a shoe box.

Reference stills: `concept/01-exterior-music-shop.jpg`, `02-exterior-layouts.jpg`, `05-silhouette-sketches.jpg`.

## Authoring

| | |
| --- | --- |
| Mesh id | `bay_ollivanders` |
| Script | `tools/bay_shops.py` (until split to a dedicated module) |
| Ground | Author at Y=0; game lifts by `Building.y` |
| Centre | Capture before `keep()` → `shopAssembly.ts` `OLLIVANDERS_SHELL` |
| Facade mode | `facade: 'mesh'` (never `'inn'`) |
| Collision | TypeScript solids only |

Skills: `blender-hardsurface-modeling`, `blender-pbr-materials`, `blender-export-pipelines`, `blender-asset-qa`.

## Heroes (judge each at ~4 m in `#sandbox`)

1. East bowed navy shopfront + door aperture (no mesh plug)
2. Jetty + half-timber loft
3. Multi-gable slate + crooked chimney
4. Sign + lanterns

## Acceptance

Street silhouette matches concept language. East and west doors walk both ways. No Quaternius kit modules on this lot once the shell is placed.
