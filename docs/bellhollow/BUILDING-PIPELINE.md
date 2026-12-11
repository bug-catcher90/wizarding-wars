# How we build a High Street building

This is the only process for the **inn**, **wand shop (Ollivanders)**, and **potions shop (Pippin's)**. No box silhouettes, no prop-stamps, no ripped Hogwarts Legacy meshes.

## Street block (frozen)

```
         N (−Z)
            ↑
   z=25  ┌──────── cauldrons ────────┐
   z=17  ├──────── Ollivanders ──────┤  x=-8..0
   z=10  ├──────── Pippin's ─────────┤
   z=2   └───────────────────────────┘
                    │ High Street
   z=6   ┌──────── Three Broomsticks ─┐
         │         inn x=8..22         │
   z=20  └─────────────────────────────┘
```

## Audit (what must exist before Blender)

| Pack | Inn | Ollivanders | Pippin's |
| --- | --- | --- | --- |
| Measured plan (exterior + interior metres) | `inn/THREE-BROOMSTICKS.md` + `inn/as-built.md` | `ollivanders/PLAN.md` | `pippin/PLAN.md` |
| Agent studio instructions | `inn/STUDIO.md` + `inn/HEROES.md` | `ollivanders/STUDIO.md` | `pippin/STUDIO.md` |
| Concept art (exterior + interior) | `inn/concept/` + `inn/inn-art-*.jpg` | `ollivanders/concept/` | `pippin/concept/` |
| README index | `inn/README.md` | `ollivanders/README.md` | `pippin/README.md` |
| Blender authoring | `tools/bay_assembly.py` | `tools/bay_shops.py` | `tools/bay_shops.py` |
| Drawn mesh in game | `bay_inn` | `bay_ollivanders` | `bay_pippin` |

If any row is missing for a building, **do not place a drawn mesh** for that building. Keep the combat graybox only.

## Order (every building)

1. **Freeze combat** — footprint, doors, stair corner, fight/door lanes in `valley.ts` / tests. Do not move them for art.
2. **Write PLAN.md** — exterior silhouette + every interior room in metres, keep-outs, furniture list with (x,z).
3. **Curate concept/** — at least 2 exterior refs and 2 interior refs, captioned in README.
4. **Write STUDIO.md** — agent roles, hero order, export command, acceptance shots.
5. **Model in Blender** — one shell mesh (`bay_*`), collision stays on solids. Judge heroes at ~4 m in `#sandbox`.
6. **Export** — `blender --background --python tools/bay_kit.py`, cache-bust `BAY_FILE`.
7. **Place** — one instance at the assembly centre; suppress kit facade for that lot (`facade: 'mesh'` for shops, `'inn'` for the inn).
8. **Evidence** — stills from `#inspect-*` before calling it done.

## Shared style brief

Whimsical 19th-c. Scottish Highlands vernacular + Tudor/Gothic: asymmetric top-heavy silhouettes, jettied upper floors, steep multi-gable slate/thatch, crooked chimneys, fieldstone base, limewash + half-timber above, jewel shopfronts, warm tungsten interiors. Original Bellhollow art only.

## Localhost

Vite: `http://127.0.0.1:5173/`. Cameras: `#inspect-inn`, `#inspect-street`, `#inspect-apothecary`.
