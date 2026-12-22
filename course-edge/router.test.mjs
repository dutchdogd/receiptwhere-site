// Tests for the course edge layer: node --test course-edge/
// Runs the router under Node with a fake API, fake static assets and a small
// stand-in for Cloudflare's HTMLRewriter (enough for the selectors the router uses).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { handle, learnerState, sanitizeSrc, formatDate, MODULES, COOKIE } from "./router.js";
import { SECURITY_HEADERS, PERSONAL_PATHS } from "./headers.js";
import { COURSES } from "./courses.js";
import { builtCourse } from "./test-helpers.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROD = "https://receiptwhere.com";
const PREVIEW = "https://abc123.receiptwhere-site.pages.dev";
const TOKEN = "tok_ABCDEFGHIJKLMNOPQRSTUVWX";
const CERT = "cert_0123456789abcdef";

// ── A minimal HTMLRewriter stand-in ─────────────────────────────────────────────
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
class FakeRewriter {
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
        const el = {
          getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
          setAttribute: (k, v) => attrs.set(k, String(v)),
          removeAttribute: (k) => attrs.delete(k),
          setInnerContent: (t) => { inner = esc(t); },
        };
        r.handler.element(el);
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

// ── Fixtures: the data-* hooks the static pages carry ───────────────────────────
const PAGES = {
  "/first-year-guide/": `<form><p data-msg="busy" hidden>busy</p><p data-msg="signin" hidden>signin</p><input type="hidden" name="src" value="" data-course-src></form>`,
  "/first-year-guide/verify/": `<form><input type="hidden" name="token" value="" data-token></form>`,
  "/first-year-guide/unsubscribe/": `<form><input type="hidden" name="token" value="" data-token></form>`,
  "/first-year-guide/learn/": [
    `<progress data-course-progress value="0" max="8"></progress><span data-course-done>0</span>`,
    `<a data-continue="start" href="#">start</a>`,
    ...Array.from({ length: 8 }, (_, i) => `<a data-continue="${i + 1}" hidden href="#">m${i + 1}</a><span class="course-status" data-status="${i + 1}">Not started</span>`),
    `<div data-continue="done" hidden><p>You've completed every module.</p><a href="/first-year-guide/learn/certificate/" data-done-cert>Get your certificate</a></div>`,
    `<div data-cert="locked">locked</div><div data-cert="ready" hidden>ready</div><div data-cert="published" hidden><a href="/x" data-cert-link>view</a></div><div data-cert="unpublished" hidden>un</div>`,
  ].join(""),
  "/first-year-guide/learn/module-3/": `<p data-module-done hidden>done</p><form data-complete-form></form>`,
  "/first-year-guide/learn/certificate/": `<p data-msg="invalid" hidden>bad</p><input name="name" value="" data-cert-name-input>`,
  "/first-year-guide/learn/delete/": `<form>delete?</form>`,
  "/first-year-guide/certificate/": `<p data-cert-name>Name</p><span data-cert-date>date</span><span data-cert-url>url</span>`,
  "/first-year-guide/check-inbox/": `<p>check</p>`,
  "/first-year-guide/error/": `<h1 data-error-page>That didn't work</h1>`,
};
const ASSETS = {
  fetch: async (req) => {
    const path = new URL(req.url).pathname;
    return PAGES[path] !== undefined
      ? new Response(PAGES[path], { status: 200, headers: { "Content-Type": "text/html" } })
      : new Response("<h1>404</h1>", { status: 404, headers: { "Content-Type": "text/html" } });
  },
};

// ── A fake API that records calls ───────────────────────────────────────────────
function makeApi(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    const u = new URL(url);
    // Contract v0.6: /v1/course/<slug>/<endpoint>. The key is the endpoint; the course
    // is recorded so tests can check it.
    const m = u.pathname.match(/^\/v1\/course\/([a-z0-9-]+)\/(.+)$/);
    if (!m) throw new Error(`fake API: unexpected path ${u.pathname}`);
    const key = `${init.method} ${m[2]}`;
    const call = { key, course: m[1], headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    const r = routes[key];
    if (!r) return new Response(JSON.stringify({ error: "no route" }), { status: 404 });
    const out = typeof r === "function" ? r(call) : r;
    if (out instanceof Response) return out; // a raw answer, e.g. a PDF
    const [status, data] = out;
    return new Response(data === undefined ? null : JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  };
  return { calls, fetch };
}

const ENV = { ASSETS, COURSE_API_BASE: "https://api.example.test", COURSE_PROXY_SECRET: "proxy-secret-for-tests" };

async function run(method, url, { routes = {}, form, cookie, origin, env = ENV, headers = {} } = {}) {
  const api = makeApi(routes);
  const waits = [];
  const h = new Headers(headers);
  if (cookie) h.set("Cookie", `${COOKIE}=${cookie}`);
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
  });
  await Promise.all(waits);
  return { res, html: await res.text(), calls: api.calls };
}

const loc = (res) => res.headers.get("Location");
const setCookie = (res) => res.headers.get("Set-Cookie") ?? "";
const me = (over = {}) => ({ modules: Array.from({ length: 8 }, (_, i) => ({ module: i + 1, viewed_at: null, completed_at: null })), completed_at: null, certificate: null, ...over });

