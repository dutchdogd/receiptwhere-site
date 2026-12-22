# Courses: site ↔ API contract (v0.7.1, site session)

v0.7.1 (2026-12-21, approved by Matthijs): Course 1's "Next: Beyond the Receipt" line
moves from the completion email to the certificate email (A.5). The API's note:
`docs/course/contract-note-v0.7.1-next-line.md` in receiptwhere-api.
v0.7 (2026-12-12, Chat): the certificate PDF and the certificate email. Completing a
course sends NO email (A.3 removed); the FIRST publish of a certificate sends the
certificate email (A.5) with the PDF attached. Adds the `.pdf` and `resend` endpoints.
Ships with the API's migration 0033 (Mon 21 Dec batch). The API's note:
`docs/course/contract-note-v0.7-certificate.md` in receiptwhere-api.
v0.6 (2026-12-02): the course dimension (Chat: the course is a path segment). Every
API endpoint is `/v1/course/{slug}/...`; every site route lives under `/{slug}/`. Adds
section 0 (the courses; marketing consent per person), Course 2's final project and
answer key, per-course enrollments, and the Course 2 switch. Appendix A becomes per
course; its Course 2 values and Course 1's "Next" line are approved (Chat, 2026-12-02).
v0.5 (2026-11-30): link forms (Chat, from the API session's questions). Emails use the
trailing-slash form `/{slug}/verify/?token=` and
`/{slug}/unsubscribe/?token=`; the site answers GET on both the slash and
no-slash forms with the query string kept, and takes the RFC 8058 one-click POST at
`/{slug}/unsubscribe/` directly, never with a redirect. Section 3, section 5
and Appendix A agree.
v0.4 (2026-11-30): adds Appendix A, the three course emails as approved by Chat.

For the API session (receiptwhere-api) and Chat. It covers the architecture Chat
approved: static Astro pages, Cloudflare Pages Functions as a thin same-origin layer,
and all data and logic in receiptwhere-api. Chat approved the three design choices
on 2026-11-29 (no script, scanner-safe confirm pages, Functions only in launch
builds) and decided the v0.2 open points on 2026-11-30. Nothing is open in this
version.

## 0. Courses

Each course has a slug. It is the site path (`/{slug}/`) and the API path segment
(`/v1/course/{slug}/`). The site's registry is `course-edge/courses.js`; the API keeps
the same values in one config per course.

| | `first-year-guide` | `beyond-the-receipt` |
|---|---|---|
| Title | The First-Year Business Records Guide | Beyond the Receipt |
| Items (`module` numbers) | 8: modules 1-8 | 9: modules 1-8, and item 9, the final project |
| Course complete when | items 1-8 are complete | items 1-9 are complete |
| Cookie | `rw_course`, Path `/first-year-guide/` | `rw_course_btr`, Path `/beyond-the-receipt/` |
| Certificate line (site) | "A free course in 8 modules from ReceiptWhere" | "Course 2 of the Smart Business Records Program" |
| Live when | site.stage is `launch` | site.stage is `launch` **and** `courses.enabled` lists it |

- **Each course is a separate enrollment**, keyed by (email, slug): its own sign-up,
  confirmation, access tokens, progress, certificate, unsubscribe from course emails,
  and deletion. Nothing else is shared or combined between courses; signing up for one
  never enrolls anyone in another.
- **Marketing consent (news and tips) is per person, not per course** (Chat,
  2026-12-02; Privacy Policy section 9, "News and tips"):
  - Ticking the box at sign-up for any course opts the address in.
  - An unticked box never withdraws consent given before (in any course).
  - Withdrawing (the link in a news email, or on request) clears `marketing_consent`
    on every enrollment for that email.
  - Unsubscribing from one course's course emails does not change marketing consent.
  - Deleting one course's data deletes that enrollment, its consent flag with it; the
    address stays opted in through any other enrollment that has it.
- An unknown slug: `404`, for every endpoint.
- A certificate id is unique across courses; reading it under the wrong course is
  `404`.

## 1. Principles

- The browser only ever talks to `receiptwhere.com`. The Functions call the API
  server to server. There is no CORS, and the security rules keep `connect-src 'self'`.
- **The API exposes nothing public.** Every `/v1/course/{slug}/*` endpoint requires the proxy
  key (section 2), including the certificate read and unsubscribe. Mail clients reach
  unsubscribe through the site (section 3).
- Raw tokens appear only in email links and in the cookie. The API stores SHA-256
  hashes. Neither side logs a token, a full email address or a client IP.
- Every course URL lives under `/{slug}/`. Gated responses carry
  `Cache-Control: private, no-store`.
- **No client script.** The Functions write per-learner state (module status,
  progress bar, "continue where you left off") into the static HTML with Cloudflare's
  HTMLRewriter, and "Mark module complete" is a plain form POST. The site's
  `script-src 'none'` stays; the earlier scoped-script exception is withdrawn
  (Chat, 2026-11-29).

## 2. Trust between the Functions and the API

- Every call from a Function to the API carries `X-Course-Proxy-Key: <COURSE_PROXY_SECRET>`.
  The API answers **every** `/v1/course/{slug}/*` request without a valid key with 401.
- The Function passes the visitor's address as `X-Course-Client-IP` (from
  `CF-Connecting-IP`). The API trusts this header only when the proxy key is valid.
  It uses the address **only for rate limits: hashed, kept only for the limit window,
  never stored with the enrollment and never logged.** This is what the Privacy Policy
  says (section 9, "What we do not collect").
