# S1b cutover checklist

Status: plan approved (docs/ops/s1b-dns-plan.md, option B; dates there). No DNS
change without Matthijs relaying Chat's OK for that step.
Website move done Tue 8 Dec 2026 (step 4 and the legal check accepted by Chat).

**Required zone rules on receiptwhere.com, never remove (Chat, 2026-12-08):** the
Transform Rule "remove NEL" (removes `NEL` and `Report-To`, all requests) and the
Configuration Rule "no RUM" (Disable RUM, all requests). Without them Cloudflare
sends NEL and injects its analytics beacon. Details: docs/ops/s1b-dns-plan.md §6.
After any zone rule change: `tools/check_live.py https://receiptwhere.com` exits 0.

## Requirement
Cloudflare Pages serves an apex custom domain only from a full-setup Cloudflare zone
(Cloudflare nameservers): https://developers.cloudflare.com/pages/configuration/custom-domains/

## Before (days ahead)
- [ ] Zone export from Spaceship received; every record listed by name/type/TTL.
- [x] Zone added to Cloudflare (not yet active); every record copied; diff
      Spaceship vs Cloudflare = empty (names, types, values matched yes/no; key
      values never posted in chat).
      Done Thu 3 Dec (Free plan, pending): `tools/dns_diff.py` 21/21 on both pairs
      (launch1/bart, launch2/gina); the export holds nothing beyond the inventory.
- [x] **Every record DNS-only (grey cloud)** after the import, including `api` and
      `email.in`; `tools/dns_diff.py` reports it per record. 21/21, export confirms.
- [ ] Keep `_railway-verify.api`, Google site verification,
      decide on `_github-pages-challenge-*`.
- [x] TTLs lowered (300 s) at Spaceship at least one old-TTL period ahead.
      Done 3 Dec: every record reads 300 on launch1 and launch2.
- [x] **DNSSEC: remove the DS record at Spaceship ≥ 24 h before the nameserver switch**
      (DS TTL 86400 s); confirm resolvers no longer return AD for the zone.
      Done Mon 30 Nov: no DS at the .com servers from 10:42 PT; AD=false at
      Cloudflare and Google. 48 h ends Wed 2 Dec 10:42 PT.
- [ ] Cloudflare zone settings, before activation:
  - [ ] Email Routing: OFF (it would replace the MX records)
  - [ ] Managed robots.txt: OFF (as soon as the zone exists). The site ships its own
        robots.txt; `tools/check_live.py` keeps verifying its bytes.
  - [x] Network Error Logging: OFF in the zone's network settings, if the plan
        allows it (3 Dec: toggle present on Free, Off). `tools/check_live.py` reports whether the NEL / Report-To headers
        are gone. Record the outcome in docs/ops/s1b-dns-plan.md (section 6).
  - [ ] Email Address Obfuscation: OFF (would rewrite mailto links and inject a script)
  - [ ] Rocket Loader: OFF
  - [ ] Web Analytics / RUM auto-injection: OFF
  - [ ] Bot Fight Mode: OFF (sets a cookie / injects a challenge script)
  - [ ] No other HTML-rewriting feature on (Auto Minify, Mirage, Zaraz, etc.)
- [ ] Privacy edit (branch `legal-fonts-privacy`, b477c9b) ready; effective date set
      to the publish date in a final commit; merged together with the cutover.
- [ ] `GITHUB_PAGES_SERVES_MAIN` set to `false` in the same change that merges
      `site-astro` into `main`; then add `checks` as a required status check.
- [ ] `site.stage` on `main` is `prelaunch` (the website switch publishes only the
      pages live today; the launch flip is a separate commit on 15 Dec).

## Switch 1, nameservers (~Thu 3 Dec, quiet hour)
- [x] Switch nameservers at Spaceship to Cloudflare's.
      Done Fri 4 Dec 2026, 9:11 PM PT (Matthijs): bart/gina.ns.cloudflare.com. At
      9:32 PM PT Cloudflare and Google resolvers return bart/gina; dns_diff 21/21 and
      21/21 DNS-only through 1.1.1.1 and 8.8.8.8; site bytes identical (12/12).
