// A guide's or blog post's video (Chat, 2026-12-20 and 21) in the JSON-LD: a
// VideoObject the page's Article or BlogPosting points to by @id. Name and description
// are the page's own (title, meta description); the files, uploadDate and duration come
// from the `video` front matter; sameAs is the YouTube copy, when there is one.
import { ORG_ID, SITE } from "./site";

// uploadDate: a UTC datetime string, checked by the content schema (src/content.config.ts).
type Video = { mp4: string; poster: string; duration: string; uploadDate: string; youtube?: string };

export function videoObject(url: string, title: string, description: string, v: Video | undefined) {
  if (!v) return undefined;
  return {
    "@type": "VideoObject",
    "@id": `${url}#video`,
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
