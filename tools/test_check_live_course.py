#!/usr/bin/env python3
"""Tests for the course-page section of tools/check_live.py (course_page_checks).

Reachability (an HTTP error status) is retried after 15 s and 45 s, like the sitemap
scan; a page that still answers an error after about 60 s is a failed check, not a
crash. A wrong X-Robots-Tag on a page that answers is never retried.
fetch and time.sleep are replaced by fakes: no network, no waiting.

Run: python -m unittest discover -s tools -p "test_*.py"
"""
from __future__ import annotations

import email.message
import io
import pathlib
import sys
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_live  # noqa: E402

BASE = "https://receiptwhere.com"
VERIFY = BASE + check_live.COURSE_VERIFY
LANDING = BASE + "/first-year-guide/"


def headers(**fields) -> email.message.Message:
    m = email.message.Message()
    for k, v in fields.items():
        m[k.replace("_", "-")] = v
    return m


def http_404(url: str) -> urllib.error.HTTPError:
    h = headers(CF_Ray="0123456789abcdef-IAD", Content_Type="text/html")
    return urllib.error.HTTPError(url, 404, "Not Found", h, io.BytesIO(b"<!DOCTYPE html> synthetic 404"))


NOINDEX = headers(X_Robots_Tag="noindex, nofollow")
INDEXABLE = headers()


class CoursePages(unittest.TestCase):
    def run_with(self, answers: dict, courses=("first-year-guide",)):
        """answers: url -> list of answers, one per request; 404 raises, a Message is a 200."""
        calls, sleeps = [], []

        def fake_fetch(url):
            calls.append(url)
            a = answers[url].pop(0)
            if a == 404:
                raise http_404(url)
            return b"page", a

        with mock.patch.object(check_live, "fetch", fake_fetch), \
             mock.patch.object(check_live.time, "sleep", sleeps.append), \
             mock.patch("sys.stdout", new_callable=io.StringIO) as out:
            results = check_live.course_page_checks(BASE, preview=False, courses=list(courses))
        return results, calls, sleeps, out.getvalue()

    def test_course_2_pages_and_csvs(self):
        c2 = BASE + "/beyond-the-receipt"
        csv = headers(Content_Type="text/csv; charset=utf-8")
        answers = {VERIFY: [NOINDEX], LANDING: [INDEXABLE],
                   c2 + "/verify/?token=" + check_live.COURSE_TOKEN: [NOINDEX], c2 + "/": [404, INDEXABLE],
                   BASE + "/course/beyond-the-receipt/sam-october-bank.csv": [csv],
                   BASE + "/course/beyond-the-receipt/sam-october-documents.csv": [headers(Content_Type="text/html")]}
        results, calls, sleeps, out = self.run_with(answers, courses=("first-year-guide", "beyond-the-receipt"))
        self.assertEqual([ok for ok, _ in results], [True, True, True, True, True, False])
        self.assertEqual(sleeps, [15])
        self.assertIn("/beyond-the-receipt/ answers 200 on retry 1", out)
        self.assertIn("sam-october-documents.csv is CSV (Content-Type: text/html", results[-1][1])

    def test_404_then_200_passes_with_info_line(self):
        results, calls, sleeps, out = self.run_with({VERIFY: [404, NOINDEX], LANDING: [INDEXABLE]})
        self.assertTrue(all(ok for ok, _ in results), results)
        self.assertEqual(sleeps, [15])
        self.assertIn("answered 404 on the first request (CF-Ray 0123456789abcdef-IAD, location IAD", out)
        self.assertIn("headers: CF-Ray: 0123456789abcdef-IAD; Content-Type: text/html", out)
        self.assertIn("answers 200 on retry 1 (after 15 s)", out)

    def test_404_for_60_s_is_a_failed_check_not_a_crash(self):
        results, calls, sleeps, out = self.run_with({VERIFY: [404, 404, 404], LANDING: [INDEXABLE]})
        self.assertEqual(sleeps, [15, 45])
        self.assertEqual(results[0], (False, "/first-year-guide/verify/?token=… still answers an error after 60 s of retries"))
        self.assertTrue(results[1][0])
        self.assertIn("answered 404 on retry 2 (after 45 s)", out)

    def test_header_mismatch_is_never_retried(self):
        # The token page answers 200 without noindex; the landing page answers with noindex.
        results, calls, sleeps, out = self.run_with({VERIFY: [INDEXABLE], LANDING: [NOINDEX]})
        self.assertEqual(sleeps, [])
        self.assertEqual(calls, [VERIFY, LANDING])
        self.assertEqual([ok for ok, _ in results], [False, False])
        self.assertEqual(out, "")


class Enabled(unittest.TestCase):
    def test_course_1_always_plus_switched_courses(self):
        text = "# To switch Course 2 on, add a line: beyond-the-receipt\n\nbeyond-the-receipt  # on\n"
        with mock.patch.object(check_live.pathlib.Path, "read_text", return_value=text):
            self.assertEqual(check_live.enabled_courses(), ["first-year-guide", "beyond-the-receipt"])
        with mock.patch.object(check_live.pathlib.Path, "read_text", return_value="# nothing on\n"):
            self.assertEqual(check_live.enabled_courses(), ["first-year-guide"])


if __name__ == "__main__":
    unittest.main()
