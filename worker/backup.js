// The nightly backup, the same one Teapup and Bless Your Paws take. Every table as JSON, gzipped,
// one file a day in the private bucket under backups/, kept 90 days.
//
// The timer runs hourly and this does its work once a day after HOUR, so a night that failed is
// taken on the next hour that works. Photos and PDFs are not in it. They sit in the same bucket
// and nothing in the editor deletes them.
//
// To restore, download the day's file, gunzip it, and write the rows back with a migration that
// has been rehearsed first.

const KEEP_DAYS = 90;
const HOUR = 8;   // UTC, 3 or 4 in the morning in Indiana
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const all = async (env, q) => (await env.DB.prepare(q).all()).results || [];

export async function backupDue(env, now = Date.now()) {
  const [last] = await all(env, "SELECT last_at FROM jobs WHERE name = 'backup'");
  return !last || (day(now) > last.last_at.slice(0, 10) && new Date(now).getUTCHours() >= HOUR);
}

export async function backup(env, now = Date.now()) {
  const names = await all(env, "SELECT name FROM sqlite_master WHERE type = 'table' AND substr(name, 1, 7) <> 'sqlite_' AND substr(name, 1, 4) <> '_cf_' AND substr(name, 1, 3) <> 'd1_' ORDER BY name");
  const dump = { taken_at: new Date(now).toISOString(), tables: {} };
  for (const { name } of names) dump.tables[name] = await all(env, `SELECT * FROM "${name}"`);
  if (!dump.tables.site_sections?.length) throw new Error('The backup came out with no content in it, so it was not kept.');
  const bytes = await new Response(new Blob([JSON.stringify(dump)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const key = `backups/${day(now)}.json.gz`;
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: 'application/gzip' } });
  await env.DB.prepare("INSERT INTO jobs (name, last_at, detail) VALUES ('backup', ?1, ?2) ON CONFLICT(name) DO UPDATE SET last_at = excluded.last_at, detail = excluded.detail")
    .bind(dump.taken_at, `${key}, ${names.length} tables, ${bytes.byteLength} bytes`).run();
  // Only this job's own dated files are ever dropped.
  const old = (await env.FILES.list({ prefix: 'backups/' })).objects.map((o) => o.key)
    .filter((k) => /^backups\/\d{4}-\d\d-\d\d\.json\.gz$/.test(k) && k < `backups/${day(now - KEEP_DAYS * 864e5)}`);
  if (old.length) await env.FILES.delete(old);
  return { key, tables: names.length, bytes: bytes.byteLength, dropped: old.length };
}