- [x] Post-switch checks (Matthijs, Sat 5 Dec, all yes): zone Active; mail to
      receipt@ arrives in Spacemail; sign-in email arrives and its link opens the app;
      forwarded email reaches ReceiptWhere via the `in` address; Spacemail panel shows
      the DNS verified. api.receiptwhere.com: valid TLS.
- [x] 48-hour watch to Sun 6 Dec ~9 PM PT (dns_diff via 1.1.1.1 and 8.8.8.8, .com
      delegation, site bytes, API). Sat 5 Dec 8:23 AM PT: .com servers a/b/m
      delegate to bart/gina only; 21/21 and 21/21 DNS-only; bytes 12/12.
      Sat 5 Dec 8:08 PM PT: same, all green; API valid TLS.
      Sun 6 Dec 9:15 AM PT: same, all green; API valid TLS.
      Final round Mon 7 Dec 4:04 PM PT (the Sun ~9 PM round did not run; this one is
      ~67 h after the switch): same, all green; API valid TLS. No DS, no DNSKEY, AD=false.
- [x] Then: DNSSEC on in Cloudflare and the new DS at Spaceship.
      Verified Mon 7 Dec 9:41 PM PT: one DS at .com a/b/m (key tag 2371, alg 13, digest
      type 2), matches Cloudflare's KSK (digest recomputed): yes; AD=true on 1.1.1.1 and
      8.8.8.8; 21/21 matched and DNS-only via both.

## Switch 2, website (Tue 8 Dec, with the legal publication; Chat's OK on the legal diff 2026-12-05)
Trial run 5 Dec: `legal-fonts-privacy` (b3c2713) merges into `site-astro` with no
conflicts; the pre-launch build passes the verbatim, reproducibility, protected-file
and stage checks. Against the live site it differs only in Terms and Privacy (the
approved text) and adds `_headers`, `404.html` and `robots.txt` (live has no
robots.txt; GitHub Pages answers 404), as planned.
- [x] Merge `legal-fonts-privacy` into `site-astro`; CI green; preview checked.
      Done Tue 8 Dec: 38e1aa5 (4 files: Terms, Privacy, source, manifest); CI run
      48144573633 green; preview c69d7400 serves the build byte for byte, check_live
      --preview all yes; Terms e61eb463…, Privacy 93c60a98… = b3c2713.
- [x] Merge `site-astro` into `main` (`site.stage` = `prelaunch`), with
      `GITHUB_PAGES_SERVES_MAIN` = `false` in the same change. GitHub Pages keeps
      serving `pages-frozen`. Production deploy after the `production` approval.
      Done Tue 8 Dec: PR #6 merged (41d2448); Matthijs approved production; run
      48145836999 green; deployment 7f997256, check_live all yes on it and on the
      production alias. receiptwhere.com unchanged (livehash 12/12 = pages-frozen).
- [x] Add `receiptwhere.com` (and `www` → apex redirect) as Pages custom domains.
      Done Tue 8 Dec ~12:15 PM PT (Matthijs): GitHub's 4 A records and www CNAME
      deleted, both custom domains Active, www → apex 301 rule.
      **Next time (Chat, 2026-12-08):** Pages custom-domain setup can turn on Cloudflare
      Web Analytics by itself. It injected the `static.cloudflareinsights.com` beacon into
      every HTML page on the domain (not on pages.dev). After adding a custom domain,
      check Workers & Pages → project → Metrics, account Web Analytics and the zone's
      RUM setting, and grep the served HTML for `cloudflareinsights`. Cloudflare Pages also
      sends NEL / Report-To whatever the zone's NEL toggle says: a Response Header
      Transform Rule on the zone removes them (added 8 Dec).
