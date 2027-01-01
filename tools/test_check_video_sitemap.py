"""Tests for check_video_sitemap.py on synthetic input (no build needed)."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_video_sitemap as cv  # noqa: E402

VO = {"@type": "VideoObject", "name": "A & B", "description": "It's short.", "thumbnailUrl": "https://receiptwhere.com/p.jpg",
      "contentUrl": "https://receiptwhere.com/v.mp4", "duration": "PT1M5S", "uploadDate": "2026-12-29T23:14:00Z"}
XML = """<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
  <url><loc>https://receiptwhere.com/videos/a/</loc><video:video>
    <video:thumbnail_loc>https://receiptwhere.com/p.jpg</video:thumbnail_loc><video:title>A &amp; B</video:title>
    <video:description>It&apos;s short.</video:description><video:content_loc>https://receiptwhere.com/v.mp4</video:content_loc>
    <video:duration>65</video:duration><video:publication_date>2026-12-29T23:14:00Z</video:publication_date>
  </video:video></url>
</urlset>"""


class VideoSitemap(unittest.TestCase):
    def test_entry_matching_the_videoobject_passes(self):
        e = cv.parse_video_sitemap(XML)["https://receiptwhere.com/videos/a/"]
        self.assertEqual(cv.entry_problems(e, VO), [])

    def test_different_duration_or_date_fails(self):
        e = cv.parse_video_sitemap(XML)["https://receiptwhere.com/videos/a/"]
        self.assertEqual(len(cv.entry_problems(e, {**VO, "duration": "PT1M6S", "uploadDate": "2026-12-30T00:00:00Z"})), 2)
        self.assertTrue(cv.entry_problems(e, None))

    def test_player_first(self):
        head = '<main id="main"><article class="watch"><header><p class="eyebrow eyebrow-amber"><a href="/videos/">Videos</a></p><h1>T</h1></header>'
        self.assertTrue(cv.player_first(head + '<div><figure><video controls></video></figure></div></main>'))
        self.assertFalse(cv.player_first(head + '<p class="post-lede">Text</p><video controls></video></main>'))
        self.assertFalse(cv.player_first('<main>no player</main>'))

    def test_seconds(self):
        self.assertEqual([cv.seconds("PT55S"), cv.seconds("PT1M8S"), cv.seconds("PT1H")], [55, 68, 3600])


if __name__ == "__main__":
    unittest.main()