// ── Consistency with the rest of the repo ───────────────────────────────────────
test("security headers equal public/_headers (/* and /first-year-guide/*)", () => {
  const text = readFileSync(join(ROOT, "public/_headers"), "utf8");
  const block = (path) => {
    const m = text.match(new RegExp(`^${path.replace(/[*/]/g, "\\$&")}\\n((?:  .*\\n?)+)`, "m"));
    assert.ok(m, `no ${path} block`);
    return Object.fromEntries(m[1].split("\n").filter((l) => /^  [A-Z]/.test(l)).map((l) => l.trim().split(/:\s(.+)/).slice(0, 2)));
  };
  const site = block("/*");
  const course = block("/first-year-guide/*");
  const expected = { ...site, ...course };
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) assert.equal(v, expected[k], k);
});

test("MODULES matches src/content/course/", () => {
  const n = readdirSync(join(ROOT, "src/content/course")).filter((f) => /^module-\d+\.md$/.test(f)).length;
  assert.equal(MODULES, n);
});

// Skips only for a plain pre-launch build; fails if a launch site.stage has no launch
// build in dist/, or the launch build lacks the course (so a missing dist can't pass).
test("built course pages carry every hook the router fills in", (t) => {
  const built = builtCourse("first-year-guide", { expected: true }); // Course 1 follows site.stage
  if (built.skip) return t.skip(built.skip);
  const dist = built.dir;
  const read = (p) => readFileSync(join(dist, p), "utf8");
  assert.match(read("index.html"), /data-course-src/);
  for (const m of ["busy", "signin", "invalid", "unavailable"]) assert.match(read("index.html"), new RegExp(`data-msg="${m}"`));
  assert.match(read("verify/index.html"), /data-token/);
  assert.match(read("unsubscribe/index.html"), /data-token/);
  const dash = read("learn/index.html");
  for (const h of ["data-course-progress", "data-course-done", 'data-continue="start"', 'data-continue="done"', "data-cert-link", "data-done-cert"]) assert.ok(dash.includes(h), h);
  for (let n = 1; n <= MODULES; n++) {
    assert.ok(dash.includes(`data-status="${n}"`) && dash.includes(`data-continue="${n}"`), `module ${n}`);
    const page = read(`learn/module-${n}/index.html`);
    assert.match(page, /data-module-done/);
    assert.match(page, /data-complete-form/);
    assert.ok(page.includes(`action="/first-year-guide/learn/module-${n}/complete"`));
  }
  for (const s of ["locked", "ready", "published", "unpublished"]) assert.ok(dash.includes(`data-cert="${s}"`), s);
  const cert = read("certificate/index.html");
  for (const h of ["data-cert-name", "data-cert-date", "data-cert-url"]) assert.ok(cert.includes(h), h);
  assert.match(cert, /noindex/);
  assert.doesNotMatch(read("index.html"), /<script(?![^>]*application\/ld\+json)/, "no script on the landing page");
});

// ── Sign-up ──────────────────────────────────────────────────────────────────────
const SIGNUP = { email: "learner@example.com", send_course: "1", src: "partner_1", website: "" };

test("sign-up forwards with proxy key, site base, client IP and src; answers check-inbox", async () => {
  const { res, calls } = await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, routes: { "POST signup": [202, {}] } });
  assert.equal(res.status, 303);
  assert.equal(loc(res), `${PROD}/first-year-guide/check-inbox/`);
  assert.equal(calls.length, 1);
  const h = calls[0].headers;
  assert.equal(h.get("X-Course-Proxy-Key"), ENV.COURSE_PROXY_SECRET);
  assert.equal(h.get("X-Course-Site-Base"), PROD);
  assert.equal(h.get("X-Course-Client-IP"), "203.0.113.7");
  assert.deepEqual(calls[0].body, { email: "learner@example.com", marketing_consent: false, src: "partner_1" });
});

test("sign-up: marketing consent only when ticked", async () => {
  const { calls } = await run("POST", `${PROD}/first-year-guide/signup`, { form: { ...SIGNUP, marketing: "1" }, routes: { "POST signup": [202, {}] } });
  assert.equal(calls[0].body.marketing_consent, true);
});

test("sign-up on a preview host is always src=test", async () => {
  const { calls } = await run("POST", `${PREVIEW}/first-year-guide/signup`, { form: SIGNUP, routes: { "POST signup": [202, {}] } });
  assert.equal(calls[0].body.src, "test");
  assert.equal(calls[0].headers.get("X-Course-Site-Base"), PREVIEW);
});

test("no enumeration: a new and a known address get the same answer", async () => {
  const a = await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, routes: { "POST signup": [202, {}] } });
  const b = await run("POST", `${PROD}/first-year-guide/signup`, { form: { ...SIGNUP, email: "known@example.com" }, routes: { "POST signup": [202, {}] } });
  assert.equal(a.res.status, b.res.status);
  assert.equal(loc(a.res), loc(b.res));
  assert.equal(a.html, b.html);
});

