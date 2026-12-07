# Bellhollow

Every match loads this hillside village: war, sandbox, and the menu backdrop. The night conservatory is gone.

North is negative Z. The playable square is about 180 by 180 meters, clamped at 83 meters from the origin. The perimeter wall and that clamp stop Gale Leap and Rift Step from leaving. Collision is the same set of solids as before this art pass: spawns, exits, loot, loadout courtyards, galleries, and the veil were not moved.

## What is on screen

`tools/build_bellhollow.py` builds the village in Blender 5.2.5 LTS and writes `public/models/bellhollow.glb` (about 6.3 MB, 16 material batches). The game loads that file in place of the old instanced boxes. Gameplay walls, stairs, rails, galleries, and privacy screens have matching visible meshes. Roofs, windows, doors, and furniture are visual.

Textures: Poly Haven CC0 cobble, medieval stone, and slate (albedo, normal, roughness, packed at 1024). Plaster, clay tile, timber, dirt, grass, cloth, and the bell-board sign are generated in the script. Sources are listed in `public/CREDITS.txt`.

Lighting in the match: warm sun with a 2048 shadow map that follows the player, low ambient fill, fog from 90 m to 380 m, exposure 1.05. Interiors have a warm point light. Glass, water, and bottles are forced transparent in Three.js.

Districts that are dressed: orchard (shed, trees, grass, low walls), workshops (forge and timber store), market street (two shops, stalls, alley cover, barrels, signs), cloister (stone arcades, half-arches, fountain, gallery decks), apothecary (shelves and bottles, prep table, greenhouse glass, planting beds), gardens (planters and the gardener’s house), canal (water, stone banks, three bridges) and mill (sacks, shaft, loft, waterwheel, stairs).

## Checks

Screenshots are eye-height views from `#inspect-<name>` plus `#overview`, captured in headless Chrome with SwiftShader. They live in this folder.

| View | What it shows |
| --- | --- |
| Market | Plaster shop, clay roof, framed window, stall, cobbles, alley posts, sign |
| Cloister | Stone arcade and half-arches on the court |
| Gallery | Court, fountain, and arches from the upper walk |
| Apothecary | Shelves, bottles, prep table, herb pot |
| Greenhouse | Glass, a planting bed, the garden wall, the workshop beyond |
| Mill | Timber room, sacks, bench, shaft, stair to the loft |
| Canal | Water, stone banks, a bridge |
| Orchard | Squad start: shed, grass, trees |
| Overview | All four yards, the cloister, and the canal inside the perimeter |

`npx tsx --test src/game/bellhollow.test.ts` passed: 16 clear spawns, two walkable exits per yard, no sightline between the four yards, loot and loadout sites clear, greenhouse glass does not stop a bolt, the cloister gallery can be stood on.

A 16-actor simulation for two seconds (120 steps) cost 36.6 ms on this machine, about 0.31 ms per frame. That is the gameplay step, not the GPU. SwiftShader could not produce a trustworthy frame time, so none is reported. Drawing the village is one mesh per material.

## Limits

The kit is modular: boxes, cylinders, and torus arches with tiled textures. It is richer than the graybox and still plainer than the painted plan. Trees are simple canopies. Furniture does not have its own collision, so a player can walk through a counter; the walls, stairs, rails, and galleries are the solids.

The market stair run is the existing flight beside the south shop. It climbs to about 3 m in the street. The balcony is a separate climbable deck on the east wall, not the landing of that flight. Mill stairs meet the loft. Tower stairs meet the high balcony.

The east privacy screen still occupies the collision volume through the east half of the apothecary, so that east door is not a walking route. The mesh stops at the room so the interior stays open.

The Blender skill pack at github.com/el4cteo/blender-skills targets Blender 5.2 or newer. This machine has Blender 4.0.2, so the village was scripted against the 4.0 API (`blender --background --python tools/build_bellhollow.py`) instead of those skills. Draco compression is not installed; the GLB is uncompressed.

There is no separate network session in this project. Every fighter in a match shares one simulation, which is what keeps collision identical between them.
