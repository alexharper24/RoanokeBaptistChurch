// The website editor. Screens are built from admin/model.js, so a new field there gets its form,
// its checks and its place in "what changed" without being written again here.

import { $, $$, api, post, ask, asks, esc, day, plural, todayHere, toast, opt, box, values, open, close, closeAll, drop, saving, onFail, onBack, top } from './ui.js';
import { SECTIONS, clean, clock } from './model.js';

const SMALL = 1000;   // short side in pixels, under which a photo looks soft on a computer
const DARK = 70;      // mean brightness out of 255
let S = null;         // what the Worker last said
let phoneView = false;

const copy = (x) => JSON.parse(JSON.stringify(x));
const src = (p) => (p.src.startsWith('site/') ? `/api/admin/site/photo/${p.src.slice(5)}` : `/${p.src}`);
const at = (p) => (p.at ? ` style="object-position:${p.at[0]}% ${p.at[1]}%"` : '');
const who = (email) => S.people[String(email || '').toLowerCase()] || email || '';
const btn = (a, label, cls = '', more = '') => `<button type="button" class="btn ${cls}" data-a="${a}" ${more}>${label}</button>`;
const doc = (k) => S.sections[k].doc;
// The Torch's log holds some times as 2026-09-10 01:58:07 and some as ISO. Both are UTC.
const utc = (t) => (/^\S+ \S+$/.test(t) ? `${t.replace(' ', 'T')}Z` : t);
const part = (sec, key) => SECTIONS[sec].parts.find((p) => p.key === key);
const nameOf = (p, item) => (p.title === 'photo' ? item.photo?.alt : item[p.title]) || 'Untitled';

// ---- saving ----------------------------------------------------------------------------------
async function load() { S = await api('/api/admin/site/state'); frame(); }
onFail(async () => { try { await load(); } catch { /* the message already says what went wrong */ } });

/** One save at a time for each section, in the order they were asked for. */
const lines = {};
function save(sec, next) {
  const run = async () => {
    const send = async (ack) => {
      const s = S.sections[sec];
      return post('/api/admin/site/save', { section: sec, version: s.version, doc: next, acknowledge_privacy: ack });
    };
    let r;
    try { r = await send(false); } catch (e) {
      if (e.data?.error !== 'privacy_check') throw e;
      const go = await ask('This looks like personal dates', `<p>${e.data.warnings.map(esc).join(' ')}</p><p>Names with birthdays or anniversaries stay in the printed Torch. Anything saved here can end up on a public page.</p>`, { yes: 'Save it anyway', no: 'Go back', danger: true });
      if (!go) throw Object.assign(new Error('Nothing was saved.'), { local: true });
      r = await send(true);
    }
    Object.assign(S.sections[sec], { doc: r.doc, version: r.version, changed: r.changed });
    S.changed = Object.keys(SECTIONS).filter((k) => S.sections[k].changed);
    // The full state brings back what the website shows, which "what changed" needs.
    await load();
    return r;
  };
  lines[sec] = (lines[sec] || Promise.resolve()).catch(() => {}).then(run);
  return lines[sec];
}
const saved = (sec, undo) => {
  const waiting = S.sections[sec].changed;
  toast(waiting ? 'Saved. It goes on the website when you publish.' : 'Saved. This matches the website.', { act: undo || (waiting ? ['Publish', () => { location.hash = 'publish'; }] : null) });
};

// ---- the frame -------------------------------------------------------------------------------
const NAV = [
  ['', [['today', 'Today'], ['torch', 'The Torch'], ['notice', 'Notice']]],
  ['The website', [['schedule'], ['home'], ['ministries'], ['outreach'], ['church'], ['gallery'], ['visit']]],
  ['Keep track', [['publish', 'Publish'], ['history', 'History'], ['people', 'People']]],
];
const view = () => { const h = location.hash.slice(1); return SECTIONS[h] || ['publish', 'history', 'people'].includes(h) ? h : 'today'; };

