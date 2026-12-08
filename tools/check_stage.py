#!/usr/bin/env python3
"""Stage check: dist/ matches site.stage.

site.stage holds "prelaunch" or "launch" (see src/integrations/stage.mjs).

prelaunch: dist/ holds exactly the files live today, nothing more and nothing less:
  the protected files (protected.sha256), public/fonts/*, _headers, and index.html,
  404.html and robots.txt, which equal prelaunch/ byte for byte.
launch: the full site is built (the home page is not the holding page; the S2
  pages, blog and sitemap exist).

Courses (course-edge/courses.js, courses.enabled; Chat 2026-12-02):
  The First-Year Business Records Guide follows site.stage. A course with a switch is
  in a launch build only when courses.enabled lists it: then its pages exist and the
  sitemap lists it; otherwise nothing of it is in dist/ (no pages, no files under
  /course/<slug>/) and no page links to it. A pre-launch build holds no course at all.

Prints yes/no lines; exits 1 on any failure. Standard library only.
"""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
# Switched courses: slug -> pages that must exist when it is on (course-edge/courses.js).
SWITCHED = {
    "beyond-the-receipt": ["index.html", "learn/index.html", "learn/module-1/index.html",
                           "learn/final-project/index.html", "learn/final-project/answers/index.html",
                           "certificate/index.html"],
}
COURSE1_PAGES = ["first-year-guide/index.html", "first-year-guide/learn/index.html",
                 "first-year-guide/certificate/index.html"]
DIST = ROOT / "dist"
PRELAUNCH = ROOT / "prelaunch"
STAGES = ("prelaunch", "launch")
# Files a pre-launch build takes from prelaunch/ (same list as src/integrations/stage.mjs).
PRELAUNCH_OWN = ("index.html", "404.html", "robots.txt")


def stage() -> str:
    value = (ROOT / "site.stage").read_text(encoding="utf-8").strip()
    if value not in STAGES:
        raise SystemExit(f"site.stage must be one of {', '.join(STAGES)}; found {value!r}")
    return value


def enabled_courses() -> set:
    """Slugs listed in courses.enabled (one per line; # comments and blanks ignored)."""
    text = (ROOT / "courses.enabled").read_text(encoding="utf-8")
    return {line.split("#", 1)[0].strip() for line in text.splitlines()} - {""}


def prelaunch_files() -> set:
    rows = (ROOT / "protected.sha256").read_text(encoding="utf-8").splitlines()
    files = {line.split(maxsplit=1)[1].strip() for line in rows if line.strip()}
    files |= {f"fonts/{p.name}" for p in (ROOT / "public" / "fonts").iterdir() if p.is_file()}
    return files | {"_headers"} | set(PRELAUNCH_OWN)


def main() -> int:
    failed = False

    def check(ok: bool, what: str):
        nonlocal failed
        failed |= not ok
        print(f"{'yes' if ok else 'NO '}  {what}")

    current = stage()
    print(f"site.stage: {current}")
    if not DIST.is_dir():
        print("NO   dist/ not built")
        return 1
    built = {p.relative_to(DIST).as_posix() for p in DIST.rglob("*") if p.is_file()}
    home = (DIST / "index.html").read_bytes()
    holding = (PRELAUNCH / "index.html").read_bytes()

    if current == "prelaunch":
        want = prelaunch_files()
        extra, missing = sorted(built - want), sorted(want - built)
        check(not extra, f"dist/ holds nothing beyond the pre-launch set ({len(want)} files)"
              + "".join(f"\n       extra: {p}" for p in extra))
        check(not missing, "dist/ holds the whole pre-launch set"
              + "".join(f"\n       missing: {p}" for p in missing))
        check(home == holding, "dist/index.html is the holding page (prelaunch/index.html)")
        for name in PRELAUNCH_OWN[1:]:
            check((DIST / name).is_file()
                  and (DIST / name).read_bytes() == (PRELAUNCH / name).read_bytes(),
                  f"dist/{name} is prelaunch/{name}")
    else:
        check(home != holding, "dist/index.html is the full home page, not the holding page")
        for rel in ["features/index.html", "pricing/index.html", "about/index.html",
                    "blog/index.html", "sitemap.xml", "robots.txt", "404.html"]:
            check(rel in built, f"dist/{rel} built")
        for rel in COURSE1_PAGES:
            check(rel in built, f"dist/{rel} built (Course 1 follows site.stage)")

    # Switched courses.
    enabled = enabled_courses()
    unknown = sorted(enabled - set(SWITCHED))
    check(not unknown, "courses.enabled lists only known courses"
          + "".join(f"\n       unknown: {s}" for s in unknown))
    html = {rel: (DIST / rel).read_text(encoding="utf-8", errors="replace")
            for rel in built if rel.endswith((".html", ".xml"))}
    for slug, pages in SWITCHED.items():
        live = current == "launch" and slug in enabled
        print(f"course {slug}: {'on' if live else 'off'} (site.stage {current}, "
              f"courses.enabled {'lists' if slug in enabled else 'does not list'} it)")
        mine = sorted(p for p in built if p.startswith(f"{slug}/") or p.startswith(f"course/{slug}/"))
        linking = sorted(rel for rel, body in html.items()
                         if not rel.startswith(f"{slug}/")
                         and re.search(rf'(href="|<loc>https://receiptwhere\.com)/{re.escape(slug)}/', body))
        if live:
            missing = [p for p in pages if f"{slug}/{p}" not in built]
            check(not missing, f"dist/{slug}/ built ({len(mine)} files)"
                  + "".join(f"\n       missing: {slug}/{p}" for p in missing))
            check(f"https://receiptwhere.com/{slug}/" in html.get("sitemap.xml", ""), f"sitemap lists /{slug}/")
        else:
            check(not mine, f"nothing of {slug} in dist/"
                  + "".join(f"\n       extra: {p}" for p in mine[:20]))
            check(not linking, f"no page or sitemap links to /{slug}/"
                  + "".join(f"\n       links: {p}" for p in linking[:20]))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
