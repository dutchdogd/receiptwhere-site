#!/usr/bin/env python3
"""Brand rules (logo usage spec, Chat 2026-11-29). Fails CI on:

1. A colour value written anywhere but the :root block of src/styles/site.css:
   hex/rgb()/hsl() in CSS, 6/8-digit hex in .astro/.ts/.mjs/.js and in the icon tool.
   (The protected files in public/ and the frozen prelaunch/ holding pages are out
   of scope: they are byte-identical to what is live and change only with approval.)
2. Pin Amber as a text colour outside a navy context. A rule that sets
   `color: var(--amber)` (or --pin-amber) must name a navy context in every selector.
3. Effects on the mark: a CSS rule about .mark may not set shadows, filters,
   gradients, opacity, blend modes, fill, colour or background; src/brand/mark.svg
   may not carry colours or effects of its own (its fills are token names).
"""
from __future__ import annotations

import pathlib
import re
import sys

REPO = pathlib.Path(__file__).resolve().parents[1]
SITE_CSS = REPO / "src" / "styles" / "site.css"
MARK_SVG = REPO / "src" / "brand" / "mark.svg"

NAVY_CONTEXTS = (".site-header", ".site-footer", ".hero", ".page-hero", ".post-hero", ".section-navy")
CSS_COLOUR = re.compile(r"#[0-9A-Fa-f]{3,8}\b|\b(?:rgba?|hsla?)\(")
CODE_HEX = re.compile(r"#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6})\b")
AMBER_TEXT = re.compile(r"(?<![-\w])color\s*:\s*var\(--(?:amber|pin-amber)\)")
MARK_EFFECTS = re.compile(
    r"(?<![-\w])(?:box-shadow|filter|opacity|mix-blend-mode|fill|color|background(?:-color|-image)?)\s*:|gradient\(")
SVG_EFFECTS = re.compile(r"\b(?:fill|stroke|style|filter|opacity)=|<(?:linearGradient|radialGradient|filter|style)\b|#[0-9A-Fa-f]{3,8}\b")


def strip_comments(css: str) -> str:
    return re.sub(r"/\*.*?\*/", lambda m: re.sub(r"[^\n]", " ", m.group(0)), css, flags=re.S)


def line_of(text: str, pos: int) -> int:
    return text.count("\n", 0, pos) + 1


def rules(css: str):
    """(selector, body, offset) for every innermost rule; @media wrappers skipped."""
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        yield m.group(1).strip(), m.group(2), m.start(2)


def main() -> int:
    errors: list[str] = []

    # 1. colour values outside :root
    css = strip_comments(SITE_CSS.read_text(encoding="utf-8"))
    root = re.search(r":root\s*\{.*?\n\}", css, re.S)
    if not root:
        errors.append("site.css: no :root block")
    else:
        outside = css[:root.start()] + " " * (root.end() - root.start()) + css[root.end():]
        for m in CSS_COLOUR.finditer(outside):
            errors.append(f"src/styles/site.css:{line_of(css, m.start())}: colour value outside :root: {m.group(0)}")
    code = [p for ext in ("astro", "ts", "mjs", "js") for p in (REPO / "src").rglob(f"*.{ext}")]
    code += sorted((REPO / "course-edge").glob("*.js"))
    # Charts in course content are inlined into the page, so their colours must be tokens
    # too. (Blog images such as a post's .svg are shown through <img>, unchanged.)
    code += [p for d in ("course", "beyond-the-receipt") for p in (REPO / "src" / "content" / d).glob("*.svg")]
    for path in sorted(code) + [REPO / "tools" / "make_icons.py"]:
        text = path.read_text(encoding="utf-8")
        for m in CODE_HEX.finditer(text):
            errors.append(f"{path.relative_to(REPO).as_posix()}:{line_of(text, m.start())}: colour value {m.group(0)} "
                          "(use a token from site.css :root)")
    for path in (REPO / "src").rglob("*.css"):
        if path != SITE_CSS:
            text = strip_comments(path.read_text(encoding="utf-8"))
            for m in CSS_COLOUR.finditer(text):
                errors.append(f"{path.relative_to(REPO).as_posix()}:{line_of(text, m.start())}: colour value {m.group(0)}")

    # 2. Pin Amber text only on navy; 3. no effects on the mark
    for selector, body, at in rules(css):
        if selector.startswith(":root"):
            continue
        if AMBER_TEXT.search(body):
            for sel in (s.strip() for s in selector.split(",")):
                if not any(re.search(re.escape(c) + r"(?![-\w])", sel) for c in NAVY_CONTEXTS):
                    errors.append(f"src/styles/site.css:{line_of(css, at)}: Pin Amber text without a navy context: {sel}")
        if re.search(r"\.mark(?![-\w])", selector) and MARK_EFFECTS.search(body):
            errors.append(f"src/styles/site.css:{line_of(css, at)}: effect or colour on the mark: {selector}")
    svg = re.sub(r"<!--.*?-->", "", MARK_SVG.read_text(encoding="utf-8"), flags=re.S)
    for m in SVG_EFFECTS.finditer(svg):
        errors.append(f"src/brand/mark.svg: colour or effect in the mark source: {m.group(0)}")

    for e in errors:
        print(f"FAIL {e}")
    print(f"check_brand: {'FAIL' if errors else 'ok'} ({len(errors)} problem(s))")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
