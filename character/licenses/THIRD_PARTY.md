# Third-party assets — Wizarding Wars character

This character is assembled in Blender from licensed game-ready sources. Mixamo is used only as a motion-clip library; clips are retargeted onto our canonical Mixamo-compatible humanoid skeleton.

## MakeHuman nude base — CC0 1.0

- `public/models/human/body.glb`
- `public/models/human/hair.glb`
- `public/models/human/eyebrows.glb`

Anatomically complete nude human exported from MakeHuman (hm08 mesh, Mixamo-rigged). Public domain / CC0 1.0. Independently viewable in the browser test scene as mesh `Body`. Male and female body shapes are its own `bodyMasculine` / `bodyFeminine` shape keys, transferred onto every mesh of the figure at build time.

## MakeHuman system assets — CC0 1.0

Kept under `character/source/makehuman/system/`. Explicitly released as CC0 in September 2020 by Data Collection AB, Joel Palmius and Jonas Hauquier.

| Use | Files |
| --- | --- |
| Hair | `system/hair/{short01,short02,short03,short04,afro01,bob01,bob02,ponytail01,braid01,long01}/` (`.mhclo`, `.obj`, diffuse) |
| Eyes | `system/eyes/high-poly/` plus iris pictures in `system/eyes/materials/` |
| Skin | `system/skins/young_{caucasian,african}_{male,female}/` |

The game ships JPEGs and grey hair PNGs derived from these under `public/models/character/{skin,eyes,hair}/`. Hair portraits for the Appearance page are in `public/ui/appearance/`.

https://creativecommons.org/publicdomain/zero/1.0/

## Wardrobe sources — MakeHuman community assets

Kept under `character/source/makehuman/` (mesh `.obj`, fitting data `.mhclo`, and the one normal map each look uses). All were made for the hm08 base mesh, so they fit the body vertex-for-vertex. `hm08_base.obj` is the MakeHuman base mesh (CC0 1.0).

| Slot | Piece in `wizard.glb` | Source asset | Author | Licence |
| --- | --- | --- | --- | --- |
| Outfit | `Shirt`, `Tie` | `elvs_male_shirt_tie_tucked1` | Elvaerwyn | CC BY |
| Outfit | `Vest` | `mindfront_knitted_sweater_01` | Mindfront (Sweden) | CC BY 4.0 |
| Outfit | `Trousers` | `mindfront_female_trousers_1` | Mindfront (Sweden) | CC BY 4.0 |
| Shoes | `Boots` | `culturalibre_male_boots` | culturalibre | CC0 1.0 |
| Handwear | `Gloves` | `toigo_gloves_short` | MRT | CC0 1.0 |
| Facewear | `GlassesFrame`, `GlassesLens` | `toigo_round_glasses_leopard` | MRT | CC0 1.0 |
| Robes | `Robe`, `RobeLining`, `RobeTrim`, `RobeClasp` | `mindfront_cardigan_long_open_front` | Mindfront (Sweden) | CC BY 4.0 |
| Robes | `Hood` | none, modelled by the build script | Wizarding Wars | original |
| Headwear | `Hat`, `HatBand` | none, modelled by the build script | Wizarding Wars | original |

Source: MakeHuman community asset repository, http://www.makehumancommunity.org/

- CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
- CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/

### Changes made to the CC BY assets

The licence asks that changes are stated. `character/scripts/wardrobe.py` makes all of them at build time, the files under `character/source/` are unmodified apart from the folds map noted below.

- Shirt and tie (Elvaerwyn): tie split from the shirt, cuff studs removed, tie shortened and tucked under the vest, the part of the shirt hidden by the vest and trousers removed, new baked textures.
- Knitted sweater (Mindfront): sleeves and crew neck cut away to make a V-neck vest, loosened, subdivided, new baked textures. Its normal map is used for the cable knit.
- Trousers (Mindfront): the part hidden by the vest removed, new baked textures. Its normal map is used for the weave.
- Long cardigan (Mindfront): lengthened below the waist, skirt widened, bell sleeves, subdivided, lining and gold piping added, clasp recoloured, new baked textures. `F_Cardigan_Long_Open_Front_NRM_folds.jpg` is a blurred, downsized copy of its normal map that keeps the folds and drops the knit pattern.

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

- Canonical bind pose, wand mesh, scalp cap and the thin cap under fitted hair
- Pointed hat and hat band, robe hood
- Garment fitting, layering, cover masks and the split body (`mhfit.py`, `layering.py`, `wardrobe.py`)
- All garment textures (procedural materials baked in Blender by `looks.py`), robe lining and piping
- Wardrobe icons in `public/ui/wardrobe/` (rendered from the built garments)
- Five original 1H wand spell actions
- Blender Python pipeline in `character/scripts/`
- Browser character player and test scene