test("honeypot: nothing is forwarded, the answer looks the same", async () => {
  const { res, calls } = await run("POST", `${PROD}/first-year-guide/signup`, { form: { ...SIGNUP, website: "http://spam" } });
  assert.equal(calls.length, 0);
  assert.equal(loc(res), `${PROD}/first-year-guide/check-inbox/`);
});

test("sign-up rate limit goes back to the form with ?busy", async () => {
  const { res } = await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, routes: { "POST signup": [429, {}] } });
  assert.equal(loc(res), `${PROD}/first-year-guide/?busy=1#signup`);
});

test("sign-up without the course box or with a bad address is not forwarded", async () => {
  for (const form of [{ ...SIGNUP, send_course: "" }, { ...SIGNUP, email: "not-an-email" }]) {
    const { res, calls } = await run("POST", `${PROD}/first-year-guide/signup`, { form });
    assert.equal(calls.length, 0);
    assert.equal(loc(res), `${PROD}/first-year-guide/?invalid=1#signup`);
  }
});

test("POST from another origin is refused (CSRF)", async () => {
  const { res, calls } = await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, origin: "https://evil.example" });
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test("API not configured or down: the form says so, nothing breaks", async () => {
  const a = await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, env: { ASSETS } });
  assert.equal(loc(a.res), `${PROD}/first-year-guide/?unavailable=1#signup`);
  const b = await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, routes: { "POST signup": [500, {}] } });
  assert.equal(loc(b.res), `${PROD}/first-year-guide/?unavailable=1#signup`);
});

test("landing page: ?src fills the hidden field, messages are shown on request", async () => {
  const { html } = await run("GET", `${PROD}/first-year-guide/?src=partner_1&busy=1`);
  assert.match(html, /value="partner_1" data-course-src/);
  assert.match(html, /<p data-msg="busy">/);
  assert.match(html, /<p data-msg="signin" hidden>/);
  const bad = await run("GET", `${PROD}/first-year-guide/?src=%3Cscript%3E`);
  assert.match(bad.html, /value="" data-course-src/);
});

// ── Verify, access ───────────────────────────────────────────────────────────────
test("opening a verify link consumes nothing (scanner-safe)", async () => {
  const { res, html, calls } = await run("GET", `${PROD}/first-year-guide/verify/?token=${TOKEN}`);
  assert.equal(calls.length, 0);
  assert.equal(res.status, 200);
  assert.ok(html.includes(`value="${TOKEN}"`));
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  assert.equal(res.headers.get("Referrer-Policy"), "same-origin");
});

// Regression (2026-12-11, first real sign-up): under Referrer-Policy no-referrer a
// browser sends "Origin: null" on a same-origin form POST, so the CSRF check refused
// every sign-up with 403. The policy on course pages must let the real Origin through
// on same-origin POSTs while sending no referrer to other sites.
test("course pages' referrer policy keeps Origin on our own form POSTs", () => {
  const policy = SECURITY_HEADERS["Referrer-Policy"];
  assert.notEqual(policy, "no-referrer");
  assert.ok(["same-origin", "strict-origin", "strict-origin-when-cross-origin"].includes(policy), policy);
});

test("a POST with Origin: null (what no-referrer pages send) is refused", async () => {
  const { res, calls } = await run("POST", `${PROD}/first-year-guide/signup`, { form: { email: "learner@example.com", send_course: "1" }, origin: "null" });
  assert.equal(res.status, 403);
  assert.equal(calls.length, 0);
});

test("verify POST sets the course cookie and opens the course", async () => {
  const { res, calls } = await run("POST", `${PROD}/first-year-guide/verify`, {
    form: { token: TOKEN }, routes: { "POST verify": [200, { access_token: "acc_ABCDEFGHIJKLMNOPQRST", max_age: 31536000 }] },
  });
  assert.deepEqual(calls[0].body, { token: TOKEN });
  assert.equal(loc(res), `${PROD}/first-year-guide/learn/`);
  const c = setCookie(res);
  assert.match(c, /^rw_course=acc_ABCDEFGHIJKLMNOPQRST; /);
  for (const flag of ["Path=/first-year-guide/", "Max-Age=31536000", "HttpOnly", "Secure", "SameSite=Lax"]) assert.ok(c.includes(flag), flag);
});

test("expired or reused verify token: link-expired, no cookie", async () => {
  for (const reason of ["expired", "used", "invalid"]) {
    const { res } = await run("POST", `${PROD}/first-year-guide/verify`, { form: { token: TOKEN }, routes: { "POST verify": [410, { reason }] } });
    assert.equal(loc(res), `${PROD}/first-year-guide/link-expired/`);
    assert.equal(setCookie(res), "");
  }
});

test("access link: valid sets the cookie, invalid asks to sign in again", async () => {
  const ok = await run("GET", `${PROD}/first-year-guide/access?token=${TOKEN}`, { routes: { "POST session": [200, { access_token: TOKEN, max_age: 31536000 }] } });
  assert.equal(loc(ok.res), `${PROD}/first-year-guide/learn/`);
  assert.match(setCookie(ok.res), /HttpOnly/);
  const bad = await run("GET", `${PROD}/first-year-guide/access?token=${TOKEN}`, { routes: { "POST session": [401, {}] } });
  assert.equal(loc(bad.res), `${PROD}/first-year-guide/?signin=1#signup`);
});

