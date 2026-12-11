# Local demo

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5173** (`host: true`, `strictPort` on 5173). Prefer this port; `:5174` may be an old tree.

## Village docs (read these)

| Doc | Role |
| --- | --- |
| [bellhollow/VERNACULAR.md](./bellhollow/VERNACULAR.md) | Visual style bible (every building) |
| [bellhollow/VILLAGE-MAP.md](./bellhollow/VILLAGE-MAP.md) | Single map authority |
| [bellhollow/BUILDING-PIPELINE.md](./bellhollow/BUILDING-PIPELINE.md) | House pack standard |
| [AGENTS.md](../AGENTS.md) | Agent entry rules |
| Packs | [inn/](./bellhollow/inn/), [ollivanders/](./bellhollow/ollivanders/), [pippin/](./bellhollow/pippin/) |

`?present=1` hides the pointer-lock invitation. `#sandbox` starts with loadout. Fixed cameras: `#inspect-inn`, `#inspect-ollivanders`, `#inspect-pippin`, `#inspect-street`, `#inspect-apothecary`, `#inspect-square`, `#overview`, and other `#inspect-*` names from the map doc.

## What you will see today

- **Inn:** drawn `bay_inn` shell (furthest along).
- **Ollivanders:** hard-refresh `bay.glb?v=ollivanders-final1` → `#inspect-ollivanders` → open door (F) → `#inspect-ollivanders-inside` (authored wand shelves/counter/ladder) → climb SW stairs. Accept before Pippin — [bellhollow/NEXT.md](./bellhollow/NEXT.md).
- **Pippin's:** blockout until Ollivanders is **building-accepted**.
- **Other lots:** Quaternius kit graybox only until they get packs.

## Match / doors (gameplay)

Normal match: training wand, veil phases 40 s then shrink. Closed doors are hinged leaves (F / interact). High Street pilots furnish inn + wand shop + potions; other lots stay open shells with plaza props.

Sandbox spawn: (5.8, 13.2), yaw π, west of the inn door.

## Checks

`npx tsc -b`  
`npx tsx --test src/game/*.test.ts src/data/*.test.ts src/rules/*.test.ts`

## Retired

`house-pass/` and `households/` under `docs/bellhollow/` are archived captures of an old farm village — not instructions for this map.
