# Pippin's — agent studio

One shell mesh: **`bay_pippin`**. Collision lives in TypeScript. Do not move lot bounds, doors, or stair corner without updating PLAN.md and tests.

## Roles

| Role | Owns | Does not |
| --- | --- | --- |
| Facade / shell | `tools/bay_shops.py` → `bay_pippin` | Game collision, door logic |
| Layout / combat | `valley.ts` `furnishApothecary`, `Building` doors | Mesh silhouettes |
| Heroes | Small `bay_*` props from `bay_kit` | New one-off meshes without names |

## Hero order (judge each at ~4 m in `#sandbox`)

1. East apothecary-green shopfront + small-pane glass + valance
2. Jettied half-timber loft over street
3. Multi-gable slate + crooked chimney
4. Mortar & pestle hanging sign + lanterns + planter boxes
5. Interior: counter + potion shelves (ground), loft study

## Authoring rules

- Blender origin follows lot metres (x −8..0, z 2..9.8). Y up; Blender Y = −game Z.
- Capture mesh centre **before** `keep()`.
- Export via `tools/bay_kit.py` (`build_high_street_shops`).
- Suppress kit facade when mesh is placed (`facade: 'mesh'`).
- Never `facade: 'inn'` on this lot.

## Acceptance

- Exterior reads as a potions shop from High Street (~12 m).
- East door walkable both ways; back west door walkable.
- No mesh plug in the door aperture.
- Interior placeholders match PLAN zones.
- Stills: `#inspect-apothecary` east face; ground from door; loft from stair.

## Export

```bash
cd wizarding-wars
blender --background --python tools/bay_kit.py
```
