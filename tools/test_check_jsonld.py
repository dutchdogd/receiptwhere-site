"""Tests for check_jsonld's rules and check_live's JSON-LD section (Chat, 2026-12-18)."""
from __future__ import annotations

import json
import pathlib
import sys
import unittest
from unittest import mock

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


def faqpage(*qs):
    return {"@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": "<p>A.</p>"}} for q in qs]}


def questions(*qs, link=True):
    return ('<section class="section" aria-labelledby="questions"><h2 id="questions">Common questions</h2>'
            + "".join(f"<div><h3>{q}</h3><p>A.</p></div>" for q in qs)
            + ('<p><a href="/faq/">See all questions</a></p>' if link else "") + "</section>")


QS = ("What is ReceiptWhere?", "Is my data safe?")
HOME = page({"@graph": [ORG, PERSON, faqpage(*QS)]}, webpage("2026-12-17")) + questions(*QS)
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

    def home_with(self, faq_nodes, section):
        return page({"@graph": [ORG, PERSON, *faq_nodes]}, webpage("2026-12-17")) + section

    def test_home_needs_exactly_one_faqpage(self):
        for nodes_ in ([], [faqpage(*QS), faqpage(*QS)]):
            problems = cj.page_problems(self.home_with(nodes_, questions(*QS)), "2026-12-17", True, True)
            self.assertTrue(any("FAQPage nodes" in p for p in problems), problems)

    def test_faqpage_count_matches_visible_h3(self):
        problems = cj.page_problems(self.home_with([faqpage(*QS)], questions(QS[0])), "2026-12-17", True, True)
        self.assertTrue(any("2 Questions, the section shows 1" in p for p in problems), problems)

    def test_faqpage_texts_match_visible_h3(self):
        problems = cj.page_problems(self.home_with([faqpage("Other?", QS[1])], questions(*QS)), "2026-12-17", True, True)
        self.assertTrue(any("differ" in p for p in problems), problems)

    def test_section_links_to_faq(self):
        problems = cj.page_problems(self.home_with([faqpage(*QS)], questions(*QS, link=False)), "2026-12-17", True, True)
        self.assertTrue(any("no link to /faq/" in p for p in problems), problems)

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


C1, C2 = "first-year-guide", "beyond-the-receipt"


def course_node(slug, **over):
    return {"@type": "Course", "@id": f"{cj.SITE}/{slug}/#course", "name": slug,
            "author": {"@id": cj.FOUNDER_ID}, "creator": {"@id": cj.FOUNDER_ID},
            "isPartOf": {"@id": cj.PROGRAM_ID}, **over}


def hub(slugs, items=None):
    program = {"@type": "EducationalOccupationalProgram", "@id": cj.PROGRAM_ID, "name": "Smart Business Records Program",
               "hasCourse": [{"@id": f"{cj.SITE}/{s}/#course"} for s in slugs]}
    items = items if items is not None else [course_node(s) for s in slugs]
    lst = {"@type": "ItemList", "itemListElement": [{"@type": "ListItem", "position": i + 1, "item": c} for i, c in enumerate(items)]}
    return page({"@graph": [ORG, PERSON, program, lst]})


