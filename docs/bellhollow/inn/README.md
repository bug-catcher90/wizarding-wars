# Inn doorway

The saved west-door pose is in `camera.json`: player (14.4, 13.15), feet y 2.37, yaw −π/2, pitch −0.04, FOV 45, exposure 1.05, medium quality, 1280×720. That wall has windows on both sides of the door.

| Still | What it is |
| --- | --- |
| `inn-owner-before.jpg` | `41cded8`. Arched holes, daylight past the leaf, bare room. |
| `inn-art-before.jpg` | `ce89b03`, same pose. Bay, bar against the west pier, box furniture. |
| `inn-owner.jpg` | Same pose after this sprint. Supper on the left, paneled bar on the right, diamond-leaded windows, passage clear. |
| `inn-behind-bar.jpg` | Staff aisle, open back of the counter, shelf and window ahead. |
| `inn-return.jpg` | Back in the public room, facing the west door. |
| `inn-upper.jpg` | Guest room. The grey shaft above the south windows is gone. |
| `inn-exterior.jpg` | Outside that west door, from the previous pass. |
| `inn-landing.jpg` | Ground floor looking at the dogleg, from the previous pass. |

`inn-walk.webm` is the route: in through the west door, behind the counter, up the dogleg, both beds, and back down. Chrome was SwiftShader. The body was driven with `KeyW` and `engine.step(1/60)`, aiming at the next point the way the stair test does. Poses were rendered offline, about every 16th simulated step, and the file plays at 8 fps, so the walk is a little faster than real time. The west leaf was set open with `pose('inn:w:0:13.0', 1)` before the first frame so the offline step did not fight the hinge. Frames where the shoulder camera entered the east wall on the dogleg were left out. The pictures are the WebGL view; the HUD is in the stills, which were page screenshots.

Sandbox mode still starts at (5.8, 13.2), yaw π, about 2.2 m west of the west door.

## Profile

Same machine and flags as the `ce89b03` sample: `--use-gl=swiftshader`, unmasked renderer `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`. A 16-actor squad match, actors held inside the inn.

| View | n | median | p90 |
| --- | --- | --- | --- |
| West door | 5 | 2967 ms | 3817 ms |
| Public room | 5 | 3850 ms | 25049 ms |

The public-room p90 equals its maximum because one frame took 25 s. The minimum there was 3583 ms. Simulation inside those frames was 2–3 ms (n 12, median 2). `gl.info.render` still reads calls 1 and triangles 1 because the sample is the last bloom pass. The earlier west-door sample at `ce89b03` was 2951, 3046, and 2990 ms and was measured the same way.

Production bundle from this export: `dist/assets/index-BqbdUl_n.js`.

## What changed

The bar sits off the west wall with about a metre of staff space, an open back, and a south end the keeper can walk around. Supper is the west trestle: runner, cut loaf, bowl, and a chair pulled out. The hearth is on the south wall under the chimney. The chimney base now sits 6 cm above the ceiling; it used to hang through the guest room and read as a grey triangle over the south windows. Tankards, pitcher, trestle, cloak, hearth, beds, and the washstand were rebuilt in `tools/bay_kit.py` and `tools/dress_kit.py`.

## Still visible

- On the dogleg, a shoulder camera aimed into the corner can pass through the east wall or sit on a rail. Standing on the treads, the stair camera test still passes.
- From the saved doorway the runner and the quilt creases are small. The beds read more clearly from inside the guest room.
- The kit lantern at the guest-room ceiling is large and bright.
