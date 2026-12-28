#!/usr/bin/env node
/**
 * Copies the site's current content into the HTML files, so the fallback matches the website.
 *
 *   node sync-site.mjs <site url>     # what the website shows now
 *   node sync-site.mjs --seed         # worker/seed.js, as the editor was first loaded
 *
 * The files are what a visitor gets if the database cannot be reached. They drift as staff
 * publish, so run this now and then and commit the result. It never writes to the database.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { applyContent } from './worker/site.js';

const from = process.argv[2];
if (!from) { console.error('Usage: node sync-site.mjs <site url> | --seed'); process.exit(2); }
let docs;
if (from === '--seed') docs = (await import('./worker/seed.js')).SEED;
else {
  const r = await fetch(`${from.replace(/\/$/, '')}/api/site/content`);
  if (!r.ok) throw new Error(`The site answered ${r.status}.`);
  docs = (await r.json()).content;
}
// A notice is for a day or two, so it never goes into the fallback.
docs = { ...docs, notice: { bar: { on: false, text: '', until: '' } } };
for (const f of ['index', 'our-church', 'beliefs', 'gospel', 'ministries', 'outreach', 'torch']) {
  const was = readFileSync(`${f}.html`, 'utf8');
  const crlf = was.includes('\r\n');
  const r = applyContent(was.replace(/\r\n/g, '\n'), docs);
  if (r.kept.length) throw new Error(`${f}.html: ${r.kept.join(', ')} could not be filled, so nothing more was written.`);
  const now = crlf ? r.html.replace(/\n/g, '\r\n') : r.html;
  if (now !== was) writeFileSync(`${f}.html`, now);
  console.log(`${now === was ? 'same   ' : 'updated'} ${f}.html`);
}
