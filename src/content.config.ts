import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// The generated cover (src/lib/og.ts), for blog posts and guides.
const coverCard = z
  .object({
    accent: z.string().min(1).optional(),
    motif: z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("timeline"), labels: z.array(z.string().min(1).max(16)).min(2).max(6) }).strict(),
        // An envelope with a folded letter (Chat, 2026-12-22): the audit series.
        z.object({ kind: z.literal("letter") }).strict(),
        // A store receipt with a torn edge (Chat, 2026-12-24).
        z.object({ kind: z.literal("receipt") }).strict(),
      ])
      .optional(),
  })
  .strict();

// A guide's or post's video (Chat, 2026-12-20 and 21): self-hosted under
// public/<guides|blog>/<slug>/, shown where the .mdx places <ArticleVideo />, with the
// transcript from src/content/<collection>/<slug>.transcript.txt, and a VideoObject in
// the JSON-LD that the Article or BlogPosting points to.
const articleVideo = (dir: "guides" | "blog") => {
  const file = (ext: string) => new RegExp(`^/${dir}/[a-z0-9-]+/[a-z0-9-]+\\.${ext}$`);
  return z
    .object({
      mp4: z.string().regex(file("mp4")),
      poster: z.string().regex(file("jpg")),
      caption: z.string().min(1),
      duration: z.string().regex(/^PT(\d+H)?(\d+M)?(\d+S)?$/),
      // A UTC datetime, in quotes (Chat, 2026-12-22; Search Console needs a timezone):
      // the merge time of the video's deploy to the minute, e.g. "2026-12-21T22:17:00Z".
      // Unquoted, YAML turns it into a date object and the build stops here.
      uploadDate: z
        .string({ invalid_type_error: 'video.uploadDate: write it in quotes, e.g. "2026-12-21T22:17:00Z"' })
        .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/, 'video.uploadDate: a UTC datetime like "2026-12-21T22:17:00Z"'),
      // The YouTube copy (Chat, 2026-12-21): the watch URL. The VideoObject's sameAs and
      // a plain "Also on YouTube" link; nothing is embedded or loaded from YouTube.
      youtube: z.string().regex(/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/).optional(),
      // Optional title tag and og:title of the video's watch page, as written, at most 60
      // characters (Matthijs, 2027-01-01); the watch page's heading and the VideoObject
      // name keep the title. Site suffix only when it fits in 60 (src/lib/title.ts).
      seoTitle: z.string().min(1).max(60).optional(),
    })
    .strict()
    .optional();
};

// A vertical short (9:16) of a guide or post (Matthijs, 2026-12-27 and 28): only on its
// own watch page (/videos/<guide id>-guide-short/ or /videos/<post id>-short/), with its
// own title and description (the watch page's <h1> and meta description) and the
// transcript from src/content/<collection>/<slug>.short.transcript.txt. Same fields and
// rules as `video`.
const articleShort = (dir: "guides" | "blog") =>
  articleVideo(dir).unwrap()
    .extend({ title: z.string().min(1).max(110), description: z.string().min(1).max(160) })
    .strict()
    .optional();

// Guides (Chat, 2026-12-20): standalone pillar pages at /guides/<slug>/, from
// src/content/guides/<slug>.md, wording as approved. Each has a generated cover.
const guides = defineCollection({
  loader: glob({ pattern: "*.{md,mdx}", base: "./src/content/guides" }),
  schema: z
    .object({
      title: z.string().min(1).max(110),
      // Optional title tag and og:title in place of the title, at most 60 characters
      // (Matthijs, 2026-12-30); the H1 stays the title. The site suffix is added only
      // when it fits in 60 (src/lib/title.ts, 2027-01-01). The guide video's watch page
      // uses "<seoTitle> (video)" when that fits in 60.
      seoTitle: z.string().min(1).max(60).optional(),
      // Optional text of the standard line in each post back to the guide: "This
      // article is part of <linkText>." (Matthijs, 2026-12-30). Without it: the title.
      linkText: z.string().min(1).optional(),
      description: z.string().min(1).max(200),
      date: z.coerce.date(),
      // Set whenever a "Read more" link (or other content) is added: dateModified.
      updated: z.coerce.date().optional(),
      author: z.string().default("Matthijs van Leeuwen"),
      coverCard,
      video: articleVideo("guides"),
      // The guide's vertical short: see articleShort above.
      short: articleShort("guides"),
    })
    .strict()
    .refine((d) => !d.coverCard.accent || d.title.includes(d.coverCard.accent), {
      message: "coverCard.accent must be words from the title, as written",
      path: ["coverCard", "accent"],
    }),
});

