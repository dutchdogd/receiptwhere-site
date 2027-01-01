// /sitemap-videos.xml (Matthijs, 2027-01-01): the /videos/ watch pages only, one
// <video:video> each, with the values of that page's VideoObject (watchVideoObject):
// title = name, description, thumbnail_loc = thumbnailUrl (the poster), content_loc =
// contentUrl (the MP4), duration in seconds, publication_date = uploadDate. Posts,
// guides and Home are not in it: their players link to the watch page. Listed in
// /sitemap-index.xml; tools/check_video_sitemap.py checks it against the built pages.
import type { APIRoute } from "astro";
import { getVideos, seconds, watchVideoObject } from "../lib/videos";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export const GET: APIRoute = async () => {
  const entries = (await getVideos()).map((v) => {
    const o = watchVideoObject(v);
    return [
      `  <url>`,
      `    <loc>${esc(o.url)}</loc>`,
      `    <video:video>`,
      `      <video:thumbnail_loc>${esc(o.thumbnailUrl)}</video:thumbnail_loc>`,
      `      <video:title>${esc(o.name)}</video:title>`,
      `      <video:description>${esc(o.description)}</video:description>`,
      `      <video:content_loc>${esc(o.contentUrl)}</video:content_loc>`,
      `      <video:duration>${seconds(o.duration)}</video:duration>`,
      `      <video:publication_date>${esc(o.uploadDate)}</video:publication_date>`,
      `    </video:video>`,
      `  </url>`,
    ].join("\n");
  });
  const body = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">`,
    ...entries,
    `</urlset>`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
};
