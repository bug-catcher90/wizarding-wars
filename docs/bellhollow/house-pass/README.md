# House pass

> **ARCHIVED — not the live village.**  
> These stills and notes describe an **older farm / mill / cloister / greenhouse** layout (apothecary near ~88,10, etc.). The live map is Hogsmeade-traced Bellhollow: see [VILLAGE-MAP.md](../VILLAGE-MAP.md). Do **not** use this folder for lot positions, art direction, or agent instructions. Kept only as historical capture evidence.

Build `237b004c07ab81c44a74be40efe6bffdd98d4d43` on `cursor/bellhollow-assembly-3b40`. Captured 9 Dec 2026, 10:56 WET, from the normal match (`?present=1#match`).

The camera is the third-person gameplay camera. FOV 45, quality medium, exposure 1.05, viewport 1280×720. The sun stays fixed relative to the camera. There is no day clock. Bots were parked off the map for the route so the wizard stays readable. The performance sample turned all 16 actors back on.

## Route

`route.webm` holds the stills in order, about one second each. `frame-13.jpg` is a landing camera that sat inside the apothecary’s south wall, so that frame is left out of the clip. The stills to review are `01-path.jpg` through `09-garden.jpg`.

The route starts on the path west of the apothecary, opens the west door, walks to the cabinet wall, turns to the hearth, stands at the foot of the dogleg, passes the bed and the desk, and walks into the herb strip between the shop and the greenhouse.

| Still | What it shows |
| --- | --- |
| 01-path | West approach, door, chimney, wizard. The rock west of the shop fills the left of the frame. |
| 02-door-ajar | Leaf in the arch, wizard, continuous interior floor. |
| 03-inside | Open door, dogleg, prep table, no terrain through the floor. |
| 04-cabinet | Counter and north shelf at the wizard’s scale. Bottles sit on the measured tops. |
| 05-hearth | Window daylight, prep table, drying herbs. The hearth opening clips to white. |
| 06-stairs | Timber treads, stringers, and the return flight, with the wizard at the foot. |
| 07-bed | Kit bed, bedside candle, guarded loft opening, wizard beside the bed. |
| 08-desk | Chair, window light, reading shelf. |
| 09-garden | Shrubs, reed spikes, planters, wizard, greenhouse to the right. |

## Village views

`area-shop.jpg`, `area-inn.jpg`, `area-bakery.jpg`, `area-mill.jpg`, `area-lodge.jpg`, `area-farmhouse.jpg`, `area-barn.jpg`, `area-north-house.jpg`, `area-church.jpg`, `area-storehouse.jpg`, and `area-south-house.jpg` are gameplay-camera views with the wizard in frame. `area-workshop.jpg` is the south approach at (94, −78). The floor edge hangs over the slope there, and the camera sits in the grade, so the wizard is only a hat brim in the foreground.

## Performance

Renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver). This is the software path on this VM, not a discrete GPU.

| View | Draws / frame | Triangles / frame | Frame ms min / p50 / p90 / max |
| --- | ---: | ---: | --- |
| Market, player near (2, 20) | 863 | 707,982 | 2067 / 2858 / 4021 / 5257 |
| Apothecary, player near (88, 10) | 341 | 260,321 | 1397 / 1780 / 2519 / 2837 |

Simulation time, measured around `engine.step` and kept separate from the frame: n=12, p50 2.0 ms, p90 2.6 ms, mean 2.2 ms.

Triangle counts divide the element and array counts by three for `TRIANGLES`. Kit and dress meshes already share materials and draw as instances. The indoor drop from 863 draws to 341 is the closed shell and the camera frustum. No extra room-visibility pass was added.

## What this build changes

Kit and dress meshes scale once, requested size over the native size of the owning GLB. A decoded-geometry regression checks a counter at 2.24 × 0.92 × 0.68 m, a bottle_a at 0.18 × 0.436 × 0.18 m, a grass clump at 0.42 × 0.56 × 0.42 m, a rotated shelf, a resized bottle, a multipart counter, and the base height.

Rendered terrain under enclosed footprints, including triangles that straddle a wall, is cut back to the boundary. The shop near (−17.35, 6.65), the lodge near (−88.7, −89.35), and the storehouse near (111.9, 70.65) no longer show terrain above the floor. Ground floors are a 0.28 m slab. Courtyards, the greenhouse, the watchtower, and the street outside a door are left open.

Indoor stairs are one dogleg description for the mesh, the climb solids, and the loft hole: 18 risers of about 0.174 m, two flights of nine, 0.28 m going, 1.2 m clear width. Treads, stringers, and the handrail are timber planks. Outdoor cloister flights are unchanged.

`npx tsx --test` — 58 passed.

## Remaining defects

1. Hearth opening clips to white. Apothecary hearth at (83.15, 2.35, 14.6). Stand at (86.4, 12.2), yaw −0.94. See `05-hearth.jpg`. The flame material and the point light (intensity 16, distance 18) still overexpose the opening.
2. The sales wall is the kit shelf plus the dress counter. It is not a new floor-to-ceiling cabinet with a base cupboard and labeled jars. Dress meshes are authored in Blender by `tools/dress_kit.py`. This pass did not export new meshes.
3. The bed is the kit bed. The pillow is small on the red mattress. Desk knee space is two pedestal covers; `08-desk.jpg` shows the chair and the window more clearly than the knee hole.
4. Herb-strip reeds read as thin poles, and the flowers stay small at this camera distance. Shrubs are the rounded dress mesh. See `09-garden.jpg`.
5. Handrails are pitched planks. A camera at (93.5, 16.2), feet at 3.95 m, yaw π, entered the south wall (`frame-13.jpg`).
6. Workshop south grade drops away from the floor. Stand at (94, −78) facing the south door. See `area-workshop.jpg`.
7. The west approach rock (block centered near 72, 4) fills the left of `01-path.jpg`.