// ── Gated pages ──────────────────────────────────────────────────────────────────
test("course pages without a cookie redirect to sign-in", async () => {
  const { res, calls } = await run("GET", `${PROD}/first-year-guide/learn/module-3/`);
  assert.equal(calls.length, 0);
  assert.equal(loc(res), `${PROD}/first-year-guide/?signin=1#signup`);
});

test("an expired session clears the cookie", async () => {
  const { res } = await run("GET", `${PROD}/first-year-guide/learn/`, { cookie: TOKEN, routes: { "GET me": [401, {}] } });
  assert.equal(loc(res), `${PROD}/first-year-guide/?signin=1#signup`);
  assert.match(setCookie(res), /Max-Age=0/);
});

test("dashboard shows each module's state, progress, where to continue and the certificate", async () => {
  const data = me();
  data.modules[0].completed_at = "2026-12-16T10:00:00Z";
  data.modules[0].viewed_at = "2026-12-16T09:00:00Z";
  data.modules[1].viewed_at = "2026-12-17T09:00:00Z";
  const { res, html, calls } = await run("GET", `${PROD}/first-year-guide/learn/`, { cookie: TOKEN, routes: { "GET me": [200, data] } });
  assert.equal(calls[0].headers.get("Authorization"), `Bearer ${TOKEN}`);
  assert.match(html, /class="course-status is-complete" data-status="1">Complete</);
  assert.match(html, /class="course-status is-progress" data-status="2">In progress</);
  assert.match(html, /class="course-status" data-status="3">Not started</);
  assert.match(html, /value="1"/);
  assert.match(html, /<a data-continue="2" href="#">/);
  assert.match(html, /<a data-continue="start" href="#" hidden>/);
  assert.match(html, /<div data-cert="locked">/);
  assert.equal(res.headers.get("Cache-Control"), "private, no-store");
  assert.match(setCookie(res), /Max-Age=31536000/); // renewed on use
});

test("all modules done with a published certificate", async () => {
  const data = me({ completed_at: "2026-12-20T10:00:00Z", certificate: { id: CERT, name: "Ann Lee", published: true } });
  data.modules.forEach((m) => { m.viewed_at = m.completed_at = "2026-12-20T10:00:00Z"; });
  const { html } = await run("GET", `${PROD}/first-year-guide/learn/`, { cookie: TOKEN, routes: { "GET me": [200, data] } });
  assert.match(html, /<div data-continue="done">/);
  assert.match(html, /<div data-cert="published">/);
  assert.ok(html.includes(`href="/first-year-guide/certificate/${CERT}/" data-cert-link`));
  assert.ok(html.includes(`href="/first-year-guide/certificate/${CERT}/" data-done-cert`));
});

test("all modules done, no certificate yet: the button goes to the name form", async () => {
  const data = me({ completed_at: "2026-12-20T10:00:00Z" });
  data.modules.forEach((m) => { m.viewed_at = m.completed_at = "2026-12-20T10:00:00Z"; });
  const { html } = await run("GET", `${PROD}/first-year-guide/learn/`, { cookie: TOKEN, routes: { "GET me": [200, data] } });
  assert.match(html, /<div data-continue="done">/);
  assert.ok(html.includes(`href="/first-year-guide/learn/certificate/" data-done-cert`));
  assert.match(html, /<div data-cert="ready">/);
});

test("viewing a module records it; a completed module shows as done", async () => {
  const data = me();
  data.modules[2].completed_at = "2026-12-18T10:00:00Z";
  const { html, calls } = await run("GET", `${PROD}/first-year-guide/learn/module-3/`, {
    cookie: TOKEN, routes: { "GET me": [200, data], "POST progress": [200, data] },
  });
  assert.deepEqual(calls.find((c) => c.key === "POST progress").body, { module: 3, event: "viewed" });
  assert.match(html, /<p data-module-done(="")?>/);
  assert.match(html, /<form data-complete-form(="")? hidden>/);
});

test("mark complete goes to the next module, the last one to the dashboard", async () => {
  const a = await run("POST", `${PROD}/first-year-guide/learn/module-3/complete`, { cookie: TOKEN, form: {}, routes: { "POST progress": [200, me()] } });
  assert.deepEqual(a.calls[0].body, { module: 3, event: "completed" });
  assert.equal(loc(a.res), `${PROD}/first-year-guide/learn/module-4/`);
  const b = await run("POST", `${PROD}/first-year-guide/learn/module-8/complete`, { cookie: TOKEN, form: {}, routes: { "POST progress": [200, me()] } });
  assert.equal(loc(b.res), `${PROD}/first-year-guide/learn/`);
  const c = await run("POST", `${PROD}/first-year-guide/learn/module-9/complete`, { cookie: TOKEN, form: {} });
  assert.equal(c.res.status, 404);
});

// ── Certificate ──────────────────────────────────────────────────────────────────
test("certificate form only after completion", async () => {
  const { res } = await run("GET", `${PROD}/first-year-guide/learn/certificate/`, { cookie: TOKEN, routes: { "GET me": [200, me()] } });
  assert.equal(loc(res), `${PROD}/first-year-guide/learn/`);
});

