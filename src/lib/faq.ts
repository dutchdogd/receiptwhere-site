// The FAQ: one source, source/receiptwhere-faq.md (the approved text, as given).
// The page and its FAQPage JSON-LD are both built from parseFaq(); no text is
// written twice. Anchor ids live in src/data/faq-ids.ts (keyed by question), so the
// approved file stays untouched; the build fails if a question has no id.
//
// Source format: "## Group", "### Question", then the answer as paragraphs and
// "- " list items. A "# " title line is dropped. Inline: **bold** and [text](url).
import source from "../../source/receiptwhere-faq.md?raw";
import { FAQ_GROUP_IDS, FAQ_IDS } from "../data/faq-ids";

export interface FaqItem { id: string; q: string; html: string }
export interface FaqGroup { id: string; title: string; items: FaqItem[] }

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Internal links are root-relative; external ones open with rel="noopener" and carry
    no tracking parameters. */
function link(text: string, url: string): string {
  if (/^https?:\/\//.test(url)) {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/i.test(k)) u.searchParams.delete(k);
    return `<a href="${esc(u.href)}" rel="noopener">${text}</a>`;
  }
  if (!url.startsWith("/") && !url.startsWith("mailto:")) throw new Error(`FAQ: link must be root-relative, https or mailto: ${url}`);
  return `<a href="${esc(url)}">${text}</a>`;
}

function inline(s: string): string {
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => link(t, u.replace(/&amp;/g, "&")))
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<em>$2</em>");
}

function block(lines: string[]): string {
  const out: string[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    if (list.length) out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join("")}</ul>`);
    para = []; list = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const li = line.match(/^[-*]\s+(.*)$/);
    if (li) { if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; } list.push(li[1]); continue; }
    if (list.length) { out.push(`<ul>${list.map((x) => `<li>${inline(x)}</li>`).join("")}</ul>`); list = []; }
    para.push(line);
  }
  flush();
  return out.join("\n");
}

export function parseFaq(md: string = source): FaqGroup[] {
  const groups: FaqGroup[] = [];
  let item: { q: string; lines: string[] } | null = null;
  const close = () => {
    if (!item) return;
    const g = groups.at(-1);
    if (!g) throw new Error(`FAQ: question before any group: ${item.q}`);
    const id = FAQ_IDS[item.q];
    if (!id) throw new Error(`FAQ: no anchor id in src/data/faq-ids.ts for: ${item.q}`);
    g.items.push({ id, q: item.q, html: block(item.lines) });
    item = null;
  };
  for (const line of md.split(/\r?\n/)) {
    if (/^#\s/.test(line) || /^-{3,}\s*$/.test(line)) continue; // title line, section rules
    const h2 = line.match(/^##\s+(.*)$/);
    const h3 = line.match(/^###\s+(.*)$/);
    if (h2) {
      close();
      const title = h2[1].trim();
      const id = FAQ_GROUP_IDS[title];
      if (!id) throw new Error(`FAQ: no group anchor id in src/data/faq-ids.ts for: ${title}`);
      groups.push({ id, title, items: [] });
      continue;
    }
    if (h3) { close(); item = { q: h3[1].trim(), lines: [] }; continue; }
    if (item) item.lines.push(line);
  }
  close();
  const ids = [...groups.map((g) => g.id), ...groups.flatMap((g) => g.items.map((i) => i.id))];
  const dup = ids.find((id, n) => ids.indexOf(id) !== n);
  if (dup) throw new Error(`FAQ: duplicate anchor id "${dup}"`);
  if (md === source) {
    const unused = [...Object.values(FAQ_GROUP_IDS), ...Object.values(FAQ_IDS)].filter((id) => !ids.includes(id));
    if (unused.length) throw new Error(`FAQ: ids with no matching heading: ${unused.join(", ")}`);
  }
  return groups;
}

/** The page's only script (Chat, 2026-12-13): a link to /faq/#<id> also opens that
    question. Without script, the link still scrolls to it and highlights it. The
    exact text is allowed by its hash in public/_headers (/faq/*);
    tools/check_faq_script.py checks the hash against the built page. */
export const OPEN_ON_HASH = `(function(){function o(){var h=location.hash.slice(1);try{h=decodeURIComponent(h)}catch(e){}var d=h&&document.getElementById(h);if(d&&d.tagName==="DETAILS")d.open=true}o();addEventListener("hashchange",o)})();`;

/** schema.org FAQPage from the same parsed content. */
export function faqJsonLd(groups: FaqGroup[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: groups.flatMap((g) => g.items.map((i) => ({
      "@type": "Question",
      name: i.q,
      acceptedAnswer: { "@type": "Answer", text: i.html },
    }))),
  };
}
