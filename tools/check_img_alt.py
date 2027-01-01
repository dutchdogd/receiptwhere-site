#!/usr/bin/env python3
"""Image alt and title-length check on the build (Matthijs, 2027-01-01, after Bing's
site scan).

1. Every <img> in every dist/**/*.html has an alt attribute. Meaningful images
   (covers, video posters, screenshots) carry a description; purely decorative ones
   alt="". Note: Astro's <Picture> drops an empty alt, so a decorative <Picture>
   fails here; use a plain <img alt=""> for those.
2. No <title>, og:title or twitter:title over 60 characters still carries a site
   suffix (": ReceiptWhere", ": ReceiptWhere blog", ": a free course from
   ReceiptWhere", ": free courses from ReceiptWhere"): src/lib/title.ts drops the
   suffix when title + suffix would exceed 60. A long title without a suffix is
   reported, not failed (the page's own title is kept as written).

Standard library only. Usage: check_img_alt.py [dist-dir]
"""
from __future__ import annotations

import html
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
TITLE_MAX = 60
IMG = re.compile(r"<img\b[^>]*>", re.I | re.S)
ALT = re.compile(r"\salt(?:\s*=|[\s/>])", re.I)
TITLE = re.compile(r"<title>(.*?)</title>", re.I | re.S)
META = re.compile(r'<meta\s+(?:property|name)="(og:title|twitter:title)"\s+content="([^"]*)"', re.I)
SUFFIX = re.compile(r": (?:ReceiptWhere(?: blog)?|a free course from ReceiptWhere|free courses from ReceiptWhere)$")


def scan(dist: pathlib.Path) -> tuple[list, list, list]:
    no_alt, suffixed, long_plain = [], [], []
    for p in sorted(dist.rglob("*.html")):
        rel = "/" + p.relative_to(dist).as_posix()
        text = p.read_text(encoding="utf-8")
        for tag in IMG.findall(text):
            if not ALT.search(tag):
                no_alt.append((rel, tag))
        titles = [("title", html.unescape(m.strip())) for m in TITLE.findall(text)[:1]]
        titles += [(k, html.unescape(v)) for k, v in META.findall(text)]
        for kind, t in titles:
            if len(t) > TITLE_MAX:
                (suffixed if SUFFIX.search(t) else long_plain).append((rel, kind, t))
    return no_alt, suffixed, long_plain


def main() -> int:
    dist = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "dist"
    no_alt, suffixed, long_plain = scan(dist)
    print(f"{'yes' if not no_alt else 'NO '}  every <img> has an alt attribute"
          + "".join(f"\n       {r}: {t[:160]}" for r, t in no_alt))
    print(f"{'yes' if not suffixed else 'NO '}  no title over {TITLE_MAX} characters carries a site suffix"
          + "".join(f"\n       {r} {k} ({len(t)}): {t}" for r, k, t in suffixed))
    pages = sorted({r for r, _, _ in long_plain})
    if pages:
        print(f"note: {len(pages)} page(s) keep a title over {TITLE_MAX} characters as written:"
              + "".join(f"\n       {r}" for r in pages))
    return 1 if no_alt or suffixed else 0


if __name__ == "__main__":
    sys.exit(main())
