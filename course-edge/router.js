// The First-Year Guide's edge layer (Cloudflare Pages Functions), per
// docs/course/api-contract.md v0.3. It serves the static course pages, checks the
// access cookie, writes each learner's state into the HTML with HTMLRewriter (no
// script in the page), and forwards forms to receiptwhere-api with the proxy key.
//
// Never logs: there is no console output in this file. Tokens, email addresses and
// IP addresses only pass through.
//
// Runtime pieces come in through `rt` so the tests can run under Node:
//   rt.fetch, rt.HTMLRewriter, rt.waitUntil
import { SECURITY_HEADERS } from "./headers.js";

export const BASE = "/first-year-guide";
export const COOKIE = "rw_course";
export const COOKIE_MAX_AGE = 31536000; // 12 months, renewed on use (Privacy Policy section 9)
export const MODULES = 8; // checked against src/content/course/ by the tests
export const PROD_HOST = "receiptwhere.com";

const TOKEN_RE = /^[A-Za-z0-9_-]{16,256}$/;
const CERT_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
const SRC_RE = /^[A-Za-z0-9_-]{1,64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Unavailable extends Error {}

export async function handle(request, env, rt) {
  const url = new URL(request.url);
  const method = request.method === "HEAD" ? "GET" : request.method;
  if (method !== "GET" && method !== "POST") {
    return secure(new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD, POST" } }));
  }
  const sub = url.pathname.slice(BASE.length).replace(/\/+$/, "");
  const c = { request, env, rt, url, api: apiClient(request, env, rt, url) };
  try {
    return secure(method === "POST" ? await post(c, sub) : await get(c, sub));
  } catch (e) {
    if (!(e instanceof Unavailable)) throw e;
    if (sub.startsWith("/certificate/")) return secure(text("This certificate can't be shown right now. Please try again later.", 503), true);
    return secure(redirect(url, `${BASE}/?unavailable=1#signup`), true);
  }
}

// ── GET ──────────────────────────────────────────────────────────────────────────
async function get(c, sub) {
  const q = c.url.searchParams;
  if (sub === "") return landing(c);
  if (sub === "/verify" || sub === "/unsubscribe") {
    const token = q.get("token") ?? "";
    if (!TOKEN_RE.test(token)) return redirect(c.url, `${BASE}/`);
    const page = await asset(c, `${BASE}${sub}/`);
    return noStore(rewrite(c, page).on("input[data-token]", { element: (e) => e.setAttribute("value", token) }).transform(page));
  }
  if (sub === "/access") {
    const token = q.get("token") ?? "";
    if (!TOKEN_RE.test(token)) return redirect(c.url, `${BASE}/?signin=1#signup`);
    const r = await c.api("POST", "session", { body: { token } });
    if (r.status === 200 && r.data?.access_token) {
      return setCookie(redirect(c.url, `${BASE}/learn/`), r.data.access_token, r.data.max_age);
    }
    return redirect(c.url, `${BASE}/?signin=1#signup`);
  }
  if (sub === "/learn" || sub.startsWith("/learn/")) return learn(c, sub.slice("/learn".length));
  if (sub === "/certificate") return notFound(c);
  if (sub.startsWith("/certificate/")) return certificate(c, sub.slice("/certificate/".length));
  return c.env.ASSETS.fetch(c.request);
}

async function landing(c) {
  const q = c.url.searchParams;
  const src = sanitizeSrc(q.get("src"));
  const msgs = new Set(["busy", "signin", "invalid", "unavailable"].filter((m) => q.has(m)));
  const page = await asset(c, `${BASE}/`);
  const rw = rewrite(c, page)
    .on("input[data-course-src]", { element: (e) => e.setAttribute("value", src ?? "") })
    .on("[data-msg]", { element: (e) => toggle(e, msgs.has(e.getAttribute("data-msg"))) });
  const res = rw.transform(page);
  return msgs.size || src ? noStore(res) : res;
}

async function learn(c, rest) {
  const token = readCookie(c.request, COOKIE);
  if (!token) return redirect(c.url, `${BASE}/?signin=1#signup`);
  const me = await c.api("GET", "me", { bearer: token });
  if (me.status === 401) return clearCookie(redirect(c.url, `${BASE}/?signin=1#signup`));
  if (me.status !== 200 || !me.data) throw new Unavailable(`me ${me.status}`);
  const state = learnerState(me.data);
  let res;
  const mod = rest.match(/^\/module-([1-9]\d*)$/);
  if (rest === "") {
    res = dashboard(c, await asset(c, `${BASE}/learn/`), state);
  } else if (mod && Number(mod[1]) <= MODULES) {
    const n = Number(mod[1]);
    c.rt.waitUntil?.(c.api("POST", "progress", { bearer: token, body: { module: n, event: "viewed" } }).catch(() => {}));
    const page = await asset(c, `${BASE}/learn/module-${n}/`);
    const done = state.modules[n - 1].state === "complete";
    res = rewrite(c, page)
      .on("[data-module-done]", { element: (e) => toggle(e, done) })
      .on("form[data-complete-form]", { element: (e) => toggle(e, !done) })
      .transform(page);
  } else if (rest === "/certificate") {
    if (!state.completed) return redirect(c.url, `${BASE}/learn/`);
    const page = await asset(c, `${BASE}/learn/certificate/`);
    const invalid = c.url.searchParams.has("invalid");
    res = rewrite(c, page)
      .on("input[data-cert-name-input]", { element: (e) => e.setAttribute("value", state.certificate?.name ?? "") })
      .on('[data-msg="invalid"]', { element: (e) => toggle(e, invalid) })
      .transform(page);
  } else if (rest === "/delete") {
    res = await asset(c, `${BASE}/learn/delete/`);
  } else {
    return notFound(c);
  }
  return setCookie(noStore(res), token, COOKIE_MAX_AGE);
}

/** Module states, progress, where to continue, and the certificate panel. */
export function learnerState(me) {
  const byNo = new Map((Array.isArray(me.modules) ? me.modules : []).map((m) => [Number(m.module), m]));
  const modules = [];
  for (let n = 1; n <= MODULES; n++) {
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
  const completed = Boolean(me.completed_at) || done === MODULES;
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
    const page = `${BASE}/certificate/${s.certificate.id}/`;
    rw.on("a[data-cert-link]", { element: (e) => e.setAttribute("href", page) });
    // All done and already published: "Get your certificate" opens it.
    if (s.certificate.published) rw.on("a[data-done-cert]", { element: (e) => e.setAttribute("href", page) });
  }
  return rw.transform(page);
}

async function certificate(c, id) {
  if (!CERT_ID_RE.test(id)) return notFound(c);
  const r = await c.api("GET", `certificate/${id}`);
  if (r.status === 404 || r.status === 410) return notFound(c);
  if (r.status !== 200 || !r.data?.name) throw new Unavailable(`certificate ${r.status}`);
  const page = await asset(c, `${BASE}/certificate/`);
  const where = `${c.url.host}${BASE}/certificate/${id}/`;
  return noStore(rewrite(c, page)
    .on("[data-cert-name]", { element: (e) => e.setInnerContent(String(r.data.name)) })
    .on("[data-cert-date]", { element: (e) => e.setInnerContent(formatDate(r.data.completed_on)) })
    .on("[data-cert-url]", { element: (e) => e.setInnerContent(where) })
    .transform(page));
}

// ── POST ─────────────────────────────────────────────────────────────────────────
async function post(c, sub) {
  const form = await readForm(c.request);
  const oneClick = sub === "/unsubscribe" && form.get("List-Unsubscribe") === "One-Click";
  // CSRF: every POST comes from our own pages, except RFC 8058 one-click unsubscribe,
  // which mail providers send from their servers (it only stops course email).
  if (!oneClick && c.request.headers.get("Origin") !== c.url.origin) return text("Forbidden", 403);

  if (sub === "/signup") return signup(c, form);
  if (sub === "/verify") {
    const token = String(form.get("token") ?? "");
    if (!TOKEN_RE.test(token)) return redirect(c.url, `${BASE}/link-expired/`);
    const r = await c.api("POST", "verify", { body: { token } });
    if (r.status === 200 && r.data?.access_token) {
      return setCookie(redirect(c.url, `${BASE}/learn/`), r.data.access_token, r.data.max_age);
    }
    return redirect(c.url, `${BASE}/link-expired/`);
  }
  if (sub === "/unsubscribe") {
    const token = String(form.get("token") ?? c.url.searchParams.get("token") ?? "");
    if (!TOKEN_RE.test(token)) return oneClick ? text("Bad request", 400) : redirect(c.url, `${BASE}/`);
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
    return redirect(c.url, r.status === 200 ? `${BASE}/unsubscribed/` : `${BASE}/`);
  }
  if (sub.startsWith("/learn/")) return learnPost(c, sub.slice("/learn".length), form);
  return text("Not found", 404);
}

async function signup(c, form) {
  // Honeypot: a bot filled the hidden field. Same answer as a real sign-up, nothing sent.
  if (String(form.get("website") ?? "") !== "") return redirect(c.url, `${BASE}/check-inbox/`);
  const email = String(form.get("email") ?? "").trim();
  if (email.length > 254 || !EMAIL_RE.test(email) || form.get("send_course") !== "1") {
    return redirect(c.url, `${BASE}/?invalid=1#signup`);
  }
  // Previews never count as real sign-ups: src=test, purged at launch (contract section 7).
  const src = c.url.hostname === PROD_HOST ? sanitizeSrc(form.get("src")) : "test";
  const r = await c.api("POST", "signup", { body: { email, marketing_consent: form.get("marketing") === "1", src } });
  if (r.status === 202 || r.status === 200) return redirect(c.url, `${BASE}/check-inbox/`);
  if (r.status === 429) return redirect(c.url, `${BASE}/?busy=1#signup`);
  if (r.status === 400 || r.status === 422) return redirect(c.url, `${BASE}/?invalid=1#signup`);
  throw new Unavailable(`signup ${r.status}`);
}

async function learnPost(c, rest, form) {
  const token = readCookie(c.request, COOKIE);
  const signin = () => clearCookie(redirect(c.url, `${BASE}/?signin=1#signup`));
  if (!token) return signin();
  const complete = rest.match(/^\/module-([1-9]\d*)\/complete$/);
  if (complete && Number(complete[1]) <= MODULES) {
    const n = Number(complete[1]);
    const r = await c.api("POST", "progress", { bearer: token, body: { module: n, event: "completed" } });
    if (r.status === 401) return signin();
    if (r.status !== 200) throw new Unavailable(`progress ${r.status}`);
    return redirect(c.url, n < MODULES ? `${BASE}/learn/module-${n + 1}/` : `${BASE}/learn/`);
  }
  if (rest === "/certificate") {
    const name = String(form.get("name") ?? "").trim().replace(/\s+/g, " ");
    if (name.length < 1 || name.length > 80) return redirect(c.url, `${BASE}/learn/certificate/?invalid=1`);
    const r = await c.api("POST", "certificate", { bearer: token, body: { name } });
    if (r.status === 401) return signin();
    if (r.status === 200 && CERT_ID_RE.test(String(r.data?.id))) return redirect(c.url, `${BASE}/certificate/${r.data.id}/`);
    if (r.status === 400 || r.status === 422) return redirect(c.url, `${BASE}/learn/certificate/?invalid=1`);
    if (r.status === 403 || r.status === 409) return redirect(c.url, `${BASE}/learn/`);
    throw new Unavailable(`certificate ${r.status}`);
  }
  if (rest === "/certificate/unpublish") {
    const r = await c.api("POST", "certificate/unpublish", { bearer: token });
    if (r.status === 401) return signin();
    return redirect(c.url, `${BASE}/learn/`);
  }
  if (rest === "/delete") {
    const r = await c.api("POST", "delete", { bearer: token });
    if (r.status === 401) return signin();
    if (r.status !== 200) throw new Unavailable(`delete ${r.status}`);
    return clearCookie(redirect(c.url, `${BASE}/deleted/`));
  }
  return text("Not found", 404);
}

// ── API ──────────────────────────────────────────────────────────────────────────
function apiClient(request, env, rt, url) {
  return async (method, path, { bearer, body } = {}) => {
    const base = env.COURSE_API_BASE;
    const key = env.COURSE_PROXY_SECRET;
    if (!base || !key) throw new Unavailable("course API not configured");
    const headers = new Headers({ "X-Course-Proxy-Key": key, "X-Course-Site-Base": url.origin, Accept: "application/json" });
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
      res = await rt.fetch(new URL(`/v1/course/${path}`, base).toString(), init);
    } catch {
      throw new Unavailable("course API unreachable");
    }
    if (res.status >= 500) throw new Unavailable(`course API ${res.status}`);
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    return { status: res.status, data };
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────────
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

function cookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=${BASE}/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function mutable(res) {
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: new Headers(res.headers) });
}

function setCookie(res, token, maxAge) {
  if (!TOKEN_RE.test(String(token))) return res;
  const age = Number.isInteger(maxAge) && maxAge > 0 && maxAge <= COOKIE_MAX_AGE ? maxAge : COOKIE_MAX_AGE;
  const out = mutable(res);
  out.headers.append("Set-Cookie", cookie(token, age));
  return out;
}

function clearCookie(res) {
  const out = mutable(res);
  out.headers.append("Set-Cookie", cookie("", 0));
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