// Blog posts: src/content/blog/<slug>.md or .mdx. The file name is the URL slug.
// Cover images live in src/content/blog/images/, named after the post's slug
// (e.g. images/<slug>.jpg); see docs/blog-authoring.md.

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: ({ image }) =>
    z
      .object({
        title: z.string().min(1).max(110),
        // Optional title tag and og:title in place of the title, at most 60 characters
        // (Matthijs, 2027-01-01); the H1, lists and structured data keep the title. The
        // site suffix is added only when it fits in 60 (src/lib/title.ts). The video's
        // watch page uses "<seoTitle> (video)" when that fits in 60.
        seoTitle: z.string().min(1).max(60).optional(),
        description: z.string().min(1).max(200),
        date: z.coerce.date(),
        updated: z.coerce.date().optional(),
        author: z.string().default("Matthijs van Leeuwen"),
        tags: z.array(z.string().min(1)).default([]),
        // Cover image: shown on the post and in blog lists, and used for the social
        // card and the structured data. Required for every published post.
        // Minimum width (1200 px) is enforced in coverCrops() (src/lib/blog.ts), where
        // the image's size is known; the schema only sees the path.
        cover: image().optional(),
        // What the cover shows, for screen readers and search engines.
        coverAlt: z.string().min(1).max(200).optional(),
        // The post's body already opens with the same picture (its Markdown image line):
        // the post page then shows it once, from the body. Lists, the social card and
        // the structured data still use the cover.
        coverInBody: z.boolean().default(false),
        // The generated cover (Chat, 2026-12-20), in place of a cover image: a
        // 1200x630 navy card with the title in white, rendered at build time
        // (src/lib/og.ts) and used on the post, in lists and as the social card.
        // accent: words of the title shown in amber. motif: an optional simple
        // drawing under the title, e.g. { kind: timeline, labels: [...] }.
        coverCard: coverCard.optional(),
        // The guide this post belongs to (Chat, 2026-12-20): the slug of a page in
        // src/content/guides/, e.g. "receipts". The post then links back to it.
        guide: z.string().min(1).optional(),
        // A second guide the post belongs to (Matthijs, 2026-12-27): the slug of a guide.
        // The post then also shows "Part of the guide: <the guide's title before the colon>".
        alsoGuide: z.string().min(1).optional(),
        // The standard program closing line under the post. false when the post ends
        // with its own program section, so the link isn't shown twice.
        programLine: z.boolean().default(true),
        // A HowTo in the structured data, from the post's "## Step N: …" sections
        // (src/lib/post-faq.ts). Opt-in, per post.
        howTo: z.boolean().default(false),
        // A video in the post (Chat, 2026-12-21), as for guides: see articleVideo above.
        video: articleVideo("blog"),
        // The post's vertical short: see articleShort above.
        short: articleShort("blog"),
        // Drafts are built only for previews (SITE_DRAFTS=1), never for production.
        draft: z.boolean().default(false),
      })
      .refine((d) => d.draft || d.cover !== undefined || d.coverCard !== undefined, {
        message: "a published post needs a cover image (cover: ./images/<slug>.jpg) or a generated cover (coverCard: {})",
        path: ["cover"],
      })
      .refine((d) => !(d.cover && d.coverCard), {
        message: "a post has either a cover image or coverCard, not both",
        path: ["coverCard"],
      })
      .refine((d) => !d.coverCard?.accent || d.title.includes(d.coverCard.accent), {
        message: "coverCard.accent must be words from the title, as written",
        path: ["coverCard", "accent"],
      })
      .refine((d) => d.cover === undefined || d.coverAlt !== undefined, {
        message: "a post with a cover needs coverAlt: a short description of the image",
        path: ["coverAlt"],
      }),
});

