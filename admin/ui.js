// The pieces every screen uses: talking to the Worker, the panels that slide over the list, the
// warning before typed work is lost, and the small messages. Nothing here knows about the church.
// Ported from the Bless Your Paws editor (admin/public/ui.js, 2026-12-25), so a fix to one is worth
// carrying to the other. Left out: the three-column fitting, which only a puppy's record needs.

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const day = (iso) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
/** Today on this computer, not in Greenwich. */
export const todayHere = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

// ---- the Worker ------------------------------------------------------------------------------
export async function api(path, opts = {}) {
  let res;
  try {
    const raw = opts.body instanceof Blob || opts.body instanceof FormData;
    res = await fetch(path, {
      method: opts.method || 'GET',
      headers: opts.body !== undefined && !raw ? { 'Content-Type': 'application/json' } : (opts.headers || {}),
      body: opts.body === undefined ? undefined : raw ? opts.body : JSON.stringify(opts.body),
      credentials: 'same-origin', redirect: 'manual',
    });
  } catch {
    throw new Error('No connection. Nothing was lost, so try again in a moment.');
  }
  // An expired sign-in answers with a redirect to the sign-in page.
  if (res.type === 'opaqueredirect' || res.status === 401) {
    throw new Error('You have been signed out. Open the editor in a new tab to sign in, then come back here and save.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok || !data) throw Object.assign(new Error((data && data.error) || `That did not work (${res.status}). Try again.`), { status: res.status, data });
  return data;
}
export const post = (path, body) => api(path, { method: 'POST', body });

// ---- messages --------------------------------------------------------------------------------
let toastTimer;
/** A short message. `act` is an optional [label, function] button inside it. */
export function toast(msg, { bad = false, act = null } = {}) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button type="button" class="btn s">${esc(act[0])}</button>` : ''}`;
  if (act) $('button', t).onclick = () => { t.classList.remove('show'); act[1](); };
  t.classList.toggle('bad', bad);
  // Clear of the buttons at the foot of an open panel: under the panel if there is room, or over them.
  const df = top() && $('.df', top().el).getBoundingClientRect();
  t.style.bottom = df && innerHeight - df.bottom < 76 ? `${innerHeight - df.top + 12}px` : '';
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), bad || act ? 8000 : 3600);
}

const trapTab = (box, e) => {
  if (e.key !== 'Tab') return;
  const f = $$('a[href],button,input,select,textarea,[tabindex="0"]', box).filter((x) => !x.disabled && x.type !== 'file' && x.offsetParent !== null);
  if (!f.length) return;
  const edge = e.shiftKey ? f[0] : f[f.length - 1];
  if (document.activeElement === edge || !box.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? f[f.length - 1] : f[0]).focus(); }
};

/** A question over everything. Resolves true for `yes`. `body` is HTML the caller has escaped. */
let asking = null;
/** Another box that sits over everything takes Back and Escape while it is open. */
export const asks = (fn) => { asking = fn; };
/** Waits for a question already on screen, so a second one never takes its place. */
export const quiet = async () => { while (asking) await new Promise((r) => { setTimeout(r, 150); }); };
export function ask(title, body, { yes = 'Yes', no = 'Cancel', danger = false, safe = 'no' } = {}) {
  if (asking) asking(false);
  return new Promise((done) => {
    const back = document.activeElement;
    const box = document.createElement('div');
    box.className = 'dlg';
    box.innerHTML = `<div role="alertdialog" aria-modal="true" aria-labelledby="dlgT" aria-describedby="dlgB"><h2 id="dlgT">${esc(title)}</h2><div id="dlgB">${body}</div>
      <div class="row">${no ? `<button type="button" class="btn ${safe === 'no' ? 'p' : ''}" data-r="no">${esc(no)}</button>` : ''}<button type="button" class="btn ${danger ? 'd' : safe === 'yes' ? 'p' : ''}" data-r="yes">${esc(yes)}</button></div></div>`;
    const end = (v) => { asking = null; box.remove(); if (back && back.isConnected) back.focus(); done(v); };
    asking = end;
    box.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) end(b.dataset.r === 'yes'); });
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') end(false); trapTab(box, e); });
    document.body.append(box);
    $(`[data-r=${safe}]`, box).focus();
  });
}
const leave = () => ask('Leave without saving?', '<p>What you typed here has not been saved.</p>', { yes: 'Leave', no: 'Keep editing', danger: true });

// ---- form pieces -----------------------------------------------------------------------------
export const opt = (v, t, cur) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(t)}</option>`;
export const seg = (k, opts, cur, label) => `<div class="seg" role="group" aria-label="${esc(label)}" data-seg="${k}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;
export const fld = (k, label, v, attrs = '') => `<label class="f">${label}<input data-k="${k}" value="${esc(v)}" autocomplete="off" ${attrs}></label>`;
export const box = (title, body, right = '') => `<section class="panel"><div class="strip"><h3>${title}</h3>${right}</div><div class="pb">${body}</div></section>`;

