// Build-time Open Graph images (1200x630 PNG): satori lays out, resvg (WebAssembly)
// rasterises. Fonts come from the pinned @fontsource packages (WOFF; satori does not
// read WOFF2). Nothing is fetched from the network.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import satori from "satori";
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { color, markSvg } from "./brand";

const ROOT = process.cwd();
const NAVY = color("navy");
const AMBER = color("amber");
const MUTED = color("muted");
const WHITE = color("white");
const TEXT_W = 1200 - 2 * 72; // satori wraps text only within an explicit width

let ready: Promise<void> | undefined;
function initOnce(): Promise<void> {
  ready ??= readFile(join(ROOT, "node_modules/@resvg/resvg-wasm/index_bg.wasm")).then((wasm) => initWasm(wasm));
  return ready;
}

// DM Sans for running text; Sora (brand typeface) for the wordmark and the title.
const FACES = [
  { name: "DM Sans", pkg: "dm-sans" },
  { name: "Sora", pkg: "sora" },
] as const;
let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | undefined;
function loadFonts() {
  fonts ??= Promise.all(
    FACES.flatMap(({ name, pkg }) => ([400, 700] as const).map(async (weight) => ({
      name,
      weight,
      style: "normal" as const,
      data: await readFile(join(ROOT, `node_modules/@fontsource/${pkg}/files/${pkg}-latin-${weight}-normal.woff`)),
    }))),
  );
  return fonts;
}

// The detailed mark with no background: on the navy card it sits on navy directly.
const MARK_URI = `data:image/svg+xml;base64,${Buffer.from(markSvg()).toString("base64")}`;

type Node = { type: string; props: Record<string, unknown> };
const h = (type: string, style: Record<string, unknown>, children?: unknown, extra: Record<string, unknown> = {}): Node =>
  ({ type, props: { style, children, ...extra } });

/** Rasterise an SVG string to a square PNG of the given width (app icons). */
export async function svgPng(svg: string, width: number): Promise<Uint8Array> {
  await initOnce();
  return new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng();
}

/** A blog post's generated cover (Chat, 2026-12-20): navy, a small "ReceiptWhere · Blog"
    label, the title in white with optional amber accent words, and an optional motif.
    1200x630; the blog list shows it in a 16:9 box (object-fit: cover), which trims
    about 40 px from each side, inside the 72 px margin. */
export interface CoverCardInput {
  title: string;
  accent?: string;
  motif?: { kind: "timeline"; labels: string[] } | { kind: "letter" } | { kind: "receipt" };
  /** The label after "ReceiptWhere ·": "Blog" (default) or "Guides". */
  section?: string;
}

