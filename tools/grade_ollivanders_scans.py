"""Turn CC0 Poly Haven scans into the Ollivanders surface set.

Sources (CC0, Poly Haven):
  rustic_stone_wall  — Dimitrios Savva, roughly dressed masonry, 1.52 m
  rough_wood         — Rob Tuytel, weathered grain, knots and splits, 0.50 m
  clay_plaster       — Amal Kumar, trowelled plaster relief, recoloured to warm ivory, 2.0 m
  kloofendal sky     — Greg Zaal / Jarod Guest, reflection environment for the glass

Geometry is not touched. Outputs land in public/textures/ollivanders/.
"""
from __future__ import annotations

import os

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "public", "textures", "ollivanders", "src")
OUT = os.path.join(ROOT, "public", "textures", "ollivanders")


def _lin(c: np.ndarray) -> np.ndarray:
    a = c.astype(np.float32) / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def _srgb(c: np.ndarray) -> np.ndarray:
    a = np.clip(c, 0.0, 1.0)
    s = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1.0 / 2.4) - 0.055)
    return np.clip(np.round(s * 255.0), 0, 255).astype(np.uint8)


def _load(name: str) -> np.ndarray:
    return np.asarray(Image.open(os.path.join(SRC, name)).convert("RGB"))


def _blur(lum: np.ndarray, radius: float) -> np.ndarray:
    peak = max(float(lum.max()), 1e-4)
    u8 = np.clip(lum / peak * 255.0, 0, 255).astype(np.uint8)
    blurred = Image.fromarray(u8, mode="L").filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(blurred, dtype=np.float32) / 255.0 * peak


def _save_jpg(path: str, rgb: np.ndarray, quality: int = 93) -> None:
    Image.fromarray(rgb, mode="RGB").save(path, quality=quality, subsampling=0)


def _save_png_from(name: str, dest: str) -> None:
    Image.open(os.path.join(SRC, name)).convert("RGB").save(dest, compress_level=3)


def _lum(lin: np.ndarray) -> np.ndarray:
    return lin[..., 0] * 0.2126 + lin[..., 1] * 0.7152 + lin[..., 2] * 0.0722


def grade_stone() -> None:
    img = _load("rustic_stone_wall_diff_2k.jpg")
    lin = _lin(img)
    lum = _lum(lin)
    # Earth and moss stay. The body is weathered grey, not a blue cast.
    chroma = lin - lum[..., None]
    body = np.array([0.94, 0.93, 0.90], dtype=np.float32)
    out = lum[..., None] * body + chroma * 0.55
    out_lum = np.maximum(_lum(out), 1e-4)
    out *= (lum / out_lum)[..., None]
    _save_jpg(os.path.join(OUT, "stone_diff.jpg"), _srgb(out))
    _save_png_from("rustic_stone_wall_nor_gl_2k.jpg", os.path.join(OUT, "stone_nor.png"))
    Image.open(os.path.join(SRC, "rustic_stone_wall_rough_2k.jpg")).convert("RGB").save(
        os.path.join(OUT, "stone_rough.jpg"), quality=92, subsampling=0
    )
    _save_png_from("rustic_stone_wall_disp_2k.jpg", os.path.join(OUT, "stone_height.png"))
    print("stone mean srgb", _srgb(out).mean(axis=(0, 1)))


def grade_wood() -> None:
    img = _load("rough_wood_diff_2k.jpg")
    lin = _lin(img)
    # Grey-brown oak, not bleached driftwood. Sheltered/trim shifts are vertex colour.
    warm = np.array([1.06, 0.98, 0.90], dtype=np.float32)
    out = lin * warm
    _save_jpg(os.path.join(OUT, "timber_diff.jpg"), _srgb(out))
    _save_png_from("rough_wood_nor_gl_2k.jpg", os.path.join(OUT, "timber_nor.png"))
    Image.open(os.path.join(SRC, "rough_wood_rough_2k.jpg")).convert("RGB").save(
        os.path.join(OUT, "timber_rough.jpg"), quality=92, subsampling=0
    )
    _save_png_from("rough_wood_disp_2k.jpg", os.path.join(OUT, "timber_height.png"))
    print("wood mean srgb", _srgb(out).mean(axis=(0, 1)))


