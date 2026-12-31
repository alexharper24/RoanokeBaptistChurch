#!/usr/bin/env node
/**
 * Post-deploy smoke test. Run it against whatever URL the site is on:
 *
 *   node verify.mjs https://roanoke-baptist.roanokebaptist.workers.dev
 *   node verify.mjs https://roanokebaptistonline.com
 *
 * Checks the pages answer, the editor is locked, nothing that is not web
 * content is being served, and no member birthdays reached the public page.
 * Exits non-zero if anything is wrong, so it can gate a deploy.
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const base = (process.argv[2] || '').replace(/\/$/, '');
if (!base) {
  console.error('Usage: node verify.mjs <site url>');
  process.exit(2);
}

const c = { red: '\x1b[31m', green: '\x1b[32m', bold: '\x1b[1m', dim: '\x1b[2m', off: '\x1b[0m' };
let pass = 0;
const failures = [];

async function check(label, path, want, follow = false) {
  let got, body = '';
  try {
    // Pages are checked with redirect:manual, because a redirect in front of a
    // page is itself the bug. Private paths are followed to their end, since a
    // 307 that normalises punctuation and lands on 404 is not a leak.
    const r = await fetch(base + path, { redirect: follow ? 'follow' : 'manual' });
    got = r.status;
    if (r.headers.get('content-type')?.includes('text/html')) body = await r.text();
  } catch (e) {
    got = `error: ${e.message}`;
  }
  const ok = got === want;
  if (ok) { pass++; console.log(`  ${c.green}ok${c.off}   ${String(want).padEnd(3)} ${path}`); }
  else { failures.push(`${path} returned ${got}, expected ${want}`); console.log(`  ${c.red}FAIL${c.off} ${String(got).padEnd(3)} ${path} ${c.dim}(wanted ${want})${c.off}`); }
  return body;
}

console.log(`\n${c.bold}Pages answer, and without a redirect${c.off}`);
for (const p of ['/', '/index.html', '/our-church.html', '/beliefs.html', '/gospel.html',
                 '/ministries.html', '/outreach.html', '/torch.html', '/style.css', '/main.js',
                 '/sitemap.xml', '/robots.txt', '/img/roanoke-baptist-church-logo.png']) {
  await check('page', p, 200);
}
await check('missing page', '/no-such-page.html', 404);
for (const p of ['/about-us', '/ministries', '/sermons']) await check('address from the old site', p, 301);

console.log(`\n${c.bold}The editor is locked${c.off}`);
// Two shapes count as locked, and which one you get depends on how far setup
// has progressed. Once the Access application exists, Access redirects to its
// login page before the request reaches the worker. Until then the worker
// rejects it itself. A 200 is the only real failure here.
for (const p of ['/admin', '/admin/', '/admin/index.html', '/admin/admin.js', '/admin/admin.css',
                 '/admin/torch.html', '/admin/editor.js', '/admin/model.js', '/admin/preview/index.html',
                 '/api/admin/issues', '/api/admin/whoami', '/api/admin/site/state', '/api/admin/site/people']) {
  await checkLocked(p);
}

const admin = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8').match(/"ADMIN_URL": "([^"]+)"/)[1];
for (const p of ['/', '/admin', '/admin/editor.js', '/admin/torch.html', '/index.html', '/style.css', '/api/admin/whoami', '/api/admin/site/people']) {
  await checkLocked(p, admin);
}

async function checkLocked(path, host = base) {
  let got, dest = '';
  try {
    const r = await fetch(host + path, { redirect: 'manual' });
    got = r.status;
    dest = r.headers.get('location') || '';
  } catch (e) {
    got = 'error: ' + e.message;
  }
  const viaAccess = got === 302 && dest.includes('cloudflareaccess.com');
  const viaWorker = got === 403;
  if (viaAccess || viaWorker) {
    pass++;
    console.log('  ' + c.green + 'ok' + c.off + '   ' + got + ' ' + (host === base ? "" : host) + path + ' ' + c.dim + (viaAccess ? '(Access login)' : '(worker refused)') + c.off);
  } else {
    failures.push(host + path + ' returned ' + got + ' and is NOT protected');
    console.log('  ' + c.red + 'FAIL' + c.off + ' ' + got + ' ' + path + ' ' + c.dim + '(not protected)' + c.off);
  }
}

console.log(`\n${c.bold}Nothing that is not web content is served${c.off}`);
for (const p of ['/wrangler.jsonc', '/package.json', '/package-lock.json', '/schema.sql',
                 '/seed-2026-08.sql', '/setup.mjs', '/verify.mjs', '/README.md', '/CLAUDE.md',
                 '/.gitignore', '/.assetsignore', '/.dev.vars', '/.env',
                 '/worker/index.js', '/worker/access.js', '/worker/torch.js', '/worker/store.js', '/worker/seed.js',
                 '/seed-site.mjs', '/sync-site.mjs', '/test-site.mjs', '/migrations/0002-site-editor.sql', '/_claude-state.md',
                 '/api/site/photo/' + 'a'.repeat(24) + '.jpg',
                 '/node_modules/wrangler/package.json',
                 '/The%20Torch;%20August%202026.pdf']) {
  await check('private', p, 404, true);
}

console.log(`
${c.bold}The editor's own scripts parse${c.off}`);
// A syntax error in admin.js takes the whole editor down, and every status code
// here stays green because Access answers before the file is ever fetched. That
// shipped once. Parse them rather than trusting a 302.
for (const f of ['admin/admin.js', 'admin/parse-torch.js', 'main.js']) {
  try {
    new Function(readFileSync(f, 'utf8'));
    pass++;
    console.log('  ' + c.green + 'ok' + c.off + '   ' + f);
  } catch (e) {
    failures.push(f + ' does not parse: ' + e.message);
    console.log('  ' + c.red + 'FAIL' + c.off + ' ' + f + ': ' + e.message);
  }
}

// Modules cannot go through new Function, so node reads them for syntax instead.
for (const f of ['admin/editor.js', 'admin/ui.js', 'admin/model.js']) {
  const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(f, 'utf8'), encoding: 'utf8' });
  if (r.status === 0) { pass++; console.log('  ' + c.green + 'ok' + c.off + '   ' + f); }
  else { failures.push(f + ' does not parse: ' + r.stderr.slice(0, 200)); console.log('  ' + c.red + 'FAIL' + c.off + ' ' + f); }
}

console.log(`\n${c.bold}The pages come from the database${c.off}`);
// A page that fell back to the file looks right and is out of date, so ask the header.
for (const p of ['/', '/our-church.html', '/beliefs.html', '/gospel.html', '/ministries.html', '/outreach.html', '/torch.html']) {
  const r = await fetch(base + p);
  await r.text();
  const from = r.headers.get('x-site-content');
  if (from === 'live') { pass++; console.log('  ' + c.green + 'ok' + c.off + '   ' + p); }
  else { failures.push(p + ' is showing the copy in the file (' + from + ')'); console.log('  ' + c.red + 'FAIL' + c.off + ' ' + p + ' ' + from); }
}

console.log(`\n${c.bold}The Torch page${c.off}`);
const torch = await check('torch', '/torch.html', 200);
const say = (ok, msg) => { if (ok) { pass++; console.log(`  ${c.green}ok${c.off}   ${msg}`); } else { failures.push(msg); console.log(`  ${c.red}FAIL${c.off} ${msg}`); } };
say(/Issue<\/span>/.test(torch), 'an issue is rendered into the page');
say(!/torchContent"><\/div>/.test(torch), 'the content container is not empty');

// The important one. Member birthdays must never reach a public page.
const personal = [/HAPPY\s+BIRTHDAY/i, /HAPPY\s+ANNIVERSARY/i,
                  /\b[A-Z][a-z]+\s+[A-Z][a-z]+\s*[—–-]\s*\d{1,2}\/\d{1,2}\b/];
const hit = personal.find((re) => re.test(torch));
say(!hit, `no member birthdays or anniversaries on the public page${hit ? ` (matched ${hit})` : ''}`);

console.log(`\n${failures.length ? c.red : c.green}${c.bold}${pass} passed, ${failures.length} failed${c.off}`);
if (failures.length) { failures.forEach((f) => console.log(`  - ${f}`)); process.exit(1); }
