# Ollivanders — interior

Style: [VERNACULAR.md](../VERNACULAR.md). Measures: [PLAN.md](./PLAN.md). Concept: `concept/03-interior-counter-shelves.jpg` (primary), `04` pots mood.

## Authored heroes (in `bay.glb`)

| Asset | Role |
| --- | --- |
| `bay_wand_shelf` | Floor-to-ceiling wand-box bay (instance along walls) |
| `bay_wand_rack` | Narrow end rack |
| `bay_wand_counter` | Ornate counter + navy kick |
| `bay_wand_ladder` | Rolling ladder |
| `bay_wand_lamp` | Brass + warm glass counter lamp |
| `bay_wand_box` | Loose labeled wand box |
| `bay_wand_tools` | Desk measuring tray |
| `bay_wand_pot` | Hanging herb pot |

Code: `furnishOllivanders` in `src/data/valley.ts`. Export: `tools/bay_wand_shop.py` via `bay_kit.py`.

## Layout

| Zone | Contents |
| --- | --- |
| Door lane z 10.9–11.5 | Empty |
| North wall | `bay_wand_shelf` run + rack + ladder |
| South wall | shelf run (stair apron clear) |
| West wall | shelf run north of stair |
| Counter | `bay_wand_counter` @ (−3.2, 14.15), stool, desk, lamp, ledger, tools |
| South bay | crates, barrel, loose wand boxes |
| Overhead | hanging `bay_wand_pot` |
| Loft | desk, lamp, north shelves, bed, pot |
| Curb | barrels/crates clear of door swing |

## Consistency

2 storeys → visible SW stairs + loft furnish. Wand shop → wand boxes only (never bottle `shelf()`).
