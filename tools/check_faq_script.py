"""The FAQ page's only script (open the question named in the URL hash) must be
allowed by its exact hash in public/_headers (/faq/*), and the page must carry no
other script. Every other page keeps script-src 'none'.

Skips when dist/faq/index.html is absent (a pre-launch build ships no FAQ page).
"""
import base64
import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "dist" / "faq" / "index.html"
HEADERS = ROOT / "public" / "_headers"


def main() -> int:
    if not PAGE.exists():
        print("skip  dist/faq/index.html not in this build")
        return 0
    html = PAGE.read_text(encoding="utf-8")
    scripts = re.findall(r"<script(?![^>]*application/ld\+json)[^>]*>(.*?)</script>", html, re.S)
    if len(scripts) != 1:
        print(f"no    /faq/ must carry exactly one executable script, found {len(scripts)}")
        return 1
    digest = base64.b64encode(hashlib.sha256(scripts[0].encode("utf-8")).digest()).decode()
    block = re.search(r"^/faq/\*\n((?:[ \t]+.*\n?)+)", HEADERS.read_text(encoding="utf-8"), re.M)
    if not block:
        print("no    public/_headers has no /faq/* block")
        return 1
    csp = next((l.strip() for l in block.group(1).splitlines() if l.strip().startswith("Content-Security-Policy:")), "")
    want = f"script-src 'sha256-{digest}'"
    if want not in csp or "! Content-Security-Policy" not in block.group(1):
        print(f"no    /faq/* CSP must detach the site-wide CSP and allow only {want}")
        return 1
    print(f"yes   /faq/ script allowed by its hash (sha256-{digest})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
