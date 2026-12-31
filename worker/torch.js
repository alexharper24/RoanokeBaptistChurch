// The Torch: rendering and the admin API.

import { loadDocs } from './store.js';

const ACCENTS = new Set(['', 'accent-crimson', 'accent-teal']);
const MAX_PDF_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function nowIso() {
  return new Date().toISOString();
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ---------------------------------------------------------------------------
// Privacy guard
//
// The printed Torch lists member birthdays and anniversaries. Those must not
// reach the public site. This looks for the shape of such a list rather than
// for particular names, and reports it back so the admin UI can refuse to
// publish until a human has looked.
// ---------------------------------------------------------------------------

const PERSONAL_HEADINGS = /\b(happy\s+)?(birthday|anniversar(y|ies))\b/i;
// 'Charlotte Pfeiffer—8/3', 'Stan & Melanie Harper - 8/3', 'Mary Owen 8/25'.
// The separator is deliberately loose: text pasted out of Word or a PDF arrives
// with em dashes, en dashes, hyphens, colons, or nothing at all, and a detector
// that only knew one of them would wave the others straight through.
const NAME_DATE_LINE =
  /^[A-Z][A-Za-z.'-]+(?:\s+[&A-Z][A-Za-z.'-]*){1,4}\s*[—–‒―~:,-]?\s*\d{1,2}\/\d{1,2}\s*$/;

export function findPrivacyWarnings(issue) {
  const warnings = [];
  const blocks = [];
  for (const c of issue.cards || []) {
    blocks.push({ where: c.heading || 'a card', text: `${c.heading || ''}\n${c.body || ''}` });
  }
  blocks.push({ where: 'the feature block', text: `${issue.feature_title || ''}\n${issue.feature_body || ''}` });

  for (const b of blocks) {
    if (PERSONAL_HEADINGS.test(b.text)) {
      warnings.push(`${b.where} mentions birthdays or anniversaries.`);
      continue;
    }
    const hits = b.text.split(/\r?\n/).filter((l) => NAME_DATE_LINE.test(l.trim())).length;
    if (hits >= 3) {
      warnings.push(`${b.where} looks like a list of ${hits} personal dates (name plus a day).`);
    }
  }
  return warnings;
}

// The people listed at the top of every issue. Staff edit them under Pastor and
// staff (section `church`, part `torch`), and the Worker passes that list in as
// opts.staff. These four are what shows if the list cannot be read.
const STAFF = [
  { name: 'Mike Tarr', role: 'Pastor', photo: 'img/torch-staff-mike-tarr.jpg' },
  { name: 'James Bradley', role: 'Outreach Director', photo: 'img/torch-staff-james-bradley.jpg' },
  { name: 'Jon Lakie', role: 'Youth Pastor', photo: 'img/torch-staff-jon-lakie.jpg' },
  { name: 'Jason Tarr', role: 'Assistant Pastor', photo: 'img/torch-staff-jason-tarr.jpg' },
];

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderRows(rows) {
  return (rows || [])
    .filter((r) => r && (r.date || r.name || r.detail))
    .map(
      (r) =>
        `<div class="event-row">${r.date ? `<div class="ev-date">${escCopy(r.date)}</div>` : ''}` +
        `<div class="ev-name">${escCopy(r.name)}` +
        (r.detail ? ` <span class="ev-time">${r.name ? '&middot; ' : ''}${escCopy(r.detail)}</span>` : '') +
        `</div></div>`
    )
    .join('\n');
}

// House rule: no em or en dashes joining clauses in visible copy. Text lifted
// out of the printed newsletter is full of them ("5:30pm— Men pray in the
// Preacher's office"), so normalise on the way to the page rather than trusting
// every future issue to be clean.
//
// A dash between two numbers is a range and stays: "8am–6pm", "2020–2024".
// Otherwise it becomes a full stop before a capital, a comma before anything
// else, which is how those sentences actually read.
/** Escape for output, with the dash rule applied. For visible prose only. */
export function escCopy(text) {
  return esc(tidyCopy(text));
}

