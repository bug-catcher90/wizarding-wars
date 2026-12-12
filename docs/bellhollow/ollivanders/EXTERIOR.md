# Ollivanders — exterior

**Target:** `concept/06-hl-facade-bow.jpg` (stone + corner bow + gold fascia).

## Source of truth

| Artifact | Path |
| --- | --- |
| Blender scene | `tools/sources/bellhollow-ollivanders.blend` |
| Dedicated GLB | `public/models/bay-ollivanders.glb` |
| Kit GLB (merged) | `public/models/bay.glb` (`?v=ollivanders-corner1`) |
| Multi-angle stills | `docs/bellhollow/ollivanders/stills/` |

```bash
blender --background --python tools/build_ollivanders_only.py
blender --background --python tools/merge_ollivanders_into_bay.py
```

## Locked facade reads (concept 06)

1. **SE corner two-tier bow** — large lower cylinder, clearly smaller upper tier
2. **Mid timber fascia** with gold lettering: “MAKERS OF FINE WANDS / SINCE 382 B.C.” + “OLLIVANDERS” on the corner band
3. **Bent** stone massing (vernacular lean, not straight boxes)
4. **Steep irregular slate** roof + chimney (HL pitch)
5. North small bay + dormer; east door; **open west back**; N/S party sides
6. Cool pavement-grey cobble stone + cooked dark timber (game maps in `ValleyMesh`)

## Map spacing (temporary)

Pippin ends at z=7.5; Cauldrons starts at z=19.5 — ~2.5 m gaps so Ollivanders can be judged alone. Re-terrace later.

Judge: `#inspect-ollivanders` or open the `.blend` / stills.
