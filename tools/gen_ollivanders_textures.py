#!/usr/bin/env python3
"""Author tileable PBR sets for Ollivanders stills + game (materials-only pass).

Outputs under public/textures/ollivanders/: stone, timber, plaster, slate
(diff / nor / rough). Also refreshes shared stone/slate used by ValleyMesh when
--shared is passed.
"""

from __future__ import annotations

import argparse
import math
import os
import struct
import zlib

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "textures", "ollivanders")
SHARED = os.path.join(ROOT, "public", "textures")


def _hash2(x, y, seed=0):
    n = np.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
    return n - np.floor(n)


def _value_noise(h, w, scale, seed=0):
    gy = np.linspace(0, scale, h, endpoint=False)
    gx = np.linspace(0, scale, w, endpoint=False)
    yy, xx = np.meshgrid(gy, gx, indexing="ij")
    x0 = np.floor(xx).astype(np.int32)
    y0 = np.floor(yy).astype(np.int32)
    fx = xx - x0
    fy = yy - y0
    ux = fx * fx * (3 - 2 * fx)
    uy = fy * fy * (3 - 2 * fy)

    def g(ix, iy):
        return _hash2(ix % scale, iy % scale, seed)

    n00 = g(x0, y0)
    n10 = g(x0 + 1, y0)
    n01 = g(x0, y0 + 1)
    n11 = g(x0 + 1, y0 + 1)
    nx0 = n00 * (1 - ux) + n10 * ux
    nx1 = n01 * (1 - ux) + n11 * ux
    return nx0 * (1 - uy) + nx1 * uy


def _fbm(h, w, octaves=5, seed=0, base=4.0):
    out = np.zeros((h, w), dtype=np.float64)
    amp = 0.5
    freq = base
    for o in range(octaves):
        out += amp * _value_noise(h, w, max(2, int(freq)), seed + o * 17)
        amp *= 0.5
        freq *= 2.0
    out -= out.min()
    out /= max(1e-6, out.max())
    return out


def _blur(img, r=1):
    """Cheap separable box blur (no scipy)."""
    out = img.astype(np.float64)
    for _ in range(max(1, r)):
        out = (np.roll(out, 1, 0) + out + np.roll(out, -1, 0)) / 3.0
        out = (np.roll(out, 1, 1) + out + np.roll(out, -1, 1)) / 3.0
    return out


def _normal_from_height(height, strength=1.0):
    dy, dx = np.gradient(height)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    length = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / length, ny / length, nz / length
    rgb = np.stack([(nx + 1) * 0.5, (ny + 1) * 0.5, (nz + 1) * 0.5], axis=-1)
    return (np.clip(rgb, 0, 1) * 255).astype(np.uint8)


def _to_u8(img):
    return (np.clip(img, 0, 1) * 255).astype(np.uint8)


def _save_png(path, rgb):
    """Minimal RGB PNG writer (no deps beyond zlib)."""
    h, w = rgb.shape[:2]
    if rgb.ndim == 2:
        rgb = np.stack([rgb, rgb, rgb], axis=-1)
    raw = b""
    for y in range(h):
        raw += b"\x00" + rgb[y].tobytes()

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def _save_jpg(path, rgb, quality=90):
    """Prefer Pillow; fall back to PNG rename if unavailable."""
    try:
        from PIL import Image

        Image.fromarray(rgb).save(path, "JPEG", quality=quality, optimize=True)
    except Exception:
        _save_png(path.replace(".jpg", ".png"), rgb)
        # Also write jpg-compatible via raw if pillow missing: store as png path used
        alt = path.replace(".jpg", ".png")
        if os.path.isfile(alt) and not os.path.isfile(path):
            # Copy bytes and hope loader accepts — better install pillow
            with open(alt, "rb") as src, open(path, "wb") as dst:
                dst.write(src.read())


