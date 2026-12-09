# Inn doorway

Baseline `41cded8` and this branch, same pose, FOV 45, exposure 1.05, medium quality, 1280×720. The player stands at (14.4, 13.15) with feet at y 2.37, yaw −π/2, pitch −0.04, facing the inn's west door. That wall is the one with windows on both sides of the door. The east wall has the door only.

| Still | What it is |
| --- | --- |
| `inn-owner-before.jpg` | `41cded8`. Arched holes, daylight past the leaf, bare room. |
| `inn-owner.jpg` | Same pose after the bay. Oak frame, casements, bar. |
| `inn-exterior.jpg` | Outside that west door. |
| `inn-rake.jpg` | Along the east wall, plinth and door in profile. |
| `inn-landing.jpg` | Ground floor looking at the dogleg. |
| `inn-settle.jpg` | East door, settle, lamp. |
| `inn-hearth.jpg` | South wall, hearth and tables. |
| `inn-upper.jpg` | Guest room. |

`inn-walk.webm` is 2 fps, six pictures, three seconds. Between pictures the real `inputKey` / `engine.step(1/60)` ran 40, then 50, then 0, then 35, then 30 steps. The shoulder camera lerps, so `frames/03-inside.jpg` is still inside the door jamb while the body is already in the room. `frames/06-landing.jpg` is the body after it turned north inside. The west door id is `inn:w:0:13.0`. It was opened with `pose(id, 1)` for the entry and shut with `pose(id, 0)` before the stair steps.

Sandbox mode starts the player at (5.8, 13.2), yaw π, about 2.2 m west of the west door. `#match` is still a squad match and does not use that spawn.

Chrome was launched with `--use-gl=swiftshader`. The unmasked renderer is `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`. With 16 actors standing in the inn, three frames took 2951, 3046, and 2990 ms. A later interior frame with the other actors parked took about 4.2 s. `capture.json` records that. The draw-call counter on `gl.info.render` stayed at 1 because it is the last bloom pass, so this pass does not replace the household scene totals.

The bay is `tools/bay_kit.py` → `public/models/bay.glb`. Production bundle from the final export: `dist/assets/index-CpRnwyv_.js`.

## Still visible

- A grey roof timber breaks the guest-room ceiling just above the right-hand south window. It is part of `roof_14x14`, not a shutter. It stayed after the window head was shortened and after the top-floor shutters were removed and put back.
- The hearth in `inn-hearth.jpg` reads as a pale timber surround. The kit hearth is not a dark stone firebox.
- The wet cloak on the east wall reads as a flat grey panel from the settle camera.
- The scripted camera trails the body, so a fast step through the doorway puts the near plane in the jamb for one picture. The stair camera test still passes when the body is standing on the treads.