class Program(unittest.TestCase):
    def test_hub_passes(self):
        self.assertEqual(cj.program_problems("/courses/", hub([C1, C2]), [C1, C2]), [])

    def test_hub_must_list_every_live_course_in_order(self):
        self.assertTrue(cj.program_problems("/courses/", hub([C1]), [C1, C2]))
        self.assertTrue(cj.program_problems("/courses/", hub([C2, C1]), [C1, C2]))

    def test_course_needs_is_part_of_and_founder(self):
        bad = [course_node(C1), course_node(C2, isPartOf=None)]
        self.assertTrue(any("isPartOf" in p for p in cj.program_problems("/courses/", hub([C1, C2], items=bad), [C1, C2])))
        bad = [course_node(C1, author={"@type": "Person", "name": "x"}), course_node(C2)]
        self.assertTrue(cj.program_problems("/courses/", hub([C1, C2], items=bad), [C1, C2]))

    def test_hub_needs_the_program_node(self):
        html = page({"@graph": [ORG, PERSON, {"@type": "ItemList", "itemListElement": []}]})
        self.assertTrue(any("program nodes" in p for p in cj.program_problems("/courses/", html, [C1])))

    def test_landing_course_is_part_of_program(self):
        self.assertEqual(cj.program_problems(f"/{C2}/", page(course_node(C2)), [C1, C2]), [])
        self.assertTrue(cj.program_problems(f"/{C2}/", page(course_node(C2, isPartOf=None)), [C1, C2]))

    def test_other_pages_untouched(self):
        self.assertEqual(cj.program_problems("/about/", page(webpage()), [C1, C2]), [])


class Hub(unittest.TestCase):
    def run_with(self, base, html, tag=None):
        h = {"X-Robots-Tag": tag} if tag else {}
        with mock.patch.object(check_live, "fetch_with_retries", lambda b, p: (html.encode(), h)), \
             mock.patch.object(check_live, "live_course_slugs", lambda: [C1, C2]):
            return check_live.courses_hub_checks(base, preview=False)

    def test_hub_passes(self):
        html = f'<a href="/{C1}/">1</a><a href="/{C2}/">2</a>'
        self.assertTrue(all(ok for ok, _ in self.run_with("https://receiptwhere.com", html)))

    def test_missing_link_and_noindex_fail(self):
        results = self.run_with("https://receiptwhere.com", f'<a href="/{C1}/">1</a>', tag="noindex")
        self.assertEqual([ok for ok, _ in results], [True, False, True, False])

    def test_pages_dev_expects_noindex(self):
        html = f'<a href="/{C1}/">1</a><a href="/{C2}/">2</a>'
        self.assertTrue(all(ok for ok, _ in self.run_with("https://abc.receiptwhere-site.pages.dev", html, tag="noindex")))


class PostFaq(unittest.TestCase):
    """A blog post's "Common questions" FAQPage matches the visible text (Chat, 2026-12-19)."""
    PAIRS = (("Can I scan?", "Yes, as long as it is legible."), ("How long?", "About &amp; twenty minutes."))

    def post(self, pairs, faq_pairs=None):
        faq = {"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a.replace("&amp;", "&")}}
            for q, a in (faq_pairs or pairs)]}
        body = "".join(f"<p><strong>{q}</strong>\n{a}</p>" for q, a in pairs)
        return (page({"@graph": [{"@type": "BlogPosting", "@id": "x#post"}, faq]}, webpage())
                + f'<article class="post"><div class="prose"><h2>Before</h2><p><strong>Not a question</strong> x</p>'
                  f"<h2>Common questions</h2>{body}<h2>After</h2></div></article>")

    def test_matching_passes(self):
        self.assertEqual(cj.page_problems(self.post(self.PAIRS), "2026-12-19", True, False), [])

    def test_different_answer_fails(self):
        bad = (self.PAIRS[0], ("How long?", "An hour."))
        self.assertTrue(cj.page_problems(self.post(self.PAIRS, bad), "2026-12-19", True, False))

    def test_missing_question_fails(self):
        self.assertTrue(cj.page_problems(self.post(self.PAIRS, self.PAIRS[:1]), "2026-12-19", True, False))


