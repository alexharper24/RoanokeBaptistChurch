#!/usr/bin/env node
/**
 * Prints the SQL that puts worker/seed.js into the database.
 *
 *   node seed-site.mjs > <file outside the repo>.sql
 *
 * INSERT OR IGNORE throughout, so running it against a database staff have already edited
 * changes nothing.
 */
import { SEED } from './worker/seed.js';
import { clean } from './admin/model.js';

const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const at = new Date().toISOString();
for (const [section, raw] of Object.entries(SEED)) {
  const { doc, errors } = clean(section, raw);
  if (errors.length) throw new Error(`${section}: ${errors.join(' ')}`);
  const text = q(JSON.stringify(doc));
  console.log(`INSERT OR IGNORE INTO site_sections (section, draft, live, version, updated_at, updated_by) VALUES (${q(section)}, ${text}, ${text}, 1, ${q(at)}, 'the first version');`);
}
