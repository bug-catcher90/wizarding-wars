# Bellhollow inn

| | |
| --- | --- |
| Lot id | `inn` |
| Map | [VILLAGE-MAP.md](../VILLAGE-MAP.md) |
| Pipeline | [BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md) |
| Pack entry | [EXTERIOR.md](./EXTERIOR.md) · [INTERIOR.md](./INTERIOR.md) · [STUDIO.md](./STUDIO.md) · [PLAN via THREE-BROOMSTICKS.md](./THREE-BROOMSTICKS.md) |
| Sisters | [ollivanders/](../ollivanders/), [pippin/](../pippin/) |

The playable inn is the public room, the kitchen, two private chambers, and the east-yard privy. `as-built.md` is the plan in world metres, including where the build differs from the sheets. The saved west-door pose is unchanged: player (14.4, 13.15), feet y 2.37, yaw −π/2, pitch −0.04, FOV 45, exposure 1.05, medium, 1280×720.

The playable shell is one mesh, `bay_inn`, exported from `tools/sources/bellhollow-inn.blend`. Neutral stills and the matching game frames are in `foundation/`. `as-built.md` lists the remaining defects. Concept stills for agents: `concept/` and `inn-art-*.jpg`.

The art finish is judged in that same shoulder camera. `compare-bar.jpg`, `compare-cabinet.jpg`, and `compare-frontage.jpg` put references 07, 05, and 02 beside the gameplay frame at the same height. The bar is a stocked oak dresser over a panelled counter. The street frame shows the guest-floor gable, the porch, and the bell board from down the market.

| Still | What it shows |
| --- | --- |
| `inn-production-before.jpg` | The same pose at `4a4ba32`, before this pass. |
| `inn-owner.jpg` | That pose after this pass. Supper on the left, the long counter on the right, the passage clear. |
| `inn-market.jpg` | The closed west door, the bell board, the step, and the bench. |
| `inn-behind.jpg` | The staff side, looking through the kitchen door. |
| `inn-kitchen.jpg` | Inside the kitchen, at the open leaf. |
| `inn-reverse.jpg` | The public room from the south. |
| `inn-gallery.jpg` | Both chamber doors shut. |
| `inn-west-doorway.jpg`, `inn-east-doorway.jpg` | Each open chamber from the gallery. |
| `inn-west-room.jpg`, `inn-east-room.jpg` | The curtained bed and the dragged quilt. |
| `inn-damage.jpg` | The split shutter, the scorch, and the splinters. |
| `inn-privy.jpg` | The yard privy from the path. |
| `inn-art-owner.jpg` | The saved west-door pose after the art finish. |
| `inn-art-bar.jpg` | The customer side of the stocked bar. |
| `inn-art-aisle.jpg` | The keeper’s side, dresser to the right of the counter. |
| `inn-art-hearth.jpg` | The communal trestle. |
| `inn-art-supper.jpg` | The window supper table and the settle. |
| `inn-art-settle.jpg` | The drop-leaf by the east settle. |
| `inn-art-rake.jpg` | The south wall and windows at a grazing angle. |
| `inn-art-street.jpg` | The frontage from down the market. |
| `inn-art-front.jpg` | The porch, the bell board, and the worn threshold. |
| `inn-art-kitchen.jpg` | The larder beside the kitchen table. |

`inn-walk.webm` is one HUD-on walk after the art finish. It starts outside with the west door shut, then uses KeyF on the west door, the kitchen, both bedrooms, the east door, and the privy. The stair dogleg is in the file: the first flight reaches y 3.91, the turn, then the landing at y 5.47. Chrome was SwiftShader (`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))`). The body was driven with KeyW and KeyF through `engine.step(1/60)`. Playback is 3 fps, 22 frames, 960×540. The stills stay at 1280×720.

Sandbox spawn is still (5.8, 13.2), yaw π, about 2.2 m west of the west door.

## Profile