def grade_plaster() -> None:
    height = np.asarray(Image.open(os.path.join(SRC, "clay_plaster_disp_2k.jpg")).convert("L")).astype(np.float32) / 255.0
    # Colour follows the trowel: broad limewash, shallow sweeps, fine grain. No drawn cracks.
    low = _blur(height, 48)
    mid = _blur(height, 8) - _blur(height, 24)
    high = height - _blur(height, 1.4)
    ivory = _lin(np.array([228, 214, 188], dtype=np.float32))
    high = _blur(high, 1.6)
    tone = (low - low.mean()) * 0.45 + mid * 0.7 + high * 0.12
    out = ivory.reshape(1, 1, 3) * (1.0 + tone[..., None] * 0.45)
    # A few soft warm stains, broad and quiet.
    rng = np.random.default_rng(3)
    stain = np.zeros_like(height)
    yy, xx = np.mgrid[0:height.shape[0], 0:height.shape[1]]
    for _ in range(3):
        cx = rng.uniform(0.2, 0.8) * height.shape[1]
        cy = rng.uniform(0.2, 0.8) * height.shape[0]
        rad = rng.uniform(90, 180)
        stain += np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * rad * rad))
    stain = np.clip(stain, 0, 1) * 0.035
    dirt = _lin(np.array([150, 124, 96], dtype=np.float32))
    out = out * (1.0 - stain[..., None]) + dirt * stain[..., None]
    out = np.clip(out, 0, 1)
    _save_jpg(os.path.join(OUT, "plaster_diff.jpg"), _srgb(out))
    _save_png_from("clay_plaster_nor_gl_2k.jpg", os.path.join(OUT, "plaster_nor.png"))
    rough = np.asarray(Image.open(os.path.join(SRC, "clay_plaster_rough_2k.jpg")).convert("L")).astype(np.float32) / 255.0
    rough = np.clip(rough * 0.35 + 0.62, 0, 1)
    rough_u8 = np.clip(np.round(rough * 255), 0, 255).astype(np.uint8)
    Image.fromarray(rough_u8, mode="L").convert("RGB").save(os.path.join(OUT, "plaster_rough.jpg"), quality=92)
    soft_h = _blur(height, 3.5) * 0.82 + height * 0.18
    h_u8 = np.clip(np.round(soft_h * 255), 0, 255).astype(np.uint8)
    Image.fromarray(h_u8, mode="L").convert("RGB").save(os.path.join(OUT, "plaster_height.png"))
    print("plaster mean srgb", _srgb(out).mean(axis=(0, 1)))


def grade_slate() -> None:
    src = os.path.join(SRC, "slate_diff_src.jpg")
    current = os.path.join(OUT, "slate_diff.jpg")
    if not os.path.isfile(src):
        Image.open(current).save(src, quality=95, subsampling=0)
    img = np.asarray(Image.open(src).convert("RGB"))
    lin = _lin(img)
    lum = _lum(lin)
    chroma = lin - lum[..., None]
    # Weathered charcoal, with only a little of the scan's blue-green left in.
    body = np.array([0.78, 0.82, 0.84], dtype=np.float32)
    out = lum[..., None] * body + chroma * 0.35
    out_lum = np.maximum(_lum(out), 1e-4)
    out *= (lum / out_lum)[..., None] * 0.72
    _save_jpg(os.path.join(OUT, "slate_diff.jpg"), _srgb(out))
    print("slate mean srgb", _srgb(out).mean(axis=(0, 1)))


def grade_glass() -> None:
    n = 1024
    yy, xx = np.mgrid[0:n, 0:n]
    u = xx / (n - 1)
    v = yy / (n - 1)
    edge = np.minimum(np.minimum(u, 1.0 - u), np.minimum(v, 1.0 - v))
    dirt = np.clip(1.0 - edge / 0.055, 0.0, 1.0) ** 1.6
    rng = np.random.default_rng(11)
    specks = rng.random((n, n)).astype(np.float32)
    specks = np.clip((specks - 0.994) / 0.006, 0, 1) * dirt
    rough = 0.012 + dirt * 0.07 + specks * 0.04
    rough = np.clip(rough, 0, 1)
    u8 = np.clip(np.round(rough * 255), 0, 255).astype(np.uint8)
    Image.fromarray(u8, mode="L").convert("RGB").save(os.path.join(OUT, "glass_rough.jpg"), quality=95)
    print("glass rough center/edge", float(rough[n // 2, n // 2]), float(rough[2, n // 2]))


def main() -> None:
    grade_stone()
    grade_wood()
    grade_plaster()
    grade_slate()
    grade_glass()
    print("wrote", OUT)


if __name__ == "__main__":
    main()
