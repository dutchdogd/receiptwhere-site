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
  "/": "2026-12-26", // positioning: meta description, Allocate renamed ReceiptWhere Tax-Ready; set to the day it merges
  "/features/": "2026-12-26", // Allocate renamed ReceiptWhere Tax-Ready; set to the day it merges
  "/pricing/": "2026-12-27", // "Coming with Match: new plans" and "What's coming"; set to the day it merges
  "/about/": "2026-12-23", // the founder story "Why I built ReceiptWhere"; set to the day it merges
  "/faq/": "2026-12-27", // "How much does it cost?": new plans come with Match; set to the day it merges
  "/resources/": "2026-12-20", // "Guides" as the first group; set to the day it merges
  "/courses/": PROGRAM_DAY, // the program hub (new)
  "/first-year-guide/": PROGRAM_DAY, // "Smart Business Records Program › Course 1"
  "/beyond-the-receipt/": PROGRAM_DAY, // "Smart Business Records Program › Course 2"
  "/press/": "2026-12-26", // product row "a tax recordkeeping app"; set to the day it merges
  "/terms/": "2026-12-08", // published with the website move; effective December 15
  "/delete-account/": "2026-12-08", // published with the website move, like /terms/ (content unchanged since 82425d9; Chat, 2026-12-22)
  "/privacy/": "2026-12-22", // section 9: certificate email, anonymous totals, Mailgun copies; effective the deploy day
};
