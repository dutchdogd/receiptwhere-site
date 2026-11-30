# Privacy Policy: course additions (DRAFT v2 for Chat's verbatim approval)

Base text: `source/receiptwhere-terms-privacy.md` as on branch `legal-fonts-privacy`
(the 7 Dec publication, with the Cloudflare paragraph). Nothing here is applied yet.
Chat's six decisions of 2026-11-29 are folded in (listed at the end). Only the
effective date in change 5 is still open: it is the date of the 7 Dec publication.

---

## Change 1: section 3, Mailgun row

Before:

> | Mailgun | Sending sign-in emails; receiving documents you forward | United States |

After:

> | Mailgun | Sending sign-in and course emails; receiving documents you forward | United States |

## Change 2: section 3, the Cloudflare paragraph (pending 7 Dec text)

Before:

> Our website, receiptwhere.com, is hosted by Cloudflare in the United States. When you visit it, Cloudflare processes your IP address and basic browser information to deliver the pages and protect the site. The website sets no cookies and uses no ads or analytics, and its fonts are served from our own site.

After:

> Our website, receiptwhere.com, is hosted by Cloudflare in the United States. When you visit it, Cloudflare processes your IP address and basic browser information to deliver the pages and protect the site. The website uses no ads or analytics, and its fonts are served from our own site. It sets no cookies, except one that keeps you signed in to our free course if you take it (see section 9).

Why: the course access cookie would make "sets no cookies" untrue.

## Change 3: new section 9 (the current section 9 becomes section 10)

> ## 9. Our free course
>
> The First-Year Business Records Guide is a free course on receiptwhere.com. You can take it without a ReceiptWhere account.
>
> - **What we collect:** your email address and whether you have confirmed it; whether you asked for ReceiptWhere news and tips, and when; the campaign code in the link you signed up from, if there was one; the modules you have opened and marked complete, with dates; when you last used the course; and, if you request a certificate, the name you want on it and the completion date.
> - **How we use it:** to confirm your email address, send you your course link, let you open the course on any device, keep your progress and issue your certificate. We use campaign codes only to count sign-ups per code, for example from a partner.
> - **Course emails:** we email you to confirm your address, to send your course link and when you complete the course. Every course email has a link to stop course emails; your access to the course continues.
> - **News and tips:** we send ReceiptWhere news and tips only if you tick that box when you sign up. It is separate from the course and off unless you tick it. You can withdraw it at any time with the link in any such email or by contacting us.
> - **Signing in:** when you confirm your email address, we set a cookie on receiptwhere.com that keeps you signed in to the course. It is used only for the course, never for advertising or analytics, and scripts on the page cannot read it. It expires 12 months after you last use the course. We store course links and sign-ins only in hashed form.
> - **What we do not collect:** we do not record how much of a video you watch, which page sent you to us, or anything else about your visit beyond what is listed above.
> - **Your certificate:** your certificate has its own web address, so you can share it, for example on LinkedIn. It shows only the name you entered, the course title and the completion date. It is hidden from search engines, and you can unpublish it from your course page at any time. When your course data is deleted, that address stops working; the PDF you downloaded stays yours.
> - **Kept apart from the app:** your course data is not combined with a ReceiptWhere account, even if you use the same email address.
> - **How long we keep it:** sign-ups that are never confirmed are deleted after 7 days. Course data, including your certificate, is deleted 24 months after you last use the course, or sooner if you ask. We keep no record of it afterwards. Copies in our backups expire within 35 days.
> - **Deleting your course data:** use "Delete my course data" on your course page, or email receipt@receiptwhere.com. We then remove your sign-up, progress and certificate.
> - The course is not intended for anyone under 18.

## Change 4: renumbering

> ## 9. Changes and contact

becomes

> ## 10. Changes and contact

## Optional change 5: the opening line

Before:

> *Effective November 10, 2026. This policy explains how DuoNex AI LLC ("DuoNex", "we") handles your information in ReceiptWhere. We do not sell your data and we do not use it for advertising.*

After (effective date as set for the 7 Dec publication):

> *Effective [date]. This policy explains how DuoNex AI LLC ("DuoNex", "we") handles your information in ReceiptWhere and in our free course. We do not sell your data and we do not use it for advertising.*

---

## Decisions folded in (Chat, 2026-11-29)

| # | Item | Decision | Where in the text |
|---|---|---|---|
| D1 | Cookie lifetime | 12 months, renewed on use | "Signing in" |
| D2 | Unconfirmed sign-ups | deleted after 7 days (the confirmation link itself expires after 48 hours) | "How long we keep it" |
| D3 | Inactive course data | deleted 24 months after last activity | "How long we keep it" |
| D4 | Certificate after D3 | deleted with the rest, no residual record; the verification page then shows "not found"; the learner keeps the PDF | "Your certificate", "How long we keep it" |
| D5 | Deletion route | "Delete my course data" on the dashboard (with a Confirm page), plus deletion on request by email | "Deleting your course data" |
| D6 | Linking to app accounts | not in v1; `receiptwhere_user_id` stays empty | "Kept apart from the app" |

Change 2 (the cookie sentence) goes out with the 7 Dec update.

## Checks against the site rules

- No analytics, referrer or video tracking is described, which matches Chat's reduced v1 scope.
- "Not intended for anyone under 18" matches section 8.
- Names no providers beyond the ones already listed (Railway, Mailgun, Cloudflare).
