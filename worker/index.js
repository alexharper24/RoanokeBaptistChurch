import { verifyAccess } from './access.js';
import { applyContent, photoUrl } from './site.js';
import { findPerson, loadDocs, servePhoto, siteAdminApi } from './store.js';
import { backup, backupDue } from './backup.js';
import {
  handleAdminApi,
  handlePublicApi,
  getPublishedIssue,
  listPublished,
  renderArchive,
  renderIssue,
} from './torch.js';

// Replaces the inner HTML of the element it is attached to.
//
// Field names here are not free: HTMLRewriter treats `text`, `comments`,
// `doctype`, and `end` on a handler object as handler callbacks. A property
// called `text` holding a string throws "the provided value is not of type
// 'function'", so the payload fields are named `markup` and `value`.
class ReplaceInner {
  constructor(markup) {
    this.markup = markup;
  }
  element(el) {
    el.setInnerContent(this.markup, { html: true });
  }
}

class SetText {
  constructor(value) {
    this.value = value;
  }
  element(el) {
    el.setInnerContent(this.value);
  }
}

// The pages whose marked parts come from the database. torch.html is one of them
// for its footer and notice, and its newsletter is filled in separately below.
const PAGES = new Set(['/index.html', '/our-church.html', '/beliefs.html', '/gospel.html', '/ministries.html', '/outreach.html']);

async function assetText(env, request, path) {
  const u = new URL(request.url);
  u.pathname = path;
  u.search = '';
  const res = await env.ASSETS.fetch(new Request(u, { method: 'GET' }));
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res.text();
}

/** A finished page. Browsers ask every time and get a short 304 when nothing has changed, so a
 *  publish shows on the next page load rather than some minutes later. */
async function sendPage(request, html, source) {
  const sum = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(html));
  const etag = `W/"${[...new Uint8Array(sum)].slice(0, 10).map((b) => b.toString(16).padStart(2, '0')).join('')}"`;
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate', ETag: etag, 'X-Site-Content': source };
  if (request.headers.get('If-None-Match') === etag) return securityHeaders(new Response(null, { status: 304, headers }));
  return securityHeaders(new Response(request.method === 'HEAD' ? null : html, { status: 200, headers }));
}

/** Local development only, where there is no Access in front. Both must hold: the variable is set,
 *  which happens in .dev.vars and never in wrangler.jsonc, and the request came to localhost. */
function devIdentity(request, env) {
  const host = new URL(request.url).hostname;
  return env.DEV_IDENTITY && (host === 'localhost' || host === '127.0.0.1') ? { ok: true, email: env.DEV_IDENTITY } : null;
}

/** Access proves an address. The people table says it was invited. Both have to be true. */
async function identify(request, env) {
  const auth = devIdentity(request, env) || (await verifyAccess(request, env));
  if (!auth.ok) return auth;
  const person = await findPerson(env, auth.email);
  return person ? { ok: true, email: person.email, person } : { ok: false, reason: `${auth.email} is signed in but has not been invited to this editor.` };
}

