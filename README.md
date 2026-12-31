# Roanoke Baptist Church Website

A real multi-page website, optimized so the church can be found on Google. Each page is its own file with its own title, description, and search-engine metadata. The pages share one stylesheet, one script, and one image folder.

## What's in this folder

```
index.html         Home
our-church.html    Our Church (pastor, staff, and Life at Roanoke)
beliefs.html       What We Believe (Statement of Faith)
gospel.html        The Gospel
ministries.html    Ministries (kids, teens, college and career, North of 62, Christian school)
outreach.html      Outreach (bus ministry and missions)
torch.html         The Torch (newsletter)
404.html           Friendly "page not found" page
style.css          All styling (shared by every page)
main.js            All behavior: menu, Scripture pop-outs, Give modal
img/               All images, the logo, and the favicon
sitemap.xml        Lists the pages for search engines
robots.txt         Tells search engines they may index the site
.nojekyll          Tells GitHub to serve the files exactly as-is

admin/             The website editor for church staff (sign-in required)
admin/model.js     Every field the editor offers, and its rules. Browser and Worker both use it
admin/torch.html   The Torch editor, with parse-torch.js and vendor/ (pdf.js) for reading a PDF
worker/            Cloudflare Worker: the editor's API and the page rendering
schema.sql         Database tables, for a new database
migrations/        Changes to the live database, numbered. Schema only, never a person's name
seed-site.mjs      Prints the SQL that puts the site's first content in the database
sync-site.mjs      Copies the live content back into the HTML files (node sync-site.mjs <url>)
test-site.mjs      Tests for the website editor (node test-site.mjs)
test.mjs           Tests for the Torch editor (node test.mjs)
seed-2026-08.sql   The August 2026 issue, as first content
wrangler.jsonc     Cloudflare configuration
setup.mjs          One-shot Cloudflare provisioning (node setup.mjs)
verify.mjs         Post-deploy smoke test (node verify.mjs <url>)
.assetsignore      Files that must not be published to the web
```

Upload **everything in this folder** (including the `img` folder and the files that start with a dot). The most common go-live problem is uploading only the HTML and ending up with broken images.

## The domain

**Remove `noindex` at cutover.** Since 2026-09-22 every page carries `<meta name="robots" content="noindex">`, so the review copy is not indexed while GoDaddy still serves roanokebaptistonline.com. Take it off every page when DNS moves, or the new site will never appear in search.

**Legacy GoDaddy URLs.** `_redirects` sends `/about-us` to `our-church.html` and `/sermons` to the homepage (added 2026-09-22). Cloudflare applies it and GitHub Pages ignores it, which is fine because the site cuts over on Cloudflare. The old site had a page of sermon downloads and the new one has no sermons page, so that redirect is a stopgap until one exists.

Every page's address tags (canonical, social-share, sitemap, structured data) are set to **https://roanokebaptistonline.com**. If you host it on a different domain, tell me and I'll update those URLs, or do a find-and-replace for `roanokebaptistonline.com` across `index.html`, the other `.html` files, `sitemap.xml`, and `robots.txt`. The links between pages are relative, so they work no matter the domain.

## Put it online with GitHub Pages (free)

1. Create a free account at github.com.
2. Create a new **public** repository (a name like `roanoke-baptist` is fine).
3. Upload the **contents of this folder** to the repository root (Add file > Upload files; drag everything in, including the `img` folder). `index.html` must sit at the top level, not inside a subfolder.
4. Go to **Settings > Pages**, choose **Deploy from a branch**, set branch `main` and folder `/ (root)`, and save.
5. In a minute or two the site is live at `https://YOUR-USERNAME.github.io/roanoke-baptist/`.

### Use the roanokebaptistonline.com domain

1. In **Settings > Pages > Custom domain**, enter `roanokebaptistonline.com` and save (GitHub writes a `CNAME` file for you).
2. At your DNS provider (GoDaddy), set:
   - Four **A** records on `@`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - One **CNAME** on `www` pointing to `YOUR-USERNAME.github.io`
3. Wait for DNS to take effect (minutes to a few hours), then check **Enforce HTTPS**. SSL is automatic, nothing to buy.

## Getting found on Google (this is the SEO part)

