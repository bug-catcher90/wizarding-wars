# Ollivanders — agent studio

Map: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Pack standard: [BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md).

## Load first

`level-design` → `blender-hardsurface-modeling` → `blender-pbr-materials` → `blender-export-pipelines` → `blender-asset-qa`. When landing in game: `threejs-materials`, `threejs-textures`.

## Roles

| Role | Reads / edits |
| --- | --- |
| Map | VILLAGE-MAP only — do not move this lot |
| Exterior | [EXTERIOR.md](./EXTERIOR.md), [PLAN.md](./PLAN.md), `concept/`, `tools/bay_ollivanders.py` |
| Interior | [INTERIOR.md](./INTERIOR.md), `furnishOllivanders` in `valley.ts`, `concept/03` + `04` |
| QA | Door walk both ways, `#inspect-ollivanders` stills |

## Order

1. Confirm footprint (−5..0)×(12..16.5), doors E/W @ 13.6.
2. Refresh PLAN if measures change (with tests).
3. Exterior heroes → street accept (**done**).
4. **Keep door mesh aperture empty** (no paint/timber plug).
5. Interior heroes authored in `tools/bay_wand_shop.py` — shelves, counter, ladder, lamp, pots.
6. Export `bay_kit.py` (`?v=ollivanders-final2`), capture acceptance stills.
7. **Do not start Pippin until this building accepts** against [VERNACULAR.md](../VERNACULAR.md).

## Acceptance

See EXTERIOR + BUILDING-PIPELINE. Provisional massing is **not** acceptance.
