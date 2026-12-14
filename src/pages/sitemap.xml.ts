// /sitemap.xml: every public page, canonical URLs (apex, trailing slash). Draft posts
// are never listed, not even on previews. /signin/ is a redirector and is left out.
import type { APIRoute } from "astro";
import { getPosts, PAGE_SIZE, pageUrl, tagIndex } from "../lib/blog";
import { SITE } from "../lib/site";
import { PAGE_LASTMOD } from "../data/lastmod";

// The courses: only their landing pages are public; the rest is personal or gated
// (noindex). Course 2 is listed only when it is live in this build.
import { courseLive } from "../lib/course-switch.mjs";
const STATIC = ["/", "/features/", "/pricing/", "/about/", "/blog/", "/faq/", "/resources/", "/first-year-guide/",
  ...(courseLive("beyond-the-receipt") ? ["/beyond-the-receipt/"] : []), "/terms/", "/privacy/", "/delete-account/"];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const day = (d: Date) => d.toISOString().slice(0, 10);

export const GET: APIRoute = async () => {
  const posts = (await getPosts()).filter((p) => !p.data.draft);
  // lastmod: src/data/lastmod.ts for static pages (never the build date); /blog/ the
  // newest post's date; a page with no known date has none.
  const newest = posts.map((p) => p.data.updated ?? p.data.date).sort((a, b) => b.getTime() - a.getTime())[0];
  const urls: { loc: string; lastmod?: string }[] = STATIC.map((p) => ({
    loc: p,
    lastmod: p === "/blog/" ? (newest ? day(newest) : undefined) : PAGE_LASTMOD[p],
  }));
  const blogPages = Math.max(1, Math.ceil(posts.length / PAGE_SIZE));
  for (let n = 2; n <= blogPages; n++) urls.push({ loc: pageUrl(n) });
  for (const p of posts) urls.push({ loc: `/blog/${p.id}/`, lastmod: day(p.data.updated ?? p.data.date) });
  for (const [slug] of tagIndex(posts)) urls.push({ loc: `/blog/tags/${slug}/` });

  const body = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...urls.map((u) => `  <url><loc>${esc(SITE + u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`),
    `</urlset>`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
