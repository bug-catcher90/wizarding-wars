# Bellhollow Inn studio

The inn is built by four roles. Each role loads the skills in `.cursor/skills` before it edits. This game is three.js r187, so the router loads `threejs-scene-setup`, `threejs-gltf-loading`, and `threejs-materials-lighting`, plus `level-design`, `create-game-assets`, and `camera-systems`. Godot, Unity, Phaser, and Pixi skills do not apply.

## Order

`level-design` is first, dressing is last.

1. Measure the body from the game, not from memory. Radius 0.3, eye 1.62, standing height 1.8. The jump and the passage are already tested. Do not resize a gap from a formula.
2. The blockout is the solids in `src/data/valley.ts` and the frozen table in the floor plan. Doors, windows, the combat lane (x 8.90–21.20, z 12.55–13.45), the staff aisle, the kitchen door, the hatch, the bedroom doors, the stair, and the sandbox spawn (5.8, 13.2, yaw π) do not move.
3. Dress one hero, judge it in the running game at about 4 m, then repeat that hero across the family. Do not add a new layer of boxes on top of a mesh that already failed.
4. Light with the existing sun and hemisphere. Indoors, `InnFill` is the fill and the practicals are the pools. Do not add an unattached amber fill. Fit the sun's shadow camera to the inn while the player is there. Point lights do not cast shadows.
5. Export glTF from Blender, cache-bust `BAY_FILE`, and screenshot the hero in `#sandbox` before calling it done. Collision stays on the solids, not on the render mesh.

## What the inn is

Street: Hog's Head. Grey coursed rubble whose stones meet, mortar in the stone tile, a few stones proud, pale plaster above, an arched oak door, two leaded sashes, a slate roof, oxblood only on the fascia and the sign. A single flat stone skin was tried and failed at 4 m: it read as plaster. Porch posts are the octagons at (6.45, 11.2) and (6.45, 14.8). No second post on top of them.

Taproom: Three Broomsticks downstairs. One joined counter with a nosing and recessed panels, bottles with necks on the dresser, beams that sag, warm pools from the hearth, the bar, and the candle-rings. No innkeeper. The lane stays empty.

North is −Z. Footprint x 8–22, z 6–20. Ground y 2.35, storey 3.125.

## Checks

- `npx tsx --test src/game/bay.test.ts src/game/innProduction.test.ts src/game/stairWalk.test.ts` stays green. Do not edit a test to pass.
- From the west door, stone touches the arch and the posts are the two octagons.
- From the customer side of the counter, the front is a row of dark panels under one nosing.
- A chest-high shot at (14, 13) is clear, and a walk from (9.4, 13) still passes x 16.
