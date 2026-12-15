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


def _stamp_stone(stone_id, face_tint, face_rough, height, y0, y1, x0, x1, sid, tint, rough_v, hgt, rng):
    """Fill one stone with a wandering outline and a softened corner. Wraps in X."""
    h, w = stone_id.shape
    if y1 - y0 < 10 or x1 - x0 < 10:
        return
    yy = np.arange(y0, y1)
    xx = np.arange(x0, x1)
    nx = (xx - x0) / max(1, (x1 - x0))
    phase = float(rng.uniform(0, math.pi * 2))
    # A shallow wander on one edge. Both edges waving pinched the stones.
    amp = int(rng.integers(2, 7))
    top = int(rng.integers(3, 8)) + (amp * np.sin(nx * math.pi + phase)).astype(np.int32)
    bot = int(rng.integers(3, 9))
    left = int(rng.integers(4, 11))
    right = int(rng.integers(4, 11))
    Y = yy[:, None]
    X = np.broadcast_to(xx[None, :], (len(yy), len(xx)))
    top_b = np.broadcast_to(top[None, :], X.shape)
    bot_b = bot
    m = (Y >= y0 + top_b) & (Y < y1 - bot_b) & (X >= x0 + left) & (X < x1 - right)
    # One softened chip, large enough to read at a 20 cm course
    if rng.random() < 0.7:
        ch = int(rng.integers(8, 22))
        ch = min(ch, max(4, m.shape[0] // 3), max(4, m.shape[1] // 3))
        corner = int(rng.integers(0, 4))
        if corner == 0:
            m[:ch, :ch] &= (np.arange(ch)[:, None] + np.arange(ch)[None, :]) > ch * 0.7
        elif corner == 1:
            m[:ch, -ch:] &= (np.arange(ch)[:, None] + np.arange(ch)[None, ::-1]) > ch * 0.7
        elif corner == 2:
            m[-ch:, :ch] &= (np.arange(ch)[::-1, None] + np.arange(ch)[None, :]) > ch * 0.7
        else:
            m[-ch:, -ch:] &= (np.arange(ch)[::-1, None] + np.arange(ch)[None, ::-1]) > ch * 0.7
    rr = np.broadcast_to(np.mod(Y, h), m.shape)
    cc = np.broadcast_to(np.mod(X, w), m.shape)
    stone_id[rr[m], cc[m]] = sid
    face_tint[rr[m], cc[m]] = tint
    face_rough[rr[m], cc[m]] = rough_v
    height[rr[m], cc[m]] = hgt


def gen_stone(size=2048):
    """Weathered blue-grey masonry. One tile is ~3.2 m, so a course is ~20 cm.

    Base damp is NOT baked into the tile (it would stripe every repeat). The
    mesh vertex colours carry the wall-base damp.
    """
    rng = np.random.default_rng(42)
    n_rows = 16
    row_h = size / n_rows
    stone_id = np.zeros((size, size), dtype=np.int32)
    mortar = np.ones((size, size), dtype=np.float64)
    face_tint = np.zeros((size, size, 3), dtype=np.float64)
    face_rough = np.full((size, size), 0.88, dtype=np.float64)
    height = np.full((size, size), 0.16, dtype=np.float64)
    # Blue-grey, sage-grey, warm-grey — restrained, not rainbow
    palette = np.array(
        [
            [0.50, 0.54, 0.57],
            [0.46, 0.51, 0.54],
            [0.48, 0.53, 0.50],
            [0.56, 0.54, 0.50],
            [0.43, 0.47, 0.51],
            [0.52, 0.55, 0.56],
            [0.47, 0.50, 0.48],
            [0.54, 0.52, 0.49],
        ]
    )

    sid = 1
    # Uneven course heights — coursed rubble, not a ruled brick grid
    cuts = [0]
    y = 0.0
    while y < size - 8:
        h = float(rng.uniform(row_h * 0.58, row_h * 1.42))
        y = min(size, y + h)
        cuts.append(int(y))
    cuts[-1] = size
    for r in range(len(cuts) - 1):
        y0, y1 = cuts[r], cuts[r + 1]
        course_h = max(8, y1 - y0)
        offset = int(rng.integers(0, size // 5))
        if r % 2:
            offset += size // 7
        x = -offset
        while x < size:
            w = int(rng.integers(max(18, size // 16), max(40, size // 5)))
            x0 = max(0, x)
            x1 = min(size, x + w)
            # Mortar gaps vary per stone, and the course itself leans a few pixels
            mt = max(3, int(course_h * rng.uniform(0.07, 0.16)))
            mx = max(3, int(w * rng.uniform(0.04, 0.11)))
            lean = int(rng.integers(-3, 4))
            yy0 = max(0, y0 + mt + lean)
            yy1 = min(size, y1 - mt + int(rng.integers(-2, 3)))
            xx0, xx1 = min(size, x0 + mx), max(0, x1 - mx)
            if yy1 <= yy0 + 8 or xx1 <= xx0 + 8:
                x += w
                continue
            tint = palette[int(rng.integers(0, len(palette)))].copy()
            tint += rng.normal(0, 0.02, 3)
            _stamp_stone(
                stone_id, face_tint, face_rough, height,
                yy0, yy1, x0, x1, sid, tint,
                float(rng.uniform(0.72, 0.95)),
                float(rng.uniform(0.42, 0.82)),
                rng,
            )
            sid += 1
            x += w

    pit = _fbm(size, size, 5, seed=3, base=22)
    grain = _fbm(size, size, 4, seed=9, base=48)
    chip = _fbm(size, size, 4, seed=21, base=9)
    mortar = np.where(stone_id > 0, 0.0, 1.0)
    mask = stone_id > 0
    mask_f = mask.astype(np.float64)
    # A few extra pits that don't redraw the outline
    mask = mask & ~((grain > 0.88) & (pit > 0.7))
    stone_id = np.where(mask, stone_id, 0)
    mortar = np.where(mask, 0.0, 1.0)
    mask_f = mask.astype(np.float64)

    # Shallow dish in the face, a firmer rim, fine pitting
    body = _blur(mask_f, 4)
    rim = np.clip(mask_f - _blur(mask_f, 2), 0, 1)
    height = np.where(mask, height + 0.07 * (pit - 0.5) + 0.05 * rim - 0.06 * body * (chip > 0.55), 0.10)
    height = np.where(mask, height - 0.04 * (grain > 0.82), height)
    height = np.where(~mask, 0.08 + 0.03 * pit, height)

    # A few short runoff stains, not full-tile streaks
    streaks = np.zeros((size, size))
    for _ in range(10):
        cx = int(rng.integers(0, size))
        width = int(rng.integers(2, 5))
        y_start = int(rng.integers(0, size // 2))
        length = int(rng.integers(size // 10, size // 4))
        band = np.exp(-0.5 * ((np.arange(size) - cx) / max(1, width)) ** 2)
        fade = np.zeros(size)
        fade[y_start : min(size, y_start + length)] = np.linspace(0.5, 0.0, min(length, size - y_start))
        streaks += float(rng.uniform(0.03, 0.07)) * band[None, :] * fade[:, None]

    mortar_soft = _blur(mortar, 1)
    mortar_col = np.array([0.50, 0.48, 0.45]) + 0.06 * (pit - 0.5)[..., None]
    mix = np.clip(mortar_soft, 0, 1)[..., None]
    albedo = face_tint * (1.0 - mix) + mortar_col * mix
    albedo = np.where(
        mask[..., None],
        face_tint * (0.78 + 0.14 * pit[..., None]) + 0.045 * (grain - 0.5)[..., None],
        albedo,
    )
    moss = (~mask) & (pit > 0.78) & (grain < 0.18)
    albedo = np.where(moss[..., None], albedo * 0.55 + np.array([0.34, 0.40, 0.30]) * 0.45, albedo)
    albedo = albedo * (1.0 - streaks[..., None])
    grey = albedo.mean(axis=-1, keepdims=True)
    albedo = grey + (albedo - grey) * 0.72
    albedo = np.clip(albedo, 0, 1)

    rough = np.where(mask, face_rough + 0.05 * (pit - 0.5), 0.92)
    rough = np.where(moss, 0.96, rough)
    rough = np.clip(rough, 0.72, 0.97)
    height_s = _blur(height, 1)
    nor = _normal_from_height(height_s, strength=4.2)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1)), height_s


def gen_timber(size=2048):
    """Aged dark oak. Grain runs along U. The top band is faded red-brown trim.

    Faces map V across the member (0–1 in the oak, or into the trim band), so
    edge wear lands on the arrises and grain density stays metric along U.
    """
    rng = np.random.default_rng(7)
    v = np.linspace(0, 1, size)[:, None]
    u = np.linspace(0, 6, size)[None, :]
    # Fine, low-contrast grain so a beam stays one colour at street distance
    grain = 0.5 + 0.16 * np.sin(u * math.pi * 2 * 7.0 + 0.18 * np.sin(v * 22))
    grain = grain + 0.10 * _fbm(size, size, 4, seed=11, base=14)
    grain = grain + 0.04 * np.sin(u * 140 + v * 2)
    grain = np.clip(grain, 0.05, 0.95)

    knots = np.zeros((size, size))
    ys = np.arange(size)[:, None]
    xs = np.arange(size)[None, :]
    for _ in range(7):
        cx, cy = rng.uniform(0, size, 2)
        rad = rng.uniform(10, 28)
        d = np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2) / rad
        knots += np.clip(1.0 - d, 0, 1) ** 1.4 * rng.uniform(0.25, 0.55)

    # Occasional shallow splits along the grain
    splits = np.zeros((size, size))
    for _ in range(5):
        cy = int(rng.integers(size // 10, size - size // 10))
        x0 = int(rng.integers(0, size // 2))
        length = int(rng.integers(size // 8, size // 3))
        width = float(rng.uniform(0.6, 1.4))
        band = np.exp(-0.5 * ((np.arange(size) - cy) / width) ** 2)
        span = np.zeros(size)
        span[x0 : min(size, x0 + length)] = 1.0
        splits += band[:, None] * span[None, :] * 0.65

    # Small cross-grain tool marks
    tools = np.zeros((size, size))
    for _ in range(14):
        cx = int(rng.integers(0, size))
        cy = int(rng.integers(0, size))
        band = np.exp(-0.5 * ((np.arange(size) - cx) / 1.2) ** 2)
        span = np.exp(-0.5 * ((np.arange(size) - cy) / rng.uniform(6, 14)) ** 2)
        tools += band[None, :] * span[:, None] * 0.35

    oak = np.array([0.16, 0.10, 0.065])
    rich = np.array([0.24, 0.14, 0.085])
    greyed = np.array([0.30, 0.26, 0.22])
    albedo = oak + (rich - oak) * (0.42 + 0.28 * grain)[..., None]
    albedo = albedo * (1.0 - 0.22 * np.clip(knots, 0, 1)[..., None])
    albedo = albedo * (1.0 - 0.35 * np.clip(splits, 0, 1)[..., None])
    albedo = albedo * (1.0 - 0.08 * np.clip(tools, 0, 1)[..., None])
    # Arris wear — V is across the member, so the tile's top and bottom are the edges
    edge = np.clip(1.0 - np.minimum(v, 1 - v) * 9.0, 0, 1)
    albedo = albedo * (1 - 0.35 * edge[..., None]) + greyed * (0.35 * edge[..., None])
    # Faded red-brown trim occupies the top of the image.
    # Numpy row 0 is the top of the file, which Blender reads as V = 1,
    # and the fascia UVs sit in V 0.85–0.98.
    trim = (v < 0.16).astype(np.float64)
    red = np.array([0.40, 0.20, 0.13]) * (0.78 + 0.22 * grain)[..., None]
    red = red * (1 - 0.25 * edge[..., None]) + greyed * (0.2 * edge[..., None])
    albedo = albedo * (1 - trim[..., None]) + red * trim[..., None]
    albedo = np.clip(albedo, 0, 1)

    rough = 0.58 + 0.22 * grain + 0.1 * knots + 0.06 * splits - 0.1 * edge
    rough = np.where(trim > 0.5, rough + 0.06, rough)
    rough = np.clip(rough, 0.48, 0.88)
    height = _blur(0.42 + 0.16 * grain + 0.2 * knots - 0.12 * splits - 0.05 * edge, 1)
    nor = _normal_from_height(height, strength=2.0)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1)), height


def gen_plaster(size=2048):
    """Warm ivory limewash. Mostly quiet, with a chalky grain and a few cracks.

    Eaves staining is vertex colour, not a repeating band.
    """
    base = np.array([0.93, 0.89, 0.80])
    chalk = np.array([0.96, 0.93, 0.86])
    warm = np.array([0.90, 0.84, 0.72])
    broad = _fbm(size, size, 4, seed=2, base=2.5)
    fine = _fbm(size, size, 5, seed=8, base=28)
    trowel = 0.5 + 0.5 * np.sin(np.linspace(0, math.pi * 3.0, size)[:, None] + 1.4 * _fbm(size, size, 3, seed=14, base=4))
    trowel = _blur(trowel, 2)
    # A handful of short hairlines — most of the tile stays quiet
    rng = np.random.default_rng(30)
    ys = np.arange(size)[:, None]
    xs = np.arange(size)[None, :]
    cracks = np.zeros((size, size), dtype=np.float64)
    for _ in range(5):
        x0 = rng.uniform(0.08, 0.92) * size
        amp = rng.uniform(6, 22)
        freq = rng.uniform(1.2, 3.4)
        phase = rng.uniform(0, 6)
        cx = x0 + amp * np.sin(np.linspace(0, math.pi * freq, size) + phase)
        y0 = rng.uniform(0.04, 0.7) * size
        y1 = y0 + rng.uniform(0.06, 0.22) * size
        span = ((ys >= y0) & (ys <= y1)).astype(np.float64)
        d = np.abs(xs - cx[:, None])
        cracks += np.clip(1.0 - d / 1.15, 0, 1) * span
    cracks = np.clip(_blur(cracks, 1), 0, 1)

    albedo = base + (chalk - base) * (broad * 0.55)[..., None]
    albedo = albedo + (warm - base) * np.clip(broad - 0.62, 0, 1)[..., None] * 0.35
    albedo = albedo + (fine - 0.5)[..., None] * 0.055
    albedo = albedo + (trowel - 0.5)[..., None] * 0.028
    albedo = albedo * (1.0 - 0.10 * cracks[..., None])
    albedo = np.clip(albedo, 0, 1)

    rough = np.clip(0.90 + 0.06 * fine - 0.04 * trowel, 0.84, 0.98)
    height = _blur(0.5 + 0.045 * broad + 0.03 * fine + 0.04 * (trowel - 0.5) - 0.07 * cracks, 1)
    nor = _normal_from_height(height, strength=1.15)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1)), height


def gen_slate(size=2048):
    """Charcoal slate. 18 courses per tile; UVs make one course ~16 cm on the slope."""
    rng = np.random.default_rng(13)
    n_rows = 18
    row_h = size / n_rows
    albedo = np.zeros((size, size, 3))
    height = np.zeros((size, size))
    rough = np.full((size, size), 0.8)
    palette = np.array(
        [
            [0.20, 0.22, 0.25],
            [0.18, 0.22, 0.24],
            [0.22, 0.25, 0.23],
            [0.26, 0.26, 0.25],
            [0.16, 0.18, 0.21],
            [0.21, 0.23, 0.26],
        ]
    )
    for r in range(n_rows):
        y0 = int(r * row_h)
        y1 = int((r + 1) * row_h)
        offset = (r % 2) * (size // 11)
        x = -offset
        while x < size:
            w = int(rng.integers(size // 14, size // 8))
            x0, x1 = max(0, x), min(size, x + w)
            yy0, yy1 = y0 + 1, y1 - 3
            xx0, xx1 = x0 + 2, x1 - 2
            if yy1 <= yy0 + 2 or xx1 <= xx0 + 2:
                x += max(8, w)
                continue
            tint = palette[int(rng.integers(0, len(palette)))].copy()
            tint += rng.normal(0, 0.012, 3)
            albedo[yy0:yy1, xx0:xx1] = tint
            height[yy0:yy1, xx0:xx1] = 0.48 + rng.uniform(-0.06, 0.08)
            lip = slice(max(0, yy1 - 2), min(size, yy1 + 1))
            height[lip, xx0:xx1] = 0.82
            # Occasional chipped corner
            if rng.random() < 0.18:
                ch = int(rng.integers(3, 8))
                height[yy0 : yy0 + ch, xx0 : xx0 + ch] *= 0.4
                albedo[yy0 : yy0 + ch, xx0 : xx0 + ch] *= 0.75
            rough[yy0:yy1, xx0:xx1] = rng.uniform(0.66, 0.90)
            x += w
    fine = _fbm(size, size, 4, seed=4, base=26)
    cleavage = 0.5 + 0.5 * np.sin(np.linspace(0, 40, size)[:, None] * 0.35 + fine * 2)
    green = _fbm(size, size, 3, seed=19, base=4)
    albedo = albedo + (fine - 0.5)[..., None] * 0.035 + (cleavage - 0.5)[..., None] * 0.015
    moss = (green > 0.78) & (height < 0.4)
    albedo = np.where(moss[..., None], albedo * 0.75 + np.array([0.20, 0.26, 0.20]) * 0.25, albedo)
    albedo = np.clip(albedo, 0, 1)
    rough = np.clip(rough + 0.04 * (fine - 0.5), 0.62, 0.92)
    height = _blur(height + 0.04 * fine + 0.03 * (cleavage - 0.5), 1)
    nor = _normal_from_height(height, strength=3.4)
    return _to_u8(albedo), nor, _to_u8(np.stack([rough] * 3, axis=-1)), height


def gen_glass_rough(size=1024):
    """Soft pane variation and edge dirt. No directional streaks."""
    fine = _fbm(size, size, 4, seed=17, base=6)
    broad = _fbm(size, size, 3, seed=4, base=3)
    u = np.linspace(0, 1, size)[None, :]
    v = np.linspace(0, 1, size)[:, None]
    # A few pane cells; dirt gathers on their borders
    cells_u = np.abs((u * 4) % 1 - 0.5)
    cells_v = np.abs((v * 5) % 1 - 0.5)
    edge = np.clip(1.0 - np.minimum(cells_u, cells_v) * 14.0, 0, 1) ** 2.2
    # Centres stay near-clear. Dirt is a thin border, not a frost over the pane.
    rough = 0.045 + 0.05 * broad + 0.02 * fine + 0.42 * edge
    rough = np.clip(rough, 0, 1)
    return _to_u8(np.stack([rough] * 3, axis=-1))


def gen_iron(size=512):
    """Dark iron with small brighter rubbed spots."""
    pit = _fbm(size, size, 4, seed=9, base=8)
    rub = _fbm(size, size, 3, seed=2, base=3)
    rubbed = rub > 0.72
    albedo = np.array([0.12, 0.12, 0.13]) + (pit - 0.5)[..., None] * 0.04
    albedo = np.where(rubbed[..., None], albedo + 0.10, albedo)
    albedo = np.clip(albedo, 0, 1)
    rough = np.clip(0.62 - 0.28 * rubbed + 0.08 * (pit - 0.5), 0.28, 0.78)
    return _to_u8(albedo), _to_u8(np.stack([rough] * 3, axis=-1))


def _write_set(name, albedo, nor, rough, out_dir, height=None):
    os.makedirs(out_dir, exist_ok=True)
    _save_jpg(os.path.join(out_dir, f"{name}_diff.jpg"), albedo, 92)
    _save_png(os.path.join(out_dir, f"{name}_nor.png"), nor)
    _save_jpg(os.path.join(out_dir, f"{name}_rough.jpg"), rough, 90)
    if height is not None:
        _save_png(os.path.join(out_dir, f"{name}_height.png"), _to_u8(np.stack([height] * 3, axis=-1)))
    print("wrote", name, "→", out_dir)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shared", action="store_true", help="Also refresh shared public/textures stone+slate")
    ap.add_argument("--size", type=int, default=2048)
    args = ap.parse_args()
    size = args.size

    print("generating stone…", flush=True)
    s_a, s_n, s_r, s_h = gen_stone(size)
    _write_set("stone", s_a, s_n, s_r, OUT, s_h)

    print("generating timber…", flush=True)
    t_a, t_n, t_r, t_h = gen_timber(size)
    _write_set("timber", t_a, t_n, t_r, OUT, t_h)

    print("generating plaster…", flush=True)
    p_a, p_n, p_r, p_h = gen_plaster(size)
    _write_set("plaster", p_a, p_n, p_r, OUT, p_h)

    print("generating slate…", flush=True)
    sl_a, sl_n, sl_r, sl_h = gen_slate(size)
    _write_set("slate", sl_a, sl_n, sl_r, OUT, sl_h)

    print("generating glass + iron…", flush=True)
    _save_jpg(os.path.join(OUT, "glass_rough.jpg"), gen_glass_rough(1024), 90)
    iron_a, iron_r = gen_iron(512)
    _save_jpg(os.path.join(OUT, "iron_diff.jpg"), iron_a, 90)
    _save_jpg(os.path.join(OUT, "iron_rough.jpg"), iron_r, 90)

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
