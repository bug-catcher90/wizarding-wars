# Local demo

Branch `cursor/bellhollow-assembly-3b40`. Run it with `npm install` and `npm run dev`, then open http://127.0.0.1:5173. The dev server listens on all interfaces (`host: true` in `vite.config.ts`) so a forwarded port can reach it. `strictPort` keeps it on 5173.

`?present=1` hides the pointer-lock invitation for captures. `#sandbox` starts the valley with the loadout already available. `#inspect-horizon`, `#inspect-inn`, `#inspect-square`, `#inspect-stair`, and `#inspect-market` are fixed cameras.

## Match clock

A normal local match starts with the training wand, Basic Bolt, the ward, and base health. The satchel can be collected after 8 seconds. Collecting it keeps your current health unless the new maximum is lower, keeps status effects and supplies, and fills each carried wand. Sandbox skips the wait. The veil holds for 40 seconds, warns in the last 8, then walks through 130 m, 88 m, 52 m, and 30 m.

## Carried wands

Gear has two explicit wand choices. Each wand keeps its own four spell slots. Flicker attacks fire while held. Spire and Briar fire once per press. Astral charges and releases once. Basic Bolt keeps the training timing and does not use a magazine. Advanced wands have a per-instance magazine and a reserve shared by pattern. A reload only moves rounds that are actually in the reserve. An older shared spell save is copied onto each carried wand once, and the Spells page says so.

## Doors and rooms

Closed doors are hinged leaves. Interact (F, or the controller interact button) opens or closes the leaf you are facing, within about 2 m and in line of sight. The swing takes about half a second and reverses if you press again. A person standing in the swing pauses the leaf. Closed and moving leaves block movement, bolts, and sight. Open arches, including the shop balcony, stay open. Frames stay in the instanced walls. The leaves are drawn on their own, so the rest of the map is not rebuilt each frame. Hinge, latch, and shut cues are synthesized and placed in the world. A bot that meets a shut door on its path asks it to open and waits.

The High Street pilot furnishes the inn (Three Broomsticks), Ollivanders, and Pippin's. Every other Hogsmeade lot is an open shell with outdoor plaza placeholders (fountain, wells, docks, gardens). Counters, hearths, bottles, books, herb bundles, and signs for dressed interiors live in `public/models/dress.glb`, built by `tools/dress_kit.py`. The village kit still supplies walls, roofs, doors, shutters, and trees. Door collision uses the leaf mesh height, 2.318 m. Lamps sit on the fixtures and do not cast extra shadows. Grass, shrubs, and reeds thin out with the foliage quality setting.

## Checks

`npx tsc -b` passes. `npx tsx --test src/game/*.test.ts src/data/*.test.ts src/rules/*.test.ts` covers the village shells, river/road faults, inn stair, hinged doors, terrain seal under the enclosed inn floor, and sandbox spawn. Historical house-pass and households captures under `docs/bellhollow/` are from the earlier plan and are not the live village.

Sandbox mode places the player at (5.8, 13.2), about 2.2 m west of the inn's west door, facing north. The inn doorway comparison, the east-wall rake, the dogleg, and the guest room are in `docs/bellhollow/inn/`. The before frame is baseline `41cded8` at the same pose, FOV 45, exposure 1.05.

The street horizon camera looks between the market roofs at several ridges of different height and distance. Those meshes sit outside the playable bound and do not collide. Shutters sit on either side of the arched windows. Indoor stairs are timber doglegs: the same edge list builds the handrail and a matching blocker, and the treads, the landing, and the exit share one walkable support.

## Still open

Sound is synthesized, with one volume control and simple stereo placement, not licensed recordings. Bots use door waypoints, stuck recovery, and line of sight; they do not have a navmesh. Online play and real payments are outside this demo. The sky is a gradient dome, and fog still softens it toward the ridge line.
