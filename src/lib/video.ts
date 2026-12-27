// A guide's or blog post's video (Chat, 2026-12-20 and 21) in the JSON-LD: a
// VideoObject the page's Article or BlogPosting points to by @id. Name and description
// are the page's own (title, meta description); the files, uploadDate and duration come
// from the `video` front matter; sameAs is the YouTube copy, when there is one.
import { ORG_ID, SITE } from "./site";

// uploadDate: a UTC datetime string, checked by the content schema (src/content.config.ts).
type Video = { mp4: string; poster: string; duration: string; uploadDate: string; youtube?: string };

/** The absolute URL of a video's watch page (src/lib/videos.ts, src/pages/videos/). */
export const watchUrl = (slug: string) => `${SITE}/videos/${slug}/`;

// One node per video (Matthijs, 2026-12-24): the same VideoObject on the article and on
// its watch page, identified by and pointing to the watch page (@id, url,
// mainEntityOfPage). watchSlug: the post id, or "<guide id>-guide".
export function videoObject(watchSlug: string, title: string, description: string, v: Video | undefined) {
  if (!v) return undefined;
  const watch = watchUrl(watchSlug);
  return {
    "@type": "VideoObject",
    "@id": `${watch}#video`,
    url: watch,
    mainEntityOfPage: watch,
    name: title,
    description,
    thumbnailUrl: `${SITE}${v.poster}`,
    contentUrl: `${SITE}${v.mp4}`,
    uploadDate: v.uploadDate,
    duration: v.duration,
    inLanguage: "en-US",
    publisher: { "@id": ORG_ID },
    // The YouTube copy (Chat, 2026-12-21): sameAs only. contentUrl stays our MP4; no embedUrl.
    ...(v.youtube ? { sameAs: v.youtube } : {}),
  };
}

/** The words of an .md/.mdx body, without the MDX import lines and <ArticleVideo />:
    for the reading time and wordCount. */
export function proseOnly(body: string | undefined): string {
  return (body ?? "").split("\n").filter((l) => !/^(import\s|<ArticleVideo\b)/.test(l.trim())).join("\n");
}
