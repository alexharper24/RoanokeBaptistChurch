// The site editor's database work and its API.
//
// Each section of the site is one row holding two copies of its content: `draft`, which staff
// edit, and `live`, which the website shows. Saving writes the draft. Publishing copies draft to
// live. `version` goes up on every write, so a form opened before someone else's save is refused
// rather than quietly undoing their work.

import { SECTIONS, clean, photosIn } from '../admin/model.js';
import { findPrivacyWarnings } from './torch.js';

const MAX_PHOTO = 6 * 1024 * 1024;
const nowIso = () => new Date().toISOString();
export const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const fail = (error, status = 400, more = {}) => json({ error, ...more }, status);
const all = async (env, q, ...a) => (await env.DB.prepare(q).bind(...a).all()).results || [];

/** Every section's content. `which` is live for the website and draft for the preview. */
export async function loadDocs(env, which = 'live') {
  const col = which === 'draft' ? 'draft' : 'live';
  const docs = {};
  for (const r of await all(env, `SELECT section, ${col} AS doc FROM site_sections`)) {
    try { docs[r.section] = JSON.parse(r.doc); } catch { /* that section falls back to the file */ }
  }
  return docs;
}

export const findPerson = (env, email) => env.DB.prepare('SELECT email, display_name, is_admin FROM people WHERE email = ?1 COLLATE NOCASE').bind(String(email || '')).first();

/** A photo for the website. Only one that has been published is ever handed out. */
export async function servePhoto(env, name, { admin = false } = {}) {
  const none = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  if (!/^[a-f0-9]{24}\.jpg$/.test(name)) return none();
  const key = `site/${name}`;
  if (!admin && !(await env.DB.prepare('SELECT 1 AS yes FROM site_photos WHERE key = ?1 AND public = 1').bind(key).first())) return none();
  const obj = await env.FILES.get(key);
  if (!obj) return none();
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('etag', obj.httpEtag);
  // The name is random and the bytes never change, so a browser can keep it.
  h.set('Cache-Control', admin ? 'private, max-age=3600' : 'public, max-age=31536000, immutable');
  return new Response(obj.body, { headers: h });
}

