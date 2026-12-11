# Pippin's — exterior 3D brief

Lot: `apothecary` on [VILLAGE-MAP.md](../VILLAGE-MAP.md). Measures: [PLAN.md](./PLAN.md). Concept: [concept/](./concept/).

## Status

**Exterior v1 shipped** — pitched slate, rubble ground course, apothecary-green shopfront with planters, jetty + half-timber, street gable, crooked chimney (`bay_pippin` via `tools/bay_shops.py`). Still judge against the street read and concept stills; iterate heroes before final acceptance.

## Target read (from High Street ~12 m)

- East street face: deep **apothecary-green** shopfront, small-pane glass, mullions, valance, door at z=3.5.
- Jettied loft, cream limewash + half-timber.
- Steep multi-gable slate, street gable, west dormer, crooked chimney.
- Planter boxes under windows (clear of door swing); mortar & pestle sign.

Refs: `concept/01-exterior-jewel-shopfront.jpg`, `02-exterior-ivy-house.jpg`, `06-finished-cottage.jpg`, `05-clay-shop-shell.jpg`.

## Authoring

| | |
| --- | --- |
| Mesh id | `bay_pippin` |
| Script | `tools/bay_shops.py` |
| Ground | Y=0; lift by `Building.y` |
| Centre | `PIPPIN_SHELL` in `shopAssembly.ts` |
| Facade | `facade: 'mesh'` |
| Collision | Solids only |

Skills: same Blender set as Ollivanders.

## Heroes

1. Green shopfront + clear door
2. Jetty + half-timber
3. Roof + chimney
4. Sign + planters + lanterns

## Acceptance

Reads as a potions shop from the street. Both ground doors walkable. No kit facade modules on this lot once accepted.
