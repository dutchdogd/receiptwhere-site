// The courses: content access for the course pages. Structure comes from the registry
// (course-edge/courses.js); copy comes from each course's Markdown, rendered as written.
// This file orders it and splits a module's rendered HTML at its "## " headings into the
// parts the page lays out. Every function defaults to Course 1, whose behaviour is
// unchanged.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getCollection } from "astro:content";
import { COURSES, itemSlug } from "../../course-edge/courses.js";

export type CourseSlug = keyof typeof COURSES;
export const C1: CourseSlug = "first-year-guide";
export const C2: CourseSlug = "beyond-the-receipt";
export const COURSE_BASE = COURSES[C1].base;

export const course = (slug: CourseSlug = C1) => COURSES[slug];

// Entries of any course collection have this shape (Astro's generated types differ per
// collection; the schemas in src/content.config.ts are what guarantee the fields).
export interface ModuleEntry {
  id: string;
  body?: string;
  rendered?: { html: string };
  data: { module: number; title: string; summary: string; article_title: string; video: string; video_seconds: number; kind?: string };
}
export type CourseModule = ModuleEntry;
export interface AnswersEntry { id: string; rendered?: { html: string }; data: { module: number; title: string; kind: "answers" } }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const collection = (name: string) => getCollection(name as any) as Promise<any[]>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getGuide(slug: CourseSlug = C1): Promise<any> {
  const [guide, ...extra] = await collection(COURSES[slug].collections.guide);
  if (!guide || extra.length) throw new Error(`${slug}: expected exactly one index.md`);
  return guide;
}

/** The modules in order (the final project is not one of them). Numbers must run 1..N
    with N = index.md's `modules`; each video is "" (where allowed) or its fixed path. */
export async function getModules(slug: CourseSlug = C1): Promise<ModuleEntry[]> {
  const c = COURSES[slug];
  const guide = await getGuide(slug);
  const modules: ModuleEntry[] = (await collection(c.collections.modules)).sort((a, b) => a.data.module - b.data.module);
  modules.forEach((m, i) => {
    if (m.data.module !== i + 1) throw new Error(`${slug}: module numbers must run 1..${modules.length}; found ${m.data.module} at ${i + 1}`);
    if (m.id !== `module-${m.data.module}`) throw new Error(`${slug}: ${m.id}.md says module ${m.data.module}`);
    const want = c.videoPath(m.data.module);
    if (m.data.video !== want && !(c.videoOptional && m.data.video === "")) {
      throw new Error(`${slug}: ${m.id}.md video must be ${want}${c.videoOptional ? ' or ""' : ""}`);
    }
  });
  if (modules.length !== guide.data.modules) {
    throw new Error(`${slug}: index.md says ${guide.data.modules} modules; found ${modules.length}`);
  }
  const expectItems = modules.length + (c.projectItem ? 1 : 0);
  if (expectItems !== c.items) throw new Error(`${slug}: the registry says ${c.items} items; content has ${expectItems}`);
  return modules;
}

/** The final project and its answer key (courses with a project item). */
export async function getProject(slug: CourseSlug): Promise<{ project: ModuleEntry; answers: AnswersEntry }> {
  const c = COURSES[slug];
  if (!c.projectItem || !("project" in c.collections)) throw new Error(`${slug} has no final project`);
  const entries = await collection(c.collections.project);
  const project = entries.find((e) => e.data.kind === "project");
  const answers = entries.find((e) => e.data.kind === "answers");
  if (!project || !answers || entries.length !== 2) throw new Error(`${slug}: expected final-project.md and final-project-answers.md`);
  if (project.data.module !== c.projectItem || answers.data.module !== c.projectItem) {
    throw new Error(`${slug}: the final project must be module ${c.projectItem}`);
  }
  return { project, answers };
}

export const moduleSlug = (n: number, slug: CourseSlug = C1) => itemSlug(COURSES[slug], n);
export const moduleUrl = (n: number, slug: CourseSlug = C1) => `${COURSES[slug].base}/learn/${moduleSlug(n, slug)}/`;

/** True when the module's MP4 is in public/ (otherwise "Video coming soon"). */
export function hasVideo(m: ModuleEntry): boolean {
  return m.data.video !== "" && existsSync(join(process.cwd(), "public", m.data.video));
}

export type PartKind = "goal" | "article" | "example" | "exercise" | "takeaway" | "today" | "helps" | "sources";
export interface Part { kind: PartKind; heading: string; html: string }
export type ModuleParts = Partial<Record<PartKind, Part>>;

const decode = (s: string) =>
  s.replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .trim();

function classify(text: string, m: ModuleEntry): PartKind | null {
  if (text === "Learning goal") return "goal";
  if (text === m.data.article_title) return "article";
  if (text.startsWith("Practical example")) return "example";
  if (text.startsWith("Exercise")) return "exercise";
  if (text === "Key takeaway") return "takeaway";
  if (text === "Do this today") return "today";
  if (text === "How ReceiptWhere helps") return "helps";
  if (text === "Sources") return "sources";
  return null;
}

/** Charts the registry renders inline: <p><img src="…svg" …></p> → <figure> with the SVG. */
function inlineCharts(html: string, slug: CourseSlug): string {
  const c = COURSES[slug];
  return Object.entries(c.inlineSvg as Record<string, string>).reduce((out, [src, file]) => {
    const svg = readFileSync(join(process.cwd(), "src/content", slug, file), "utf8").trim();
    const re = new RegExp(`<p><img src="${src.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}"[^>]*></p>`, "g");
    // tabindex: the figure scrolls sideways on narrow screens, so keyboards can reach it.
    return out.replace(re, `<figure class="course-chart" tabindex="0">${svg}</figure>`);
  }, html);
}

/** Split a module's rendered HTML into its sections, per the course's registry entry:
    the required sections must be there, "Sources" is optional, and any other "## "
    heading fails the build, so a content change is seen, not silently mis-laid. */
export function moduleParts(m: ModuleEntry, slug: CourseSlug = C1): ModuleParts {
  const c = COURSES[slug];
  const raw = m.rendered?.html;
  if (!raw) throw new Error(`${slug}: ${m.id}.md has no rendered HTML`);
  const html = inlineCharts(raw, slug);
  const chunks = html.split(/(?=<h2[\s>])/);
  if (chunks[0].trim() && !chunks[0].trim().startsWith("<h2")) {
    throw new Error(`${slug}: ${m.id}.md has text before its first "## " heading`);
  }
  const parts: ModuleParts = {};
  for (const chunk of chunks) {
    const h = chunk.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/);
    if (!h) continue;
    const headingHtml = h[1];
    const text = decode(headingHtml);
    const body = chunk.slice(h[0].length).trim();
    const kind = classify(text, m);
    if (!kind || !(c.sections as string[]).includes(kind)) {
      throw new Error(`${slug}: ${m.id}.md has an unexpected section "## ${text}"`);
    }
    if (parts[kind]) throw new Error(`${slug}: ${m.id}.md has two "${kind}" sections`);
    parts[kind] = { kind, heading: headingHtml, html: body };
  }
  for (const need of c.required as PartKind[]) {
    if (!parts[need]) throw new Error(`${slug}: ${m.id}.md is missing its "${need}" section`);
  }
  return parts;
}

/** A whole document's rendered HTML (final project, answer key), charts inlined. */
export function renderedHtml(e: { id: string; rendered?: { html: string } }, slug: CourseSlug): string {
  if (!e.rendered?.html) throw new Error(`${slug}: ${e.id}.md has no rendered HTML`);
  return inlineCharts(e.rendered.html, slug);
}
