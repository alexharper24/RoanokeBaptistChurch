---
name: roanoke-website-repo
description: Project state for Roanoke Baptist Church, read first every session
kind: church-site
updated: 2026-12-31
gate: G4
review_url: "https://roanoke-baptist.roanokebaptist.workers.dev"
editor_url: "https://admin.roanokebaptist.workers.dev"
live_url: ""
open:
  - {id: g3-client-review, gate: G3, blocked_on: client, item: "Liz walks through the editor and publishes one real change"}
  - {id: g4-dns-https, gate: G4, blocked_on: alex, item: "DNS cutover. The zone waits in the church's account (added 2026-12-31) with the mail records entered and the old site's A records, so nothing changes until GoDaddy points at gracie.ns.cloudflare.com and rene.ns.cloudflare.com. Once active: attach the apex and www to the Worker, set SITE_URL to the domain, take the old /admin paths off the Access application, turn off the website's workers.dev route (the editor's own Worker, admin, keeps its address), and move the login logo address to the domain"}
  - {id: g4-domain-renewal, gate: G4, blocked_on: alex, item: "The domain registration at GoDaddy expires 2027-01-10 (read from the registry 2026-12-31). Confirm auto-renew and a working card before the cutover"}
  - {id: g4-old-account-cleanup, gate: G4, blocked_on: alex, item: "Alex's own account still holds the old database, bucket and Access application, kept as a fallback. Its Worker only forwards to the new address. Remove them once the domain has been live for a while and Alex agrees"}
  - {id: g4-noindex-off, gate: G4, blocked_on: claude, item: "At cutover, remove noindex from every page and run verify.mjs against the domain"}
  - {id: g4-search-consoles, gate: G4, blocked_on: alex, item: "Google Search Console and Bing Webmaster Tools verified with the sitemap submitted"}
  - {id: g5-gbp, gate: G5, blocked_on: alex, item: "Google Business Profile complete and pointing at the site"}
  - {id: torch-fallback, gate: G3, blocked_on: claude, item: "The fallback issue written into torch.html is August 2026. Bring it up to the latest published issue"}
  - {id: g4-privacy-page, gate: G4, blocked_on: alex, item: "Privacy page wording drafted in chat 2026-12-31 and waiting on approval. Once it is up, add its link to the Google project's Branding page and publish the Google app, which is in testing with 2 test users"}
closed:
  - {id: torch-quality-review, closed: 2026-12-31, evidence: "33 test issues at 6 widths with no faults; test.mjs 65, test-site.mjs 137. Picture height caps, long dates and addresses, one-sided columns, very long lists, and the editor faults (move up deleted a section, pictures overwrote each other, a new month kept the old featured item and the public PDF tick)"}
  - {id: g3-google-signin, closed: 2026-12-31, evidence: "Google project roanoke-baptist-church. The sign-in page shows Google beside the emailed code. Alex still to test it"}
  - {id: g3-editor-address, closed: 2026-12-31, evidence: "The editor answers at admin.roanokebaptist.workers.dev behind the same sign-in list. The website's /admin forwards there"}
  - {id: g3-torch-2027-01, closed: 2026-12-31, evidence: "January 2027 Torch published from the PDF on the GoDaddy site, read against the print, without the birthdays and anniversaries. The PDF is private in storage"}
  - {id: g4-own-account, closed: 2026-12-31, evidence: "Serving from 3aa69739c4c7fa372f1e095b0ef35647. All 7 tables matched row for row, 17 of 17 stored files matched by hash, 7 pages identical to the old address, verify.mjs 70 of 70"}
  - {id: g3-editor-look, closed: 2026-12-31, evidence: "Red headings, one-line titles and level columns on every screen. 49 forms and 12 screens measured at 8 window sizes. At 1280x600 the Pastor and staff list still scrolls 15px"}
  - {id: g3-editor-access, closed: 2026-12-31, evidence: "Both church addresses read back as admins from the live People table, and both were already on the Cloudflare sign-in list"}
  - {id: g2-editor, closed: 2026-12-28, evidence: "Website editor built. See the batch record below"}
decisions:
  - {date: 2026-12-31, decision: "The church is ready to go live. The account move comes first, while the domain still points at the old site"}
  - {date: 2026-12-27, decision: "The editor covers everything Liz changes, on the patterns of the Teapup, Sweet Puppy Paws, Bless Your Paws and Puppy Connection editors"}
  - {date: 2026-12-27, decision: "Pages are filled from D1 on each visit, with no commit to GitHub, because this site has no generator"}
  - {date: 2026-12-27, decision: "Statement of Faith, Gospel page and Zelle address stay out of the editor"}
  - {date: 2026-12-27, decision: "The notice bar was recommended by Harper Studio, not asked for by the church"}
glossary:
  - {term: "the website editor", means: "everything at admin.roanokebaptist.workers.dev", not: [CMS, dashboard, portal]}
  - {term: "the Torch", means: "the monthly newsletter and its page", not: [bulletin]}
  - {term: "part", means: "one screen of the editor, such as Ministries, saved and published as a unit", not: [section, module]}
---

# Roanoke Baptist Church

**Objective.** A site the church office keeps current without a developer. Done is the domain pointing
here and Liz publishing on her own.

**Status.** The site and the editor are built and on the review address. The README holds how they work.

**Rule that overrides convenience.** The printed Torch carries members' birthdays. No PDF, name or date
from that page goes in this public repo or on the website.
