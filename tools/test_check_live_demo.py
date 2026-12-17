#!/usr/bin/env python3
"""Tests for check_live's "Home loads nothing from another origin" detector.

A plain link to YouTube is fine (nothing loads until a click); an embedded player,
a preconnect, a third-party poster or srcset image is not. Synthetic HTML only.

Run: python -m unittest discover -s tools -p "test_*.py"
"""
from __future__ import annotations

import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_live  # noqa: E402

BASE = "https://abc123.receiptwhere-site.pages.dev"
CLEAN = """<link rel="stylesheet" href="/fonts/fonts.css"><link rel="icon" href="/favicon.svg">
<video controls preload="none" poster="/media/receiptwhere-demo-poster.jpg">
<source src="/media/receiptwhere-demo.mp4" type="video/mp4">
<track kind="captions" src="/media/receiptwhere-demo.en.vtt" default></video>
<a href="https://youtu.be/EXAMPLE0000" rel="noopener">Watch on YouTube</a>
<a href="https://play.google.com/store/apps/details?id=com.receiptwhere.app">Get it</a>
<img src="https://receiptwhere.com/og/default.png" alt="">"""


class ThirdParty(unittest.TestCase):
    def test_clean_page_with_plain_links_passes(self):
        self.assertEqual(check_live.third_party_fetches(CLEAN, BASE), [])

    def test_embedded_player_is_found(self):
        html = CLEAN + '<iframe src="https://www.youtube.com/embed/EXAMPLE0000"></iframe>'
        self.assertEqual(check_live.third_party_fetches(html, BASE), ["https://www.youtube.com/embed/EXAMPLE0000"])

    def test_script_preconnect_poster_and_srcset_are_found(self):
        html = (CLEAN + '<script src="https://cdn.example/x.js"></script>'
                '<link rel="preconnect" href="https://i.ytimg.com">'
                '<video poster="https://i.ytimg.com/vi/x/hq.jpg"></video>'
                '<img srcset="/a.png 1x, https://img.example/b.png 2x">')
        self.assertEqual(check_live.third_party_fetches(html, BASE),
                         ["https://cdn.example/x.js", "https://i.ytimg.com", "https://i.ytimg.com/vi/x/hq.jpg",
                          "https://img.example/b.png"])


DEMO = {"mp4": "/media/receiptwhere-demo.mp4", "captions": "/media/receiptwhere-demo.en.vtt",
        "poster": "/media/receiptwhere-demo-poster.jpg"}


class HiddenDemo(unittest.TestCase):
    """A Home page built without the media must carry nothing of the demo."""

    def test_page_without_demo_has_no_traces(self):
        html = '<h2 id="why">Receipts are proof.</h2><script type="application/ld+json">{"@type":"MobileApplication"}</script>'
        self.assertEqual(check_live.demo_traces(html, DEMO), [])

    def test_leftover_json_ld_or_path_is_found(self):
        html = '<script type="application/ld+json">{"@type":"VideoObject"}</script><a href="/media/receiptwhere-demo.mp4">x</a>'
        self.assertEqual(check_live.demo_traces(html, DEMO), ['"VideoObject"', "/media/receiptwhere-demo.mp4"])


if __name__ == "__main__":
    unittest.main()
