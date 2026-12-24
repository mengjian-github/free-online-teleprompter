-- Sign-in: Google's OAuth profile and this site's own session. The email is
-- the only thing stored (owner-accounts.md, sign-in); no password is kept.
CREATE TABLE IF NOT EXISTS auth_users (
  email TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  session_id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS auth_sessions_expiry ON auth_sessions (expires_at);
