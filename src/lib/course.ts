// The First-Year Business Records Guide: content access for the course pages.
// The supplied Markdown is rendered as written; this file only orders it and splits a
// module's rendered HTML at its "## " headings into the parts the page lays out.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getCollection, type CollectionEntry } from "astro:content";

export const COURSE_BASE = "/first-year-guide";
export type CourseModule = CollectionEntry<"courseModules">;

export async function getGuide(): Promise<CollectionEntry<"courseGuide">> {
  const [guide, ...extra] = await getCollection("courseGuide");
  if (!guide || extra.length) throw new Error("src/content/course/: expected exactly one index.md");
  return guide;
}

/** The modules in order. The numbers must run 1..N with N = index.md's `modules`. */
export async function getModules(): Promise<CourseModule[]> {
  const guide = await getGuide();
  const modules = (await getCollection("courseModules")).sort((a, b) => a.data.module - b.data.module);
  modules.forEach((m, i) => {
    if (m.data.module !== i + 1) throw new Error(`course: module numbers must run 1..${modules.length}; found ${m.data.module} at ${i + 1}`);
    if (m.id !== `module-${m.data.module}`) throw new Error(`course: ${m.id}.md says module ${m.data.module}`);
    if (m.data.video !== `/course/module-${m.data.module}.mp4`) throw new Error(`course: ${m.id}.md video must be /course/module-${m.data.module}.mp4`);
  });
  if (modules.length !== guide.data.modules) {
    throw new Error(`course: index.md says ${guide.data.modules} modules; found ${modules.length}`);
  }
  return modules;
}

export const moduleSlug = (n: number) => `module-${n}`;
export const moduleUrl = (n: number) => `${COURSE_BASE}/learn/${moduleSlug(n)}/`;

/** True when the module's MP4 is in public/ (modules without one show "Video coming soon"). */
export function hasVideo(m: CourseModule): boolean {
  return existsSync(join(process.cwd(), "public", m.data.video));
}

export type PartKind = "goal" | "article" | "example" | "today" | "helps" | "sources";
export interface Part { kind: PartKind; heading: string; html: string }
export type ModuleParts = Partial<Record<PartKind, Part>>;

const decode = (s: string) =>
  s.replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .trim();

/** Split a module's rendered HTML into its sections. Every module needs a learning
    goal, the article (its heading = article_title), a practical example, "Do this
    today" and "How ReceiptWhere helps"; "Sources" is optional. Any other "## "
    heading fails the build, so a content change is seen, not silently mis-laid. */
export function moduleParts(m: CourseModule): ModuleParts {
  const html = m.rendered?.html;
  if (!html) throw new Error(`course: ${m.id}.md has no rendered HTML`);
  const chunks = html.split(/(?=<h2[\s>])/);
  if (chunks[0].trim() && !chunks[0].trim().startsWith("<h2")) {
    throw new Error(`course: ${m.id}.md has text before its first "## " heading`);
  }
  const parts: ModuleParts = {};
  for (const chunk of chunks) {
    const h = chunk.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/);
    if (!h) continue;
    const headingHtml = h[1];
    const text = decode(headingHtml);
    const body = chunk.slice(h[0].length).trim();
    let kind: PartKind;
    if (text === "Learning goal") kind = "goal";
    else if (text === m.data.article_title) kind = "article";
    else if (text.startsWith("Practical example")) kind = "example";
    else if (text === "Do this today") kind = "today";
    else if (text === "How ReceiptWhere helps") kind = "helps";
    else if (text === "Sources") kind = "sources";
    else throw new Error(`course: ${m.id}.md has an unexpected section "## ${text}"`);
    if (parts[kind]) throw new Error(`course: ${m.id}.md has two "${kind}" sections`);
    parts[kind] = { kind, heading: headingHtml, html: body };
  }
  for (const need of ["goal", "article", "example", "today", "helps"] as const) {
    if (!parts[need]) throw new Error(`course: ${m.id}.md is missing its "${need}" section`);
  }
  return parts;
}
