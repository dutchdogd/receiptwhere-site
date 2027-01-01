#!/usr/bin/env python3
"""Fetch a deployment back and check what it actually serves.

Usage: python tools/check_live.py <base-url> [--preview]

For every entry in protected.sha256: the served bytes equal the manifest
(index.html entries are fetched at their directory URL, as visitors see them).
Also: assetlinks.json is served as application/json; every page checked carries
exactly one CSP (no comma-joined duplicates); / and /terms/ forbid all scripts;
/signin/ allows only its own script hash and sends Referrer-Policy: no-referrer.
No page sets a cookie (no Set-Cookie header, e.g. from Bot Fight Mode).
With --preview: X-Robots-Tag contains noindex.
No served HTML page (the five pages and the 404 page, fetched with browser-like
request headers) contains an injected Cloudflare Insights / Web Analytics beacon
("cloudflareinsights" or "beacon.min.js").
NEL / Report-To headers: must be absent on receiptwhere.com (the zone's "remove NEL"
Transform Rule); on other hosts (*.pages.dev, where Pages adds them and the zone's
rules don't apply) reported without failing.
robots.txt (both stages): no Cloudflare Managed Content block, "Allow: /", no
Disallow rule; launch also the Sitemap line and an "Allow: /"-only group for each
crawler in ROBOTS_AGENTS. Launch: a course token page
(/first-year-guide/verify/?token=…) answers X-Robots-Tag noindex; the course landing
page has none on receiptwhere.com.

The rest depends on the stage (site.stage, or --stage=prelaunch|launch to check a
deployment built from another commit). launch: robots.txt, sitemap, manifest,
icons, the styled 404, trailing-slash redirects, Home's #get section links to
PLAY_URL (src/lib/site.ts) with rel="noopener", and no page in the sitemap, the
course landing page or /llms.txt says the Android app is "coming soon"; /faq/ has one CSP whose
script-src is only the hash from public/_headers /faq/*, serves exactly that one
script and sets no cookie. prelaunch: / and /robots.txt are
prelaunch/ byte for byte, the full-site paths (S2 pages, blog, sitemap) answer 404,
and a missing page answers 404 with the pre-launch 404 page.

Prints the security headers as served; exits 1 on any failure.
Standard library only.
"""
from __future__ import annotations

import base64
import gzip
import hashlib
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from check_protected import manifest, signin_script_hash  # noqa: E402
from check_stage import PRELAUNCH, STAGES, stage  # noqa: E402
import check_jsonld  # noqa: E402

SHOW = ["Content-Type", "Content-Security-Policy", "Strict-Transport-Security",
        "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy",
        "X-Frame-Options", "X-Robots-Tag"]
UA = {"User-Agent": "site-deploy-check/1.0"}
# Search and AI crawlers named in robots.txt, each with its own group carrying the
# same rules as * (Chat, 2026-12-19). Tokens as their operators document them.
ROBOTS_AGENTS = ("GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot",
                 "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot",
                 "Applebot-Extended", "Amazonbot", "bingbot", "CCBot", "meta-externalagent",
                 "meta-externalfetcher", "Bytespider", "DuckAssistBot", "MistralAI-User", "Diffbot")


def robots_groups(text: str) -> dict:
    """robots.txt -> {user-agent (lowercase): [rule lines, lowercased]} (RFC 9309 groups)."""
    groups, agents, rules_started = {}, [], False
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line or ":" not in line:
            continue
        key, value = (s.strip() for s in line.split(":", 1))
        if key.lower() == "user-agent":
            if rules_started:
                agents, rules_started = [], False
            agents.append(value.lower())
            groups.setdefault(value.lower(), [])
        elif key.lower() in ("allow", "disallow") and agents:
            rules_started = True
            for a in agents:
                groups[a].append(f"{key.lower()}: {value}")
    return groups
# What a browser sends for a page view: Cloudflare injects scripts (the Web Analytics
# beacon) into HTML for such requests even with every Web Analytics switch off
# (8 Dec 2026; fixed by the zone's "no RUM" Configuration Rule).
BROWSER = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    "Accept-Encoding": "gzip, deflate",
}
BEACON_MARKERS = (b"cloudflareinsights", b"beacon.min.js")
# The production domain, whose zone removes NEL / Report-To with a Transform Rule.
OWN_DOMAINS = {"receiptwhere.com", "www.receiptwhere.com"}


