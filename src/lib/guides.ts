// Guides (Chat, 2026-12-20): standalone pillar pages at /guides/<slug>/. The cover is
// the generated card at /guides/<slug>/og.png.
import { getCollection, type CollectionEntry } from "astro:content";
import { getPosts } from "./blog";

export type Guide = CollectionEntry<"guides">;

export const GUIDES_PATH = "/guides/";
export const guidePath = (slug: string) => `${GUIDES_PATH}${slug}/`;

/** Every guide, newest first. */
export async function getGuides(): Promise<Guide[]> {
  const all = await getCollection("guides");
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf() || a.id.localeCompare(b.id));
}

/** A guide's "Read more" links may only point to published posts (Chat, 2026-12-20).
    Throws with the offending links otherwise. */
export async function checkGuideLinks(guide: Guide): Promise<void> {
  const published = new Set((await getPosts()).filter((p) => !p.data.draft).map((p) => `/blog/${p.id}/`));
  const links = [...(guide.body ?? "").matchAll(/\]\((\/blog\/[^)#\s]+)\)/g)].map((m) => m[1]);
  const dead = links.filter((l) => !published.has(l));
  if (dead.length) throw new Error(`guides/${guide.id}: links to posts that are not published: ${dead.join(", ")}`);
}

/** Every post's `guide:` must name an existing guide. */
export async function checkPostGuides(): Promise<void> {
  const ids = new Set((await getGuides()).map((g) => g.id));
  for (const p of await getPosts()) {
    if (p.data.guide && !ids.has(p.data.guide)) throw new Error(`blog/${p.id}: guide "${p.data.guide}" does not exist`);
    if (p.data.alsoGuide && !ids.has(p.data.alsoGuide)) throw new Error(`blog/${p.id}: alsoGuide "${p.data.alsoGuide}" does not exist`);
  }
}
