// Sitemap <lastmod> for the static pages (Chat, 2026-12-13): the date the page's
// content last changed in public. Not the build date, and not from git: the site is
// built in GitHub Actions from a shallow clone (actions/checkout, fetch-depth 1), so
// every file would show the same commit date.
//
// Change a page's visible content? Update its date here in the same commit. A page
// with no entry is listed without <lastmod>. Blog posts take theirs from frontmatter
// (`updated`, else `date`); /blog/ takes the newest post's.
export const PAGE_LASTMOD: Record<string, string> = {
  "/": "2026-12-15",
  "/features/": "2026-12-15",
  "/pricing/": "2026-12-15",
  "/about/": "2026-12-15",
  "/first-year-guide/": "2026-12-15",
  "/terms/": "2026-12-08", // published with the website move; effective December 15
  "/privacy/": "2026-12-08",
};
