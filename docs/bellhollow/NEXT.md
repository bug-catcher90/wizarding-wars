# Next step — close the Hogsmeade gap

## Why the shops still look far from the refs

The concept stills (and HL Hogsmeade) are **shaped mid-poly buildings with real materials**: wonky silhouettes, beveled stone, overlapping slate, leaded shop glass, painted timber with grain.  

What we shipped as exterior v1 is still **`game_box` stacks + flat tint** in `tools/bay_shops.py`. That reads as blocks from the street no matter how many boxes we add. The inn studio already states this: *the shell cannot reach a Hogwarts Legacy read while it is made of boxes.*

We will **not** rip HL meshes. We rebuild original Bellhollow art to that vernacular.

## Next step (do this, in order)

### 1. Ollivanders — exterior Hero 1c — **shipped for street review**

| | |
| --- | --- |
| Code | `tools/bay_ollivanders.py` → `bay_ollivanders` |
| What landed | Navy shopfront + **leaded recessed glass**, **plant dress** (boxes/baskets/ivy/moss), **wonky sagging roof** + crooked finial |
| Cache | `bay.glb?v=ollivanders-hero1c` |
| Judge now | Hard-refresh `:5173` → `#inspect-ollivanders` vs `concept/01-exterior-music-shop.jpg` |
| Honest | Mid-poly clumps, not HL sculpt — but street face should no longer read as bare kit boxes. |

### 2. Accept or revise Ollivanders street hero

If street read still fails at 4 m: deepen glass/eaves further. If it passes → Pippin.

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
