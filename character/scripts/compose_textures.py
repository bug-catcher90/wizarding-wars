#!/usr/bin/env python3
"""Fold a baked colour pass and its ambient occlusion into one JPEG, and
re-encode the tangent normal map. Runs outside Blender (needs Pillow, numpy).

compose_textures.py color.png ao.png normal.png base.jpg normal.jpg ao_strength normal_size
"""
import sys

import numpy as np
from PIL import Image


def main() -> None:
    color_path, ao_path, normal_path, base_out, normal_out, strength, normal_size = sys.argv[1:8]
    strength = float(strength)
    normal_size = int(normal_size)
    color = np.asarray(Image.open(color_path).convert("RGB"), dtype=np.float32) / 255.0
    ao = np.asarray(Image.open(ao_path).convert("L"), dtype=np.float32) / 255.0
    # Occlusion darkens in linear light; the colour pass is stored as sRGB.
    linear = np.power(color, 2.2)
    shade = 1.0 - strength * (1.0 - np.clip(ao * 1.15, 0.0, 1.0))
    out = np.power(np.clip(linear * shade[..., None], 0.0, 1.0), 1.0 / 2.2)
    Image.fromarray((out * 255.0 + 0.5).astype(np.uint8)).save(base_out, quality=90, subsampling=0)
    normal = Image.open(normal_path).convert("RGB")
    if normal.size[0] != normal_size:
        normal = normal.resize((normal_size, normal_size), Image.LANCZOS)
    normal.save(normal_out, quality=92, subsampling=0)


if __name__ == "__main__":
    main()