function frame() {
  const cur = view(); const n = S.changed.length;
  $('#nav').innerHTML = NAV.map(([h, list]) => (h ? `<h2>${h}</h2>` : '') + list.filter(([k]) => k !== 'people' || S.me.admin)
    .map(([k, label]) => `<a class="n" href="${k === 'torch' ? '/admin/torch.html' : `#${k}`}"${k === cur ? ' aria-current="page"' : ''}>${label || SECTIONS[k].title}${k === 'publish' && n ? `<span class="c">${n}</span>` : ''}</a>`).join('')).join('');
  $('#status').textContent = n ? `${plural(n, 'part')} saved but not on the website yet` : 'The website is up to date';
  $('#who').textContent = S.me.name;
}

const head = (title, words, right = '') => `<div class="head"><div><h1>${esc(title)}</h1><p>${esc(words)}</p></div>${right ? `<div class="row">${right}</div>` : ''}</div>`;

let shown = null;
function render() {
  const v = view(); frame();
  document.title = `${SECTIONS[v]?.title || v[0].toUpperCase() + v.slice(1)} | Website editor`;
  const work = $('#work');
  work.classList.toggle('full', !!SECTIONS[v]);
  if (SECTIONS[v]) section(work, v);
  else ({ today, publish, history, people })[v](work);
  if (shown !== v) work.scrollTop = 0;
  shown = v;
}

// ---- one part of the site --------------------------------------------------------------------
function section(work, sec, preview = true) {
  const def = SECTIONS[sec];
  if (shown !== sec || !$('#list', work)) {
    work.innerHTML = `${head(def.title, def.blurb, `<a class="btn noview" href="/admin/preview/${def.page}" target="_blank" rel="noopener">See the page</a>`)}
      <div class="split"><div id="list"></div><section class="view" aria-label="The page as it will look">
        <div class="strip"><h2>How it will look</h2><div class="row"><div class="seg" role="group" aria-label="Preview size"><button type="button" data-size="0">Computer</button><button type="button" data-size="1">Phone</button></div></div></div>
        <div class="hold"><iframe title="Preview of the page" id="pv"></iframe></div></section></div>`;
    look(def.page, def.region);
  } else if (preview) look(def.page);
  $('#list').innerHTML = (S.sections[sec].changed ? `<div class="wait"><span>Saved here, but not on the website yet.</span><a class="btn s" href="#publish">See what changed</a></div>` : '')
    + def.parts.map((p) => (p.kind === 'fields' ? facts(sec, p) : p.grid ? photos(sec, p) : list(sec, p))).join('');
  fitList();
}

/** Fit the list to the window beside the preview. Each step trims a little more, and the first one
 *  that fits is kept, so a tall window shows everything. Past the last step the list scrolls. */
function fitList() {
  const l = $('#list'); if (!l) return;
  l.className = '';
  if (!$('.view')?.offsetParent) return;
  for (const t of ['t1', 't2', 't3']) { if (l.scrollHeight <= l.clientHeight + 1) return; l.classList.add(t); }
}

function shownValue(f, v) {
  if (f.type === 'photo') return v ? `<img src="${esc(src(v))}" alt="${esc(v.alt)}">` : 'None';
  if (f.type === 'check') return v ? 'Yes' : 'No';
  if (f.type === 'date') return v ? esc(day(v)) : 'Not set';
  return esc(v || 'Blank');
}
const facts = (sec, p) => `<section class="panel"><div class="strip"><h2>${p.label}</h2>${btn('edit', 'Edit', 's', `data-p="${p.key}" data-f="${p.key}" aria-label="Edit ${esc(p.label)}"`)}</div>
  <dl class="kv">${p.fields.map((f) => `<dt>${f.label}</dt><dd>${shownValue(f, doc(sec)[p.key][f.key])}</dd>`).join('')}</dl></section>`;

function about(sec, p, x) {
  if (p.key === 'services') return `${x.day}, ${clock(x.start)}. ${x.detail}`;
  if (p.key === 'events') return `${x.day}. ${x.detail}`;
  return x[p.sub] || x.text || (x.points || []).join(', ');
}
const movers = (p, i, n, name) => (p.fixed ? '' : `${btn('up', '&#9650;', 's sq', `data-p="${p.key}" data-i="${i}" data-f="${p.key}-up-${i}" aria-label="Move ${esc(name)} earlier" ${i === 0 ? 'disabled' : ''}`)}${btn('down', '&#9660;', 's sq', `data-p="${p.key}" data-i="${i}" data-f="${p.key}-down-${i}" aria-label="Move ${esc(name)} later" ${i === n - 1 ? 'disabled' : ''}`)}`);
const adder = (p, n) => (p.fixed ? '' : btn('add', `Add ${/^[aeiou]/.test(p.one) ? 'an' : 'a'} ${p.one}`, 's', `data-p="${p.key}" data-f="${p.key}-add" ${n >= p.most ? `disabled title="There is room for ${p.most}"` : ''}`));

function list(sec, p) {
  const items = doc(sec)[p.key]; const pic = p.fields.some((f) => f.type === 'photo');
  return `<section class="panel rows"><div class="strip"><h2>${p.label}</h2>${adder(p, items.length)}</div>${items.map((x, i) => {
    const name = nameOf(p, x);
    return `<div class="li">${pic && x.photo ? `<img class="av" src="${esc(src(x.photo))}" alt=""${at(x.photo)} loading="lazy">` : ''}<div class="txt"><b>${esc(name)}</b><p>${esc(about(sec, p, x))}</p></div>
      <div class="row">${movers(p, i, items.length, name)}${btn('edit', 'Edit', 's', `data-p="${p.key}" data-i="${i}" data-f="${p.key}-${i}" aria-label="Edit ${esc(name)}"`)}</div></div>`;
  }).join('') || `<p class="empty">None yet.</p>`}</section>`;
}
function photos(sec, p) {
  const items = doc(sec)[p.key];
  return `<section class="panel"><div class="strip"><h2>${plural(items.length, 'photo')}</h2>${adder(p, items.length)}</div><div class="gal">${items.map((x, i) => `<figure>
    <button type="button" class="pic" data-a="edit" data-p="${p.key}" data-i="${i}" aria-label="Edit ${esc(x.photo.alt)}"><img src="${esc(src(x.photo))}" alt=""${at(x.photo)} loading="lazy">${i === 0 ? '<span class="first">First</span>' : ''}</button>
    <figcaption>${esc(x.photo.alt)}</figcaption><div class="row">${movers(p, i, items.length, x.photo.alt)}${btn('edit', 'Edit', 's', `data-p="${p.key}" data-i="${i}" data-f="${p.key}-${i}" aria-label="Edit ${esc(x.photo.alt)}"`)}</div></figure>`).join('')}</div></section>`;
}

// ---- the page beside the list ----------------------------------------------------------------
// The real page, drawn by the same code that draws the website, filled from what is saved here.
let goTo = null; let keep = null; let page = null;
function look(file, region) {
  const f = $('#pv'); if (!f || !f.offsetParent) return;
  keep = null;
  if (page === file && !region) { try { keep = f.contentWindow.scrollY; } catch { /* still loading */ } }
  goTo = region || goTo; page = file;
  f.onload = () => {
    const d = f.contentDocument;
    d.documentElement.style.scrollBehavior = 'auto';
    // It is for looking at. A link followed in here would leave the page being edited.
    d.addEventListener('click', (e) => { if (e.target.closest('a')) { e.preventDefault(); e.stopPropagation(); } }, true);
    if (keep !== null) f.contentWindow.scrollTo(0, keep); else show(goTo);
  };
  f.src = `/admin/preview/${file}?t=${Date.now()}`;
  size();
}
/** Bring a part of the page into the preview. Parts are found by the comments that mark them. */
function show(region) {
  const f = $('#pv'); if (!f || !region) return;
  goTo = region;
  const d = f.contentDocument; if (!d?.body) return;
  const walk = d.createTreeWalker(d.documentElement, 128); let n;
  while ((n = walk.nextNode())) {
    if (n.data !== `cms:${region}`) continue;
    const el = n.nextElementSibling || n.parentElement;
    f.contentWindow.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + f.contentWindow.scrollY - 110));
    return;
  }
}
function size() {
  const f = $('#pv'); const h = f && f.parentElement; if (!h || !h.clientWidth) return;
  const w = phoneView ? 390 : 1280; const k = Math.min(1, h.clientWidth / w);
  f.style.width = `${w}px`; f.style.height = `${h.clientHeight / k}px`; f.style.transform = `scale(${k})`;
  f.style.left = `${Math.max(0, (h.clientWidth - w * k) / 2)}px`;
  $$('[data-size]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.size === '1') === phoneView)));
}
addEventListener('resize', () => { fitList(); size(); });

// ---- forms -----------------------------------------------------------------------------------
function field(f, v) {
  const hint = f.hint ? `<small>${f.hint}</small>` : '';
  const max = f.max ? `maxlength="${f.max}"` : '';
  if (f.type === 'check') return `<label class="ck"><input type="checkbox" data-k="${f.key}"${v ? ' checked' : ''}><span>${f.label}</span></label>`;
  if (f.type === 'area') return `<label class="f">${f.label}<textarea data-k="${f.key}" ${max} placeholder="${esc(f.place || '')}" class="${f.max > 500 ? 'tall' : ''}">${esc(v)}</textarea>${hint}</label>`;
  if (f.type === 'lines') return `<label class="f">${f.label}<textarea data-k="${f.key}" class="${(v || []).length > 3 ? 'tall' : ''}">${esc((v || []).join('\n'))}</textarea>${hint}</label>`;
  if (f.type === 'select') return `<label class="f">${f.label}<select data-k="${f.key}">${f.options.map((o) => opt(o, o, v)).join('')}</select>${hint}</label>`;
  return `<label class="f">${f.label}<input data-k="${f.key}" type="${f.type}" value="${esc(v)}" autocomplete="off" ${max} placeholder="${esc(f.place || '')}">${hint}</label>`;
}

/** Where else on the site this name is written, so a change here is not left half done. */
function alsoOn(sec, name) {
  if (sec !== 'schedule' || !name) return '';
  const out = [];
  for (const [k, def] of Object.entries(SECTIONS)) {
    if (k === sec) continue;
    for (const p of def.parts) for (const x of [].concat(doc(k)[p.key])) if (JSON.stringify(x).includes(JSON.stringify(name).slice(1, -1))) out.push(`${def.title}${p.kind === 'list' ? ` (${nameOf(p, x)})` : ''}`);
  }
  return out.length ? `<p class="say">${esc(name)} is also written on ${esc([...new Set(out)].join(' and '))}. If its day or time changes, change it there too.</p>` : '';
}

function edit(sec, key, i) {
  const def = SECTIONS[sec]; const p = part(sec, key); const isList = p.kind === 'list'; const adding = isList && i === null;
  const was = adding ? {} : copy(isList ? doc(sec)[key][i] : doc(sec)[key]);
  const words = p.fields.filter((f) => f.type !== 'photo'); const pf = p.fields.find((f) => f.type === 'photo');
  const three = (keys) => (keys.every((k) => words.some((f) => f.key === k)) ? keys : []);
  const trio = three(['day', 'start', 'end']).length ? ['day', 'start', 'end'] : three(['city', 'state', 'zip']);
  const drawn = words.map((f) => (trio.includes(f.key) ? (f.key === trio[0] ? `<div class="g3 f">${trio.map((k) => field(words.find((x) => x.key === k), was[k])).join('')}</div>` : '') : field(f, was[f.key]))).join('');
  const photoBox = pf ? box(pf.label, '<div data-ph></div>') : '';
  let shot = null;
  open({
    small: def.title, title: adding ? `Add ${/^[aeiou]/.test(p.one) ? 'an' : 'a'} ${p.one}` : isList ? nameOf(p, was) : p.label, narrow: !(pf && words.length),
    body: `${isList && !adding ? alsoOn(sec, was.name) : ''}${pf && words.length ? `<div class="cols"><div>${box('Words', drawn)}</div><div>${photoBox}</div></div>` : photoBox || `<section class="panel"><div class="pb">${drawn}</div></section>`}`,
    foot: `<div class="more">${isList && !adding && !p.fixed ? btn('remove', 'Remove', 'd') : ''}</div><div class="row ends"><button type="button" class="btn" data-close>Cancel</button>${btn('save', 'Save', 'p')}</div>`,
    read: (el) => ({ ...values(el), photo: shot && shot.key() }),
    bind(el, pn) {
      if (pf) shot = photoField($('[data-ph]', el), was.photo || null, pf, () => $('[data-k=whole]', el)?.checked);
      $('[data-k=whole]', el)?.addEventListener('change', () => shot.draw());
      $('[data-a=save]', el).onclick = () => saving(pn, 'Saving…', async () => {
        const item = { ...values(el) };
        if (pf) item.photo = shot.value();
        const make = (next, n) => { if (!isList) next[key] = item; else if (adding) next[key].push(item); else next[key][n] = item; };
        // Check before sending a photo, so a blank name does not cost an upload.
        const trial = copy(doc(sec)); make(trial, isList && !adding ? Math.min(i, trial[key].length - 1) : 0);
        const { errors } = clean(sec, trial);
        if (errors.length) throw Object.assign(new Error(errors.slice(0, 2).map((x) => x.replace(/^[^:]+: /, '').replace(/^./, (c) => c.toUpperCase())).join(' ')), { local: true });
        if (pf) { pn.say(shot.fresh() ? 'Sending the photo…' : 'Saving…'); item.photo = await shot.send(); }
        await put(sec, key, adding ? null : was, make);
        drop(); render(); show(p.region); saved(sec);
      });
      const rm = $('[data-a=remove]', el);
      if (rm) {
        rm.disabled = doc(sec)[key].length <= p.min;
        if (rm.disabled) rm.title = `Keep at least ${p.min}`;
        rm.onclick = async () => {
          if (!(await ask(`Remove ${nameOf(p, was)}?`, '<p>It comes off the website when you publish. You can bring it back from History.</p>', { yes: 'Remove', danger: true }))) return;
          saving(pn, 'Save', async () => { await put(sec, key, was, (next, n) => next[key].splice(n, 1)); drop(); render(); saved(sec); });
        };
      }
    },
  });
  show(p.region);
  if (!pf || words.length) $('.db [data-k]', top().el)?.focus({ preventScroll: true });
}

/** Save one item or one set of fields. `make` works on a fresh copy of the section and `was` is how
 *  the thing being changed looked when the form opened. If someone saved in between, their work is
 *  kept and this goes on top, unless they changed this very thing, in which case the person is told. */
async function put(sec, key, was, make) {
  const build = () => {
    const next = copy(doc(sec)); let i = null;
    if (was !== null) {
      const text = JSON.stringify(was);
      i = Array.isArray(next[key]) ? next[key].findIndex((x) => JSON.stringify(x) === text) : JSON.stringify(next[key]) === text ? 0 : -1;
      if (i < 0) throw Object.assign(new Error('Someone else changed this after you opened it. Your words are still here. Copy what you need, close this, and open it again.'), { local: true });
    }
    make(next, i);
    return next;
  };
  try { return await save(sec, build()); } catch (e) {
    if (e.status !== 409 || e.data?.error === 'privacy_check') throw e;
    await load();
    return save(sec, build());
  }
}

async function move(sec, key, i, by) {
  const next = copy(doc(sec)); const l = next[key]; const [x] = l.splice(i, 1); l.splice(i + by, 0, x);
  // Show the new order at once. The save follows, and a failure puts the true order back.
  S.sections[sec].doc = next; draw(sec);
  const again = $(`[data-f="${key}-${by < 0 ? 'up' : 'down'}-${i + by}"]`); (again && !again.disabled ? again : $(`[data-f="${key}-${i + by}"]`))?.focus();
  try { await save(sec, next); if (view() === sec) { const f = document.activeElement?.dataset?.f; render(); if (f) $(`[data-f="${CSS.escape(f)}"]`)?.focus(); } } catch (e) { await load().catch(() => {}); render(); toast(e.message, { bad: true }); }
}
// The preview is left alone here, because it reloads once the save lands.
const draw = (sec) => { if (view() === sec) section($('#work'), sec, false); };

// ---- a photo in a form -----------------------------------------------------------------------
async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`${file.name || 'That file'} is not a photo this browser can open. A JPG or PNG works.`); }
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // a clear background would turn black
  g.drawImage(bmp, 0, 0, c.width, c.height);
  const short = Math.min(bmp.width, bmp.height); bmp.close();
  const blob = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.86); });
  if (!blob) throw new Error('That photo could not be read. Try another one.');
  const t = document.createElement('canvas'); t.width = 32; t.height = 32; const tg = t.getContext('2d', { willReadFrequently: true });
  tg.drawImage(c, 0, 0, 32, 32); const px = tg.getImageData(0, 0, 32, 32).data;
  let sum = 0; for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  return { blob, w: c.width, h: c.height, short, light: sum / 1024 };
}