class PostHowTo(unittest.TestCase):
    """A blog post's HowTo matches the visible "Step N:" headings and first sentences (Chat, 2026-12-19)."""
    # (heading, lead paragraph, list items) as shown; the HowTo texts they should give.
    SHOWN = (("Step 1: Choose one home", "Pick one place. Then more.", ["x"]),
             ("Step 2: Capture", "Make it a habit:", ["<strong>Paper.</strong> Photo it;", "Email it."]))
    STEPS = (("Step 1: Choose one home", "Pick one place."),
             ("Step 2: Capture", "Make it a habit. Paper. Photo it; Email it."))

    def post(self, steps):
        howto = {"@type": "HowTo", "step": [
            {"@type": "HowToStep", "position": i + 1, "name": n, "text": t} for i, (n, t) in enumerate(steps)]}
        body = "".join(f"<h2>{n}</h2><p>{p}</p><ul>{''.join(f'<li>{li}</li>' for li in items)}</ul>"
                       for n, p, items in self.SHOWN)
        return (page({"@graph": [{"@type": "BlogPosting", "@id": "x#post"}, howto]}, webpage())
                + f'<article class="post"><div class="prose"><h2>Why</h2><p>Intro.</p>{body}</div></article>')

    def test_matching_passes(self):
        self.assertEqual(cj.page_problems(self.post(self.STEPS), "2026-12-19", True, False), [])

    def test_different_name_fails(self):
        bad = (("Step 1: Choose a home", "Pick one place."), self.STEPS[1])
        self.assertTrue(cj.page_problems(self.post(bad), "2026-12-19", True, False))

    def test_missing_step_fails(self):
        self.assertTrue(cj.page_problems(self.post(self.STEPS[:1]), "2026-12-19", True, False))

    def test_colon_lead_without_list_items_fails(self):
        bad = (self.STEPS[0], ("Step 2: Capture", "Make it a habit:"))
        self.assertTrue(cj.page_problems(self.post(bad), "2026-12-19", True, False))


class Breadcrumbs(unittest.TestCase):
    """BreadcrumbList only where a breadcrumb or hierarchy is shown, names as shown (Chat, 2026-12-20)."""
    BRAND = '<a class="brand" href="/">RW</a>'

    @staticmethod
    def bl(*crumbs):
        return [{"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": n, "item": cj.SITE + p} for i, (n, p) in enumerate(crumbs)]}]

    def course(self, *crumbs):
        html = (self.BRAND + '<nav class="eyebrow crumb" aria-label="Breadcrumb"><a href="/courses/">Smart Business Records Program</a>'
                ' › <span aria-current="page">Course 2</span></nav>')
        return cj.breadcrumb_problems("/beyond-the-receipt/", html, self.bl(*crumbs))

    def post(self, *crumbs):
        html = self.BRAND + '<article class="post"><p class="eyebrow"><a href="/blog/">Blog</a></p><h1>A post title</h1></article>'
        return cj.breadcrumb_problems("/blog/a-post/", html, self.bl(*crumbs))

    def test_course_matching_visible_breadcrumb_passes(self):
        self.assertEqual(self.course(("Smart Business Records Program", "/courses/"), ("Course 2", "/beyond-the-receipt/")), [])

    def test_course_different_name_fails(self):
        self.assertTrue(self.course(("Smart Business Records", "/courses/"), ("Course 2", "/beyond-the-receipt/")))

    def test_post_home_blog_title_passes(self):
        self.assertEqual(self.post(("Home", "/"), ("Blog", "/blog/"), ("A post title", "/blog/a-post/")), [])

    def test_post_last_name_not_shown_fails(self):
        self.assertTrue(self.post(("Home", "/"), ("Blog", "/blog/"), ("Another title", "/blog/a-post/")))

    def test_post_middle_not_a_visible_link_fails(self):
        self.assertTrue(self.post(("Home", "/"), ("Articles", "/blog/"), ("A post title", "/blog/a-post/")))

    def test_hub_current_nav_label_passes(self):
        html = self.BRAND + '<a href="/courses/" aria-current="page">Free courses</a><h1>Smart Business Records Program</h1>'
        self.assertEqual(cj.breadcrumb_problems("/courses/", html, self.bl(("Home", "/"), ("Free courses", "/courses/"))), [])

    def test_missing_where_wanted_fails(self):
        self.assertTrue(cj.breadcrumb_problems("/courses/", self.BRAND, []))

    def test_elsewhere_fails(self):
        self.assertTrue(cj.breadcrumb_problems("/pricing/", self.BRAND, self.bl(("Home", "/"), ("Pricing", "/pricing/"))))

    def test_guide_home_guides_title_passes(self):
        html = (self.BRAND + '<article class="post guide"><p class="eyebrow"><a href="/guides/">Guides</a></p>'
                '<h1>The complete guide</h1></article>')
        crumbs = (("Home", "/"), ("Guides", "/guides/"), ("The complete guide", "/guides/receipts/"))
        self.assertEqual(cj.breadcrumb_problems("/guides/receipts/", html, self.bl(*crumbs)), [])

    def test_guide_without_breadcrumb_fails(self):
        html = self.BRAND + '<article class="post guide"><h1>The complete guide</h1></article>'
        self.assertTrue(cj.breadcrumb_problems("/guides/receipts/", html, []))


