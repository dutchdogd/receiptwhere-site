#!/usr/bin/env python3
"""JSON-LD rules for the built site (Chat, 2026-12-18), also used by check_live.py.

For every page in dist/:
- every application/ld+json block parses;
- no @id is defined twice (a "definition" is a node with more than just @id);
- at most one Organization and at most one founder Person are defined;
- a page that refers to the Organization or the founder by @id also defines it;
- an indexable page in the sitemap (except the static protected legal pages) has
  exactly one dateModified, equal to its sitemap <lastmod>.
Home also: the Organization's founder is {"@id": FOUNDER_ID}, its sameAs is exactly
ORG_SAME_AS, and the founder Person works for the Organization with the LinkedIn sameAs.

Usage: python tools/check_jsonld.py      (after npm run build)
Standard library only.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
from html import unescape

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SITE = "https://receiptwhere.com"
ORG_ID = f"{SITE}/#organization"
FOUNDER_ID = f"{SITE}/#founder"
FOUNDER_LINKEDIN = "https://www.linkedin.com/in/matthysvanleeuwen/"
ORG_SAME_AS = [
    "https://www.youtube.com/@ReceiptWhere",
    "https://www.linkedin.com/showcase/receiptwhere/",
    "https://play.google.com/store/apps/details?id=com.receiptwhere.app",
]
# Static files in public/, byte for byte (protected.sha256): no WebPage JSON-LD until
# Chat approves a change to them.
STATIC_LEGAL = {"/terms/", "/privacy/", "/delete-account/"}

LD = re.compile(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', re.S)
NOINDEX = re.compile(r'<meta name="robots" content="[^"]*noindex', re.I)


def blocks(html: str) -> list:
    return [json.loads(b) for b in LD.findall(html)]


def nodes(data):
    """Every dict in the data, depth first."""
    if isinstance(data, dict):
        yield data
        for v in data.values():
            yield from nodes(v)
    elif isinstance(data, list):
        for v in data:
            yield from nodes(v)


def count_key(data, key: str) -> list:
    return [n[key] for n in nodes(data) if key in n]


def page_problems(html: str, lastmod: str | None, indexable_listed: bool, is_home: bool) -> list[str]:
    """Problems with one page's JSON-LD; [] when it follows every rule."""
    try:
        data = blocks(html)
    except json.JSONDecodeError as e:
        return [f"a JSON-LD block does not parse ({e})"]
    out = []
    defs: dict[str, list[dict]] = {}
    refs: set[str] = set()
    for n in nodes(data):
        if "@id" in n:
            if set(n) - {"@id"}:
                defs.setdefault(n["@id"], []).append(n)
            else:
                refs.add(n["@id"])
    out += [f"@id {i} is defined {len(d)} times" for i, d in defs.items() if len(d) > 1]
    orgs = [n for n in nodes(data) if n.get("@type") == "Organization"]
    if len(orgs) > 1:
        out.append(f"{len(orgs)} Organization nodes")
    if len([n for n in nodes(data) if n.get("@type") == "Person" and n.get("@id") == FOUNDER_ID]) > 1:
        out.append("the founder Person is defined more than once")
    out += [f"refers to {i} but does not define it" for i in (ORG_ID, FOUNDER_ID) if i in refs and i not in defs]
    if indexable_listed:
        mods = count_key(data, "dateModified")
        if len(mods) != 1:
            out.append(f"{len(mods)} dateModified (want exactly 1)")
        elif str(mods[0])[:10] != lastmod:
            out.append(f"dateModified {mods[0]} is not the sitemap lastmod {lastmod}")
    if is_home:
        org = (defs.get(ORG_ID) or [{}])[0]
        person = (defs.get(FOUNDER_ID) or [{}])[0]
        if org.get("founder") != {"@id": FOUNDER_ID}:
            out.append(f"Organization founder is {org.get('founder')!r}, not {{'@id': '{FOUNDER_ID}'}}")
        if org.get("sameAs") != ORG_SAME_AS:
            out.append(f"Organization sameAs is {org.get('sameAs')!r}, not exactly {ORG_SAME_AS!r}")
        if person.get("@type") != "Person" or person.get("worksFor") != {"@id": ORG_ID} \
                or person.get("sameAs") != [FOUNDER_LINKEDIN] or person.get("jobTitle") != "Founder":
            out.append("the founder Person is missing or incomplete (Person, jobTitle Founder, worksFor, LinkedIn sameAs)")
        out += home_faq_problems(html, data)
    return out


def home_faq_problems(html: str, data) -> list[str]:
    """Home's "Common questions" (Chat, 2026-12-18): exactly one FAQPage, with as many
    Questions as the section has visible <h3>, and the same question texts."""
    faqs = [n for n in nodes(data) if n.get("@type") == "FAQPage"]
    if len(faqs) != 1:
        return [f"{len(faqs)} FAQPage nodes (want exactly 1)"]
    m = re.search(r'<section[^>]*aria-labelledby="questions"[^>]*>(.*?)</section>', html, re.S)
    if not m:
        return ['no "Common questions" section (aria-labelledby="questions")']
    visible = [unescape(re.sub(r"<[^>]+>", "", h).strip())
               for h in re.findall(r"<h3[^>]*>(.*?)</h3>", m.group(1), re.S)]
    named = [q.get("name") for q in faqs[0].get("mainEntity", []) if q.get("@type") == "Question"]
    out = []
    if len(named) != len(visible):
        out.append(f"FAQPage has {len(named)} Questions, the section shows {len(visible)} <h3>")
    elif named != visible:
        out.append("FAQPage questions differ from the visible <h3> texts")
    if 'href="/faq/"' not in m.group(1):
        out.append('"Common questions" has no link to /faq/')
    return out


def sitemap_lastmods(xml: str) -> dict[str, str | None]:
    out = {}
    for loc, lm in re.findall(r"<loc>([^<]+)</loc>(?:<lastmod>([^<]+)</lastmod>)?", xml):
        out[loc.replace(SITE, "", 1)] = lm or None
    return out


def path_of(f: pathlib.Path) -> str:
    rel = f.relative_to(DIST).as_posix()
    return "/" + rel[: -len("index.html")] if rel.endswith("index.html") else "/" + rel


def main() -> int:
    if not (DIST / "sitemap.xml").exists():
        # A pre-launch build holds only the holding page, with no sitemap or JSON-LD.
        sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
        from check_stage import stage
        if stage() == "prelaunch":
            print("yes  pre-launch build: no sitemap, no JSON-LD rules to check")
            return 0
        print("NO   dist/sitemap.xml is missing from a launch build")
        return 1
    listed =sitemap_lastmods((DIST / "sitemap.xml").read_text(encoding="utf-8"))
    failed = 0
    checked = 0
    for f in sorted(DIST.rglob("*.html")):
        html = f.read_text(encoding="utf-8")
        path = path_of(f)
        if path in STATIC_LEGAL:
            continue
        indexable_listed = path in listed and not NOINDEX.search(html)
        problems = page_problems(html, listed.get(path), indexable_listed, path == "/")
        checked += 1
        for p in problems:
            print(f"NO   {path}: {p}")
            failed = 1
    missing = [p for p in listed if p not in STATIC_LEGAL and not (DIST / p.lstrip("/") / "index.html").exists()]
    for p in missing:
        print(f"NO   {p} is in the sitemap but not built")
        failed = 1
    print(f"{'yes' if not failed else 'NO '}  JSON-LD rules on {checked} pages "
          f"({sum(1 for p in listed if p not in STATIC_LEGAL)} in the sitemap with one dateModified each)")
    return failed


if __name__ == "__main__":
    sys.exit(main())