function photoField(host, photo, f, whole = () => false) {
  let p = photo ? copy(photo) : null; let fresh = null; let note = '';
  const url = () => (fresh ? fresh.url : src(p));
  const crop = () => f.shape && !whole();
  const words = () => $('[data-alt]', host)?.value ?? p?.alt ?? '';
  function draw() {
    if (p) p.alt = words();
    const shapes = crop() && p ? f.shape.map((s) => `<figure><div style="height:118px;aspect-ratio:${s.ratio};max-width:100%"><img src="${esc(url())}" alt=""${at(p)}></div>${s.label}</figure>`).join('') : '';
    host.innerHTML = `${p ? `<div class="shots">${crop() ? shapes : `<figure class="all"><div><img src="${esc(url())}" alt=""></div>Shown whole</figure>`}</div>` : '<div class="none">No photo yet</div>'}
      ${note ? `<p class="say">${note}</p>` : ''}
      <div class="row"><label class="btn up">${p ? 'Choose a different photo' : 'Choose a photo'}<input type="file" accept="image/*"></label>${p && crop() ? btn('focus', 'Set what stays in view') : ''}</div>
      ${f.hint ? `<p class="hint">${f.hint}</p>` : ''}
      <label class="f">What the photo shows<input data-alt maxlength="160" value="${esc(p?.alt || '')}" autocomplete="off" ${p ? '' : 'disabled'}><small>Read aloud to people who cannot see it, and used by Google.</small></label>`;
    $('input[type=file]', host).onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const r = await shrink(file);
        if (fresh) URL.revokeObjectURL(fresh.url);
        fresh = { ...r, url: URL.createObjectURL(r.blob) };
        // The old words described the old photo.
        const first = $('[data-alt]', host); if (first) first.value = '';
        p = { src: `site/${'0'.repeat(24)}.jpg`, w: r.w, h: r.h, alt: '', at: null };
        note = r.short < SMALL ? 'This photo is small, so it may look soft on a computer. Use a larger copy if there is one.' : r.light < DARK ? 'This photo is quite dark. Check that the faces can be seen.' : '';
        draw(); $('[data-alt]', host).focus({ preventScroll: true });
      } catch (err) { toast(err.message, { bad: true }); e.target.value = ''; }
    };
    const fb = $('[data-a=focus]', host);
    if (fb) fb.onclick = async () => { const got = await pick(url(), p.at, f.shape); if (got) { p.alt = words(); p.at = got; draw(); $('[data-a=focus]', host).focus(); } };
  }
  draw();
  return {
    draw, fresh: () => !!fresh,
    value: () => (p ? { ...p, alt: words() } : null),
    key: () => JSON.stringify([p && [fresh ? fresh.url : p.src, p.at], words()]),
    async send() {
      if (!p) return null;
      if (fresh) {
        const d = new FormData(); d.append('file', fresh.blob, 'photo.jpg'); d.append('w', p.w); d.append('h', p.h);
        const r = await post('/api/admin/site/photo', d);
        // Sent once. A save that then fails and is tried again uses the same photo.
        p.src = r.src; const old = fresh.url; fresh = null; setTimeout(() => URL.revokeObjectURL(old), 5000);
      }
      return { ...p, alt: words() };
    },
  };
}

