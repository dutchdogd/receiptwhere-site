#!/usr/bin/env python3
"""Tests for the analytics-beacon check in tools/check_live.py.

A local HTTP server (127.0.0.1, random port) serves synthetic pages with and without
Cloudflare's injected Web Analytics beacon, compressed (gzip, deflate) and not, as
Cloudflare may serve them to a browser. check_live must decode each response and fail
exactly on the pages that carry the beacon, whatever the encoding.

Run: python -m unittest discover -s tools -p "test_*.py"
Standard library only; no network beyond 127.0.0.1.
"""
from __future__ import annotations

import gzip
import http.server
import pathlib
import sys
import threading
import unittest
import zlib

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_live  # noqa: E402

CLEAN = (b"<!doctype html>\n<html lang=\"en\"><head><title>Synthetic page</title></head>"
         b"<body><main><p>Synthetic test page.</p></main></body></html>\n")
# The shape Cloudflare injected on 2026-12-08 (synthetic token).
BEACON = CLEAN.replace(
    b"</body>",
    b"<script defer src=\"https://static.cloudflareinsights.com/beacon.min.js/v00000000\" "
    b"data-cf-beacon='{\"token\":\"00000000000000000000000000000000\"}'></script></body>")


def encode(body: bytes, encoding: str) -> bytes:
    if encoding == "gzip":
        return gzip.compress(body)
    if encoding == "deflate":
        return zlib.compress(body)
    if encoding == "raw-deflate":  # what some servers send as "deflate"
        c = zlib.compressobj(wbits=-zlib.MAX_WBITS)
        return c.compress(body) + c.flush()
    return body


class Handler(http.server.BaseHTTPRequestHandler):
    """Paths: /<clean|beacon>/<identity|gzip|deflate|raw-deflate>/ ; /missing/<enc>/ is a 404 with the beacon."""

    def do_GET(self):
        parts = [p for p in self.path.split("?")[0].split("/") if p]
        kind, enc = (parts + ["", ""])[:2]
        status = 404 if kind == "missing" else 200
        body = encode(CLEAN if kind == "clean" else BEACON, enc)
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        if enc != "identity":
            self.send_header("Content-Encoding", "deflate" if enc == "raw-deflate" else enc)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


class BeaconCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def test_fixtures_are_really_compressed(self):
        # Guards the test itself: the gzip page on the wire is not plain HTML.
        self.assertNotIn(b"cloudflareinsights", encode(BEACON, "gzip"))
        self.assertNotIn(b"beacon.min.js", encode(BEACON, "gzip"))

    def test_beacon_found_in_every_encoding(self):
        for enc in ("identity", "gzip", "deflate", "raw-deflate"):
            with self.subTest(enc=enc):
                status, found = check_live.beacons_in(f"{self.base}/beacon/{enc}/")
                self.assertEqual(status, 200)
                self.assertEqual(found, ["cloudflareinsights", "beacon.min.js"])

    def test_clean_page_passes_in_every_encoding(self):
        for enc in ("identity", "gzip", "deflate", "raw-deflate"):
            with self.subTest(enc=enc):
                status, found = check_live.beacons_in(f"{self.base}/clean/{enc}/")
                self.assertEqual(status, 200)
                self.assertEqual(found, [])

    def test_gzip_body_is_decoded_exactly(self):
        status, body = check_live.fetch_as_browser(f"{self.base}/clean/gzip/")
        self.assertEqual((status, body), (200, CLEAN))

    def test_beacon_on_a_404_page_is_found(self):
        status, found = check_live.beacons_in(f"{self.base}/missing/gzip/")
        self.assertEqual(status, 404)
        self.assertEqual(found, ["cloudflareinsights", "beacon.min.js"])

    def test_requests_look_like_a_browser(self):
        self.assertIn("Mozilla/5.0", check_live.BROWSER["User-Agent"])
        self.assertIn("text/html", check_live.BROWSER["Accept"])
        self.assertIn("gzip", check_live.BROWSER["Accept-Encoding"])


if __name__ == "__main__":
    unittest.main()
