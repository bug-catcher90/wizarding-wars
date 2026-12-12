# Ollivanders — exterior

**Target:** `concept/06-hl-facade-bow.jpg`.

## Source of truth

| Artifact | Path |
| --- | --- |
| Blender scene | `tools/sources/bellhollow-ollivanders.blend` |
| Dedicated GLB | `public/models/bay-ollivanders.glb` |
| Kit GLB | `public/models/bay.glb` (`?v=ollivanders-polish2`) |
| Stills | `docs/bellhollow/ollivanders/stills/` |

```bash
blender --background --python tools/build_ollivanders_only.py
blender --background --python tools/merge_ollivanders_into_bay.py
```

## Footprint

x **−5..0**, z **12..16.5** — thin tall shop (was 8×7). Door E/W @ **13.6**.

## Heroes

1. SE corner two-tier bow — cooked rounded timber frames + pane grid
2. **Full-width** mid timber fascia + original-IP gold lettering (“MAKERS OF FINE WANDS” only)
3. Bent / jetty massing (not straight boxes)
4. Steep dense shaggy HL slate roof (overlapping plates, drip eaves)
5. Grey pavement-like rocky facade (game: cobble maps + `#c8c2b6`)
6. Open west back; isolation gaps to neighbors

Judge: `#inspect-ollivanders`.
