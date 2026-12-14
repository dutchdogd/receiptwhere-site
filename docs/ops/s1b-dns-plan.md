# S1b: DNS migration plan

Status: plan approved by Chat (relayed by Matthijs, 2026-11-17) with option B: the
website switch publishes a pre-launch build; the full site goes live at launch by
flipping the stage flag. No DNS change without Matthijs relaying Chat's OK for that
step.

Source: the Spaceship DNS screen as exported 2026-11-17 (a copy of the screen, not a
zone file), checked against the authoritative servers (launch1.spaceship.net) and
public resolvers. Names and types only here; values are matched locally, never
written down or posted.

## 1. Inventory (Spaceship, 21 records)

Machine-readable copy for `tools/dns_diff.py`: `tools/dns_records.tsv`.

| # | Name | Type | TTL | Purpose | In Cloudflare |
|---|---|---|---|---|---|
| 1-4 | `@` | A ×4 | 1800 | GitHub Pages | copy, DNS-only; replaced at the web switch |
| 5 | `www` | CNAME | 1800 | GitHub Pages | copy, DNS-only; replaced at the web switch |
| 6-7 | `@` | MX ×2 | 300 | Spacemail (receipt@) | copy |
| 8 | `@` | TXT (SPF) | 300 | Spacemail | copy |
| 9 | `@` | TXT | 300 | Google site verification | copy (keeps Search Console) |
| 10 | `spacemail._domainkey` | TXT (DKIM) | 300 | Spacemail | copy, value byte-exact |
| 11 | `_autodiscover._tcp` | SRV | 300 | Spacemail client setup | copy |
| 12 | `_dmarc` | TXT | 1800 | DMARC (apex) | copy |
| 13 | `api` | CNAME | 1800 | Railway (API) | copy, **DNS-only** |
| 14 | `_railway-verify.api` | TXT | 1800 | Railway domain verification | copy |
| 15-16 | `in` | MX ×2 | 1800 | Mailgun inbound (forwarding) | copy |
| 17 | `in` | TXT (SPF) | 300 | Mailgun | copy |
| 18 | `k1._domainkey.in` | TXT (DKIM) | 300 | Mailgun | copy, value byte-exact |
| 19 | `email.in` | CNAME | 300 | Mailgun tracking | copy, **DNS-only** |
| 20 | `_dmarc.in` | TXT | 300 | DMARC (`in`) | copy |
| 21 | `_github-pages-challenge-dutchdogd` | TXT | 1800 | GitHub Pages verification | copy; delete when GitHub Pages is off |

**Every record is DNS-only (grey cloud) in Cloudflare, including `api` and
`email.in`.** Only A, AAAA and CNAME records can be proxied; the diff checks those
for proxying, and the MX/TXT/SRV rows are DNS-only by type. After switch 2 the apex
and `www` become Pages custom domains, which Cloudflare serves through its proxy by
design; every other record stays DNS-only.