// The First-Year Business Records Guide: src/content/course/ holds index.md (landing
// copy) and module-1.md ... module-8.md, as supplied (Matthijs, 2026-11-30). The
// wording is not edited here; the schemas are strict so a changed or missing field
// fails the build instead of rendering wrongly.
const courseGuide = defineCollection({
  loader: glob({ pattern: "index.md", base: "./src/content/course" }),
  schema: z
    .object({
      title: z.string().min(1),
      tagline: z.string().min(1),
      minutes_per_module: z.number().int().positive(),
      modules: z.number().int().positive(),
      certificate: z.string().min(1),
      disclaimer: z.string().min(1),
    })
    .strict(),
});

const courseModules = defineCollection({
  loader: glob({ pattern: "module-*.md", base: "./src/content/course" }),
  schema: z
    .object({
      module: z.number().int().min(1),
      title: z.string().min(1),
      summary: z.string().min(1),
      article_title: z.string().min(1),
      // Self-hosted MP4 under public/course/; a missing file renders "Video coming soon".
      video: z.string().regex(/^\/course\/module-\d+\.mp4$/),
      video_seconds: z.number().int().positive(),
    })
    .strict(),
});

// Beyond the Receipt (Course 2): src/content/beyond-the-receipt/, as supplied by Chat
// (2026-12-02) with Chat's edits. Modules have video: "" until supplied; the final
// project (module 9, kind "project") and its answer key (kind "answers") have their own
// shapes. Registry: course-edge/courses.js.
const btrGuide = defineCollection({
  loader: glob({ pattern: "index.md", base: "./src/content/beyond-the-receipt" }),
  schema: z
    .object({
      title: z.string().min(1),
      subtitle: z.string().min(1),
      program: z.string().min(1),
      tagline: z.string().min(1),
      minutes_total: z.number().int().positive(),
      modules: z.number().int().positive(),
      final_project: z.literal(true),
      previous_course: z.literal("first-year-guide"),
      certificate: z.string().min(1),
      disclaimer: z.string().min(1),
    })
    .strict(),
});

const btrModules = defineCollection({
  loader: glob({ pattern: "module-*.md", base: "./src/content/beyond-the-receipt" }),
  schema: z
    .object({
      module: z.number().int().min(1),
      title: z.string().min(1),
      summary: z.string().min(1),
      article_title: z.string().min(1),
      video: z.union([z.literal(""), z.string().regex(/^\/course\/beyond-the-receipt\/module-\d+\.mp4$/)]),
      video_seconds: z.number().int().nonnegative(),
    })
    .strict(),
});

const btrProject = defineCollection({
  loader: glob({ pattern: "final-project*.md", base: "./src/content/beyond-the-receipt" }),
  schema: z.discriminatedUnion("kind", [
    z
      .object({
        kind: z.literal("project"),
        module: z.number().int().min(1),
        title: z.string().min(1),
        summary: z.string().min(1),
        article_title: z.string().min(1),
        video: z.literal(""),
        video_seconds: z.number().int().nonnegative(),
      })
      .strict(),
    z
      .object({
        kind: z.literal("answers"),
        module: z.number().int().min(1),
        title: z.string().min(1),
        shown_after: z.string().min(1),
      })
      .strict(),
  ]),
});

export const collections = { blog, guides, courseGuide, courseModules, btrGuide, btrModules, btrProject };
