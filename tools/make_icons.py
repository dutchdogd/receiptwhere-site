#!/usr/bin/env python3
"""Draw public/favicon.ico (16/32/48, the simplified mark) and
public/apple-touch-icon.png (180, the full mark) with Pillow, on the app-icon tile.

Colours come from the :root tokens in src/styles/site.css. The shapes are a raster
drawing of src/brand/mark.svg in its 100-unit geometry (Pillow cannot draw the SVG
path, so the pin is a circle and a point). Run by hand; the images are committed.
Both are listed in protected.sha256: redrawing them needs approval.

    make_icons.py              write public/favicon.ico and public/apple-touch-icon.png
    make_icons.py --out DIR    write to DIR instead (to compare with the committed files)
"""
from __future__ import annotations

import argparse
import pathlib
import re

from PIL import Image, ImageDraw

REPO = pathlib.Path(__file__).resolve().parents[1]
SS = 8   # supersampling for smooth edges


def token_rgba(name: str) -> tuple[int, int, int, int]:
    """A colour token from site.css :root, following var() references."""
    css = (REPO / "src" / "styles" / "site.css").read_text(encoding="utf-8")
    root = re.search(r":root\s*\{(.*?)\n\}", css, re.S).group(1)
    tokens = dict(re.findall(r"--([\w-]+)\s*:\s*([^;]+);", root))
    value = tokens[name].strip()
    while (ref := re.fullmatch(r"var\(--([\w-]+)\)", value)):
        value = tokens[ref.group(1)].strip()
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", value):
        raise SystemExit(f"--{name} is not a hex colour: {value}")
    return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


NAVY, PIN, WHITE = token_rgba("navy"), token_rgba("amber"), token_rgba("white")


def mark(px: int, *, lines: bool, rounded: bool) -> Image.Image:
    s = px * SS / 100.0
    img = Image.new("RGBA", (px * SS, px * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, px * SS - 1, px * SS - 1], radius=22 * s, fill=NAVY)
    else:                                   # iOS rounds the corners itself
        d.rectangle([0, 0, px * SS, px * SS], fill=NAVY)
    # the pin: a circle (centre 50,42, r 26) and the point at (50,86)
    d.ellipse([24 * s, 16 * s, 76 * s, 68 * s], fill=PIN)
    d.polygon([(26.5 * s, 52 * s), (73.5 * s, 52 * s), (50 * s, 86 * s)], fill=PIN)
    # the receipt, zigzag bottom edge
    zig = [(39, 27), (61, 27), (61, 53), (57.3, 50.4), (53.7, 53), (50, 50.4),
           (46.3, 53), (42.6, 50.4), (39, 53)]
    d.polygon([(x * s, y * s) for x, y in zig], fill=WHITE)
    if lines:
        for y, w in ((32, 14), (37.5, 14), (43, 9)):
            d.rounded_rectangle([43 * s, y * s, (43 + w) * s, (y + 2.6) * s],
                                radius=1.3 * s, fill=NAVY)
    return img.resize((px, px), Image.LANCZOS)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=pathlib.Path, default=REPO / "public")
    out = ap.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    big = mark(256, lines=False, rounded=True)
    big.save(out / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    mark(180, lines=True, rounded=False).convert("RGB").save(out / "apple-touch-icon.png")
    print(f"wrote favicon.ico, apple-touch-icon.png to {out}")


if __name__ == "__main__":
    main()
