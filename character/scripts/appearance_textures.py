#!/usr/bin/env python3
"""Pictures the game loads per player: skin, irises and hair.

Runs outside Blender (needs Pillow and numpy), after build_character.py has
written character/build/skin_regions.npz.

  skin/<tone>-<sex>.jpg   MakeHuman skin with plain underclothes painted on
  eyes/<colour>.jpg       MakeHuman irises
  hair/<style>.png        grey + alpha, so the game can colour the hair
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SYSTEM = ROOT / "character" / "source" / "makehuman" / "system"
REGIONS = ROOT / "character" / "build" / "skin_regions.npz"
OUT = ROOT / "public" / "models" / "character"

SKIN_SIZE = 2048
SKINS = {
    ("light", "male"): "young_caucasian_male/young_lightskinned_male_diffuse.png",
    ("light", "female"): "young_caucasian_female/young_lightskinned_female_diffuse.png",
    ("dark", "male"): "young_african_male/young_darkskinned_male_diffuse.png",
    ("dark", "female"): "young_african_female/young_darkskinned_female_diffuse.png",
}
EYES = ("brown", "brownlight", "green", "bluegreen", "blue", "lightblue", "deepblue", "grey", "ice")
HAIR = ("short01", "short02", "short03", "short04", "afro01", "bob01", "bob02", "ponytail01", "braid01", "long01")
HAIR_SIZE = 1024
# Mean brightness of a hair picture, so one colour swatch reads the same on every style.
HAIR_LEVEL = 0.6


def rasterise(size: int):
    """Body position and trunk weight for every texel of the skin picture."""
    data = np.load(REGIONS)
    uv, pos, trunk = data["uv"], data["pos"], data["trunk"]
    field = np.zeros((size, size, 4), dtype=np.float32)  # x, y, z, trunk
    hit = np.zeros((size, size), dtype=bool)
    px = uv.copy()
    px[..., 0] *= size
    px[..., 1] = (1.0 - px[..., 1]) * size
    values = np.concatenate([pos, trunk[..., None]], axis=-1)
    for t in range(len(px)):
        (x0, y0), (x1, y1), (x2, y2) = px[t]
        lo_x, hi_x = int(max(0, np.floor(min(x0, x1, x2)) - 1)), int(min(size - 1, np.ceil(max(x0, x1, x2)) + 1))
        lo_y, hi_y = int(max(0, np.floor(min(y0, y1, y2)) - 1)), int(min(size - 1, np.ceil(max(y0, y1, y2)) + 1))
        if hi_x < lo_x or hi_y < lo_y:
            continue
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-9:
            continue
        gx, gy = np.meshgrid(np.arange(lo_x, hi_x + 1) + 0.5, np.arange(lo_y, hi_y + 1) + 0.5)
        a = ((y1 - y2) * (gx - x2) + (x2 - x1) * (gy - y2)) / den
        b = ((y2 - y0) * (gx - x2) + (x0 - x2) * (gy - y2)) / den
        c = 1.0 - a - b
        # A texel of slack keeps the paint across seams when the picture is filtered.
        inside = (a >= -0.06) & (b >= -0.06) & (c >= -0.06)
        if not inside.any():
            continue
        val = a[..., None] * values[t, 0] + b[..., None] * values[t, 1] + c[..., None] * values[t, 2]
        block = field[lo_y:hi_y + 1, lo_x:hi_x + 1]
        block[inside] = val[inside]
        hit[lo_y:hi_y + 1, lo_x:hi_x + 1] |= inside
    return field, hit


def smooth(lo, hi, x):
    t = np.clip((x - lo) / (hi - lo), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def underclothes(field, hit, top: bool):
    """Alpha of the painted cloth: trunks for everyone, a band top for women."""
    y, z, trunk = (field[..., i] for i in (1, 2, 3))
    edge = 0.004
    on_trunk = smooth(0.45, 0.6, trunk)
    # Trunks: waistband under the navel, legs cut straight across the thigh.
    waist = 0.985 - 0.02 * smooth(0.0, 0.06, -y)  # dips at the front
    trunks = smooth(0.752 - edge, 0.752 + edge, z) * (1.0 - smooth(waist - edge, waist + edge, z)) * on_trunk
    cloth = trunks
    band = np.zeros_like(z)
    if top:
        band = smooth(1.165 - edge, 1.165 + edge, z) * (1.0 - smooth(1.312 - edge, 1.312 + edge, z)) * on_trunk
        cloth = np.maximum(cloth, band)
    # Hems: a slightly darker line where the cloth ends.
    hem = np.zeros_like(z)
    for line in (0.752 + 0.008, None):
        if line is not None:
            hem = np.maximum(hem, 1.0 - smooth(0.0, 0.009, np.abs(z - line)))
    hem = np.maximum(hem, 1.0 - smooth(0.0, 0.009, np.abs(z - (waist - 0.008))))
    if top:
        for line in (1.173, 1.304):
            hem = np.maximum(hem, (1.0 - smooth(0.0, 0.009, np.abs(z - line))) * (band > 0.5))
    return cloth * hit, hem


def paint_skin(regions) -> None:
    field, hit = regions
    rng = np.random.default_rng(7)
    weave = rng.normal(0.0, 1.0, (SKIN_SIZE, SKIN_SIZE)).astype(np.float32)
    out = OUT / "skin"
    out.mkdir(parents=True, exist_ok=True)
    for (tone, sex), rel in SKINS.items():
        skin = np.asarray(Image.open(SYSTEM / "skins" / rel).convert("RGB").resize((SKIN_SIZE, SKIN_SIZE), Image.LANCZOS), dtype=np.float32) / 255.0
        alpha, hem = underclothes(field, hit, top=sex == "female")
        # Undyed linen, kept light enough to read on dark skin and dark enough for light skin
        # once the game multiplies the picture by a skin tone.
        linen = np.array([0.36, 0.33, 0.31], dtype=np.float32) * (1.0 + 0.1 * weave[..., None]) * (1.0 - 0.28 * hem[..., None])
        cloth = np.clip(linen, 0.0, 1.0)
        a = alpha[..., None]
        final = skin * (1.0 - a) + cloth * a
        path = out / f"{tone}-{sex}.jpg"
        Image.fromarray((np.clip(final, 0, 1) * 255.0 + 0.5).astype(np.uint8)).save(path, quality=86, subsampling=0)
        print(f"[textures] {path.relative_to(ROOT)} {path.stat().st_size // 1024} kB")


def eyes() -> None:
    out = OUT / "eyes"
    out.mkdir(parents=True, exist_ok=True)
    for name in EYES:
        im = Image.open(SYSTEM / "eyes" / "materials" / f"{name}_eye.png").convert("RGB").resize((512, 512), Image.LANCZOS)
        im.save(out / f"{name}.jpg", quality=90)
    print(f"[textures] {len(EYES)} irises")


def hair() -> None:
    out = OUT / "hair"
    out.mkdir(parents=True, exist_ok=True)
    for style in HAIR:
        src = next(iter(sorted((SYSTEM / "hair" / style).glob("*diffuse.png"))))
        im = Image.open(src).convert("RGBA").resize((HAIR_SIZE, HAIR_SIZE), Image.LANCZOS)
        px = np.asarray(im, dtype=np.float32) / 255.0
        lum = px[..., 0] * 0.3 + px[..., 1] * 0.59 + px[..., 2] * 0.11
        alpha = px[..., 3]
        solid = alpha > 0.5
        # Same brightness for every style, strands kept: the brightest strands
        # go to white and a gamma puts the typical strand at HAIR_LEVEL.
        top = max(float(np.percentile(lum[solid], 98)), 1e-3)
        mean = float(np.median(lum[solid])) / top
        gamma = float(np.clip(np.log(HAIR_LEVEL) / np.log(np.clip(mean, 0.02, 0.98)), 0.3, 1.6))
        grey = np.clip(lum / top, 0.0, 1.0) ** gamma
        rgba = np.stack([grey, grey, grey, alpha], axis=-1)
        path = out / f"{style}.png"
        Image.fromarray((rgba * 255.0 + 0.5).astype(np.uint8), "RGBA").save(path, optimize=True)
        print(f"[textures] {path.relative_to(ROOT)} {path.stat().st_size // 1024} kB (mean {mean:.2f})")


def main() -> None:
    paint_skin(rasterise(SKIN_SIZE))
    eyes()
    hair()


if __name__ == "__main__":
    main()
