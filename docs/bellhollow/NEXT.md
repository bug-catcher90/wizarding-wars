# Next step — close the Hogsmeade gap

## Why the shops still look far from the refs

The concept stills (and HL Hogsmeade) are **shaped mid-poly buildings with real materials**: wonky silhouettes, beveled stone, overlapping slate, leaded shop glass, painted timber with grain.  

What we shipped as exterior v1 is still **`game_box` stacks + flat tint** in `tools/bay_shops.py`. That reads as blocks from the street no matter how many boxes we add. The inn studio already states this: *the shell cannot reach a Hogwarts Legacy read while it is made of boxes.*

We will **not** rip HL meshes. We rebuild original Bellhollow art to that vernacular.

## Next step (do this, in order)

### 1. Ollivanders — exterior Hero 1 (street silhouette)

**One building. One hero. Pass at ~4 m / ~12 m before touching Pippin.**

| | |
| --- | --- |
| Target | East High Street read of `ollivanders` vs `concept/01-exterior-music-shop.jpg` + `05-silhouette-sketches.jpg` |
| Deliverable | Mid-poly east face + pitched roof + rubble base: **bevels / weighted normals**, UVs, **albedo + roughness + OpenGL normal** using village `stone_*` / `slate_*` maps (same path as `bay_inn__stone` / `__slate` in `ValleyMesh.tsx`) |
| Not allowed | Another `add_box` / `_game_box` pass called “done” |
| Freeze | Lot AABB, doors E/W @ 11.2, SW stair — [VILLAGE-MAP.md](./VILLAGE-MAP.md) |
| Judge | `#inspect-street` + `#sandbox` stills before copying the method to Pippin |

Skills: `blender-hardsurface-modeling`, `blender-pbr-materials`, `blender-texture-baking`, `blender-export-pipelines`, `blender-asset-qa`.

### 2. Ollivanders — remaining exterior heroes

Shopfront glass/valance → jetty timber → chimney/sign (each judged at 4 m).

### 3. Pippin's — same method

Only after Ollivanders street hero passes. Reuse the material/UV pipeline; change paint/planters per [pippin/EXTERIOR.md](./pippin/EXTERIOR.md).

### 4. Interior heroes

After exteriors read as houses from the street — [INTERIOR.md](./ollivanders/INTERIOR.md) / [pippin/INTERIOR.md](./pippin/INTERIOR.md).

## Status labels

| Label | Meaning |
| --- | --- |
| Blockout / v1 boxes | Footprint + massing only — **not** HL-close |
| Hero in progress | Mid-poly + maps for one named piece |
| Exterior accepted | Street read passes EXTERIOR checklist + evidence stills |
