#!/usr/bin/env python3
"""Video sitemap and watch pages (Matthijs, 2027-01-01).

- dist/sitemap-videos.xml lists exactly the built watch pages /videos/<slug>/, one
  <video:video> each, whose title, description, thumbnail_loc, content_loc, duration
  (seconds) and publication_date are that page's VideoObject name, description,
  thumbnailUrl, contentUrl, duration and uploadDate;
- no other page is in it (posts, guides and Home carry no VideoObject);
- dist/sitemap-index.xml lists /sitemap.xml and /sitemap-videos.xml;
- every watch page is indexable (no robots noindex meta), in /sitemap.xml, and shows
  the player first: nothing but the heading between <main> and the <video>.

Standard library only. Usage: python tools/check_video_sitemap.py (after npm run build)
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SITE = "https://receiptwhere.com"
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9", "v": "http://www.google.com/schemas/sitemap-video/1.1"}
LD = re.compile(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', re.S)
NOINDEX = re.compile(r'<meta name="robots" content="[^"]*noindex', re.I)
ISO = re.compile(r"PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")


def seconds(iso: str) -> int | None:
    m = ISO.fullmatch(iso or "")
    return None if not m else int(m[1] or 0) * 3600 + int(m[2] or 0) * 60 + int(m[3] or 0)


def nodes(data):
    if isinstance(data, dict):
        yield data
        for v in data.values():
            yield from nodes(v)
    elif isinstance(data, list):
        for v in data:
            yield from nodes(v)


def video_object(html: str) -> dict | None:
    vs = [n for b in LD.findall(html) for n in nodes(json.loads(b)) if n.get("@type") == "VideoObject"]
    return vs[0] if len(vs) == 1 else None


def player_first(html: str) -> bool:
    """Between <main ...> and the first <video: only the watch heading (eyebrow, <h1>)
    and wrappers; no paragraph of text, image or other content."""
    m = re.search(r"<main\b[^>]*>(.*?)<video\b", html, re.S)
    if not m:
        return False
    before = re.sub(r'<p class="eyebrow[^"]*">.*?</p>', "", m.group(1), flags=re.S)
    return not re.search(r"<(?:p|img|picture|ul|ol|table|iframe)\b", before)


def entry_problems(entry: dict, vo: dict | None) -> list[str]:
    if vo is None:
        return ["the page has not exactly one VideoObject"]
    want = {"title": vo.get("name"), "description": vo.get("description"), "thumbnail_loc": vo.get("thumbnailUrl"),
            "content_loc": vo.get("contentUrl"), "duration": str(seconds(vo.get("duration", ""))),
            "publication_date": vo.get("uploadDate")}
    return [f"<video:{k}> {entry.get(k)!r} is not the VideoObject's {w!r}" for k, w in want.items() if entry.get(k) != w]


def parse_video_sitemap(xml: str) -> dict[str, dict]:
    out = {}
    for url in ET.fromstring(xml).findall("s:url", NS):
        loc = url.findtext("s:loc", namespaces=NS)
        vids = url.findall("v:video", NS)
        out[loc] = {"count": len(vids), **({c.tag.split("}")[1]: (c.text or "") for c in vids[0]} if vids else {})}
    return out


def main() -> int:
    if not (DIST / "sitemap.xml").exists():
        print("yes  no sitemap in this build (pre-launch): nothing to check")
        return 0
    problems = []
    vs = DIST / "sitemap-videos.xml"
    if not vs.exists():
        print("NO   dist/sitemap-videos.xml is missing")
        return 1
    entries = parse_video_sitemap(vs.read_text(encoding="utf-8"))
    watch = {f"{SITE}/videos/{p.parent.name}/": p for p in sorted((DIST / "videos").glob("*/index.html"))}
    for loc in sorted(set(entries) - set(watch)):
        problems.append(f"{loc} is in the video sitemap but is not a built watch page")
    for loc in sorted(set(watch) - set(entries)):
        problems.append(f"the watch page {loc} is not in the video sitemap")
    pages = (DIST / "sitemap.xml").read_text(encoding="utf-8")
    for loc, f in watch.items():
        html = f.read_text(encoding="utf-8")
        if loc in entries:
            if entries[loc]["count"] != 1:
                problems.append(f"{loc}: {entries[loc]['count']} <video:video> entries (want 1)")
            problems += [f"{loc}: {p}" for p in entry_problems(entries[loc], video_object(html))]
        if NOINDEX.search(html):
            problems.append(f"{loc} is noindex")
        if f"<loc>{loc}</loc>" not in pages:
            problems.append(f"{loc} is not in /sitemap.xml")
        if not player_first(html):
            problems.append(f"{loc}: something other than the heading comes before the player")
    idx = DIST / "sitemap-index.xml"
    listed = [e.findtext("s:loc", namespaces=NS) for e in ET.fromstring(idx.read_text(encoding="utf-8")).findall("s:sitemap", NS)] if idx.exists() else []
    if listed != [f"{SITE}/sitemap.xml", f"{SITE}/sitemap-videos.xml"]:
        problems.append(f"sitemap-index.xml lists {listed!r}")
    for p in problems:
        print(f"NO   {p}")
    print(f"{'yes' if not problems else 'NO '}  video sitemap: {len(entries)} watch pages, each matching its VideoObject; "
          "watch pages indexable, player first; sitemap index lists both sitemaps")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
