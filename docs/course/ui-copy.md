# First-Year Guide: interface copy for review

Every string on the course pages that does **not** come from the supplied content
(`src/content/course/`). For Chat's review; nothing here changes the course content.
`{n}` = number of modules (8), `{m}` = minutes per module (15), `{title}` = course
title, `{module}` = module number, `{module title}` = that module's title. Where a
string shows text from index.md, it says so.

Status: **approved by Chat on 2026-11-30 with edits**, which are applied below and on
the pages. Section 11 (the emails) is approved too; its source for the API session is
the appendix of `docs/course/api-contract.md` (v0.4).

## 1. Every course page

| Where | Text |
|---|---|
| Footer | the disclaimer from index.md (not mine) |
| Browser tab, landing | `{title}: a free course from ReceiptWhere` |

## 2. Landing page `/first-year-guide/`

| Where | Text |
|---|---|
| Eyebrow above the title | Free course |
| Facts under the tagline | `{n} modules` · `About {m} minutes per module` |
| Button in the header | Start the free course |
| Heading above the module cards | The `{n}` modules |
| Card label | Module `{module}` |
| Heading above the form | Start the course |
| Search description | the tagline from index.md (not mine) |

## 3. Sign-up form (landing page and "link expired" page)

| Where | Text |
|---|---|
| Field label | Email address |
| Checkbox, required | Send me the course |
| Checkbox, optional, unticked | Also send me ReceiptWhere news and tips |
| Button | Start the free course |
| Note under the button | the certificate line from index.md, then a link: Privacy Policy |
| Message: rate limit | Too many attempts. Please try again in a few minutes. |
| Message: sign in again | Enter your email address and we'll send you a new course link. |
| Message: invalid entry | Please enter a valid email address and tick "Send me the course". |
| Message: API not available | Sign-up isn't available right now. Please try again later. |
| Honeypot label, hidden from people | Leave this empty |

(The two checkbox labels are from the original brief.)

## 4. Check your inbox `/first-year-guide/check-inbox/`

The same page for every address (no enumeration).

| Where | Text |
|---|---|
| Eyebrow | The First-Year Business Records Guide |
| Heading | Check your inbox |
| Text | We've sent an email to the address you entered. Open it to go to the course; a confirmation link works once, for 48 hours. |
| Text | Nothing there after a few minutes? Check your spam folder, or [sign up again]. |
| Search description | We've sent you an email with a link to the course. |

## 5. Link no longer works `/first-year-guide/link-expired/`

| Where | Text |
|---|---|
| Heading | This link no longer works |
| Text | Confirmation links work once, for 48 hours. Enter your email address and we'll send you a new one. |
| Browser tab | This link no longer works: ReceiptWhere |
| Then | the sign-up form (section 3) |

## 6. Confirm your email `/first-year-guide/verify/` (opened from the email)

| Where | Text |
|---|---|
| Heading | Confirm your email |
| Text | Press the button to confirm your email address and open the course. |
| Button | Start the course |

## 7. Course emails: stop and stopped

`/first-year-guide/unsubscribe/` (opened from an email):

| Where | Text |
|---|---|
| Heading | Stop course emails? |
| Text | We'll stop sending you emails about the course. You keep access to the course, and your course link keeps working. |
| Button | Stop course emails |

`/first-year-guide/unsubscribed/`:

| Where | Text |
|---|---|
| Heading | You won't get course emails |
| Text | We've stopped your course emails. You keep access to the course: [go to your course]. |

## 8. Dashboard `/first-year-guide/learn/`

| Where | Text |
|---|---|
| Eyebrow | Your course |
| Heading | the course title from index.md |
| Progress | `{done}` of `{n}` modules complete |
| Button, nothing started | Start with Module 1: `{module title}` |
| Button, otherwise | Continue with Module `{module}`: `{module title}` |
| All done: status line (not a button) | You've completed every module. |
| All done: button | Get your certificate (opens the name form; opens the certificate once it is published) |
| Module status | Not started · In progress · Complete |
| Heading | Your certificate |
| Before completion | Complete all `{n}` modules to get your free certificate. |
| After completion | You've completed the course. Your certificate is ready for your name. |
| Button | Get your certificate |
| Published | Your certificate is published at its own address, so you can share it. |
| Button / link / button | View your certificate · Change the name on it · Unpublish my certificate |
| Unpublished | Your certificate is unpublished: its address shows "not found". |
| Button | Publish it again |
| Heading | Your course data |
| Text | You can delete your sign-up, your progress and your certificate at any time. See section 9 of our [Privacy Policy]. |
| Link | Delete my course data |

## 9. Module pages `/first-year-guide/learn/module-N/`

