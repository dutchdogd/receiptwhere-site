"""Tests for check_img_alt.py on synthetic pages (no build needed)."""
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_img_alt  # noqa: E402


def page(title: str, body: str) -> str:
    return (f'<html><head><title>{title}</title><meta property="og:title" content="{title}">'
            f'</head><body>{body}</body></html>')


class CheckImgAlt(unittest.TestCase):
    def run_on(self, files: dict) -> tuple:
        with tempfile.TemporaryDirectory() as d:
            for name, text in files.items():
                p = pathlib.Path(d, name)
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(text, encoding="utf-8")
            return check_img_alt.scan(pathlib.Path(d))

    def test_alt_present_empty_or_described(self):
        no_alt, _, _ = self.run_on({"a/index.html": page("A: ReceiptWhere",
            '<img src="/x.png" alt=""><img alt="Cover: A" src="/y.png"><IMG SRC="/z.png" ALT="z">')})
        self.assertEqual(no_alt, [])

    def test_missing_alt_fails(self):
        no_alt, _, _ = self.run_on({"b/index.html": page("B", '<img src="/x.png" data-alt="no" width="1">')})
        self.assertEqual(len(no_alt), 1)

    def test_long_title_with_suffix_fails_without_is_noted(self):
        long = "x" * 50
        _, suffixed, long_plain = self.run_on({
            "c/index.html": page(f"{long}: ReceiptWhere", ""),
            "d/index.html": page("y" * 70, ""),
            "e/index.html": page(f"{'z' * 30}: ReceiptWhere", ""),
        })
        self.assertEqual({r for r, _, _ in suffixed}, {"/c/index.html"})
        self.assertEqual({r for r, _, _ in long_plain}, {"/d/index.html"})


if __name__ == "__main__":
    unittest.main()
