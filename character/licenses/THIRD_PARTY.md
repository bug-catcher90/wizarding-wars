# Third-party assets — Wizarding Wars character

This character is assembled in Blender from licensed game-ready sources. Mixamo is used only as a motion-clip library; clips are retargeted onto our canonical Mixamo-compatible humanoid skeleton.

## MakeHuman nude base — CC0 1.0

- `public/models/human/body.glb`
- `public/models/human/hair.glb`
- `public/models/human/eyebrows.glb`

Anatomically complete nude human exported from MakeHuman (hm08 mesh, Mixamo-rigged). Public domain / CC0 1.0. Independently viewable in the browser test scene as mesh `Body`.

https://creativecommons.org/publicdomain/zero/1.0/

## Clothing meshes — CC0 1.0

- `public/models/clothes/shirt.glb` → Layer 1 tunic
- `public/models/clothes/trousers.glb` → Layer 1 trousers
- `public/models/clothes/shoes.glb` → Layer 1 boots
- `public/models/clothes/robe.glb` → Layer 2 robe

Game-ready clothing, rebound from Unreal-style vertex groups onto the canonical Mixamo skeleton. Public domain / CC0 1.0.

## Mixamo motion clips — Adobe Mixamo license

Used only as source animation. Not used as a character mesh or as spell choreography.

- Neutral Idle → `idle`
- Walking → `walk`
- Slow Run → `run`
- Jump → `jump` / `jump_takeoff` / `jump_air` / `jump_land`
- Crouch Idle → `crouch_idle` (rifle arms replaced)
- Crouch Walking → `crouch_walk`
- Dive Roll → `roll` / `roll_recover`

Adobe Mixamo animations may be used in games. Spell actions (`spell1`, `spell2`, `spell3`, `levioso`, `descendo`) are original keyframed gestures on the same skeleton, not Mixamo combat clips.

https://www.mixamo.com/

## Original work

- Canonical bind pose, garment bones (`garmentSleeve*`, `garmentSkirt*`, `garmentHem`), visibility-masked body, wand mesh
- Crouch / roll robe correctives
- Five original 1H wand spell actions
- Blender Python pipeline in `character/scripts/`
- Browser character player and test scene