export async function coverCardPng({ title, accent, motif, section = "Blog" }: CoverCardInput): Promise<Uint8Array> {
  const [, fontData] = await Promise.all([initOnce(), loadFonts()]);
  const base = title.length > 70 ? 54 : title.length > 40 ? 66 : 76;
  const size = motif ? Math.round(base * 0.9) : base;
  // The title word by word, so accent words can take their own colour and the line
  // still wraps between words.
  const at = accent ? title.indexOf(accent) : -1;
  const parts = at < 0 ? [{ text: title, amber: false }]
    : [{ text: title.slice(0, at), amber: false }, { text: accent!, amber: true }, { text: title.slice(at + accent!.length), amber: false }];
  // A piece with no space before it (the "?" after an accent at the end of the title)
  // joins the word before it, so no gap opens between them.
  const words: { w: string; amber: boolean }[][] = [];
  let glue = false;
  for (const p of parts) {
    for (const piece of p.text.split(/(\s+)/)) {
      if (!piece) continue;
      if (/^\s+$/.test(piece)) { glue = false; continue; }
      if (glue && words.length) words[words.length - 1].push({ w: piece, amber: p.amber });
      else words.push([{ w: piece, amber: p.amber }]);
      glue = true;
    }
  }
  const span = ({ w, amber }: { w: string; amber: boolean }) => h("span", { color: amber ? AMBER : WHITE }, w);
  const titleNode = h("div", {
    display: "flex", flexWrap: "wrap", width: TEXT_W, columnGap: Math.round(size * 0.26),
    fontFamily: "Sora", fontSize: size, fontWeight: 700, lineHeight: 1.12, color: WHITE,
  }, words.map((segs) => segs.length === 1 ? span(segs[0]) : h("div", { display: "flex" }, segs.map(span))));

  const label = h("div", { display: "flex", alignItems: "center", gap: "14px" }, [
    h("img", { width: 44, height: 44 }, undefined, { src: MARK_URI, width: 44, height: 44 }),
    h("div", { display: "flex", fontSize: 26, gap: "10px" }, [
      h("span", { fontFamily: "Sora", fontWeight: 700, color: WHITE }, "ReceiptWhere"),
      h("span", { color: MUTED }, "·"),
      h("span", { color: MUTED }, section),
    ]),
  ]);

  const children: Node[] = [label, titleNode];
  if (motif?.kind === "timeline") children.push(timeline(motif.labels));
  else if (motif?.kind === "letter") children.push(letter());
  else if (motif?.kind === "receipt") children.push(receipt());
  else children.push(h("div", { display: "flex", height: 1 }));

  const tree = h("div", {
    width: TEXT_W, height: 630 - 2 * 64, display: "flex", flexDirection: "column", justifyContent: "space-between",
    background: NAVY, padding: "64px 72px", fontFamily: "DM Sans", color: WHITE,
  }, children);
  const svg = await satori(tree as never, { width: 1200, height: 630, fonts: fontData });
  return new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
}

/** A horizontal amber line with one dot per label, labels under the dots. The last dot is
    an open ring: the period that has no fixed end ("until you sell"). */
function timeline(labels: string[]): Node {
  const ITEM = 190; // each label's box; the line runs between the first and last dots
  const DOT = 22;
  return h("div", { display: "flex", position: "relative", width: TEXT_W, height: 84 }, [
    h("div", { position: "absolute", left: ITEM / 2, right: ITEM / 2, top: DOT / 2 - 2, height: 4, background: AMBER, borderRadius: 2 }),
    h("div", { display: "flex", justifyContent: "space-between", width: TEXT_W }, labels.map((l, i) => {
      const last = i === labels.length - 1;
      return h("div", { display: "flex", flexDirection: "column", alignItems: "center", width: ITEM, gap: "14px" }, [
        h("div", {
          width: DOT, height: DOT, borderRadius: DOT,
          background: last ? NAVY : AMBER, border: `4px solid ${AMBER}`,
        }),
        h("div", { display: "flex", fontSize: 28, fontWeight: 700, color: last ? AMBER : WHITE }, l),
      ]);
    })),
  ]);
}

/** The "letter" motif (Chat, 2026-12-22; the audit series): an open envelope with a
    folded letter coming out of it, amber lines on navy, in the timeline's line weight.
    Drawn as an SVG (satori places it like the mark), left-aligned under the title. */
const LETTER_W = 230;
const LETTER_H = 150;
function letterSvg(): string {
  const s = `stroke="${AMBER}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LETTER_W}" height="${LETTER_H}" viewBox="0 0 ${LETTER_W} ${LETTER_H}">`
    // The letter, folded: a corner turned down, and three lines of text.
    + `<path d="M48 8 H170 L182 20 V72 H48 Z" fill="${NAVY}" ${s}/>`
    + `<path d="M170 8 V20 H182" fill="none" ${s}/>`
    + `<path d="M66 28 H150 M66 42 H162 M66 56 H128" fill="none" ${s}/>`
    // The open envelope in front: the pocket and its front flaps.
    + `<path d="M12 64 H218 V140 H12 Z" fill="${NAVY}" ${s}/>`
    + `<path d="M12 140 L115 92 L218 140" fill="none" ${s}/>`
    + `<path d="M12 64 L56 96 M218 64 L174 96" fill="none" ${s}/>`
    + `</svg>`;
}
function letter(): Node {
  const src = `data:image/svg+xml;base64,${Buffer.from(letterSvg()).toString("base64")}`;
  return h("div", { display: "flex", width: TEXT_W, height: LETTER_H }, [
    h("img", { width: LETTER_W, height: LETTER_H }, undefined, { src, width: LETTER_W, height: LETTER_H }),
  ]);
}