- [x] Purge the cache; `tools/check_live.py` on the deployment URL and on the domain;
      `tools/dns_diff.py --web-switched`; NEL headers gone yes/no.
      Passed Tue 8 Dec 1:17 PM PT: check_live exit 0 on receiptwhere.com (37 yes, no
      X-Robots-Tag) and on 7f997256; dns_diff 16/16 matched and DNS-only on bart and
      gina; NEL gone: yes (Transform Rule). Fixed on the way: the Cloudflare Insights
      beacon was injected into all HTML although no Web Analytics/RUM switch was on;
      gone after a zone Configuration Rule "no RUM" (all requests → Disable RUM) and a
      purge. CSP blocked the beacon meanwhile. Chat: neither item a rollback trigger.
- [x] Live /terms/ and /privacy/ byte-identical to b3c2713's pages, and the verbatim
      check against the live pages: EMPTY. (e61eb463…, 93c60a98…; 1052 and 1850 words.)
- [x] Matthijs emails the existing users (Dec 8; no site work), only after step 4
      and the legal check pass. (All-clear given Tue 8 Dec 1:17 PM PT; sent, confirmed.)

### Step-3 rollback (Chat, 2026-12-05)
**Trigger:** any step-4 live check fails and cannot be fixed within 30 minutes.
GitHub Pages keeps serving `pages-frozen` (source unchanged, branch locked) until
step 4 passes, so this is always available.

Note: the rollback also takes the Dec 8 Terms and Privacy off receiptwhere.com
(`pages-frozen` has the 10 Nov text). The user email waits until the move holds.

Clicks (Cloudflare dashboard, Matthijs):
1. **Workers & Pages** → project **receiptwhere-site** → **Custom domains**.
2. On `receiptwhere.com`: **⋯** → **Remove domain** → confirm.
3. On `www.receiptwhere.com`: **⋯** → **Remove domain** → confirm.
4. If step 3 added a redirect for www (**Rules** → **Redirect Rules**, or **Bulk
   Redirects**): delete that rule.
5. Domain **receiptwhere.com** → **DNS** → **Records**: delete any record that now
   points `receiptwhere.com` or `www` at `receiptwhere-site.pages.dev` (CNAME).
