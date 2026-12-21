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
  Course 1's dashboard shows "Next: Beyond the Receipt" in its all-done block exactly
  when Course 2 is on (next_course_problems; Chat, 2026-12-21).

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


COURSE1_DASHBOARD = "first-year-guide/learn/index.html"
NEXT_TEXT = "Next: Beyond the Receipt"
NEXT_LINK = re.compile(r'<a href="/beyond-the-receipt/">Next: Beyond the Receipt</a>')
DONE_BLOCK = re.compile(r'<div class="course-done" data-continue="done"[^>]*>(.*?)</div>', re.S)


def next_course_problems(dashboard: str, course2_live: bool) -> list[str]:
    """Course 1's all-done block (Chat, 2026-12-21): with Course 2 on, exactly one
    "Next: Beyond the Receipt" link to /beyond-the-receipt/, inside the block the
    Function shows when every module is complete. With Course 2 off, neither the text
    nor any link to /beyond-the-receipt/ is on the dashboard."""
    if not course2_live:
        out = []
        if NEXT_TEXT in dashboard:
            out.append(f'"{NEXT_TEXT}" is on the Course 1 dashboard with Course 2 off')
        if 'href="/beyond-the-receipt/' in dashboard:
            out.append("the Course 1 dashboard links to /beyond-the-receipt/ with Course 2 off")
        return out
    block = DONE_BLOCK.search(dashboard)
    if not block:
        return ["the Course 1 dashboard has no all-done block (data-continue=\"done\")"]
    if len(NEXT_LINK.findall(dashboard)) != 1:
        return [f'{len(NEXT_LINK.findall(dashboard))} "{NEXT_TEXT}" links to /beyond-the-receipt/ on the Course 1 dashboard, not 1']
    if not NEXT_LINK.search(block.group(1)):
        return [f'"{NEXT_TEXT}" is not in the all-done block']
    return []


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

    # Course 1's "Next: Beyond the Receipt" (launch builds; pre-launch has no Course 1).
    if current == "launch" and COURSE1_DASHBOARD in html:
        live2 = "beyond-the-receipt" in enabled
        problems = next_course_problems(html[COURSE1_DASHBOARD], live2)
        check(not problems, (f'/first-year-guide/learn/ all-done block has "{NEXT_TEXT}" -> /beyond-the-receipt/'
                             if live2 else f'/first-year-guide/learn/ has no "{NEXT_TEXT}" (Course 2 off)')
              + "".join(f"\n       {p}" for p in problems))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