/** Tap the part that must not be cut off. The point is the CSS object-position, so the boxes here
 *  crop exactly as the website does. */
function pick(url, now, shapes) {
  return new Promise((done) => {
    const back = document.activeElement; let [x, y] = now || [50, 50];
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = `<div class="face" role="dialog" aria-modal="true" aria-labelledby="faceT"><h2 id="faceT">Tap what must stay in view</h2><p>The website trims photos to fit. Tap a face and check the boxes below.</p>
      <div class="stage" tabindex="0" role="application" aria-label="Use the arrow keys to move the point"><img src="${esc(url)}" alt="" draggable="false"><i></i></div>
      <div class="shots">${shapes.map((s) => `<figure><div style="height:104px;aspect-ratio:${s.ratio};max-width:100%"><img src="${esc(url)}" alt=""></div>${s.label}</figure>`).join('')}</div>
      <div class="row"><button type="button" class="btn" data-no>Cancel</button><button type="button" class="btn p" data-yes>Use this</button></div></div>`;
    const stage = $('.stage', d);
    const paint = () => { const i = $('i', stage); i.style.left = `${x}%`; i.style.top = `${y}%`; $$('.shots img', d).forEach((m) => { m.style.objectPosition = `${x}% ${y}%`; }); };
    const set = (a, b) => { x = Math.round(Math.min(100, Math.max(0, a))); y = Math.round(Math.min(100, Math.max(0, b))); paint(); };
    const end = (v) => { asks(null); d.remove(); if (back?.isConnected) back.focus(); done(v); };
    stage.onclick = (e) => { const r = $('img', stage).getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100); };
    d.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { end(null); return; }
      const k = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
      if (k && e.target === stage) { e.preventDefault(); set(x + k[0], y + k[1]); }
      if (e.key === 'Tab') { const f = [stage, $('[data-no]', d), $('[data-yes]', d)]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? 2 : 1)) % 3].focus(); }
    };
    $('[data-no]', d).onclick = () => end(null); $('[data-yes]', d).onclick = () => end([x, y]);
    asks(() => end(null)); document.body.append(d); paint(); stage.focus();
  });
}

