# Ollivanders — agent studio

Map: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Pack standard: [BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md).

## Load first

`level-design` → `blender-hardsurface-modeling` → `blender-pbr-materials` → `blender-export-pipelines` → `blender-asset-qa`. When landing in game: `threejs-materials`, `threejs-textures`.

## Roles

| Role | Reads / edits |
| --- | --- |
| Map | VILLAGE-MAP only — do not move this lot |
| Exterior | [EXTERIOR.md](./EXTERIOR.md), [PLAN.md](./PLAN.md), `concept/`, `tools/bay_shops.py` → `bay_ollivanders` |
| Interior | [INTERIOR.md](./INTERIOR.md), `furnishOllivanders` in `valley.ts` |
| QA | Door walk tests, `#inspect-street` stills |

## Order

1. Confirm footprint (−8..0)×(10..17), doors E/W @ 11.2.
2. Refresh PLAN if measures change (with tests).
3. Model exterior to EXTERIOR heroes — **replace provisional boxes**.
4. Dress interior per INTERIOR.
5. Export `bay_kit.py`, place mesh, capture acceptance stills.

## Acceptance

See EXTERIOR + BUILDING-PIPELINE. Provisional massing is **not** acceptance.
