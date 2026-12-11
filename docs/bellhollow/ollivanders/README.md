# Ollivanders (wand shop)

Bellhollow west High Street terrace, north of Pippin's, south of Cauldrons. Lot `ollivanders`. Street face = east.

## Docs

| File | What |
| --- | --- |
| [PLAN.md](./PLAN.md) | Measured exterior + interior |
| [STUDIO.md](./STUDIO.md) | Agent instructions / export |
| [../BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md) | Shared process for all three buildings |

## Concept art (`concept/`)

| File | Use |
| --- | --- |
| `01-exterior-music-shop.jpg` | Primary exterior: jettied music-shop silhouette, bowed shopfront |
| `02-exterior-layouts.jpg` | Secondary: crooked multi-gable vernacular layouts |
| `05-silhouette-sketches.jpg` | Half-timber / jetty / roof silhouette studies |
| `03-interior-counter-shelves.jpg` | Ground counter + wand shelves, warm tungsten |
| `04-interior-isometrics.jpg` | Interior massing / shelf walls |

Curated copies also live under the agent store `media/buildings/ollivanders/`.

## Game hooks

- Assembly: `shopAssembly.ts` → `OLLIVANDERS_SHELL`
- Mesh: `bay_ollivanders` in `bay.glb` (from `tools/bay_shops.py`)
- Furnish: `furnishOllivanders` in `valley.ts`
- Inspect: `#inspect-street`
