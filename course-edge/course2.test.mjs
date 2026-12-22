// Tests for Course 2 (Beyond the Receipt) on the shared edge layer, and the course
// switch: node --test course-edge/course2.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { learnerState } from "./router.js";
import { COURSE1, COURSE2, COURSES, isOn, itemSlug, parseEnabled } from "./courses.js";
import { builtCourse, makeRun } from "./test-helpers.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROD = "https://receiptwhere.com";
const B = "/beyond-the-receipt";
const TOKEN = "tok_ABCDEFGHIJKLMNOPQRSTUVWX";
const CERT = "cert_0123456789abcdef";

const PAGES = {
  [`${B}/`]: `<form><p data-msg="busy" hidden>busy</p><input type="hidden" name="src" value="" data-course-src></form>`,
  [`${B}/verify/`]: `<form><input type="hidden" name="token" value="" data-token></form>`,
  [`${B}/unsubscribe/`]: `<form><input type="hidden" name="token" value="" data-token></form>`,
  [`${B}/learn/`]: [
    `<progress data-course-progress value="0" max="9"></progress><span data-course-done>0</span>`,
    `<a data-continue="start" href="#">start</a>`,
    ...Array.from({ length: 9 }, (_, i) => `<a data-continue="${i + 1}" hidden href="#">i${i + 1}</a><span class="course-status" data-status="${i + 1}">Not started</span>`),
    `<div data-continue="done" hidden><a href="${B}/learn/certificate/" data-done-cert>Get your certificate</a></div>`,
    `<div data-cert="locked">locked</div><div data-cert="ready" hidden>ready</div><div data-cert="published" hidden><a href="/x" data-cert-link>view</a></div><div data-cert="unpublished" hidden>un</div>`,
  ].join(""),
  [`${B}/learn/module-8/`]: `<p data-module-done hidden>done</p><form data-complete-form></form>`,
  [`${B}/learn/final-project/`]: `<p data-module-done hidden>done <a href="${B}/learn/final-project/answers/">key</a></p><form data-complete-form></form>`,
  [`${B}/learn/final-project/answers/`]: `<h2>Answer key</h2>`,
  [`${B}/learn/certificate/`]: `<p data-msg="invalid" hidden>bad</p><input name="name" value="" data-cert-name-input>`,
  [`${B}/certificate/`]: `<p data-cert-name>Name</p><span data-cert-date>date</span><span data-cert-url>url</span>`,
};
const run = makeRun(COURSE2, PAGES);
const loc = (res) => res.headers.get("Location");
const me = (done = 0, over = {}) => ({
  modules: Array.from({ length: 9 }, (_, i) => ({ module: i + 1, viewed_at: i < done ? "2026-12-20T09:00:00Z" : null, completed_at: i < done ? "2026-12-20T10:00:00Z" : null })),
  completed_at: null, certificate: null, ...over,
});

// ── Registry and content ─────────────────────────────────────────────────────────
test("Course 2 registry matches its content: 8 modules + the final project = 9 items", () => {
  const dir = join(ROOT, "src/content/beyond-the-receipt");
  const modules = readdirSync(dir).filter((f) => /^module-\d+\.md$/.test(f)).length;
  assert.equal(modules, 8);
  assert.ok(existsSync(join(dir, "final-project.md")) && existsSync(join(dir, "final-project-answers.md")));
  assert.equal(COURSE2.items, modules + 1);
  assert.equal(COURSE2.projectItem, 9);
  assert.equal(itemSlug(COURSE2, 9), "final-project");
  assert.equal(itemSlug(COURSE2, 8), "module-8");
});

test("courses have their own base path and cookie", () => {
  const values = (k) => Object.values(COURSES).map((c) => c[k]);
  assert.equal(new Set(values("base")).size, Object.keys(COURSES).length);
  assert.equal(new Set(values("cookie")).size, Object.keys(COURSES).length);
  assert.equal(COURSE1.cookie, "rw_course"); // Course 1 unchanged
});

// ── The switch ───────────────────────────────────────────────────────────────────
test("courses.enabled: one slug per line; comments and blanks ignored", () => {
  assert.deepEqual([...parseEnabled("# a comment\n\nbeyond-the-receipt  # on\n")], ["beyond-the-receipt"]);
  assert.equal(parseEnabled("# To switch Course 2 on, add a line: beyond-the-receipt").size, 0);
  assert.equal(isOn(COURSE2, parseEnabled("")), false);
  assert.equal(isOn(COURSE2, parseEnabled("beyond-the-receipt")), true);
  assert.equal(isOn(COURSE1, parseEnabled("")), true); // Course 1 has no switch
});

