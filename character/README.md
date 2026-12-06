# Canonical wizard character

Blender-first pipeline. The browser game keeps its renderer and movement controller. Mixamo is only a motion-clip source.

## Build

```bash
character/scripts/build.sh
```

Requires Blender 4.2 at `/agent/tools/blender-4.2.11-linux-x64/blender` (override with `$BLENDER`).

Writes:

- `character/blender/wizard.blend` — editable source
- `public/models/character/wizard.glb` — skeleton, meshes, named clips
- `public/models/character/clips.json` — durations and spell release times
- `public/models/character/wardrobe.json` — which mesh belongs to which gear slot, when it is hidden, and the two sexes plus hair styles
- `public/models/character/skin/`, `eyes/`, `hair/` — pictures the game loads per player
- `public/ui/wardrobe/<slot>.png` — one icon per gear slot
- `public/ui/appearance/hair-<style>.png` — one portrait per hair style

Baked garment textures are cached in `character/build/wardrobe/` (not committed). A cold build bakes them again, which roughly doubles the build time. `compose_textures.py` runs outside Blender and needs Pillow and numpy.

Environment switches: `WW_SKIP_ICONS=1` skips the icon renders; `WW_PREVIEW=<dir>` renders Cycles stills of the dressed character into that folder, `WW_PREVIEW_ONLY=1` stops after them, and `WW_PREVIEW_SETS` picks the loadouts and views.

## Wardrobe

Six gear slots, one item each. Layer 1 is everything worn under the robe, layer 2 is the robe.

| Slot | Layer | Item | Meshes |
| --- | --- | --- | --- |
| headwear | 1 | Pointed Hat | `Hat`, `HatBand` |
| facewear | 1 | Scholar Lenses | `GlassesFrame`, `GlassesLens` |
| handwear | 1 | Hearth Gloves | `Gloves` |
| outfit | 1 | Scholar Uniform | `Shirt_p*`, `Tie`, `Vest_p*`, `Trousers_p*` |
| shoes | 1 | Cuffed Leather Boots | `Boots` |
| robes | 2 | Conservatory Robe | `Robe`, `RobeLining`, `RobeTrim`, `RobeClasp`, `Hood` |

`Body_p*`, `Eyes`, `Eyebrows`, `Teeth`, `Tongue` and `Wand` are always part of the character. `Hair`, `HairCap` and `Hair_<style>_p*` are the hair styles; the game shows one of them.

## Appearance

The figure is built once, in a neutral pose. `Male` and `Female` are shape keys on every mesh, taken from MakeHuman's `bodyMasculine` / `bodyFeminine` and carried onto clothes, hair and eyes by the skin they sit on. Each sex also has one uniform scale (about 1.04 / 0.95) so the shared skeleton still sits inside the limbs. The browser writes the chosen key into the vertices (`applyAppearance` in `characterPlayer.ts`) and puts that scale on a parent of the skinned root. Scaling the skinned root itself after bind explodes the figure.

Skin is a MakeHuman young-adult picture with painted underclothes, then a colour swatch. Eyes are MakeHuman high-poly eyeballs with a swapped iris picture. Hair is ten MakeHuman styles plus a cropped scalp and a bare head; a hat hides what sits under the brim, a robe tucks long hair at the collar.

How a garment is made (`wardrobe.py`):

1. **Fit.** Every garment except the hat and the robe's hood, which the script models itself, is a MakeHuman community asset for the hm08 base mesh, which is the body. `mhfit.py` places each garment vertex from the three body vertices its `.mhclo` names and copies their skin weights, so cloth bends exactly like the skin under it.
2. **Shape and layer.** In the bind pose each layer is pushed clear of the one beneath it (`layering.push_out`), or the inner one is pulled under (`pull_in`). Order: shirt, gloves, trousers, boots, tie, vest, robe. Around its armholes the vest also borrows the shirt's skin weights (`borrow_weights`), so the edge stays on top of the sleeve when the arm moves.
3. **Look.** `looks.py` bakes a procedural material (colour, ambient occlusion, normal) for each garment into JPEGs. The robe, hood and hat are baked grey and multiplied by a colour, so the game can tint them per wizard (`tint: "robe"` and `tint: "accent"` in `wardrobe.json`).
4. **Cover masks.** A face that cannot be seen when some set of slots is worn is hidden when exactly that set is worn. Each inner mesh is split into pieces by rule, for example `Body_p1` is the skin under the outfit and `Vest_p1` the part of the vest under the robe. The browser only switches `visible` on whole meshes: `setClothing` in `src/game/scene/characterPlayer.ts`.

`wardrobe.json`:

```json
{
  "slots": ["outfit", "shoes", "handwear", "robes", "headwear", "facewear"],
  "meshes": { "Body_p5": { "slot": "body", "hide": [1, 2], "faces": 493 } },
  "lift": { "shoes": 0.0087 }
}
```

`hide` is a list of bit masks over `slots`. The mesh is hidden when all slots of any one mask are worn; `[1, 2]` above means "hidden by the outfit, or by the shoes". `lift` raises the character so soles rest on the floor.

Licences and credits for every source asset are in `character/licenses/THIRD_PARTY.md`.

## Clips

Locomotion is retargeted Mixamo. Spells are original 1H wand gestures layered on the current stance.

The controller owns XZ displacement. Hip travel is planted in the GLB so root motion cannot double up with walk, jump, or roll.

## Test scene

Press X on the title screen for the main menu. Appearance, Gear, Skills and Settings are from there. Gear is the looking-glass: the character starts nude. Three gear boxes sit on each side: click one to open its item list, right-click it to put the item on or take it off. O toggles all of layer 1, L the robe, A/D turn the character, and the bars at the bottom pick stance, body action and spell. Direct link: `#gear` or `#looking-glass`. Appearance is `#appearance`.
