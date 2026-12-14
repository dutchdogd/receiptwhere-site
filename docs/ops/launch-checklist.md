# Launch checklist (site)

Release order (Matthijs, 2026-11-17):

1. **Site launch with Android v1.0, ~15–17 December 2026.** The S2 pages (Home,
   Features, Pricing, About) and the blog go public together with the launch Terms
   and Privacy. Production deploys only after Matthijs relays Chat's OK.
2. **Web app release, early January 2027.** The web-app wording and the Sign in link
   switch then, in a separate site release.

## A. Site launch with Android v1.0 (mid-December)
- [x] **Flip done: Mon 14 Dec 2026** (moved from Tue 15: the app went live on Google
      Play on 14 Dec, 04:26 PT). Chat's OK and Matthijs's approval. `main` **a3e45ef**
      (`--no-ff` merge of `site-astro` a2bd324, `site.stage` = launch); production
      deployment **2cce8ecb** (run 49361099582: checks, course-gates, production all
      green; Functions: first-year-guide only). Cache purged by Matthijs.
      `tools/check_live.py https://receiptwhere.com --stage=launch`: no failures
      (protected bytes, no cookies, no NEL, no beacon, robots.txt and sitemap, the
      Google Play link in #get, no "coming soon" for the Android app). Course sign-up
      page /first-year-guide/ loads (200, form, indexable, canonical). Rollback, if
      ever needed: Pages deployment 7f997256, purge, `check_live --stage=prelaunch`,
      then revert on `main`.
- [x] **BLOCKING before the Fri 11 Dec submission: launch Terms published.**
      Published **Tue 8 Dec 2026** with the website move: **Privacy effective
      December 8, 2026; Terms effective December 15, 2026** (paid plans). Text:
      Matthijs's approved launch file (5 Dec) with the approved course paragraphs
      kept (branch `legal-fonts-privacy`, b3c2713); Chat's OK on the rendered diff
      (2026-12-05). Through the protected-file process: verbatim check EMPTY,
      `protected.sha256` updated, `tools/check_live.py` on receiptwhere.com exit 0;
      live /terms/ and /privacy/ byte-identical to b3c2713 and verbatim against the
      live pages: EMPTY (8 Dec, 1:17 PM PT).
- [x] User email about the updated Terms and Privacy, sent by Matthijs (Dec 8; no
      site work). Confirmed sent.
- [x] Rerun the copy conflict check of every page against the **launch** version of
      the Terms and Privacy; report each line that conflicts (do not change copy
      without a decision). **Done with Matthijs's 11-item review, "all fine" (14 Dec).**
- [x] **Verify before launch:** Pricing FAQ "Deleting your account also stops the
      renewal." Keep it only if billing cancels the Google Play subscription on
      account deletion; otherwise remove it (needs Chat's OK on the wording).
      **Verified true (Chat, 14 Dec: B3, 0029, tested end to end, RevenueCat
      `renewal_canceled`). Kept.** Sentence per Chat (14 Dec): "Deleting your account
      also stops the renewal, but it doesn't refund the current period, and your
      access ends when you delete it."
- [x] Launch facts kept from S2 (#1, #5, #8): paid plan and prices, Google Play
      billing, 50 / 300 receipts a month: confirm each matches the launch Terms and
      the app. **#5, CSV export: paid plan, January (not at launch)** (decision
      2026-11-25): the site says "coming in January" everywhere and the paid card
      lists no export bullet; confirm the launch Terms and the in-app plan
      description don't offer export at launch either.
- [ ] **CSV export vs the API's CSV contract (§7f), as released:** confirm the column
      names and the status wording the site shows (Home "From receipt to record"
      table: date, merchant, total, tax, payment, business/personal, status; status
      values "checked" / "confirmed"; Features "Accounting-ready export"; Pricing
      note "accounting-ready CSV export"). List every mismatch; do not change copy
      without a decision.
- [ ] Home "Coming next" line under the table (QuickBooks and Xero formats, journal
      entries posted for you): still accurate as a "coming next" statement at launch.
- [ ] **Document types vs the release replay:** the five categories the site names
      (Home hero line; Features → Capture → "What it reads"; Home step 1): store
      receipts, online orders, bills (utilities), subscriptions and apps, invoices.
      For each, confirm the release replay has documents of that type reading
      correctly; list any category that doesn't (do not change copy without a
      decision). No bill due dates or reminders anywhere on the site (v1.1).
- [ ] Business / Personal (v1.0, Features → Organise and use): confirm the app ships
      it as described (one-tap mark, set before scanning, totals split).
- [x] Google Play: replace "Coming soon to Google Play" with the real Play link.
      App live on Google Play 14 Dec 2026, 04:26 PT; the site flip moved to Mon 14 Dec
      (Chat). "Get it on Google Play" → `PLAY_URL` (src/lib/site.ts, the one source),
      a text button, no badge; iPhone line "iPhone app coming after Android".
      `tools/check_live.py` checks the Home #get link and that no page says the
      Android app is coming soon.
- [ ] Web app stays "coming": Features "On your computer — coming in January"; no
      Sign in link in the nav.
- [ ] About: founder photo per Matthijs (src/data/about.ts). The co-founder is not
      named publicly anywhere (pages, meta, structured data; CI: tools/check_names.py).
- [ ] No draft posts in the production build (CI: tools/check_drafts.py).
- [ ] S4 SEO basics done (robots.txt, sitemap, 404).
- [ ] S1b cutover done (docs/ops/s1b-cutover-checklist.md). Website move done
      Tue 8 Dec; the clean period and GitHub Pages off / repo private remain.
- [x] **Courses at the 15 Dec flip (Chat, 2026-12-08):** only the First-Year Business
      Records Guide goes live (it follows `site.stage`). **Course 2 (Beyond the
      Receipt) stays preview-only:** `courses.enabled` on `site-astro` / `main` keeps
      it unlisted (it is listed only on `launch-preview`). It goes live in a separate
      release once its course API part is deployed (planned by **Mon 21 Dec**), on
      Chat's OK. Course sign-up answers 403 on previews until the course API is
      deployed and configured: expected. **At the flip (14 Dec): only the First-Year
      guide went live; Course 2 off (no Function, not in the sitemap).**
      **Open for Mon 21, before Course 2 goes live:** right after some deploys a course
      landing page (`/first-year-guide/`, `/beyond-the-receipt/`) answered 404 for a
      few seconds, then 200 (CI check_live, 14 Dec). Find the cause.
- [x] **Course Functions configured on Cloudflare Pages** (Matthijs, 9 Dec; Production
      and Preview): `COURSE_PROXY_SECRET` (Secret, exact name; the same 64-hex value as
      Railway rw-api's `COURSE_PROXY_SECRET`; value never in chat or repo) and
      `COURSE_API_BASE` = `https://api.receiptwhere.com` (Text). The router sends the
      secret as `X-Course-Proxy-Key` to `/v1/course/{slug}/…` (contract v0.6). Effective
      from the next deployment only.
- [x] **Course pages: Referrer-Policy `same-origin` instead of `no-referrer`** (Chat's
      OK 2026-12-11; replaces the 29 Nov rule; cross-site still gets no referrer, so its
      intent holds). Reason: under `no-referrer` browsers send `Origin: null` on the
      course's own form POSTs, and the Function's same-origin check refused the first
      real sign-up with 403 "Forbidden" (11 Dec, before any API call). Branch
      `course-origin-fix` (2fb8561), with two regression tests (policy is never
      `no-referrer`; an `Origin: null` POST is refused without an API call), both kept.
      Merge into `site-astro` after Matthijs's retry passes steps 1–2 (sign-up, verify
      email); **must be in the 15 Dec production build.** Retry passed (sign-up and
      verify, Matthijs, 11 Dec); merged into `site-astro` as e362ff3.
- [x] **Course sign-up end to end on ONE fresh `launch-preview` build**, passed only
      when the API session confirms every step in its request log (Chat, 2026-12-12).
      11 Dec run: NOT passed. Steps 1–5 and certificate publish/view reached the API
      (enrollments A on 335484b5 and B on the launch-preview alias); unpublish,
      unsubscribe and delete never reached it. My "passed" report on 11 Dec was
      premature (sent before enrollment B signed up) and is withdrawn. Rerun after the
      Functions show an error page whenever an API call fails.
      **12 Dec: passed, every step confirmed in the API log; Chat: "C1 passed
      (API-confirmed on 0ae4e69e)"** (UTC, 12 Dec):
      - a7875bca (launch-preview a4e8eed, error-page fix), run C: sign-up, verify,
        me, 8 × progress, publish, public read, unpublish, page-form unsubscribe,
        delete, 04:47–04:52.
      - a7875bca, run D: emailed course link in a private window (POST session
        200, 05:30:48 and 05:31:40); RFC 8058 one-click unsubscribe 200 at 05:24:50
        (Gmail offered no button, so the POST went to the List-Unsubscribe URL);
        delete 05:32:22. Its "not found" after the unpublish never reached the API:
        the address was not the certificate's (no history in the private window).
      - 0ae4e69e (launch-preview 1460c21: same router, plus the approved error-page
        wording and a certificate-id test), run E, driven by the API session through
        the site: verify, 8 modules, publish, public read 200, unpublish, public read
        **404 from the API**, delete, 05:54:42–05:54:53.
      - Zero rows remain for C, D and E. The certificate id pattern accepts `-` and
        `_` (probes 05:35:11 reached the API), and certificate pages are
        `private, no-store`, never cached.
      - Not one single build: the certificate 404 was proven on 0ae4e69e, which has
        the same router as a7875bca.
      - Two older src=test enrollments remain; the launch purge removes them.
        **Done: the API session purged all 3 src=test enrollments at 17:46 UTC,
        14 Dec, before the flip (all 8 course tables at 0).**
- [x] **Launch review by Matthijs, Thu 10 or Fri 11 Dec** (~15 min on the phone, on
      https://launch-preview.receiptwhere-site.pages.dev): Home, Features, Pricing
      (wording against Terms §6), About, Blog, First-Year guide, Beyond the Receipt,
      Terms/Privacy dates, the 404 page, Delete account and Sign in, and the new
      "Free course" menu item + the home card on the phone (does the menu wrap
      tidily on a narrow screen?). Sign-up forms: look, don't submit (403 until the
      course API is deployed). Result: page → change, or "all fine".
      **Done 14 Dec (11 items): "all fine"; the menu is 2 lines on Matthijs's phone.**
- [x] **`course-findable` (0a4db2f, approved by Chat 2026-12-08 incl. "See the free
      course"):** menu item and footer link "Free course" → /first-year-guide/, and a
      home card. Merge into `site-astro` only after the launch review confirms the
      mobile menu looks fine; if it wraps untidily, propose the smallest fix (e.g.
      label "Course", or a compact mobile menu) on `launch-preview` first.
      **Merged into `site-astro` as 31c088a (14 Dec, flip step 1).**

## B. Web app release (early January)
- [ ] app.receiptwhere.com is live (DNS record exists, TLS OK).
- [ ] Add "Sign in" to the nav, linking to https://app.receiptwhere.com
      (src/layouts/Base.astro; the S2 design's placement).
- [ ] Features "Coming next": move "On your computer" out of "coming" (drop
      "— coming in January"; wording per Chat), and recheck every page for
      web-app wording.
- [ ] Recheck the copy against the Terms and Privacy in force at that date.

## C. CSV export ships (paid plan, January)
Only once export is live in the app for paid users (wording per Chat):
- [ ] Drop the "coming in January" export wording: Home step 3 ("Find and total";
      "…is coming in January"), Home "From receipt to record" ("From January you
      can export…"), Features "Accounting-ready export — coming in January",
      Pricing note under the paid card ("Coming to the paid plan in January: …").
- [ ] Pricing: put "Accounting-ready CSV export" back as a paid-plan bullet and
      remove the note.
- [ ] Recheck the columns and status wording against the CSV contract (§7f) as
      shipped, and the Terms and Privacy in force at that date.