| Where | Text |
|---|---|
| Eyebrow | Module `{module}` of `{n}` |
| Back link | ← Your course |
| Under the video | Video with voiceover, about `{minutes}` min. Captions are in the video. (Chat, 2026-12-11: all eight videos have voiceover and burned-in captions in sync with it.) |
| Video's accessible name | Video: `{module title}` (`{minutes}` min) |
| Placeholder (no video yet) | Video coming soon (wording from the content brief) |
| Under "How ReceiptWhere helps" | no course copy: the site's own app-store component (`src/components/PlayComingSoon.astro`, the same one Home and the CTA use), so it switches with the rest of the site when the app is live |
| Button | Mark module complete |
| After completing | You've completed this module. |
| Navigation, first module | ← Your course / All modules |
| Navigation, last module | Your course → / Progress and certificate |
| Navigation, others | ← Module `{module}` · Module `{module}` → (with that module's title) |

All section headings on a module page ("Learning goal", the article title, "Practical
example: ...", "Do this today", "How ReceiptWhere helps", "Sources") come from the
content files.

## 10. Delete, deleted, certificate

`/first-year-guide/learn/delete/`:

| Where | Text |
|---|---|
| Heading | Delete your course data? |
| Text | This deletes your sign-up, your progress and your certificate. Your certificate's address will show "not found"; any copy you saved or printed stays yours. This can't be undone. |
| Button / link | Delete my course data · Cancel |

`/first-year-guide/deleted/`:

| Where | Text |
|---|---|
| Heading | Your course data is deleted |
| Text | We've deleted your sign-up, your progress and your certificate. Copies in our backups expire within 35 days. |
| Text | You're welcome back any time: [start the course again]. |

`/first-year-guide/learn/certificate/` (choose the name):

| Where | Text |
|---|---|
| Heading | Your certificate |
| Text | Your certificate shows the name you enter here, the course title and the date you completed the course. It gets its own web address, so you can share it, for example on LinkedIn. It is hidden from search engines, and you can unpublish it at any time. |
| Field label | Name to print on your certificate |
| Button | Publish my certificate |
| Message: invalid | Please enter a name of 1 to 80 characters. |

The certificate itself `/first-year-guide/certificate/<id>/`:

| Where | Text |
|---|---|
| Kicker | Certificate of completion |
| Lines | `{name}` / has completed / `{title}` / A free course in `{n}` modules from ReceiptWhere / Completed on `{date}` |
| Footer line | Verify this certificate at `receiptwhere.com/first-year-guide/certificate/<id>/` |
| Under it, on screen only | To keep a copy, use your browser's Print and choose "Save as PDF". |
| Browser tab | Certificate of completion: `{title}` |

Plain-text answers from the edge layer (rarely seen):

| When | Text |
|---|---|
| Certificate can't be loaded (API down) | This certificate can't be shown right now. Please try again later. |
| One-click unsubscribe from a mail app | Unsubscribed |
| Cross-site form post | Forbidden |
| Error page can't be loaded (fallback) | We couldn't complete your request, so nothing was changed. Please try again in a few minutes. |

`/first-year-guide/error/` (and `/beyond-the-receipt/error/`), shown when an API call
fails (Chat, 2026-12-12). **Proposed wording, pending Chat's OK:**

| Where | Text |
|---|---|
| Heading | That didn't work |
| Text | We couldn't complete your request, so nothing was changed. Please try again in a few minutes. |
| Text | If it keeps happening, email receipt@receiptwhere.com. |
| Link | ← Your course |
| Browser tab | That didn't work: ReceiptWhere |

## 11. The three course emails (approved; built from api-contract.md, appendix A)

From: `COURSE_EMAIL_FROM` (receipt@receiptwhere.com). Plain text shown; the HTML part
has the same words, with each `[...]` link as a button. Every email ends with the
footer below. Placeholders in `{braces}` are filled in by the API.

**Footer (all three):**

> You're receiving this because this address was entered at receiptwhere.com/first-year-guide.
> Stop course emails: {unsubscribe_url}
> DuoNex AI LLC, 2508 SW 144th Pl, Burien, WA 98166, USA

### 11.1 Confirm your address (after sign-up)

**Subject:** Confirm your email to start the course

> Hi,
>
> Confirm your email address to start The First-Year Business Records Guide, a free course from ReceiptWhere.
>
> [Confirm and start the course] {verify_url}
>
> The link works once, for 48 hours. If you didn't sign up, you can ignore this email: we delete unconfirmed sign-ups after 7 days.
>
> ReceiptWhere

### 11.2 Your course link (after confirming, or when a confirmed address signs up again)

**Subject:** Your course link: The First-Year Business Records Guide

> Hi,
>
> Here's your personal link to the course. Open it on any device to pick up where you left off.
>
> [Open the course] {access_url}
>
> Keep this email, and please don't share the link: it opens your course without a password. It keeps working for 12 months after you last use the course.
>
> ReceiptWhere

### 11.3 Course completed (after the 8th module)

**Subject:** You've completed The First-Year Business Records Guide

> Hi,
>
> Congratulations: you've completed all 8 modules of The First-Year Business Records Guide.
>
> Your free certificate is ready for your name. Once you publish it, it has its own web address you can share, for example on LinkedIn.
>
> Putting the habit into practice? ReceiptWhere keeps every receipt in one place, read and ready when you need it: {site_base}
>
> [Get your certificate] {access_url}
>
> ReceiptWhere

Notes for review:
- 11.3 links to the course link (`{access_url}`), not the certificate page, so it
  also works on a device without the course cookie; the dashboard shows "Get your
  certificate".
- No confirmation email is sent after "Stop course emails": the stop is immediate,
  and the page says so.
- The course title and module count come from one config value in the API
  (approved); the subjects and bodies above show them written out.
- `{site_base}` in 11.3 is `COURSE_SITE_BASE`.
