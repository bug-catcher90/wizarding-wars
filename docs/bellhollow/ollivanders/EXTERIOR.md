# Ollivanders — exterior

**Target:** `concept/06-hl-facade-bow.jpg` (stone + bow bay + gold fascia).

## Source of truth

| Artifact | Path |
| --- | --- |
| Blender scene | `tools/sources/bellhollow-ollivanders.blend` |
| Dedicated GLB | `public/models/bay-ollivanders.glb` |
| Kit GLB (merged) | `public/models/bay.glb` (`?v=ollivanders-blend1`) |
| Multi-angle stills | `docs/bellhollow/ollivanders/stills/` |

Rebuild shell + stills:

```bash
blender --background --python tools/build_ollivanders_only.py
blender --background --python tools/merge_ollivanders_into_bay.py
```

Full kit (inn + shops + ollivanders):

```bash
blender --background --python tools/bay_kit.py
```

## Heroes

| Hero | Read |
| --- | --- |
| Stone shell | Boolean volume, masonry courses, plinth, quoins, cool pavement grey |
| Tall south bow | Two-storey cooked arc mullions + warm glass grid |
| North shop bay + dormer | Smaller arc bay under pitched slate hood |
| Fascia + gold plaques | Raised gold bars on timber fascia |
| Door aperture | Timber jambs, leaf, transom glass; clear for hinged leaf |
| Sage lining | Light greenish interior shell |
| Pitched slate roof | Gable prism + chimney |

Judge: open the `.blend`, or refresh `#inspect-ollivanders` vs concept 06 / stills.
