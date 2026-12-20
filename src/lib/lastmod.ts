// The sitemap's <lastmod> for every listed page, in one place (Chat, 2026-12-18): the
// sitemap and each indexable page's WebPage dateModified (src/layouts/Base.astro) both
// read it, so the two can never differ.
//
// Static pages: src/data/lastmod.ts (never the build date). /blog/ and its numbered
// pages: the newest post. A post: `updated`, else `date`. A tag page: its newest post.
// A guide: `updated`, else `date`; /guides/: the newest guide.
import { getPosts, PAGE_SIZE, pageUrl, tagIndex } from "./blog";
import { getGuides, guidePath, GUIDES_PATH } from "./guides";
import { PAGE_LASTMOD } from "../data/lastmod";
import { courseLive } from "./course-switch.mjs";

// The courses: only their landing pages are public; the rest is personal or gated
// (noindex). Course 2 is listed only when it is live in this build.
export const STATIC_PAGES = ["/", "/features/", "/pricing/", "/about/", "/blog/", "/faq/", "/resources/", "/courses/", "/first-year-guide/",
  ...(courseLive("beyond-the-receipt") ? ["/beyond-the-receipt/"] : []), "/press/", "/terms/", "/privacy/", "/delete-account/"];

export const day = (d: Date) => d.toISOString().slice(0, 10);

export interface SitemapEntry { loc: string; lastmod?: string }

let cached: Promise<SitemapEntry[]> | undefined;

/** Every sitemap entry, in sitemap order. Draft posts are never listed. */
export function sitemapEntries(): Promise<SitemapEntry[]> {
  cached ??= (async () => {
    const posts = (await getPosts()).filter((p) => !p.data.draft);
    const when = (p: (typeof posts)[number]) => p.data.updated ?? p.data.date;
    const newestOf = (list: typeof posts) => list.map(when).sort((a, b) => b.getTime() - a.getTime())[0];
    const newest = newestOf(posts);
    const urls: SitemapEntry[] = STATIC_PAGES.map((p) => ({
      loc: p,
      lastmod: p === "/blog/" ? (newest ? day(newest) : undefined) : PAGE_LASTMOD[p],
    }));
    const blogPages = Math.max(1, Math.ceil(posts.length / PAGE_SIZE));
    for (let n = 2; n <= blogPages; n++) {
      const page = posts.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE);
      const d = newestOf(page);
      urls.push({ loc: pageUrl(n), lastmod: d ? day(d) : undefined });
    }
    // Guides (Chat, 2026-12-20): each guide `updated`, else `date`; /guides/ the newest.
    const guides = await getGuides();
    const guideWhen = (g: (typeof guides)[number]) => g.data.updated ?? g.data.date;
    if (guides.length) {
      const newestGuide = guides.map(guideWhen).sort((a, b) => b.getTime() - a.getTime())[0];
      urls.push({ loc: GUIDES_PATH, lastmod: day(newestGuide) });
      for (const g of guides) urls.push({ loc: guidePath(g.id), lastmod: day(guideWhen(g)) });
    }
    for (const p of posts) urls.push({ loc: `/blog/${p.id}/`, lastmod: day(when(p)) });
    for (const [slug, tag] of tagIndex(posts)) {
      const d = newestOf(tag.posts);
      urls.push({ loc: `/blog/tags/${slug}/`, lastmod: d ? day(d) : undefined });
    }
    return urls;
  })();
  return cached;
}

/** The sitemap lastmod of a page path, or undefined (not listed, or no known date). */
export async function lastmodOf(path: string): Promise<string | undefined> {
  return (await sitemapEntries()).find((e) => e.loc === path)?.lastmod;
}
