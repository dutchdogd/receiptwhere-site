"""Tests for check_jsonld's rules and check_live's JSON-LD section (Chat, 2026-12-18)."""
from __future__ import annotations

import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_jsonld as cj  # noqa: E402
import check_live  # noqa: E402

ORG = {"@type": "Organization", "@id": cj.ORG_ID, "name": "ReceiptWhere",
       "founder": {"@id": cj.FOUNDER_ID}, "sameAs": list(cj.ORG_SAME_AS)}
PERSON = {"@type": "Person", "@id": cj.FOUNDER_ID, "name": "Founder Name", "jobTitle": "Founder",
          "worksFor": {"@id": cj.ORG_ID}, "sameAs": [cj.FOUNDER_LINKEDIN]}


def page(*graphs, noindex=False) -> str:
    head = '<meta name="robots" content="noindex">' if noindex else ""
    return head + "".join(f'<script type="application/ld+json">{json.dumps(g)}</script>' for g in graphs)


def webpage(date="2026-12-19"):
    return {"@type": "WebPage", "@id": "x#webpage", "dateModified": date}


HOME = page({"@graph": [ORG, PERSON]}, webpage("2026-12-17"))
SITEMAP = ("<urlset><url><loc>https://receiptwhere.com/</loc><lastmod>2026-12-17</lastmod></url>"
           "<url><loc>https://receiptwhere.com/about/</loc><lastmod>2026-12-19</lastmod></url>"
           "<url><loc>https://receiptwhere.com/privacy/</loc><lastmod>2026-12-19</lastmod></url></urlset>")


class Rules(unittest.TestCase):
    def test_home_passes(self):
        self.assertEqual(cj.page_problems(HOME, "2026-12-17", True, True), [])

    def test_date_must_equal_lastmod(self):
        self.assertIn("not the sitemap lastmod", cj.page_problems(page(webpage("2026-12-18")), "2026-12-19", True, False)[0])

    def test_exactly_one_date(self):
        two = page(webpage(), {"@type": "BlogPosting", "dateModified": "2026-12-19"})
        self.assertIn("2 dateModified", cj.page_problems(two, "2026-12-19", True, False)[0])
        self.assertIn("0 dateModified", cj.page_problems(page({"@type": "Thing"}), "2026-12-19", True, False)[0])

    def test_unlisted_page_needs_no_date(self):
        self.assertEqual(cj.page_problems(page({"@type": "Thing"}), None, False, False), [])

    def test_duplicate_id_and_two_organizations(self):
        problems = cj.page_problems(page({"@graph": [ORG, dict(ORG)]}), None, False, False)
        self.assertTrue(any("defined 2 times" in p for p in problems))
        self.assertTrue(any("2 Organization" in p for p in problems))

    def test_reference_without_definition(self):
        course = {"@type": "Course", "author": {"@id": cj.FOUNDER_ID}}
        self.assertIn("does not define", cj.page_problems(page(course), None, False, False)[0])

    def test_home_same_as_must_be_exact(self):
        org = dict(ORG, sameAs=cj.ORG_SAME_AS + ["https://www.instagram.com/x"])
        problems = cj.page_problems(page({"@graph": [org, PERSON]}, webpage("2026-12-17")), "2026-12-17", True, True)
        self.assertTrue(any("sameAs" in p for p in problems))

    def test_home_founder_reference(self):
        org = dict(ORG, founder={"@type": "Person", "name": "Someone"})
        problems = cj.page_problems(page({"@graph": [org, PERSON]}, webpage("2026-12-17")), "2026-12-17", True, True)
        self.assertTrue(any("founder is" in p for p in problems))

    def test_broken_json(self):
        html = '<script type="application/ld+json">{"@type": </script>'
        self.assertIn("does not parse", cj.page_problems(html, None, False, False)[0])


class Live(unittest.TestCase):
    def test_all_pass(self):
        pages = {"/": HOME, "/about/": page(webpage()), "/privacy/": "<p>static</p>", "/llms.txt": "text"}
        results = check_live.jsonld_checks(pages, SITEMAP)
        self.assertEqual([ok for ok, _ in results], [True, True])
        self.assertIn("founder @id and the 3 Organization sameAs", results[0][1])

    def test_wrong_date_fails(self):
        results = check_live.jsonld_checks({"/": HOME, "/about/": page(webpage("2026-12-14"))}, SITEMAP)
        self.assertEqual([ok for ok, _ in results], [True, False])

    def test_noindex_page_skips_date(self):
        results = check_live.jsonld_checks({"/": HOME, "/about/": page({"@type": "Thing"}, noindex=True)}, SITEMAP)
        self.assertTrue(all(ok for ok, _ in results))

    def test_home_missing(self):
        results = check_live.jsonld_checks({"/about/": page(webpage())}, SITEMAP)
        self.assertFalse(results[-1][0])


if __name__ == "__main__":
    unittest.main()
