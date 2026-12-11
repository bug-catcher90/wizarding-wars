# High Street pilot — measured building plans

Original Bellhollow shells (not Hogwarts Legacy ripped meshes). Style brief: whimsical 19th-c. Scottish Highlands / Tudor–Gothic vernacular from the attached concept art.

North is **−Z**. Metres. Collision stays in `valley.ts`; these plans size the **drawn** `bay_*` meshes.

## Street block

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
            ← W (−X)          E (+X) →
```

| Lot | id | Footprint (x0,z0)–(x1,z1) | Floors | Street door | Back door |
| --- | --- | --- | --- | --- | --- |
| Three Broomsticks | `inn` | (8,6)–(22,20) | 3 | W @ z=13 | E @ z=17.6 |
| Ollivanders | `ollivanders` | (−8,10)–(0,17) | 2 | E @ z=11.2 | W @ z=11.2 |
| Pippin's | `apothecary` | (−8,2)–(0,9.8) | 2 | E @ z=3.5 | W @ z=3.5 |

Storey height **3.125 m**. Wall thickness **0.406 m**. Lot pad Y is terraced (`Building.y`); Blender shells for the inn were authored at ground **2.35** and are lifted by `Building.y − 2.35`. New shop shells are authored at ground **0** and placed at `Building.y + center.y`.

## Ollivanders (`bay_ollivanders`)

Wand shop. Street = **east** face toward the inn.

| Element | Measure |
| --- | --- |
| Outer shell | 8.0 × 7.0 m footprint, 2 storeys → eaves ~6.25 m |
| Jetty | Upper east face overhangs **0.70 m** |
| Shopfront bay | Bowed, 3 bays, total width ~3.6 m, depth 0.9–1.25 m, navy/slate paint |
| Doors | Clear ~1.16 m on E and W at z=11.2 |
| Stair | SW dogleg, same `wellAgainst(w,s)` numbers as valley |
| Ground | Counter on south half; wand racks on N/S walls; E–W door lane clear at z≈11.2 |
| Loft | Study desk + bed; stair apron clear |
| Roof | Steep multi-gable slate; crooked chimney on south-west ridge |
| Sign | Bracket + hanging board on east face |

## Pippin's (`bay_pippin`)

Potion shop. Street = **east** face.

| Element | Measure |
| --- | --- |
| Outer shell | 8.0 × 7.8 m footprint, 2 storeys |
| Jetty | Upper east overhang **0.70 m** |
| Shopfront bay | Bowed, forest-green paint, same bay language as Ollivanders |
| Doors | E and W at z=3.5 (north clear half; SW stair owns south) |
| Ground | Counter south of door lane; cookfire / workbench in south bay; bottle shelves |
| Loft | Drying / study loft |
| Roof | Steep slate + dormer; chimney south |

## Three Broomsticks (`bay_inn`)

Already authored in `tools/bay_assembly.py` / `docs/bellhollow/inn/THREE-BROOMSTICKS.md`. Center: `src/data/innAssembly.ts`.

## Build

```bash
blender --background --python tools/bay_kit.py
```

Exports `public/models/bay.glb` and regenerates `src/data/bayManifest.ts`. Shop centers land in `src/data/shopAssembly.ts`.

## License note

Meshes are **original** Bellhollow work. Do not import ripped Hogwarts Legacy assets or trademarked fan rips into this repo.
