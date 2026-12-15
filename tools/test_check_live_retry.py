#!/usr/bin/env python3
"""Tests for the reachability retries in tools/check_live.py (sitemap page scan).

Only an HTTP error status is retried, after 15 s and again after 45 s; a page that
still answers an error is reported as failing (None). A timeout is not retried.
fetch and time.sleep are replaced by fakes: no network, no waiting.

Run: python -m unittest discover -s tools -p "test_*.py"
"""
from __future__ import annotations

import email.message
import io
import pathlib
import socket
import sys
import unittest
import urllib.error
from unittest import mock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_live  # noqa: E402


def http_error(url: str, code: int) -> urllib.error.HTTPError:
    headers = email.message.Message()
    headers["CF-Ray"] = "0123456789abcdef-ORD"
    headers["Content-Type"] = "text/html"
    return urllib.error.HTTPError(url, code, "error", headers, io.BytesIO(b"<!DOCTYPE html> synthetic"))


class Retry(unittest.TestCase):
    def run_with(self, answers):
        """answers: one item per request; an int is an HTTP error status, bytes a 200 body,
        an exception instance is raised as is."""
        calls, sleeps = [], []

        def fake_fetch(url):
            calls.append(url)
            a = answers[len(calls) - 1]
            if isinstance(a, int):
                raise http_error(url, a)
            if isinstance(a, BaseException):
                raise a
            return a, email.message.Message()

        with mock.patch.object(check_live, "fetch", fake_fetch), \
             mock.patch.object(check_live.time, "sleep", sleeps.append), \
             mock.patch("sys.stdout", new_callable=io.StringIO) as out:
            result = check_live.fetch_page_with_retries("https://example.test", "/p/")
        return result, calls, sleeps, out.getvalue()

    def test_ok_first_time_no_retry(self):
        result, calls, sleeps, out = self.run_with([b"page"])
        self.assertEqual(result, b"page")
        self.assertEqual((len(calls), sleeps, out), (1, [], ""))

    def test_404_then_ok_after_first_retry(self):
        result, calls, sleeps, out = self.run_with([404, b"page"])
        self.assertEqual(result, b"page")
        self.assertEqual(sleeps, [15])
        self.assertIn("answered 404 on the first request (CF-Ray 0123456789abcdef-ORD, location ORD", out)
        self.assertIn("answers 200 on retry 1 (after 15 s)", out)

    def test_404_404_then_ok_after_second_retry(self):
        result, calls, sleeps, out = self.run_with([404, 503, b"page"])
        self.assertEqual(result, b"page")
        self.assertEqual(sleeps, [15, 45])
        self.assertIn("answered 503 on retry 1 (after 15 s)", out)

    def test_still_failing_after_both_retries_is_none(self):
        result, calls, sleeps, out = self.run_with([404, 404, 404])
        self.assertIsNone(result)
        self.assertEqual((len(calls), sleeps), (3, [15, 45]))
        self.assertIn("answered 404 on retry 2 (after 45 s)", out)

    def test_timeout_is_not_retried(self):
        with self.assertRaises(socket.timeout):
            self.run_with([socket.timeout("timed out"), b"page"])

    def test_network_error_is_not_retried(self):
        with self.assertRaises(urllib.error.URLError):
            self.run_with([urllib.error.URLError("refused"), b"page"])


if __name__ == "__main__":
    unittest.main()
