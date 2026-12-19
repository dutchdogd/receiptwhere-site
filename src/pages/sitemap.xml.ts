// /sitemap.xml: every public page, canonical URLs (apex, trailing slash). Draft posts
// are never listed, not even on previews. /signin/ is a redirector and is left out.
// The entries and their lastmod come from src/lib/lastmod.ts, which each indexable
// page's WebPage dateModified also reads (Chat, 2026-12-18).
import type { APIRoute } from "astro";
import { SITE } from "../lib/site";
import { sitemapEntries } from "../lib/lastmod";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const GET: APIRoute = async () => {
  const urls = await sitemapEntries();
  const body = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...urls.map((u) => `  <url><loc>${esc(SITE + u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`),
    `</urlset>`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
