// Brand tokens and the mark, for everything rendered at build time that cannot use
// CSS variables (inline SVG fills, OG images, app icons, meta theme-color).
//
// One source each:
//   colours  the :root tokens in src/styles/site.css (read here at build time)
//   mark     src/brand/mark.svg (geometry; its fills are token names)
// Nothing here writes a hex value of its own.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();

/** The :root custom properties of site.css, with var() references resolved. */
function readTokens(): Record<string, string> {
  const css = readFileSync(join(ROOT, "src/styles/site.css"), "utf8");
  const root = css.match(/:root\s*\{([\s\S]*?)\n\}/);
  if (!root) throw new Error("site.css: no :root block");
  const raw: Record<string, string> = {};
  for (const m of root[1].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) raw[m[1]] = m[2].trim();
  const resolve = (name: string, seen: string[] = []): string => {
    const v = raw[name];
    if (v === undefined) throw new Error(`site.css: no token --${name}`);
    const ref = v.match(/^var\(--([\w-]+)\)$/);
    if (!ref) return v;
    if (seen.includes(name)) throw new Error(`site.css: token cycle at --${name}`);
    return resolve(ref[1], [...seen, name]);
  };
  return Object.fromEntries(Object.keys(raw).map((k) => [k, resolve(k)]));
}

export const TOKENS = readTokens();

/** A colour token as a hex value (for SVG fills, satori, meta tags). */
export function color(token: string): string {
  const v = TOKENS[token];
  if (!v || !/^#[0-9A-Fa-f]{6}$/.test(v)) throw new Error(`--${token} is not a hex colour: ${v}`);
  return v;
}

interface Part { tag: "path" | "rect"; token: string; detail: boolean; attrs: string }

function readMark(): Part[] {
  const svg = readFileSync(join(ROOT, "src/brand/mark.svg"), "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const parts: Part[] = [];
  for (const m of svg.matchAll(/<(path|rect)\s+([^>]*?)\/>/g)) {
    const all = m[2];
    const token = all.match(/data-token="([\w-]+)"/)?.[1];
    if (!token) throw new Error(`mark.svg: a <${m[1]}> without data-token`);
    if (/\b(fill|style|filter|stroke)=/.test(all)) throw new Error("mark.svg: colours come from data-token only");
    const attrs = all.replace(/\s*data-[\w-]+="[^"]*"/g, "").trim();
    parts.push({ tag: m[1] as Part["tag"], token, detail: /data-detail=/.test(all), attrs });
  }
  if (!parts.length) throw new Error("mark.svg: no shapes");
  return parts;
}

const MARK = readMark();

/** The app-icon / favicon background. Not part of the mark. */
export const TILE = { rx: 22, token: "navy" } as const;

export interface MarkOptions {
  /** Navy rounded square behind the mark: app icons and favicon only. */
  tile?: boolean;
  /** The receipt's navy lines; the simplified mark (below 32 px) drops them. */
  detail?: boolean;
  /** Extra attributes on <svg>, already escaped (class, size, role, aria-*). */
  attrs?: string;
  /** Join the elements with newlines (readable files) or nothing (favicon bytes). */
  newline?: boolean;
}

/** The mark as an SVG string, colours from the tokens. */
export function markSvg({ tile = false, detail = true, attrs = "", newline = false }: MarkOptions = {}): string {
  const nl = newline ? "\n" : "";
  const shapes = [
    ...(tile ? [`<rect width="100" height="100" rx="${TILE.rx}" fill="${color(TILE.token)}"/>`] : []),
    ...MARK.filter((p) => detail || !p.detail).map((p) => `<${p.tag} ${p.attrs} fill="${color(p.token)}"/>`),
  ];
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"${attrs ? " " + attrs : ""}>`;
  return [open, ...shapes, "</svg>"].join(nl);
}

/** public/favicon.svg as it must be: the simplified mark on the tile. That file is
    protected (protected.sha256), so the build checks it instead of writing it. */
export function faviconSvg(): string {
  return markSvg({ tile: true, detail: false, attrs: 'role="img" aria-label="ReceiptWhere"' });
}

export function assertFaviconInSync(): void {
  const committed = readFileSync(join(ROOT, "public/favicon.svg"), "utf8").replace(/\r?\n$/, "");
  if (committed !== faviconSvg()) {
    throw new Error("public/favicon.svg no longer matches src/brand/mark.svg and the tokens");
  }
}
