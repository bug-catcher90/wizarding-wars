# Inn — exterior 3D brief

Lot: `inn` on [VILLAGE-MAP.md](../VILLAGE-MAP.md). Canonical measures: [THREE-BROOMSTICKS.md](./THREE-BROOMSTICKS.md), deviations: [as-built.md](./as-built.md). Heroes: [HEROES.md](./HEROES.md). Concept: [concept/](./concept/) + `inn-art-street.jpg` / `inn-art-front.jpg`.

## Status

Drawn shell `bay_inn` is the furthest along of the three pilots. Still judge every change against the HL Hogsmeade street read and HEROES checklist — not against kit modules.

## Authoring

| | |
| --- | --- |
| Mesh id | `bay_inn` |
| Scripts | `tools/bay_assembly.py` (+ joinery / tavern / dressing) |
| Source blend | `tools/sources/bellhollow-inn.blend` |
| Ground | Authored at Y **2.35**; place with `INN_SHELL` + `(Building.y − 2.35)` |
| Facade | `facade: 'inn'` (breach + thickness) — **inn only** |
| Collision | Solids at visual thickness 0.406 |

Export via `tools/bay_kit.py`. Skills: Blender hard-surface / PBR / bake / export + threejs materials when landing in game (see [STUDIO.md](./STUDIO.md)).