Same SwiftShader renderer as the earlier sample: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`. No hardware GPU was available, so a 60 fps sign-off on a named laptop is still pending. Do not treat the gaps below as a sustained frame rate. They are warm `requestAnimationFrame` intervals with 16 local actors at 1280×720. Several views alternate between a short gap and a gap near 120 ms, and a screenshot of the same view costs about 20 seconds. Simulation inside the samples was 1.6–2.5 ms and is not a playability figure.

| View | n | median | p90 | min | max | calls | triangles |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Market | 5 | 11 ms | 170 ms | 9 | 170 | 1293 | 1,831,044 |
| Common room | 5 | 121 ms | 126 ms | 15 | 126 | 1234 | 1,544,607 |
| Kitchen | 5 | 22 ms | 32 ms | 21 | 32 | 809 | 513,016 |
| Guest gallery | 5 | 117 ms | 133 ms | 14 | 133 | 1031 | 1,693,953 |
| Yard | 5 | 12 ms | 17 ms | 11 | 17 | 861 | 559,151 |

Calls and triangles are the full scene for that view, including shadow and post. A short turning-and-door run recorded gaps of 18, 117, 12, 13, 16, 21, 124, and 15 ms.

`public/models/bay.glb` is 1.35 MB after the grain atlas. `dress.glb` is 415 KB. The shared village `kit.glb` is 25 MB and was already in the game. The production bundle from this export is `dist/assets/index-MlNDlP7m.js`.

A later sample, same viewport and 16 local actors, drew these full-frame counts. The common room moved from 1,234 calls to 1,251. The probe waited on a software present, several seconds a frame, so those waits are not a frame rate. A desktop GPU was still not available. Hardware 60 fps remains unverified.

| View | calls | triangles |
| --- | --- | --- |
| Market | 1057 | 880,270 |
| Common room | 1251 | 1,436,862 |
| Kitchen | 912 | 917,381 |
| Guest gallery | 800 | 756,056 |
| Yard | 878 | 778,928 |

## Sources

Editable geometry is `tools/bay_kit.py`, `tools/bay_assembly.py`, `tools/bay_tavern.py`, `tools/bay_dressing.py`, `tools/bay_joinery.py`, and `tools/sources/bellhollow-inn.blend`. Rebuild the kit and the shell together with `blender --background --python tools/bay_kit.py`. The dress set in `tools/dress_kit.py` still supplies the beds, stools, and washstand. The inn hearth is the shell breast plus `bay_hearthflame`.

## Dressing pass

Commit `57082bef1fffd54e6c43e880b16c442cca444c10` on `cursor/bellhollow-assembly-3b40`, parent `529b3b7`.

Baseline stills are `before/`. The same poses after this pass are `after/market.jpg`, `after/west.jpg`, `after/supper.jpg`, and `after/yard.jpg`. Player, feet, yaw, pitch, FOV 45, exposure 1.05, medium, 1280×720, HUD on. The west-door pose is still (14.4, 13.15), feet y 2.37, yaw −π/2, pitch −0.04.

Close views from the same session: `after/close-yard.jpg` and `after/close-breach.jpg` are the two faces of the hole. `after/close-candle.jpg` and `after/close-sconce.jpg` are the bar tapers and the bolted wall candle. `after/close-curtain.jpg` is the tied public-room casement. `after/close-mirror.jpg` is the west-bedroom mirror; the camera is partly inside the red bed hanging.

`inn-dress-walk.webm` is the HUD walk for this pass. 14 frames, 960×540, playback 3 fps. Street, west door, bar, hearth, the breach from inside, the east door, the breach from the yard, the landing, the gallery, both bedrooms, and back to the west-door pose. The west-bedroom frame looks south from the window so the lens is not inside the bed hanging.

Sandbox entry is `http://127.0.0.1:5173/#sandbox`. Production bundle from this export is `dist/assets/index-CotuECT8.js`. `public/models/bay.glb` is 7,884,808 bytes. The breach embeds the village plaster and wood-trim textures, which is why the file grew.

