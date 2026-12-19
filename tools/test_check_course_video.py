"""Tests for tools/check_course_video.py player_problems (Chat, 2026-12-18)."""
from __future__ import annotations

import pathlib
import sys
import unittest
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_course_video as ccv  # noqa: E402

CAP = "<figcaption>Video with voiceover, about 1 min. Captions are in the video.</figcaption>"
GOOD = ('<figure><video controls preload="metadata" playsinline '
        'src="/course/beyond-the-receipt/module-1.mp4" aria-label="Video: x (1 min)"></video>' + CAP + "</figure>")


class Player(unittest.TestCase):
    def problems(self, html):
        with mock.patch.object(ccv.pathlib.Path, "is_file", return_value=True):
            return ccv.player_problems(html)

    def test_good_player(self):
        self.assertEqual(self.problems(GOOD), [])

    def test_no_player_no_problem(self):
        self.assertEqual(self.problems("<p>text</p>"), [])

    def test_autoplay_muted_loop(self):
        p = self.problems(GOOD.replace("<video controls", "<video autoplay muted loop controls"))
        self.assertEqual(sorted(p), ["has autoplay", "has loop", "has muted"])

    def test_preload(self):
        self.assertIn('preload is \'auto\', not "metadata"', self.problems(GOOD.replace('"metadata"', '"auto"')))

    def test_other_origin(self):
        p = self.problems(GOOD.replace('src="/course', 'src="https://cdn.example.com/course'))
        self.assertTrue(any("not a same-origin" in x for x in p), p)

    def test_caption(self):
        self.assertIn("a player without the caption line", self.problems(GOOD.replace(CAP, "")))

    def test_file_missing(self):
        with mock.patch.object(ccv.pathlib.Path, "is_file", return_value=False):
            self.assertTrue(any("not in dist/" in x for x in ccv.player_problems(GOOD)))


if __name__ == "__main__":
    unittest.main()
