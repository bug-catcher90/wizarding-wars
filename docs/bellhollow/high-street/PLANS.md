# High Street pilot — index

Per-building packs (plans, concept art, agent studio instructions) live here:

| Building | Lot id | Pack |
| --- | --- | --- |
| Three Broomsticks (inn) | `inn` | [`../inn/`](../inn/) |
| Ollivanders (wand shop) | `ollivanders` | [`../ollivanders/`](../ollivanders/) |
| Pippin's (potions) | `apothecary` | [`../pippin/`](../pippin/) |

Shared process: [`../BUILDING-PIPELINE.md`](../BUILDING-PIPELINE.md).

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
            ← W (−X)          E (+X) →
```

| Lot | id | Footprint (x0,z0)–(x1,z1) | Floors | Street door | Back door |
| --- | --- | --- | --- | --- | --- |
| Three Broomsticks | `inn` | (8,6)–(22,20) | 3 | W @ z=13 | E @ z=17.6 |
| Ollivanders | `ollivanders` | (−8,10)–(0,17) | 2 | E @ z=11.2 | W @ z=11.2 |
| Pippin's | `apothecary` | (−8,2)–(0,9.8) | 2 | E @ z=3.5 | W @ z=3.5 |

Storey height **3.125 m**. Wall thickness **0.406 m**. Shop shells authored at ground **0**; inn at **2.35**.

## Build

```bash
blender --background --python tools/bay_kit.py
```

Exports `public/models/bay.glb`, regenerates `src/data/bayManifest.ts` and `src/data/shopAssembly.ts`.

## License

Original Bellhollow work only. No ripped Hogwarts Legacy assets.
