"""Interior art for the wand shop: aged furniture wood and the framed wand chart.

  python3 tools/gen_ollivanders_interior_art.py [--wood-only | --chart-only]

Furniture wood is graded from the CC0 rough-wood scan in
public/textures/ollivanders/src. The pale shop floor is graded from the
structural timber map beside it. The wand chart is a fourth 1024 px column on
the right of tools/sources/ollivanders_portraits.png. The three portrait
columns on its left are left as they are.
"""

from __future__ import annotations

import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX = os.path.join(ROOT, "public", "textures", "ollivanders")
SCAN = os.path.join(TEX, "src")
ATLAS = os.path.join(ROOT, "tools", "sources", "ollivanders_portraits.png")
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SERIF_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"


def _blur_wrap(img, sigma):
    """Gaussian blur that wraps, so a tiling map still tiles."""
    h, w = img.shape
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    kernel = np.exp(-2.0 * (math.pi ** 2) * (sigma ** 2) * (fx * fx + fy * fy))
    return np.real(np.fft.ifft2(np.fft.fft2(img) * kernel))


def gen_furniture(size=1024):
    scan = Image.open(os.path.join(SCAN, "rough_wood_diff_2k.jpg")).convert("RGB").resize((size, size), Image.LANCZOS)
    rgb = np.asarray(scan, dtype=np.float32) / 255.0
    lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    lum = (lum - lum.mean()) / (lum.std() + 1e-6)
    # Fibre detail without the scan's plank-wide tone steps.
    fine = lum - _blur_wrap(lum, 14.0)
    fine = np.clip(fine, -1.6, 2.2)
    broad = _blur_wrap(lum, 60.0)
    broad = broad / (np.abs(broad).max() + 1e-6)
    # Long soft streaks along the grain, the way a hand-planed board takes stain.
    rng = np.random.default_rng(33)
    streak = rng.standard_normal((1, size)).astype(np.float32)
    streak = np.repeat(streak, size, axis=0)
    streak = _blur_wrap(streak, 5.0)
    streak += 0.35 * _blur_wrap(rng.standard_normal((size, size)).astype(np.float32), 22.0) * 8.0
    streak = streak / (np.abs(streak).max() + 1e-6)
    tone = np.clip(0.52 + fine * 0.13 + broad * 0.10 + streak * 0.16, 0.0, 1.0)
    # Old oak and walnut gone grey with dust: brown only in the deep grain.
    dark = np.array([0.215, 0.172, 0.138], dtype=np.float32)
    mid = np.array([0.385, 0.335, 0.288], dtype=np.float32)
    light = np.array([0.575, 0.530, 0.470], dtype=np.float32)
    low = np.clip(tone / 0.55, 0.0, 1.0)[..., None]
    high = np.clip((tone - 0.55) / 0.45, 0.0, 1.0)[..., None]
    col = dark + (mid - dark) * low
    col = col + (light - col) * high
    # Dust and handling grey the raised grain a little.
    grey = col.mean(axis=2, keepdims=True)
    dust = np.clip((tone - 0.5) * 1.6, 0.0, 1.0)[..., None] * 0.22
    col = col * (1.0 - dust) + (grey * np.array([1.04, 1.0, 0.94], dtype=np.float32)) * dust
    # Dark pores where the scan has open checks, kept shallow for indoor joinery.
    pores = np.clip((-fine - 0.9) * 0.5, 0.0, 0.35)[..., None]
    col = col * (1.0 - pores)
    out = np.clip(col, 0.0, 1.0)
    Image.fromarray((out * 255.0 + 0.5).astype(np.uint8)).save(
        os.path.join(TEX, "furniture_diff.jpg"), "JPEG", quality=92, optimize=True
    )

    nor = Image.open(os.path.join(SCAN, "rough_wood_nor_gl_2k.jpg")).convert("RGB").resize((size, size), Image.LANCZOS)
    n = np.asarray(nor, dtype=np.float32) / 255.0 * 2.0 - 1.0
    n[..., 0] *= 0.55
    n[..., 1] *= 0.55
    n[..., 2] = np.sqrt(np.clip(1.0 - n[..., 0] ** 2 - n[..., 1] ** 2, 0.05, 1.0))
    n = n / np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255.0 + 0.5).astype(np.uint8)).save(os.path.join(TEX, "furniture_nor.png"))

    rough = Image.open(os.path.join(SCAN, "rough_wood_rough_2k.jpg")).convert("L").resize((size, size), Image.LANCZOS)
    r = np.asarray(rough, dtype=np.float32) / 255.0
    r = (r - r.min()) / (r.max() - r.min() + 1e-6)
    # Matte, aged finish. No polished band anywhere.
    r = 0.84 + 0.15 * r
    Image.fromarray((r * 255.0 + 0.5).astype(np.uint8)).save(
        os.path.join(TEX, "furniture_rough.jpg"), "JPEG", quality=90, optimize=True
    )
    print("furniture mean", [round(float(v), 3) for v in out.reshape(-1, 3).mean(axis=0)], flush=True)


