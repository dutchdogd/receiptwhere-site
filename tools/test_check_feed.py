#!/usr/bin/env python3
"""Tests for tools/check_feed.py. Synthetic content, feed and dist/ in a temp folder.

Run: python -m unittest discover -s tools -p "test_*.py"
"""
from __future__ import annotations

import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_feed as cf  # noqa: E402

S = cf.SITE


def item(link, title, day, cats=()):
    c = "".join(f"<category>{x}</category>" for x in cats)
    return f"<item><title>{title}</title><link>{link}</link><pubDate>{day}</pubDate>{c}</item>"


def feed(items, channel=f"{S}/blog/"):
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>t</title><link>{channel}</link>{"".join(items)}</channel></rss>'


class Feed(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.tmp.name)
        self.content, self.dist = root / "content", root / "dist"
        for folder, name, fm in [
            ("blog", "old-post.md", 'title: "Old post"\ndate: 2026-12-01'),
            ("blog", "new-post.mdx", 'title: "New post"\ndate: 2026-12-21'),
            ("blog", "a-draft.md", 'title: "Draft"\ndate: 2026-12-22\ndraft: true'),
            ("guides", "receipts.mdx", 'title: "Receipts guide"\ndate: 2026-12-20\nupdated: 2026-12-21'),
        ]:
            (self.content / folder).mkdir(parents=True, exist_ok=True)
            (self.content / folder / name).write_text(f"---\n{fm}\n---\nBody\n", encoding="utf-8")
        (self.content / "guides" / "receipts.transcript.txt").write_text("not content", encoding="utf-8")
        for page in ["blog/old-post", "blog/new-post", "guides/receipts"]:
            (self.dist / page).mkdir(parents=True)
            (self.dist / page / "index.html").write_text("<html></html>", encoding="utf-8")
        self.good = [
            item(f"{S}/blog/new-post/", "New post", "Mon, 21 Dec 2026 00:00:00 GMT", ["taxes"]),
            item(f"{S}/guides/receipts/", "Receipts guide", "Sun, 20 Dec 2026 00:00:00 GMT", ["Guide"]),
            item(f"{S}/blog/old-post/", "Old post", "Tue, 01 Dec 2026 00:00:00 GMT"),
        ]

    def tearDown(self):
        self.tmp.cleanup()

    def check(self, items, drafts=False, channel=f"{S}/blog/"):
        want = cf.expected(cf.entries(self.content, drafts=drafts))
        return cf.problems(feed(items, channel), want, self.dist)

    def test_good_feed(self):
        self.assertEqual(self.check(self.good), [])

    def test_guide_dated_by_publish_date_not_updated(self):
        bad = list(self.good)
        bad[1] = item(f"{S}/guides/receipts/", "Receipts guide", "Mon, 21 Dec 2026 00:00:00 GMT", ["Guide"])
        self.assertIn("pubDate 2026-12-21, front matter date 2026-12-20", " ".join(self.check(bad)))

    def test_missing_guide(self):
        self.assertIn(f"{S}/guides/receipts/ (2026-12-20) is missing from the feed", self.check([self.good[0], self.good[2]]))

    def test_guide_without_category(self):
        bad = [self.good[0], item(f"{S}/guides/receipts/", "Receipts guide", "Sun, 20 Dec 2026 00:00:00 GMT"), self.good[2]]
        self.assertEqual(self.check(bad), [f"{S}/guides/receipts/: a guide without the category Guide"])

    def test_relative_or_foreign_link(self):
        for link in ["/blog/new-post/", "https://example.com/blog/new-post/", f"{S}/blog/new-post"]:
            got = self.check([item(link, "New post", "Mon, 21 Dec 2026 00:00:00 GMT")] + self.good[1:])
            self.assertTrue(any("not an absolute" in p for p in got), (link, got))

    def test_page_missing_from_dist(self):
        (self.dist / "blog" / "old-post" / "index.html").unlink()
        self.assertEqual(self.check(self.good), [f"{S}/blog/old-post/: no such page in dist/"])

    def test_draft_in_production_feed(self):
        draft = item(f"{S}/blog/a-draft/", "Draft", "Tue, 22 Dec 2026 00:00:00 GMT")
        (self.dist / "blog" / "a-draft").mkdir()
        (self.dist / "blog" / "a-draft" / "index.html").write_text("x", encoding="utf-8")
        got = self.check([draft] + self.good)
        self.assertTrue(any("not among the latest" in p for p in got), got)
        self.assertEqual(self.check([draft] + self.good, drafts=True), [])  # preview build

    def test_order_and_duplicates(self):
        self.assertIn("items are not newest first", self.check([self.good[1], self.good[0], self.good[2]])[0])
        self.assertIn("appears 2 times", " ".join(self.check(self.good + [self.good[2]])))

    def test_channel_link(self):
        self.assertEqual(self.check(self.good, channel=f"{S}/"), [f"channel link is '{S}/', not {S}/blog/"])

    def test_only_the_latest_20(self):
        for n in range(25):
            (self.content / "blog" / f"p{n:02d}.md").write_text(f'---\ntitle: "P{n}"\ndate: 2025-01-{n + 1:02d}\n---\n', encoding="utf-8")
        want = cf.expected(cf.entries(self.content))
        self.assertEqual(len(want), 20)
        self.assertEqual(want[0]["link"], f"{S}/blog/new-post/")
        self.assertEqual(want[-1]["link"], f"{S}/blog/p08/")  # the 3 newer, then p24 down to p08


if __name__ == "__main__":
    unittest.main()
