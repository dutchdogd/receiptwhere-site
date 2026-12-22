// The courses' edge layer (Cloudflare Pages Functions), per docs/course/api-contract.md
// v0.7.1. For one course at a time (course-edge/courses.js): it serves the static course
// pages, checks the access cookie, writes each learner's state into the HTML with
// HTMLRewriter (no script in the page), and forwards forms to receiptwhere-api with the
// proxy key, under /v1/course/<slug>/.
//
// Never logs: there is no console output in this file. Tokens, email addresses and
// IP addresses only pass through.
//
// Runtime pieces come in through `rt` so the tests can run under Node:
//   rt.fetch, rt.HTMLRewriter, rt.waitUntil
import { SECURITY_HEADERS, robotsTag } from "./headers.js";
import { COURSE1, itemSlug } from "./courses.js";

// Course 1's values, kept as exports (tests and older callers).
export const BASE = COURSE1.base;
export const COOKIE = COURSE1.cookie;
export const MODULES = COURSE1.items; // checked against src/content/course/ by the tests
export const COOKIE_MAX_AGE = 31536000; // 12 months, renewed on use (Privacy Policy section 9)
export const PROD_HOST = "receiptwhere.com";

const TOKEN_RE = /^[A-Za-z0-9_-]{16,256}$/;
const CERT_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const CERT_PDF_RE = /^\/certificate\/([A-Za-z0-9_-]{16,64})\.pdf$/;
const SRC_RE = /^[A-Za-z0-9_-]{1,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Unavailable extends Error {}

export async function handle(request, env, rt, course = COURSE1) {
  const url = new URL(request.url);
  const B = course.base;
  const sub = url.pathname.slice(B.length).replace(/\/+$/, "");
  return robots(await respond(request, env, rt, course, url, B, sub), sub, url.hostname);
}

/** Only the landing page may be indexed (course-edge/headers.js, robotsTag). */
function robots(res, sub, hostname) {
  const tag = robotsTag(sub, hostname);
  if (tag) res.headers.set("X-Robots-Tag", tag);
  return res;
}

async function respond(request, env, rt, course, url, B, sub) {
  const method = request.method === "HEAD" ? "GET" : request.method;
  if (method !== "GET" && method !== "POST") {
    return secure(new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, POST" } }));
  }
  const c = { request, env, rt, url, course, B, api: apiClient(request, env, rt, url, course) };
  try {
    return secure(method === "POST" ? await post(c, sub) : await get(c, sub));
  } catch (e) {
    if (!(e instanceof Unavailable)) throw e;
    // The certificate PDF gets the course error page (503), never an empty or partial PDF.
    if (sub.startsWith("/certificate/") && !CERT_PDF_RE.test(sub)) return secure(text("This certificate can't be shown right now. Please try again later.", 503), true);
    // Sign-up and the landing page show "unavailable" next to the form.
    if (sub === "" || sub === "/signup") return secure(redirect(url, `${B}/?unavailable=1#signup`), true);
    // Everything else: an error page with an error status, never a page that looks
    // like success (Chat, 2026-12-12).
    return secure(await errorPage(c, 503), true);
  }
}

/** The course's error page (`<base>/error/`) with an error status. */
async function errorPage(c, status) {
  const res = await c.env.ASSETS.fetch(new Request(new URL(`${c.B}/error/`, c.url).toString(), { method: "GET" }));
  if (!res.ok) return text("We couldn't complete your request. Please try again in a few minutes.", status);
  return noStore(new Response(res.body, { status, headers: res.headers }));
}

/** Item number for a /learn/<slug> path segment ("module-3", "final-project"), or 0. */
function itemFromSlug(course, slug) {
  for (let n = 1; n <= course.items; n++) if (itemSlug(course, n) === slug) return n;
  return 0;
}

// ── GET ──────────────────────────────────────────────────────────────────────────
async function get(c, sub) {
  const { B } = c;
  const q = c.url.searchParams;
  if (sub === "") return landing(c);
  if (sub === "/verify" || sub === "/unsubscribe") {
    const token = q.get("token") ?? "";
    if (!TOKEN_RE.test(token)) return redirect(c.url, `${B}/`);
    const page = await asset(c, `${B}${sub}/`);
    return noStore(rewrite(c, page).on("input[data-token]", { element: (e) => e.setAttribute("value", token) }).transform(page));
  }
  if (sub === "/access") {
    const token = q.get("token") ?? "";
    if (!TOKEN_RE.test(token)) return redirect(c.url, `${B}/?signin=1#signup`);
    const r = await c.api("POST", "session", { body: { token } });
    if (r.status === 200 && r.data?.access_token) {
      return setCookie(c, redirect(c.url, `${B}/learn/`), r.data.access_token, r.data.max_age);
    }
    if (r.status === 401 || r.status === 410) return redirect(c.url, `${B}/?signin=1#signup`);
    throw new Unavailable(`session ${r.status}`);
  }
  if (sub === "/learn" || sub.startsWith("/learn/")) return learn(c, sub.slice("/learn".length));
  if (sub === "/certificate") return notFound(c);
  const pdf = sub.match(CERT_PDF_RE);
  if (pdf) return certificatePdf(c, pdf[1]);
  if (sub.startsWith("/certificate/")) return certificate(c, sub.slice("/certificate/".length));
  return c.env.ASSETS.fetch(c.request);
}

async function landing(c) {
  const q = c.url.searchParams;
  const src = sanitizeSrc(q.get("src"));
  const msgs = new Set(["busy", "signin", "invalid", "unavailable"].filter((m) => q.has(m)));
  const page = await asset(c, `${c.B}/`);
  const rw = rewrite(c, page)
    .on("input[data-course-src]", { element: (e) => e.setAttribute("value", src ?? "") })
    .on("[data-msg]", { element: (e) => toggle(e, msgs.has(e.getAttribute("data-msg"))) });
  const res = rw.transform(page);
  return msgs.size || src ? noStore(res) : res;
}

async function learn(c, rest) {
  const { B, course } = c;
  const token = readCookie(c.request, course.cookie);
  if (!token) return redirect(c.url, `${B}/?signin=1#signup`);
  const me = await c.api("GET", "me", { bearer: token });
  if (me.status === 401) return clearCookie(c, redirect(c.url, `${B}/?signin=1#signup`));
  if (me.status !== 200 || !me.data) throw new Unavailable(`me ${me.status}`);
  const state = learnerState(me.data, course.items);
  let res;
  const item = rest.match(/^\/([a-z0-9-]+)$/) ? itemFromSlug(course, rest.slice(1)) : 0;
  if (rest === "") {
    res = dashboard(c, await asset(c, `${B}/learn/`), state);
  } else if (item) {
    c.rt.waitUntil?.(c.api("POST", "progress", { bearer: token, body: { module: item, event: "viewed" } }).catch(() => {}));
    const page = await asset(c, `${B}/learn/${itemSlug(course, item)}/`);
    const done = state.modules[item - 1].state === "complete";
    res = rewrite(c, page)
      .on("[data-module-done]", { element: (e) => toggle(e, done) })
      .on("form[data-complete-form]", { element: (e) => toggle(e, !done) })
      .transform(page);
  } else if (course.projectItem && rest === "/final-project/answers") {
    // The answer key opens only once the final project is marked complete.
    if (state.modules[course.projectItem - 1].state !== "complete") {
      return redirect(c.url, `${B}/learn/${itemSlug(course, course.projectItem)}/`);
    }
    res = await asset(c, `${B}/learn/final-project/answers/`);
  } else if (rest === "/certificate") {
    if (!state.completed) return redirect(c.url, `${B}/learn/`);
    const page = await asset(c, `${B}/learn/certificate/`);
    const invalid = c.url.searchParams.has("invalid");
    res = rewrite(c, page)
      .on("input[data-cert-name-input]", { element: (e) => e.setAttribute("value", state.certificate?.name ?? "") })
      .on('[data-msg="invalid"]', { element: (e) => toggle(e, invalid) })
      .transform(page);
  } else if (rest === "/delete") {
    res = await asset(c, `${B}/learn/delete/`);
  } else {
    return notFound(c);
  }
  return setCookie(c, noStore(res), token, COOKIE_MAX_AGE);
}

/** Item states, progress, where to continue, and the certificate panel. `items` counts
    every item, the final project included; the course is complete when all are. */
export function learnerState(me, items = MODULES) {
  const byNo = new Map((Array.isArray(me.modules) ? me.modules : []).map((m) => [Number(m.module), m]));
  const modules = [];
  for (let n = 1; n <= items; n++) {
    const m = byNo.get(n) ?? {};
    modules.push({ n, viewed_at: m.viewed_at ?? null, state: m.completed_at ? "complete" : m.viewed_at ? "progress" : "none" });
  }
  const done = modules.filter((m) => m.state === "complete").length;
  const inProgress = modules.filter((m) => m.state === "progress").sort((a, b) => String(b.viewed_at).localeCompare(String(a.viewed_at)));
  const firstOpen = modules.find((m) => m.state !== "complete");
  let next;
  if (!firstOpen) next = "done";
  else if (inProgress.length) next = String(inProgress[0].n); // where they left off
  else if (done === 0) next = "start";
  else next = String(firstOpen.n);
  const completed = Boolean(me.completed_at) || done === items;
  const cert = me.certificate && CERT_ID_RE.test(String(me.certificate.id)) ? me.certificate : null;
  const certState = !completed ? "locked" : !cert ? "ready" : cert.published ? "published" : "unpublished";
  return { modules, done, next, completed, certificate: cert, certState };
}

const STATUS = { none: ["Not started", "course-status"], progress: ["In progress", "course-status is-progress"], complete: ["Complete", "course-status is-complete"] };

function dashboard(c, page, s) {
  const rw = rewrite(c, page);
  for (const m of s.modules) {
    const [label, cls] = STATUS[m.state];
    rw.on(`[data-status="${m.n}"]`, { element: (e) => { e.setInnerContent(label); e.setAttribute("class", cls); } });
  }
  rw.on("progress[data-course-progress]", { element: (e) => e.setAttribute("value", String(s.done)) })
    .on("[data-course-done]", { element: (e) => e.setInnerContent(String(s.done)) })
    .on("[data-continue]", { element: (e) => toggle(e, e.getAttribute("data-continue") === s.next) })
    .on("[data-cert]", { element: (e) => toggle(e, e.getAttribute("data-cert") === s.certState) });
  if (s.certificate) {
    const cert = `${c.B}/certificate/${s.certificate.id}/`;
    rw.on("a[data-cert-link]", { element: (e) => e.setAttribute("href", cert) });
    // All done and already published: "Get your certificate" opens it.
    if (s.certificate.published) rw.on("a[data-done-cert]", { element: (e) => e.setAttribute("href", cert) });
  }
  return rw.transform(page);
}

async function certificate(c, id) {
  if (!CERT_ID_RE.test(id)) return notFound(c);
  const r = await c.api("GET", `certificate/${id}`);
  if (r.status === 404 || r.status === 410) return notFound(c);
  if (r.status !== 200 || !r.data?.name) throw new Unavailable(`certificate ${r.status}`);
  const page = await asset(c, `${c.B}/certificate/`);
  const where = `${c.url.host}${c.B}/certificate/${id}/`;
  return noStore(rewrite(c, page)
    .on("[data-cert-name]", { element: (e) => e.setInnerContent(String(r.data.name)) })
    .on("[data-cert-date]", { element: (e) => e.setInnerContent(formatDate(r.data.completed_on)) })
    .on("[data-cert-url]", { element: (e) => e.setInnerContent(where) })
    .transform(page));
}

/** The certificate PDF (contract v0.7; Chat, 2026-12-22): passed through from
    `GET certificate/{id}.pdf`, read whole first so a broken transfer never reaches the
    learner as a partial PDF. Stores and caches nothing. Every course slug: the API
    serves the PDF per course. */
async function certificatePdf(c, id) {
  const r = await c.api("GET", `certificate/${id}.pdf`, { pdf: true });
  if (r.status === 404 || r.status === 410) return notFound(c);
  if (r.status !== 200 || !r.pdf) throw new Unavailable(`certificate pdf ${r.status}`);
  return new Response(r.pdf, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="ReceiptWhere-certificate-${id}.pdf"`,
      "Content-Length": String(r.pdf.byteLength),
      "Cache-Control": "private, no-store",
    },
  });
}

/** The whole PDF body, or null if it is not a complete PDF: the API's type, the
    declared length when there is one, the %PDF- header and the %%EOF trailer. */
async function readPdf(res) {
  if (!/^application\/pdf\b/i.test(res.headers.get("Content-Type") ?? "")) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  const declared = res.headers.get("Content-Length");
  if (declared !== null && Number(declared) !== bytes.byteLength) return null;
  return startsWith(bytes, PDF_HEAD) && includes(bytes.subarray(Math.max(0, bytes.byteLength - 1024)), PDF_EOF) ? bytes : null;
}

const PDF_HEAD = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PDF_EOF = [0x25, 0x25, 0x45, 0x4f, 0x46]; // %%EOF
function startsWith(bytes, sig) {
  return bytes.byteLength >= sig.length && sig.every((b, i) => bytes[i] === b);
}
function includes(bytes, sig) {
  for (let i = 0; i + sig.length <= bytes.byteLength; i++) if (sig.every((b, j) => bytes[i + j] === b)) return true;
  return false;
}

// ── POST ─────────────────────────────────────────────────────────────────────────
async function post(c, sub) {
  const { B } = c;
  const form = await readForm(c.request);
  const oneClick = sub === "/unsubscribe" && form.get("List-Unsubscribe") === "One-Click";
  // CSRF: every POST comes from our own pages, except RFC 8058 one-click unsubscribe,
  // which mail providers send from their servers (it only stops course email).
  if (!oneClick && c.request.headers.get("Origin") !== c.url.origin) return text("Forbidden", 403);

  if (sub === "/signup") return signup(c, form);
  if (sub === "/verify") {
    const token = String(form.get("token") ?? "");
    if (!TOKEN_RE.test(token)) return redirect(c.url, `${B}/link-expired/`);
    const r = await c.api("POST", "verify", { body: { token } });
    if (r.status === 200 && r.data?.access_token) {
      return setCookie(c, redirect(c.url, `${B}/learn/`), r.data.access_token, r.data.max_age);
    }
    // 410: expired, used or invalid (contract section 4). Anything else is a failure.
    if (r.status === 410) return redirect(c.url, `${B}/link-expired/`);
    throw new Unavailable(`verify ${r.status}`);
  }
  if (sub === "/unsubscribe") {
    const token = String(form.get("token") ?? c.url.searchParams.get("token") ?? "");
    if (!TOKEN_RE.test(token)) return oneClick ? text("Bad request", 400) : redirect(c.url, `${B}/`);
    let r;
    try {
      r = await c.api("POST", "unsubscribe", { body: { token } });
    } catch (e) {
      // One-click comes from a mail provider's server: never a redirect (it would not
      // be followed); a 503 lets the provider retry.
      if (oneClick && e instanceof Unavailable) return text("Service unavailable", 503);
      throw e;
    }
    if (oneClick) return r.status === 200 ? text("Unsubscribed", 200) : text("Bad request", 400);
    if (r.status === 200) return redirect(c.url, `${B}/unsubscribed/`);
    // A bad or unknown token, or any other refusal: the error page, never "unsubscribed".
    return errorPage(c, r.status === 400 || r.status === 404 || r.status === 410 ? 400 : 502);
  }
  if (sub.startsWith("/learn/")) return learnPost(c, sub.slice("/learn".length), form);
  return text("Not found", 404);
}

async function signup(c, form) {
  const { B } = c;
  // Honeypot: a bot filled the hidden field. Same answer as a real sign-up, nothing sent.
  if (String(form.get("website") ?? "") !== "") return redirect(c.url, `${B}/check-inbox/`);
  const email = String(form.get("email") ?? "").trim();
  if (email.length > 254 || !EMAIL_RE.test(email) || form.get("send_course") !== "1") {
    return redirect(c.url, `${B}/?invalid=1#signup`);
  }
  // Previews never count as real sign-ups: src=test, purged at launch (contract section 7).
  const src = c.url.hostname === PROD_HOST ? sanitizeSrc(form.get("src")) : "test";
  const r = await c.api("POST", "signup", { body: { email, marketing_consent: form.get("marketing") === "1", src } });
  if (r.status === 202 || r.status === 200) return redirect(c.url, `${B}/check-inbox/`);
  if (r.status === 429) return redirect(c.url, `${B}/?busy=1#signup`);
  if (r.status === 400 || r.status === 422) return redirect(c.url, `${B}/?invalid=1#signup`);
  throw new Unavailable(`signup ${r.status}`);
}

async function learnPost(c, rest, form) {
  const { B, course } = c;
  const token = readCookie(c.request, course.cookie);
  const signin = () => clearCookie(c, redirect(c.url, `${B}/?signin=1#signup`));
  if (!token) return signin();
  const complete = rest.match(/^\/([a-z0-9-]+)\/complete$/);
  const n = complete ? itemFromSlug(course, complete[1]) : 0;
  if (n) {
    const r = await c.api("POST", "progress", { bearer: token, body: { module: n, event: "completed" } });
    if (r.status === 401) return signin();
    if (r.status !== 200) throw new Unavailable(`progress ${r.status}`);
    // Next item; after the final project, its answer key; after Course 1's last module,
    // the dashboard.
    if (n < course.items) return redirect(c.url, `${B}/learn/${itemSlug(course, n + 1)}/`);
    if (n === course.projectItem) return redirect(c.url, `${B}/learn/final-project/answers/`);
    return redirect(c.url, `${B}/learn/`);
  }
  if (rest === "/certificate") {
    const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
    if (name.length < 1 || name.length > 80) return redirect(c.url, `${B}/learn/certificate/?invalid=1`);
    const r = await c.api("POST", "certificate", { bearer: token, body: { name } });
    if (r.status === 401) return signin();
    if (r.status === 200 && CERT_ID_RE.test(String(r.data?.id))) return redirect(c.url, `${B}/certificate/${r.data.id}/`);
    if (r.status === 400 || r.status === 422) return redirect(c.url, `${B}/learn/certificate/?invalid=1`);
    if (r.status === 403 || r.status === 409) return redirect(c.url, `${B}/learn/`);
    throw new Unavailable(`certificate ${r.status}`);
  }
  if (rest === "/certificate/unpublish") {
    const r = await c.api("POST", "certificate/unpublish", { bearer: token });
    if (r.status === 401) return signin();
    if (r.status !== 200) throw new Unavailable(`unpublish ${r.status}`);
    return redirect(c.url, `${B}/learn/`);
  }
  if (rest === "/delete") {
    const r = await c.api("POST", "delete", { bearer: token });
    if (r.status === 401) return signin();
    if (r.status !== 200) throw new Unavailable(`delete ${r.status}`);
    return clearCookie(c, redirect(c.url, `${B}/deleted/`));
  }
  return text("Not found", 404);
}

// ── API ──────────────────────────────────────────────────────────────────────────
function apiClient(request, env, rt, url, course) {
  return async (method, path, { bearer, body, pdf = false } = {}) => {
    const base = env.COURSE_API_BASE;
    const key = env.COURSE_PROXY_SECRET;
    if (!base || !key) throw new Unavailable("course API not configured");
    const accept = pdf ? "application/pdf" : "application/json";
    const headers = new Headers({ "X-Course-Proxy-Key": key, "X-Course-Site-Base": url.origin, Accept: accept });
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) headers.set("X-Course-Client-IP", ip);
    if (bearer) headers.set("Authorization", `Bearer ${bearer}`);
    const init = { method, headers, signal: AbortSignal.timeout(8000) };
    if (body !== undefined) {
      headers.set("Content-Type", "application/json");
      init.body = JSON.stringify(body);
    }
    let res;
    try {
      // The course is a path segment (contract v0.6): /v1/course/<slug>/<endpoint>.
      res = await rt.fetch(new URL(`/v1/course/${course.slug}/${path}`, base).toString(), init);
    } catch {
      throw new Unavailable("course API unreachable");
    }
    if (res.status >= 500) throw new Unavailable(`course API ${res.status}`);
    if (pdf && res.status === 200) {
      try {
        return { status: 200, data: null, pdf: await readPdf(res) };
      } catch {
        throw new Unavailable("course API PDF cut off");
      }
    }
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    // A refused proxy key is a configuration fault, not a signed-out learner: never
    // answer it with the sign-in page (the API's error code tells the two 401s apart).
    if (res.status === 401 && errorCode(data) === "course_proxy_key") throw new Unavailable("course API refused the proxy key");
    return { status: res.status, data };
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────────
/** The API error's `code`, wherever the error shape puts it. */
function errorCode(data) {
  return data?.code ?? data?.error?.code ?? data?.detail?.code ?? null;
}

async function asset(c, path) {
  const res = await c.env.ASSETS.fetch(new Request(new URL(path, c.url).toString(), { method: "GET" }));
  if (!res.ok) throw new Error(`course asset ${path}: ${res.status}`);
  return res;
}

async function notFound(c) {
  // Any path with no file gets the site's 404 page with status 404.
  const res = await c.env.ASSETS.fetch(new Request(new URL("/__course-not-found__/", c.url).toString(), { method: "GET" }));
  return noStore(new Response(res.body, { status: 404, headers: res.headers }));
}

async function readForm(request) {
  const type = request.headers.get("Content-Type") ?? "";
  if (!/^(application\/x-www-form-urlencoded|multipart\/form-data)/i.test(type)) return new URLSearchParams();
  const body = await request.text();
  if (/^multipart/i.test(type)) {
    const fd = await new Response(body, { headers: { "Content-Type": type } }).formData();
    const out = new URLSearchParams();
    for (const [k, v] of fd) if (typeof v === "string") out.append(k, v);
    return out;
  }
  return new URLSearchParams(body);
}

export function sanitizeSrc(v) {
  const s = String(v ?? "").trim();
  return SRC_RE.test(s) ? s : null;
}

export function readCookie(request, name) {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) {
      const value = v.join("=");
      return TOKEN_RE.test(value) ? value : null;
    }
  }
  return null;
}

function cookie(c, value, maxAge) {
  return `${c.course.cookie}=${value}; Path=${c.B}/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function mutable(res) {
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: new Headers(res.headers) });
}

function setCookie(c, res, token, maxAge) {
  if (!TOKEN_RE.test(String(token))) return res;
  const age = Number.isInteger(maxAge) && maxAge > 0 && maxAge <= COOKIE_MAX_AGE ? maxAge : COOKIE_MAX_AGE;
  const out = mutable(res);
  out.headers.append("Set-Cookie", cookie(c, token, age));
  return out;
}

function clearCookie(c, res) {
  const out = mutable(res);
  out.headers.append("Set-Cookie", cookie(c, "", 0));
  return out;
}

function noStore(res) {
  const out = mutable(res);
  out.headers.set("Cache-Control", "private, no-store");
  return out;
}

function secure(res, forceNoStore = false) {
  const out = mutable(res);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
  if (forceNoStore || out.status === 303) out.headers.set("Cache-Control", "private, no-store");
  return out;
}

function redirect(url, path) {
  return new Response(null, { status: 303, headers: { Location: new URL(path, url).toString() } });
}

function text(body, status) {
  return new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

function rewrite(c) {
  return new c.rt.HTMLRewriter();
}

function toggle(el, show) {
  if (show) el.removeAttribute("hidden");
  else el.setAttribute("hidden", "");
}

const DATE = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
export function formatDate(iso) {
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : DATE.format(d);
}
