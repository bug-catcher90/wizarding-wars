# Ollivanders — exterior

**Target:** `concept/06-hl-facade-bow.jpg`.

## Source of truth

| Artifact | Path |
| --- | --- |
| Blender scene | `tools/sources/bellhollow-ollivanders.blend` |
| Dedicated GLB | `public/models/bay-ollivanders.glb` |
| Kit GLB | `public/models/bay.glb` (`?v=ollivanders-facade19i`) |
| Stills | `docs/bellhollow/ollivanders/stills/` |

```bash
blender --background --python tools/build_ollivanders_only.py
blender --background --python tools/merge_ollivanders_into_bay.py
```

## Footprint

x **−9..0**, z **12..16.5** — deeper sides, same door frontage. Door E/W @ **13.6**.

## Heroes

1. SE two-tier bow glass **is the corner wall** — arc center inset so glass is flush with E/S stone (not extruded); bow stops under jetty fascia
2. Floors 1–2 mossy green-grey stone; continuous mid + jetty fascias; floor 3 cream half-timber
3. South mid: three W timber braces; east mid oriel finished with glass
4. Attic: east gable timber replica + three south roof dormers with pointy gabled caps
5. **Full-width** mid timber fascia + IP-safe gold (“MAKERS OF FINE WANDS” only)
6. Steep dense shaggy HL slate roof; street dress: wall lantern + flowers only
7. Open west back; isolation gaps to neighbors

Judge: `#inspect-ollivanders`.
