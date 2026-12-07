# Wizarding Wars

Browser demo of a third-person battle-royale in **Bellhollow**, a hillside village. Four squads, a shrinking Aegis Veil, loot, brewing, and original-IP spellcraft. Sandbox and the menus use the same village.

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

Empty desks fill with bots so a single player can finish a match.

## Stack

Vite · React · TypeScript · Three.js (`@react-three/fiber`)