Renderer for every still and for the profile: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`. Software rendered. Hardware 60 fps was not measured.

The profile is a warm sample with 16 actors at 1280×720. Three samples were dropped, then seven `requestAnimationFrame` gaps were kept. Each gap includes the pose lock and a SwiftShader present, so the milliseconds are not a frame time a desktop GPU would show. Draw calls and triangles are `gl.info.render` for that frame: the directional shadow map and the color pass together. Bloom is on (duel intensity 0.4). Line count was 0. That is three passes in the frame, and the counter does not list them separately.

| View | median | p90 | calls | triangles |
| --- | --- | --- | --- | --- |
| Market | 5976 ms | 59487 ms | 1146 | 902,076 |
| Common room | 6919 ms | 35239 ms | 1298 | 1,414,927 |
| Kitchen | 5271 ms | 28507 ms | 975 | 876,001 |
| Guest gallery | 5919 ms | 41883 ms | 803 | 762,308 |
| Yard | 7540 ms | 7925 ms | 1418 | 1,448,292 |

The yard looks through the hole into the public room, so that view draws both sides.

### Defects still visible

- East wall, supper camera (16.5, 16.2, yaw about 1.23) and the interior breach close-up: the torn curtain is a pale panel on a rod. The public west curtain and the south-window curtains show folds. The torn one does not.
- West door, saved pose: the river panel reads as a framed picture. The face, cloak, and river of the ferrymaster are the east-wall portrait, readable from the supper camera, not from this west-door pose.
- Yard close-up (23.15, 13.85, yaw −π/2): the hole is irregular and the room shows through, with a short timber in the opening. The interior close-up shows the same opening and less of that timber. Soot does not read as a gradient dying onto the plaster.
- Market approach (3.2, 22.5): the gable is crooked and the sign is on a curved bracket. The heron-and-key emblem is a pale mark at that distance, not a readable bird. A dark roof shape sits west of the inn and can look detached.
- West bedroom mirror close-up: the lens is inside the red bed hanging. The mirror is the small framed panel beyond it.
- Supper camera: a dark blue rectangle hangs in the air to the right of the ferrymaster portrait.
- Low and high graphics presets were not rechecked on this export.

## Joinery pass

The sheet is the target. The shell record and the four elevations are `shell/`. In-game stills of the pieces that set the quality are `joinery/chair.jpg`, `joinery/trestle.jpg`, `joinery/cupboard.jpg`, and `joinery/window.jpg`, with the Blender isolates beside them. `joinery/upstairs-window.jpg` is the east bedroom casement. `joinery/kitchen-window.jpg` is the north window the kitchen return used to cross. HUD on, medium, FOV 45, SwiftShader, 1280×720.

`inn-joinery-walk.webm` walks both floors. 15 frames, 960×540, playback 3 fps. Doors are opened with the interact key, not by teleporting the leaf. Production bundle from this export is `dist/assets/index-vVNKmD3Y.js`. Tests: 80 passed. `npx tsc -b` passed.

### Defects still visible after the joinery pass

- The teal curtains read as striped panels at room distance. The rod and the tie to each side are there. The folds are shallow, and the cloth is blue-grey rather than the sheet’s softer teal.
- The torn curtain beside the breach is still the pale panel from the dressing pass.
- The east bedroom window keeps the single mended curtain, so that casement is not the paired bay.
- Cupboard and counter grain is a set of parallel bands. It follows the piece, and it is coarser than the trestle top.
- The chair crest is faceted where the spindles meet it. One joint at the upper right of the crest is still a small step.
- The street frame is posts and recessed panels. The market gable is the crooked profile seated on the west plate, and it still reads as its own triangle. The chimney breast is the south shaft in the shell, seated on the mantel.
- A dark blue cloth still hangs to the right of the ferrymaster portrait. Low and high presets were not rechecked. Hardware 60 fps was not measured.
- Walk frame 14, east bedroom: the lens is against the open door and a dark hanging. The casement is only a sliver at the right. `joinery/upstairs-window.jpg` is the clearer view of that window.
