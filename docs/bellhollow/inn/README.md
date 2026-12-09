# Bellhollow inn

The playable inn is the public room, the kitchen, two private chambers, and the east-yard privy. `as-built.md` is the plan in world metres, including where the build differs from the sheets. The saved west-door pose is unchanged: player (14.4, 13.15), feet y 2.37, yaw −π/2, pitch −0.04, FOV 45, exposure 1.05, medium, 1280×720.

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

`inn-walk.webm` is one continuous HUD-on walk. It starts outside with the west door shut, then uses KeyF on the west door, the kitchen, both bedrooms, the east door, and the privy. The stair frames are in the file. Chrome was SwiftShader. The body was driven with KeyW and KeyF through `engine.step(1/60)`, 18 steps per corridor picture and 6 steps while the feet were on the stair. Playback is 3 fps, 75 frames, 960×540. The stills above stay at 1280×720. A 1280×720 screenshot on this machine read back in about 20 seconds, which is why the walk is the smaller frame.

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

`public/models/bay.glb` is 914 KB. `dress.glb` is 415 KB. The shared village `kit.glb` is 25 MB and was already in the game. The production bundle from this export is `dist/assets/index-BFFGBc6d.js`.

## Sources

Editable geometry is `tools/bay_kit.py` and `tools/sources/bellhollow-inn.blend`. Rebuild with `blender --background --python tools/bay_kit.py`. The dress set in `tools/dress_kit.py` still supplies the beds, hearth, trestle, stools, and washstand. Tests: `npx tsx --test src/game/*.test.ts src/data/*.test.ts src/rules/*.test.ts` (78 passed on this export).
