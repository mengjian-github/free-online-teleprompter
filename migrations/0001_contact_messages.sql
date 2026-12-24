-- The owner's messages from the contact form. The Studio inbox reads
-- production's copy of this table (owner-accounts.md, contact).
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
