// Sitemap <lastmod> for the static pages (Chat, 2026-12-13): the date the page's
// content last changed in public. Not the build date, and not from git: the site is
// built in GitHub Actions from a shallow clone (actions/checkout, fetch-depth 1), so
// every file would show the same commit date.
//
// Change a page's visible content? Update its date here in the same commit. A page
// with no entry is listed without <lastmod>. Blog posts take theirs from frontmatter
// (`updated`, else `date`); /blog/ takes the newest post's.
export const PAGE_LASTMOD: Record<string, string> = {
  "/": "2026-12-14", // the launch flip (Mon 14 Dec), with the Google Play link
  "/features/": "2026-12-14",
  "/pricing/": "2026-12-16", // the FAQ links and the cancel answer (site-aeo merge, Wed 16 Dec)
  "/about/": "2026-12-14",
  "/faq/": "2026-12-15", // published Tue 15 Dec
  "/resources/": "2026-12-15", // published Tue 15 Dec; links checked December 2026
  "/first-year-guide/": "2026-12-14",
  "/terms/": "2026-12-08", // published with the website move; effective December 15
  "/privacy/": "2026-12-08",
};
