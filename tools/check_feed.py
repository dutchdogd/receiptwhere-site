#!/usr/bin/env python3
"""Feed check (Chat, 2026-12-22): the built /blog/rss.xml lists the latest 20 published
posts and guides, newest first, each with a valid absolute link.

Expected items come from the content front matter: every post in src/content/blog/
that is not a draft (drafts too in a preview build, SITE_DRAFTS=1, as getPosts shows
them) and every guide in src/content/guides/, sorted by date (newest first, then by
link), the first 20. For each item in dist/blog/rss.xml:
  - the link is https://receiptwhere.com/blog/<slug>/ or /guides/<slug>/, and the
    page exists in dist/;
  - title and pubDate (the original publish date) match the front matter;
  - a guide carries the category "Guide".
Plus: the channel link is https://receiptwhere.com/blog/, no link appears twice, the
items are exactly the expected ones and in order. Skipped for a pre-launch build
(no feed). Standard library only.
"""
from __future__ import annotations

import email.utils
import os
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[1]
CONTENT = ROOT / "src" / "content"
DIST = ROOT / "dist"
SITE = "https://receiptwhere.com"
FEED_ITEMS = 20
LINK_RE = re.compile(r"^https://receiptwhere\.com/(blog|guides)/([a-z0-9]+(?:-[a-z0-9]+)*)/$")


def front_matter(text: str) -> dict[str, str]:
    m = re.match(r"^---\s*\n(.*?)\n---", text, re.S)
    out = {}
    for line in (m.group(1) if m else "").splitlines():
        kv = re.match(r"^([A-Za-z_]+):\s*(.*?)\s*$", line)
        if kv:
            out[kv.group(1)] = kv.group(2).strip("\"'")
    return out


def entries(content: pathlib.Path = CONTENT, drafts: bool = False) -> list[dict]:
    """Every feed candidate: {link, title, date ('YYYY-MM-DD'), guide}."""
    out = []
    for kind, folder in (("blog", "blog"), ("guides", "guides")):
        for f in sorted((content / folder).glob("*.md*")):
            fm = front_matter(f.read_text(encoding="utf-8"))
            if kind == "blog" and fm.get("draft") == "true" and not drafts:
                continue
            out.append({"link": f"{SITE}/{kind}/{f.stem.lower()}/", "title": fm.get("title", ""),
                        "date": fm.get("date", "")[:10], "guide": kind == "guides"})
    return out


def expected(cands: list[dict]) -> list[dict]:
    """Newest first (then by link, as the feed sorts), the first 20."""
    by_link = sorted(cands, key=lambda e: e["link"])
    return sorted(by_link, key=lambda e: e["date"], reverse=True)[:FEED_ITEMS]


def feed_items(xml: str) -> tuple[str, list[dict]]:
    channel = ET.fromstring(xml).find("channel")
    items = []
    for it in channel.findall("item"):
        pub = it.findtext("pubDate") or ""
        try:
            date = email.utils.parsedate_to_datetime(pub).strftime("%Y-%m-%d")
        except (TypeError, ValueError):
            date = f"unreadable ({pub!r})"
        items.append({"link": it.findtext("link") or "", "title": it.findtext("title") or "", "date": date,
                      "categories": [c.text for c in it.findall("category")]})
    return channel.findtext("link") or "", items


def problems(xml: str, want: list[dict], dist: pathlib.Path = DIST) -> list[str]:
    out = []
    channel_link, items = feed_items(xml)
    if channel_link != f"{SITE}/blog/":
        out.append(f"channel link is {channel_link!r}, not {SITE}/blog/")
    links = [i["link"] for i in items]
    for dup in sorted({l for l in links if links.count(l) > 1}):
        out.append(f"{dup} appears {links.count(dup)} times")
    src = {e["link"]: e for e in want}
    for i in items:
        m = LINK_RE.match(i["link"])
        if not m:
            out.append(f"item link {i['link']!r} is not an absolute {SITE}/blog/ or /guides/ page link")
            continue
        if not (dist / m.group(1) / m.group(2) / "index.html").is_file():
            out.append(f"{i['link']}: no such page in dist/")
        e = src.get(i["link"])
        if e is None:
            out.append(f"{i['link']}: in the feed but not among the latest {FEED_ITEMS} published posts and guides")
            continue
        if i["title"] != e["title"]:
            out.append(f"{i['link']}: title {i['title']!r}, front matter {e['title']!r}")
        if i["date"] != e["date"]:
            out.append(f"{i['link']}: pubDate {i['date']}, front matter date {e['date']}")
        if e["guide"] and "Guide" not in i["categories"]:
            out.append(f"{i['link']}: a guide without the category Guide")
    for e in want:
        if e["link"] not in links:
            out.append(f"{e['link']} ({e['date']}) is missing from the feed")
    if not out and links != [e["link"] for e in want]:
        out.append("items are not newest first: " + ", ".join(links))
    return out


def main() -> int:
    feed = DIST / "blog" / "rss.xml"
    if not feed.exists():
        stage = (ROOT / "site.stage").read_text(encoding="utf-8").strip()
        if stage == "prelaunch":
            print("pre-launch build: no feed to check")
            return 0
        print("NO   dist/blog/rss.xml missing from a launch build")
        return 1
    want = expected(entries(drafts=os.environ.get("SITE_DRAFTS") == "1"))
    found = problems(feed.read_text(encoding="utf-8"), want)
    for p in found:
        print(f"NO   feed: {p}")
    if not found:
        guides = sum(e["guide"] for e in want)
        print(f"yes  feed lists the latest {len(want)} posts and guides ({guides} guide(s)), newest first, valid links")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