6. **Add record** four times, each Type **A**, Name `@`, Proxy status **DNS only**,
   TTL **Auto**, IPv4 address:
   `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   (GitHub Pages' published addresses; the records as they were on 5 Dec).
7. **Add record**: Type **CNAME**, Name `www`, Target `dutchdogd.github.io`, Proxy
   status **DNS only**, TTL **Auto**.
8. GitHub, repo **Settings** → **Pages**: check that the source is still
   `pages-frozen` / root, the custom domain is `receiptwhere.com`, and **Enforce
   HTTPS** is on. Change nothing there.

Checks (me), yes/no:
- [ ] `tools/dns_diff.py` against Spaceship (its records are untouched) and both
      Cloudflare servers: 21/21 match, 21/21 DNS-only.
- [ ] `bash tools/livehash.sh https://receiptwhere.com` equals the 3 Dec baseline
      below: 12/12 (`pages-frozen` serves again, Terms and Privacy back to the 10 Nov
      text). Allow a few minutes for the 300 s TTL.

      Baseline (pages-frozen, 3 Dec; `/robots.txt` is GitHub's 404 page):
      ```
      /                                1c017cae1a9df707
      /terms/                          256afff8ceb96cd9
      /privacy/                        dfc40e123f0252dd
      /delete-account/                 3036f9de8336b80d
      /signin/                         7a1073b29363c2e2
      /.well-known/assetlinks.json     66cf6b3ec6e9a222
      /styles.css                      4e8d65fb708401f6
      /favicon.svg                     bbf5c64257d41773
      /favicon.ico                     b12a9c88d4b009cd
      /apple-touch-icon.png            27130b5fed37562e
      /robots.txt                      b620507312c5e975
      assetlinks content-type          application/json; charset=utf-8
      ```
- [ ] Mail to receipt@ and a sign-in email still arrive.
- [ ] Report to Chat with the failed check and its cause; a new date for the move
      only on Chat's OK.

## Checks after (yes/no each)
- [ ] `python tools/check_live.py https://receiptwhere.com`: protected bytes,
      assetlinks content type, one CSP per page, `/signin/` hash + no-referrer,
      **no Set-Cookie on any page**.
- [ ] No Cloudflare-injected script or rewritten mailto in any page (bytes check covers it).
- [ ] Mail to receipt@receiptwhere.com delivered (Spacemail).
- [ ] A Mailgun-sent sign-in email arrives, and its link opens via /signin/.
- [ ] Forwarding to the `in` address reaches Mailgun.
- [ ] api.receiptwhere.com reachable (TLS OK).
- [ ] www redirects to the apex.
- [ ] Re-enable DNSSEC in Cloudflare; add the new DS at Spaceship.

## After cutover, in this order (Chat, 2026-11-12)

### 1. Seven-day clean period: GitHub Pages stays available as the DNS rollback
- [x] **A day or more before cutover, and before any merge of `site-astro` into
      `main`:** create branch `pages-frozen` at the last GitHub Pages commit on `main`.
      Otherwise, once `main` holds the Astro project, GitHub Pages would serve the
      source tree instead of the site, and a DNS rollback would land on it.
      Done Thu 3 Dec 2026 at 9362b76 (main's head, the commit Pages last built).
- [x] **Immediately protect `pages-frozen`:** block pushes (restrict who can push to
      nobody / lock branch) and block deletion. It stays protected until GitHub Pages
      is turned off (step 2, day 8+).
      Done 3 Dec: lock_branch on, deletions and force pushes off, enforced for admins.
- [x] Switch the GitHub Pages source to `pages-frozen` (root), still a day or more
      before cutover. Done 3 Dec; custom domain and HTTPS unchanged.
- [ ] Confirm with `tools/check_live.py`-style byte checks that receiptwhere.com
      serves identical bytes from `pages-frozen` (protected files, `/`, assetlinks
      content type). Only then may `site-astro` be merged into `main`.
- [ ] Spaceship records stay untouched for the whole period.
- [ ] Daily for 7 days: `tools/check_live.py https://receiptwhere.com` passes; mail
      to receipt@ and a sign-in email still arrive. Any failure: decide on rollback.

### 2. Turn off GitHub Pages (day 8 or later, only after a clean period)
- [ ] Settings → Pages: unpublish; remove the custom domain there.
- [ ] Delete the `_github-pages-challenge-*` TXT record in Cloudflare DNS (if no
      longer needed). Remove the protection on `pages-frozen`, then delete the branch.
- [ ] receiptwhere.com still served by Cloudflare (check_live passes).

### 3. Make the repo private
- [ ] Set `dutchdogd/receiptwhere-site` to private. (This also takes the earlier
      commits that held the co-founder's name out of public view.)

### 4. Verify CI and deploys from the private repo
- [ ] Push a branch: the `preview` job deploys and `tools/check_live.py --preview` passes.
- [ ] A `main` deploy after `production` environment approval succeeds and
      `tools/check_live.py https://receiptwhere.com` passes.
- [ ] The required status check `checks` still reports on PRs into `main`.

## Any production deploy that removes paths (standing rule)
Cloudflare's edge cache can keep serving a removed page from an earlier deployment
(seen on the `site-astro` branch alias, 2026-11-17: `/features/` still served about
5.7 h after a deploy that removed it).
- [ ] Purge the receiptwhere.com cache in Cloudflare (Caching → Purge Everything).
- [ ] Run `tools/check_live.py` on the deployment URL **and** on
      https://receiptwhere.com; both pass.
- Applies to, among others: a rollback from the launch build to the pre-launch
  build, and redeploying a previous deployment.

## Rollback (during the 7-day period only)
Point the nameservers back to Spaceship. Its records are untouched and still point
the apex and `www` at GitHub Pages, which serves the frozen pre-cutover site from
`pages-frozen`. After GitHub Pages is turned off (step 2), rollback means
redeploying a previous Cloudflare Pages deployment instead.