def gen_stone(size=2048):
    """Weathered blue-grey coursed masonry — readable stones, quiet mortar."""
    rng = np.random.default_rng(42)
    # Course layout
    n_rows = 16
    row_h = size / n_rows
    stone_id = np.zeros((size, size), dtype=np.int32)
    mortar = np.ones((size, size), dtype=np.float64)
    face_tint = np.zeros((size, size, 3), dtype=np.float64)
    face_rough = np.full((size, size), 0.9, dtype=np.float64)
    height = np.full((size, size), 0.18, dtype=np.float64)

    palette = np.array(
        [
            [0.48, 0.51, 0.54],
            [0.45, 0.49, 0.53],
            [0.47, 0.50, 0.49],
            [0.52, 0.52, 0.50],
            [0.42, 0.46, 0.50],
            [0.50, 0.52, 0.54],
            [0.44, 0.47, 0.51],
        ]
    )

    sid = 1
    for r in range(n_rows):
        y0 = int(r * row_h)
        y1 = int((r + 1) * row_h)
        # stagger courses
        offset = (r % 2) * (size // 7)
        x = -offset
        while x < size:
            # Varied course heights + irregular widths (roughly dressed)
            w = int(rng.choice([size // 10, size // 8, size // 7, size // 6, size // 5]))
            x0 = max(0, x)
            x1 = min(size, x + w)
            # Uneven mortar width — not a continuous pale grid
            mt = max(1, int(row_h * rng.uniform(0.04, 0.11)))
            mx = max(1, int(w * rng.uniform(0.02, 0.06)))
            jitter_t = int(rng.integers(-3, 4))
            jitter_b = int(rng.integers(-3, 4))
            yy0 = max(y0 + mt // 2, y0 + mt + jitter_t)
            yy1 = min(size, y1 - mt + jitter_b)
            xx0, xx1 = x0 + mx, x1 - mx
            if yy1 <= yy0 + 4 or xx1 <= xx0 + 4:
                x += w
                continue
            tint = palette[int(rng.integers(0, len(palette)))].copy()
            tint += rng.normal(0, 0.01, 3)
            rough = float(rng.uniform(0.76, 0.93))
            h0 = float(rng.uniform(0.42, 0.72))
            # Soften stone rectangle corners slightly via inset noise later
            stone_id[yy0:yy1, xx0:xx1] = sid
            face_tint[yy0:yy1, xx0:xx1] = tint
            face_rough[yy0:yy1, xx0:xx1] = rough
            height[yy0:yy1, xx0:xx1] = h0
            mortar[yy0:yy1, xx0:xx1] = 0.0
            sid += 1
            x += w

    # Fine surface on stones
    pit = _fbm(size, size, 6, seed=3, base=18)
    grain = _fbm(size, size, 4, seed=9, base=40)
    chip = _fbm(size, size, 3, seed=21, base=8)
    mask = stone_id > 0
    height = np.where(mask, height + 0.08 * pit + 0.04 * grain - 0.05 * (chip > 0.72), 0.12 + 0.04 * pit)
    # Recess mortar
    height = np.where(mortar > 0.5, height * 0.35, height)

    # Rain streaks (vertical darkening under imaginary ledges)
    streaks = np.zeros((size, size))
    for _ in range(28):
        cx = int(rng.integers(0, size))
        width = int(rng.integers(3, 10))
        strength = float(rng.uniform(0.04, 0.12))
        col = np.linspace(0, 1, size)
        band = np.exp(-0.5 * ((np.arange(size) - cx) / max(1, width)) ** 2)
        streaks += strength * band[None, :] * (0.35 + 0.65 * col[:, None])

    # Base damp near bottom of tile (reads as wall base when V aligned)
    damp = np.linspace(0.14, 0.0, size)[:, None] * (0.7 + 0.3 * pit)

    # Soften mortar boundaries (break the continuous pale grid)
    mortar_soft = _blur(mortar, 2)
    mortar_col = np.array([0.48, 0.47, 0.44]) + 0.05 * (pit - 0.5)[..., None]
    mix = np.clip(mortar_soft, 0, 1)[..., None]
    albedo = face_tint * (1.0 - mix) + mortar_col * mix
    # Restore clear stone faces
    albedo = np.where(mask[..., None], face_tint * 0.92 + albedo * 0.08, albedo)
    # Sparse muted moss in sheltered joints only
    moss = (mortar > 0.5) & (pit > 0.75) & (grain < 0.22)
    albedo = np.where(moss[..., None], albedo * np.array([0.93, 0.97, 0.91]), albedo)
    albedo = albedo * (1.0 - streaks[..., None] * 0.35) * (1.0 - damp[..., None] * 0.75)
    albedo = albedo + 0.025 * (grain - 0.5)[..., None] * mask[..., None]
    # Pull saturation toward cohesive blue-grey
    grey = albedo.mean(axis=-1, keepdims=True)
    albedo = grey + (albedo - grey) * 0.48
    albedo = np.clip(albedo, 0, 1)

    rough = np.where(mask, face_rough + 0.06 * (pit - 0.5), 0.9 + 0.04 * pit)
    rough = np.clip(rough, 0.72, 0.97)

    height_s = _blur(height, 1)
    nor = _normal_from_height(height_s, strength=3.2)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1))


def gen_timber(size=2048):
    """Old dark oak — fine grain, muted umber, edge fade."""
    rng = np.random.default_rng(7)
    yy, xx = np.meshgrid(np.linspace(0, 1, size), np.linspace(0, 8, size), indexing="ij")
    # Longitudinal grain
    grain = np.sin(xx * math.pi * 2 + 0.35 * np.sin(yy * 18)) * 0.5 + 0.5
    grain += 0.25 * _fbm(size, size, 5, seed=11, base=12)
    grain += 0.12 * np.sin(xx * 40 + yy * 2.5)
    grain -= grain.min()
    grain /= grain.max()

    knots = np.zeros((size, size))
    for _ in range(18):
        cx, cy = rng.uniform(0, size, 2)
        rad = rng.uniform(18, 55)
        yy2 = (np.arange(size)[:, None] - cy) ** 2
        xx2 = (np.arange(size)[None, :] - cx) ** 2
        d = np.sqrt(xx2 + yy2) / rad
        knots += np.clip(1.0 - d, 0, 1) * rng.uniform(0.3, 0.7)

    base = np.array([0.22, 0.14, 0.09])  # deep brown
    rich = np.array([0.28, 0.16, 0.10])
    fade = np.array([0.34, 0.24, 0.18])  # exposed edge grey-cast
    painted = np.array([0.36, 0.18, 0.12])  # faded reddish-brown fascia

    board = (_fbm(size, size, 3, seed=5, base=3) > 0.55).astype(np.float64)
    albedo = base + (rich - base) * grain[..., None] * 0.55
    albedo = albedo * (1.0 - 0.18 * knots[..., None])
    albedo = np.where(board[..., None] > 0.5, albedo * 0.92 + painted * 0.08, albedo)
    # Edge wear bands
    edge = np.minimum(np.minimum(yy, 1 - yy), np.minimum(xx / 8.0, 1 - xx / 8.0))
    edge = np.clip(1.0 - edge * 14, 0, 1)
    albedo = albedo * (1 - 0.25 * edge[..., None]) + fade * (0.25 * edge[..., None])
    albedo = np.clip(albedo, 0, 1)

    rough = 0.62 + 0.22 * grain + 0.08 * knots - 0.12 * edge
    rough = np.clip(rough, 0.5, 0.9)
    height = _blur(0.45 + 0.2 * grain + 0.15 * knots - 0.08 * edge, 1)
    nor = _normal_from_height(height, strength=2.4)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1))


def gen_plaster(size=2048):
    """Aged lime plaster — warm ivory, soft trowel, quiet staining."""
    base = np.array([0.90, 0.86, 0.76])
    chalk = np.array([0.93, 0.90, 0.84])
    stain = np.array([0.72, 0.66, 0.58])
    broad = _fbm(size, size, 4, seed=2, base=3)
    fine = _fbm(size, size, 6, seed=8, base=24)
    cracks = (_fbm(size, size, 2, seed=30, base=6) > 0.78).astype(np.float64)
    # Soft vertical eaves stain
    yy = np.linspace(0, 1, size)[:, None]
    eaves = np.clip(1.0 - yy * 3.5, 0, 1) * 0.18 * (0.5 + 0.5 * broad)

    albedo = base + (chalk - base) * broad[..., None] * 0.35
    albedo = albedo + (fine - 0.5)[..., None] * 0.04
    albedo = albedo * (1.0 - eaves[..., None]) + stain * eaves[..., None]
    albedo = albedo * (1.0 - 0.12 * cracks[..., None])
    albedo = np.clip(albedo, 0, 1)

    rough = 0.88 + 0.08 * fine
    rough = np.clip(rough, 0.84, 0.98)
    height = _blur(0.5 + 0.08 * broad + 0.04 * fine - 0.06 * cracks, 1)
    nor = _normal_from_height(height, strength=1.4)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1))