/** Every field in a panel by name: inputs, menus, checkboxes and the button groups. */
export function values(el) {
  const out = {};
  for (const i of $$('[data-k]', el)) out[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value;
  for (const s of $$('[data-seg]', el)) out[s.dataset.seg] = ($('[aria-pressed=true]', s) || { dataset: { v: '' } }).dataset.v;
  return out;
}

// ---- panels ----------------------------------------------------------------------------------
// A stack. A panel opened from another one sits over it, and the first stays exactly as it was, so
// nothing typed or picked is lost. Every way out goes through close(), which asks first.
const stack = [];
export const top = () => stack[stack.length - 1];
export const isOpen = () => stack.length > 0;

/**
 * open({ small, title, extra, body, foot, narrow, bind(el, p), read(el) })
 * extra is what sits at the right of the header: the status and the links to the site.
 * read() says what the panel holds now; it is dirty when that differs from when it opened.
 */
export function open(def) {
  const p = { ...def, busy: false, opener: document.activeElement, openerId: document.activeElement?.dataset?.f };
  const el = document.createElement('div');
  el.className = 'layer';
  el.innerHTML = `<div class="scrim" data-close></div><section class="drawer${def.narrow ? ' nar' : ''}" role="dialog" aria-modal="true" aria-labelledby="dt${stack.length}" tabindex="-1">
    <header class="dh"><div class="dt"><small>${esc(def.small)}</small><h2 id="dt${stack.length}">${esc(def.title)}</h2></div>${def.extra ? `<div class="dx">${def.extra}</div>` : ''}<button type="button" class="cl" data-close aria-label="Close">&times;</button></header>
    <div class="db">${def.body}</div>
    <p class="derr" role="alert" hidden></p>
    <footer class="df">${def.foot}</footer></section>`;
  p.el = el;
  (top() ? top().el : $('#shell')).inert = true;
  stack.push(p);
  $('#over').append(el);
  document.documentElement.classList.add('locked');
  $('#rail').classList.remove('open');
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { close(); return; }
    const b = e.target.closest('[data-seg] button');
    if (b) {
      $$('button', b.parentElement).forEach((x) => x.setAttribute('aria-pressed', x === b));
      b.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  el.addEventListener('keydown', (e) => { if (!asking) trapTab(el, e); });
  p.read = def.read || (() => values(el));
  if (def.bind) def.bind(el, p);
  p.clean = () => { p.snap = JSON.stringify(p.read(el)); };
  p.clean();
  if (!(history.state && history.state.panel)) history.pushState({ panel: true }, '');
  $('.drawer', el).focus({ preventScroll: true });
  placeMore(p);
  return p;
}

const phone = matchMedia('(max-width:760px)');
/** On a phone Remove and the like go to the end of the form, leaving Cancel and Save alone below. */
function placeMore(p) {
  const more = $('.more', p.el); if (!more) return;
  const home = phone.matches ? $('.db', p.el) : $('.df', p.el);
  if (more.parentElement === home) return;
  if (phone.matches) home.append(more); else home.prepend(more);
}
addEventListener('resize', () => stack.forEach(placeMore));
export const dirty = (p) => !p.gone && ((p.hold && p.hold()) || JSON.stringify(p.read(p.el)) !== p.snap);

/** Take the top panel away without asking. For after a save. */
export function drop() {
  const p = stack.pop();
  if (!p) return;
  p.gone = true;
  if (p.end) p.end();
  p.el.remove();
  (top() ? top().el : $('#shell')).inert = false;
  if (top()?.back) top().back();
  if (!stack.length) document.documentElement.classList.remove('locked');
  const back = p.opener && p.opener.isConnected ? p.opener : p.openerId && $(`[data-f="${CSS.escape(p.openerId)}"]`);
  if (back) back.focus({ preventScroll: true }); else if (top()) $('.drawer', top().el).focus({ preventScroll: true });
}

function waiting() {
  if (!stack.some((p) => p.busy)) return false;
  toast('Still saving. Give it a moment.');
  return true;
}
/** Close the top panel, asking first if something in it is unsaved. Answers whether it closed. */
export async function close() {
  if (!stack.length) return true;
  if (waiting()) return false;
  const p = top();
  if (dirty(p) && !(await leave())) return false;
  if (top() === p) drop();
  return true;
}
/** Close every panel, asking once. For menu links and Back. */
export async function closeAll() {
  if (waiting()) return false;
  if (stack.some(dirty) && !(await leave())) return false;
  while (stack.length) drop();
  return true;
}

let failed = async () => {};
/** What to do after a save that did not finish: part of it may be stored, so the lists look again. */
export const onFail = (fn) => { failed = fn; };

/** Run a panel's save: one at a time, the panel held still, and a plain sentence in it if it fails. */
export async function saving(p, label, fn) {
  if (p.busy) return;
  const err = $('.derr', p.el);
  const btns = $$('.df button, .more button, .cl', p.el);
  const main = $('.df .btn.p', p.el);
  const was = main && main.textContent;
  err.hidden = true;
  p.busy = true;
  // Nothing typed or opened while it saves could be part of what was sent.
  const body = $('.db', p.el); const at = document.activeElement;
  if (body.contains(at)) $('.drawer', p.el).focus({ preventScroll: true });
  body.inert = true;
  btns.forEach((b) => { b.disabled = true; });
  if (main) main.textContent = label;
  p.say = (t) => { if (main) main.textContent = t; };
  try {
    await fn();
  } catch (e) {
    if (!e.local) await failed(p);
    err.textContent = e.message;
    err.hidden = false;
  } finally {
    p.busy = false;
    body.inert = false;
    if (!p.gone && at && body.contains(at)) at.focus({ preventScroll: true });
    btns.forEach((b) => { b.disabled = false; });
    if (main) main.textContent = was;
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || asking) return;
  if ($('#rail').classList.contains('open')) { $('#menu').click(); return; }
  if (stack.length) close();
});
window.addEventListener('beforeunload', (e) => { if (stack.some((p) => p.busy || dirty(p))) { e.preventDefault(); e.returnValue = ''; } });
/** The phone's Back button closes a panel rather than leaving the editor. */
export async function onBack(render) {
  if (asking) { asking(false); history.pushState({ panel: true }, ''); return; }
  if (!stack.length) { render(); return; }
  history.pushState({ panel: true }, '');
  await close();
}