export function tidyCopy(text) {
  return String(text ?? '')
    .replace(/([^\s—–]+)\s*[—–]\s*([^\s—–]+)/g, (m, a, b) => {
      const range = /\d/.test(a) && /\d/.test(b) && !/[a-z]{3,}/i.test(b.replace(/[ap]m/i, ''));
      if (range) return a + '–' + b;
      return a + (/^[A-Z]/.test(b) ? '. ' : ', ') + b;
    })
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** An image is either an R2 key from the admin, or a committed path under img/. */
export function imageSrc(ref) {
  if (!ref) return null;
  return /^(img\/|\/)/.test(ref) ? ref.replace(/^\//, '') : '/api/torch/file/' + encodeURIComponent(ref);
}

// Splits a card's text into the separate points it is actually making. A blank
// line starts a new point; so does a line beginning with -, *, a bullet, or the
// arrow the printed newsletter uses for its lists.
export function bodyPoints(body) {
  const MARK = /^[-*•→>]\s+/;
  const points = [];
  for (const block of String(body || '').split(/\n{2,}/)) {
    const lines = block.split(/\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    if (lines.some((l) => MARK.test(l))) {
      let current = null;
      for (const line of lines) {
        if (MARK.test(line)) {
          if (current) points.push(current);
          current = line.replace(MARK, '');
        } else if (current) {
          current += ' ' + line;
        } else {
          points.push(line);
        }
      }
      if (current) points.push(current);
    } else {
      points.push(lines.join(' '));
    }
  }
  return points;
}


// ---------------------------------------------------------------------------
// Column balancing
//
// Splitting the cards down the middle by count left four cards stacked in one
// column and two in the other. Estimate how tall each card renders and fill
// whichever column is currently shorter. The estimate only has to be good
// enough to order the decisions; it does not have to match the browser.
// ---------------------------------------------------------------------------

// Calibrated against real rendered heights at 1280px rather than guessed.
const CARD_CHROME = 92;    // heading bar, padding, and the gap below the card
const ROW_HEIGHT = 44;     // one dated line
const LINE_HEIGHT = 26;    // one wrapped line of body text
const PARA_GAP = 12;
const IMAGE_HEIGHT = 180;  // varies 120-220 with aspect ratio; this is the middle
// The tallest a section picture is drawn. style.css holds the same figures as the
// backstop for a picture whose size was never recorded.
const PIC_MAX = 440;
const PAIR_MAX = 300;

/** The width a picture is drawn at: never past its own size, never past the height cap. */
function drawnWidth(w, h, room, cap) {
  return Math.min(w, room, Math.round((cap * w) / h));
}

/** Lines a dated row takes. The date has a column of its own (.ev-date in style.css). */
const DATE_WIDTH = 122;
function rowHeight(r, contentWidth) {
  const date = Math.ceil((String(r.date || '').length * 7.8) / DATE_WIDTH);
  const words = String(r.name || '').length + (r.detail ? String(r.detail).length + 3 : 0);
  const lines = Math.max(1, date, Math.ceil((words * 7.6) / (contentWidth - DATE_WIDTH - 14)));
  return ROW_HEIGHT + (lines - 1) * LINE_HEIGHT;
}

export function estimateCardHeight(card, charsPerLine, contentWidth) {
  let h = CARD_CHROME;
  if (card.image && card.image2) {
    // Two pictures share the row, each at half the card less the gap, so the
    // card grows by the taller of the two rather than by both.
    const half = Math.floor((contentWidth - 12) / 2);
    const one = (w, ht) => (w && ht ? Math.round((drawnWidth(w, ht, half, PAIR_MAX) * ht) / w) : IMAGE_HEIGHT / 2);
    h += Math.max(one(card.image_w, card.image_h), one(card.image2_w, card.image2_h)) + 16;
  } else if (card.image) {
    // An image renders at its natural width, capped by the card. Knowing its
    // real dimensions matters: a 540px-wide graphic in a 398px column is
    // nearly 300px tall, where a 184px one is under 170px. Guessing a single
    // average here was the largest source of error in the column balance.
    if (card.image_w && card.image_h) {
      const shown = drawnWidth(card.image_w, card.image_h, contentWidth, PIC_MAX);
      h += Math.round((shown * card.image_h) / card.image_w) + 16;
    } else {
      h += IMAGE_HEIGHT;
    }
  }
  for (const r of card.rows || []) h += rowHeight(r, contentWidth);
  const points = bodyPoints(card.body);
  // A list item is indented, so it wraps a few characters sooner.
  const chars = points.length > 1 ? charsPerLine - 5 : charsPerLine;
  for (const t of points) {
    h += PARA_GAP + Math.max(1, Math.ceil(t.length / chars)) * LINE_HEIGHT;
  }
  return h;
}

// The grid is 1.3fr / 1fr (580px and 446px at desktop width), so the same
// sentence wraps to fewer lines on the left. Measured, not guessed.
const LEFT_CHARS = 95;
const RIGHT_CHARS = 72;
// Card width minus its 24px side padding.
const LEFT_WIDTH = 532;
const RIGHT_WIDTH = 398;

// A newsletter has a handful of sections, so every possible split can simply be
// tried. Greedy placement left a 226px gap on the August issue where the best
// split was 6px, which is the difference between "balanced" and "obviously
// lopsided". 2^12 is a few thousand additions; the fallback is only there so a
// pathological issue cannot hang the render.
const EXHAUSTIVE_LIMIT = 14;

// The month's own items read first and the regular sections sit under them.
//
// The first version did this as two separate balances, particular items first
// and regular ones levelled on top. It kept the order absolutely but gave up
// the balance to do it: on the September issue the estimated gap went from 5px
// to 39px, and the left column ended up with three cards to the right's five,
// so the stretch that levels the columns padded each of those three visibly.
//
// So it is one balance with a preference, not two balances. Cards are sorted
// particular-first, which fixes the order inside each column for free, and the
// only thing that can still go wrong is a column that opens with a regular
// card because every particular one went to the other side. Each such column
// costs the equivalent of 60px of imbalance. That is enough to steer the split
// whenever a compliant one is nearly as level, and cheap enough that a badly
// lopsided compliant split still loses to a level one.
const OPEN_WITH_REGULAR = 60;

export function arrangeColumns(cards) {
  const ordered = cards.filter((c) => !c.standing).concat(cards.filter((c) => c.standing));
  const anyParticular = ordered.some((c) => !c.standing);
  return balanceColumns(ordered, null, (left, right) => {
    if (!anyParticular) return 0;
    let cost = 0;
    if (left.length && left[0].standing) cost += OPEN_WITH_REGULAR;
    if (right.length && right[0].standing) cost += OPEN_WITH_REGULAR;
    return cost;
  });
}

export function balanceColumns(cards, start, penalty) {
  const n = cards.length;
  const lh0 = (start && start.leftHeight) || 0;
  const rh0 = (start && start.rightHeight) || 0;
  if (n === 0) return { left: [], right: [], leftHeight: lh0, rightHeight: rh0 };

  const hL = cards.map((c) => estimateCardHeight(c, LEFT_CHARS, LEFT_WIDTH));
  const hR = cards.map((c) => estimateCardHeight(c, RIGHT_CHARS, RIGHT_WIDTH));

  if (n > EXHAUSTIVE_LIMIT) {
    const left = [], right = [];
    let lh = lh0, rh = rh0;
    cards.forEach((card, i) => {
      if (Math.max(lh + hL[i], rh) <= Math.max(lh, rh + hR[i])) { left.push(card); lh += hL[i]; }
      else { right.push(card); rh += hR[i]; }
    });
    return { left, right, leftHeight: lh, rightHeight: rh };
  }

  let best = null;
  for (let mask = 0; mask < 1 << n; mask++) {
    let lh = lh0, rh = rh0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) rh += hR[i];
      else lh += hL[i];
    }
    let diff = Math.abs(lh - rh);
    if (penalty) {
      const L = [], R = [];
      for (let i = 0; i < n; i++) (mask & (1 << i) ? R : L).push(cards[i]);
      diff += penalty(L, R);
    }
    // Tie-break towards keeping the first section on the left, so the reading
    // order stays natural when two splits are equally balanced.
    const firstLeft = (mask & 1) === 0;
    if (!best || diff < best.diff || (diff === best.diff && firstLeft && !best.firstLeft)) {
      best = { diff, mask, lh, rh, firstLeft };
    }
  }

  const left = [], right = [];
  cards.forEach((card, i) => (best.mask & (1 << i) ? right : left).push(card));
  return { left, right, leftHeight: best.lh, rightHeight: best.rh };
}


/** One point reads as a paragraph. Two or more were running together as a wall
 *  of text, so they become a marked list. */
function renderBody(text) {
  const points = bodyPoints(text);
  if (!points.length) return '';
  if (points.length === 1) return '<p>' + escCopy(points[0]) + '</p>';
  return '<ul class="torch-points">' + points.map((t) => '<li>' + escCopy(t) + '</li>').join('') + '</ul>';
}

function renderCard(card, wide) {
  const accent = ACCENTS.has(card.accent || '') ? card.accent || '' : '';
  const pics = [
    { src: imageSrc(card.image), w: card.image_w, h: card.image_h, alt: card.image_alt },
    { src: imageSrc(card.image2), w: card.image2_w, h: card.image2_h, alt: card.image2_alt },
  ].filter((p) => p.src);
  // The recorded size goes on the tag, so the page does not jump as pictures arrive.
  const one = (p) => {
    const w = Number(p.w), h = Number(p.h);
    const size = w > 0 && h > 0
      ? ` width="${w}" height="${h}" style="width:${drawnWidth(w, h, Infinity, pics.length > 1 ? PAIR_MAX : PIC_MAX)}px"` : '';
    return `<img class="torch-card-img" src="${esc(p.src)}" alt="${esc(p.alt || card.heading || '')}"${size} loading="lazy">`;
  };
  const img = pics.length > 1 ? `<div class="torch-card-pair">${pics.map(one).join('')}</div>` : pics.map(one).join('');
  const flow = renderRows(card.rows) + renderBody(card.body);
  return (
    `<div class="torch-card${accent ? ' ' + accent : ''}${card.heading ? '' : ' no-head'}${wide ? ' wide' : ''}">` +
    (card.heading ? `<h4>${escCopy(card.heading)}</h4>` : '') +
    img +
    (wide ? `<div class="torch-flow">${flow}</div>` : flow) +
    `</div>`
  );
}

// One section far longer than everything else put together leaves the other column
// mostly empty however the rest is split. It takes the full width instead, with its
// lines in two columns.
const WIDE_WHEN_LONGER_BY = 260;

function takeWide(cards) {
  if (cards.length < 2) return null;
  const heights = cards.map((c) => estimateCardHeight(c, LEFT_CHARS, LEFT_WIDTH));
  const total = heights.reduce((a, b) => a + b, 0);
  const i = heights.indexOf(Math.max(...heights));
  const lines = (cards[i].rows || []).length + bodyPoints(cards[i].body).length;
  return lines >= 6 && heights[i] - (total - heights[i]) > WIDE_WHEN_LONGER_BY ? cards[i] : null;
}

function renderGrid(cards) {
  const wide = takeWide(cards);
  const cols = arrangeColumns(wide ? cards.filter((c) => c !== wide) : cards);
  const sides = [cols.left, cols.right].filter((c) => c.length)
    .map((c) => `<div>${c.map((x) => renderCard(x)).join('\n')}</div>`);
  const grid = sides.length
    ? `<div class="torch-grid${sides.length === 1 ? ' single' : ''}">\n    ${sides.join('\n    ')}\n  </div>` : '';
  if (!wide) return grid;
  return wide.standing ? grid + renderCard(wide, true) : renderCard(wide, true) + grid;
}

/** Full inner HTML for the #torchContent container. */
export function renderIssue(issue, opts = {}) {
  if (!issue) {
    return (
      `<div class="torch-empty"><p>The current issue is not posted yet. ` +
      `Printed copies are available at the church, and you are always welcome to ` +
      `<a href="tel:2604785500">call the office</a>.</p></div>`
    );
  }

  // The dated events list is a card like any other for layout purposes, so it
  // takes part in the balancing rather than always being forced into the left.
  const allCards = (issue.events || []).length
    ? [{ heading: 'Upcoming Events', rows: issue.events, body: '', standing: true }].concat(issue.cards || [])
    : (issue.cards || []);
  // The featured item is already at the top of the page. A section with the
  // same heading is the same item imported twice, not a second story.
  const featKey = String(issue.feature_title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const dedupedCards = featKey
    ? allCards.filter((c) => String(c.heading || '').toLowerCase().replace(/[^a-z0-9]/g, '') !== featKey)
    : allCards;

  const featureSrc = imageSrc(issue.feature_image);

  // With artwork the block runs two up, image beside the words. The picture is
  // never drawn past its own size, because one lifted out of the PDF goes soft,
  // and a tall poster is held to a set height (style.css). Without artwork the
  // block stays centred. Any one part of it is enough for it to show: a picture
  // with no title used to vanish from the page without a word.
  const feature = issue.feature_title || issue.feature_body || issue.feature_when || featureSrc
    ? `<div class="torch-feature${featureSrc ? ' has-art' : ''}">` +
      (featureSrc
        ? `<div class="feature-art"><img class="torch-feature-img" src="${esc(featureSrc)}" alt="${esc(
            issue.feature_title || issue.feature_kicker || 'Featured this month'
          )}"></div>`
        : '') +
      `<div class="feature-text">` +
      (issue.feature_kicker ? `<span class="section-label">${escCopy(issue.feature_kicker)}</span>` : '') +
      (issue.feature_title ? `<h3>${escCopy(issue.feature_title)}</h3>` : '') +
      (issue.feature_when ? `<p class="when">${escCopy(issue.feature_when)}</p>` : '') +
      renderBody(issue.feature_body) +
      `</div></div>`
    : '';

  const pdf =
    issue.pdf_public && issue.pdf_key
      ? `<p class="torch-pdf"><a href="/api/torch/file/${esc(issue.pdf_key)}">Download the printed edition (PDF)</a></p>`
      : '';

  return `
  <div class="torch-mast">
    <svg class="torch-flame" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="flameG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#e2c47b"/>
          <stop offset="55%" stop-color="#c9a24a"/>
          <stop offset="100%" stop-color="#8c0104"/>
        </linearGradient>
      </defs>
      <path d="M12 2c.4 3.2-1.8 4.6-3.1 6.4C7.4 10.1 6.5 11.9 6.5 14a5.5 5.5 0 0 0 11 0c0-2.3-1.1-4-2.4-5.6-.7.9-1.3 1.7-2.3 1.9.9-2.6.8-5.6-.8-8.3z" fill="url(#flameG)"/>
      <path d="M12 12c.2 1.5-.9 2.1-1.5 3-.5.7-.9 1.5-.9 2.4a2.4 2.4 0 0 0 4.8 0c0-1.2-.7-2-1.4-2.8-.4.4-.7.8-1.2.9.5-1.2.5-2.4.2-3.5z" fill="#fbf6f4" opacity="0.85"/>
    </svg>
    <span class="torch-issue">${esc(String(issue.issue_label || '').replace(/\s+issue\s*$/i, ''))} Issue</span>
    ${issue.verse_text ? `<p class="torch-verse">"${escCopy(String(issue.verse_text).trim().replace(/^["\u201c]+|["\u201d]+$/g, ''))}" <span class="r">${esc(issue.verse_ref)}</span></p>` : ''}
    <hr class="torch-rule">
  </div>

  <div class="torch-staff torch-card">
${(opts.staff || STAFF).map(
  (p) =>
    `    <div class="staff-person">` +
    `<img class="staff-avatar" src="${p.photo}" alt="${esc(p.name)}" loading="lazy" width="520" height="520"${p.at ? ` style="object-position:${p.at[0]}% ${p.at[1]}%"` : ''}>` +
    `<span class="nm">${esc(p.name)}</span><span class="rl">${esc(p.role)}</span></div>`
).join('\n')}
  </div>

  ${feature}

  ${renderGrid(dedupedCards)}

  <div class="torch-card" style="margin-top:0;">
    <h4>Church Family</h4>
    <p>Birthdays and anniversaries for the month are shared with our church family in the printed Torch available at the church.</p>
  </div>

  ${pdf}

  <div class="torch-give">
    <p style="margin-bottom:6px;">Zelle Electronic Giving</p>
    <p class="zelle">rbczelle@gmail.com</p>
  </div>
  ${opts.archive || ''}`;
}

export function renderArchive(issues, currentSlug) {
  const others = (issues || []).filter((i) => i.slug !== currentSlug);
  if (!others.length) return '';
  return (
    `<div class="torch-archive"><h4>Past Issues</h4><ul>` +
    others
      .map((i) => `<li><a href="/torch.html?issue=${esc(i.slug)}">${esc(i.issue_label)}</a></li>`)
      .join('') +
    `</ul></div>`
  );
}

// ---------------------------------------------------------------------------
// Data access
// ---------------------------------------------------------------------------

function rowToIssue(row) {
  if (!row) return null;
  let events = [];
  let cards = [];
  try { events = JSON.parse(row.events_json || '[]'); } catch { events = []; }
  try { cards = JSON.parse(row.cards_json || '[]'); } catch { cards = []; }
  return { ...row, events, cards, pdf_public: !!row.pdf_public };
}

export async function getPublishedIssue(env, slug) {
  const sql = slug
    ? `SELECT * FROM torch_issues WHERE status='published' AND slug=?1`
    : `SELECT * FROM torch_issues WHERE status='published' ORDER BY issue_date DESC LIMIT 1`;
  const stmt = slug ? env.DB.prepare(sql).bind(slug) : env.DB.prepare(sql);
  return rowToIssue(await stmt.first());
}

export async function listPublished(env) {
  const { results } = await env.DB.prepare(
    `SELECT slug, issue_label, issue_date FROM torch_issues WHERE status='published' ORDER BY issue_date DESC LIMIT 60`
  ).all();
  return results || [];
}

async function audit(env, slug, action, actor, detail) {
  await env.DB.prepare(
    `INSERT INTO torch_audit (slug, action, actor, detail, created_at) VALUES (?1,?2,?3,?4,?5)`
  )
    .bind(slug, action, actor, detail || null, nowIso())
    .run();
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

export async function handlePublicApi(request, env, url) {
  if (url.pathname === '/api/torch/current') {
    const issue = await getPublishedIssue(env, url.searchParams.get('issue') || null);
    if (!issue) return json({ issue: null }, 404);
    return new Response(JSON.stringify({ issue, archive: await listPublished(env) }), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  // Serve an R2 object. Only files belonging to a published issue, and only a
  // PDF that has been explicitly marked public, are reachable here.
  const m = url.pathname.match(/^\/api\/torch\/file\/(.+)$/);
  if (m) {
    const key = decodeURIComponent(m[1]);
    // Reachable only if this exact key belongs to a published issue: as the
    // feature image, as a section image, or as a PDF explicitly made public.
    const row = await env.DB.prepare(
      `SELECT 1 FROM torch_issues
        WHERE status='published'
          AND (feature_image = ?1
               OR (pdf_key = ?1 AND pdf_public = 1)
               OR cards_json LIKE ?2)`
    )
      .bind(key, '%"' + key.replace(/[%_]/g, '') + '"%')
      .first();
    if (!row) return new Response('Not found', { status: 404 });

    const obj = await env.FILES.get(key);
    if (!obj) return new Response('Not found', { status: 404 });
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set('etag', obj.httpEtag);
    headers.set('Cache-Control', 'public, max-age=86400');
    return new Response(obj.body, { headers });
  }

  return null;
}

export async function handleAdminApi(request, env, url, actor, torchStaff = () => undefined) {
  const path = url.pathname;

  if (path === '/api/admin/whoami') {
    return json({ email: actor });
  }

  if (path === '/api/admin/issues' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      `SELECT slug, issue_label, issue_date, status, updated_at, updated_by
         FROM torch_issues ORDER BY issue_date DESC LIMIT 60`
    ).all();
    return json({ issues: results || [] });
  }

  const one = path.match(/^\/api\/admin\/issue\/([A-Za-z0-9-]+)$/);
  if (one && request.method === 'GET') {
    const row = await env.DB.prepare(`SELECT * FROM torch_issues WHERE slug=?1`).bind(one[1]).first();
    if (!row) return json({ error: 'No such issue.' }, 404);
    return json({ issue: rowToIssue(row) });
  }

  if (path === '/api/admin/issue' && request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Could not read the submitted issue.' }, 400);
    }

    const slug = String(body.slug || '').trim();
    if (!/^\d{4}-\d{2}$/.test(slug)) {
      return json({ error: 'Pick a month and year for this issue.' }, 400);
    }
    const label = String(body.issue_label || '').trim();
    if (!label) return json({ error: 'The issue needs a name, for example "August 2026".' }, 400);

    // `loaded` is the issue the form was opened from. Saving onto another month that
    // already has an issue would replace it, so that is asked about first.
    if (body.loaded !== slug && !body.replace) {
      const there = await env.DB.prepare(`SELECT issue_label, status FROM torch_issues WHERE slug=?1`).bind(slug).first();
      if (there) {
        return json({
          error: `There is already a saved ${there.issue_label} issue. Load it from the list to change it.`,
          exists: { label: there.issue_label, status: there.status },
        }, 409);
      }
    }

    const warnings = findPrivacyWarnings(body);
    if (warnings.length && !body.acknowledge_privacy) {
      return json({ error: 'privacy_check', warnings }, 409);
    }

    const publish = body.status === 'published';
    const now = nowIso();
    const events = JSON.stringify(Array.isArray(body.events) ? body.events : []);
    const cards = JSON.stringify(Array.isArray(body.cards) ? body.cards : []);

    await env.DB.prepare(
      `INSERT INTO torch_issues
         (slug, issue_label, issue_date, verse_text, verse_ref,
          feature_kicker, feature_title, feature_when, feature_body, feature_image,
          events_json, cards_json, pdf_key, pdf_public, status,
          created_at, updated_at, updated_by)
       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?16,?17)
       ON CONFLICT(slug) DO UPDATE SET
         issue_label=excluded.issue_label, issue_date=excluded.issue_date,
         verse_text=excluded.verse_text, verse_ref=excluded.verse_ref,
         feature_kicker=excluded.feature_kicker, feature_title=excluded.feature_title,
         feature_when=excluded.feature_when, feature_body=excluded.feature_body,
         feature_image=excluded.feature_image,
         events_json=excluded.events_json, cards_json=excluded.cards_json,
         pdf_key=COALESCE(excluded.pdf_key, torch_issues.pdf_key),
         pdf_public=excluded.pdf_public, status=excluded.status,
         updated_at=excluded.updated_at, updated_by=excluded.updated_by`
    )
      .bind(
        slug,
        label,
        `${slug}-01`,
        body.verse_text || null,
        body.verse_ref || null,
        body.feature_kicker || null,
        body.feature_title || null,
        body.feature_when || null,
        body.feature_body || null,
        body.feature_image || null,
        events,
        cards,
        body.pdf_key || null,
        body.pdf_public ? 1 : 0,
        publish ? 'published' : 'draft',
        now,
        actor
      )
      .run();

    await audit(env, slug, publish ? 'publish' : 'save', actor, warnings.length ? `acknowledged: ${warnings.join(' ')}` : null);
    return json({ ok: true, slug, status: publish ? 'published' : 'draft' });
  }

  if (path === '/api/admin/upload' && request.method === 'POST') {
    const form = await request.formData();
    const file = form.get('file');
    const kind = String(form.get('kind') || 'pdf');
    const slug = String(form.get('slug') || 'misc');
    if (!file || typeof file === 'string') return json({ error: 'No file was attached.' }, 400);

    const isPdf = kind === 'pdf';
    const limit = isPdf ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
    if (file.size > limit) {
      return json({ error: `That file is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${limit / 1048576} MB.` }, 413);
    }
    const okType = isPdf
      ? file.type === 'application/pdf'
      : ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    if (!okType) {
      return json({ error: isPdf ? 'That is not a PDF.' : 'Use a JPG, PNG, or WEBP image.' }, 415);
    }

    const ext = isPdf ? 'pdf' : (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    // A slot name keeps section images from overwriting each other and the
    // feature image. Restricted to safe characters since it lands in the key.
    const slot = String(form.get('name') || '').replace(/[^a-z0-9-]/gi, '').slice(0, 24);
    const base = slot ? `${slug}-${slot}` : slug;
    // Every picture gets a name of its own. Named by position alone, a picture added
    // after sections were moved landed on top of another section's, and a replaced
    // one kept showing the old picture for a day because browsers hold it that long.
    const key = isPdf ? `issues/${base}.${ext}` : `features/${base}-${Date.now().toString(36)}.${ext}`;
    await env.FILES.put(key, file.stream(), {
      httpMetadata: { contentType: file.type },
    });
    await audit(env, slug, 'upload', actor, key);
    return json({ ok: true, key });
  }

  // Read the words off a picture, so a section printed as artwork does not have
  // to be retyped. This is the difference between an import that leaves three
  // sections to key in by hand and one that leaves them to proofread.
  //
  // Model choice was measured against the September 2026 issue, not guessed:
  //   moondream3.1  returned an empty object for every input shape tried
  //   llava-1.5-7b  read some words, then invented twelve calendar rows that
  //                 were not in the picture, and moved the month
  //   llama-3.2-11b needs a one-time licence acceptance on the account
  //   qwen3.8-27b   transcribed all three artwork panels exactly
  //
  // The prompt is deliberately flat. An earlier version said "largest heading
  // first", and the model spent its whole token budget reasoning about what
  // that meant on a poster whose title sits in the middle, then returned an
  // empty string. Ask for reading order and it just reads.
  //
  // It is still a machine reading a picture. The wording lands in an editable
  // field and the admin page says to check it against the print.
  if (path === '/api/admin/ocr' && request.method === 'POST') {
    if (!env.AI) return json({ error: 'Text recognition is not switched on for this site.' }, 501);
    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') return json({ error: 'No picture was attached.' }, 400);
    if (file.size > MAX_IMAGE_BYTES) {
      return json({ error: `That picture is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${MAX_IMAGE_BYTES / 1048576} MB.` }, 413);
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return json({ error: 'Use a JPG, PNG, or WEBP image.' }, 415);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    const dataUri = `data:${file.type};base64,${btoa(binary)}`;

    try {
      const MODEL = '@cf/qwen/qwen3.8-27b';
      // Call one: read. Kept to the single task that has proved reliable. A
      // combined "transcribe and rewrite" prompt made the model reason for so
      // long on the busier posters that it returned nothing at all.
      const seen = await env.AI.run(MODEL, {
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text:
              'Transcribe the text in this image exactly as printed, in reading order, ' +
              'one line per line of text. Output only the transcription. Do not write ' +
              'any line that is not visible in the image.' },
            { type: 'image_url', image_url: { url: dataUri } },
          ],
        }],
        max_tokens: 1200,
        temperature: 0,
      });
      const pick = (out) => {
        const c = out && out.choices && out.choices[0];
        return String((c && c.message && c.message.content) || (out && (out.response || out.answer)) || '').trim();
      };
      const raw = pick(seen);
      const lines = raw.split(/\r?\n/).map((l) => l.replace(/^[-*\u2022]\s*/, '').trim()).filter(Boolean);
      const heading = lines.length ? lines[0].slice(0, 80) : '';
      const rest = lines.slice(1);

      // The body is assembled from the lines, not written by a model. A second
      // call asking this model to rewrite them as a sentence never finished:
      // it reasons about which lines matter and how to case them until the
      // token budget is gone, and returns nothing (finish_reason "length",
      // content null, measured at 600 and 1200 tokens, with and without the
      // /no_think switch). Joining the lines is faithful, instant, and cannot
      // invent a date. A line ending in a colon is a lead-in for the next.
      const parts = [];
      for (const l of rest) {
        if (parts.length && /:$/.test(parts[parts.length - 1])) {
          parts[parts.length - 1] = parts[parts.length - 1].replace(/:$/, '') + ' ' + l;
        } else parts.push(l);
      }
      const prose = parts.length ? parts.join(', ').replace(/\s+/g, ' ').replace(/[.,;:]+$/, '') + '.' : '';
      return json({
        ok: true,
        heading,
        body: prose || rest.join('\n'),
        lines,
        text: raw,
      });
    } catch (e) {
      const msg = (e && e.message) || 'unknown error';
      // Workers AI 4006 is the daily free neuron allowance. It is a state the
      // editor has to explain, not a generic failure: everything still works,
      // the words just have to be typed until the allowance resets.
      const outOfQuota = /\b4006\b|daily free allocation|neurons/i.test(msg);
      return json({
        error: outOfQuota
          ? 'Text recognition has used up its free allowance for today. Place the pictures and type their wording; it resets tomorrow.'
          : 'Could not read the text: ' + msg,
        quota: outOfQuota || undefined,
      }, outOfQuota ? 429 : 502);
    }
  }

  // Admin-side file read: an editor can always see what they uploaded, even
  // for a draft or a PDF that is not public.
  const fm = path.match(/^\/api\/admin\/file\/(.+)$/);
  if (fm && request.method === 'GET') {
    const obj = await env.FILES.get(decodeURIComponent(fm[1]));
    if (!obj) return json({ error: 'Not found' }, 404);
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set('Cache-Control', 'private, no-store');
    return new Response(obj.body, { headers });
  }

  if (path === '/api/admin/preview' && request.method === 'POST') {
    const body = await request.json();
    // Point the preview's images at the admin file route. The public one only
    // serves files belonging to a published issue, which is right for the live
    // site but means a picture uploaded a moment ago 404s in the preview until
    // the issue is published. The editor is already authenticated here, so the
    // admin route serves it. Only src attributes are rewritten, so body text
    // cannot be caught by this.
    const html = renderIssue({ ...body, pdf_public: !!body.pdf_public }, { staff: torchStaff(await loadDocs(env)) })
      .replace(/\/api\/site\/photo\//g, '/api/admin/site/photo/')
      .replace(/src="\/api\/torch\/file\//g, 'src="/api/admin/file/')
      // The preview iframe is built with document.write, and lazy images never
      // load in one: the browser's near-viewport check never marks them ready,
      // so every picture stayed blank however long you waited. Load eagerly
      // here. The real page keeps lazy loading.
      .replace(/ loading="lazy"/g, '');
    return json({ html });
  }

  return json({ error: 'Unknown endpoint.' }, 404);
}