class GuideVideo(unittest.TestCase):
    """A guide's video: player attributes and a matching VideoObject the Article points to (Chat, 2026-12-20)."""
    MP4, POSTER = "/guides/g/video.mp4", "/guides/g/poster.jpg"

    def html(self, video_attrs='controls preload="none" playsinline', **vo):
        v = {"@type": "VideoObject", "@id": "u#video", "name": "A guide", "description": "The meta text.",
             "thumbnailUrl": cj.SITE + self.POSTER, "contentUrl": cj.SITE + self.MP4,
             "uploadDate": "2026-12-21T00:49:00Z", "duration": "PT3M42S", **vo}
        art = {"@type": "Article", "@id": "u#article", "video": {"@id": "u#video"}}
        return (page({"@graph": [art, v]})
                + '<meta name="description" content="The meta text.">'
                + f'<article class="post guide"><h1>A guide</h1><video {video_attrs} poster="{self.POSTER}">'
                + f'<source src="{self.MP4}" type="video/mp4"></video></article>')

    def test_matching_passes(self):
        self.assertEqual(cj.video_problems(self.html(), cj.blocks(self.html())), [])

    def test_autoplay_fails(self):
        h = self.html('controls preload="none" playsinline autoplay')
        self.assertTrue(cj.video_problems(h, cj.blocks(h)))

    def test_preload_metadata_fails(self):
        h = self.html('controls preload="metadata" playsinline')
        self.assertTrue(cj.video_problems(h, cj.blocks(h)))

    def test_wrong_content_url_fails(self):
        h = self.html(contentUrl=cj.SITE + "/other.mp4")
        self.assertTrue(cj.video_problems(h, cj.blocks(h)))

    def test_bad_duration_fails(self):
        h = self.html(duration="3:42")
        self.assertTrue(cj.video_problems(h, cj.blocks(h)))

    def test_article_not_pointing_fails(self):
        h = self.html().replace('"video": {"@id": "u#video"}', '"video": {"@id": "u#other"}')
        self.assertTrue(cj.video_problems(h, cj.blocks(h)))

    def test_player_without_videoobject_fails(self):
        h = ('<meta name="description" content="x"><article class="post"><h1>A</h1>'
             f'<video controls preload="none" playsinline src="{self.MP4}"></video></article>')
        self.assertTrue(cj.video_problems(h, []))


class PostVideo(GuideVideo):
    """A blog post's video (Chat, 2026-12-21): the same checks, with a BlogPosting
    pointing to the VideoObject; runs every GuideVideo test on a post page too."""
    MP4, POSTER = "/blog/p/video.mp4", "/blog/p/poster.jpg"

    def html(self, video_attrs='controls preload="none" playsinline', **vo):
        return (super().html(video_attrs, **vo)
                .replace('"@type": "Article"', '"@type": "BlogPosting"')
                .replace('<article class="post guide">', '<article class="post">'))

    def test_page_problems_runs_video_checks_on_a_post(self):
        h = self.html('controls preload="none" playsinline autoplay')
        self.assertTrue(any("autoplay" in p for p in cj.page_problems(h, None, False, False)))

    def test_blogposting_not_pointing_fails(self):
        h = self.html().replace('"video": {"@id": "u#video"}', '"video": {"@id": "u#other"}')
        self.assertTrue(cj.video_problems(h, cj.blocks(h)))


