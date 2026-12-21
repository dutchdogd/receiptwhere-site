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
    if (/^ {0,3}([-*_])( *\1){2,} *$/.test(line)) break; // a rule (---) before the disclaimer, as check_jsonld stops at <hr>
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

/** A post's "## Step N: …" sections (Chat, 2026-12-19, for howTo: true posts): each
    step's name is its heading as shown, its text the first sentence of the first
    paragraph under it, as shown. When that sentence ends in a colon and leads into a
    list (steps 2, 4 and 7; Chat, 2026-12-19), the colon becomes a period and the list
    items follow, as shown, joined into one text. */
export function postSteps(body: string | undefined): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  const parts = (body ?? "").split(/^## /m).slice(1);
  for (const part of parts) {
    const [heading, ...rest] = part.split("\n");
    if (!/^Step \d+:/.test(heading.trim())) continue;
    const blocks = rest.join("\n").trim().split(/\n\s*\n/);
    const text = plain(blocks[0] ?? "");
    const first = text.match(/^(.+?[.!?])(?=\s|$)/);
    let step = first ? first[1] : text;
    if (step.endsWith(":")) {
      const list = blocks[1] ?? "";
      if (!/^(?:- |\d+\. )/.test(list)) throw new Error(`${heading}: lead ends in ":" but no list follows`);
      const items = list.split(/^(?:- |\d+\. )/m).map(plain).filter(Boolean);
      step = [step.slice(0, -1) + ".", ...items].join(" ");
    }
    out.push({ name: plain(heading), text: step });
  }
  return out;
}

/** The HowTo node (no @context), or undefined when the post has no steps. */
export function postHowTo(body: string | undefined, url: string, name: string) {
  const steps = postSteps(body);
  if (steps.length === 0) return undefined;
  return {
    "@type": "HowTo",
    "@id": `${url}#howto`,
    name,
    url,
    step: steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text })),
  };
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