// ---- today -----------------------------------------------------------------------------------
const MONTH = (slug) => new Date(`${slug}-15T12:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
function today(work) {
  const d = todayHere(); const slug = d.slice(0, 7); const y = +slug.slice(0, 4); const m = +slug.slice(5);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  // From the 20th, the issue worth thinking about is next month's.
  const want = +d.slice(8) >= 20 ? next : slug;
  const has = S.issues.find((i) => i.slug === want); const up = S.issues.find((i) => i.status === 'published');
  const line = !has ? `${MONTH(want)} has not been started` : has.status === 'published' ? `${MONTH(want)} is on the website` : `${MONTH(want)} is saved as a draft`;
  const bar = doc('notice').bar; const liveBar = (S.sections.notice.live || S.sections.notice.doc).bar;
  const on = liveBar.on && liveBar.until >= d;
  const n = S.changed.length;
  const did = [
    ...S.recent.filter((r) => r.action !== 'before').map((r) => ({ at: utc(r.created_at), who: r.actor, what: `published ${SECTIONS[r.section]?.title || r.section}` })),
    ...S.torch.map((r) => ({ at: utc(r.created_at), who: r.actor, what: `${r.action === 'publish' ? 'published' : 'saved a draft of'} the ${MONTH(r.slug)} Torch` })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 6);
  const job = (k, t, w) => `<a href="#${k}">${t}<small>${w}</small></a>`;
  work.innerHTML = `${head('Today', new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }))}
    <div class="today"><div>
      ${n ? `<section class="panel"><div class="strip"><h2>Waiting to be published</h2></div><div class="pb"><p class="big">${S.changed.map((k) => esc(SECTIONS[k].title)).join(', ')}</p><p class="soft">Saved here, but visitors still see the old version.</p><div class="row"><a class="btn p" href="#publish">Look over and publish</a></div></div></section>` : ''}
      <section class="panel"><div class="strip"><h2>The Torch</h2></div><div class="pb"><p class="big">${esc(line)}</p><p class="soft">${up ? `Visitors see ${esc(up.issue_label)} now.` : 'No issue is on the website.'}</p><div class="row"><a class="btn ${has?.status === 'published' ? '' : 'p'}" href="/admin/torch.html?month=${want}">${has ? 'Open the Torch' : `Start ${esc(MONTH(want))}`}</a></div></div></section>
      <section class="panel"><div class="strip"><h2>Change something</h2></div><div class="pb"><div class="jobs">
        ${job('schedule', 'Service times', 'And the regular events')}${job('ministries', 'A ministry', 'Its photo, list or description')}${job('gallery', 'Church photos', 'Add, reorder or remove')}${job('church', 'A staff member', 'Photo, role or description')}${job('home', 'The home page', 'Welcome, theme picture, verse')}${job('visit', 'Phone or email', 'Changes on every page')}</div></div></section>
    </div><div>
      <section class="panel"><div class="strip"><h2>Notice across the top</h2></div><div class="pb"><p class="big">${on ? esc(liveBar.text) : 'There is no notice up'}</p><p class="soft">${on ? `Shows through ${esc(day(liveBar.until))}.` : 'For a snow cancellation or a special service.'}</p><div class="row"><a class="btn" href="#notice">${on || bar.on ? 'Change it' : 'Put one up'}</a></div></div></section>
      <section class="panel"><div class="strip"><h2>Lately</h2></div>${did.map((x) => `<div class="li"><div class="txt"><b>${esc(who(x.who))}</b><p>${esc(x.what)}, ${esc(day(x.at))}</p></div></div>`).join('') || '<p class="empty">Nothing yet.</p>'}</section>
    </div></div>`;
}

// ---- publish ---------------------------------------------------------------------------------
/** What is different between the draft and the website, in words. */
export function changes(sec, draft, live) {
  const out = []; const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const p of SECTIONS[sec].parts) {
    const a = draft[p.key]; const b = live[p.key];
    if (same(a, b)) continue;
    if (p.kind === 'fields') { out.push(`${p.label}: ${p.fields.filter((f) => !same(a[f.key], b[f.key])).map((f) => f.label.toLowerCase()).join(', ')}`); continue; }
    const id = (x) => (p.title === 'photo' ? x.photo.src : x[p.title]);
    const was = new Map(b.map((x) => [id(x), x])); const now = new Map(a.map((x) => [id(x), x]));
    for (const [k, x] of now) if (!was.has(k)) out.push(`Added ${nameOf(p, x)}`); else if (!same(x, was.get(k))) out.push(`Changed ${nameOf(p, x)}`);
    for (const [k, x] of was) if (!now.has(k)) out.push(`Removed ${nameOf(p, x)}`);
    const shared = (l, o) => l.map(id).filter((k) => o.has(k));
    if (!same(shared(a, was), shared(b, now))) out.push(`New order for ${p.label.toLowerCase()}`);
  }
  return out;
}
function publish(work) {
  const list = S.changed;
  work.innerHTML = head('Publish', list.length ? 'Visitors see these changes as soon as you publish.' : 'Changes you save wait here until you publish them.', list.length ? btn('publish', `Publish ${plural(list.length, 'part')}`, 'p') : '')
    + (list.length ? `<section class="panel">${list.map((k) => `<div class="li"><div class="txt"><b>${esc(SECTIONS[k].title)}</b><ul>${changes(k, S.sections[k].doc, S.sections[k].live).map((c) => `<li>${esc(c)}</li>`).join('')}</ul><p>${esc(who(S.sections[k].updated_by))}, ${esc(day(S.sections[k].updated_at))}</p></div>
      <div class="row">${btn('discard', 'Put it back', 's', `data-s="${k}" aria-label="Put ${esc(SECTIONS[k].title)} back"`)}<a class="btn s" href="/admin/preview/${SECTIONS[k].page}" target="_blank" rel="noopener" aria-label="Preview ${esc(SECTIONS[k].title)}">Preview</a></div></div>`).join('')}</section>`
      : '<section class="panel"><p class="empty good">The website is up to date.</p></section>');
}
let busy = false;
async function doPublish(b) {
  if (busy) return; busy = true; b.disabled = true; b.textContent = 'Publishing…';
  try {
    await post('/api/admin/site/publish', { versions: Object.fromEntries(S.changed.map((k) => [k, S.sections[k].version])) });
    await load(); render(); toast('Published. It is on the website now.', { act: ['View it', () => window.open('/index.html', '_blank', 'noopener')] });
  } catch (e) { await load().catch(() => {}); render(); toast(e.message, { bad: true }); }
  busy = false;
}
async function discard(k) {
  if (!(await ask(`Put ${SECTIONS[k].title} back?`, '<p>What was saved here goes away, and this part matches the website again.</p>', { yes: 'Put it back', danger: true }))) return;
  try { await post('/api/admin/site/discard', { section: k, version: S.sections[k].version }); await load(); render(); toast('Put back.'); } catch (e) { await load().catch(() => {}); render(); toast(e.message, { bad: true }); }
}

// ---- history ---------------------------------------------------------------------------------
async function history(work) {
  work.innerHTML = `${head('History', 'Every version that has been on the website. Bring one back and it waits under Publish for you to check.')}<section class="panel" id="hist"><p class="empty">Loading…</p></section>`;
  let h; try { h = (await api('/api/admin/site/history')).history; } catch (e) { if ($('#hist')) $('#hist').innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
  if (!$('#hist')) return;
  // The newest of each part is what the website shows now, so there is nothing to bring back.
  const seen = new Set();
  $('#hist').innerHTML = h.filter((x) => SECTIONS[x.section]).map((x) => {
    const now = !seen.has(x.section); seen.add(x.section); const t = SECTIONS[x.section].title;
    const when = new Date(x.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
    return `<div class="li"><div class="txt"><b>${esc(t)}</b><p>${x.action === 'before' ? `As it was before ${esc(when)}` : `${esc(who(x.actor))}, ${esc(when)}`}</p></div>${now ? '<span class="good">On the website</span>' : `<div class="row">${btn('restore', 'Bring it back', 's', `data-id="${x.id}" data-s="${x.section}" aria-label="Bring back ${esc(t)} from ${esc(when)}"`)}</div>`}</div>`;
  }).join('') || '<p class="empty">Nothing has been published from here yet.</p>';
}
async function restore(id, k) {
  if (S.sections[k].changed && !(await ask('Replace what is waiting?', `<p>${esc(SECTIONS[k].title)} has changes that are saved but not published. The older version takes their place.</p>`, { yes: 'Replace them', danger: true }))) return;
  try { await post('/api/admin/site/restore', { id: Number(id), version: S.sections[k].version }); await load(); location.hash = k; toast('Brought back. Check it, then publish.', { act: ['Publish', () => { location.hash = 'publish'; }] }); } catch (e) { await load().catch(() => {}); render(); toast(e.message, { bad: true }); }
}

// ---- people ----------------------------------------------------------------------------------
async function people(work, had) {
  if (!S.me.admin) { work.innerHTML = head('People', 'Only an admin can see this.'); return; }
  let l = had; try { l ||= (await api('/api/admin/site/people')).people; } catch (e) { work.innerHTML = head('People', e.message); return; }
  if (view() !== 'people') return;
  work.innerHTML = `${head('People', 'Who can use this editor. The address also has to be on the Cloudflare sign-in list, which Harper Studio looks after.', btn('invite', 'Add someone', 'p', 'data-f="invite"'))}
    <section class="panel">${l.map((p) => `<div class="li"><div class="txt"><b>${esc(p.name)}</b><p>${esc(p.email)}${p.admin ? ', admin' : ''}</p></div>${p.email.toLowerCase() === S.me.email.toLowerCase() ? '<span class="soft">You</span>' : `<div class="row">${btn('uninvite', 'Remove', 's', `data-e="${esc(p.email)}" data-n="${esc(p.name)}" aria-label="Remove ${esc(p.name)}"`)}</div>`}</div>`).join('')}</section>`;
}
function invite() {
  open({
    small: 'People', title: 'Add someone', narrow: true,
    body: `<section class="panel"><div class="pb">${field({ key: 'name', label: 'Name', type: 'text', max: 60 }, '')}${field({ key: 'email', label: 'Email they sign in with', type: 'text', max: 80 }, '')}${field({ key: 'admin', label: 'They can add and remove people too', type: 'check' }, false)}</div></section>`,
    foot: `<div class="row ends"><button type="button" class="btn" data-close>Cancel</button>${btn('save', 'Add', 'p')}</div>`,
    bind(el, p) { $('[data-a=save]', el).onclick = () => saving(p, 'Adding…', async () => { const r = await post('/api/admin/site/people', values(el)); await load(); drop(); people($('#work'), r.people); toast('Added. They still need to be on the sign-in list.'); }); },
  });
}

// ---- everything clickable --------------------------------------------------------------------
$('#work').addEventListener('click', async (e) => {
  const z = e.target.closest('[data-size]'); if (z) { phoneView = z.dataset.size === '1'; size(); setTimeout(() => show(goTo), 60); return; }
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
  const { a, p, i, s } = b.dataset; const v = view();
  if (a === 'edit') edit(v, p, i === undefined ? null : +i);
  else if (a === 'add') edit(v, p, null);
  else if (a === 'up' || a === 'down') move(v, p, +i, a === 'up' ? -1 : 1);
  else if (a === 'publish') doPublish(b);
  else if (a === 'discard') discard(s);
  else if (a === 'restore') restore(b.dataset.id, s);
  else if (a === 'invite') invite();
  else if (a === 'uninvite') {
    if (!(await ask(`Remove ${b.dataset.n}?`, '<p>They will not be able to use this editor. What they published stays.</p>', { yes: 'Remove', danger: true }))) return;
    try { people($('#work'), (await post('/api/admin/site/people/remove', { email: b.dataset.e })).people); } catch (err) { toast(err.message, { bad: true }); }
  }
});

function menu(on) { $('#rail').classList.toggle('open', on); $('#menu').setAttribute('aria-expanded', String(on)); if (on) $('#menuClose').focus(); else $('#menu').focus(); }
$('#menu').onclick = () => menu(!$('#rail').classList.contains('open'));
$('#menuClose').onclick = () => menu(false);
$('#nav').addEventListener('click', async (e) => {
  const a = e.target.closest('a.n'); if (!a || a.pathname.endsWith('torch.html')) return;
  e.preventDefault();
  if (!(await closeAll())) return;
  $('#rail').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false');
  if (location.hash === a.hash) render(); else location.hash = a.hash;
  $('#work').focus({ preventScroll: true });
});
let last = location.hash;
addEventListener('popstate', () => { if (location.hash === last) onBack(render); });
addEventListener('hashchange', () => { last = location.hash; if (S) render(); });
// Coming back to a tab left open overnight: show what someone else may have changed since.
document.addEventListener('visibilitychange', async () => { if (!document.hidden && S && !top()) { try { const v = JSON.stringify(S); await load(); if (JSON.stringify(S) !== v) render(); } catch { /* the next save will say */ } } });

load().then(render).catch((e) => { $('#work').innerHTML = `<div class="head"><div><h1>The editor could not open</h1><p>${esc(e.message)}</p></div></div>`; });
