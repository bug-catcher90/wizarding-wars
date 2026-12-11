# Pippin's — agent studio

Map: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Pack standard: [BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md).

## Load first

`level-design` → `blender-hardsurface-modeling` → `blender-pbr-materials` → `blender-export-pipelines` → `blender-asset-qa`. When landing in game: `threejs-materials`, `threejs-textures`.

## Roles

| Role | Reads / edits |
| --- | --- |
| Map | VILLAGE-MAP only |
| Exterior | [EXTERIOR.md](./EXTERIOR.md), [PLAN.md](./PLAN.md), `concept/`, `tools/bay_shops.py` → `bay_pippin` |
| Interior | [INTERIOR.md](./INTERIOR.md), `furnishApothecary` in `valley.ts` |
| QA | Door walk tests, `#inspect-apothecary` stills |

## Order

1. Confirm footprint (−8..0)×(2..9.8), doors E/W @ 3.5.
2. Refresh PLAN if needed.
3. Model exterior to EXTERIOR heroes — **replace provisional boxes**.
4. Dress interior per INTERIOR.
5. Export, place, evidence.

## Acceptance

See EXTERIOR + BUILDING-PIPELINE. Provisional massing is **not** acceptance.