test("publishing a certificate redirects to its page; a bad name is refused", async () => {
  const ok = await run("POST", `${PROD}/first-year-guide/learn/certificate`, { cookie: TOKEN, form: { name: "  Ann   Lee " }, routes: { "POST certificate": [200, { id: CERT }] } });
  assert.deepEqual(ok.calls[0].body, { name: "Ann Lee" });
  assert.equal(loc(ok.res), `${PROD}/first-year-guide/certificate/${CERT}/`);
  const bad = await run("POST", `${PROD}/first-year-guide/learn/certificate`, { cookie: TOKEN, form: { name: "x".repeat(81) } });
  assert.equal(bad.calls.length, 0);
  assert.equal(loc(bad.res), `${PROD}/first-year-guide/learn/certificate/?invalid=1`);
});

test("public certificate page: proxy key, escaped name, not-found when gone", async () => {
  const ok = await run("GET", `${PROD}/first-year-guide/certificate/${CERT}/`, {
    routes: { [`GET certificate/${CERT}`]: [200, { name: "<b>Ann</b>", course_title: "x", completed_on: "2026-12-20" }] },
  });
  assert.equal(ok.calls[0].headers.get("X-Course-Proxy-Key"), ENV.COURSE_PROXY_SECRET);
  assert.ok(ok.html.includes("&lt;b&gt;Ann&lt;/b&gt;"));
  assert.ok(ok.html.includes("December 20, 2026"));
  assert.ok(ok.html.includes(`receiptwhere.com/first-year-guide/certificate/${CERT}/`));
  const gone = await run("GET", `${PROD}/first-year-guide/certificate/${CERT}/`, { routes: { [`GET certificate/${CERT}`]: [404, {}] } });
  assert.equal(gone.res.status, 404);
  const template = await run("GET", `${PROD}/first-year-guide/certificate/`);
  assert.equal(template.res.status, 404);
});

// Regression (C1 follow-up, 2026-12-12): real ids are token_urlsafe (22 characters,
// may hold "-" and "_"). Every such id must reach the API, and each view must ask the
// API again (no caching), so an unpublished certificate shows the API's 404.
test("certificate ids with - and _ reach the API; published then unpublished, both live and uncached", async () => {
  const id = "Ab-cd_EF0123456789xyz_";
  assert.equal(id.length, 22);
  let published = true;
  const routes = { [`GET certificate/${id}`]: () => (published ? [200, { name: "Ann Lee", course_title: "x", completed_on: "2026-12-20" }] : [404, {}]) };
  const before = await run("GET", `${PROD}/first-year-guide/certificate/${id}/`, { routes });
  assert.equal(before.calls.length, 1);
  assert.equal(before.res.status, 200);
  assert.equal(before.res.headers.get("Cache-Control"), "private, no-store");
  published = false;
  for (const path of [`${id}/`, id]) {
    const after = await run("GET", `${PROD}/first-year-guide/certificate/${path}`, { routes });
    assert.equal(after.calls.length, 1, path);
    assert.equal(after.calls[0].key, `GET certificate/${id}`, path);
    assert.equal(after.res.status, 404, path);
    assert.equal(after.res.headers.get("Cache-Control"), "private, no-store", path);
  }
});

