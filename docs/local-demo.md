# Local demo

Branch `cursor/bellhollow-assembly-3b40`. Run it with `npm install` and `npm run dev`, then open http://127.0.0.1:5173. The dev server listens on all interfaces (`host: true` in `vite.config.ts`) so a forwarded port can reach it. `strictPort` keeps it on 5173.

`?present=1` hides the pointer-lock invitation for captures. `#sandbox` starts the valley with the loadout already available. `#inspect-horizon`, `#inspect-cloister`, `#inspect-church`, `#inspect-stair`, and `#inspect-market` are fixed cameras.

## Match clock

A normal local match starts with the training wand, Basic Bolt, the ward, and base health. The satchel can be collected after 8 seconds. Collecting it keeps your current health unless the new maximum is lower, keeps status effects and supplies, and fills each carried wand. Sandbox skips the wait. The veil holds for 40 seconds, warns in the last 8, then walks through 130 m, 88 m, 52 m, and 30 m.

## Carried wands

Gear has two explicit wand choices. Each wand keeps its own four spell slots. Flicker attacks fire while held. Spire and Briar fire once per press. Astral charges and releases once. Basic Bolt keeps the training timing and does not use a magazine. Advanced wands have a per-instance magazine and a reserve shared by pattern. A reload only moves rounds that are actually in the reserve. An older shared spell save is copied onto each carried wand once, and the Spells page says so.

## Doors and rooms

Closed doors are hinged leaves. Interact (F, or the controller interact button) opens or closes the leaf you are facing, within about 2 m and in line of sight. The swing takes about half a second and reverses if you press again. A person standing in the swing pauses the leaf. Closed and moving leaves block movement, bolts, and sight. Open arches, including the shop balcony, stay open. Frames stay in the instanced walls. The leaves are drawn on their own, so the rest of the map is not rebuilt each frame. Hinge, latch, and shut cues are synthesized and placed in the world. A bot that meets a shut door on its path asks it to open and waits.

The market street, the inn, the shop, the apothecary, the church, the lodge, the mill, the farm, and the outbuildings carry counters, crates, barrels, and lamps. Dirt wears in at the thresholds. Reeds sit on the river margins, and leafy plants sway. Daylight is one sun. Lamps are warm pools and do not cast extra shadows.

## Checks

`npx tsc -b` passes. `npx tsx --test` passes 54 tests, including held flicker fire, charged astral release, reserve-limited reload, two-wand assignment, save migration, health kept on delivery, thin-wall sweeps, the cloister camera, and hinged doors on both wall axes.

A 16-actor match stepped for 120 frames at 60 Hz took 161 ms in Node, about 1.34 ms per step. In headless Chrome on this VM the renderer reported WebKit WebGL through SwiftShader, at 1280×720. After the first compiled frame, animation callbacks on the market view were about 17 ms apart, with one 14.7 s stall while shaders compiled. A draw counter on that same view recorded 1,150 draw calls and about 933,000 triangles for a present, bloom passes included. That is the software path. A desktop GPU was not available here, so 60 fps on hardware is unverified. Quality presets change pixel ratio, shadow map size, whether shadows cast, and how many trees and bushes are kept.

The street horizon camera looks between the market roofs at several ridges of different height and distance. Those meshes sit outside the playable bound and do not collide. Shutters sit on either side of the arched windows. Stair flights use the measured treads, a riser, and railing segments scaled along the rail’s long axis.

## Still open

Sound is synthesized, with one volume control and simple stereo placement, not licensed recordings. Bots use door waypoints, stuck recovery, and line of sight; they do not have a navmesh. Online play and real payments are outside this demo. The sky is a gradient dome, and fog still softens it toward the ridge line.
