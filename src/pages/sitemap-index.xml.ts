// /sitemap-index.xml (Matthijs, 2027-01-01): the site's sitemaps, the pages
// (/sitemap.xml, unchanged) and the video watch pages (/sitemap-videos.xml).
import type { APIRoute } from "astro";
import { SITE } from "../lib/site";

export const SITEMAPS = ["/sitemap.xml", "/sitemap-videos.xml"];

export const GET: APIRoute = () => {
  const body = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...SITEMAPS.map((p) => `  <sitemap><loc>${SITE}${p}</loc></sitemap>`),
    `</sitemapindex>`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
