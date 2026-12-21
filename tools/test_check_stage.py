"""Tests for check_stage.next_course_problems: Course 1's "Next: Beyond the Receipt"
(Chat, 2026-12-21). Run: python -m unittest discover -s tools -p "test_*.py"."""
import unittest

import check_stage as cs

LINK = '<p class="course-back"><a href="/beyond-the-receipt/">Next: Beyond the Receipt</a></p>'


def dashboard(inside: str = LINK, outside: str = "") -> str:
    return ('<div class="course-continue"><div class="course-done" data-continue="done" hidden>'
            '<p>You\'ve completed every module.</p>'
            '<a class="btn btn-amber" href="/first-year-guide/learn/certificate/" data-done-cert>Get your certificate</a>'
            f'{inside}</div></div>{outside}<ol class="course-list"></ol>')


class NextCourse(unittest.TestCase):
    def test_on_with_link_in_block_passes(self):
        self.assertEqual(cs.next_course_problems(dashboard(), True), [])

    def test_on_without_link_fails(self):
        self.assertTrue(cs.next_course_problems(dashboard(inside=""), True))

    def test_on_link_outside_block_fails(self):
        self.assertTrue(cs.next_course_problems(dashboard(inside="", outside=LINK), True))

    def test_on_wrong_target_fails(self):
        bad = LINK.replace("/beyond-the-receipt/", "/courses/")
        self.assertTrue(cs.next_course_problems(dashboard(inside=bad), True))

    def test_on_two_links_fail(self):
        self.assertTrue(cs.next_course_problems(dashboard(inside=LINK + LINK), True))

    def test_on_without_done_block_fails(self):
        self.assertTrue(cs.next_course_problems("<main>" + LINK + "</main>", True))

    def test_off_without_line_passes(self):
        self.assertEqual(cs.next_course_problems(dashboard(inside=""), False), [])

    def test_off_with_line_fails(self):
        self.assertTrue(cs.next_course_problems(dashboard(), False))

    def test_off_with_other_link_to_course2_fails(self):
        other = '<a href="/beyond-the-receipt/">The next course</a>'
        self.assertTrue(cs.next_course_problems(dashboard(inside=other), False))


if __name__ == "__main__":
    unittest.main()
