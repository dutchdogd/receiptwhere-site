import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// Blog posts: src/content/blog/<slug>.md or .mdx. The file name is the URL slug.
// Cover images live in src/content/blog/images/, named after the post's slug
// (e.g. images/<slug>.jpg); see docs/blog-authoring.md.

const blog = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/blog" }),
  schema: ({ image }) =>
    z
      .object({
        title: z.string().min(1).max(110),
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
        // Drafts are built only for previews (SITE_DRAFTS=1), never for production.
        draft: z.boolean().default(false),
      })
      .refine((d) => d.draft || d.cover !== undefined, {
        message: "a published post needs a cover image (cover: ./images/<slug>.jpg)",
        path: ["cover"],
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

export const collections = { blog, courseGuide, courseModules };