- The Function passes the site's own origin as `X-Course-Site-Base` (for example
  `https://receiptwhere.com`). The API uses it for links in emails only if it matches
  the allowlist (section 7). Otherwise it uses `COURSE_SITE_BASE`.
- Learner auth: `Authorization: Bearer <access token>`, taken from the cookie.

## 3. Site routes (Pages Functions)

| Method and path | What the Function does |
|---|---|
| `POST /{slug}/signup` | Form fields: `email`, `send_course` (required), `marketing` (optional), `src`, `website` (honeypot). If the honeypot is filled, it forwards nothing and answers as if it succeeded. Otherwise it calls `POST /v1/course/{slug}/signup`, then sends **303 → `/{slug}/check-inbox/`** for every outcome except a rate limit, which goes to 303 → `/{slug}/?busy=1`. That response doesn't reveal whether the address exists either. On any host other than `receiptwhere.com`, the Function sends `src: "test"` whatever the form says (section 7). |
| `GET /{slug}/verify/?token=` (also without the slash) | **Consumes nothing.** It returns a small page with a "Start the course" button that POSTs the token. This stops email link scanners from using up the single-use link. |
| `POST /{slug}/verify` | Calls `POST /v1/course/{slug}/verify`. On success it sets the cookie (below) and sends 303 → `/{slug}/learn/`. If the link is invalid, expired or used (`410`), it sends 303 → `/{slug}/link-expired/` (a static page with the sign-up form, to get a new link). Any other failure: the error page (see "Failures" below). |
| `GET /{slug}/access?token=` (also with the slash) | The personal course link from the email. It isn't single-use, so a GET is safe. It calls `POST /v1/course/{slug}/session` to validate, sets the cookie, and sends 303 → `/{slug}/learn/`. If the token is invalid, it sends 303 → the landing page. |
| `/{slug}/learn/*` (middleware) | Calls `GET /v1/course/{slug}/me`. On 401 it sends 303 → `/{slug}/?signin=1`. Otherwise it serves the static page and rewrites it with the learner's state. On a module page it also sends `POST /v1/course/{slug}/progress {module, event:"viewed"}` (fire and forget). |
| `POST /{slug}/learn/module-{n}/complete` | Calls `POST /v1/course/{slug}/progress {module:n, event:"completed"}`, then sends 303 → the next item (module 8 of Course 2 → `/{slug}/learn/final-project/`), or → `/{slug}/learn/` after Course 1's last module. |
| `GET /{slug}/learn/final-project/` (Course 2) | Item 9: like a module page (records `viewed` for module 9; shows the done state). |
| `POST /{slug}/learn/final-project/complete` (Course 2) | Calls `POST /v1/course/{slug}/progress {module:9, event:"completed"}`, then sends 303 → `/{slug}/learn/final-project/answers/`. |
| `GET /{slug}/learn/final-project/answers/` (Course 2) | The answer key: served only when `me` shows module 9 completed; otherwise 303 → `/{slug}/learn/final-project/`. Decided at the edge, no script. |
| `POST /{slug}/learn/certificate` | Field `name`. Calls `POST /v1/course/{slug}/certificate`, then sends 303 → the certificate page. |
| `POST /{slug}/learn/certificate/unpublish` | Calls `POST /v1/course/{slug}/certificate/unpublish`, then sends 303 → the dashboard. |
| `GET /{slug}/learn/delete` | A confirm page: "Delete my course data", with a POST button. |
| `POST /{slug}/learn/delete` | Calls `POST /v1/course/{slug}/delete`, clears the cookie (`Max-Age=0`), then sends 303 → a static "Your course data is deleted" page. |
| `GET /{slug}/certificate/{id}` | Public, `noindex, nofollow`. Calls `GET /v1/course/{slug}/certificate/{id}` (with the proxy key) and fills the static template. If the certificate is unknown, unpublished or deleted, it returns 404 ("not found"). The page has a print stylesheet (A4 and Letter, landscape) so the learner can save it as a PDF from the browser. |
| `GET /{slug}/certificate/{id}.pdf` | v0.7, every course: calls `GET /v1/course/{slug}/certificate/{id}.pdf` (with the proxy key), reads the whole PDF and passes it through with `Content-Type: application/pdf`, `Content-Disposition: inline; filename="ReceiptWhere-certificate-{id}.pdf"`, `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow` (Chat, 2026-12-22). API 404/410 → 404; unreachable, 5xx, any other status or an incomplete PDF → the course error page with 503, never a partial PDF. Stores and caches nothing. The certificate email links here. |
| `GET /{slug}/unsubscribe/?token=` (also without the slash) | Shows a confirm page with a POST button, for the same link-scanner reason as verify. |
| `POST /{slug}/unsubscribe/` (also without the slash) | Two cases. (a) The form from the confirm page (field `token`, Origin receiptwhere.com). (b) An RFC 8058 one-click POST from a mail provider, to the exact `List-Unsubscribe` URL (`token` in the query string, body `List-Unsubscribe=One-Click`, no Origin check, since it comes from the provider's servers). Both call `POST /v1/course/{slug}/unsubscribe`. (a) sends 303 → a static "You won't get course emails" page. (b) is answered directly, **never with a redirect** (mail clients don't follow POST redirects): `200` when done, `400` for a bad token, `503` when the API is unreachable, so the provider can retry. Course access continues. |

**Cookie:** `<course cookie>=<access token>; Path=/{slug}/; HttpOnly; Secure;
SameSite=Lax; Max-Age=<from API>`. SameSite=Lax together with a check that `Origin`
is the site's own origin on every POST covers CSRF. The one-click unsubscribe is the
only exception (case b above); it changes nothing but email status.

**Failures (Chat, 2026-12-12):** a Function sends the learner to a success page
only when the API answered `200` (or `202` for sign-up). In every other case it serves
`/{slug}/error/` ("That didn't work") with an error status and
`Cache-Control: private, no-store`, and never a redirect to a success page. Only these
answers have their own page: `401` with a session error code → sign-in, `410` on
verify → `/{slug}/link-expired/`, `401`/`410` on access → the landing page. A `401`
with error code `course_proxy_key` is a configuration error, never "please sign in
again". Sign-up failures stay on the landing page (`?unavailable=1`), and one-click
unsubscribe keeps its plain `200`/`400`/`503` answers (case b).

## 4. API endpoints (`/v1/course/{slug}/*`, receiptwhere-api)

Every endpoint requires `X-Course-Proxy-Key`. All bodies are JSON. Errors use the
API's existing error shape.

| Endpoint | Request | Response |
|---|---|---|
| `POST signup` | `{email, marketing_consent: bool, src: str or null}` (`src`: at most 64 characters, `[A-Za-z0-9_-]`; anything else is stored as null). `marketing_consent: true` opts the address in; `false` changes nothing (section 0). | Always `202 {}`. A new or pending address gets a verify email (token valid 48 hours, single use). A verified address gets a fresh access link instead. An unsubscribed address gets nothing, but the response is still `202`. Rate limited: `429` (see section 5). |
| `POST verify` | `{token}` | `200 {access_token, max_age}` or `410 {reason: "expired" or "used" or "invalid"}`. Sets `verified_at`, creates an access token, and sends the "Your course link" email. |
| `POST session` | `{token}` | `200 {access_token, max_age}` (the same token, renewed) or `401`. |
| `GET me` | Bearer | `200 {modules: [{module, viewed_at, completed_at}] × items (8 or 9, section 0), completed_at, certificate: {id, name, published} or null}` or `401`. A token of another course is `401`. Updates `last_seen_at` and renews the token. |
| `POST progress` | Bearer, `{module: 1..items, event: "viewed" or "completed"}` | `200` (same shape as `me`). Idempotent: the first timestamp wins. When every item is complete (Course 2: including item 9, the final project), it sets `completed_at`. It sends NO email (v0.7). |
| `POST certificate` | Bearer, `{name}` (1–80 characters, trimmed) | `200 {id}`. Only after `completed_at`. The name can be changed while published. `id`: 16 or more random URL-safe characters, not the enrollment id. The FIRST publish of an enrollment's certificate queues the certificate email (A.5, PDF attached); renaming, and republishing after an unpublish, send nothing (v0.7). |
| `POST certificate/resend` | Bearer | v0.7: `202 {}`, the certificate email is queued again. `409 certificate_not_published`, `409 course_emails_stopped` after an unsubscribe, `429 rate_limited` after 3 resends in the UTC day. |
| `GET certificate/{id}.pdf` | (proxy key only) | v0.7: `200 application/pdf` (attachment `ReceiptWhere-certificate-{id}.pdf`, `Cache-Control: private, no-store`) only while published; otherwise `404`. Generated on every request, never stored. |
| `POST certificate/unpublish` | Bearer | `200`. Republishing goes through `POST certificate` again. |
| `GET certificate/{id}` | (proxy key only) | `200 {name, course_title, completed_on}` or `404`. Nothing else, no email. |
| `POST delete` | Bearer | `200`. Deletes the enrollment, its progress, its certificate and every access token, with no residual record. The certificate page then returns 404. The same deletion runs for email requests (an admin path), for sign-ups unconfirmed after 7 days, and for enrollments 24 months after `last_seen_at`. |
| `POST unsubscribe` | `{token}` | `200`. Sets status `unsubscribed` and stops all course email. Access continues. |
| `GET /v1/admin/course/summary`, `GET /v1/admin/course/export.csv` | The API's existing admin auth; optional `?course={slug}` | Per course: totals (signed up, verified, started, completed), the share completing each item, sign-ups per `src` (excluding `test`). The CSV export has a `course` column. |

**Access tokens (decided):** a `course_access_tokens` table (enrollment_id, hash,
created_at, last_used_at, expires_at): one token per device or link. A fresh access
link adds a token and signs nobody out. Delete removes them all. Lifetime: 12 months,
renewed on use.

## 5. Limits and email volume

- Sign-up limits, the same shape as sign-in links: per address 3 per 15 minutes and
  5 per hour; per IP 10 per hour; for all courses together 20 emails per hour (the
  per-address and per-IP limits also count across courses). The
  Mailgun account's 100 per hour is split sign-in 65, course 20, alerts 15, as set
  in the API brief.
- Sender: `COURSE_EMAIL_FROM` (receipt@receiptwhere.com).
- Each email has a plain-text part plus an HTML part (the mailer is text-only
  today), an unsubscribe link, and the postal address on the legal pages: DuoNex AI
  LLC, 2508 SW 144th Pl, Burien, WA 98166, USA.
- `List-Unsubscribe: <{site base}/{slug}/unsubscribe/?token=…>` and
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. Both point at the site, never
  at the API.
- Templates take parameters, so the later 4-week drip can reuse them. No drip is
  built now.
- The wording of the three emails is in Appendix A (approved by Chat, 2026-11-30).

## 6. Prelaunch: no course before 15 Dec

`wrangler pages deploy dist` also deploys the repo's `functions/` folder, and the
prelaunch build would otherwise ship it to production with the 7 Dec website switch.
`tools/pages_deploy.sh` deploys from a staging folder that holds `functions/` only
when `site.stage` is `launch`, and CI fails a prelaunch deploy that contains any
Function. The API endpoints can be live early; nothing reaches them without the
proxy key.

**Course 2 switch (Chat, 2026-12-02).** Course 2 is live only in a launch build whose
committed `courses.enabled` lists `beyond-the-receipt`. Otherwise its pages and files are
not built, nothing links to it, its Function is not deployed, and (last check) its
Function answers 404. CI runs both cases (`course-gates`). On the API side, Course 2's
endpoints can exist before then; while it is off, nothing reaches them. The API needs
to know which courses are live only for Course 1's "Next" line (A.4): it reads
`COURSES_ENABLED` (section 7), which must match `courses.enabled`.

## 7. Configuration and previews

| Where | Variable | Notes |
|---|---|---|
| Cloudflare Pages (preview and production) | `COURSE_API_BASE` | e.g. `https://<api host>` |
| Cloudflare Pages, secret | `COURSE_PROXY_SECRET` | 32 or more random bytes, the same value as on Railway |
| Railway, secret | `COURSE_PROXY_SECRET` | |
| Railway | `COURSE_EMAIL_FROM` | `receipt@receiptwhere.com` |
| Railway | `COURSE_SITE_BASE` | `https://receiptwhere.com`, the fallback for links in emails |
| Railway | `COURSE_MAIL_HOURLY_CAP` | 20, for all courses together |
| Railway | `COURSES_ENABLED` | Switched courses that are live, comma-separated (`beyond-the-receipt` once Course 2 is on); the same as `courses.enabled` in the site repo |

**No staging API in v1.** Previews use the production API:

- **Site-base allowlist** for `X-Course-Site-Base`: exactly `https://receiptwhere.com`,
  or `https://<label>.receiptwhere-site.pages.dev`, where `<label>` is one DNS label
  (`[a-z0-9-]{1,63}`). Anything else falls back to `COURSE_SITE_BASE`.
- **Test sign-ups:** on a preview host the Function always sends `src: "test"`.
  The admin summary leaves `test` out.
- **Purge at launch:** at the launch flip, delete every enrollment with `src = test`
  or created before the flip, through the same deletion as section 4. Course 2 has its
  own go-live: when it is switched on, purge its `src = test` enrollments and those
  created before that day.

## 8. Decisions record

- Access tokens: a table, one per device or link (Chat, 2026-11-30).
- Certificate PDF: not in v1. The browser prints the page; there are no `.pdf`
  routes or endpoints (Chat, 2026-11-30).
- No staging API: the site-base header with its allowlist, `src=test`, and a purge
  at launch (Chat, 2026-11-30).
- Every endpoint behind the proxy key; unsubscribe headers point at the site
  (Chat, 2026-11-30).
- Client IP: hashed, kept for the limit window only (Chat, 2026-11-30).
- From the privacy draft (Chat, 2026-11-29): unconfirmed sign-ups deleted after
  7 days; course data, including the certificate, deleted 24 months after last
  activity with no residual record; deletion by the dashboard button or by email;
  no linking to app accounts in v1.
- The three course emails: Appendix A (Chat, 2026-11-30).
- The course is a path segment, `/v1/course/{slug}/...`, not a header; each course is a
  separate enrollment; Course 2 has 9 items, the final project last, and completes when
  all 9 are complete; Course 2 live only with `courses.enabled` (Chat, 2026-12-02).
- Marketing consent is per person across courses (section 0); the Course 2 emails and
  Course 1's "Next" line (Appendix A.4) are approved (Chat, 2026-12-02).

## Appendix A. The course emails (approved wording, Chat 2026-11-30)

Use the text exactly as written. This appendix is the single source for the API;
`docs/course/ui-copy.md` section 11 shows the same text in the site's review file.

**Sending.** From `COURSE_EMAIL_FROM` (receipt@receiptwhere.com). Each email has a
plain-text part (below) and an HTML part with the same words, where each `[label] {url}`
becomes a button labelled `label`. Mobile-friendly, plain and branded: navy text on
white, one amber button, no images needed. Headers as in section 5:
`List-Unsubscribe: <{site_base}/{slug}/unsubscribe/?token=…>` and
`List-Unsubscribe-Post: List-Unsubscribe=One-Click`.

**One config per course.** The course title, the item count and the completion phrase
come from the course's config in the API (section 0). A.1, A.2 and A.5 below show Course 1's
values written out; A.4 shows what differs for Course 2; A.5 has Course 1's "Next" line.

**Placeholders.**

| Placeholder | Value |
|---|---|
| `{site_base}` | The allowlisted `X-Course-Site-Base`, else `COURSE_SITE_BASE` (section 7) |
| `{verify_url}` | `{site_base}/{slug}/verify/?token=<verify token>` |
| `{access_url}` | `{site_base}/{slug}/access?token=<access token>` |
| `{unsubscribe_url}` | `{site_base}/{slug}/unsubscribe/?token=<unsubscribe token>` |

**Footer, the same on all three:**

```
You're receiving this because this address was entered at receiptwhere.com/{slug}.
Stop course emails: {unsubscribe_url}
DuoNex AI LLC, 2508 SW 144th Pl, Burien, WA 98166, USA
```

### A.1 Confirm your address (after sign-up; a new or pending address)

Subject: `Confirm your email to start the course`

```
Hi,

Confirm your email address to start The First-Year Business Records Guide, a free course from ReceiptWhere.

[Confirm and start the course] {verify_url}

The link works once, for 48 hours. If you didn't sign up, you can ignore this email: we delete unconfirmed sign-ups after 7 days.

ReceiptWhere
```

### A.2 Your course link (after confirming, or when a confirmed address signs up again)

Subject: `Your course link: The First-Year Business Records Guide`

```
Hi,

Here's your personal link to the course. Open it on any device to pick up where you left off.

[Open the course] {access_url}

Keep this email, and please don't share the link: it opens your course without a password. It keeps working for 12 months after you last use the course.

ReceiptWhere
```

### A.3 Course completed: REMOVED (v0.7)

Completing a course sends no email. The certificate email (A.5) replaces it.

**Notes (approved).**
- No email is sent after "Stop course emails": the stop is immediate, and the page
  says so. An unsubscribed address gets no course email at all, including A.1 and A.2
  on a new sign-up (the sign-up response is still `202`, section 4).
- Unsubscribing is per course (section 0): stopping one course's emails does not stop
  another's.

### A.4 Course 2 values (approved, Chat 2026-12-02; A.3 rows removed in v0.7)

Same templates as A.1 and A.2, with the values below. Use the text exactly as written.
Course 1's emails render word for word as A.1 and A.2, footer included.

| | `first-year-guide` | `beyond-the-receipt` |
|---|---|---|
| `{course_title}` in A.1, A.2, A.5 | The First-Year Business Records Guide | Beyond the Receipt |
| Footer path | receiptwhere.com/first-year-guide | receiptwhere.com/beyond-the-receipt |

Course 1's "Next" line moved to A.5 (v0.7.1).

### A.5 Your certificate (v0.7; on the FIRST publish of a certificate, PDF attached)

Subject: `Your certificate: {course_title}`

```
Hi {certificate_name},

Congratulations! You've completed all 8 modules of The First-Year Business Records Guide. Your certificate is attached.

[Download your certificate] {certificate_pdf_url}

Your certificate also has its own web page you can share, for example on LinkedIn: {certificate_url}

Ready to put the habit into practice? ReceiptWhere keeps every receipt in one place, read and ready when you need it.

[Get the ReceiptWhere app] {app_url}

ReceiptWhere

+ the standard footer (A.1)
```

- `{certificate_pdf_url}` = `{site_base}/{slug}/certificate/{id}.pdf`;
  `{certificate_url}` = `{site_base}/{slug}/certificate/{id}/`; `{app_url}` =
  `COURSE_APP_URL` (Railway). The PDF is attached as `ReceiptWhere-certificate-{id}.pdf`.
- Course 2 (as proposed in the API's v0.7 note): "all 8 modules and the final project of
  Beyond the Receipt" and the practice line "Ready to put your receipts to work?".
- It counts as one course email; an unsubscribed enrollment gets none. A resend
  (`POST certificate/resend`) is the same email.
- v0.7.1: Course 1's A.5 only (`first-year-guide`), and only while `COURSES_ENABLED`
  lists `beyond-the-receipt`: one line after the app button, before the sign-off, in
  the text and the HTML part. Course 2's A.5 never carries it. A learner who completes
  Course 1 and never publishes a certificate does not see the line.

```
[Get the ReceiptWhere app] {app_url}

Next: Beyond the Receipt {site_base}/beyond-the-receipt/

ReceiptWhere
```
