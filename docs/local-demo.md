# Local demo

Branch `cursor/bellhollow-assembly-3b40`. Run it with `npm install` and `npm run dev`, then open http://127.0.0.1:5173. The dev server listens on all interfaces (`host: true` in `vite.config.ts`) so a forwarded port can reach it. `strictPort` keeps it on 5173.

`?present=1` hides the pointer-lock invitation for captures. `#sandbox` starts the valley with the loadout already available. `#inspect-horizon`, `#inspect-cloister`, `#inspect-church`, `#inspect-stair`, and `#inspect-market` are fixed cameras.

## Match clock

A normal local match starts with the training wand, Basic Bolt, the ward, and base health. The satchel can be collected after 8 seconds. Collecting it keeps your current health unless the new maximum is lower, keeps status effects and supplies, and fills each carried wand. Sandbox skips the wait. The veil holds for 40 seconds, warns in the last 8, then walks through 130 m, 88 m, 52 m, and 30 m.

## Carried wands

Gear has two explicit wand choices. Each wand keeps its own four spell slots. Flicker attacks fire while held. Spire and Briar fire once per press. Astral charges and releases once. Basic Bolt keeps the training timing and does not use a magazine. Advanced wands have a per-instance magazine and a reserve shared by pattern. A reload only moves rounds that are actually in the reserve. An older shared spell save is copied onto each carried wand once, and the Spells page says so.

## Doors and rooms

Closed doors are hinged leaves. Interact (F, or the controller interact button) opens or closes the leaf you are facing, within about 2 m and in line of sight. The swing takes about half a second and reverses if you press again. A person standing in the swing pauses the leaf. Closed and moving leaves block movement, bolts, and sight. Open arches, including the shop balcony, stay open. Frames stay in the instanced walls. The leaves are drawn on their own, so the rest of the map is not rebuilt each frame. Hinge, latch, and shut cues are synthesized and placed in the world. A bot that meets a shut door on its path asks it to open and waits.

The market street and the apothecary are the dressed benchmark, and the same pieces fill the inn, shop, bakery, church, lodge, workshop, mill, farmhouse, barn, and storehouse. Counters, hearths, the bakery oven, the forge, pews, bottles, books, herb bundles, and signs are original meshes in `public/models/dress.glb`, built by `tools/dress_kit.py`. The village kit still supplies walls, roofs, doors, shutters, and trees. Door collision uses the leaf mesh height, 2.318 m. Lamps sit on the fixtures and do not cast extra shadows. Grass, shrubs, and reeds thin out with the foliage quality setting.

## Checks

`npx tsc -b` passes. `npx tsx --test src/game/*.test.ts src/data/*.test.ts src/rules/*.test.ts` passes 70 tests, including the instance-fit regression, the terrain seal under enclosed floors, the tread-14 stair strafe, every indoor dogleg at 30/60/120 Hz, the two house walks, the workshop stoop, held flicker fire, charged astral release, reserve-limited reload, two-wand assignment, save migration, health kept on delivery, thin-wall sweeps, the cloister camera, hinged doors on both wall axes, and the bay checks (shut-door coverage, pane seating, east-wall sill axes, rail endpoints on both flight directions, stair-to-wall contact, and the sandbox inn spawn).

The current profile is in `docs/bellhollow/households/capture.json`, taken on SwiftShader at 1280×720 with 16 local actors, FOV 45, and the medium preset. A market frame drew 871 calls and 834,807 triangles (median 2.55 s). The apothecary interior drew 328 calls and 253,391 triangles (median 1.49 s). The north house drew 745 calls and 599,242 triangles (median 2.91 s). The south house drew 484 calls and 499,383 triangles (median 3.54 s). Median simulation time inside those frames was 2.4 ms. The earlier house-pass sample is kept in `docs/bellhollow/house-pass/capture.json`. A desktop GPU was not available here, so 60 fps on hardware is unverified. Quality presets change pixel ratio, shadow map size, whether shadows cast, and how many trees, shrubs, and grass cards are kept.

Sandbox mode places the player at (5.8, 13.2), about 2.2 m west of the inn's west door, facing north. The inn doorway comparison, the east-wall rake, the dogleg, and the guest room are in `docs/bellhollow/inn/`. The before frame is baseline `41cded8` at the same pose, FOV 45, exposure 1.05.

The street horizon camera looks between the market roofs at several ridges of different height and distance. Those meshes sit outside the playable bound and do not collide. Shutters sit on either side of the arched windows. Indoor stairs are timber doglegs: the same edge list builds the handrail and a matching blocker, and the treads, the landing, and the exit share one walkable support.

## Still open

Sound is synthesized, with one volume control and simple stereo placement, not licensed recordings. Bots use door waypoints, stuck recovery, and line of sight; they do not have a navmesh. Online play and real payments are outside this demo. The sky is a gradient dome, and fog still softens it toward the ridge line.
