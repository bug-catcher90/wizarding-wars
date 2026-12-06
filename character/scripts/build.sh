#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BLENDER="${BLENDER:-/agent/tools/blender-4.2.11-linux-x64/blender}"
mkdir -p "$ROOT/character/blender" "$ROOT/public/models/character"
"$BLENDER" --background --python "$ROOT/character/scripts/build_character.py"
python3 "$ROOT/character/scripts/merge_clips.py"
python3 "$ROOT/character/scripts/appearance_textures.py"
