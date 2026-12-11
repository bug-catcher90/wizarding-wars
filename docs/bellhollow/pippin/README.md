# Pippin's (potions / apothecary)

Bellhollow west High Street terrace, south of Ollivanders. Lot `apothecary`. Street face = east.

## Docs

| File | What |
| --- | --- |
| [PLAN.md](./PLAN.md) | Measured exterior + interior |
| [STUDIO.md](./STUDIO.md) | Agent instructions / export |
| [../BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md) | Shared process for all three buildings |

## Concept art (`concept/`)

| File | Use |
| --- | --- |
| `01-exterior-jewel-shopfront.jpg` | Primary exterior: deep jewel / green shopfront |
| `02-exterior-ivy-house.jpg` | Jetty + vernacular house elevation |
| `06-finished-cottage.jpg` | Finished cottage silhouette reference |
| `05-clay-shop-shell.jpg` | Clay / shell massing study |
| `03-interior-parlor-shop.jpg` | Warm interior counter / parlor shop |
| `04-magical-stove.jpg` | Workbench / stove atmosphere |

Curated copies also live under the agent store `media/buildings/pippin/`.

## Game hooks

- Assembly: `shopAssembly.ts` → `PIPPIN_SHELL`
- Mesh: `bay_pippin` in `bay.glb` (from `tools/bay_shops.py`)
- Furnish: `furnishApothecary` in `valley.ts`
- Inspect: `#inspect-apothecary`
