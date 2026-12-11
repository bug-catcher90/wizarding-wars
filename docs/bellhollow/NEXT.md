# Next step — finish Ollivanders (docs ↔ build consistency)

**Do not start Pippin** until this building is accepted end-to-end.

Style authority for every pass: **[VERNACULAR.md](./VERNACULAR.md)**.

## What went wrong (fixed / fixing)

| Failure | Cause | Fix |
| --- | --- | --- |
| 2-storey shell, “no stairs” | Stair **visuals** suppressed on meshed lots | Stairs draw again (collision was always there) |
| Potion bottles in a wand shop | `shelf()` always spawns glass bottles | `wandWall()` dense timber boxes from concept `03` |
| Flat/square street read | Missing shared style bible | [VERNACULAR.md](./VERNACULAR.md) from locked brief |
| Door “blue block” | Navy paint plugged mesh aperture | Hero 1d aperture cut |

## Ollivanders checklist

| Step | Status |
| --- | --- |
| Style bible exists | **VERNACULAR.md** |
| Exterior street | Passed (still mid-poly vs bible — keep improving eaves/jetty) |
| Door aperture | Hero 1d |
| Visible stairs ground ↔ loft | **Restored** |
| Interior Hero A — wand-box walls | **In** (`wandWall` / ladder) — judge `#inspect-ollivanders-inside` |
| Interior Hero B — counter hero (carved, not only `bay_bar`) | Next |
| Interior Hero C — ladder rail polish, crates, optional hanging pots | Queued |
| Loft dress + climb stills | After B/C |
| Building accepted → Pippin method copy | Not yet |

### Judge now

1. Hard-refresh `:5173` → `#inspect-ollivanders` (street).
2. Open east door (F) → walk in → `#inspect-ollivanders-inside` (wand walls, not bottles).
3. Climb SW stairs to loft.

### Pack

| Doc | |
| --- | --- |
| Vernacular | [VERNACULAR.md](./VERNACULAR.md) |
| Plan | [ollivanders/PLAN.md](./ollivanders/PLAN.md) |
| Interior | [ollivanders/INTERIOR.md](./ollivanders/INTERIOR.md) |
| Concept | `03-interior-counter-shelves.jpg` (primary), `04` secondary |

## After building accept

Pippin copies the same pack method under [pippin/](./pippin/), guided by VERNACULAR.md.
