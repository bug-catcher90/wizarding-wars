# Bellhollow Inn studio

Map authority: [VILLAGE-MAP.md](../VILLAGE-MAP.md). Pack standard: [BUILDING-PIPELINE.md](../BUILDING-PIPELINE.md). Entry briefs: [EXTERIOR.md](./EXTERIOR.md), [INTERIOR.md](./INTERIOR.md).

The inn is built by four roles. Each role loads the skills in `.cursor/skills` before it edits.

## Tools

The engine is the right one. The art tool is not.

This game is three.js r187, React Three Fiber, and Blender 5.2.5. The playable scene already runs an `EffectComposer` in `MatchWorld`: bloom, vignette, SMAA, and ACES tone mapping. The village ground already uses albedo, normal, and roughness (`stone_nor.jpg`, `stone_rough.jpg`). Collision stays on the solids in `src/data/valley.ts`. None of that needs a new engine.

The inn shell cannot reach a Hogwarts Legacy read while it is made of boxes. `game_box` is retired for any surface in the Three Broomsticks frames: the gable, the hearth, the bar, the gallery, the stair. A flat color on a cube is a block, including a teal panel and an empty picture frame. Those come off. A photographed map belongs on a shaped mesh. The village stone, slate, and cobble maps are the ones already in the game. The walk in the reference frames is the plan: bar on the left as you enter, hearth ahead in a timber bay, stair up to an open gallery of stained glass. The combat lane, the west door, and the northeast stair stay where the tests put them until that plan is built as meshes, not as another skin.

The [MCP Market game-development catalog](https://mcpmarket.com/tools/skills/categories/game-development) lists thousands of skills. Most are Unity, Unreal, Godot, Bevy, store automation, or duplicate listings of the same Three.js page. Those engines do not apply. Text-to-3D generation does not apply either: the footprint, the door centers, and the passage are already frozen, and a generated mesh will not land on them.

What was added, because it matches the engine and the missing art step:

- Three.js, from [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills), aimed at r186 and checked against our r187: fundamentals, geometry, materials, lighting, textures, shaders, post-processing, loaders, asset pipeline.
- Blender 5.2, from [EL4CTEO/blender-skills](https://github.com/EL4CTEO/blender-skills): core, hard-surface modeling, PBR materials, texturing, texture baking, retopology and UVs, glTF export, asset QA, lighting look-dev.

Load `level-design` first, then `blender-hardsurface-modeling`, `blender-pbr-materials`, and `blender-texture-baking` for a hero, then `threejs-materials`, `threejs-textures`, and `threejs-postprocessing` when it lands in the game. The older `threejs-scene-setup`, `threejs-gltf-loading`, and `threejs-materials-lighting` skills still apply. Do not retune bloom to hide a flat mesh. The current bloom threshold is 0.86, so the room stays matte until a surface is actually bright.

## Order

Measure first. Model one hero. Dress the family only after that hero passes at 4 m.

1. Measure the body from the game, not from memory. Radius 0.3, eye 1.62, standing height 1.8. The jump and the passage are already tested. Do not resize a gap from a formula.
2. The blockout is `docs/bellhollow/inn/THREE-BROOMSTICKS.md`. That plan replaces the two-storey loft. Spawn stays (5.8, 13.2), yaw π. The hearth is on the east wall. The yard door, the fight lane, the stair, and the upper floors move as that plan says. Rewrite the tests to those routes. Do not loosen an assertion to hide a broken walk.
3. One hero is a mid-poly profile: bevels and weighted normals, or a high mesh baked to a low mesh. It ships with albedo, roughness, and an OpenGL normal. Judge it in `#sandbox` at about 4 m before copying it. A grayscale atlas tint is a blockout material. A box with a normal map is not a finished silhouette.
4. Light with the existing sun and hemisphere. Indoors, `InnFill` is the fill and the practicals are the pools. Do not add an unattached amber fill. Fit the sun's shadow camera to the inn while the player is there. Point lights do not cast shadows.
5. Export glTF from Blender, cache-bust `BAY_FILE`, and screenshot the hero in `#sandbox` before calling it done. Collision stays on the solids, not on the render mesh. Run `blender-asset-qa` on the export copy.

## What the inn is

Street: Hog's Head. Grey coursed rubble whose stones meet, mortar in the stone tile, a few stones proud, pale plaster above, an arched oak door, two leaded sashes, a slate roof, oxblood only on the fascia and the sign. The ground storey stays coursed rubble. A single flat stone skin was tried and failed at 4 m: it read as plaster. The next change to that wall is a beveled stone profile with a normal map, not another skin and not another field of loose blocks. Porch posts are the octagons at (6.45, 11.2) and (6.45, 14.8). No second post on top of them. The porch knees are still square timbers. They are the next hero: one curved brace, or they come off.

The building is the Three Broomsticks in `THREE-BROOMSTICKS.md`: three walkable floors, the bar and the public stair on the left as you enter, the hearth straight ahead, an open gallery, and a landing under the roof. No innkeeper. The lane stays empty in front of the hearth.

North is −Z. Footprint x 8–22, z 6–20. Ground y 2.35, storey 3.125.

## Checks

- `npx tsx --test src/game/bay.test.ts src/game/innProduction.test.ts src/game/stairWalk.test.ts` stays green. Do not edit a test to pass.
- From the west door, stone touches the arch and the posts are the two octagons.
- From the customer side of the counter, the front is a row of dark panels under one nosing.
- A chest-high shot at (14, 13) is clear, and a walk from (9.4, 13) still passes x 16.
