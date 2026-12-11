# Households and the stair strafe

> **ARCHIVED — not the live village.**  
> North/south “mender” cottages and the old apothecary coordinates here are from a **superseded** layout. Live lots and packs: [VILLAGE-MAP.md](../VILLAGE-MAP.md), [BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md). Keep this folder for historical stills only.

Captured in headless Chrome with `--use-gl=swiftshader`, viewport 1280×720, FOV 45, medium quality. The renderer string is `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`. A captured picture took about 12 s at the median and 17 s at the 90th percentile, because each frame is a full SwiftShader render. Playback rates below are of the encoded video, not of that render time.

The previous fixed views stay in `docs/bellhollow/house-pass/` and are the before comparison. These files are the after.

## Stills

| File | What it shows |
| --- | --- |
| north-entrance.jpg | Mender’s cottage from inside the room: sewing bench with open knee space, stool, folded red cloth, spool, and the south window. |
| north-corner.jpg | Same room from the other side, with the wizard. Red cloak over the chair, breakfast table, kettle and loaf. |
| north-006.jpg | A frame from the walk, wizard at the sewing bench. |
| south-entrance.jpg | Family dining nook with the wizard: wall bench, table set for three, chairs, coats by the door. Blue dresser and green screen are the other accent. |
| south-corner.jpg | From the south door: blue dresser, green curtain, sleeping alcove. |
| apo-flight.jpg | The apothecary dogleg from the ground floor, wizard beside it. |
| apo-landing.jpg | Landing and the rail, seen from the loft. |
| apo-loft-edge.jpg | Loft opening with the handrail, balusters, and the wizard. |
| apo-hearth.jpg | Recessed dark firebox and iron hook. The opening is no longer a white bloom. |
| apo-cabinet.jpg | Sales cabinet: lower cupboards, drawer band, moulded shelf, grouped jars, wizard for scale. |
| apo-approach.jpg | West door from the path. The foreground rock no longer fills the entrance. |
| apo-herbs.jpg | Close view of the east bed: broad leaves, a red flowering spike, and round woody crowns against the wall. |
| workshop-stoop.jpg | South door of the workshop with the short stone flight set into the grade. |

## Clips

`approach.webm` is 4 fps. Each picture is 18 simulation steps at 1/60 s, so playback is about 1.2× realtime. It is the walk from the street through the west door to the foot of the stair. A diagonal into the open rail stops there. That is the rail, not the tread-14 drop.

`stair-route.webm` is 5 fps. The climb pictures are 12 steps at 1/60 s, which is realtime. The player starts on the lower flight, climbs, and the later pictures are the tread-14 lean: yaw held at 0, KeyA for 60 steps, then KeyD for 90. The body stays on the flight and walks back. The clip reaches the loft (feet at the loft height). Some climb frames put the camera inside the east wall while the body is on the wall-side flight. That is the existing pull-in, not the body falling.

`north-walk.webm` and `south-walk.webm` are 5 fps, 12 steps per picture, realtime. The north walk reaches the sewing bench and stops on it, because the bench blocks. The door-to-door aisle is the route in `src/game/households.test.ts`. The south walk goes through the dining nook to the south door.

## Profile

16 actors, medium, 1280×720, SwiftShader. From `capture.json`:

| View | Draws | Triangles | Frame ms min / p50 / p90 / max |
| --- | ---: | ---: | --- |
| Market (2, 20) | 871 | 834,807 | 2064 / 2547 / 3338 / 4252 |
| Apothecary (88, 10) | 328 | 253,391 | 1336 / 1489 / 2029 / 2382 |
| North house | 745 | 599,242 | 2621 / 2906 / 3000 / 3370 |
| South house | 484 | 499,383 | 3308 / 3539 / 3608 / 3835 |

Simulation inside those frames: p50 2.4 ms, p90 2.6 ms, over 20 steps.

## What changed

`tools/dress_kit.py` is the authoring file. It builds original meshes (no third-party furniture) and writes `public/models/dress.glb` plus `src/data/dressManifest.ts`. New pieces: cabinet, desk, bedstead, sewbench, cloak, bowl, kettle, pot, dining table, dresser, wall bench, screen, toy, coats, chest, pegs, washstand, the faded patch, and the three plant silhouettes. The hearth firebox is a dark recess with a low ember, an iron hook, and a log niche.

`src/game/stairWalk.test.ts` is the named tread-14 regression and the 30/60/120 Hz dogleg pass. `src/game/households.test.ts` checks the two houses, the workshop approach, and the herb bed.

## Still visible

- At (92.34, 14.45) on the loft, a steer aimed into the guard stops. Walking back down the tread centers, which the dogleg test does, leaves the loft.
- A shoulder camera on the workshop’s lower slope can sit in the hill. The steps themselves are walkable: the stoop test climbs from (94, −76) to the south threshold.
- The east herb clusters read up close. From the south-east corner they are easy to miss beside the greenhouse.