/** Reuses the Torch's guard: every run of words in the section is looked at as one block. */
function privacy(section, doc) {
  const words = [];
  const walk = (v) => { if (typeof v === 'string') words.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(doc);
  return findPrivacyWarnings({ cards: [{ heading: SECTIONS[section].title, body: words.join('\n') }] });
}

async function missingPhotos(env, doc) {
  const keys = [...new Set(photosIn(doc).filter((s) => s.startsWith('site/')))];
  if (!keys.length) return false;
  const [{ n }] = await all(env, 'SELECT COUNT(*) AS n FROM site_photos WHERE key IN (SELECT value FROM json_each(?1))', JSON.stringify(keys));
  return n !== keys.length;
}

const row = (env, section) => env.DB.prepare('SELECT * FROM site_sections WHERE section = ?1').bind(section).first();
const STALE = 'Someone else changed this after you opened it. Your words are still here. Copy what you need, close this, and open it again.';

async function writeDraft(env, section, version, text, who) {
  const r = (await all(env, 'UPDATE site_sections SET draft = ?1, version = version + 1, updated_at = ?2, updated_by = ?3 WHERE section = ?4 AND version = ?5 RETURNING version, live',
    text, nowIso(), who, section, version))[0];
  return r ? { version: r.version, changed: r.live !== text } : null;
}

async function state(env, person) {
  const sections = {}; const changed = [];
  for (const r of await all(env, 'SELECT section, draft, live, version, updated_at, updated_by, published_at, published_by FROM site_sections')) {
    if (!SECTIONS[r.section]) continue;
    const differs = r.draft !== r.live;
    if (differs) changed.push(r.section);
    sections[r.section] = { doc: JSON.parse(r.draft), live: differs ? JSON.parse(r.live) : null, version: r.version, changed: differs, updated_at: r.updated_at, updated_by: r.updated_by, published_at: r.published_at };
  }
  const people = {};
  for (const p of await all(env, 'SELECT email, display_name FROM people')) people[p.email.toLowerCase()] = p.display_name;
  const issues = await all(env, 'SELECT slug, issue_label, status, updated_at, updated_by FROM torch_issues ORDER BY issue_date DESC LIMIT 6');
  const recent = await all(env, 'SELECT id, section, action, actor, created_at FROM site_history ORDER BY id DESC LIMIT 6');
  const torch = await all(env, "SELECT slug, action, actor, created_at FROM torch_audit WHERE action IN ('save','publish') ORDER BY id DESC LIMIT 6");
  return { me: { email: person.email, name: person.display_name, admin: !!person.is_admin }, sections, changed, people, issues, recent, torch };
}

async function publish(env, versions, who) {
  const want = Object.entries(versions || {}).filter(([k, v]) => SECTIONS[k] && Number.isInteger(v));
  if (!want.length) return fail('There is nothing to publish.');
  const rows = await all(env, 'SELECT section, draft, live, version FROM site_sections');
  const at = nowIso(); const batch = []; const done = []; const photos = new Set();
  for (const [section, version] of want) {
    const r = rows.find((x) => x.section === section);
    if (!r || r.version !== version) return fail('Something changed since you opened this page. Look over the list again, then publish.', 409);
    if (r.draft === r.live) continue;
    // Never let content the pages cannot draw go live, however it got into the draft.
    const { errors } = clean(section, JSON.parse(r.draft));
    if (errors.length) return fail(`${SECTIONS[section].title}: ${errors[0]}`);
    photosIn(JSON.parse(r.draft)).filter((s) => s.startsWith('site/')).forEach((s) => photos.add(s));
    done.push(section);
    // The first publish of a section also keeps what was there before it.
    batch.push(env.DB.prepare("INSERT INTO site_history (section, doc, action, actor, created_at) SELECT section, live, 'before', ?2, ?3 FROM site_sections WHERE section = ?1 AND version = ?4 AND NOT EXISTS (SELECT 1 FROM site_history WHERE section = ?1)").bind(section, 'the first version', at, version));
    batch.push(env.DB.prepare("INSERT INTO site_history (section, doc, action, actor, created_at) SELECT section, draft, 'publish', ?2, ?3 FROM site_sections WHERE section = ?1 AND version = ?4").bind(section, who, at, version));
    batch.push(env.DB.prepare('UPDATE site_sections SET live = draft, published_at = ?2, published_by = ?3 WHERE section = ?1 AND version = ?4').bind(section, at, who, version));
  }
  if (!done.length) return fail('Everything here is already on the website.');
  if (photos.size) batch.unshift(env.DB.prepare('UPDATE site_photos SET public = 1 WHERE key IN (SELECT value FROM json_each(?1))').bind(JSON.stringify([...photos])));
  await env.DB.batch(batch);
  const left = await all(env, `SELECT section FROM site_sections WHERE draft <> live AND section IN (SELECT value FROM json_each(?1))`, JSON.stringify(done));
  if (left.length) return fail('Someone saved a change while this was publishing, so part of it is still waiting. Look over the list and publish again.', 409);
  return json({ ok: true, published: done });
}

async function photo(request, env, who) {
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') return fail('No photo arrived. Try again.');
  if (file.size > MAX_PHOTO) return fail('That photo is too large to send.', 413);
  const bytes = await file.arrayBuffer();
  const head = new Uint8Array(bytes.slice(0, 3));
  // The editor always sends a JPEG it made itself, so nothing else is taken.
  if (!(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) return fail('That file is not a photo this site can use.', 415);
  const w = Number(form.get('w')); const h = Number(form.get('h'));
  if (!(w > 0 && w < 10000 && h > 0 && h < 10000)) return fail('That photo did not arrive whole. Try again.');
  const src = `site/${[...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('')}.jpg`;
  await env.FILES.put(src, bytes, { httpMetadata: { contentType: 'image/jpeg' } });
  await env.DB.prepare('INSERT INTO site_photos (key, w, h, bytes, public, created_at, created_by) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6)').bind(src, w, h, bytes.byteLength, nowIso(), who).run();
  return json({ ok: true, src, w, h });
}

async function people(request, env, path, person) {
  if (!person.is_admin) return fail('Only an admin can see or change who uses the editor.', 403);
  const list = async () => json({ people: await all(env, 'SELECT email, display_name AS name, is_admin AS admin, added_at FROM people ORDER BY display_name') });
  if (request.method === 'GET') return list();
  const body = await request.json();
  const email = String(body.email || '').trim().toLowerCase();
  if (path === 'people/remove') {
    if (email === person.email.toLowerCase()) return fail('You cannot remove yourself. Another admin has to.');
    await env.DB.prepare('DELETE FROM people WHERE email = ?1 COLLATE NOCASE').bind(email).run();
    return list();
  }
  const name = String(body.name || '').trim().slice(0, 60);
  if (!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/.test(email) || !name) return fail('Give a name and an email address.');
  await env.DB.prepare('INSERT INTO people (email, display_name, is_admin, added_at, added_by) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(email) DO UPDATE SET display_name = excluded.display_name')
    .bind(email, name, body.admin === true ? 1 : 0, nowIso(), person.email).run();
  return list();
}

export async function siteAdminApi(request, env, url, person) {
  const path = url.pathname.slice('/api/admin/site/'.length);
  const get = request.method === 'GET';
  const who = person.email;
  if (get && path === 'state') return json(await state(env, person));
  if (get && path.startsWith('photo/')) return servePhoto(env, path.slice(6), { admin: true });
  if (path === 'people' || path === 'people/remove') return people(request, env, path, person);
  if (get && path === 'history') return json({ history: await all(env, 'SELECT id, section, action, actor, created_at FROM site_history ORDER BY id DESC LIMIT 100') });
  if (request.method !== 'POST') return fail('There is nothing at that address.', 404);
  if (path === 'photo') return photo(request, env, who);

  let body;
  try { body = await request.json(); } catch { return fail('That did not arrive whole. Try again.'); }

  if (path === 'publish') return publish(env, body.versions, who);

  if (path === 'save') {
    const { section, version } = body;
    if (!SECTIONS[section]) return fail('There is no such part of the site.', 404);
    const { doc, errors } = clean(section, body.doc);
    if (errors.length) return fail(errors.slice(0, 3).join(' '));
    if (await missingPhotos(env, doc)) return fail('One of the photos did not finish uploading. Take it out and add it again.');
    const warnings = privacy(section, doc);
    if (warnings.length && !body.acknowledge_privacy) return json({ error: 'privacy_check', warnings }, 409);
    const text = JSON.stringify(doc);
    const r = await writeDraft(env, section, version, text, who);
    if (r) return json({ ok: true, doc, ...r });
    // The answer to an earlier try may have been lost on the way. If what is stored is what was
    // sent, that try worked and this is the same save.
    const now = await row(env, section);
    if (now && now.draft === text) return json({ ok: true, doc, version: now.version, changed: now.draft !== now.live });
    return fail(STALE, 409);
  }

  if (path === 'discard') {
    const now = SECTIONS[body.section] && await row(env, body.section);
    if (!now) return fail('There is no such part of the site.', 404);
    const r = await writeDraft(env, body.section, body.version, now.live, who);
    return r ? json({ ok: true, doc: JSON.parse(now.live), ...r }) : fail(STALE, 409);
  }

  if (path === 'restore') {
    const h = await env.DB.prepare('SELECT section, doc FROM site_history WHERE id = ?1').bind(Number(body.id) || 0).first();
    if (!h || !SECTIONS[h.section]) return fail('That version could not be found.', 404);
    const { doc, errors } = clean(h.section, JSON.parse(h.doc));
    if (errors.length) return fail(`That version no longer fits the site. ${errors[0]}`);
    const r = await writeDraft(env, h.section, body.version, JSON.stringify(doc), who);
    return r ? json({ ok: true, section: h.section, doc, ...r }) : fail(STALE, 409);
  }
  return fail('There is nothing at that address.', 404);
}
