---
name: roanoke-website-repo
description: Project state for Roanoke Baptist Church, read first every session
kind: church-site
updated: 2026-12-28
gate: G3
review_url: "https://roanoke-baptist.alexharper.workers.dev"
live_url: ""
open:
  - {id: g3-editor-access, gate: G3, blocked_on: alex, item: "The editor's sign-in address for Liz, on the Cloudflare Access list and under People in the editor"}
  - {id: g3-client-review, gate: G3, blocked_on: client, item: "Liz walks through the editor and publishes one real change"}
  - {id: g4-dns-https, gate: G4, blocked_on: alex, item: "DNS cutover. Carry the MX records exactly, add the custom domain, add /admin and /api/admin on it to the Access application, then turn off the workers.dev route"}
  - {id: g4-noindex-off, gate: G4, blocked_on: claude, item: "At cutover, remove noindex from every page and run verify.mjs against the domain"}
  - {id: g4-search-consoles, gate: G4, blocked_on: alex, item: "Google Search Console and Bing Webmaster Tools verified with the sitemap submitted"}
  - {id: g5-gbp, gate: G5, blocked_on: alex, item: "Google Business Profile complete and pointing at the site"}
  - {id: torch-fallback, gate: G3, blocked_on: claude, item: "The fallback issue written into torch.html is August 2026. Bring it up to the latest published issue"}
closed:
  - {id: g2-editor, closed: 2026-12-28, evidence: "Website editor built. See the batch record below"}
decisions:
  - {date: 2026-12-27, decision: "The editor covers everything Liz changes, on the patterns of the Teapup, Sweet Puppy Paws, Bless Your Paws and Puppy Connection editors"}
  - {date: 2026-12-27, decision: "Pages are filled from D1 on each visit, with no commit to GitHub, because this site has no generator"}
  - {date: 2026-12-27, decision: "Statement of Faith, Gospel page and Zelle address stay out of the editor"}
  - {date: 2026-12-27, decision: "The notice bar was recommended by Harper Studio, not asked for by the church"}
glossary:
  - {term: "the website editor", means: "everything at /admin", not: [CMS, dashboard, portal]}
  - {term: "the Torch", means: "the monthly newsletter and its page", not: [bulletin]}
  - {term: "part", means: "one screen of the editor, such as Ministries, saved and published as a unit", not: [section, module]}
---

# Roanoke Baptist Church

**Objective.** A site the church office keeps current without a developer. Done is the domain pointing
here and Liz publishing on her own.

**Status.** The site and the editor are built and on the review address. The README holds how they work.

**Rule that overrides convenience.** The printed Torch carries members' birthdays. No PDF, name or date
from that page goes in this public repo or on the website.
