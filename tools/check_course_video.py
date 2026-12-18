#!/usr/bin/env python3
"""Course module videos in the build (Chat, 2026-12-18). The module pages need a
session, so check_live cannot see them; this checks the built pages instead.

For every <video> on a built course page:
- preload="metadata", controls, playsinline; no autoplay, muted or loop;
- src is a same-origin path under /course/ ending in .mp4, and that file is in dist/;
- the caption reads "Video with voiceover, about N min. Captions are in the video."
For every module whose Markdown sets video: the built module page has that player
(so a missing file is caught, not silently shown as no video).

Usage: python tools/check_course_video.py   (after npm run build)
"""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
CONTENT = {"first-year-guide": ROOT / "src/content/course",
           "beyond-the-receipt": ROOT / "src/content/beyond-the-receipt"}
VIDEO = re.compile(r"<video\b([^>]*)>", re.S)
CAPTION = re.compile(r"<figcaption>Video with voiceover, about \d+ min\. Captions are in the video\.</figcaption>")


def attrs(tag: str) -> dict[str, str | None]:
    return {m.group(1).lower(): m.group(2) for m in re.finditer(r'([\w-]+)(?:="([^"]*)")?', tag)}


def player_problems(html: str) -> list[str]:
    out = []
    for m in VIDEO.finditer(html):
        a = attrs(m.group(1))
        src = a.get("src") or ""
        if a.get("preload") != "metadata":
            out.append(f'preload is {a.get("preload")!r}, not "metadata"')
        for bad in ("autoplay", "muted", "loop"):
            if bad in a:
                out.append(f"has {bad}")
        for need in ("controls", "playsinline"):
            if need not in a:
                out.append(f"no {need}")
        if not re.fullmatch(r"/course/[a-z0-9/-]+\.mp4", src):
            out.append(f"src {src!r} is not a same-origin /course/….mp4 path")
        elif not (DIST / src.lstrip("/")).is_file():
            out.append(f"src {src} is not in dist/")
    if VIDEO.search(html) and len(CAPTION.findall(html)) != len(VIDEO.findall(html)):
        out.append("a player without the caption line")
    return out


def main() -> int:
    failed = 0
    players = 0
    for course, folder in CONTENT.items():
        if not (DIST / course).is_dir():
            continue  # switched off in this build
        for md in sorted(folder.glob("module-*.md")):
            m = re.search(r'^video:\s*"([^"]*)"', md.read_text(encoding="utf-8"), re.M)
            page = DIST / course / "learn" / md.stem / "index.html"
            html = page.read_text(encoding="utf-8") if page.is_file() else ""
            want = m.group(1) if m else ""
            has = re.search(r'<video\b[^>]*\bsrc="' + re.escape(want) + '"', html) if want else None
            if want and not has:
                print(f"NO   /{course}/learn/{md.stem}/ has no player for {want} (file missing?)")
                failed = 1
            for p in player_problems(html):
                print(f"NO   /{course}/learn/{md.stem}/: {p}")
                failed = 1
            players += len(VIDEO.findall(html))
    print(f"{'yes' if not failed else 'NO '}  course videos: {players} players, preload=metadata, "
          "no autoplay/muted/loop, same-origin, file in the build, caption line")
    return failed


if __name__ == "__main__":
    sys.exit(main())