Already built into the site:
- Each page has a location-specific title and description ("... in Roanoke, Indiana").
- The home page carries **Church structured data** (address, phone, service times) that feeds Google's map and local results.
- Social-share tags so a shared link shows a title, blurb, and the church photo.
- A sitemap and robots file so search engines can find and index every page.

What you still need to do off the site (this is what actually drives local traffic):

1. **Google Business Profile** at google.com/business. Claim/verify "Roanoke Baptist Church, Roanoke IN." This is the single biggest lever for showing up on Google Maps and local search.
2. **Google Search Console** at search.google.com/search-console. Add the site and submit `sitemap.xml` so it gets indexed in days rather than weeks.
3. Link the website from the church **Facebook** page.
4. Keep the **name, address, and phone identical** across the website, Facebook, and Google. Consistency helps ranking.

## Visitor analytics (optional)

GitHub Pages keeps no visitor logs. To see traffic, create a free Google Analytics property, copy the Measurement ID (`G-XXXXXXXXXX`), and send it to me. I'll add the snippet to every page. It shows page views, city-level location, and device, but not individual visitor IP addresses.

## The website editor

Church staff change the site themselves at `/admin`. They can edit the notice bar, service times
and events, the home page, the ministries, the outreach cards, the pastor and staff, the church
photos, the address, phone and email, and the monthly Torch.

**Save, then publish.** Save keeps a change in the editor, and the page beside the form shows how it
will look. Publish puts it on the website at once. Every published version is kept under History and
can be brought back.

**The database owns this content, not the files.** Each editable part of a page sits between
`<!--cms:NAME-->` and `<!--/cms-->`. On Cloudflare the Worker fills those parts from the database.
What is in the file is only the fallback, shown if the database cannot be reached. To change
wording inside those marks, use the editor. A change to the file alone never shows. Everything
outside the marks is still a plain file, edited here and deployed.

**Why it does not commit to GitHub.** The Teapup, Sweet Puppy Paws and Bless Your Paws editors publish
by writing data files to the repo and rebuilding. Those sites have a generator, and this one does not.
The Torch page was already drawn from the database on each visit, so the rest of the site works the
same way. There is no token to expire, no build to wait for and no build to fail.

**One fact, one place.** A service time feeds the black strip, the weekly schedule, the footer of every
page, the search descriptions and the hours Google reads. The phone, email and address work the same way.

**Not in the editor, on purpose.** The Statement of Faith and the Gospel page are doctrine. The Zelle
address is where money goes, so nobody who gets into the editor can redirect giving. Harper Studio
changes all three by hand.

**Who gets in.** A person must be on the Cloudflare Access sign-in list and under People in the editor.
Being on one list alone opens nothing.

**Backups.** The Worker writes the whole database to the private bucket once a day, under `backups/`,
and keeps 90 days.

**After a round of published changes,** run `node sync-site.mjs https://<the site>` and commit, so the
fallback in the files is not months old.

### Editor tests

`node test-site.mjs` and `node test.mjs` need no network. `node test-site.mjs --seed` also proves
that the first content reproduces the files, which only holds until the content is changed.

To open the editor locally, put `DEV_IDENTITY=you@example.test` in `.dev.vars` (gitignored) and add that
address to `people` in the local database. It works on localhost only.

## Brand colours and the one deliberate departure

The site uses the church brand kit: **#8B0000** red, **#C49D14** gold,
**#000000** black, **#F6F2E7** ivory, set in **Lora**.

Every colour pairing was measured against the WCAG AA minimum (4.5:1 for body
text, 3:1 for large text). All of them pass except one:

| Pairing | Ratio | Verdict |
|---|---|---|
| Black on ivory | 18.77 | passes |
| Red on ivory | 8.95 | passes |
| Ivory on red | 8.95 | passes |
| Gold on black | 8.18 | passes |
| **Gold as text on ivory** | **2.30** | **fails, needs 4.5** |
| **Gold as text on white** | **2.57** | **fails, needs 4.5** |

**#C49D14 cannot be used for text on a light background.** It is roughly half
the required contrast and would be hard to read for anyone, not only people
with low vision.

So the gold is used exactly as a gold should be: fills, rules, icons, borders,
and text on the black. Where gold *text* is wanted on a light ground, the site
uses **#81670D** instead. That is the same hue (46.7 degrees) taken down in
lightness until it clears: 4.84 on the ivory, 5.41 on white. Side by side it
reads as the same gold, a little deeper.

