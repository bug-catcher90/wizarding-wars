# Next step — finish Ollivanders, then replicate

Street exterior for Ollivanders **passed** review. Do **not** start Pippin yet. Finish this building end-to-end so the pack method is proven, then copy it.

## Method (one building)

Pack under `docs/bellhollow/<name>/`: PLAN → concept → EXTERIOR heroes → door walk → INTERIOR heroes → loft → acceptance stills. See [BUILDING-PIPELINE.md](./BUILDING-PIPELINE.md).

## Ollivanders — remaining work

| Step | What | Status |
| --- | --- | --- |
| Exterior street | Hero 1c mid-poly + plants/leaded/wonky roof | **Passed** |
| Door aperture | Mesh must not plug E/W clears (navy paint was the “blue block”) | **Hero 1d — fixing** |
| Interior Hero A | Dense wand-box walls from `concept/03` | **Next** |
| Interior Hero B | Counter + lamp from `03` | Queued |
| Interior Hero C | Ladder, crates, optional hanging pots (`04` mood) | Queued |
| Loft | Study / bed dress | After ground |
| Accept building | Inside + outside stills; doors walk both ways | Then Pippin |

### Judge now

Hard-refresh `:5173` → `#inspect-ollivanders` (`bay.glb?v=ollivanders-hero1d`). Open the east door (F / interact) and walk in — aperture should be empty navy surround, not a blue plug.

### Interior docs / concept

| | |
| --- | --- |
| Plan | [ollivanders/PLAN.md](./ollivanders/PLAN.md) |
| Interior brief | [ollivanders/INTERIOR.md](./ollivanders/INTERIOR.md) |
| Primary still | `ollivanders/concept/03-interior-counter-shelves.jpg` |
| Secondary mood | `ollivanders/concept/04-interior-isometrics.jpg` (plants here; optional for wand shop) |

In-game interior today is still **placeholder furnish** — not concept-dense.

## After Ollivanders is accepted

### Pippin's — same method

Reuse exterior + interior pipeline; green paint / potion props per [pippin/EXTERIOR.md](./pippin/EXTERIOR.md) + [pippin/INTERIOR.md](./pippin/INTERIOR.md).

## Status labels

| Label | Meaning |
| --- | --- |
| Blockout / v1 boxes | Footprint + massing only — **not** HL-close |
| Hero in progress | Mid-poly + maps for one named piece |
| Exterior accepted | Street read passes EXTERIOR checklist |
| Building accepted | Exterior + interior + doors + stills (ready to replicate) |