SITE_TS = pathlib.Path(__file__).resolve().parent.parent / "src" / "lib" / "site.ts"
# Wording that says the Android app is not out yet (Google Play live since 14 Dec 2026).
# Match ("Coming soon") and Allocate ("Coming later") are other products and stay.
ANDROID_SOON = re.compile(
    r"coming soon to (google play|android)|android (app |version )?(is )?coming soon"
    r"|not yet (available|on google play)", re.I)


HEADERS_FILE = pathlib.Path(__file__).resolve().parent.parent / "public" / "_headers"


def faq_script_hash() -> str:
    """The script hash public/_headers allows on /faq/* ("sha256-...")."""
    block = re.search(r"^/faq/\*\n((?:[ \t]+.*\n?)+)", HEADERS_FILE.read_text(encoding="utf-8"), re.M)
    m = re.search(r"script-src '(sha256-[A-Za-z0-9+/=]+)'", block.group(1) if block else "")
    if not m:
        raise SystemExit("no /faq/* script hash in public/_headers")
    return m.group(1)


# Reachability retries for the sitemap page scan (Chat, 2026-12-15) and the course-page
# section (Chat, 2026-12-17). Right after a deploy, some Cloudflare locations answered a
# page with Cloudflare's own 404 for 15-20 s before the new deployment served it (14-17
# Dec). Only an HTTP error status (404/5xx) is retried; a timeout fails at once, and so
# does every header, CSP, cookie, beacon/NEL, robots and protected-file check.
RETRY_DELAYS = (15, 45)  # seconds before the 1st and 2nd retry: about 60 s in all


def _answered(path: str, e: urllib.error.HTTPError, attempt: str) -> None:
    ray = e.headers.get("CF-Ray") or "-"
    where = ray.rsplit("-", 1)[-1] if "-" in ray else "?"
    snippet = e.read()[:120].decode("utf-8", "replace").replace("\n", " ")
    print(f"info {path} answered {e.code} on {attempt} (CF-Ray {ray}, location {where}, "
          f"X-Robots-Tag {e.headers.get('X-Robots-Tag')}): {snippet!r}")
    print(f"info   headers: {'; '.join(f'{k}: {v}' for k, v in e.headers.items())}")


def fetch_with_retries(base: str, path: str):
    """(body, headers) of base+path; on an HTTP error status, retry after each
    RETRY_DELAYS step. None if it still answers an error after the last retry.
    Timeouts and network errors are not caught."""
    attempts = ["the first request"] + [f"retry {i} (after {d} s)" for i, d in enumerate(RETRY_DELAYS, 1)]
    for i, attempt in enumerate(attempts):
        if i:
            time.sleep(RETRY_DELAYS[i - 1])
        try:
            got = fetch(base + path)
            if i:
                print(f"info {path} answers 200 on {attempt}")
            return got
        except urllib.error.HTTPError as e:
            _answered(path, e, attempt)
    return None


def fetch_page_with_retries(base: str, path: str) -> bytes | None:
    """Body of base+path, with fetch_with_retries; None if it still answers an error."""
    got = fetch_with_retries(base, path)
    return got[0] if got else None


COURSE_TOKEN = "live-check-not-a-real-token-0000"
COURSE_VERIFY = f"/first-year-guide/verify/?token={COURSE_TOKEN}"
COURSES_ENABLED = pathlib.Path(__file__).resolve().parent.parent / "courses.enabled"
# Files a course serves besides its pages (Chat, 2026-12-17): the final-project data.
COURSE_FILES = {
    "beyond-the-receipt": ["/course/beyond-the-receipt/sam-october-bank.csv",
                           "/course/beyond-the-receipt/sam-october-documents.csv"],
}
# Module videos a course serves (Chat, 2026-12-18): self-hosted MP4s that must answer a
# Range request with 206 on receiptwhere.com (pages.dev answers 200 with the whole file).
COURSE_VIDEOS = {
    "beyond-the-receipt": [f"/course/beyond-the-receipt/module-{n}.mp4" for n in range(1, 9)],
}


