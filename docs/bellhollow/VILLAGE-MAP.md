# Bellhollow village map

**This is the only overall map document.** Lot footprints, doors, terrain, and outdoor landmarks are decided here and in `src/data/villageLayout.ts`. Building art does not invent a second map.

If a number here disagrees with `villageLayout.ts`, **the TypeScript file wins** — fix this doc to match, then fix tests. Do not invent footprints in chat.

## Authority chain

| Layer | Owns | Does not own |
| --- | --- | --- |
| **This doc + `villageLayout.ts`** | Where every lot sits, doors, floors, roads, river, bridges, plazas, fringe POIs | Mesh silhouettes, furniture art |
| **`valley.ts` / tests** | Collision solids, stairs, combat lanes, furnish placement | New lot positions without updating the layout |
| **Building packs** `docs/bellhollow/<id>/` | Exterior model, interior plan, concept art, agent design instructions for that building | Moving the lot on the map |
| **Quaternius `kit.glb`** | Temporary combat graybox for lots **without** an accepted drawn shell; trees/rocks/nature | Finished High Street houses |

## Axes and bounds

- North = **−Z**. East = **+X**. Y = elevation.
- Playable ground: **−120..+120** on X and Z.
- Inn origin reference: `VILLAGE_ORIGIN` ≈ (15, 13). Other lots sit relative to the Three Broomsticks footprint, which does not move without an explicit map change + test rewrite.

## Style target (whole village)

Whimsical 19th-c. Scottish Highlands street village in the Hogwarts Legacy **Hogsmeade** vernacular: asymmetric top-heavy silhouettes, jettied upper floors, steep multi-gable slate/thatch, crooked chimneys, fieldstone bases, limewash + half-timber, jewel shopfronts, warm tungsten interiors. **Original Bellhollow meshes only** — no ripped HL assets, no trademarked fan rips.

Stacked axis-aligned boxes, flat kit wall modules, and “silhouette props” on a graybox **are not finished houses**. A lot stays graybox until its pack’s exterior passes the street read (see [BUILDING-PIPELINE.md](./BUILDING-PIPELINE.md)).

## Terrain and outdoors (ruled here)

| Element | Rule | Code |
| --- | --- | --- |
| Heightfield | Procedural valley shelves; lots step onto pads | `valleyHeight.ts`, `valley.ts` |
| River | NE mountain pool → Hogsmeade arc through village → south rim lake | `villageLayout.ts` river path |
| Bridges | Three spans + docks ford; decks use cobble splat | layout + `valley.ts` |
| Roads | High Street grade shared inn↔west terrace; plaza ring around fountain | layout ribbons |
| Plaza | Fountain near (34, −8); hitching rails, wells, notice board | `VILLAGE_LANDMARKS` |
| Windmill | Quiet west bank south of Magic Neep | `VILLAGE_WINDMILL` |
| Forest / rim | Forbidden Forest fringe north; unclimbable mountain wall at map edge | terrain + nature kit |
| Fringe POIs | Rock-cut caves, shacks, wells — graybox dressing only | `VILLAGE_FRINGE` |

Style bible: [VERNACULAR.md](./VERNACULAR.md). Cameras: `#inspect-<name>`, `#overview`. High Street pilots: `#inspect-inn`, `#inspect-ollivanders`, `#inspect-ollivanders-inside`, `#inspect-pippin`, `#inspect-street`, `#inspect-apothecary`. Localhost `:5173`.

## Named lots (live map)

Footprints are metres `(x0,z0)–(x1,z1)`. Street door side + `at` is the door centre on that face.

### High Street pilots (active packs)

| id | Source | Footprint | Floors | Street door | Pack |
| --- | --- | --- | --- | --- | --- |
| `inn` | The Three Broomsticks | (8,6)–(22,20) | 3 | W @ 13 (back E @ 17.6) | [inn/](./inn/) |
| `ollivanders` | Ollivanders | (−5,12)–(0,16.5) | 2 | E @ 13.6 (back W @ 13.6) | [ollivanders/](./ollivanders/) |
| `apothecary` | J. Pippin's Potions | (−8,2)–(0,8.5) | 2 | E @ 3.5 (back W @ 3.5) | [pippin/](./pippin/) |

West terrace is stacked **N–S** on x −8..0 (Pippin south, Ollivanders, then Cauldrons). Both shops face **east** onto High Street toward the inn.

### Rest of the village (graybox until they have packs)

| id | Source | Footprint | Floors | Street door |
| --- | --- | --- | --- | --- |
| `cauldrons` | Ceridwen's Precarious Cauldrons | (−8,19.5)–(0,27.3) | 2 | E @ 21.2 |
| `zonkos` | Zonko's Joke Shop | (8,−6)–(20,0) | 3 | S @ 14 |
| `snelling` | Madam Snelling's Tress Emporium | (−13,−22)–(−5.2,−15) | 2 | S @ −9 |
| `gladrags` | Gladrags Wizardwear | (−5,−22)–(7,−15) | 3 | S @ 1 |
| `post` | Hogsmeade Post Office | (24,7)–(32,15) | 2 | W @ 8.7 |
| `quill` | Scrivenshaft's Quill Shop | (24,−1)–(32,6.8) | 2 | W @ 0.6 |
| `steepley` | Steepley and Sons | (46,−3)–(54,5) | 2 | W @ 0 |
| `honeydukes` | Honeydukes | (28,−28)–(40,−20) + wing | 2 | S @ 34 |
| `square-house-a`..`d` | Square cottages | see `villageLayout.ts` | 1–2 | faces fountain |
| `spintwitches` | Spintwitches Sporting Needs | (16,28)–(26,34) | 1 | W @ 0 |
| `south-cottage` | South gate cottage | (−12,38)–(−2,46) | 1 | E @ 0 |
| `tomes` | Tomes and Scrolls | (18,50)–(30,58) | 1 | W @ 0 |
| `west-cottage` | West lane cottage | (−36,8)–(−28,16) | 1 | E @ 0 |
| `hogs-head` | Hog's Head | (−94,10)–(−82,20) + wing | 2 | E @ 15 |
| `ne-overlook` | Overlook Cottage | (88,−52)–(93,−47) | 1 | E @ −49.5 |
| `brood` | Brood and Peck | (24,−72)–(36,−62) | 1 | W @ 0 |
| `dogweed` | Dogweed and Deathcap | (6,−92)–(18,−84) | 1 | S @ 0 |
| `magic-neep` | The Magic Neep | (−54,−60)–(−45,−52) | 1 | E @ 0 |
| `old-fool` | The Old Fool | (−72,−64)–(−63,−55) | 1 | E @ 0 |

## What is retired

These are **not** the live map. Do not place buildings from them:

- The old farm / mill / cloister / greenhouse / church layout
- Capture notes under `house-pass/` and `households/` (historical stills only — see their README banners)
- Any instruction that treats Quaternius wall modules as the finished High Street look
- Additive “dressShopfront” prop silhouettes as a substitute for an exterior shell

## How to change the map

1. Edit `villageLayout.ts`.
2. Update this doc’s table.
3. Update affected building `PLAN.md` if a pilot lot moves.
4. Keep traversal / households / door tests green — do not loosen tests to hide a broken walk.