class GuideVideoYouTube(GuideVideo):
    """The YouTube copy: sameAs the watch URL and one plain "Also on YouTube" link to it (Chat, 2026-12-21)."""
    YT = "https://www.youtube.com/watch?v=_-I-DXx3csw"
    LINK = f'<p><a href="{YT}" rel="noopener">Also on YouTube</a></p>'

    def html(self, video_attrs='controls preload="none" playsinline', link=None, **vo):
        vo.setdefault("sameAs", self.YT)
        return super().html(video_attrs, **vo) + (self.LINK if link is None else link)

    def problems(self, h):
        return cj.video_problems(h, cj.blocks(h))

    def test_link_without_same_as_fails(self):
        h = GuideVideo.html(self) + self.LINK
        self.assertTrue(self.problems(h))

    def test_same_as_without_link_fails(self):
        self.assertTrue(self.problems(self.html(link="")))

    def test_link_to_other_url_fails(self):
        self.assertTrue(self.problems(self.html(link=self.LINK.replace("_-I-DXx3csw", "tRn5J1InUUw"))))

    def test_short_link_same_as_fails(self):
        h = self.html(sameAs="https://youtu.be/_-I-DXx3csw",
                      link='<a href="https://youtu.be/_-I-DXx3csw" rel="noopener">Also on YouTube</a>')
        self.assertTrue(self.problems(h))

    def test_link_needs_noopener_and_no_target(self):
        self.assertTrue(self.problems(self.html(link=f'<a href="{self.YT}">Also on YouTube</a>')))
        self.assertTrue(self.problems(self.html(link=f'<a href="{self.YT}" rel="noopener" target="_blank">Also on YouTube</a>')))

    def test_embed_url_fails(self):
        self.assertTrue(self.problems(self.html(embedUrl="https://www.youtube.com/embed/_-I-DXx3csw")))

    def test_youtube_iframe_or_thumbnail_fails(self):
        self.assertTrue(self.problems(self.html() + '<iframe src="https://www.youtube-nocookie.com/embed/x"></iframe>'))
        self.assertTrue(self.problems(self.html() + '<img src="https://i.ytimg.com/vi/x/hq.jpg">'))


class UploadDate(unittest.TestCase):
    """VideoObject.uploadDate: a datetime with a timezone, on every page (Chat, 2026-12-22)."""

    @staticmethod
    def vo(value):
        return {"@graph": [{"@type": "VideoObject", "uploadDate": value, **watch("v")}]}

    def test_datetimes_with_timezone_pass(self):
        for ok in ["2026-12-21T22:17:00Z", "2026-12-21T22:17Z", "2026-12-21T14:17:00-08:00", "2026-12-21T22:17:00.000Z"]:
            self.assertEqual(cj.upload_date_problems(self.vo(ok)), [], ok)

    def test_date_only_or_no_timezone_fails(self):
        for bad in ["2026-12-21", "2026-12-21T22:17:00", "2026-12-21 22:17:00Z", "", None]:
            self.assertEqual(len(cj.upload_date_problems(self.vo(bad))), 1, bad)

    def test_any_page_through_page_problems(self):
        # Home's demo video is not in a post: page_problems still checks it.
        got = cj.page_problems(page(self.vo("2026-12-15")), None, False, False)
        self.assertEqual(got, [f"VideoObject {cj.SITE}/videos/v/#video uploadDate '2026-12-15' is not a datetime with a timezone"])