def range_check(base: str, path: str) -> list[tuple[bool, str]]:
    """GET path with Range: bytes=0-1023. 206 with exactly those bytes on our domain;
    on a pages.dev host the whole file with 200 (it ignores Range). Type video/mp4.
    An HTTP error status is retried like the pages; the rest fails at once."""
    attempts = ["the first request"] + [f"retry {i} (after {d} s)" for i, d in enumerate(RETRY_DELAYS, 1)]
    for i, attempt in enumerate(attempts):
        if i:
            time.sleep(RETRY_DELAYS[i - 1])
        req = urllib.request.Request(base + path, headers={**UA, "Range": "bytes=0-1023"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                status, headers, n = r.status, r.headers, len(r.read())
            break
        except urllib.error.HTTPError as e:
            _answered(path, e, attempt)
    else:
        return [_missing(path)]
    ctype, crange = headers.get("Content-Type", ""), headers.get("Content-Range", "")
    out = []
    if urllib.parse.urlsplit(base).netloc.endswith(".pages.dev") and status == 200:
        out.append((n > 1024, f"{path} answers 200 with the whole file on pages.dev "
                              f"({n} bytes; 206 is checked on receiptwhere.com)"))
    else:
        out.append((status == 206 and crange.startswith("bytes 0-1023/") and n == 1024,
                    f"{path} answers a Range request with 206 ({status}, {crange})"))
    out.append((ctype.split(";")[0].strip() == "video/mp4", f"{path} Content-Type: {ctype}"))
    return out


COURSE_CERT_ID = "livecheck0000000notreal"  # the shape of an id; no certificate has it


def certificate_pdf_check(base: str, slug: str) -> list[tuple[bool, str]]:
    """The certificate PDF route (Chat, 2026-12-22) for a made-up id: the Function asks
    the API, which knows no such certificate, so 404 with X-Robots-Tag noindex and no
    PDF. A 503 means the Function could not reach the API. Retried like the pages
    (a new deployment can take a few seconds to serve its Functions)."""
    path = f"/{slug}/certificate/{COURSE_CERT_ID}.pdf"
    got = "no answer"
    for i in range(len(RETRY_DELAYS) + 1):
        if i:
            time.sleep(RETRY_DELAYS[i - 1])
        req = urllib.request.Request(base + path, headers=UA)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                status, headers = r.status, r.headers
        except urllib.error.HTTPError as e:
            status, headers = e.code, e.headers
        tag, ctype = headers.get("X-Robots-Tag") or "", headers.get("Content-Type") or ""
        got = f"{status}, X-Robots-Tag {tag or '(absent)'}, Content-Type {ctype}"
        if status == 404 and "noindex" in tag and "pdf" not in ctype.lower():
            return [(True, f"{path} answers 404 with noindex ({got})")]
    return [(False, f"{path} should answer 404 with noindex, no PDF ({got})")]


def enabled_courses() -> list[str]:
    """Course 1 (no switch) and every course switched on in courses.enabled, as
    course-edge/courses.js parseEnabled reads it: one slug per line, # comments ignored."""
    lines = (l.split("#", 1)[0].strip() for l in COURSES_ENABLED.read_text(encoding="utf-8").splitlines())
    return ["first-year-guide"] + sorted({l for l in lines if l} - {"first-year-guide"})


def _missing(path: str) -> tuple[bool, str]:
    return False, f"{path} still answers an error after {sum(RETRY_DELAYS)} s of retries"


def course_page_checks(base: str, preview: bool, courses: list[str] | None = None) -> list[tuple[bool, str]]:
    """Course search rule (Chat, 2026-12-13), for every enabled course: a token page is
    noindex; the landing page is indexable on receiptwhere.com (noindex on pages.dev).
    Opening a verify link consumes nothing, and this token matches no sign-up. Plus the
    course's files (COURSE_FILES) answer 200 as CSV. Reachability is retried; the header
    checks are not: a wrong header fails at once."""
    results = []
    for slug in enabled_courses() if courses is None else courses:
        shown = f"/{slug}/verify/?token=…"
        got = fetch_with_retries(base, f"/{slug}/verify/?token={COURSE_TOKEN}")
        if got is None:
            results.append(_missing(shown))
        else:
            tag = got[1].get("X-Robots-Tag")
            results.append(("noindex" in (tag or ""), f"{shown} X-Robots-Tag: {tag}"))
        landing = f"/{slug}/"
        got = fetch_with_retries(base, landing)
        if got is None:
            results.append(_missing(landing))
        elif preview or ".pages.dev" in base:
            results.append(("noindex" in (got[1].get("X-Robots-Tag") or ""), f"{landing} noindex on a pages.dev host"))
        else:
            results.append((got[1].get("X-Robots-Tag") is None, f"{landing} landing page has no X-Robots-Tag"))
        for path in COURSE_FILES.get(slug, []):
            got = fetch_with_retries(base, path)
            if got is None:
                results.append(_missing(path))
            else:
                ctype = got[1].get("Content-Type", "")
                results.append((ctype.split(";")[0].strip() == "text/csv" and len(got[0]) > 0,
                                f"{path} is CSV (Content-Type: {ctype}, {len(got[0])} bytes)"))
        for path in COURSE_VIDEOS.get(slug, []):
            results += range_check(base, path)
        results += certificate_pdf_check(base, slug)
    return results


def live_course_slugs() -> list[str]:
    """The live courses in program order (Course 1, then Course 2 when switched on)."""
    on = enabled_courses()
    return [s for s in check_jsonld.COURSE_SLUGS if s in on]


def courses_hub_checks(base: str, preview: bool) -> list[tuple[bool, str]]:
    """/courses/, the Smart Business Records Program hub (Chat, 2026-12-18): answers 200,
    is indexable on receiptwhere.com (noindex on pages.dev, like every preview page),
    and links to every live course's landing page."""
    path = check_jsonld.PROGRAM_PATH
    got = fetch_with_retries(base, path)
    if got is None:
        return [_missing(path)]
    html, headers = got[0].decode("utf-8"), got[1]
    tag = headers.get("X-Robots-Tag")
    out = [(True, f"{path} answers 200")]
    if preview or ".pages.dev" in base:
        out.append(("noindex" in (tag or ""), f"{path} noindex on a pages.dev host"))
    else:
        out.append((tag is None and not check_jsonld.NOINDEX.search(html), f"{path} indexable (X-Robots-Tag {tag}, no robots noindex)"))
    for slug in live_course_slugs():
        out.append((f'href="/{slug}/"' in html, f"{path} links to /{slug}/"))
    return out


def jsonld_checks(pages: dict[str, str], sitemap_xml: str) -> list[tuple[bool, str]]:
    """check_jsonld's rules on the fetched sitemap pages: one result per page."""
    lastmods = check_jsonld.sitemap_lastmods(sitemap_xml)
    out = []
    for path, html in sorted(pages.items()):
        if path in check_jsonld.STATIC_LEGAL or not path.endswith("/"):
            continue
        listed = path in lastmods and not check_jsonld.NOINDEX.search(html)
        problems = check_jsonld.page_problems(html, lastmods.get(path), listed, path == "/")
        problems += check_jsonld.program_problems(path, html, live_course_slugs())
        try:
            problems += check_jsonld.breadcrumb_problems(path, html, check_jsonld.blocks(html))
        except ValueError:
            pass  # a block that does not parse is reported by page_problems
        what = f"{path} JSON-LD" + (f" (dateModified {lastmods[path]})" if listed else "")
        if path == "/":
            what += ", founder @id and the 3 Organization sameAs, one FAQPage matching Common questions"
        out.append((not problems, what + (": " + "; ".join(problems) if problems else "")))
    if "/" not in pages:
        out.append((False, "/ was not fetched, so its JSON-LD was not checked"))
    return out


def demo_paths() -> dict[str, str]:
    """mp4, captions and poster paths of DEMO in src/lib/site.ts (the one source)."""
    text = SITE_TS.read_text(encoding="utf-8")
    out = {}
    for key in ("mp4", "captions", "poster"):
        m = re.search(rf'^\s*{key}: "(/media/[^"]+)",', text, re.M)
        if not m:
            raise SystemExit(f"DEMO.{key} not found in {SITE_TS}")
        out[key] = m.group(1)
    return out


# Attributes that make a browser fetch something while loading the page (an <a href>
# does not). Anything absolute must be this site's own origin.
FETCHING_ATTR = re.compile(
    r'<(?:script|img|video|audio|source|track|iframe|embed|object)\b[^>]*?\s(?:src|poster|data)="([^"]+)"'
    r'|<link\b(?=[^>]*\brel="(?:stylesheet|preload|modulepreload|icon|apple-touch-icon|manifest|prefetch|preconnect|dns-prefetch)")[^>]*\bhref="([^"]+)"'
    r'|\bsrcset="([^"]+)"', re.I)


def third_party_fetches(html: str, base: str) -> list[str]:
    own = {urllib.parse.urlsplit(base).netloc.lower(), "receiptwhere.com"}
    found = []
    for groups in FETCHING_ATTR.findall(html):
        for value in groups:
            for url in (u.strip().split(" ")[0] for u in value.split(",")) if value else []:
                parts = urllib.parse.urlsplit(url)
                if parts.netloc and parts.netloc.lower() not in own:
                    found.append(url)
    return found


def demo_traces(html: str, demo: dict[str, str]) -> list[str]:
    """What of the demo is on a page built without its media (should be nothing)."""
    marks = ("<video", '"VideoObject"', "See it in action", *demo.values())
    return [m for m in marks if m in html]


def play_url() -> str:
    """PLAY_URL from src/lib/site.ts, the one source of the Google Play link."""
    m = re.search(r'export const PLAY_URL = "([^"]+)";', SITE_TS.read_text(encoding="utf-8"))
    if not m:
        raise SystemExit(f"PLAY_URL not found in {SITE_TS}")
    return m.group(1)


def fetch(url: str):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return r.read(), r.headers


def fetch_as_browser(url: str) -> tuple[int, bytes]:
    """Status and decoded body of url as a browser gets it (404 bodies included)."""
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers=BROWSER), timeout=30)
    except urllib.error.HTTPError as e:
        r = e
    body = r.read()
    enc = (r.headers.get("Content-Encoding") or "").lower()
    if enc == "gzip":
        body = gzip.decompress(body)
    elif enc == "deflate":
        try:
            body = zlib.decompress(body)
        except zlib.error:
            body = zlib.decompress(body, -zlib.MAX_WBITS)
    return r.status, body


