"""Tests for check_live's robots.txt parsing, and the committed robots.txt itself."""
from __future__ import annotations

import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from check_live import ROBOTS_AGENTS, robots_groups  # noqa: E402

ROBOTS = pathlib.Path(__file__).resolve().parents[1] / "public" / "robots.txt"


class RobotsGroups(unittest.TestCase):
    def test_separate_groups(self):
        g = robots_groups("User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nAllow: /\n")
        self.assertEqual(g, {"*": ["allow: /"], "gptbot": ["allow: /"]})

    def test_shared_group_and_comments(self):
        g = robots_groups("# hi\nUser-agent: A\nUser-agent: B # both\nDisallow: /x\n")
        self.assertEqual(g, {"a": ["disallow: /x"], "b": ["disallow: /x"]})

    def test_sitemap_is_not_a_rule(self):
        g = robots_groups("User-agent: *\nAllow: /\n\nSitemap: https://example.com/s.xml\n")
        self.assertEqual(g, {"*": ["allow: /"]})


class CommittedRobots(unittest.TestCase):
    def setUp(self):
        self.text = ROBOTS.read_text(encoding="utf-8")
        self.groups = robots_groups(self.text)

    def test_star_group_unchanged(self):
        self.assertEqual(self.groups["*"], ["allow: /"])
        self.assertIn("Sitemap: https://receiptwhere.com/sitemap.xml", self.text.splitlines())

    def test_every_named_crawler_has_the_star_rules(self):
        for agent in ROBOTS_AGENTS:
            with self.subTest(agent=agent):
                self.assertEqual(self.groups.get(agent.lower()), self.groups["*"])

    def test_no_other_groups(self):
        self.assertEqual(set(self.groups), {"*"} | {a.lower() for a in ROBOTS_AGENTS})


if __name__ == "__main__":
    unittest.main()