// ── The certificate PDF (contract v0.7; Chat, 2026-12-22) ────────────────────────
const PDF = "%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n";
const pdfAnswer = (body = PDF, headers = {}) => () =>
  new Response(body, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Length": String(body.length), "Cache-Control": "public, max-age=3600", ...headers } });
const PDF_URL = `${PROD}/first-year-guide/certificate/${CERT}.pdf`;

/** An error answer for the PDF path: the course error page, 503, never a PDF. */
function assertPdf503(r, label) {
  assert.equal(r.res.status, 503, label);
  assert.ok(r.html.includes("data-error-page"), label);
  assert.ok(!/pdf/i.test(r.res.headers.get("Content-Type") ?? ""), label);
  assert.equal(r.res.headers.get("Content-Disposition"), null, label);
  assert.equal(r.res.headers.get("Cache-Control"), "private, no-store", label);
  assert.equal(r.res.headers.get("X-Robots-Tag"), "noindex, nofollow", label);
}

test("certificate PDF, published: the API's PDF passed through inline, uncached, noindex", async () => {
  const r = await run("GET", PDF_URL, { routes: { [`GET certificate/${CERT}.pdf`]: pdfAnswer() } });
  assert.equal(r.res.status, 200);
  assert.equal(r.html, PDF);
  assert.equal(r.res.headers.get("Content-Type"), "application/pdf");
  assert.equal(r.res.headers.get("Content-Disposition"), `inline; filename="ReceiptWhere-certificate-${CERT}.pdf"`);
  assert.equal(r.res.headers.get("Content-Length"), String(PDF.length));
  assert.equal(r.res.headers.get("Cache-Control"), "private, no-store"); // not the API's public caching
  assert.equal(r.res.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(r.res.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].course, "first-year-guide");
  assert.equal(r.calls[0].headers.get("X-Course-Proxy-Key"), ENV.COURSE_PROXY_SECRET);
  assert.equal(r.calls[0].headers.get("Accept"), "application/pdf");
  assert.equal(r.calls[0].headers.get("X-Course-Site-Base"), PROD); // the request origin: the PDF prints the address from it
  assert.equal(r.calls[0].headers.get("Authorization"), null); // public, like the certificate page
  // HEAD and a trailing slash take the same route.
  const head = await run("HEAD", PDF_URL, { routes: { [`GET certificate/${CERT}.pdf`]: pdfAnswer() } });
  assert.equal(head.res.status, 200);
  assert.equal(head.res.headers.get("Content-Type"), "application/pdf");
});

test("certificate PDF, unpublished or deleted, and unknown: 404 with noindex", async () => {
  let published = true;
  const routes = { [`GET certificate/${CERT}.pdf`]: () => (published ? pdfAnswer()() : [404, { code: "certificate_not_found" }]) };
  assert.equal((await run("GET", PDF_URL, { routes })).res.status, 200);
  published = false; // each request asks the API again: nothing is cached
  for (const [label, url, r] of [
    ["unpublished", PDF_URL, routes],
    ["gone (410)", PDF_URL, { [`GET certificate/${CERT}.pdf`]: [410, {}] }],
    ["unknown", `${PROD}/first-year-guide/certificate/abcdefghijklmnop.pdf`, {}],
  ]) {
    const res = await run("GET", url, { routes: r });
    assert.equal(res.res.status, 404, label);
    assert.equal(res.calls.length, 1, label);
    assert.equal(res.res.headers.get("X-Robots-Tag"), "noindex, nofollow", label);
    assert.equal(res.res.headers.get("Cache-Control"), "private, no-store", label);
    assert.ok(!/pdf/i.test(res.res.headers.get("Content-Type") ?? ""), label);
  }
  // Ids the API could never issue do not reach it.
  for (const bad of ["short.pdf", `${CERT}.PDF`, `${CERT}.pdf.pdf`, `..%2F${CERT}.pdf`, `${CERT}/x.pdf`]) {
    const res = await run("GET", `${PROD}/first-year-guide/certificate/${bad}`);
    assert.equal(res.res.status, 404, bad);
    assert.equal(res.calls.length, 0, bad);
  }
});

test("certificate PDF, API down, failing or sending a broken PDF: the course 503 page, never a PDF", async () => {
  const key = `GET certificate/${CERT}.pdf`;
  const cases = {
    "unreachable": () => { throw new TypeError("network"); },
    "500": [500, {}],
    "503": [503, {}],
    "proxy key refused": [401, { code: "course_proxy_key" }],
    "403": [403, {}],
    "200 but JSON": [200, { id: CERT }],
    "200 but empty": pdfAnswer(""),
    "200 but cut short": pdfAnswer(PDF.slice(0, 30), { "Content-Length": String(PDF.length) }),
    "200 but no trailer": pdfAnswer(PDF.replace("%%EOF", "")),
    "200 but not a PDF": pdfAnswer("<html>hi</html>%%EOF"),
  };
  for (const [label, answer] of Object.entries(cases)) {
    assertPdf503(await run("GET", PDF_URL, { routes: { [key]: answer } }), label);
  }
  // A body that breaks off mid-transfer.
  const broken = () => new Response(new ReadableStream({
    start(ctrl) { ctrl.enqueue(new TextEncoder().encode("%PDF-1.7\n")); ctrl.error(new Error("reset")); },
  }), { status: 200, headers: { "Content-Type": "application/pdf" } });
  assertPdf503(await run("GET", PDF_URL, { routes: { [key]: broken } }), "stream reset");
  // Not configured (no API base): the same.
  assertPdf503(await run("GET", PDF_URL, { env: { ASSETS } }), "not configured");
});

// ── Link forms (contract v0.5) ───────────────────────────────────────────────────
test("verify and unsubscribe links work with and without the trailing slash, token kept", async () => {
  for (const path of ["verify/", "verify", "unsubscribe/", "unsubscribe"]) {
    const { res, html, calls } = await run("GET", `${PROD}/first-year-guide/${path}?token=${TOKEN}`);
    assert.equal(res.status, 200, path);
    assert.equal(calls.length, 0, path);
    assert.ok(html.includes(`value="${TOKEN}"`), path);
  }
});

test("one-click POST at /unsubscribe/ (slash form, from the email header) answers 200, no redirect", async () => {
  const { res, calls } = await run("POST", `${PROD}/first-year-guide/unsubscribe/?token=${TOKEN}`, {
    origin: "", form: { "List-Unsubscribe": "One-Click" }, routes: { "POST unsubscribe": [200, {}] },
  });
  assert.equal(res.status, 200);
  assert.equal(loc(res), null);
  assert.deepEqual(calls[0].body, { token: TOKEN });
});

test("one-click POST never gets a redirect, not even when the API is down", async () => {
  for (const env of [{ ASSETS }, ENV]) {
    const { res } = await run("POST", `${PROD}/first-year-guide/unsubscribe/?token=${TOKEN}`, {
      env, origin: "", form: { "List-Unsubscribe": "One-Click" }, routes: { "POST unsubscribe": [500, {}] },
    });
    assert.equal(res.status, 503);
    assert.equal(loc(res), null);
  }
  const bad = await run("POST", `${PROD}/first-year-guide/unsubscribe/?token=x`, { origin: "", form: { "List-Unsubscribe": "One-Click" } });
  assert.equal(bad.res.status, 400);
  assert.equal(loc(bad.res), null);
});

// ── Unsubscribe, delete ──────────────────────────────────────────────────────────
test("unsubscribe link opens a confirm page; the POST unsubscribes", async () => {
  const page = await run("GET", `${PROD}/first-year-guide/unsubscribe/?token=${TOKEN}`);
  assert.equal(page.calls.length, 0);
  const post = await run("POST", `${PROD}/first-year-guide/unsubscribe`, { form: { token: TOKEN }, routes: { "POST unsubscribe": [200, {}] } });
  assert.equal(loc(post.res), `${PROD}/first-year-guide/unsubscribed/`);
});

test("RFC 8058 one-click unsubscribe works without an Origin; other cross-site POSTs do not", async () => {
  const one = await run("POST", `${PROD}/first-year-guide/unsubscribe?token=${TOKEN}`, {
    origin: "", form: { "List-Unsubscribe": "One-Click" }, routes: { "POST unsubscribe": [200, {}] },
  });
  assert.equal(one.res.status, 200);
  assert.deepEqual(one.calls[0].body, { token: TOKEN });
  const other = await run("POST", `${PROD}/first-year-guide/unsubscribe`, { origin: "", form: { token: TOKEN } });
  assert.equal(other.res.status, 403);
});

test("delete removes the data and the cookie", async () => {
  const { res, calls } = await run("POST", `${PROD}/first-year-guide/learn/delete`, { cookie: TOKEN, form: {}, routes: { "POST delete": [200, {}] } });
  assert.equal(calls[0].key, "POST delete");
  assert.equal(loc(res), `${PROD}/first-year-guide/deleted/`);
  assert.match(setCookie(res), /Max-Age=0/);
});

// ── A failed API call is never shown as success (Chat, 2026-12-12) ───────────────
// Regression: the 11 Dec run could not tell from the pages whether unpublish,
// unsubscribe and delete reached the API. Every failure now ends on the error page
// with an error status; only a 200 from the API leads to the success page.
const isErrorPage = ({ res, html }) => res.status >= 400 && loc(res) === null && html.includes("data-error-page");

test("unsubscribe form: a refused or failed call shows the error page, not /unsubscribed/", async () => {
  for (const [status, expect] of [[400, 400], [404, 400], [410, 400], [401, 502], [403, 502], [500, 503]]) {
    const r = await run("POST", `${PROD}/first-year-guide/unsubscribe`, { form: { token: TOKEN }, routes: { "POST unsubscribe": [status, {}] } });
    assert.equal(r.calls.length, 1, String(status));
    assert.ok(isErrorPage(r), String(status));
    assert.equal(r.res.status, expect, String(status));
  }
  const down = await run("POST", `${PROD}/first-year-guide/unsubscribe`, { env: { ASSETS }, form: { token: TOKEN } });
  assert.ok(isErrorPage(down));
});

test("unpublish: 200 goes to the dashboard, any other failure shows the error page", async () => {
  const ok = await run("POST", `${PROD}/first-year-guide/learn/certificate/unpublish`, { cookie: TOKEN, form: {}, routes: { "POST certificate/unpublish": [200, {}] } });
  assert.equal(ok.calls[0].key, "POST certificate/unpublish");
  assert.equal(loc(ok.res), `${PROD}/first-year-guide/learn/`);
  for (const status of [403, 404, 409, 500]) {
    const r = await run("POST", `${PROD}/first-year-guide/learn/certificate/unpublish`, { cookie: TOKEN, form: {}, routes: { "POST certificate/unpublish": [status, {}] } });
    assert.ok(isErrorPage(r), String(status));
  }
});

test("delete: any failure shows the error page and keeps the cookie", async () => {
  for (const status of [403, 404, 500]) {
    const r = await run("POST", `${PROD}/first-year-guide/learn/delete`, { cookie: TOKEN, form: {}, routes: { "POST delete": [status, {}] } });
    assert.ok(isErrorPage(r), String(status));
    assert.equal(setCookie(r.res), "");
  }
});

test("verify: only 410 means link-expired; other failures show the error page", async () => {
  for (const status of [400, 401, 500]) {
    const r = await run("POST", `${PROD}/first-year-guide/verify`, { form: { token: TOKEN }, routes: { "POST verify": [status, {}] } });
    assert.ok(isErrorPage(r), String(status));
    assert.equal(setCookie(r.res), "");
  }
});

test("access link: a failure other than 401/410 shows the error page", async () => {
  const r = await run("GET", `${PROD}/first-year-guide/access?token=${TOKEN}`, { routes: { "POST session": [500, {}] } });
  assert.ok(isErrorPage(r));
});

test("a refused proxy key is an error, never 'please sign in again'", async () => {
  const refused = { error: { code: "course_proxy_key" } };
  for (const [method, path, key, cookie] of [
    ["POST", "learn/delete", "POST delete", TOKEN],
    ["POST", "learn/certificate/unpublish", "POST certificate/unpublish", TOKEN],
    ["GET", `access?token=${TOKEN}`, "POST session", undefined],
  ]) {
    const r = await run(method, `${PROD}/first-year-guide/${path}`, { cookie, form: method === "POST" ? {} : undefined, routes: { [key]: [401, refused] } });
    assert.ok(isErrorPage(r), path);
    assert.equal(setCookie(r.res), "", path);
  }
});

test("the error page is not cached and carries the security headers", async () => {
  const r = await run("POST", `${PROD}/first-year-guide/learn/delete`, { cookie: TOKEN, form: {}, routes: { "POST delete": [500, {}] } });
  assert.equal(r.res.headers.get("Cache-Control"), "private, no-store");
  assert.match(r.res.headers.get("Content-Security-Policy"), /script-src 'none'/);
});

// ── Every response ───────────────────────────────────────────────────────────────
test("every response carries the security headers (no script, same-origin forms)", async () => {
  const results = [
    await run("GET", `${PROD}/first-year-guide/`),
    await run("GET", `${PROD}/first-year-guide/check-inbox/`),
    await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, routes: { "POST signup": [202, {}] } }),
    await run("PUT", `${PROD}/first-year-guide/`),
  ];
  for (const { res } of results) {
    assert.match(res.headers.get("Content-Security-Policy"), /script-src 'none'/);
    assert.match(res.headers.get("Content-Security-Policy"), /form-action 'self'/);
  }
});

