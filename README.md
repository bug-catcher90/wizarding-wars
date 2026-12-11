# Wizarding Wars

Browser demo of a third-person battle-royale in **Bellhollow Valley**, a 240 m village, forest, and ridge. Four squads, a shrinking Aegis Veil, loot, brewing, and original-IP spellcraft. War, sandbox, duel, and the menus use the same valley.

Village map + house packs for agents: [`AGENTS.md`](./AGENTS.md), [`docs/bellhollow/VILLAGE-MAP.md`](./docs/bellhollow/VILLAGE-MAP.md), [`docs/bellhollow/BUILDING-PIPELINE.md`](./docs/bellhollow/BUILDING-PIPELINE.md).

## Play

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173

Flow: title → contest → ring → archetype → Wardstone sorting → match.

| Input | Action |
| --- | --- |
| WASD | Walk |
| Shift | Sprint |
| Mouse | Gaze (click to lock) |
| LMB | Light wandstrike (hold for heavy) |
| RMB | Aegis Veil |
| Space | Dodge |
| 1–4 | Spells |
| E | Loot / stations |
| R | Drink a draught |
| G | Place an enchantment |
| H | Toggle help |
| M | Tactical map (scroll to zoom, drag to pan, click to ping) |

Empty desks fill with bots so a single player can finish a match.

## Stack

Vite · React · TypeScript · Three.js (`@react-three/fiber`)