def gen_slate(size=2048):
    """Aged charcoal slate with blue-green undertones, readable courses."""
    rng = np.random.default_rng(13)
    n_rows = 22
    row_h = size / n_rows
    albedo = np.zeros((size, size, 3))
    height = np.zeros((size, size))
    rough = np.zeros((size, size))
    palette = np.array(
        [
            [0.22, 0.24, 0.27],
            [0.20, 0.24, 0.26],
            [0.24, 0.26, 0.25],  # greenish
            [0.28, 0.28, 0.27],  # warmer grey
            [0.18, 0.20, 0.23],
        ]
    )
    for r in range(n_rows):
        y0 = int(r * row_h)
        y1 = int((r + 1) * row_h)
        offset = (r % 2) * (size // 10)
        x = -offset
        while x < size:
            w = int(rng.integers(size // 12, size // 6))
            x0, x1 = max(0, x), min(size, x + w)
            # overlap lip
            yy0 = y0 + 1
            yy1 = y1 - 2
            xx0 = x0 + 1
            xx1 = x1 - 1
            if yy1 <= yy0 or xx1 <= xx0:
                x += w
                continue
            tint = palette[int(rng.integers(0, len(palette)))].copy()
            tint += rng.normal(0, 0.015, 3)
            albedo[yy0:yy1, xx0:xx1] = tint
            height[yy0:yy1, xx0:xx1] = 0.55 + rng.uniform(-0.08, 0.1)
            # front edge lip
            height[yy1 : min(size, yy1 + 2), xx0:xx1] = 0.75
            rough[yy0:yy1, xx0:xx1] = rng.uniform(0.68, 0.9)
            x += w
    fine = _fbm(size, size, 5, seed=4, base=20)
    green = _fbm(size, size, 3, seed=19, base=5)
    albedo = albedo + (fine - 0.5)[..., None] * 0.04
    moss = green > 0.7
    albedo = np.where(moss[..., None], albedo * np.array([0.9, 1.05, 0.95]), albedo)
    albedo = np.clip(albedo, 0, 1)
    rough = np.clip(rough + 0.05 * (fine - 0.5), 0.62, 0.92)
    height = _blur(height + 0.05 * fine, 1)
    nor = _normal_from_height(height, strength=2.8)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1))


def _write_set(name, albedo, nor, rough, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    _save_jpg(os.path.join(out_dir, f"{name}_diff.jpg"), albedo, 92)
    _save_png(os.path.join(out_dir, f"{name}_nor.png"), nor)
    _save_jpg(os.path.join(out_dir, f"{name}_rough.jpg"), rough, 90)
    print("wrote", name, "→", out_dir)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shared", action="store_true", help="Also refresh shared public/textures stone+slate")
    ap.add_argument("--size", type=int, default=2048)
    args = ap.parse_args()
    size = args.size

    print("generating stone…", flush=True)
    s_a, s_n, s_r = gen_stone(size)
    _write_set("stone", s_a, s_n, s_r, OUT)

    print("generating timber…", flush=True)
    t_a, t_n, t_r = gen_timber(size)
    _write_set("timber", t_a, t_n, t_r, OUT)

    print("generating plaster…", flush=True)
    p_a, p_n, p_r = gen_plaster(size)
    _write_set("plaster", p_a, p_n, p_r, OUT)

    print("generating slate…", flush=True)
    sl_a, sl_n, sl_r = gen_slate(size)
    _write_set("slate", sl_a, sl_n, sl_r, OUT)

    if args.shared:
        # Shared game maps (jpg normals expected by ValleyMesh for stone/slate)
        os.makedirs(SHARED, exist_ok=True)
        _save_jpg(os.path.join(SHARED, "stone_diff.jpg"), s_a, 92)
        _save_jpg(os.path.join(SHARED, "stone_nor.jpg"), s_n, 92)
        _save_jpg(os.path.join(SHARED, "stone_rough.jpg"), s_r, 90)
        _save_jpg(os.path.join(SHARED, "slate_diff.jpg"), sl_a, 92)
        _save_jpg(os.path.join(SHARED, "slate_nor.jpg"), sl_n, 92)
        # Timber/plaster used from generated/
        gen_dir = os.path.join(SHARED, "generated")
        os.makedirs(gen_dir, exist_ok=True)
        _save_jpg(os.path.join(gen_dir, "timber.jpg"), t_a, 92)
        _save_jpg(os.path.join(gen_dir, "plaster.jpg"), p_a, 92)
        print("shared textures refreshed", flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
