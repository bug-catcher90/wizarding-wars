# Ollivanders — exterior 3D brief

Lot: `ollivanders` on [VILLAGE-MAP.md](../VILLAGE-MAP.md). Measures: [PLAN.md](./PLAN.md). Concept: [concept/](./concept/).

## Status

**Hero 1 in progress / shipped for review.** `tools/bay_ollivanders.py` builds `bay_ollivanders` with bevelled mid-poly parts and village stone/slate/plaster/timber maps in `ValleyMesh`. Judge on `#inspect-street` (hard-refresh `bay.glb?v=ollivanders-hero1`).

Still not final acceptance — next heroes: shopfront glass detail, jetty timber, chimney/sign (see [NEXT.md](../NEXT.md)).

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
| Script | `tools/bay_ollivanders.py` |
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
