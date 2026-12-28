#!/usr/bin/env node
/**
 * Tests for the site editor: the content model, the renderers, and the Worker's admin API
 * against a real SQLite database standing in for D1.
 *
 *   node test-site.mjs
 *
 * Nothing needs to be running. test.mjs covers the Torch.
 */
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SECTIONS, clean, tidy, photosIn, clock } from './admin/model.js';
import { applyContent, gallerySizes, hours, REGION_NAMES } from './worker/site.js';
import { SEED } from './worker/seed.js';
import { siteAdminApi, loadDocs, servePhoto } from './worker/store.js';
import { backup, backupDue } from './worker/backup.js';

let pass = 0; const fails = [];
const ok = (name, cond, extra) => { if (cond) pass += 1; else fails.push(name); console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}${cond || extra === undefined ? '' : `  => ${JSON.stringify(extra).slice(0, 400)}`}`); };
const copy = (x) => JSON.parse(JSON.stringify(x));
const PAGES = ['index', 'our-church', 'beliefs', 'gospel', 'ministries', 'outreach', 'torch'];
const page = (n) => readFileSync(`${n}.html`, 'utf8').replace(/\r\n/g, '\n');

console.log('\nThe seed reproduces the pages');
for (const [k, doc] of Object.entries(SEED)) {
  const r = clean(k, doc);
  ok(`${k} passes its own rules`, r.errors.length === 0, r.errors);
  ok(`${k} comes back unchanged`, JSON.stringify(r.doc) === JSON.stringify(doc));
}
const seen = new Set();
// The files in the repo move on once sync-fallback.mjs copies the live content into them, so an
// exact match is asked of the shape, not of the words, unless --seed is given.
const strict = process.argv.includes('--seed');
for (const n of PAGES) {
  const src = page(n); const r = applyContent(src, SEED, { today: '2026-12-27' });
  r.filled.forEach((x) => seen.add(x));
  ok(`${n}: every part filled`, r.kept.length === 0 && r.filled.length > 0, r.kept);
  ok(`${n}: rendering twice changes nothing`, applyContent(r.html, SEED, { today: '2026-12-27' }).html === r.html);
  if (strict) ok(`${n}: identical to the file`, r.html === src);
}
ok('every renderer is used on a page', REGION_NAMES.every((r) => seen.has(r)), REGION_NAMES.filter((r) => !seen.has(r)));
for (const [k, s] of Object.entries(SECTIONS)) for (const p of [s, ...s.parts]) if (p.region) ok(`${k}/${p.key || 'section'} points at a real part of ${s.page}`, page(s.page.slice(0, -5)).includes(`<!--cms:${p.region}-->`));

console.log('\nOne change shows everywhere');
{
  const d = copy(SEED); d.schedule.services[1].start = '10:45'; d.schedule.services[1].end = '12:15';
  d.visit.contact.phone = '(260) 555-0100';
  for (const n of PAGES) {
    const h = applyContent(page(n), d).html;
    ok(`${n}: new time and phone, no trace of the old ones`, h.includes('10:45 AM') && h.includes('(260) 555-0100') && !h.includes('11:00 AM.') && !h.includes('Worship: 11:00') && !/478-5500|4785500/.test(h));
  }
  const ld = JSON.parse(applyContent(page('index'), d).html.match(/ld\+json">([\s\S]*?)<\/script>/)[1]);
  ok('Google is told the new hours', ld.openingHoursSpecification[0].opens === '10:00' && ld.openingHoursSpecification[0].closes === '12:15', ld.openingHoursSpecification);
  ok('and the new phone', ld.telephone === '+1-260-555-0100', ld.telephone);
}
ok('services with a gap stay separate for Google', hours(SEED.schedule.services).length === 3);
ok('the footer year follows the calendar', applyContent(page('index'), SEED, { today: '2027-01-01' }).html.includes('&copy; 2027'));

console.log('\nThe notice');
{
  const d = copy(SEED); d.notice.bar = { on: true, text: 'No services tonight', until: '2027-01-10' };
  const at = (today) => applyContent(page('beliefs'), d, { today }).html.includes('No services tonight');
  ok('shows through its last day', at('2027-01-10')); ok('is gone the next day', !at('2027-01-11'));
  d.notice.bar.on = false; ok('is gone when switched off', !at('2027-01-01'));
  ok('cannot be on with no last day', clean('notice', { bar: { on: true, text: 'x', until: '' } }).errors.length === 1);
}

console.log('\nGallery rows never leave a gap');
for (let n = 1; n <= 18; n += 1) {
  const s = gallerySizes(n); const total = s.reduce((t, x) => t + (x === 'wide' ? 6 : x === 'big' ? 3 : 2), 0);
  ok(`${n} photos fill whole rows`, s.length === n && total % 6 === 0, s);
}

console.log('\nWhat a person can type');
{
  const d = copy(SEED); d.home.hero.title = '<script>alert(1)</script>'; d.visit.contact.facebook = 'https://facebook.com/x"onclick="y';
  d.ministries.cards[0].photo.alt = '"><img src=x onerror=1>';
  ok('markup typed as words stays words', !applyContent(page('index'), d).html.includes('<script>alert'));
  ok('a quote cannot leave an attribute', applyContent(page('ministries'), d).html.includes('alt="&quot;&gt;&lt;img src=x onerror=1&gt;"'));
  ok('a link with a quote is refused', clean('visit', d.visit).errors.length === 1);
  ok('$& in the words is not treated as a pattern', applyContent(page('index'), { ...SEED, home: { ...SEED.home, hero: { title: 'A $& B $1', text: 'x' } } }).html.includes('A $&amp; B $1'));
}
ok('a dash joining clauses is mended', tidy('Come early \u2014 seats fill') === 'Come early, seats fill', tidy('Come early \u2014 seats fill'));
ok('a range keeps its dash', tidy('8am\u20136pm, 2020 \u2013 2024') === '8am\u20136pm, 2020\u20132024', tidy('8am\u20136pm, 2020 \u2013 2024'));
ok('paragraph breaks survive', tidy('One.\n\n\n\nTwo.') === 'One.\n\nTwo.');
ok('clock', clock('12:00') === '12:00 PM' && clock('00:30') === '12:30 AM' && clock('19:05') === '7:05 PM');
{
  const bad = (sec, fn) => { const d = copy(SEED[sec]); fn(d); return clean(sec, d).errors; };
  ok('a photo from anywhere else is refused', bad('gallery', (d) => { d.photos[0].photo.src = 'https://evil.example/x.jpg'; }).length === 1);
  ok('a photo needs words', bad('gallery', (d) => { d.photos[0].photo.alt = ' '; }).length === 1);
  ok('the last service cannot be removed', bad('schedule', (d) => { d.services = []; }).length === 1);
  ok('a service cannot end before it starts', bad('schedule', (d) => { d.services[0].end = '09:00'; }).length === 1);
  ok('a card needs words or a list', bad('ministries', (d) => { d.cards[0].points = []; }).length === 1);
  ok('a phone needs its shape', bad('visit', (d) => { d.contact.phone = '260-478-5500'; }).length === 1);
  ok('fields the site does not know are dropped', !('evil' in clean('home', { ...SEED.home, evil: 1 }).doc));
  ok('a missing part keeps the file as it is', applyContent(page('index'), { ...SEED, home: undefined }).kept.join() === 'hero,welcome,banner');
}

// ---- the Worker's API, over real SQLite ------------------------------------------------------
console.log('\nSaving, publishing and history');
const sql = new DatabaseSync(':memory:');
sql.exec(readFileSync('schema.sql', 'utf8')); sql.exec(readFileSync('schema.sql', 'utf8'));
const stmt = (q, args = []) => ({
  bind: (...a) => stmt(q, a),
  // D1 numbers its parameters ?1 ?2, which node:sqlite binds by position too.
  all: async () => ({ results: sql.prepare(q).all(...args), success: true }),
  first: async () => sql.prepare(q).get(...args) ?? null,
  run: async () => { const r = sql.prepare(q).run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
  exec: () => (/returning/i.test(q) ? { results: sql.prepare(q).all(...args) } : { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }),
});
const DB = { prepare: (q) => stmt(q), batch: async (list) => { sql.exec('BEGIN'); try { const r = list.map((s) => s.exec()); sql.exec('COMMIT'); return r; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
const bucket = new Map();
const FILES = {
  put: async (k, v, o) => { bucket.set(k, { v: v instanceof ArrayBuffer ? v : await new Response(v).arrayBuffer(), o }); },
  get: async (k) => (bucket.has(k) ? { body: bucket.get(k).v, httpEtag: '"x"', writeHttpMetadata: (h) => h.set('Content-Type', 'image/jpeg') } : null),
  list: async ({ prefix }) => ({ objects: [...bucket.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
  delete: async (ks) => [].concat(ks).forEach((k) => bucket.delete(k)),
};
const env = { DB, FILES };
const now = new Date().toISOString();
for (const [k, d] of Object.entries(SEED)) sql.prepare('INSERT INTO site_sections (section, draft, live, version, updated_at, updated_by) VALUES (?,?,?,1,?,?)').run(k, JSON.stringify(d), JSON.stringify(d), now, 'seed');
const liz = { email: 'liz@example.test', display_name: 'Liz', is_admin: 0 }; const alex = { email: 'alex@example.test', display_name: 'Alex', is_admin: 1 };
for (const p of [liz, alex]) sql.prepare('INSERT INTO people VALUES (?,?,?,?,?)').run(p.email, p.display_name, p.is_admin, now, 'seed');
const call = async (method, path, body, who = liz) => {
  const url = new URL(`https://x.test/api/admin/site/${path}`);
  const init = { method }; if (body instanceof FormData) init.body = body; else if (body !== undefined) init.body = JSON.stringify(body);
  const r = await siteAdminApi(new Request(url, init), env, url, who); return { status: r.status, data: await r.json() };
};
const live = async () => (await loadDocs(env)).schedule.services[0].start;
{
  const s = await call('GET', 'state'); ok('the state carries every section', Object.keys(s.data.sections).length === Object.keys(SECTIONS).length && s.data.changed.length === 0);
  const d = copy(SEED.schedule); d.services[0].start = '09:30';
  const a = await call('POST', 'save', { section: 'schedule', version: 1, doc: d });
  ok('a save is accepted and hands back the new version', a.status === 200 && a.data.version === 2, a);
  ok('and does not touch the website', await live() === '10:00');
  ok('the same save sent twice is one save', (await call('POST', 'save', { section: 'schedule', version: 1, doc: d })).data.version === 2);
  const other = copy(SEED.schedule); other.services[0].start = '08:00';
  ok('someone working from an old copy is told, not obeyed', (await call('POST', 'save', { section: 'schedule', version: 1, doc: other })).status === 409);
  ok('a bad save says why', (await call('POST', 'save', { section: 'schedule', version: 2, doc: { services: [] } })).status === 400);
  ok('publishing something she has not seen is refused', (await call('POST', 'publish', { versions: { schedule: 1 } })).status === 409 && await live() === '10:00');
  const p = await call('POST', 'publish', { versions: { schedule: 2 } });
  ok('publishing puts it on the website', p.status === 200 && await live() === '09:30', p);
  ok('nothing is waiting afterwards', (await call('GET', 'state')).data.changed.length === 0);
  ok('publishing again with nothing waiting is harmless', (await call('POST', 'publish', { versions: {} })).status === 400);
  const h = (await call('GET', 'history')).data.history;
  ok('history keeps what was there before the first publish', h.filter((x) => x.section === 'schedule').length === 2, h);
  const first = h.filter((x) => x.section === 'schedule').pop();
  const back = await call('POST', 'restore', { id: first.id, version: 2 });
  ok('an old version comes back as a draft', back.status === 200 && back.data.doc.services[0].start === '10:00' && await live() === '09:30', back);
  ok('discard returns to what the website shows', (await call('POST', 'discard', { section: 'schedule', version: 3 })).data.doc.services[0].start === '09:30');
  const same = copy(d); const u = await call('POST', 'save', { section: 'schedule', version: 4, doc: same });
  ok('saving with no change makes no change to publish', u.status === 200 && (await call('GET', 'state')).data.changed.length === 0, u);
}
{
  const d = copy(SEED.home); d.welcome.text = 'Charlotte Example 8/3\nHavannah Example 8/5\nIsabella Example 8/8';
  const r = await call('POST', 'save', { section: 'home', version: 1, doc: d });
  ok('a list of birthdays is stopped', r.status === 409 && r.data.error === 'privacy_check', r);
  ok('the site as it stands trips no privacy warning', (await Promise.all(Object.entries(SEED).filter(([k]) => k !== 'schedule' && k !== 'home').map(([k, doc]) => call('POST', 'save', { section: k, version: 1, doc })))).every((x) => x.status === 200));
}
{
  const f = new FormData(); f.append('file', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], { type: 'image/jpeg' }), 'a.jpg'); f.append('w', '1600'); f.append('h', '1200');
  const up = await call('POST', 'photo', f);
  ok('a photo is stored under a name of its own', up.status === 200 && /^site\/[a-f0-9]{24}\.jpg$/.test(up.data.src), up);
  const name = up.data.src.slice(5);
  ok('nobody outside can see it yet', (await servePhoto(env, name)).status === 404);
  const g = copy(SEED.gallery); g.photos.unshift({ photo: { src: up.data.src, w: 1600, h: 1200, alt: 'Test', at: [40, 20] } });
  const v = (await call('GET', 'state')).data.sections.gallery.version;
  const s = await call('POST', 'save', { section: 'gallery', version: v, doc: g });
  ok('still hidden while it is a draft', s.status === 200 && (await servePhoto(env, name)).status === 404);
  await call('POST', 'publish', { versions: { gallery: s.data.version } });
  ok('public once published', (await servePhoto(env, name)).status === 200);
  ok('and on the page', applyContent(page('our-church'), await loadDocs(env)).html.includes(`/api/site/photo/${name}" width="1600"`));
  const x = new FormData(); x.append('file', new Blob(['<svg onload=1>'], { type: 'image/jpeg' }), 'a.jpg'); x.append('w', '5'); x.append('h', '5');
  ok('a file that only claims to be a photo is refused', (await call('POST', 'photo', x)).status === 415);
  const ghost = copy(g); ghost.photos[0].photo.src = `site/${'a'.repeat(24)}.jpg`;
  ok('a photo that was never uploaded is refused', (await call('POST', 'save', { section: 'gallery', version: s.data.version, doc: ghost })).status === 400);
}
console.log('\nPeople');
ok('only an admin sees the list', (await call('GET', 'people')).status === 403 && (await call('GET', 'people', undefined, alex)).data.people.length === 2);
ok('only an admin adds someone', (await call('POST', 'people', { email: 'a@b.co', name: 'A' })).status === 403);
ok('an admin can', (await call('POST', 'people', { email: 'New@Example.test', name: 'New' }, alex)).data.people.length === 3);
ok('nobody removes themselves', (await call('POST', 'people/remove', { email: 'ALEX@example.test' }, alex)).status === 400);
ok('removing works', (await call('POST', 'people/remove', { email: 'new@example.test' }, alex)).data.people.length === 2);

console.log('\nBackup');
{
  const at = Date.parse('2027-01-05T09:00:00Z');
  ok('one is due when there has never been one', await backupDue(env, at));
  bucket.set('backups/2026-09-01.json.gz', { v: new ArrayBuffer(1) });
  const b = await backup(env, at);
  const dump = JSON.parse(await new Response(new Blob([bucket.get(b.key).v]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  ok('it holds every table', ['people', 'site_history', 'site_photos', 'site_sections', 'torch_issues'].every((t) => t in dump.tables) && dump.tables.site_sections.length === Object.keys(SECTIONS).length, Object.keys(dump.tables));
  ok('old ones are dropped, photos are not', !bucket.has('backups/2026-09-01.json.gz') && [...bucket.keys()].some((k) => k.startsWith('site/')));
  ok('not due again the same day', !(await backupDue(env, at + 3600e3)));
}
ok('no photo is lost from the seed list', photosIn(SEED).length > 20);

console.log(`\n${pass} passed, ${fails.length} failed`);
if (fails.length) { fails.forEach((f) => console.log(`  - ${f}`)); process.exit(1); }