test("the committed courses.enabled parses (whatever its current value)", () => {
  const set = parseEnabled(readFileSync(join(ROOT, "courses.enabled"), "utf8"));
  for (const slug of set) assert.ok(Object.values(COURSES).some((c) => c.switch === slug), `unknown slug ${slug}`);
});

// ── Sign-up, verify, cookies ─────────────────────────────────────────────────────
test("Course 2 calls go to /v1/course/beyond-the-receipt/...", async () => {
  const { res, calls } = await run("POST", `${PROD}${B}/signup`, {
    form: { email: "learner@example.com", send_course: "1", src: "", website: "" }, routes: { "POST signup": [202, {}] },
  });
  assert.equal(loc(res), `${PROD}${B}/check-inbox/`);
  assert.equal(calls[0].course, "beyond-the-receipt");
});

test("verify sets Course 2's own cookie on its own path", async () => {
  const { res } = await run("POST", `${PROD}${B}/verify`, {
    form: { token: TOKEN }, routes: { "POST verify": [200, { access_token: TOKEN, max_age: 31536000 }] },
  });
  assert.equal(loc(res), `${PROD}${B}/learn/`);
  const c = res.headers.get("Set-Cookie");
  assert.match(c, /^rw_course_btr=/);
  assert.ok(c.includes(`Path=${B}/`));
});

test("a Course 1 cookie does not open Course 2", async () => {
  const { res, calls } = await run("GET", `${PROD}${B}/learn/`, { cookie: TOKEN, cookieName: "rw_course" });
  assert.equal(calls.length, 0);
  assert.equal(loc(res), `${PROD}${B}/?signin=1#signup`);
});

test("slash and no-slash link forms, and one-click unsubscribe without a redirect", async () => {
  for (const p of ["verify/", "verify", "unsubscribe/", "unsubscribe"]) {
    const { res, html } = await run("GET", `${PROD}${B}/${p}?token=${TOKEN}`);
    assert.equal(res.status, 200, p);
    assert.ok(html.includes(`value="${TOKEN}"`), p);
  }
  const one = await run("POST", `${PROD}${B}/unsubscribe/?token=${TOKEN}`, {
    origin: "", form: { "List-Unsubscribe": "One-Click" }, routes: { "POST unsubscribe": [200, {}] },
  });
  assert.equal(one.res.status, 200);
  assert.equal(loc(one.res), null);
  assert.equal(one.calls[0].course, "beyond-the-receipt");
});

// ── Modules, final project, answers ─────────────────────────────────────────────
test("module 8 completes to the final project; the project completes to the answer key", async () => {
  const a = await run("POST", `${PROD}${B}/learn/module-8/complete`, { cookie: TOKEN, form: {}, routes: { "POST progress": [200, me(8)] } });
  assert.deepEqual(a.calls[0].body, { module: 8, event: "completed" });
  assert.equal(loc(a.res), `${PROD}${B}/learn/final-project/`);
  const b = await run("POST", `${PROD}${B}/learn/final-project/complete`, { cookie: TOKEN, form: {}, routes: { "POST progress": [200, me(9)] } });
  assert.deepEqual(b.calls[0].body, { module: 9, event: "completed" });
  assert.equal(loc(b.res), `${PROD}${B}/learn/final-project/answers/`);
  const c = await run("POST", `${PROD}${B}/learn/module-9/complete`, { cookie: TOKEN, form: {} });
  assert.equal(c.res.status, 404); // item 9 is "final-project", not "module-9"
});

test("viewing the final project records item 9", async () => {
  const { calls, html } = await run("GET", `${PROD}${B}/learn/final-project/`, {
    cookie: TOKEN, routes: { "GET me": [200, me(8)], "POST progress": [200, me(8)] },
  });
  assert.deepEqual(calls.find((x) => x.key === "POST progress").body, { module: 9, event: "viewed" });
  assert.match(html, /<form data-complete-form(="")?>/);
});

test("the answer key opens only after the final project is marked complete", async () => {
  const locked = await run("GET", `${PROD}${B}/learn/final-project/answers/`, { cookie: TOKEN, routes: { "GET me": [200, me(8)] } });
  assert.equal(locked.res.status, 303);
  assert.equal(loc(locked.res), `${PROD}${B}/learn/final-project/`);
  const open = await run("GET", `${PROD}${B}/learn/final-project/answers/`, { cookie: TOKEN, routes: { "GET me": [200, me(9)] } });
  assert.equal(open.res.status, 200);
  assert.match(open.html, /Answer key/);
  assert.equal(open.res.headers.get("Cache-Control"), "private, no-store");
  const none = await run("GET", `${PROD}${B}/learn/final-project/answers/`);
  assert.equal(loc(none.res), `${PROD}${B}/?signin=1#signup`);
});

