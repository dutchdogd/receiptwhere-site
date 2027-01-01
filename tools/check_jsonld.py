#!/usr/bin/env python3
"""JSON-LD rules for the built site (Chat, 2026-12-18), also used by check_live.py.

For every page in dist/:
- every application/ld+json block parses;
- no @id is defined twice (a "definition" is a node with more than just @id);
- at most one Organization and at most one founder Person are defined;
- a page that refers to the Organization or the founder by @id also defines it;
- an indexable page in the sitemap (except the static protected legal pages) has
  exactly one dateModified, equal to its sitemap <lastmod>;
- every VideoObject's uploadDate is a datetime with a timezone (Chat, 2026-12-22);
- no VideoObject has an embedUrl, and a sameAs is one YouTube watch URL (2026-12-24);
- every VideoObject belongs to a built watch page /videos/<slug>/ (@id, url,
  mainEntityOfPage; Matthijs, 2026-12-24); a watch page has exactly that one video;
- VideoObject only on the watch pages (Matthijs, 2027-01-01, after Search Console's
  "Video isn't on a watch page"): required there, absent from posts, guides, Home and
  every other page; a player elsewhere has a visible "Watch page" link to its built
  watch page (watch_link_problems).
Home also: the Organization's founder is {"@id": FOUNDER_ID}, its sameAs is exactly
ORG_SAME_AS, and the founder Person works for the Organization with the LinkedIn sameAs.
/courses/: the program node and one ItemList of the live courses (program_problems);
each course landing page's Course isPartOf the program.
BreadcrumbList only on the course landing pages, /courses/ and blog posts, matching
what the page shows (breadcrumb_problems).
Listing pages (/blog/, /blog/page/N/, /guides/, every tag page; Chat, 2026-12-22): the
sitemap lastmod is the newest publish `date` among the published posts or guides the
page lists, never an `updated` (listing_lastmod_problems).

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
# A blog post or a guide (Chat, 2026-12-20): <article class="post"> or "post guide".
ARTICLE = re.compile(r'class="post(?: [^"]*)?"')
# A video's watch page (Matthijs, 2026-12-24): <article class="watch"> at /videos/<slug>/.
WATCH = re.compile(r'<article class="watch"')
WATCH_URL = re.compile(re.escape(SITE) + r"/videos/[a-z0-9-]+/")
CANONICAL = re.compile(r'<link rel="canonical" href="([^"]+)"')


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
    out += upload_date_problems(data)
    out += video_embed_problems(data)
    out += video_watch_problems(data)
    out += video_placement_problems(html, data)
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
        out += watch_link_problems(html)
    elif ARTICLE.search(html):
        if any(n.get("@type") == "FAQPage" for n in nodes(data)):
            out += post_faq_problems(html, data)
        if any(n.get("@type") == "HowTo" for n in nodes(data)):
            out += post_howto_problems(html, data)
        out += video_problems(html, data)
    elif WATCH.search(html):
        out += video_problems(html, data)
    return out


ISO_DURATION = re.compile(r"PT(?=\d)(\d+H)?(\d+M)?(\d+S)?")


# A datetime with a timezone (Chat, 2026-12-22: Search Console rejects a date alone or a
# datetime without one): "2026-12-21T22:17:00Z" or "...+01:00".
DATETIME_TZ = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})")


def upload_date_problems(data) -> list[str]:
    """Every VideoObject on any page (Home's demo, posts, guides): uploadDate is a
    datetime with a timezone."""
    return [f"VideoObject {v.get('@id')} uploadDate {v.get('uploadDate')!r} is not a datetime with a timezone"
            for v in nodes(data) if v.get("@type") == "VideoObject"
            and not DATETIME_TZ.fullmatch(str(v.get("uploadDate", "")))]


def video_embed_problems(data) -> list[str]:
    """Every VideoObject on any page (Home's demo included; Search Console, 2026-12-24):
    no embedUrl, since every player is self-hosted; a YouTube copy only as sameAs, and
    then as the watch URL (a string, as on the articles), never an embed or short link."""
    out = []
    for v in nodes(data):
        if v.get("@type") != "VideoObject":
            continue
        if "embedUrl" in v:
            out.append(f"VideoObject {v.get('@id')} has an embedUrl ({v['embedUrl']!r}); the player is self-hosted")
        same = v.get("sameAs")
        if same is not None and not (isinstance(same, str) and YOUTUBE_WATCH.fullmatch(same)):
            out.append(f"VideoObject {v.get('@id')} sameAs {same!r} is not one YouTube watch URL")
    return out


def video_watch_problems(data) -> list[str]:
    """Every VideoObject on any page (Matthijs, 2026-12-24) belongs to a watch page
    /videos/<slug>/: its url and mainEntityOfPage are that page and its @id is
    "<watch page>#video", the same node on the article (or Home) and the watch page.
    main() checks that the watch page is built."""
    out = []
    for v in nodes(data):
        if v.get("@type") != "VideoObject":
            continue
        url = v.get("url")
        if not isinstance(url, str) or not WATCH_URL.fullmatch(url):
            out.append(f"VideoObject {v.get('@id')} url {url!r} is not a watch page {SITE}/videos/<slug>/")
            continue
        if v.get("mainEntityOfPage") != url:
            out.append(f"VideoObject {v.get('@id')} mainEntityOfPage {v.get('mainEntityOfPage')!r} is not its url {url!r}")
        if v.get("@id") != url + "#video":
            out.append(f"VideoObject @id {v.get('@id')!r} is not {url + '#video'!r}")
    return out


def video_placement_problems(html: str, data) -> list[str]:
    """VideoObject only on a watch page (Matthijs, 2027-01-01): exactly one there, none
    on any other page (posts, guides, Home: Search Console's "Video isn't on a watch
    page")."""
    videos = [n for n in nodes(data) if n.get("@type") == "VideoObject"]
    if WATCH.search(html):
        return [] if len(videos) == 1 else [f"a watch page with {len(videos)} VideoObject nodes (want 1)"]
    return [f"VideoObject {v.get('@id')} on a page that is not its watch page" for v in videos]


WATCH_LINK = re.compile(r'<a href="(/videos/[a-z0-9-]+/)">Watch page</a>')


def watch_link_problems(html: str) -> list[str]:
    """A player outside the watch pages (post, guide, Home; Matthijs, 2027-01-01): one
    visible "Watch page" link per <video>, to a /videos/<slug>/ page. main() checks that
    the page is built (watch_link_targets)."""
    players = len(re.findall(r"<video\b", html))
    links = WATCH_LINK.findall(html)
    if players != len(links):
        return [f'{players} <video> players but {len(links)} "Watch page" links']
    return []


def player_problems(attrs: str, inner: str) -> tuple[list[str], dict, str]:
    """One player: controls, playsinline, preload="none", no autoplay, muted or loop; a
    same-origin MP4. Returns (problems, attributes, source)."""
    out = []
    a = {m.group(1).lower(): m.group(2) for m in re.finditer(r'([\w-]+)(?:="([^"]*)")?', attrs)}
    src = a.get("src") or (re.search(r'<source\b[^>]*src="([^"]+)"', inner) or [None, ""])[1]
    for need in ("controls", "playsinline"):
        if need not in a:
            out.append(f"<video> has no {need}")
    if a.get("preload") != "none":
        out.append(f'<video> preload is {a.get("preload")!r}, not "none"')
    out += [f"<video> has {bad}" for bad in ("autoplay", "muted", "loop") if bad in a]
    if not re.fullmatch(r"/[a-z0-9/._-]+\.mp4", src or ""):
        out.append(f"<video> source {src!r} is not a same-origin .mp4 path")
    return out, a, src


def video_problems(html: str, data) -> list[str]:
    """A video in a post, guide or watch page (Chat, 2026-12-20; Matthijs, 2026-12-24 and
    2027-01-01). Every player: player_problems. On a post or guide: no VideoObject
    (video_placement_problems), a "Watch page" link per player (watch_link_problems),
    and a plain "Also on YouTube" link if any. On a watch page: one player and its one
    VideoObject, the page's main entity: name the <h1>, description the meta
    description, contentUrl the player's MP4 and thumbnailUrl its poster (absolute), an
    ISO 8601 duration, url the canonical URL. Files are checked in dist/ by main()
    (video_files); uploadDate on every page by upload_date_problems."""
    players = re.findall(r"<video\b([^>]*)>(.*?)</video>", html, re.S)
    videos = [n for n in nodes(data) if n.get("@type") == "VideoObject"]
    if not players and not videos:
        return []
    out = []
    if not WATCH.search(html):
        for attrs, inner in players:
            out += player_problems(attrs, inner)[0]
        out += watch_link_problems(html)
        out += youtube_problems(html, None)
        return out
    if len(players) != 1 or len(videos) != 1:
        return [f"a watch page with {len(players)} <video> players and {len(videos)} VideoObject nodes (want 1 and 1)"]
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.S)
    desc = re.search(r'<meta name="description" content="([^"]*)"', html)
    for (attrs, inner), v in zip(players, videos):
        problems, a, src = player_problems(attrs, inner)
        out += problems
        if v.get("contentUrl") != SITE + (src or ""):
            out.append(f"VideoObject contentUrl {v.get('contentUrl')!r} is not the player's {SITE + (src or '')!r}")
        if v.get("thumbnailUrl") != SITE + (a.get("poster") or ""):
            out.append(f"VideoObject thumbnailUrl {v.get('thumbnailUrl')!r} is not the player's poster")
        if not h1 or v.get("name") != _text(h1.group(1)):
            out.append(f"VideoObject name {v.get('name')!r} is not the <h1>")
        if not desc or v.get("description") != unescape(desc.group(1)):
            out.append("VideoObject description is not the page's meta description")
        if not ISO_DURATION.fullmatch(str(v.get("duration", ""))):
            out.append(f"VideoObject duration {v.get('duration')!r} is not ISO 8601 (PT…)")
        canonical = CANONICAL.search(html)
        if not canonical or v.get("url") != canonical.group(1):
            out.append(f"VideoObject url {v.get('url')!r} is not the watch page's canonical URL")
        out += youtube_problems(html, v)
    return out


YOUTUBE_WATCH = re.compile(r"https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}")
YOUTUBE_LINK = re.compile(r'<a\b([^>]*)>\s*Also on YouTube\s*</a>')


def youtube_problems(html: str, v: dict | None) -> list[str]:
    """The YouTube copy of a video (Chat, 2026-12-21): a plain "Also on YouTube" link to
    the watch URL (rel="noopener", no target); on a watch page the VideoObject's sameAs
    is that same URL. contentUrl stays our MP4 (video_problems); no embedUrl, and nothing
    on the page loads from YouTube (no iframe, script or image). v is None on a post or
    guide (no VideoObject there since 2027-01-01): the link alone is checked."""
    out = []
    links = YOUTUBE_LINK.findall(html)
    if re.search(r'<(?:iframe|script|img|source|link)\b[^>]*(?:src|href)="[^"]*(?:youtube\.com|youtu\.be|ytimg\.com|youtube-nocookie\.com)', html):
        out.append("the page loads something from YouTube")
    if v is None:
        if len(links) > 1:
            out.append(f'{len(links)} "Also on YouTube" links, not at most 1')
        for attrs in links:
            href = re.search(r'href="([^"]*)"', attrs)
            if not href or not YOUTUBE_WATCH.fullmatch(unescape(href.group(1))):
                out.append('"Also on YouTube" does not link to one YouTube watch URL')
            if not re.search(r'rel="noopener"', attrs):
                out.append('"Also on YouTube" has no rel="noopener"')
            if "target=" in attrs:
                out.append('"Also on YouTube" has a target; it opens normally')
        return out
    same = v.get("sameAs")
    if "embedUrl" in v:
        out.append(f"VideoObject has an embedUrl ({v['embedUrl']!r}); the player is self-hosted")
    if same is None:
        if links:
            out.append('an "Also on YouTube" link but no VideoObject sameAs')
        return out
    if not isinstance(same, str) or not YOUTUBE_WATCH.fullmatch(same):
        out.append(f"VideoObject sameAs {same!r} is not one YouTube watch URL")
    if len(links) != 1:
        out.append(f'{len(links)} "Also on YouTube" links, not 1')
    for attrs in links:
        href = re.search(r'href="([^"]*)"', attrs)
        if not href or unescape(href.group(1)) != same:
            out.append(f'"Also on YouTube" does not link to the sameAs {same!r}')
        if not re.search(r'rel="noopener"', attrs):
            out.append('"Also on YouTube" has no rel="noopener"')
        if "target=" in attrs:
            out.append('"Also on YouTube" has a target; it opens normally')
    return out


def video_files(html: str) -> list[str]:
    """Each <video> MP4 and poster on a built page is in dist/."""
    out = []
    for attrs, inner in re.findall(r"<video\b([^>]*)>(.*?)</video>", html, re.S):
        poster = re.search(r'poster="([^"]+)"', attrs)
        src = re.search(r'\bsrc="([^"]+)"', attrs) or re.search(r'<source\b[^>]*src="([^"]+)"', inner)
        for f in [m.group(1) for m in (poster, src) if m]:
            if f.startswith("/") and not (DIST / f.lstrip("/")).is_file():
                out.append(f"video file {f} is not in dist/")
    return out


BREADCRUMB_PAGES = {"/courses/", "/first-year-guide/", "/beyond-the-receipt/"}  # and every blog post


def breadcrumb_problems(path: str, html: str, data) -> list[str]:
    """BreadcrumbList (Chat, 2026-12-20) only on the course landing pages, /courses/,
    blog posts and guides, exactly one there, with names as shown and the page itself last:
    - a page with a visible breadcrumb (nav aria-label="Breadcrumb"): the same entries,
      names and links;
    - otherwise: "Home" (the brand link to /) first; each middle entry a visible link
      with that text to that page; the last entry named as the page's <h1> or as its
      current navigation link (aria-current="page")."""
    lists = [n for n in nodes(data) if n.get("@type") == "BreadcrumbList"]
    want = path in BREADCRUMB_PAGES or bool(ARTICLE.search(html)) or bool(WATCH.search(html))
    if not want:
        return ["BreadcrumbList on a page without a breadcrumb or hierarchy"] if lists else []
    if len(lists) != 1:
        return [f"{len(lists)} BreadcrumbList nodes (want exactly 1)"]
    elems = lists[0].get("itemListElement", [])
    if [e.get("position") for e in elems] != list(range(1, len(elems) + 1)) or any(e.get("@type") != "ListItem" for e in elems):
        return ["BreadcrumbList items are not ListItems at positions 1..n"]
    crumbs = [(e.get("name"), e.get("item")) for e in elems]
    if len(crumbs) < 2 or crumbs[-1][1] != SITE + path:
        return [f"BreadcrumbList does not end with this page ({SITE + path})"]
    nav = re.search(r'<nav[^>]*aria-label="Breadcrumb"[^>]*>(.*?)</nav>', html, re.S)
    if nav:
        shown = [(_text(t), SITE + h) for h, t in re.findall(r'<a[^>]*href="(/[^"]*)"[^>]*>(.*?)</a>', nav.group(1), re.S)]
        shown += [(_text(t), SITE + path) for t in re.findall(r'<span[^>]*aria-current="page"[^>]*>(.*?)</span>', nav.group(1), re.S)]
        return [] if crumbs == shown else [f"BreadcrumbList {crumbs!r} differs from the visible breadcrumb {shown!r}"]
    out = []
    if crumbs[0] != ("Home", SITE + "/") or not re.search(r'<a class="brand" href="/"', html):
        out.append(f"BreadcrumbList starts with {crumbs[0]!r}, not Home (the brand link to /)")
    links = {(_text(t), SITE + h) for h, t in re.findall(r'<a[^>]*href="(/[^"]*)"[^>]*>(.*?)</a>', html, re.S)}
    out += [f"BreadcrumbList entry {c!r} is not a visible link with that text" for c in crumbs[1:-1] if c not in links]
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.S)
    current = {_text(t) for t in re.findall(rf'<a href="{re.escape(path)}"[^>]*aria-current="page"[^>]*>(.*?)</a>', html, re.S)}
    if crumbs[-1][0] not in current | ({_text(h1.group(1))} if h1 else set()):
        out.append(f"BreadcrumbList ends with {crumbs[-1][0]!r}, which is neither the <h1> nor the current navigation link")
    return out


def post_howto_problems(html: str, data) -> list[str]:
    """A blog post's HowTo (Chat, 2026-12-19): one HowTo whose steps are the visible
    "Step N: …" <h2> headings, in order, each with the first sentence of the first
    paragraph under it, as shown. A lead sentence ending in a colon is followed by a
    list: then the text is the lead with a period for the colon, plus the list items as
    shown, joined by spaces."""
    howtos = [n for n in nodes(data) if n.get("@type") == "HowTo"]
    if len(howtos) != 1:
        return [f"{len(howtos)} HowTo nodes (want exactly 1)"]
    visible = []
    for head, after, rest in re.findall(
            r"<h2[^>]*>(Step \d+:.*?)</h2>\s*<p>(.*?)</p>(.*?)(?=<h2|$)", html, re.S):
        para = _text(after)
        first = re.match(r"(.+?[.!?])(?=\s|$)", para)
        step = first.group(1) if first else para
        if step.endswith(":"):
            lst = re.match(r"\s*<(ul|ol)[^>]*>(.*?)</\1>", rest, re.S)
            if not lst:
                return [f"{_text(head)!r}: lead ends in ':' but no list follows"]
            items = [_text(li) for li in re.findall(r"<li[^>]*>(.*?)</li>", lst.group(2), re.S)]
            step = " ".join([step[:-1] + "."] + items)
        visible.append((_text(head), step))
    steps = [(s.get("name"), s.get("text")) for s in howtos[0].get("step", []) if s.get("@type") == "HowToStep"]
    if len(steps) != len(visible):
        return [f"HowTo has {len(steps)} steps, the post shows {len(visible)} \"Step N:\" headings"]
    return [f"HowTo differs from the page at: {v[0]!r}" for v, s in zip(visible, steps) if v != s]


def _text(fragment: str) -> str:
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", fragment))).strip()


def post_faq_problems(html: str, data) -> list[str]:
    """A blog post's "Common questions" (Chat, 2026-12-19): exactly one FAQPage, whose
    questions and answers are the section's visible bold questions and their answers,
    word for word, in order."""
    faqs = [n for n in nodes(data) if n.get("@type") == "FAQPage"]
    if len(faqs) != 1:
        return [f"{len(faqs)} FAQPage nodes (want exactly 1)"]
    m = re.search(r"<h2[^>]*>Common questions</h2>(.*?)(?=<h2|<hr|</div>)", html, re.S)
    if not m:
        return ['FAQPage but no "Common questions" <h2> in the post']
    visible = [(_text(q), _text(a)) for q, a in
               re.findall(r"<p><strong>(.*?)</strong>(.*?)</p>", m.group(1), re.S)]
    named = [(q.get("name"), (q.get("acceptedAnswer") or {}).get("text"))
             for q in faqs[0].get("mainEntity", []) if q.get("@type") == "Question"]
    if len(named) != len(visible):
        return [f"FAQPage has {len(named)} Questions, the section shows {len(visible)}"]
    return [f"FAQPage differs from the page at: {v[0]!r}" for v, n in zip(visible, named) if v != n]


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


PROGRAM_PATH = "/courses/"
PROGRAM_ID = f"{SITE}{PROGRAM_PATH}#program"
COURSE_SLUGS = ["first-year-guide", "beyond-the-receipt"]  # program order


def program_problems(path: str, html: str, live_slugs: list[str]) -> list[str]:
    """The Smart Business Records Program (Chat, 2026-12-18). On /courses/: the program
    node, and one ItemList of the live courses, in order, each a Course whose author and
    creator are the founder and which isPartOf the program. On a course landing page:
    its Course isPartOf the program."""
    try:
        data = blocks(html)
    except json.JSONDecodeError:
        return []  # reported by page_problems
    course_id = lambda slug: f"{SITE}/{slug}/#course"  # noqa: E731
    if path == PROGRAM_PATH:
        out = []
        programs = [n for n in nodes(data) if n.get("@id") == PROGRAM_ID and len(n) > 1]
        if len(programs) != 1:
            out.append(f"{len(programs)} program nodes ({PROGRAM_ID}; want exactly 1)")
        elif programs[0].get("hasCourse") != [{"@id": course_id(s)} for s in live_slugs]:
            out.append(f"program hasCourse is {programs[0].get('hasCourse')!r}")
        lists = [n for n in nodes(data) if n.get("@type") == "ItemList"]
        if len(lists) != 1:
            return out + [f"{len(lists)} ItemList nodes (want exactly 1)"]
        items = [e.get("item", {}) for e in lists[0].get("itemListElement", [])]
        if [i.get("@id") for i in items] != [course_id(s) for s in live_slugs]:
            out.append(f"ItemList holds {[i.get('@id') for i in items]!r}, not the live courses {live_slugs!r} in order")
        for i in items:
            if i.get("@type") != "Course" or i.get("isPartOf") != {"@id": PROGRAM_ID} \
                    or i.get("author") != {"@id": FOUNDER_ID} or i.get("creator") != {"@id": FOUNDER_ID}:
                out.append(f"{i.get('@id')}: not a Course with isPartOf the program and the founder as author and creator")
        return out
    slug = path.strip("/")
    if slug in COURSE_SLUGS:
        courses = [n for n in nodes(data) if n.get("@type") == "Course"]
        if len(courses) != 1 or courses[0].get("isPartOf") != {"@id": PROGRAM_ID}:
            return [f"the Course node is not isPartOf {PROGRAM_ID}"]
    return []


def live_courses() -> list[str]:
    """Course 1 always; Course 2 when courses.enabled lists it (launch builds)."""
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
    from check_stage import enabled_courses
    return [s for s in COURSE_SLUGS if s == "first-year-guide" or s in enabled_courses()]


CONTENT = ROOT / "src" / "content"
LISTING = re.compile(r"^/(?:blog/|blog/page/\d+/|blog/tags/[^/]+/|guides/)$")


def publish_dates(content: pathlib.Path = CONTENT) -> dict[str, str]:
    """Page path -> front matter `date` (YYYY-MM-DD) of every published post and guide."""
    out = {}
    for folder in ("blog", "guides"):
        for f in sorted((content / folder).glob("*.md*")):
            m = re.match(r"^---\s*\n(.*?)\n---", f.read_text(encoding="utf-8"), re.S)
            fm = m.group(1) if m else ""
            if folder == "blog" and re.search(r"^draft:\s*true\s*$", fm, re.M):
                continue
            d = re.search(r"^date:\s*[\"']?(\d{4}-\d{2}-\d{2})", fm, re.M)
            if d:
                out[f"/{folder}/{f.stem.lower()}/"] = d.group(1)
    return out


def listing_lastmod_problems(path: str, html: str, lastmod: str | None, dates: dict[str, str]) -> list[str]:
    """A listing page's lastmod is the newest publish date among the items it lists:
    posts (/blog/<slug>/) on /blog/ and tag pages, guides (/guides/<slug>/) on /guides/."""
    m = re.search(r"<main\b.*?</main>", html, re.S)
    main = m.group(0) if m else html
    kind = "guides" if path == "/guides/" else "blog"
    linked = {f"/{kind}/{s}/" for s in re.findall(rf'href="/{kind}/([a-z0-9-]+)/"', main)} - {"/blog/tags/", "/blog/page/"}
    items = [p for p in linked if p in dates]
    if not items:
        return [f"listing page lists no published {'guide' if kind == 'guides' else 'post'}"]
    newest = max(dates[p] for p in items)
    if lastmod != newest:
        return [f"lastmod {lastmod} is not the newest listed publish date {newest}"]
    return []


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
    listed = sitemap_lastmods((DIST / "sitemap.xml").read_text(encoding="utf-8"))
    live = live_courses()
    if PROGRAM_PATH not in listed:
        print(f"NO   {PROGRAM_PATH} is not in the sitemap")
        return 1
    failed = 0
    checked = 0
    dates = publish_dates()
    listings = 0
    for f in sorted(DIST.rglob("*.html")):
        html = f.read_text(encoding="utf-8")
        path = path_of(f)
        if path in STATIC_LEGAL:
            continue
        indexable_listed = path in listed and not NOINDEX.search(html)
        problems = page_problems(html, listed.get(path), indexable_listed, path == "/")
        problems += program_problems(path, html, live)
        problems += video_files(html)
        # Each VideoObject's watch page is built (Matthijs, 2026-12-24).
        try:
            for v in nodes(blocks(html)):
                if v.get("@type") == "VideoObject" and isinstance(v.get("url"), str) and WATCH_URL.fullmatch(v["url"]):
                    if not (DIST / v["url"].replace(SITE + "/", "", 1) / "index.html").is_file():
                        problems.append(f"the watch page {v['url']} is not built")
        except json.JSONDecodeError:
            pass  # reported by page_problems
        # Each "Watch page" link goes to a built watch page (Matthijs, 2027-01-01).
        for target in WATCH_LINK.findall(html):
            if not (DIST / target.lstrip("/") / "index.html").is_file():
                problems.append(f'the "Watch page" link {target} is not a built page')
        if LISTING.match(path) and path in listed:
            problems += listing_lastmod_problems(path, html, listed[path], dates)
            listings += 1
        try:
            problems += breadcrumb_problems(path, html, blocks(html))
        except json.JSONDecodeError:
            pass  # reported by page_problems
        checked += 1
        for p in problems:
            print(f"NO   {path}: {p}")
            failed = 1
    missing = [p for p in listed if p not in STATIC_LEGAL and not (DIST / p.lstrip("/") / "index.html").exists()]
    for p in missing:
        print(f"NO   {p} is in the sitemap but not built")
        failed = 1
    print(f"{'yes' if not failed else 'NO '}  JSON-LD rules on {checked} pages "
          f"({sum(1 for p in listed if p not in STATIC_LEGAL)} in the sitemap with one dateModified each; "
          f"{listings} listing pages dated by their newest listed publish date)")
    return failed


if __name__ == "__main__":
    sys.exit(main())