// ── Search (Chat, 2026-12-13): only the landing page may be indexed ─────────────
test("every course response but the landing page carries X-Robots-Tag noindex, nofollow", async () => {
  const personal = [
    await run("GET", `${PROD}/first-year-guide/learn/`),                       // redirect to sign-in
    await run("GET", `${PROD}/first-year-guide/learn/module-3/`, { cookie: TOKEN, routes: { "GET me": [200, me()], "POST progress": [200, me()] } }),
    await run("GET", `${PROD}/first-year-guide/verify/?token=${TOKEN}`),
    await run("GET", `${PROD}/first-year-guide/unsubscribe/?token=${TOKEN}`),
    await run("POST", `${PROD}/first-year-guide/unsubscribe/?token=${TOKEN}`, { origin: "", form: { "List-Unsubscribe": "One-Click" }, routes: { "POST unsubscribe": [200, {}] } }), // plain text
    await run("GET", `${PROD}/first-year-guide/check-inbox/`),
    await run("GET", `${PROD}/first-year-guide/certificate/${CERT}/`, { routes: { [`GET certificate/${CERT}`]: [404, {}] } }),
    await run("GET", `${PROD}/first-year-guide/access?token=${TOKEN}`, { routes: { "POST session": [401, {}] } }),
    await run("POST", `${PROD}/first-year-guide/signup`, { form: SIGNUP, routes: { "POST signup": [202, {}] } }),
    await run("POST", `${PROD}/first-year-guide/learn/delete`, { cookie: TOKEN, form: {}, routes: { "POST delete": [200, {}] } }),
    await run("PUT", `${PROD}/first-year-guide/learn/`),
  ];
  for (const { res } of personal) assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow", res.url || String(res.status));
  for (const url of [`${PROD}/first-year-guide/`, `${PROD}/first-year-guide`, `${PROD}/first-year-guide/?src=partner_1`]) {
    const { res } = await run("GET", url);
    assert.equal(res.headers.get("X-Robots-Tag"), null, url);
  }
  // On a *.pages.dev host (previews, production alias) the landing page is noindex too.
  const alias = await run("GET", `${PREVIEW}/first-year-guide/`);
  assert.equal(alias.res.headers.get("X-Robots-Tag"), "noindex, nofollow");
});

