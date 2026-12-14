#!/usr/bin/env python3
"""Course pages and search (Chat, 2026-12-13): only a course's landing page may be
indexed.

  - public/_headers has an "X-Robots-Tag: noindex, nofollow" block for every path in
    PERSONAL_PATHS (course-edge/headers.js) under every course in courses.js, and no
    rule that detaches X-Robots-Tag;
  - for every course in this build: every page other than the landing page matches a
    personal path, carries <meta name="robots" content="noindex,nofollow"> and has no
    canonical link; the landing page has neither noindex nor a missing canonical.

The Functions' own rule (every response but the landing page) is tested in
course-edge/router.test.mjs. Prints one yes/no line per check; exits 1 on a failure.
"""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
TAG = "noindex, nofollow"

failed = False


def check(ok: bool, what: str) -> None:
    global failed
    print(f"{'yes' if ok else 'NO '}  {what}")
    failed |= not ok


slugs = re.findall(r'^\s+slug:\s*"([a-z0-9-]+)"', (ROOT / "course-edge" / "courses.js").read_text(encoding="utf-8"), re.M)
m = re.search(r"PERSONAL_PATHS\s*=\s*\[(.*?)\]", (ROOT / "course-edge" / "headers.js").read_text(encoding="utf-8"), re.S)
personal = re.findall(r'"([^"]+)"', m.group(1)) if m else []
check(bool(slugs) and bool(personal), f"courses {slugs}, {len(personal)} personal paths")

headers = (ROOT / "public" / "_headers").read_text(encoding="utf-8")
blocks: dict[str, list[str]] = {}
current = None
for line in headers.splitlines():
    if not line.strip() or line.lstrip().startswith("#"):
        continue
    if not line[0].isspace():
        current = line.strip()
        blocks.setdefault(current, [])
    elif current:
        blocks[current].append(line.strip())

check(not any("! X-Robots-Tag" in v for v in blocks.values()), "no rule detaches X-Robots-Tag")
for slug in slugs:
    missing = [p for p in personal if f"X-Robots-Tag: {TAG}" not in blocks.get(f"/{slug}/{p}", [])]
    check(not missing, f"_headers: /{slug}/ personal paths noindex" + (f" (missing: {', '.join(missing)})" if missing else ""))
    landing = [k for k, v in blocks.items() if k in (f"/{slug}/", f"/{slug}") and any(x.startswith("X-Robots-Tag") for x in v)]
    check(not landing, f"_headers: /{slug}/ landing page not noindex")


def matches(rel: str, pattern: str) -> bool:
    if pattern.endswith("/*"):
        return rel == pattern[:-2] or rel.startswith(pattern[:-1])
    return rel == pattern


for slug in slugs:
    base = DIST / slug
    if not (base / "index.html").exists():
        print(f"skip  /{slug}/ not in this build")
        continue
    landing = (base / "index.html").read_text(encoding="utf-8")
    check('name="robots"' not in landing and 'rel="canonical"' in landing, f"/{slug}/ landing indexable, with canonical")
    bad_match, bad_meta = [], []
    for f in sorted(base.rglob("index.html")):
        rel = f.parent.relative_to(base).as_posix()
        if rel == ".":
            continue
        if not any(matches(rel, p) for p in personal):
            bad_match.append(rel)
        html = f.read_text(encoding="utf-8")
        if '<meta name="robots" content="noindex,nofollow">' not in html or 'rel="canonical"' in html:
            bad_meta.append(rel)
    check(not bad_match, f"/{slug}/ every other page is a personal path" + (f" (not covered: {', '.join(bad_match)})" if bad_match else ""))
    check(not bad_meta, f"/{slug}/ every other page noindex, no canonical" + (f" (wrong: {', '.join(bad_meta)})" if bad_meta else ""))

sys.exit(1 if failed else 0)
