# Ollivanders — agent studio

One shell mesh: **`bay_ollivanders`**. Collision lives in TypeScript. Do not move lot bounds, doors, or stair corner without updating PLAN.md and tests.

## Roles

| Role | Owns | Does not |
| --- | --- | --- |
| Facade / shell | `tools/bay_shops.py` → `bay_ollivanders` | Game collision, door logic |
| Layout / combat | `valley.ts` `furnishOllivanders`, `Building` doors | Mesh silhouettes |
| Heroes | Small `bay_*` props from `bay_kit` | New one-off meshes without names |

## Hero order (judge each at ~4 m in `#sandbox`)

1. East bowed navy shopfront + leaded glass + valance
2. Jettied half-timber loft over street
3. Multi-gable slate + crooked chimney
4. Hanging sign + lanterns
5. Interior: counter + wand racks (ground), study desk (loft)

## Authoring rules

- Blender origin follows lot metres (x −8..0, z 10..17). Y up; Blender Y = −game Z.
- Capture mesh centre **before** `keep()` (keep recenters to 0).
- Export via `tools/bay_kit.py` (`build_high_street_shops`).
- Suppress kit facade for this lot when the mesh is placed (`facade: 'mesh'`).
- Never `facade: 'inn'` on this lot (inn breach solids would leak).

## Acceptance

- Exterior silhouette reads as a wand shop from High Street (~12 m).
- East door walkable both ways; back west door walkable.
- No mesh plug in the door aperture.
- Interior placeholders match PLAN zones.
- Stills: `#inspect-street` east face; ground interior from door; loft from stair.

## Export

```bash
cd wizarding-wars
blender --background --python tools/bay_kit.py
```
