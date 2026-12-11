# Ollivanders — exterior

**Target:** `concept/06-hl-facade-bow.jpg` (stone + bow bay + gold fascia).

## Heroes

| Hero | Read |
| --- | --- |
| Stone rubble + moss | Weathered Hogsmeade mass |
| Tall south bow | Two-storey semi-round leaded bay (warm glass) |
| North shop bay + dormer | Small bay under shingled dormer |
| Fascia + gold text | “MAKERS OF FINE WANDS” / “OLLIVANDERS” |
| Door aperture | Clear for hinged leaf; timber jambs + transom only |
| Curb | Parcels, broom, lantern |

Builder: `tools/bay_ollivanders.py` → `bay_ollivanders`. Cache `?v=ollivanders-hl1`.

```bash
blender --background --python tools/bay_kit.py
```

Judge: `#inspect-ollivanders` hard-refresh vs concept 06.