def beacons_in(url: str) -> tuple[int, list[str]]:
    """Status of url fetched as a browser, and the beacon markers found in its body."""
    status, body = fetch_as_browser(url)
    return status, [m.decode() for m in BEACON_MARKERS if m in body]


def main() -> int:
    base = sys.argv[1].rstrip("/")
    preview = "--preview" in sys.argv[2:]
    current = stage()
    for arg in sys.argv[2:]:
        if arg.startswith("--stage="):
            current = arg.split("=", 1)[1]
            if current not in STAGES:
                raise SystemExit(f"--stage must be one of {', '.join(STAGES)}")
    failed = False

    def check(ok: bool, what: str):
        nonlocal failed
        failed |= not ok
        print(f"{'yes' if ok else 'NO '}  {what}")

    print(f"== {base}  (stage: {current})")
    for digest, rel in manifest():
        path = "/" + (rel[: -len("index.html")] if rel.endswith("index.html") else rel)
        body, headers = fetch(base + path)
        check(hashlib.sha256(body).hexdigest() == digest, f"bytes  {path}")
        if rel == ".well-known/assetlinks.json":
            ctype = headers.get("Content-Type", "")
            check(ctype.split(";")[0].strip() == "application/json",
                  f"content-type {path}: {ctype}")

    want = f"'{signin_script_hash()}'"
    nel_paths = []
    for path in ["/", "/terms/", "/privacy/", "/delete-account/", "/signin/"]:
        _, headers = fetch(base + path)
        if headers.get("NEL") or headers.get("Report-To"):
            nel_paths.append(path)
        print(f"-- {path}")
        for name in SHOW:
            for value in headers.get_all(name) or ["(absent)"]:
                print(f"   {name}: {value}")
        check(not headers.get_all("Set-Cookie"), f"{path} sets no cookie")
        csps = headers.get_all("Content-Security-Policy") or []
        check(len(csps) == 1 and "," not in csps[0], f"{path} one CSP, not merged")
        csp = csps[0] if csps else ""
        if path == "/signin/":
            check(f"script-src {want}" in csp, f"{path} script-src is only its own hash")
            check(headers.get("Referrer-Policy") == "no-referrer", f"{path} Referrer-Policy no-referrer")
        else:
            check("script-src 'none'" in csp, f"{path} script-src 'none'")
        if preview:
            check("noindex" in (headers.get("X-Robots-Tag") or ""), f"{path} X-Robots-Tag noindex")

    # Cloudflare's Network Error Logging headers. Pages adds them on every host; the
    # receiptwhere.com zone removes them (Transform Rule "remove NEL", required).
    host = (urllib.parse.urlsplit(base).hostname or "").lower()
    nel_seen = "yes on " + " ".join(nel_paths) if nel_paths else "no"
    if host in OWN_DOMAINS:
        check(not nel_paths, f"no NEL / Report-To headers (present: {nel_seen})")
    else:
        print(f"info NEL / Report-To headers present: {nel_seen} (not {host}'s zone; not failed)")

    # Injected scripts: Cloudflare Web Analytics / RUM (zone rule "no RUM", required).
    print("-- injected scripts (browser-like requests)")
    for path in ["/", "/terms/", "/privacy/", "/delete-account/", "/signin/",
                 "/this-page-does-not-exist/"]:
        status, found = beacons_in(base + path)
        check(not found, f"{path} ({status}) no analytics beacon"
                         + (f": found {', '.join(found)}" if found else ""))

    # robots.txt, both stages (Chat, 2026-12-13): ours, not Cloudflare's managed one;
    # everything allowed, no Disallow for anyone (AI crawlers included).
    robots, _ = fetch(base + "/robots.txt")
    robots_text = robots.decode("utf-8", "replace")
    check("Cloudflare Managed Content" not in robots_text, "/robots.txt has no Cloudflare Managed Content block")
    check(any(l.strip() == "Allow: /" for l in robots_text.splitlines()), "/robots.txt keeps Allow: /")
    check(not [l for l in robots_text.splitlines() if l.strip().lower().startswith("disallow:") and l.split(":", 1)[1].strip()],
          "/robots.txt has no Disallow rule")

    if current == "prelaunch":
        print("-- pre-launch build")
        body, _ = fetch(base + "/")
        check(body == (PRELAUNCH / "index.html").read_bytes(), "/ is the holding page, byte for byte")
        check(robots == (PRELAUNCH / "robots.txt").read_bytes(),
              "/robots.txt is prelaunch/robots.txt (not a Cloudflare-managed one)")
        for path in ["/features/", "/pricing/", "/about/", "/blog/", "/blog/rss.xml",
                     "/sitemap.xml", "/site.webmanifest", "/og/default.png",
                     "/this-page-does-not-exist/"]:
            try:
                fetch(base + path)
                check(False, f"{path} answers 404")
            except urllib.error.HTTPError as e:
                page = e.read()
                check(e.code == 404 and page == (PRELAUNCH / "404.html").read_bytes(),
                      f"{path} answers {e.code} with the pre-launch 404 page")
        return 1 if failed else 0

    # S4: crawl files, manifest, 404, canonical trailing slash.
    print("-- SEO basics")
    body, headers = fetch(base + "/robots.txt")
    text = body.decode("utf-8")
    check("Allow: /" in text and "Sitemap: https://receiptwhere.com/sitemap.xml" in text,
          "/robots.txt allows all and points to the sitemap")
    # The video sitemap's line right after it (Chat's approval relayed by Matthijs, 2027-01-01).
    check("Sitemap: https://receiptwhere.com/sitemap.xml\nSitemap: https://receiptwhere.com/sitemap-videos.xml\n" in text,
          "/robots.txt points to the video sitemap, right after the sitemap line")
    groups = robots_groups(text)
    missing = [a for a in ROBOTS_AGENTS if groups.get(a.lower()) != ["allow: /"]]
    check(not missing, f"/robots.txt has an Allow: / group, and nothing else, for each of the {len(ROBOTS_AGENTS)} named crawlers"
                       + (f": missing or different for {', '.join(missing)}" if missing else ""))
    body, headers = fetch(base + "/sitemap.xml")
    check(body.startswith(b"<?xml") and b"<urlset" in body and b"https://receiptwhere.com/</loc>" in body,
          f"/sitemap.xml served ({headers.get('Content-Type')}), canonical apex URLs")
    # The video sitemap and the sitemap index (Matthijs, 2027-01-01): watch pages only,
    # each answering 200 and indexable (no noindex meta; on receiptwhere.com no
    # X-Robots-Tag noindex either, which previews carry on purpose).
    body, headers = fetch(base + "/sitemap-index.xml")
    check(body.startswith(b"<?xml") and b"<sitemapindex" in body and b"/sitemap.xml</loc>" in body
          and b"/sitemap-videos.xml</loc>" in body, f"/sitemap-index.xml lists both sitemaps ({headers.get('Content-Type')})")
    body, headers = fetch(base + "/sitemap-videos.xml")
    vlocs = re.findall(r"<loc>https://receiptwhere\.com(/[^<]*)</loc>", body.decode("utf-8"))
    check(body.startswith(b"<?xml") and vlocs and all(re.fullmatch(r"/videos/[a-z0-9-]+/", p) for p in vlocs)
          and body.count(b"<video:video>") == len(vlocs),
          f"/sitemap-videos.xml lists {len(vlocs)} watch pages only, one <video:video> each")
    on_pages_dev = urllib.parse.urlsplit(base).netloc.endswith(".pages.dev")
    bad = []
    for p in vlocs:
        try:
            page, h = fetch(base + p)
        except urllib.error.HTTPError as e:
            bad.append(f"{p} {e.code}")
            continue
        if re.search(rb'<meta name="robots" content="[^"]*noindex', page, re.I) \
                or (not on_pages_dev and "noindex" in (h.get("X-Robots-Tag") or "").lower()):
            bad.append(f"{p} noindex")
    check(not bad, f"every watch page in /sitemap-videos.xml answers 200 and is indexable" + (f": {', '.join(bad)}" if bad else ""))
    _, headers = fetch(base + "/site.webmanifest")
    check("manifest+json" in (headers.get("Content-Type") or "") or "json" in (headers.get("Content-Type") or ""),
          f"/site.webmanifest served ({headers.get('Content-Type')})")
    for icon in ["/icons/icon-192.png", "/icons/icon-512.png", "/favicon.svg", "/favicon.ico", "/apple-touch-icon.png"]:
        _, headers = fetch(base + icon)
        check(True, f"{icon} 200 ({headers.get('Content-Type')})")
    try:
        fetch(base + "/this-page-does-not-exist/")
        check(False, "missing page answers 404")
    except urllib.error.HTTPError as e:
        page = e.read().decode("utf-8", "replace")
        check(e.code == 404 and "isn't in the shoebox" in page, f"missing page answers {e.code} with the styled 404")
    for path in ["/features", "/blog"]:
        with urllib.request.urlopen(urllib.request.Request(base + path, headers=UA), timeout=30) as r:
            check(r.geturl().endswith(path + "/"), f"{path} redirects to {path}/")
    # /llms-full.txt (Chat, 2026-12-20): generated from the pages at build time.
    body, headers = fetch(base + "/llms-full.txt")
    ctype = headers.get("Content-Type") or ""
    check(ctype.startswith(("text/plain", "text/markdown")) and body.startswith(b"# ReceiptWhere"),
          f"/llms-full.txt answers 200 as text ({ctype}, {len(body)} bytes)")

    # Google Play (live since 14 Dec 2026): Home #get links to PLAY_URL; no page in the
    # sitemap (nor the course landing page) says the Android app is coming soon.
    print("-- Google Play")
    want_href = f'href="{play_url()}"'
    home = fetch(base + "/")[0].decode("utf-8")
    m = re.search(r'<section[^>]*\bid="get"[^>]*>(.*?)</section>', home, re.S)
    get = m.group(1) if m else ""
    link = re.search(r"<a\b[^>]*" + re.escape(want_href) + r"[^>]*>", get)
    check(bool(link), f"/ #get links to {play_url()}")
    check(bool(link) and 'rel="noopener"' in link.group(0), "/ #get Play link has rel=\"noopener\"")
    body, _ = fetch(base + "/sitemap.xml")
    paths = sorted({urllib.parse.urlsplit(u).path
                    for u in re.findall(r"<loc>([^<]+)</loc>", body.decode("utf-8"))}
                   | {"/first-year-guide/", "/llms.txt", "/llms-full.txt"})
    soon = []
    fetched: dict[str, str] = {}
    for path in paths:
        page = fetch_page_with_retries(base, path)
        if page is None:
            check(False, f"{path} (in the sitemap) still answers an error after {sum(RETRY_DELAYS)} s of retries")
            continue
        fetched[path] = page.decode("utf-8")
        text = re.sub(r"<[^>]+>", " ", page.decode("utf-8"))
        if ANDROID_SOON.search(re.sub(r"\s+", " ", text)):
            soon.append(path)
    check(not soon, f"no page says the Android app is coming soon ({len(paths)} pages"
                    + (f"; found on {' '.join(soon)})" if soon else ")"))

    # JSON-LD (Chat, 2026-12-18): the founder Person and the Organization's three sameAs
    # on Home; on every indexable sitemap page exactly one dateModified, equal to its
    # sitemap lastmod (the static protected legal pages excepted).
    print("-- JSON-LD")
    for ok, what in jsonld_checks(fetched, body.decode("utf-8")):
        check(ok, what)

    # Guide and blog post videos (Chat, 2026-12-20 and 21): self-hosted like the course
    # videos. Each MP4 on a guide or post answers a Range request (206 on
    # receiptwhere.com) as video/mp4, its poster is served, and the page loads nothing
    # from another origin.
    guide_pages = {p: h for p, h in fetched.items()
                   if p.startswith(("/guides/", "/blog/")) and "<video" in h}
    if guide_pages:
        print("-- guide and post videos")
    for path, html in sorted(guide_pages.items()):
        for attrs, inner in re.findall(r"<video\b([^>]*)>(.*?)</video>", html, re.S):
            src = re.search(r'<source\b[^>]*src="([^"]+)"', inner) or re.search(r'\bsrc="([^"]+)"', attrs)
            poster = re.search(r'poster="([^"]+)"', attrs)
            if src:
                for ok, what in range_check(base, src.group(1)):
                    check(ok, what)
            if poster:
                _, headers = fetch(base + poster.group(1))
                check((headers.get("Content-Type") or "").startswith("image/jpeg"),
                      f"{poster.group(1)} served ({headers.get('Content-Type')})")
        others = third_party_fetches(html, base)
        check(not others, f"{path} loads nothing from another origin" + (f": {' '.join(others)}" if others else ""))

    # The demo video on Home (Chat, 2026-12-15): self-hosted files with the right types,
    # Range answered (seeking), and Home loads nothing from another origin.
    print("-- demo video")
    demo = demo_paths()
    body, headers = fetch(base + "/")
    html = body.decode("utf-8")
    check(not headers.get_all("Set-Cookie"), "/ sets no cookie")
    others = third_party_fetches(html, base)
    check(not others, "/ loads nothing from another origin" + (f": {' '.join(others)}" if others else ""))
    if "<video" not in html:
        # Built without the media files (until the synthetic re-cut, Chat 2026-12-15):
        # the section and its VideoObject must be absent altogether, no broken player.
        print("info the demo media are not in this build; the demo section is hidden")
        traces = demo_traces(html, demo)
        check(not traces, "/ has no trace of the demo (no <video>, VideoObject or media path)"
                          + (f": {' '.join(traces)}" if traces else ""))
    else:
        req = urllib.request.Request(base + demo["mp4"], headers={**UA, "Range": "bytes=0-1023"})
        with urllib.request.urlopen(req, timeout=30) as r:
            ctype, crange, n = r.headers.get("Content-Type", ""), r.headers.get("Content-Range", ""), len(r.read())
            partial = r.status == 206 and crange.startswith("bytes 0-1023/") and n == 1024
            if urllib.parse.urlsplit(base).netloc.endswith(".pages.dev") and not partial:
                # *.pages.dev hosts answer Range with the whole file (200), also for the
                # course videos and on production deployments; the 206 comes from the
                # receiptwhere.com zone, so it is required there only (17 Dec).
                print(f"info {demo['mp4']} answers Range with {r.status} on pages.dev (206 is checked on receiptwhere.com)")
                check(r.status == 200 and n > 1024, f"{demo['mp4']} answers 200 with the whole file on pages.dev ({n} bytes)")
            else:
                check(partial, f"{demo['mp4']} answers a Range request with 206 ({r.status}, {crange})")
            check(ctype.split(";")[0].strip() == "video/mp4", f"{demo['mp4']} Content-Type: {ctype}")
        body, headers = fetch(base + demo["captions"])
        ctype = headers.get("Content-Type", "")
        check(ctype.split(";")[0].strip() == "text/vtt" and body.startswith(b"WEBVTT"),
              f"{demo['captions']} is WebVTT (Content-Type: {ctype})")
        body, headers = fetch(base + demo["poster"])
        ctype = headers.get("Content-Type", "")
        check(ctype.split(";")[0].strip() == "image/jpeg" and body[:3] == b"\xff\xd8\xff",
              f"{demo['poster']} is a JPEG (Content-Type: {ctype})")
        video = re.search(r"<video\b[^>]*>", html)
        check('preload="none"' in video.group(0) and "autoplay" not in video.group(0),
              '/ demo <video> has preload="none" and no autoplay')

    # /faq/: its one inline script (open the question in the URL hash) is allowed by
    # its exact hash (public/_headers /faq/*); nothing else runs, no cookie.
    print("-- FAQ")
    want = faq_script_hash()
    body, headers = fetch(base + "/faq/")
    csps = headers.get_all("Content-Security-Policy") or []
    check(len(csps) == 1 and "," not in csps[0], "/faq/ one CSP, not merged")
    check(bool(csps) and f"script-src '{want}';" in csps[0], f"/faq/ script-src is only its own hash ({want})")
    check(not headers.get_all("Set-Cookie"), "/faq/ sets no cookie")
    scripts = re.findall(r"<script(?![^>]*application/ld\+json)[^>]*>(.*?)</script>",
                         body.decode("utf-8"), re.S)
    served = ["sha256-" + base64.b64encode(hashlib.sha256(s.encode("utf-8")).digest()).decode()
              for s in scripts]
    check(served == [want], f"/faq/ serves exactly that one script (found {len(served)})")
    if preview:
        check("noindex" in (headers.get("X-Robots-Tag") or ""), "/faq/ X-Robots-Tag noindex")

    print("-- course pages and search")
    for ok, what in course_page_checks(base, preview):
        check(ok, what)

    print("-- Smart Business Records Program (/courses/)")
    for ok, what in courses_hub_checks(base, preview):
        check(ok, what)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
