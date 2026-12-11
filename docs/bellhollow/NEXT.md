# Next step — close the Hogsmeade gap

## Why the shops still look far from the refs

The concept stills (and HL Hogsmeade) are **shaped mid-poly buildings with real materials**: wonky silhouettes, beveled stone, overlapping slate, leaded shop glass, painted timber with grain.  

What we shipped as exterior v1 is still **`game_box` stacks + flat tint** in `tools/bay_shops.py`. That reads as blocks from the street no matter how many boxes we add. The inn studio already states this: *the shell cannot reach a Hogwarts Legacy read while it is made of boxes.*

We will **not** rip HL meshes. We rebuild original Bellhollow art to that vernacular.

## Next step (do this, in order)

### 1. Ollivanders — exterior Hero 1b (street silhouette) — **in game, still below concept**

| | |
| --- | --- |
| Code | `tools/bay_ollivanders.py` → `bay_ollivanders` |
| What landed | Mid-poly shell + **full-width navy east shopfront**, thicker jetty timber, pitched slate, rubble/quoins; stone/slate/plaster/timber maps in `ValleyMesh.tsx` |
| Cache | `bay.glb?v=ollivanders-hero1b` |
| Judge now | Hard-refresh `:5173` → `#inspect-ollivanders` vs `concept/01-exterior-music-shop.jpg` |
| Honest | Still mid-poly boxes with maps — not HL-close. Navy must be obvious from High Street. |

### 2. Ollivanders — remaining exterior heroes

Leaded glass depth → plant dress → wonkier ridge/eaves (each judged at 4 m). Then accept or revise Hero 1b.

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
