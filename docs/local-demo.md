# Local demo

Branch `cursor/bellhollow-assembly-3b40`. Run it with `npm install` and `npm run dev`, then open http://127.0.0.1:5173. The dev server listens on all interfaces (`host: true` in `vite.config.ts`) so a forwarded port can reach it. `strictPort` keeps it on 5173.

`?present=1` hides the pointer-lock invitation for captures. `#sandbox` starts the valley with the loadout already available. `#inspect-horizon`, `#inspect-cloister`, `#inspect-church`, `#inspect-stair`, and `#inspect-market` are fixed cameras.

## Match clock

A normal local match starts with the training wand, Basic Bolt, the ward, and base health. The satchel can be collected after 8 seconds. Collecting it keeps your current health unless the new maximum is lower, keeps status effects and supplies, and fills each carried wand. Sandbox skips the wait. The veil holds for 40 seconds, warns in the last 8, then walks through 130 m, 88 m, 52 m, and 30 m.

## Carried wands

Gear has two explicit wand choices. Each wand keeps its own four spell slots. Flicker attacks fire while held. Spire and Briar fire once per press. Astral charges and releases once. Basic Bolt keeps the training timing and does not use a magazine. Advanced wands have a per-instance magazine and a reserve shared by pattern. A reload only moves rounds that are actually in the reserve. An older shared spell save is copied onto each carried wand once, and the Spells page says so.

## Checks

`npx tsc -b` passes. `npx tsx --test` on the eight test files passes 53 tests, including held flicker fire, charged astral release, reserve-limited reload, two-wand assignment, save migration, health kept on delivery, thin-wall sweeps, and the cloister camera sitting outside solid geometry.

A 16-actor match stepped for 120 frames at 60 Hz took 98.6 ms in Node, about 0.82 ms per step. In headless Chrome on this VM the renderer reported WebKit WebGL through SwiftShader. Sampled animation frames on the horizon view were about 1.9 s to 15.5 s apart. That is the software path. A desktop GPU at 1080p was not available here, so 60 fps on hardware is unverified. Quality presets change pixel ratio, shadow map size, whether shadows cast, and how many trees and bushes are kept.

The street horizon camera looks between the market roofs at several ridges of different height and distance. Those meshes sit outside the playable bound and do not collide. Shutters sit on either side of the arched windows. Stair flights use the measured treads, a riser, and railing segments scaled along the rail’s long axis.

## Still open

Sound is synthesized, with one volume control and simple stereo placement, not licensed recordings. Bots use door waypoints, stuck recovery, and line of sight; they do not have a navmesh. Online play and real payments are outside this demo. The sky is a gradient dome, and fog still softens it toward the ridge line.
