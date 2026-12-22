// Sitemap <lastmod> for the static pages (Chat, 2026-12-13): the date the page's
// content last changed in public. Not the build date, and not from git: the site is
// built in GitHub Actions from a shallow clone (actions/checkout, fetch-depth 1), so
// every file would show the same commit date.
//
// Change a page's visible content? Update its date here in the same commit. A page
// with no entry is listed without <lastmod>. Blog posts take theirs from frontmatter
// (`updated`, else `date`); /blog/ takes the newest post's publish date.

/** The day the Smart Business Records Program pages go public (branch courses-hub,
    after the Course 2 go-live). Set it to the merge day; the blog post's `updated`
    front matter carries the same date. */
export const PROGRAM_DAY = "2026-12-19";

export const PAGE_LASTMOD: Record<string, string> = {
  "/": "2026-12-20", // AEO intro, description and note; set to the day it merges
  "/features/": "2026-12-14",
  "/pricing/": "2026-12-20", // the app node with its plans (aeo-app-schema); set to the day it merges
  "/about/": PROGRAM_DAY, // the program sentence under "Who's behind ReceiptWhere"
  "/faq/": PROGRAM_DAY, // "Do you offer free courses?"
  "/resources/": "2026-12-20", // "Guides" as the first group; set to the day it merges
  "/courses/": PROGRAM_DAY, // the program hub (new)
  "/first-year-guide/": PROGRAM_DAY, // "Smart Business Records Program › Course 1"
  "/beyond-the-receipt/": PROGRAM_DAY, // "Smart Business Records Program › Course 2"
  "/press/": "2026-12-19", // the press page (new); set to the day it merges
  "/terms/": "2026-12-08", // published with the website move; effective December 15
  "/delete-account/": "2026-11-07", // created in 82425d9; later commits moved it byte for byte and dropped the Google Fonts links (no content change)
  "/privacy/": "2026-12-22", // section 9: certificate email, anonymous totals, Mailgun copies; effective the deploy day
};
