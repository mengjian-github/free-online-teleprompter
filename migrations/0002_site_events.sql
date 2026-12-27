-- The site's own first-party event record. Aggregate mode keeps no sid and no
-- attempt_id; server-only names (purchase, refund, checkout_*) are written
-- here by the Worker's own routes alone (owner-accounts.md).
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