class VideoEmbed(unittest.TestCase):
    """No embedUrl on any VideoObject; sameAs one YouTube watch URL (Search Console, 2026-12-24)."""

    @staticmethod
    def vo(**extra):
        return {"@graph": [{"@type": "VideoObject", "uploadDate": "2026-12-17T08:44:00Z", **watch("receiptwhere-demo"), **extra}]}

    def test_no_youtube_or_watch_url_passes(self):
        self.assertEqual(cj.video_embed_problems(self.vo()), [])
        self.assertEqual(cj.video_embed_problems(self.vo(sameAs="https://www.youtube.com/watch?v=tRn5J1InUUw")), [])

    def test_embed_url_fails(self):
        self.assertEqual(len(cj.video_embed_problems(self.vo(embedUrl="https://www.youtube.com/embed/tRn5J1InUUw"))), 1)

    def test_short_link_list_or_embed_as_same_as_fails(self):
        for bad in ["https://youtu.be/tRn5J1InUUw", ["https://www.youtube.com/watch?v=tRn5J1InUUw"],
                    "https://www.youtube.com/embed/tRn5J1InUUw"]:
            self.assertEqual(len(cj.video_embed_problems(self.vo(sameAs=bad))), 1, bad)

    def test_home_through_page_problems(self):
        # The case Search Console found: Home's demo, not in a post.
        got = cj.page_problems(page(self.vo(embedUrl="https://www.youtube.com/embed/tRn5J1InUUw",
                                            sameAs=["https://youtu.be/tRn5J1InUUw"])), None, False, False)
        self.assertEqual(len(got), 2, got)


def watch(slug):
    """A VideoObject's watch-page fields: @id, url and mainEntityOfPage (Matthijs, 2026-12-24)."""
    url = f"{cj.SITE}/videos/{slug}/"
    return {"@id": url + "#video", "url": url, "mainEntityOfPage": url}


class WatchPage(unittest.TestCase):
    """Every VideoObject belongs to a watch page /videos/<slug>/, and a watch page shows
    exactly that one video as its main entity (Matthijs, 2026-12-24)."""
    MP4, POSTER = "/blog/p/video.mp4", "/blog/p/poster.jpg"

    @staticmethod
    def vo(**fields):
        return {"@graph": [{"@type": "VideoObject", **watch("p"), **fields}]}

    def test_watch_fields_pass(self):
        self.assertEqual(cj.video_watch_problems(self.vo()), [])

    def test_missing_or_foreign_url_fails(self):
        self.assertEqual(len(cj.video_watch_problems({"@graph": [{"@type": "VideoObject", "@id": "u#video"}]})), 1)
        self.assertEqual(len(cj.video_watch_problems(self.vo(url=f"{cj.SITE}/blog/p/"))), 1)

    def test_id_or_main_entity_elsewhere_fails(self):
        self.assertEqual(len(cj.video_watch_problems(self.vo(**{"@id": f"{cj.SITE}/blog/p/#video"}))), 1)
        self.assertEqual(len(cj.video_watch_problems(self.vo(mainEntityOfPage=f"{cj.SITE}/blog/p/"))), 1)

    def html(self, canonical=f"{cj.SITE}/videos/p/", extra=None):
        v = {"@type": "VideoObject", **watch("p"), "name": "A post", "description": "The meta text.",
             "thumbnailUrl": cj.SITE + self.POSTER, "contentUrl": cj.SITE + self.MP4,
             "uploadDate": "2026-12-26T19:53:00Z", "duration": "PT1M38S"}
        return (page({"@graph": [v] + (extra or [])})
                + f'<link rel="canonical" href="{canonical}"><meta name="description" content="The meta text.">'
                + f'<article class="watch"><h1>A post</h1><video controls preload="none" playsinline poster="{self.POSTER}">'
                + f'<source src="{self.MP4}" type="video/mp4"></video></article>')

    def test_watch_page_passes_without_an_article(self):
        h = self.html()
        self.assertEqual(cj.video_problems(h, cj.blocks(h)), [])

    def test_watch_page_runs_video_checks(self):
        h = self.html().replace('preload="none"', 'preload="auto"')
        self.assertTrue(any("preload" in p for p in cj.page_problems(h, None, False, False)))

    def test_watch_page_of_another_video_fails(self):
        h = self.html(canonical=f"{cj.SITE}/videos/other/")
        self.assertTrue(cj.video_problems(h, cj.blocks(h)))


