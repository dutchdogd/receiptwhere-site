// The site's feed (Chat, 2026-12-22): blog posts and guides together, the latest 20,
// newest first. pubDate is each item's original publish date; updates are the
// sitemap's job (lastmod). tools/check_feed.py checks the built feed.
import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { getPosts } from "../../lib/blog";
import { getGuides, guidePath } from "../../lib/guides";

const FEED_ITEMS = 20;

export async function GET(context: APIContext) {
  const posts = (await getPosts()).map((p) => ({
    title: p.data.title,
    description: p.data.description,
    pubDate: p.data.date,
    link: `/blog/${p.id}/`,
    categories: p.data.tags,
    author: `receipt@receiptwhere.com (${p.data.author})`,
  }));
  const guides = (await getGuides()).map((g) => ({
    title: g.data.title,
    description: g.data.description,
    pubDate: g.data.date,
    link: guidePath(g.id),
    categories: ["Guide"],
    author: `receipt@receiptwhere.com (${g.data.author})`,
  }));
  const items = [...posts, ...guides]
    .sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf() || a.link.localeCompare(b.link))
    .slice(0, FEED_ITEMS);
  return rss({
    title: "ReceiptWhere: articles and guides",
    description: "Articles and guides from ReceiptWhere on keeping receipts and business records.",
    site: new URL("/blog/", context.site!).toString(),
    trailingSlash: true,
    items,
    customData: "<language>en-us</language>",
  });
}