function securityHeaders(res) {
  const h = new Headers(res.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

/** The faces at the top of the Torch, as the newsletter renderer wants them. */
function torchStaff(docs) {
  const list = docs.church && docs.church.torch;
  return Array.isArray(list) ? list.map((p) => ({ name: p.name, role: p.role, photo: photoUrl(p.photo.src), at: p.photo.at })) : undefined;
}

/** Addresses the GoDaddy site used, so old links and bookmarks still land somewhere. Its sermons
 *  page only ever said the files were coming. Each one is also in run_worker_first. */
const MOVED = { '/about-us': '/our-church.html', '/ministries': '/ministries.html', '/sermons': '/' };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let path = url.pathname;

    if (url.hostname.startsWith('www.') || MOVED[path]) {
      const to = `https://${url.host.replace(/^www\./, '')}${MOVED[path] || path}${url.search}`;
      return new Response(null, { status: 301, headers: { Location: to, 'Cache-Control': 'max-age=3600' } });
    }

    // The editor has an address of its own (worker/admin-host.js). There, "/" is the editor and the
    // public pages send you to the website. On the website, the editor's paths send you there.
    const editorPath = path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/');
    const go = (to) => new Response(null, { status: 302, headers: { Location: to, 'Cache-Control': 'no-store' } });
    if (url.origin === env.ADMIN_URL) {
      if (path === '/') path = url.pathname = '/admin';
      else if (PAGES.has(path) || path === '/torch' || path === '/torch.html') return go(env.SITE_URL + (path === '/index.html' ? '/' : path) + url.search);
    } else if (editorPath && env.ADMIN_URL && url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
      if (path.startsWith('/api/')) return securityHeaders(new Response(JSON.stringify({ error: 'The editor has moved.' }), { status: 403, headers: { 'Content-Type': 'application/json' } }));
      return go(env.ADMIN_URL + (path === '/admin' ? '/' : path) + url.search);
    }

    try {
      // ---- the homepage ---------------------------------------------------
      // html_handling is "none" so that /page.html serves without a redirect,
      // which also switches off the built-in "/" to index.html mapping.
      const file = path === '/' ? '/index.html' : path;
      if (PAGES.has(file)) {
        const html = await assetText(env, request, file);
        const r = applyContent(html, await loadDocs(env));
        if (r.kept.length) console.error('parts left as the file has them', file, r.kept.join());
        return await sendPage(request, r.html, r.kept.length ? `kept ${r.kept.join(' ')}` : 'live');
      }

      // What the pages show now, for sync-site.mjs and verify.mjs. All of it is already public.
      if (path === '/api/site/content') {
        return securityHeaders(new Response(JSON.stringify({ content: await loadDocs(env) }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }));
      }
      if (path.startsWith('/api/site/photo/')) return securityHeaders(await servePhoto(env, path.slice(16)));

      // ---- public API -----------------------------------------------------
      if (path.startsWith('/api/torch/')) {
        const res = await handlePublicApi(request, env, url);
        if (res) return securityHeaders(res);
        return new Response('Not found', { status: 404 });
      }

      // ---- admin (Access-protected) ---------------------------------------
      if (path === '/admin' || editorPath) {
        const auth = await identify(request, env);
        if (!auth.ok) {
          const wantsJson = path.startsWith('/api/');
          return securityHeaders(
            wantsJson
              ? new Response(JSON.stringify({ error: auth.reason }), {
                  status: 403,
                  headers: { 'Content-Type': 'application/json' },
                })
              : new Response(
                  `<!doctype html><meta charset="utf-8"><title>Sign in required</title>` +
                    `<body style="font-family:system-ui;max-width:32rem;margin:15vh auto;padding:0 1.5rem;line-height:1.6">` +
                    `<h1 style="font-size:1.4rem">Sign in required</h1>` +
                    `<p>This page is for church staff. ${String(auth.reason).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)}</p>` +
                    `<p><a href="/index.html">Back to the website</a></p>`,
                  { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                )
          );
        }

        // A write has to come from the editor itself, not from a form on some other site.
        const from = request.headers.get('Origin');
        if (request.method !== 'GET' && request.method !== 'HEAD' && from !== url.origin) {
          return securityHeaders(new Response(JSON.stringify({ error: 'That did not come from the editor.' }), { status: 403, headers: { 'Content-Type': 'application/json' } }));
        }

        if (path.startsWith('/api/admin/site/')) return securityHeaders(await siteAdminApi(request, env, url, auth.person));

        // The real pages, filled from the drafts instead of what is live.
        const pre = path.match(/^\/admin\/preview(\/[a-z-]+\.html)$/);
        if (pre && PAGES.has(pre[1])) {
          const r = applyContent(await assetText(env, request, pre[1]), await loadDocs(env, 'draft'));
          const html = r.html.replace('<head>', '<head>\n  <base href="/">').replace(/\/api\/site\/photo\//g, '/api/admin/site/photo/');
          return securityHeaders(new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Site-Content': r.kept.length ? `kept ${r.kept.join(' ')}` : 'draft' } }));
        }

        if (path.startsWith('/api/admin/')) {
          return securityHeaders(await handleAdminApi(request, env, url, auth.email, torchStaff));
        }

        // Serve the admin page itself from static assets.
        const assetUrl = new URL(url);
        if (assetUrl.pathname === '/admin' || assetUrl.pathname === '/admin/') assetUrl.pathname = '/admin/index.html';
        const res = await env.ASSETS.fetch(new Request(assetUrl, request));
        return securityHeaders(
          new Response(res.body, { status: res.status, headers: { ...Object.fromEntries(res.headers), 'Cache-Control': 'no-store' } })
        );
      }

      // ---- the Torch page, server-rendered --------------------------------
      if (path === '/torch' || path === '/torch.html') {
        const slug = url.searchParams.get('issue');
        const [issue, archive, docs] = await Promise.all([
          getPublishedIssue(env, slug),
          listPublished(env),
          loadDocs(env),
        ]);

        const shell = applyContent(await assetText(env, request, '/torch.html'), docs);
        const page = new Response(shell.html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

        const body = renderIssue(issue, { archive: renderArchive(archive, issue?.slug), staff: torchStaff(docs) });
        let rewriter = new HTMLRewriter().on('#torchContent', new ReplaceInner(body));

        if (issue) {
          const label = `The Torch, ${issue.issue_label} | Roanoke Baptist Church, Roanoke Indiana`;
          rewriter = rewriter
            .on('title', new SetText(label))
            .on('meta[property="og:title"]', {
              element: (el) => el.setAttribute('content', label),
            })
            .on('meta[name="twitter:title"]', {
              element: (el) => el.setAttribute('content', label),
            });
        }

        return await sendPage(request, await rewriter.transform(page).text(), shell.kept.length ? `kept ${shell.kept.join(' ')}` : 'live');
      }

      // ---- everything else is a static asset ------------------------------
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error('worker error', path, err && err.stack ? err.stack : err);
      if (path.startsWith('/api/')) {
        return new Response(JSON.stringify({ error: 'Something went wrong on our end.' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      // Never let a Torch-rendering failure take the page down: fall back to
      // the static file exactly as it sits in the repo.
      if (path === '/') {
        const home = new URL(request.url);
        home.pathname = '/index.html';
        return env.ASSETS.fetch(new Request(home, request));
      }
      return env.ASSETS.fetch(request);
    }
  },

  async scheduled(event, env, ctx) {
    if (await backupDue(env)) ctx.waitUntil(backup(env).then((r) => console.log('backup', r.key, r.bytes)));
  },
};
