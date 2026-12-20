// /llms-full.txt (Chat, 2026-12-20): the main content of the indexable pages as plain
// Markdown, one section per page under its URL, generated after every build from the
// built HTML itself, so it can never drift from what the pages show. There is no
// hand-maintained copy.
//
// Pages: PAGES below, then every guide (/guides/<slug>/), then every published blog
// post (newest first). Never a noindex
// page (draft posts, personal course pages). The Terms, the Privacy Policy and the
// account-deletion page are not copied in: the file links to them instead.
//
// Only each page's <main> is used. Forms, video, images, scripts, navigation and
// anything aria-hidden or hidden are left out; links become absolute.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://receiptwhere.com";
export const PAGES = ["/", "/features/", "/pricing/", "/faq/", "/resources/", "/courses/", "/first-year-guide/",
  "/beyond-the-receipt/", "/about/", "/press/"];
// May be missing from a build where courses.enabled switches the course off.
const OPTIONAL = new Set(["/beyond-the-receipt/"]);
const LEGAL = [["Terms", "/terms/"], ["Privacy Policy", "/privacy/"], ["Delete your account", "/delete-account/"]];

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const DROP = new Set(["script", "style", "form", "video", "audio", "picture", "img", "svg", "button", "input",
  "label", "select", "textarea", "noscript", "template", "iframe", "nav", "source", "track"]);
const BLOCK = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "table", "thead",
  "tbody", "tr", "details", "summary", "div", "section", "article", "header", "footer", "figure",
  "figcaption", "caption", "hr", "main", "aside", "dl", "dt", "dd"]);

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));