def gen_floor(size=1024):
    """Shop floor boards: the structural timber scan, bleached pale and grey by wear."""
    scan = Image.open(os.path.join(TEX, "timber_diff.jpg")).convert("RGB").resize((size, size), Image.LANCZOS)
    rgb = np.asarray(scan, dtype=np.float32) / 255.0
    lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    lum = (lum - lum.mean()) / (lum.std() + 1e-6)
    tone = np.clip(0.665 + lum * 0.085, 0.0, 1.0)[..., None]
    # A trace of the scan's own colour keeps the boards from reading as paint.
    tint = rgb / (rgb.mean(axis=2, keepdims=True) + 1e-6)
    col = tone * (0.72 * np.array([1.03, 1.0, 0.95], dtype=np.float32) + 0.28 * tint)
    out = np.clip(col, 0.0, 1.0)
    Image.fromarray((out * 255.0 + 0.5).astype(np.uint8)).save(
        os.path.join(TEX, "floor_diff.jpg"), "JPEG", quality=92, optimize=True
    )
    print("floor mean", [round(float(v), 3) for v in out.reshape(-1, 3).mean(axis=0)], flush=True)


def _gold(t):
    """Gilt ramp: shadow, body, highlight."""
    stops = ((0.0, (70, 46, 16)), (0.35, (150, 108, 40)), (0.65, (206, 164, 74)), (1.0, (246, 224, 150)))
    t = max(0.0, min(1.0, t))
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            return tuple(int(c0[i] + (c1[i] - c0[i]) * k) for i in range(3))
    return stops[-1][1]


def _wand(draw, x0, x1, y, wood, handle, seed):
    """One wand, handle on the left, tapering to the tip."""
    rng = np.random.default_rng(seed)
    length = x1 - x0
    grip = length * (0.20 + 0.06 * rng.random())
    thick = 9.0 + 3.0 * rng.random()
    tip = 2.4
    bend = (rng.random() - 0.5) * 10.0
    top = []
    bottom = []
    steps = 40
    for i in range(steps + 1):
        t = i / steps
        x = x0 + length * t
        half = thick * (1.0 - 0.80 * t) if x > x0 + grip else thick * (1.12 - 0.10 * math.sin(t * 40.0))
        half = max(tip, half)
        cy = y + bend * math.sin(t * math.pi)
        top.append((x, cy - half))
        bottom.append((x, cy + half))
    draw.polygon(top + bottom[::-1], fill=wood)
    # Grip: darker wrap, two turned rings, and a pommel.
    draw.polygon(
        [p for p in top if p[0] <= x0 + grip] + [p for p in bottom if p[0] <= x0 + grip][::-1],
        fill=handle,
    )
    for ring in (0.25, 0.92):
        rx = x0 + grip * ring
        draw.rectangle((rx - 3, y - thick * 1.32, rx + 3, y + thick * 1.32), fill=_gold(0.55))
    draw.ellipse((x0 - thick * 0.9, y - thick * 1.1, x0 + thick * 0.9, y + thick * 1.1), fill=handle, outline=_gold(0.5), width=2)
    # Highlight along the upper edge so the shaft reads round.
    hi = tuple(min(255, int(c * 1.45 + 28)) for c in wood)
    draw.line([(px, py + 2.2) for px, py in top if px > x0 + grip], fill=hi, width=2)
    lo = tuple(int(c * 0.55) for c in wood)
    draw.line([(px, py - 1.6) for px, py in bottom if px > x0 + grip], fill=lo, width=2)