test("public/_headers repeats the course noindex rule for every personal path of every course", () => {
  const text = readFileSync(join(ROOT, "public/_headers"), "utf8");
  for (const slug of Object.keys(COURSES)) {
    for (const p of PERSONAL_PATHS) {
      assert.match(text, new RegExp(`^/${slug}/${p.replace(/[*/]/g, "\\$&")}\\n  X-Robots-Tag: noindex, nofollow$`, "m"), `/${slug}/${p}`);
    }
  }
  assert.doesNotMatch(text, /^\s+! X-Robots-Tag/m);
});

// ── Units ────────────────────────────────────────────────────────────────────────
test("continue where you left off: the most recently opened unfinished module", () => {
  const data = me();
  data.modules[0].viewed_at = "2026-12-16T09:00:00Z";
  data.modules[4].viewed_at = "2026-12-18T09:00:00Z";
  assert.equal(learnerState(data).next, "5");
  assert.equal(learnerState(me()).next, "start");
});

test("src codes are short and plain", () => {
  assert.equal(sanitizeSrc("partner_1"), "partner_1");
  assert.equal(sanitizeSrc("a b"), null);
  assert.equal(sanitizeSrc("x".repeat(65)), null);
  assert.equal(formatDate("2026-12-20"), "December 20, 2026");
});
