#!/usr/bin/env python3
"""Draft check: a build without SITE_DRAFTS=1 contains no draft post.

Reads the frontmatter of every post in src/content/blog/ for `draft: true`, then
checks that dist/ has no page, OG image, cover image or RSS item for those slugs,
and no page carrying the draft marker or an open copy placeholder ([CONFIRM …],
[SCREENSHOTS …]). Only meaningful for production-style builds; with
SITE_DRAFTS=1 (previews) it just reports what it would have checked.

Standard library only.
"""
from __future__ import annotations

import os
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
BLOG = ROOT / "src" / "content" / "blog"
DIST = ROOT / "dist"
PLACEHOLDER = re.compile(r"\[(?:CONFIRM|SCREENSHOTS)[^\]]*\]")


def drafts() -> list:
    out = []
    for f in sorted(BLOG.glob("**/*.md*")):
        m = re.match(r"^---\s*\n(.*?)\n---", f.read_text(encoding="utf-8"), re.S)
        if m and re.search(r"^draft:\s*true\s*$", m.group(1), re.M):
            out.append(f.relative_to(BLOG).with_suffix("").as_posix().lower())
    return out


def draft_covers() -> list:
    """File stems of the cover images of draft posts (cover: ./images/<stem>.<ext>)."""
    out = []
    for f in sorted(BLOG.glob("**/*.md*")):
        m = re.match(r"^---\s*\n(.*?)\n---", f.read_text(encoding="utf-8"), re.S)
        if m and re.search(r"^draft:\s*true\s*$", m.group(1), re.M):
            c = re.search(r"^cover:\s*[\"']?([^\"'\n]+?)[\"']?\s*$", m.group(1), re.M)
            if c:
                out.append(pathlib.PurePosixPath(c.group(1)).stem)
    return out


def main() -> int:
    slugs = drafts()
    # The sitemap never lists a draft, in any build.
    sm = DIST / "sitemap.xml"
    sitemap = sm.read_text(encoding="utf-8") if sm.exists() else ""
    in_sitemap = [s for s in slugs if f"/blog/{s}/" in sitemap]
    print(f"{'yes' if not in_sitemap else 'NO '}  sitemap.xml lists no draft")
    if os.environ.get("SITE_DRAFTS") == "1":
        print(f"preview build (SITE_DRAFTS=1): drafts allowed ({len(slugs)}: {', '.join(slugs) or '-'})")
        return 1 if in_sitemap else 0
    failed = bool(in_sitemap)
    rss = (DIST / "blog" / "rss.xml").read_text(encoding="utf-8") if (DIST / "blog" / "rss.xml").exists() else ""
    for slug in slugs:
        hits = [p for p in [DIST / "blog" / slug] if p.exists()]
        in_rss = f"/blog/{slug}/" in rss
        linked = [p for p in DIST.rglob("*.html") if f'href="/blog/{slug}/"' in p.read_text("utf-8")]
        ok = not hits and not in_rss and not linked
        failed |= not ok
        print(f"{'yes' if ok else 'NO '}  draft '{slug}' not in the build")
    # Astro names processed images <stem>.<hash>.<ext> under dist/_astro/.
    for stem in draft_covers():
        leaked = [p for p in (DIST / "_astro").glob(f"{stem}.*")] if (DIST / "_astro").is_dir() else []
        failed |= bool(leaked)
        print(f"{'yes' if not leaked else 'NO '}  draft cover '{stem}' not in the build"
              + "".join(f"\n       {p.relative_to(DIST)}" for p in leaked))
    marked = [p for p in DIST.rglob("*.html") if "Draft: shown on previews only" in p.read_text("utf-8")]
    failed |= bool(marked)
    print(f"{'yes' if not marked else 'NO '}  no page carries the draft marker"
          + "".join(f"\n       {p.relative_to(DIST)}" for p in marked))
    # Open copy placeholders, e.g. on /press/ (2026-12-19): fine on a preview, never live.
    open_ = [(p, m) for p in DIST.rglob("*.html") for m in PLACEHOLDER.findall(p.read_text("utf-8"))]
    failed |= bool(open_)
    print(f"{'yes' if not open_ else 'NO '}  no page has an open [CONFIRM ...] or [SCREENSHOTS ...] placeholder"
          + "".join(f"\n       {p.relative_to(DIST)}: {m}" for p, m in open_))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
