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

## Meshes

| Name | Role |
| --- | --- |
| Body | Nude base, independently viewable |
| BodyMasked | Head / neck / hands once clothing is on |
| Tunic, Trousers, Boots | Layer 1 |
| Robe | Layer 2, extra sleeve and skirt bones |
| Hair, Eyes, Eyebrows, Teeth, Tongue, Wand | Always on |

## Clips

Locomotion is retargeted Mixamo. Spells are original 1H wand gestures layered on the current stance.

The controller owns XZ displacement. Hip travel is planted in the GLB so root motion cannot double up with walk, jump, or roll.

## Test scene

Open `#looking-glass` or `#character-studio`. Nude first, then O for outfit, L for robe. Stance buttons plus 1–5 for the five spells.
