// A blog post's "Common questions" section as a schema.org FAQPage (Chat, 2026-12-19).
// Read from the post's own Markdown, so the structured data says exactly what the page
// shows: each question is a paragraph that opens with a bold line, and the answer is
// the rest of that paragraph. Only the section headed "## Common questions" counts.

export type PostQuestion = { q: string; a: string };

const HEADING = "## Common questions";

/** Astro's default typographer (smartypants) as the page shows it: curly quotes and
    apostrophes, and the ellipsis. tools/check_jsonld.py compares the result with the
    built page, so any difference fails the build. */
function typographer(s: string): string {
  return s
    .replace(/\.\.\./g, "…")
    .replace(/(^|[\s(\[])"/g, "$1“").replace(/"/g, "”")
    .replace(/(^|[\s(\[])'/g, "$1‘").replace(/'/g, "’");
}

/** Markdown inline text -> the plain text the reader sees (bold/italic/code/links). */
function plain(md: string): string {
  return typographer(md
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim());
}

export function postQuestions(body: string | undefined): PostQuestion[] {
  const lines = (body ?? "").split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === HEADING);
  if (start < 0) return [];
  const section: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,2}\s/.test(line)) break; // the next section
    section.push(line);
  }
  const out: PostQuestion[] = [];
  for (const para of section.join("\n").split(/\n\s*\n/)) {
    const m = para.trim().match(/^\*\*(.+?)\*\*\s*\n([\s\S]+)$/);
    if (!m) {
      if (para.trim()) throw new Error(`"Common questions": not a bold question + answer: ${para.trim().slice(0, 60)}`);
      continue;
    }
    out.push({ q: plain(m[1]), a: plain(m[2]) });
  }
  return out;
}

/** The FAQPage node (no @context: it goes in the page's @graph), or undefined. */
export function postFaqPage(body: string | undefined, url: string) {
  const qs = postQuestions(body);
  if (qs.length === 0) return undefined;
  return {
    "@type": "FAQPage",
    "@id": `${url}#questions`,
    url,
    mainEntity: qs.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}