Not in the list, as expected: NS and SOA (managed by the provider). No AAAA, no CAA
(so Cloudflare's certificate authorities may issue), no wildcard.

DNSSEC: **on**. One DS record at the .com parent (TTL 86400), signed zone (AD=true).
(Corrected 2026-11-30: this line said "two". The 17 Nov check counted `"type":43`
over the whole DoH response, which includes the question section; one DS answer
showed as two. There was only ever one DS record.)

### Completeness
- The screen's counts (5 + 16) match the 21 records listed.
- Every record the public lookup found is in the export; the export adds one the
  lookup never queried (`_autodiscover._tcp` SRV), confirmed on launch1 (TTL 300).
- Closed (Matthijs, 2026-11-17): no URL redirect, domain forwarding or email
  forwarding is configured at Spaceship. The 21 records are the complete set to
  migrate.
- The export lost the type and TTL columns for the second group; types and TTLs
  above come from the authoritative server.

### Spacemail on Cloudflare nameservers
Spaceship documents this setup: Spacemail works on a domain whose DNS is hosted
elsewhere, Cloudflare included, once its records are added at that DNS host:
- How to set up Spacemail DNS records on Cloudflare:
  https://www.spaceship.com/knowledgebase/set-up-spacemail-dns-records-cloudflare/
- What DNS records do I need to set up for a third-party domain?:
  https://www.spaceship.com/knowledgebase/spacemail-dns-records-third-party-domain/

The records they list are the ones in rows 6-8, 10 and 11: the two apex MX, the
SPF TXT, the DKIM TXT at `spacemail._domainkey`, and the `_autodiscover._tcp` SRV. The DKIM value comes from the Spaceship account (Advanced
DNS → Inactive records → Spacemail DNS records); it is the same value as the live
record, which the diff checks byte for byte. Their verification TXT applies to
domains registered elsewhere; this domain is registered at Spaceship. After switch
1, Matthijs checks that the Spacemail panel shows the domain's DNS as verified
(Spaceship's "Verify DNS changes" step).

(The pages answer automated clients with HTTP 403; their content was read through
search-engine copies on 2026-11-17. Matthijs can open them in a browser to check.)

## 2. Approach: two separate switches

**Switch 1, nameservers (D0):** move DNS hosting only. The Cloudflare zone holds an
exact copy of all 21 records, all DNS-only, so the answers stay identical whichever
provider a resolver asks. The website still comes from GitHub Pages (`pages-frozen`).

**Switch 2, website (D0 + 4 days):** once every resolver sees Cloudflare, add
receiptwhere.com and www as custom domains of the Pages project. Cloudflare replaces
the apex A records and the www CNAME. Rollback is restoring those 5 records in
Cloudflare (TTL 300), with no nameserver change.

What switch 2 publishes is the **pre-launch build** (`site.stage` = `prelaunch`):
exactly the files live today (holding page, Terms, Privacy, Delete account,
`/signin/`, assetlinks, styles, fonts, icons) plus `_headers` and a plain 404 page,
with Privacy carrying the Cloudflare hosting paragraph (effective date = publish
date). The S2 pages and the blog are not in it. At launch, one commit sets
`site.stage` to `launch` together with the launch Terms and Privacy.

This keeps mail, the API and sign-in links independent of the website switch, and
the website switch independent of the launch.

## 3. Timeline (dates per Chat, 2026-11-17; moved 2026-12-03)

**New dates (approved 2026-12-03, relayed by Matthijs).** The zone was not added on
Wed 2 Dec, so the dates below the list are superseded:
- **Thu 3 Dec:** zone added (Free plan), settings off, Spaceship TTLs to 300,
  `pages-frozen` created and protected, GitHub Pages switched to it, first record check.
- **Fri 4 Dec, morning PT:** final `tools/dns_diff.py` check; short status to Chat.
- **Fri 4 Dec, evening PT (quiet hour):** nameserver switch at Spaceship.
- **Tue 8 Dec:** website switch (pre-launch build), together with the legal
  publication: Privacy effective December 8, 2026; Terms effective December 15,
  2026 (paid plans); users notified Dec 8. Chat delivers the complete launch text
  file after Matthijs's review; Chat sees the rendered diff before publishing.
- **8-15 Dec:** 7-day clean period. **15 Dec:** launch flip, unchanged.

Original dates (superseded where the list above differs):
- **By Fri 27 Nov:** the exact clicks for the DS removal go to Matthijs.
- **~Mon 30 Nov (D-3):** Matthijs removes the DS records at Spaceship (registrar),
  following those clicks. Wait at least 48 h (DS TTL 86400)
  and confirm resolvers no longer return AD for the zone.
  **Done:** the clicks were not sent by 27 Nov (missed); Matthijs disabled DNSSEC at
  Spaceship on Mon 30 Nov (~10:45 PT, his note). At 10:42 PT by this machine's clock,
  a, b and m.gtld-servers.net returned no DS for receiptwhere.com (NODATA); Cloudflare
  and Google resolvers answer AD=false, A/MX resolve normally (status 0), and
  Cloudflare's resolver has already dropped its cached DS. The 48 h clock runs from
  Mon 30 Nov 10:42 PT and ends Wed 2 Dec 10:42 PT: the Thu 3 Dec nameserver switch
  keeps its date.
- **~Wed 2 Dec (D-1):**
  - Add the zone to Cloudflare (pending, not active). Delete anything Cloudflare
    auto-imports that is not in the inventory; create the 21 records from the
    export, every one DNS-only.
  - Zone settings before activation, all OFF: **Email Routing** (it would replace
    the MX records), Email Address Obfuscation, Rocket Loader, Web Analytics/RUM,
    Bot Fight Mode, Auto Minify, and any other HTML-rewriting feature. Managed
    robots.txt: OFF as soon as the zone exists (the site ships its own robots.txt;
    `tools/check_live.py` checks its bytes). Network Error Logging: OFF if the
    plan allows it (section 6).
  - Lower the Spaceship TTLs of 1800 to 300.
  - `pages-frozen` created, protected, GitHub Pages switched to it, bytes verified
    (see the cutover checklist).
  - Run `tools/dns_diff.py` with Spaceship's and the Cloudflare-assigned servers:
    21/21 match and every record DNS-only, no values printed.
- **~Thu 3 Dec (D0, quiet hour):** on my go, Matthijs switches the nameservers at
  Spaceship to Cloudflare's. Rerun the diff against public resolvers through the
  propagation window (up to 48 h, .com NS TTL 172800). Checks of section 4.
- **~Mon 7 Dec, on Chat's OK:** switch 2 (website) with the pre-launch build and
  the Privacy hosting paragraph in the same production deploy (its effective date =
  that day).
- **After it holds:** re-enable DNSSEC in Cloudflare and add the new DS at Spaceship.
- **7–14 Dec:** the 7-day clean period (cutover checklist).
- **15 Dec:** launch flip (`site.stage` = `launch`, launch Terms and Privacy), on
  Chat's OK. GitHub Pages off and repo private follow the clean period per the
  cutover checklist.

## 4. Checks after each switch (yes/no)
- `tools/dns_diff.py`: 21/21 match, every record DNS-only (after switch 1; after
  switch 2 with `--web-switched`).
- Mail to receipt@ arrives (Spacemail); a Mailgun-sent sign-in email arrives and its
  link opens via /signin/; forwarding to the `in` address reaches Mailgun.
- api.receiptwhere.com reachable over TLS.
- After switch 1: the Spacemail panel shows the DNS as verified.
- After switch 2: `tools/check_live.py https://receiptwhere.com` (protected bytes,
  assetlinks content type, CSP, /signin/, no Set-Cookie, pre-launch file set, 404),
  www → apex redirect.

## 5. Rollback
- Switch 1: nameservers back to Spaceship (its records untouched throughout).
- Switch 2: restore the 4 A records and the www CNAME in Cloudflare.
- Any production deploy that removes paths (e.g. launch → pre-launch): purge the
  domain's cache, then `tools/check_live.py` on the deployment URL and on the
  domain (cutover checklist, standing rule).

## 6. Cloudflare Network Error Logging (NEL / Report-To)
Cloudflare adds `NEL` and `Report-To` headers to every response (seen on the
previews, 2026-11-17): browsers are asked to report connection failures to
Cloudflare. They do not come from `_headers`.
- Decision (Chat, 2026-11-18): once the zone exists, turn Network Error Logging off
  in the zone's network settings if the plan allows it. `tools/check_live.py`
  reports whether the headers are present.
- If Cloudflare does not allow it, the Privacy hosting paragraph already covers it
  ("processes your IP address and basic browser information to deliver the pages
  and protect the site").
- **Outcome (2026-12-03, Matthijs):** setting available on the Free plan: yes;
  turned Off. Headers gone on receiptwhere.com: to check with `tools/check_live.py`
  after the website switch (Tue 8 Dec). Web Analytics: receiptwhere.com not listed
  (zone pending); check again after the switch.
- **After the website switch (2026-12-08):** with the zone's NEL toggle off, Pages
  still sent `NEL` / `Report-To` on receiptwhere.com, and Cloudflare injected the Web
  Analytics beacon (`static.cloudflareinsights.com/beacon.min.js`) into every HTML
  page, although no Web Analytics / RUM switch was on anywhere. Both fixed with zone
  rules (below). `tools/check_live.py` now fails on receiptwhere.com if NEL /
  Report-To are present, and on any host if served HTML contains the beacon.

### Required zone rules on receiptwhere.com: never remove
Chat, 2026-12-08. These two rules keep the site within the Privacy Policy ("no ads or
analytics") and must never be removed, disabled or narrowed:
1. **Rules → Transform Rules → Modify Response Header: "remove NEL"**. All incoming
   requests; remove `NEL` and `Report-To`.
2. **Rules → Configuration Rules: "no RUM"**. All incoming requests; Disable Real
   User Monitoring (RUM): on.

Any change to the zone's rules is followed by `python tools/check_live.py
https://receiptwhere.com` (must exit 0). If either rule is ever missing, restore it
before anything else.

## 7. Full-site preview
Branch `launch-preview`: `site-astro` with `site.stage` = `launch`, preview only
(Cloudflare preview deployments carry `X-Robots-Tag: noindex`; the `preview` job
checks it). For reviewing the launch site; never merged. Refreshed by merging
`site-astro` into it.

## 8. `tools/dns_diff.py`
Standard library only. Reads `tools/dns_records.tsv` (names, types, counts; no
values), queries two given nameservers directly, and prints per record set: match
yes/no, the record count on each side, and whether it is DNS-only. Values are
compared in memory and never printed. Proxy check: a proxied A/CNAME answers with
Cloudflare's own addresses instead of the record, so the tool looks for Cloudflare
address ranges and a missing CNAME at the Cloudflare side. With `--cf-export`, it
also reads Cloudflare's zone export locally for the explicit proxied flag of every
record and lists any record in Cloudflare that is not in the inventory (names and
types only).