def gen_wand_chart():
    atlas = Image.open(ATLAS).convert("RGB")
    # Portraits fill the first 3072 px. Running this twice repaints the chart only.
    w, h = 1024, atlas.size[1]
    portraits = atlas.crop((0, 0, 3 * w, h))
    rng = np.random.default_rng(27)
    # Teal cloth: mottled, with a weave and a darker edge.
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    mottled = _blur_wrap(rng.standard_normal((h, w)).astype(np.float32), 26.0)
    mottled = mottled / (np.abs(mottled).max() + 1e-6)
    fine = rng.standard_normal((h, w)).astype(np.float32) * 0.035
    weave = 0.030 * np.sin(xx * 1.9) * np.sin(yy * 1.9)
    edge = np.minimum(np.minimum(xx, w - xx) / (w * 0.5), np.minimum(yy, h - yy) / (h * 0.5))
    vignette = 0.70 + 0.30 * np.clip(edge * 2.2, 0.0, 1.0)
    base = np.array([0.105, 0.365, 0.385], dtype=np.float32)
    field = base[None, None, :] * (1.0 + mottled[..., None] * 0.30 + fine[..., None] + weave[..., None]) * vignette[..., None]
    field[..., 0] += mottled * 0.020
    tile = Image.fromarray((np.clip(field, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8))
    draw = ImageDraw.Draw(tile)

    frame = 104
    # Carved gilt frame: stepped mouldings, shaded so the outer edge catches light.
    for i in range(frame):
        t = i / (frame - 1)
        profile = 0.50 + 0.34 * math.sin(t * math.pi * 3.0 + 0.4) + 0.16 * math.sin(t * math.pi * 9.0)
        if t < 0.06 or t > 0.94:
            profile = 0.16
        draw.rectangle((i, i, w - 1 - i, h - 1 - i), outline=_gold(profile))
    # Leaf-and-dart run along the widest band.
    band = frame * 0.48
    step = 46
    def ornament(cx, cy, along_x):
        r = 15
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=_gold(0.78), outline=_gold(0.18), width=2)
        draw.ellipse((cx - 6, cy - 6, cx + 6, cy + 6), fill=_gold(0.30))
        if along_x:
            pts = [(cx + step * 0.5, cy - 11), (cx + step * 0.5 + 9, cy), (cx + step * 0.5, cy + 11), (cx + step * 0.5 - 9, cy)]
        else:
            pts = [(cx - 11, cy + step * 0.5), (cx, cy + step * 0.5 + 9), (cx + 11, cy + step * 0.5), (cx, cy + step * 0.5 - 9)]
        draw.polygon(pts, fill=_gold(0.92), outline=_gold(0.22))
    nx = int((w - 2 * frame) / step)
    for i in range(nx + 1):
        cx = frame + (w - 2 * frame) * i / nx
        ornament(cx, band, True)
        ornament(cx, h - band, True)
    ny = int((h - 2 * frame) / step)
    for i in range(ny + 1):
        cy = frame + (h - 2 * frame) * i / ny
        ornament(band, cy, False)
        ornament(w - band, cy, False)
    # Corner rosettes.
    for cx, cy in ((band, band), (w - band, band), (band, h - band), (w - band, h - band)):
        for k in range(8):
            ang = k * math.tau / 8
            px, py = cx + math.cos(ang) * 24, cy + math.sin(ang) * 24
            draw.ellipse((px - 13, py - 13, px + 13, py + 13), fill=_gold(0.70), outline=_gold(0.20), width=2)
        draw.ellipse((cx - 17, cy - 17, cx + 17, cy + 17), fill=_gold(0.95), outline=_gold(0.25), width=3)
        draw.ellipse((cx - 6, cy - 6, cx + 6, cy + 6), fill=_gold(0.25))
    # Bead row on the sight edge, then a dark rebate.
    inner = frame - 12
    for i in range(int((w - 2 * inner) / 15) + 1):
        bx = inner + i * 15
        for by in (inner, h - inner):
            draw.ellipse((bx - 5, by - 5, bx + 5, by + 5), fill=_gold(0.86), outline=_gold(0.2))
    for i in range(int((h - 2 * inner) / 15) + 1):
        by = inner + i * 15
        for bx in (inner, w - inner):
            draw.ellipse((bx - 5, by - 5, bx + 5, by + 5), fill=_gold(0.86), outline=_gold(0.2))
    draw.rectangle((frame, frame, w - frame, h - frame), outline=(16, 40, 44), width=5)

    gilt = (226, 190, 104)
    pale = (236, 222, 176)
    title = ImageFont.truetype(SERIF_BOLD, 50)
    sub = ImageFont.truetype(SERIF, 25)
    label = ImageFont.truetype(SERIF, 25)
    small = ImageFont.truetype(SERIF, 19)
    # Inner gold rule and corner stars.
    m = frame + 30
    draw.rectangle((m, m, w - m, h - m), outline=gilt, width=3)
    draw.rectangle((m + 9, m + 9, w - m - 9, h - m - 9), outline=(150, 124, 66), width=1)

    def star(cx, cy, r, fill=gilt):
        pts = []
        for k in range(8):
            ang = k * math.tau / 8 - math.pi / 2
            rad = r if k % 2 == 0 else r * 0.36
            pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
        draw.polygon(pts, fill=fill)

    for cx, cy in ((m + 34, m + 34), (w - m - 34, m + 34), (m + 34, h - m - 34), (w - m - 34, h - m - 34)):
        star(cx, cy, 15)
    text = "WANDS"
    box = draw.textbbox((0, 0), text, font=title)
    draw.text(((w - (box[2] - box[0])) / 2, m + 42), text, font=title, fill=gilt)
    text = "of the Bellhollow makers"
    box = draw.textbbox((0, 0), text, font=sub)
    draw.text(((w - (box[2] - box[0])) / 2, m + 106), text, font=sub, fill=pale)
    draw.line((m + 70, m + 150, w - m - 70, m + 150), fill=gilt, width=2)
    star(w / 2, m + 150, 11)

    wands = (
        ("HOLLY", "11 in.  phoenix feather", (214, 196, 160), (92, 60, 36)),
        ("YEW", "13 1/2 in.  unyielding", (128, 78, 44), (52, 32, 20)),
        ("EBONY", "12 1/4 in.  dragon heartstring", (40, 36, 36), (110, 84, 52)),
        ("WILLOW", "10 1/4 in.  swishy", (186, 150, 98), (70, 46, 30)),
        ("CHERRY", "9 3/4 in.  unicorn hair", (150, 70, 52), (60, 32, 26)),
        ("ASH", "12 3/4 in.  springy", (224, 212, 186), (120, 96, 68)),
        ("ELDER", "15 in.  rare", (96, 84, 72), (34, 28, 26)),
        ("VINE", "10 3/4 in.  supple", (160, 120, 70), (84, 58, 36)),
    )
    top = m + 196
    row = (h - m - 120 - top) / len(wands)
    for i, (wood, note, shaft, handle) in enumerate(wands):
        y = top + row * (i + 0.40)
        inset = 20 + (i * 37) % 56
        # Soft shadow under the wand so it sits on the cloth.
        shadow = Image.new("L", tile.size, 0)
        ImageDraw.Draw(shadow).line((m + 52 + inset, y + 11, w - m - 52 - (56 - inset), y + 13), fill=150, width=13)
        shadow = shadow.filter(ImageFilter.GaussianBlur(5))
        tile.paste((10, 34, 38), mask=shadow)
        draw = ImageDraw.Draw(tile)
        _wand(draw, m + 48 + inset, w - m - 48 - (56 - inset), y, shaft, handle, 90 + i)
        draw.text((m + 50, y + 24), wood, font=label, fill=gilt)
        box = draw.textbbox((0, 0), note, font=small)
        draw.text((w - m - 50 - (box[2] - box[0]), y + 29), note, font=small, fill=pale)
        box = draw.textbbox((0, 0), wood, font=label)
        x_a = m + 50 + (box[2] - box[0]) + 14
        x_b = w - m - 50 - (draw.textbbox((0, 0), note, font=small)[2]) - 14
        for dot in range(int(x_a), int(x_b), 11):
            draw.ellipse((dot, y + 40, dot + 2, y + 42), fill=(170, 146, 86))
    # Foot cartouche.
    foot = h - m - 74
    draw.line((m + 70, foot, w - m - 70, foot), fill=gilt, width=2)
    text = "The wand chooses the wizard"
    box = draw.textbbox((0, 0), text, font=sub)
    draw.text(((w - (box[2] - box[0])) / 2, foot + 14), text, font=sub, fill=pale)
    # Age: a warm glaze and a little grime toward the lower edge.
    arr = np.asarray(tile, dtype=np.float32) / 255.0
    grime = _blur_wrap(rng.standard_normal((h, w)).astype(np.float32), 40.0)
    grime = grime / (np.abs(grime).max() + 1e-6)
    arr *= (0.93 + 0.07 * grime)[..., None]
    arr *= np.array([1.0, 0.975, 0.92], dtype=np.float32)
    tile = Image.fromarray((np.clip(arr, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8))
    atlas = Image.new("RGB", (4 * w, h))
    atlas.paste(portraits, (0, 0))
    atlas.paste(tile, (3 * w, 0))
    atlas.save(ATLAS)
    print("wand chart", (w, h), "at", (3 * w, 0), "atlas", atlas.size, flush=True)


if __name__ == "__main__":
    import sys

    if "--chart-only" not in sys.argv:
        gen_furniture()
        gen_floor()
    if "--wood-only" not in sys.argv:
        gen_wand_chart()
