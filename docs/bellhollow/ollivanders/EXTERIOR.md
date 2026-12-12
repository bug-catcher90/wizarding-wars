# Ollivanders — exterior

**Target:** `concept/06-hl-facade-bow.jpg`.

## Source of truth

| Artifact | Path |
| --- | --- |
| Blender scene | `tools/sources/bellhollow-ollivanders.blend` |
| Dedicated GLB | `public/models/bay-ollivanders.glb` |
| Kit GLB | `public/models/bay.glb` (`?v=ollivanders-facade5`) |
| Stills | `docs/bellhollow/ollivanders/stills/` |

```bash
blender --background --python tools/build_ollivanders_only.py
blender --background --python tools/merge_ollivanders_into_bay.py
```

## Footprint

x **−9..0**, z **12..16.5** — deeper sides, same door frontage. Door E/W @ **13.6**.

## Heroes

1. SE two-tier bow glass **is the corner wall** (no stone behind panes; low plinth under sill only)
2. Floors 1–2 mossy green-grey stone; floor 3 cream half-timber jetty
3. **Full-width** mid timber fascia + IP-safe gold (“MAKERS OF FINE WANDS” only)
4. Steep dense shaggy HL slate roof
5. Street dress: wall lantern + flowers only
6. Open west back; isolation gaps to neighbors

Judge: `#inspect-ollivanders`.