test("the course completes only when items 1-9 are complete", async () => {
  assert.equal(learnerState(me(8), 9).completed, false);
  assert.equal(learnerState(me(8), 9).certState, "locked");
  assert.equal(learnerState(me(9), 9).completed, true);
  assert.equal(learnerState(me(9), 9).next, "done");
  const form = await run("GET", `${PROD}${B}/learn/certificate/`, { cookie: TOKEN, routes: { "GET me": [200, me(8)] } });
  assert.equal(loc(form.res), `${PROD}${B}/learn/`);
});

test("dashboard: the final project's status and the continue link", async () => {
  const data = me(8);
  data.modules[8].viewed_at = "2026-12-21T09:00:00Z";
  const { html } = await run("GET", `${PROD}${B}/learn/`, { cookie: TOKEN, routes: { "GET me": [200, data] } });
  assert.match(html, /class="course-status is-progress" data-status="9">In progress</);
  assert.match(html, /<a data-continue="9" href="#">/);
  assert.match(html, /value="8"/);
});

test("Course 2 certificate page reads Course 2's certificate", async () => {
  const { calls, html } = await run("GET", `${PROD}${B}/certificate/${CERT}/`, {
    routes: { [`GET certificate/${CERT}`]: [200, { name: "Ann Lee", course_title: "Beyond the Receipt", completed_on: "2027-01-10" }] },
  });
  assert.equal(calls[0].course, "beyond-the-receipt");
  assert.ok(html.includes(`receiptwhere.com${B}/certificate/${CERT}/`));
  assert.ok(html.includes("January 10, 2027"));
});

test("Course 2 certificate PDF reads Course 2's PDF (contract v0.7: every course slug)", async () => {
  const pdf = "%PDF-1.7\ntrailer << >>\n%%EOF\n";
  const { res, calls, html } = await run("GET", `${PROD}${B}/certificate/${CERT}.pdf`, {
    routes: { [`GET certificate/${CERT}.pdf`]: () => new Response(pdf, { status: 200, headers: { "Content-Type": "application/pdf" } }) },
  });
  assert.equal(res.status, 200);
  assert.equal(html, pdf);
  assert.equal(calls[0].course, "beyond-the-receipt");
  assert.equal(res.headers.get("Content-Disposition"), `inline; filename="ReceiptWhere-certificate-${CERT}.pdf"`);
  const gone = await run("GET", `${PROD}${B}/certificate/${CERT}.pdf`, { routes: { [`GET certificate/${CERT}.pdf`]: [404, {}] } });
  assert.equal(gone.res.status, 404);
});

// ── Built pages (a launch build in dist/) ─────────────────────────────────────────
// Skips only for a plain pre-launch build. In a launch build Course 2 must be built
// when courses.enabled lists it and absent when it doesn't; anything else fails.
test("built Course 2 pages carry every hook the router fills in", (t) => {
  const on = isOn(COURSE2, parseEnabled(readFileSync(join(ROOT, "courses.enabled"), "utf8")));
  const built = builtCourse("beyond-the-receipt", { expected: on });
  if (built.skip) return t.skip(built.skip);
  if (built.absent) return; // switched off and correctly not built
  const dist = built.dir;
  const read = (p) => readFileSync(join(dist, p), "utf8");
  assert.match(read("index.html"), /data-course-src/);
  assert.match(read("index.html"), /action="\/beyond-the-receipt\/signup"/);
  const dash = read("learn/index.html");
  for (let n = 1; n <= 9; n++) assert.ok(dash.includes(`data-status="${n}"`) && dash.includes(`data-continue="${n}"`), `item ${n}`);
  for (let n = 1; n <= 8; n++) assert.match(read(`learn/module-${n}/index.html`), /data-complete-form/);
  const project = read("learn/final-project/index.html");
  assert.ok(project.includes('action="/beyond-the-receipt/learn/final-project/complete"'));
  assert.match(project, /data-module-done/);
  assert.match(read("learn/final-project/answers/index.html"), /Answer key/);
  assert.match(read("certificate/index.html"), /Course 2 of the Smart Business Records Program/);
  assert.doesNotMatch(read("learn/module-8/index.html"), /<script(?![^>]*application\/ld\+json)/);
  assert.match(read("learn/module-8/index.html"), /<figure class="course-chart" tabindex="0"><svg/);
});
