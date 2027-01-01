// The /videos/ section (Matthijs, 2026-12-24): one watch page per video, generated from
// the `video` front matter of posts and guides plus the Home demo, so a new video gets
// its page with no extra step. Each video has one VideoObject (src/lib/video.ts), on its
// watch page only (Matthijs, 2027-01-01; articles and Home link to the watch page):
// @id, url and mainEntityOfPage are the watch page. /sitemap-videos.xml lists every
// watch page with the same values. Self-hosted players only: no embedUrl, nothing from
// another origin.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getPosts } from "./blog";
import { getGuides, guidePath } from "./guides";
import { DEMO, demoVideo } from "./site";
import { TITLE_MAX } from "./title";
import { videoObject } from "./video";

export const VIDEOS_PATH = "/videos/";
export const watchPath = (slug: string) => `${VIDEOS_PATH}${slug}/`;
/** A guide's watch page slug: "<guide id>-guide", apart from the post slugs. */
export const guideVideoSlug = (id: string) => `${id}-guide`;
/** A guide's vertical short: "<guide id>-guide-short" (Matthijs, 2026-12-27). */
export const guideShortSlug = (id: string) => `${id}-guide-short`;
/** A post's vertical short: "<post id>-short" (Matthijs, 2026-12-28). */
export const postShortSlug = (id: string) => `${id}-short`;
export const DEMO_SLUG = "receiptwhere-demo";

export interface WatchVideo {
  slug: string;
  /** The VideoObject name: the article's title, or the demo's name. */
  title: string;
  /** The watch page's title tag before the site suffix (Matthijs, 2027-01-01):
      the video's own seoTitle as written if it has one; else "<article's seoTitle>
      (video)" when the article has one and that fits in 60 characters; else
      "<title> (video)". */
  tagTitle: string;
  /** The VideoObject description: the article's meta description, or the demo's. */
  description: string;
  poster: string;
  mp4: string;
  duration: string;
  uploadDate: string;
  youtube?: string | null;
  /** A vertical short (9:16): the guide's or post's `short`, on its watch page only. */
  short?: boolean;
  /** Where the video also plays: the article (or guide) it belongs to, or Home. */
  from: { kind: "blog" | "guides"; id: string; path: string; title: string } | { kind: "demo"; path: "/"; title: string };
}

const tag = (title: string, seoTitle?: string, own?: string) =>
  own ?? (seoTitle && `${seoTitle} (video)`.length <= TITLE_MAX ? `${seoTitle} (video)` : `${title} (video)`);

/** Every video, newest uploadDate first. Draft posts are left out. */
export async function getVideos(): Promise<WatchVideo[]> {
  const out: WatchVideo[] = [];
  for (const p of (await getPosts()).filter((p) => !p.data.draft && p.data.video)) {
    const v = p.data.video!;
    out.push({ slug: p.id, title: p.data.title, tagTitle: tag(p.data.title, p.data.seoTitle, v.seoTitle), description: p.data.description, poster: v.poster, mp4: v.mp4,
      duration: v.duration, uploadDate: v.uploadDate, youtube: v.youtube,
      from: { kind: "blog", id: p.id, path: `/blog/${p.id}/`, title: p.data.title } });
  }
  for (const g of (await getGuides()).filter((g) => g.data.video)) {
    const v = g.data.video!;
    out.push({ slug: guideVideoSlug(g.id), title: g.data.title, tagTitle: tag(g.data.title, g.data.seoTitle, v.seoTitle), description: g.data.description, poster: v.poster, mp4: v.mp4,
      duration: v.duration, uploadDate: v.uploadDate, youtube: v.youtube,
      from: { kind: "guides", id: g.id, path: guidePath(g.id), title: g.data.title } });
  }
  for (const p of (await getPosts()).filter((p) => !p.data.draft && p.data.short)) {
    const s = p.data.short!;
    out.push({ slug: postShortSlug(p.id), title: s.title, tagTitle: tag(s.title, undefined, s.seoTitle), description: s.description, poster: s.poster, mp4: s.mp4,
      duration: s.duration, uploadDate: s.uploadDate, youtube: s.youtube, short: true,
      from: { kind: "blog", id: p.id, path: `/blog/${p.id}/`, title: p.data.title } });
  }
  for (const g of (await getGuides()).filter((g) => g.data.short)) {
    const s = g.data.short!;
    out.push({ slug: guideShortSlug(g.id), title: s.title, tagTitle: tag(s.title, undefined, s.seoTitle), description: s.description, poster: s.poster, mp4: s.mp4,
      duration: s.duration, uploadDate: s.uploadDate, youtube: s.youtube, short: true,
      from: { kind: "guides", id: g.id, path: guidePath(g.id), title: g.data.title } });
  }
  // The demo only when its files are in public/, as on Home.
  if (hasDemo()) out.push({ slug: DEMO_SLUG, title: demoVideo.name, tagTitle: tag(demoVideo.name), description: demoVideo.description, poster: DEMO.poster, mp4: DEMO.mp4,
    duration: demoVideo.duration, uploadDate: demoVideo.uploadDate, youtube: DEMO.youtube,
    from: { kind: "demo", path: "/", title: "ReceiptWhere home page" } });
  const slugs = out.map((v) => v.slug);
  const dup = slugs.find((s, i) => slugs.indexOf(s) !== i);
  if (dup) throw new Error(`/videos/: two videos with the slug "${dup}"`);
  return out.sort((a, b) => b.uploadDate.localeCompare(a.uploadDate) || a.slug.localeCompare(b.slug));
}

/** A watch page's one VideoObject: the demo's node, or one built from the video's front
    matter. The watch page's JSON-LD and the video sitemap both use it, so they match. */
export const watchVideoObject = (v: WatchVideo) =>
  v.from.kind === "demo"
    ? demoVideo
    : videoObject(v.slug, v.title, v.description, { mp4: v.mp4, poster: v.poster, duration: v.duration, uploadDate: v.uploadDate, youtube: v.youtube ?? undefined })!;

/** "PT1M38S" -> 98. */
export function seconds(iso: string): number {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) throw new Error(`not an ISO 8601 duration: ${iso}`);
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** The demo's three files are in public/ (the same test as Home's). */
export const hasDemo = () => [DEMO.mp4, DEMO.captions, DEMO.poster].every((p) => existsSync(join(process.cwd(), "public", p)));

/** The demo's transcript: the caption cues of its WebVTT file, in order, as one
    paragraph per sentence group (cues joined until one ends a sentence). */
export function demoTranscript(): string[] {
  const vtt = readFileSync(join(process.cwd(), "public", DEMO.captions), "utf8").replace(/\r\n/g, "\n");
  const cues = vtt.split(/\n\s*\n/).slice(1)
    .map((block) => block.split("\n").filter((l) => l.trim() && !/^\d+$/.test(l.trim()) && !l.includes("-->")).join(" ").trim())
    .filter(Boolean);
  const paras: string[] = [];
  let cur = "";
  for (const c of cues) {
    cur = cur ? `${cur} ${c}` : c;
    if (/[.?!]["”’]?$/.test(cur)) { paras.push(cur); cur = ""; }
  }
  if (cur) paras.push(cur);
  return paras;
}

/** "PT1M38S" -> "1:38". */
export function clock(iso: string): string {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return iso;
  const [h, min, s] = [Number(m[1] ?? 0), Number(m[2] ?? 0), Number(m[3] ?? 0)];
  const mm = h * 60 + min;
  return `${mm}:${String(s).padStart(2, "0")}`;
}