Please do not "fix" these back to #C49D14. The brand colour is intact
everywhere it works.

One more measured decision: the home page hero puts text over a photo. The
scrim behind it is set to the depth where the gold eyebrow reaches 5.19:1
against the brightest part of the sky. At the first value it was 3.88:1, which
fails.

**Grimpt Brush**, the script face in the brand kit, is not a web font and is
not loaded. It already appears inside the logo artwork, which is how it
reaches the page.

## The footer folds on a phone

At 390px wide the footer measured 912px, more than a screenful. Below 900px, where the
footer grid already drops to one column, **Explore** folds behind its own heading and the
footer is 726px. Desktop is unchanged at 384px.

**Only Explore folds, on purpose.** Service Times ends with the church phone number, and
the bottom bar carries the street address but not the number, so folding that column
would put the phone behind a tap. If the number is ever moved down beside the address,
add `class="footer-col"` to the Service Times `<div>` in the six pages and it folds too,
taking the footer to roughly 570px. Nothing else has to change.

The button, its chevron and the panel are built by `main.js` from the heading and list
already in the markup, so the pages carry only `class="footer-col"`. That keeps the
heading text written once, and it means a footer whose script never loaded still shows
every link under a plain heading rather than hiding them behind a control that cannot
open them.

## A couple of honest notes

- The **Give** button opens a simple on-page note with the Zelle address. A static site can't process payments directly; if you want a real online-giving button later, link out to a provider.
- **Ministry photos (2026-11-05).** Each ministry card uses a photo the church supplied: `img/ministry-*.jpg` and `ministry-christian-school.png` on Ministries, `img/outreach-bus.jpg` and `outreach-missions.jpg` on Outreach. The school logo is shown whole on white, because cropping a logo to the 4 by 3 frame cut it off. The bus photo is anchored left for the same reason. The photos from before are still in `img/` and unused.
- The welcome/building photo is low-resolution; a higher-resolution original would sharpen it.
- The choir photo leads the "Life At Roanoke Baptist" gallery on **Our Church**, and the "Boldly Go!" flag display anchors a missions banner at the bottom of **Outreach**. Full-size originals are kept in `img/archive/`; the web copies in `img/` are resized to 1200px wide.
- The Torch file in this repo holds **August 2026** as the fallback, transcribed from the printed PDF, minus the birthdays and anniversaries. Visitors see the latest issue from the database. Two graphics were lifted out of that PDF (`img/torch-2026-08-*.jpg`); the rest of its images are clip art and were left behind.
- **Hosting:** the site and editor run in the church's own Cloudflare account since 2026-12-31. The old address in Alex's account forwards to it.
- **Editor address:** staff sign in at https://admin.roanokebaptist.workers.dev. It is a small Worker named `admin` that hands every request to the website's Worker. Deploy it with `wrangler deploy --config wrangler.admin.jsonc`, which is only needed when `worker/admin-host.js` changes.
- **Pending:** the DNS cutover (see `_claude-state.md`).
- **Not yet decided:** the September 5 Steele/Bachman wedding was in the printed August issue but is left off the website, since it names private individuals on a page anyone can read. Add it back if the church would rather it were public.

## The Torch editor (Cloudflare)

The newsletter page is no longer hand-coded each month. Church staff open **The Torch** in the
website editor and publish it themselves.

### How it works

`torch.html` ships with the latest issue written into it as ordinary HTML. When
the site runs on Cloudflare, the Worker looks up the current issue and swaps that
content in before the page reaches the visitor, so search engines see real text
rather than something filled in afterwards by JavaScript. If the database is ever
unreachable, the page falls back to the copy baked into the file. It cannot go
blank.

### A note on privacy

**The printed Torch lists member birthdays and anniversaries. The website does
not, and should not.** About two dozen full names with dates appear in the August
2026 PDF. Publishing those puts real people's dates of birth on a public page that
Google will index.

Three things enforce this:

1. There is no database column for personal celebration dates.
2. The "fill in events from this text" button skips anything under a birthday or
   anniversary heading, and says how many lines it left out.
3. Publishing is blocked with a warning if the content still looks like a list of
   names and dates. A person has to confirm before it will save.

The uploaded PDF is kept privately by default for the church's own records. There
is a checkbox to publish it for download, and it is off on purpose. Do not tick it
while the PDF contains the birthday page.

### First-time setup

Sign in once, in a normal terminal window so it can open a browser:

```bash
node node_modules/wrangler/bin/wrangler.js login
```

Use that exact form rather than `npx wrangler login`. On the current machine the
npm and npx shims resolve into another user's profile and fail with `EPERM`.

Then, from this folder:

```bash
node setup.mjs
```

That creates the database and the bucket, writes the database id into
`wrangler.jsonc`, applies the schema, seeds the August 2026 issue, and deploys.
It is safe to run more than once; each step checks for what already exists. It
prints the account it is about to use, so stop it there if that is the wrong
Cloudflare account.

`npm run setup` does the same thing on a machine with a working npm. On the
current one, call `node` directly as above and skip npm altogether.

Then create the Access application that guards the editor:

1. Cloudflare dashboard, **Zero Trust > Access > Applications**, add a
   self-hosted application covering `roanokebaptistonline.com/admin` and
   `roanokebaptistonline.com/api/admin`.
2. Policy: **Allow**, include the specific staff email addresses. A Gmail address
   is fine. The one-time PIN login emails a code, so there is no password and no
   account for anyone to create.
3. Copy the application's **AUD** tag (on the app's **Details** tab, which only
   appears once the app is saved) and your team name into `ACCESS_TEAM_DOMAIN`
   and `ACCESS_AUD` in `wrangler.jsonc`, then deploy again. Neither value is a
   secret; both are safe in the committed config.

   Add the destinations as **public hostnames with a path** (`/admin` and
   `/api/admin`), not as a **Workers** destination. A Workers destination covers
   the whole worker, which puts the login wall in front of the entire public
   church website. That happened once during setup.
4. After the DNS cutover, **turn off the `workers.dev` route**. Access is
   attached to specific hostnames, so any other hostname reaching the worker is
   a way around it. For the same reason `preview_urls` is set to `false` in
   `wrangler.jsonc`: a versioned preview hostname is not covered by the Access
   application. The worker verifies the signed Access token on every admin
   request as a second line of defence, and that was confirmed by hitting a
   preview URL with a forged token, but it should never be the only line.

Until steps 1 to 3 are done, `/admin` returns "sign in required" and refuses
everything. That is the intended state, not a bug.

### Running it locally

```bash
node node_modules/wrangler/bin/wrangler.js dev --persist-to ../.wrangler-state/roanoke
```

`--persist-to` has to point outside this folder. The site files are served from
the repository root, so Cloudflare's local database writes would otherwise look
like edited files and the dev server would restart in a loop.

### After any deploy, check it

```bash
node verify.mjs https://roanokebaptistonline.com
```

It confirms every page answers without a redirect, the editor is locked, no
source or config file is being served, and no member birthdays reached the
public page. It exits non-zero if anything is wrong.

This exists because the first deploy published `seed-2026-08.sql`, `setup.mjs`,
and `.gitignore` by accident. The asset directory is the repo root, so
`.assetsignore` is the only thing keeping a new file out of the public site, and
the first version of it listed files by name rather than by extension. Anything
new added to this folder is public until proven otherwise; run this and see.

### Publishing an issue

Sign in at `/admin`, open **The Torch** and choose the month's PDF. It fills in the month, the
masthead verse, the dated events, and the sections, and keeps a copy of the PDF
on file at the same time. Read through what it produced, fix anything wrong, add
pictures if you want them, then **Preview** and **Publish**. Drafts are saved but
not visible to the public.

Turn on **Update as I type** in the preview and the page redraws as you work. It
is drawn by the same code the website uses, so it is not an approximation.

**What the import gets right, and what it does not.** On the August 2026 issue it
found the month, the verse, all nine dated events, and four sections, and left
the birthdays and anniversaries out. It does not fill in the featured item, and
because the newsletter is laid out in two print columns some text lands in the
wrong section: text from one column can be picked up under the previous column's
heading. Headings set with drop caps can come back with the words run together
("Roanokebaptist Schoolnews"). Treat the result as a first draft, not an answer.

If a PDF will not read, there is a paste box under "Or paste the text instead"
that runs the same parser over text copied out of the document.

## Security

The public pages take no input. The editor is behind Cloudflare Access, the Worker checks the signed
token itself on every request, and a change is refused unless it comes from the site's own pages. Protect
the GitHub, Cloudflare and domain logins with strong passwords and two-factor authentication. The
repository is public, so never put anything private in it.
