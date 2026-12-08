# Beyond the Receipt (Course 2): interface copy addendum, for review

Addendum to `docs/course/ui-copy.md`. Every string on the Course 2 pages that does
**not** come from the supplied content (`src/content/beyond-the-receipt/`) and is not
already approved for Course 1, plus the certificate lines, Course 1's "Next" link and
the Course 2 emails. For Chat's verbatim approval. In place on the preview branches
(Course 2 is switched on only on `launch-preview`); nothing goes to `main` before
approval.

**Status: approved by Chat on 2026-12-02**, every string in B to H verbatim, with one
change (H.3, applied below). The email footer per course is approved on the condition
that Course 1's rendered footer is word for word unchanged; it is (H, footer note).
The emails' source for the API session is `docs/course/api-contract.md` Appendix A.

## A. Reused from Course 1, unchanged (no review needed)

All of `ui-copy.md` sections 3 to 7 and 10 apply to Course 2 as they are, with the
course title "Beyond the Receipt" where Course 1 shows its own title (the eyebrow on
the check-inbox, link, confirm, unsubscribe and deleted pages; the browser tab of the
dashboard). Module pages use Course 1's strings: "Module `{n}` of 8", "← Your course",
"Video coming soon", the app-store component, "Mark module complete", "You've
completed this module.", and the module navigation.

## B. Landing page `/beyond-the-receipt/`

| Where | Text | Status |
|---|---|---|
| Eyebrow | Course 2 of the Smart Business Records Program (index.md `program`) | approved |
| Heading, lead | the title and subtitle from index.md | content |
| Under the lead | the tagline from index.md | content |
| Fact | About 4 hours (from index.md `minutes_total`: 240) | approved |
| Button in the header | Start the free course | approved (Course 1) |
| Body | who it's for, outcomes and the module table, from index.md | content |
| Note under the body | New to keeping records? Start with the [First-Year Business Records Guide]. | approved (brief) |
| Heading above the form | Start the course | approved (Course 1) |
| Note under the button | Free certificate on completion. No ReceiptWhere account required. (index.md `certificate`) | approved |
| Browser tab | Beyond the Receipt: a free course from ReceiptWhere | approved |

## C. Dashboard `/beyond-the-receipt/learn/`

| Where | Text | Status |
|---|---|---|
| Progress | `{done}` of 9 complete | approved |
| Button, nothing started | Start with Module 1: `{module title}` | approved (Course 1) |
| Button, a module | Continue with Module `{n}`: `{module title}` | approved (Course 1) |
| Button, the project | Continue with the final project: Put your receipts to work | approved |
| List, the project's label | Final project | approved |
| List, the project's title | Put your receipts to work (final-project.md `article_title`) | content |
| All done: status line | You've completed every module and the final project. | approved |
| All done: button | Get your certificate | approved (Course 1) |
| All done: link | See the answer key | approved |
| Certificate, before completion | Complete all 8 modules and the final project to get your free certificate. | approved |

## D. Final project `/beyond-the-receipt/learn/final-project/`

| Where | Text | Status |
|---|---|---|
| Eyebrow | Final project | approved |
| Heading, lead | Put your receipts to work (`article_title`); the summary | content |
| Body | final-project.md as supplied | content |
| Button | Mark complete | approved |
| After completing | You've completed the final project. [See the answer key] | approved |
| Navigation | ← Module 8 / `{module 8 title}` · Your course → / Progress and certificate | Course 1 pattern |
| Module 8's "next" link | Final project → / Put your receipts to work | approved |
| Browser tab | Final project: Put your receipts to work (final-project.md `title`) | content |

## E. Answer key `/beyond-the-receipt/learn/final-project/answers/`

Opens only after the project is marked complete (otherwise it redirects to the project).

| Where | Text | Status |
|---|---|---|
| Eyebrow | Final project | approved |
| Heading | Final project: answer key (`title`) | content |
| Back link | ← Final project | approved |
| Body | final-project-answers.md as supplied | content |
| Button | Get your certificate | approved (Course 1) |
| Navigation | ← Final project / Put your receipts to work · Your course → / Progress and certificate | new / Course 1 |

## F. Certificate `/beyond-the-receipt/certificate/<id>/`

Same design and rules as Course 1 (public by choice, noindex, unpublish, "not found"
after deletion, print to PDF).

| Where | Text | Status |
|---|---|---|
| Kicker | Certificate of completion | approved (Course 1) |
| Lines | `{name}` / has completed / Beyond the Receipt / Course 2 of the Smart Business Records Program / Completed on `{date}` | approved, as the full set |
| Footer line | Verify this certificate at receiptwhere.com/beyond-the-receipt/certificate/`<id>`/ | Course 1 pattern |
| Browser tab | Certificate of completion: Beyond the Receipt | Course 1 pattern |

Course 1's certificate is unchanged ("A free course in 8 modules from ReceiptWhere").

## G. Course 1: "Next" link (only when Course 2 is on)

| Where | Text | Status |
|---|---|---|
| Course 1 dashboard, all-done block, under "Get your certificate" | Next: Beyond the Receipt (links to /beyond-the-receipt/) | approved |
| Course 1 email A.3 | see H.4 | approved |

## H. Course 2 emails (for the API session; contract v0.6, Appendix A)

Same templates as Course 1 (Appendix A), filled from the course's config. Shown here
with Course 2's values. Approved (Chat, 2026-12-02), H.3 with Chat's change.

**H.1 Confirm your address.** Subject: `Confirm your email to start the course`
> Confirm your email address to start Beyond the Receipt, a free course from ReceiptWhere.

(Rest as A.1.)

**H.2 Your course link.** Subject: `Your course link: Beyond the Receipt` (rest as A.2).

**H.3 Course completed.** Subject: `You've completed Beyond the Receipt`
> Hi,
>
> Congratulations: you've completed all 8 modules and the final project of Beyond the Receipt.
>
> Your free certificate is ready for your name. Once you publish it, it has its own web address you can share, for example on LinkedIn.
>
> Ready to put your receipts to work? ReceiptWhere keeps every receipt in one place, read and ready when you need it: {site_base}
>
> [Get your certificate] {access_url}
>
> ReceiptWhere

**H.4 Course 1's A.3, when Course 2 is on: one added line, after the button.** Course 1's
A.3 otherwise stays as approved, including "Putting the habit into practice? …"; only
Course 2's A.3 uses the H.3 line.
> [Get your certificate] {access_url}
>
> Next: Beyond the Receipt {site_base}/beyond-the-receipt/
>
> ReceiptWhere

**Footer, per course:**
> You're receiving this because this address was entered at receiptwhere.com/{course slug}.
> Stop course emails: {unsubscribe_url}
> DuoNex AI LLC, 2508 SW 144th Pl, Burien, WA 98166, USA

Course 1's footer renders word for word as approved on 2026-11-30 (contract v0.5,
Appendix A): with `{course slug}` = `first-year-guide`, the first line is "You're
receiving this because this address was entered at receiptwhere.com/first-year-guide.",
and the other two lines are unchanged.

## I. Content notes (not changed; for awareness)

- The final project's dataset table on the page still shows "DEPOSIT — HILL" etc.
  (em dash); edit g changed the CSV downloads only, which now say "DEPOSIT - HILL".
- Module 8's chart is now inline (edit f); its `<title>` and `<desc>` are as
  supplied, and the Markdown image's alt text is no longer used (the SVG's title and
  description are the accessible name).