class ListingLastmod(unittest.TestCase):
    """Listing pages: lastmod = the newest publish date among the items listed (Chat, 2026-12-22)."""
    DATES = {"/blog/old/": "2026-12-15", "/blog/new/": "2026-12-21", "/guides/receipts/": "2026-12-20"}

    @staticmethod
    def page(*links, outside=()):
        main = "".join(f'<a href="{l}">x</a>' for l in links)
        return f'<a href="/blog/new/">nav</a>{"".join(outside)}<main>{main}<a href="/blog/tags/taxes/">t</a><a href="/blog/rss.xml">rss</a></main>'

    def test_publish_date_not_updated(self):
        html = self.page("/blog/new/", "/blog/old/")
        self.assertEqual(cj.listing_lastmod_problems("/blog/", html, "2026-12-21", self.DATES), [])
        # A post updated later moves only its own page, not the listing.
        self.assertEqual(cj.listing_lastmod_problems("/blog/", html, "2026-12-22", self.DATES),
                         ["lastmod 2026-12-22 is not the newest listed publish date 2026-12-21"])

    def test_tag_page_counts_only_its_posts(self):
        html = self.page("/blog/old/")
        self.assertEqual(cj.listing_lastmod_problems("/blog/tags/returns/", html, "2026-12-15", self.DATES), [])
        self.assertTrue(cj.listing_lastmod_problems("/blog/tags/returns/", html, "2026-12-21", self.DATES))

    def test_guides_page_counts_guides_only(self):
        html = self.page("/guides/receipts/", "/blog/new/")
        self.assertEqual(cj.listing_lastmod_problems("/guides/", html, "2026-12-20", self.DATES), [])

    def test_drafts_and_unknown_links_ignored(self):
        html = self.page("/blog/old/", "/blog/a-draft/")
        self.assertEqual(cj.listing_lastmod_problems("/blog/", html, "2026-12-15", self.DATES), [])
        self.assertEqual(cj.listing_lastmod_problems("/blog/", self.page(), "2026-12-15", self.DATES),
                         ["listing page lists no published post"])

    def test_publish_dates_from_front_matter(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "blog").mkdir()
            (root / "guides").mkdir()
            (root / "blog" / "a.md").write_text("---\ntitle: A\ndate: 2026-12-19\nupdated: 2026-12-21\n---\n", encoding="utf-8")
            (root / "blog" / "d.md").write_text("---\ntitle: D\ndate: 2026-12-22\ndraft: true\n---\n", encoding="utf-8")
            (root / "guides" / "g.mdx").write_text("---\ntitle: G\ndate: \"2026-12-20\"\n---\n", encoding="utf-8")
            (root / "guides" / "g.transcript.txt").write_text("x", encoding="utf-8")
            self.assertEqual(cj.publish_dates(root), {"/blog/a/": "2026-12-19", "/guides/g/": "2026-12-20"})

    def test_listing_paths(self):
        for p in ["/blog/", "/blog/page/2/", "/blog/tags/taxes/", "/guides/"]:
            self.assertTrue(cj.LISTING.match(p), p)
        for p in ["/blog/how-to/", "/guides/receipts/", "/blog/tags/"]:
            self.assertFalse(cj.LISTING.match(p), p)


if __name__ == "__main__":
    unittest.main()
