-- The Torch: one row per monthly issue.
--
-- Events and cards are stored as JSON because an issue is always read and
-- written whole; there is no query that wants them relationally.
--
-- NOTE ON PRIVACY: the printed Torch carries member birthdays and
-- anniversaries. There is deliberately no column for them. The public web
-- edition does not publish personal celebration dates. See README.

CREATE TABLE IF NOT EXISTS torch_issues (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  slug          TEXT    NOT NULL UNIQUE,   -- '2026-08', drives the archive URL
  issue_label   TEXT    NOT NULL,          -- 'August 2026', shown on the masthead
  issue_date    TEXT    NOT NULL,          -- '2026-08-01', sorts the archive

  verse_text    TEXT,
  verse_ref     TEXT,

  feature_kicker TEXT,                     -- 'Missions Conference'
  feature_title  TEXT,                     -- 'Heart For His Harvest'
  feature_when   TEXT,                     -- 'August 2-5, 2026'
  feature_body   TEXT,
  feature_image  TEXT,                     -- R2 key of the event graphic

  events_json   TEXT    NOT NULL DEFAULT '[]',  -- [{date,name,detail}]
  cards_json    TEXT    NOT NULL DEFAULT '[]',  -- [{heading,accent,body,rows:[{date,name,detail}]}]

  pdf_key       TEXT,                      -- R2 key of the uploaded source PDF
  pdf_public    INTEGER NOT NULL DEFAULT 0,-- 0 = archived privately (default)

  status        TEXT    NOT NULL DEFAULT 'draft'  CHECK (status IN ('draft','published')),
  created_at    TEXT    NOT NULL,
  updated_at    TEXT    NOT NULL,
  updated_by    TEXT                       -- Access email of the last editor
);

CREATE INDEX IF NOT EXISTS idx_torch_published
  ON torch_issues (status, issue_date DESC);

-- Small audit trail. A church volunteer publishing to a live website should
-- leave a record of who changed what and when.
CREATE TABLE IF NOT EXISTS torch_audit (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL,
  action     TEXT NOT NULL,   -- 'save' | 'publish' | 'unpublish' | 'upload'
  actor      TEXT,            -- Access email
  detail     TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_torch_audit_time
  ON torch_audit (created_at DESC);

-- The site editor's tables (2026-12-27). Schema only, and safe to run twice.
-- The content itself goes in from worker/seed.js through seed-site.mjs, and the invited people
-- are added separately because this repository is public.

-- One row per section of the site. `draft` is what staff are working on and `live` is what the
-- website shows. Publishing copies one to the other.
CREATE TABLE IF NOT EXISTS site_sections (
  section      TEXT PRIMARY KEY,
  draft        TEXT NOT NULL,
  live         TEXT NOT NULL,
  version      INTEGER NOT NULL DEFAULT 1,
  updated_at   TEXT NOT NULL,
  updated_by   TEXT NOT NULL,
  published_at TEXT,
  published_by TEXT
);

-- Every published version, so any of them can be brought back.
CREATE TABLE IF NOT EXISTS site_history (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  section    TEXT NOT NULL,
  doc        TEXT NOT NULL,
  action     TEXT NOT NULL,
  actor      TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_history_section ON site_history (section, id);

-- Photos uploaded in the editor. The bytes are in R2 under `key`. `public` is set when a publish
-- first uses the photo, and until then the website answers 404 for it.
CREATE TABLE IF NOT EXISTS site_photos (
  key        TEXT PRIMARY KEY,
  w          INTEGER NOT NULL,
  h          INTEGER NOT NULL,
  bytes      INTEGER NOT NULL,
  public     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL
);

-- Who may use the editor. Cloudflare Access proves an address, and this table says it was
-- invited. Both have to be true. An empty table lets nobody in.
CREATE TABLE IF NOT EXISTS people (
  email        TEXT PRIMARY KEY COLLATE NOCASE,
  display_name TEXT NOT NULL,
  is_admin     INTEGER NOT NULL DEFAULT 0,
  added_at     TEXT NOT NULL,
  added_by     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  name    TEXT PRIMARY KEY,
  last_at TEXT NOT NULL,
  detail  TEXT
);