/** A small tree from Astro's well-formed output: {tag, attrs, kids} or a string. */
function parse(html) {
  const root = { tag: "#root", attrs: {}, kids: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|</g;
  let m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { top.kids.push(decode(m[5])); continue; }
    if (!m[2]) { if (m[0] === "<") top.kids.push("<"); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      const i = stack.map((n) => n.tag).lastIndexOf(tag);
      if (i > 0) stack.length = i;
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(/([^\s=>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? "");
    }
    const node = { tag, attrs, kids: [] };
    top.kids.push(node);
    if (!VOID.has(tag) && !m[4]) stack.push(node);
  }
  return root;
}

const skipped = (n) => DROP.has(n.tag) || n.attrs["aria-hidden"] === "true" || "hidden" in n.attrs
  || /\b(skip|visually-hidden|sr-only)\b/.test(n.attrs.class ?? "");

function absolute(href, pageUrl) {
  if (/^(https?:|mailto:|tel:)/.test(href)) return href;
  if (href.startsWith("#")) return pageUrl + href;
  return new URL(href, pageUrl).href;
}

/** Inline children joined. Two elements side by side with no text between them are laid
    out apart on the page ("$2.99" and "a month", a button and its note, the parts of a
    post's byline): keep a space between them. */
function joinInline(kids, pageUrl) {
  let run = "";
  let lastWasElement = false;
  for (const k of kids) {
    const piece = inline(k, pageUrl);
    if (typeof k !== "string") {
      if (lastWasElement && piece && !/\s$/.test(run) && !/^\s/.test(piece)) run += " ";
      if (piece) lastWasElement = true;
    } else if (k.trim()) lastWasElement = false;
    run += piece;
  }
  return run;
}

function inline(n, pageUrl) {
  if (typeof n === "string") return n.replace(/\s+/g, " ");
  if (skipped(n)) return "";
  const inner = () => joinInline(n.kids, pageUrl);
  switch (n.tag) {
    case "br": return " ";
    case "a": {
      const text = inner().trim();
      return n.attrs.href && text ? `[${text}](${absolute(n.attrs.href, pageUrl)})` : text;
    }
    case "strong": case "b": { const t = inner().trim(); return t ? `**${t}**` : ""; }
    case "em": case "i": { const t = inner().trim(); return t ? `*${t}*` : ""; }
    case "code": { const t = inner(); return t ? `\`${t}\`` : ""; }
    default: return inner();
  }
}

const tidy = (s) => s.replace(/\s+/g, " ").trim();
const isBlock = (k) => typeof k !== "string" && BLOCK.has(k.tag) && !skipped(k);

/** Blocks of Markdown for a node's children; `shift` moves headings down a level. In a
    list item (`li`), headings become bold text, so the item stays one list entry. */
function blocks(n, pageUrl, shift, indent = "", li = false) {
  const out = [];
  let inlines = [];
  const flush = () => { const t = tidy(joinInline(inlines, pageUrl)); if (t) out.push(indent + t); inlines = []; };
  for (const k of n.kids) {
    if (!isBlock(k)) { inlines.push(k); continue; }
    flush();
    out.push(...block(k, pageUrl, shift, indent, li));
  }
  flush();
  return out;
}

const LIST_LINE = /^\s*(?:- |\d+\. )/;

function block(n, pageUrl, shift, indent, li) {
  const text = () => tidy(joinInline(n.kids, pageUrl));
  const h = /^h([1-6])$/.exec(n.tag);
  if (h) {
    const t = text();
    if (!t) return [];
    return [li ? `${indent}**${t}**` : `${"#".repeat(Math.min(6, +h[1] + shift))} ${t}`];
  }
  switch (n.tag) {
    case "p": case "caption": case "figcaption": case "dt": { const t = text(); return t ? [indent + t] : []; }
    case "summary": { const t = text(); return t ? [`${indent}**${t}**`] : []; }
    case "hr": return [];
    case "ul": case "ol": {
      const items = n.kids.filter((k) => typeof k !== "string" && k.tag === "li" && !skipped(k));
      const lines = items.map((item, i) => {
        const marker = n.tag === "ol" ? `${i + 1}. ` : "- ";
        // An item's own text on one line; a nested list on the lines below it.
        const parts = blocks(item, pageUrl, shift, indent + "   ", true);
        const own = parts.filter((p) => !LIST_LINE.test(p)).map((p) => p.trim()).join(" ");
        const nested = parts.filter((p) => LIST_LINE.test(p));
        return [indent + marker + own, ...nested].join("\n");
      });
      return lines.length ? [lines.join("\n")] : [];
    }
    case "blockquote": return blocks(n, pageUrl, shift, indent, li).map((b) => b.split("\n").map((l) => `> ${l}`).join("\n"));
    case "table": {
      const rows = [];
      const walk = (x) => { for (const k of x.kids) if (typeof k !== "string") { if (k.tag === "tr") rows.push(k); else if (k.tag !== "caption") walk(k); } };
      walk(n);
      const cells = rows.map((r) => r.kids.filter((k) => typeof k !== "string" && (k.tag === "td" || k.tag === "th"))
        .map((c) => tidy(joinInline(c.kids, pageUrl)).replace(/\|/g, "\\|")));
      if (!cells.length) return [];
      const width = Math.max(...cells.map((c) => c.length));
      const line = (c) => `| ${[...c, ...Array(width - c.length).fill("")].join(" | ")} |`;
      const caption = n.kids.find((k) => typeof k !== "string" && k.tag === "caption");
      return [...(caption ? block(caption, pageUrl, shift, indent, li) : []),
        [line(cells[0]), `|${" --- |".repeat(width)}`, ...cells.slice(1).map(line)].join("\n")];
    }
    default: return blocks(n, pageUrl, shift, indent, li);
  }
}

function find(n, pred) {
  if (typeof n === "string") return undefined;
  if (pred(n)) return n;
  for (const k of n.kids) { const f = find(k, pred); if (f) return f; }
  return undefined;
}

/** One page's main content as Markdown, headings moved down two levels (the page's own
    URL heading is ##). */
export function pageMarkdown(html, pageUrl) {
  const main = find(parse(html), (n) => n.tag === "main");
  if (!main) throw new Error(`llms-full: no <main> in ${pageUrl}`);
  return blocks(main, pageUrl, 2).join("\n\n");
}

const NOINDEX = /<meta name="robots" content="[^"]*noindex/i;

export default function llmsFull() {
  return {
    name: "site-llms-full",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const file = (p) => path.join(out, p, "index.html");
        if (!fs.existsSync(file("/"))) return; // nothing built
        const posts = fs.readdirSync(path.join(out, "blog"), { withFileTypes: true })
          .filter((e) => e.isDirectory() && e.name !== "tags" && fs.existsSync(file(`/blog/${e.name}/`)))
          .map((e) => {
            const html = fs.readFileSync(file(`/blog/${e.name}/`), "utf8");
            const date = /<meta property="article:published_time" content="([^"]+)"/.exec(html)?.[1] ?? "";
            return { p: `/blog/${e.name}/`, html, date };
          })
          .filter((x) => !NOINDEX.test(x.html))
          .sort((a, b) => b.date.localeCompare(a.date) || a.p.localeCompare(b.p));
        const sections = [];
        for (const p of PAGES) {
          if (!fs.existsSync(file(p))) {
            if (OPTIONAL.has(p)) continue;
            throw new Error(`llms-full: ${p} was not built`);
          }
          const html = fs.readFileSync(file(p), "utf8");
          if (NOINDEX.test(html)) throw new Error(`llms-full: ${p} is noindex`);
          sections.push([p, html]);
        }
        // Every guide (Chat, 2026-12-20), by slug, before the blog posts.
        const guidesDir = path.join(out, "guides");
        const guides = fs.existsSync(guidesDir)
          ? fs.readdirSync(guidesDir, { withFileTypes: true })
            .filter((e) => e.isDirectory() && fs.existsSync(file(`/guides/${e.name}/`)))
            .map((e) => e.name).sort()
          : [];
        for (const g of guides) {
          const html = fs.readFileSync(file(`/guides/${g}/`), "utf8");
          if (!NOINDEX.test(html)) sections.push([`/guides/${g}/`, html]);
        }
        for (const x of posts) sections.push([x.p, x.html]);
        const body = sections.map(([p, html]) => `## ${SITE}${p}\n\n${pageMarkdown(html, SITE + p)}`);
        const text = [
          "# ReceiptWhere: full text",
          "> The main text of receiptwhere.com's public pages and blog posts in one file, generated from the pages at every build. The short index is " + `${SITE}/llms.txt.`,
          "Not included here, see the pages themselves: " + LEGAL.map(([n, p]) => `[${n}](${SITE}${p})`).join(", ") + ".",
          ...body,
        ].join("\n\n") + "\n";
        fs.writeFileSync(path.join(out, "llms-full.txt"), text);
        logger.info(`llms-full.txt: ${sections.length} pages, ${text.length} characters`);
      },
    },
  };
}
