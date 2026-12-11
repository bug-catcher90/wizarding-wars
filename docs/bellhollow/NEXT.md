# Ollivanders — building finalize status

Style: [VERNACULAR.md](./VERNACULAR.md). Pack: [ollivanders/](./ollivanders/).

## Studio completion (this building)

| Step | Status |
| --- | --- |
| Style bible | VERNACULAR.md |
| Exterior shell mid-poly + navy shopfront + leaded + plants + wonky roof | **In** (`bay_ollivanders`, `?v=ollivanders-final2`) |
| Door aperture clear | **In** |
| Visible stairs + loft floors | **In** |
| Authored wand shelves (`bay_wand_shelf`) | **In** |
| Authored counter (`bay_wand_counter`) | **In** |
| Ladder, lamp, pots, rack, tools, wand box | **In** |
| Interior dress + curb barrels/crates | **In** |
| Inspect cameras | `#inspect-ollivanders`, `#inspect-ollivanders-inside` |

### Judge (acceptance)

1. Hard-refresh `:5173` → `#inspect-ollivanders` (street vernacular).
2. Open east door (F) → `#inspect-ollivanders-inside` (wand walls, counter, lamp, ladder).
3. Climb SW stairs → loft shelves + bed.

If street/interior still fail vernacular at 4 m, iterate heroes — do **not** start Pippin until this pack is accepted.

## Authored assets (`tools/bay_wand_shop.py`)

`bay_wand_box` · `bay_wand_shelf` · `bay_wand_counter` · `bay_wand_ladder` · `bay_wand_lamp` · `bay_wand_pot` · `bay_wand_rack` · `bay_wand_tools`

## After accept

Copy this pack method to [pippin/](./pippin/).