/** The "receipt" motif (Chat, 2026-12-24): a store receipt with a torn, zigzag bottom
    edge, four item lines, a rule and the total, drawn like the letter (amber lines on
    navy, same line weight and height), left-aligned under the title. */
const RECEIPT_W = 130;
function receiptSvg(): string {
  const s = `stroke="${AMBER}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
  // The torn edge: from the bottom right corner to the bottom left in eight teeth.
  const teeth = [103, 90, 77, 64, 51, 38, 25, 12].map((x, i) => `L${x} ${i % 2 ? 128 : 140}`).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${RECEIPT_W}" height="${LETTER_H}" viewBox="0 0 ${RECEIPT_W} ${LETTER_H}">`
    + `<path d="M12 6 H116 V128 ${teeth} Z" fill="${NAVY}" ${s}/>`
    // Four item lines, the rule above the total, and the total with its amount.
    + `<path d="M30 26 H98 M30 42 H86 M30 58 H92 M30 74 H78" fill="none" ${s}/>`
    + `<path d="M30 94 H98" fill="none" ${s}/>`
    + `<path d="M30 112 H58 M76 112 H98" fill="none" ${s}/>`
    + `</svg>`;
}
function receipt(): Node {
  const src = `data:image/svg+xml;base64,${Buffer.from(receiptSvg()).toString("base64")}`;
  return h("div", { display: "flex", width: TEXT_W, height: LETTER_H }, [
    h("img", { width: RECEIPT_W, height: LETTER_H }, undefined, { src, width: RECEIPT_W, height: LETTER_H }),
  ]);
}

export interface OgInput { eyebrow: string; title: string; footer?: string }

export async function ogPng({ eyebrow, title, footer }: OgInput): Promise<Uint8Array> {
  const [, fontData] = await Promise.all([initOnce(), loadFonts()]);
  const size = title.length > 70 ? 52 : title.length > 40 ? 62 : 72;
  const wm = 34; // wordmark size; tracking -2%
  const tree = h("div", {
    // satori sizes are content-box: 1200x630 minus the padding below.
    width: TEXT_W, height: 630 - 2 * 64, display: "flex", flexDirection: "column", justifyContent: "space-between",
    background: NAVY, padding: "64px 72px", fontFamily: "DM Sans", color: WHITE,
  }, [
    h("div", { display: "flex", alignItems: "center", gap: "16px" }, [
      h("img", { width: 56, height: 56 }, undefined, { src: MARK_URI, width: 56, height: 56 }),
      h("div", { display: "flex", fontFamily: "Sora", fontSize: wm, letterSpacing: -0.02 * wm }, [
        h("span", { fontWeight: 700, color: WHITE }, "Receipt"),
        h("span", { fontWeight: 400, color: AMBER }, "Where"),
      ]),
    ]),
    h("div", { display: "flex", flexDirection: "column", gap: "20px", width: TEXT_W }, [
      h("div", { display: "flex", fontSize: 26, fontWeight: 700, letterSpacing: 3, color: AMBER, textTransform: "uppercase" }, eyebrow),
      h("div", { display: "block", width: TEXT_W, fontFamily: "Sora", fontSize: size, fontWeight: 700, lineHeight: 1.12 }, title),
    ]),
    h("div", { display: "flex", width: TEXT_W, fontSize: 26, color: MUTED }, footer ?? "receiptwhere.com"),
  ]);
  const svg = await satori(tree as never, { width: 1200, height: 630, fonts: fontData });
  return new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
}
