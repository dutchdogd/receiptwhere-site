// Shared test helpers for the course edge layer: a minimal HTMLRewriter stand-in (the
// selectors the router uses), a fake API that records calls, and a runner.
import { handle, COOKIE } from "./router.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");

export class FakeRewriter {
  constructor() { this.rules = []; }
  on(selector, handler) {
    const m = selector.match(/^([a-z]+)?\[([\w-]+)(?:="([^"]*)")?\]$/);
    if (!m) throw new Error(`FakeRewriter: unsupported selector ${selector}`);
    this.rules.push({ tag: m[1], attr: m[2], value: m[3], handler });
    return this;
  }
  apply(html) {
    for (const r of this.rules) {
      let out = "";
      let i = 0;
      const re = /<([a-z][a-z0-9]*)(\s[^>]*?)?(\/?)>/gi;
      let m;
      while ((m = re.exec(html))) {
        const tag = m[1].toLowerCase();
        const attrs = new Map([...(m[2] ?? "").matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map((a) => [a[1], a[2] ?? ""]));
        if ((r.tag && r.tag !== tag) || !attrs.has(r.attr) || (r.value !== undefined && attrs.get(r.attr) !== r.value)) continue;
        let inner = null;
        r.handler.element({
          getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
          setAttribute: (k, v) => attrs.set(k, String(v)),
          removeAttribute: (k) => attrs.delete(k),
          setInnerContent: (t) => { inner = esc(t); },
        });
        const open = `<${m[1]}${[...attrs].map(([k, v]) => (v === "" && k === "hidden" ? ` ${k}` : ` ${k}="${escAttr(v)}"`)).join("")}${m[3]}>`;
        out += html.slice(i, m.index) + open;
        i = m.index + m[0].length;
        if (inner !== null) {
          const close = html.indexOf(`</${m[1]}>`, i);
          out += inner;
          i = close;
          re.lastIndex = close;
        }
      }
      html = out + html.slice(i);
    }
    return html;
  }
  transform(res) {
    const self = this;
    const body = new ReadableStream({
      async start(ctrl) {
        ctrl.enqueue(new TextEncoder().encode(self.apply(await res.text())));
        ctrl.close();
      },
    });
    return new Response(body, { status: res.status, headers: res.headers });
  }
}

export function makeAssets(pages) {
  return {
    fetch: async (req) => {
      const path = new URL(req.url).pathname;
      return pages[path] !== undefined
        ? new Response(pages[path], { status: 200, headers: { "Content-Type": "text/html" } })
        : new Response("<h1>404</h1>", { status: 404, headers: { "Content-Type": "text/html" } });
    },
  };
}

/** Fake API: routes keyed "METHOD endpoint"; records each call with its course slug. */
export function makeApi(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    const u = new URL(url);
    const m = u.pathname.match(/^\/v1\/course\/([a-z0-9-]+)\/(.+)$/);
    if (!m) throw new Error(`fake API: unexpected path ${u.pathname}`);
    const key = `${init.method} ${m[2]}`;
    const call = { key, course: m[1], headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    const r = routes[key];
    if (!r) return new Response(JSON.stringify({ error: "no route" }), { status: 404 });
    const [status, data] = typeof r === "function" ? r(call) : r;
    return new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };
  return { calls, fetch };
}

/** A runner bound to one course and its fixture pages. */
export function makeRun(course, pages) {
  const assets = makeAssets(pages);
  const env0 = { ASSETS: assets, COURSE_API_BASE: "https://api.example.test", COURSE_PROXY_SECRET: "proxy-secret-for-tests" };
  return async (method, url, { routes = {}, form, cookie, cookieName = course.cookie ?? COOKIE, origin, env = env0 } = {}) => {
    const api = makeApi(routes);
    const waits = [];
    const h = new Headers();
    if (cookie) h.set("Cookie", `${cookieName}=${cookie}`);
    if (origin !== undefined) h.set("Origin", origin);
    else if (method === "POST") h.set("Origin", new URL(url).origin);
    h.set("CF-Connecting-IP", "203.0.113.7");
    let body;
    if (form) {
      h.set("Content-Type", "application/x-www-form-urlencoded");
      body = new URLSearchParams(form).toString();
    }
    const res = await handle(new Request(url, { method, headers: h, body }), env, {
      fetch: api.fetch, HTMLRewriter: FakeRewriter, waitUntil: (p) => waits.push(p),
    }, course);
    await Promise.all(waits);
    return { res, html: await res.text(), calls: api.calls };
  };
}
