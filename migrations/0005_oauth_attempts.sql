-- One OAuth start per attempt: a later start writes a new row and never
-- overwrites the first; the callback consumes exactly one row, so two
-- callbacks or two starts can never share an attempt.
CREATE TABLE IF NOT EXISTS auth_oauth_attempts (
  attempt_id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  next_path TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS auth_oauth_state ON auth_oauth_attempts (state);

-- Bind each state to its own browser proof: a state that cannot be read back
-- from the browser that started it is rejected, and a stale attempt fails.
ALTER TABLE auth_oauth_attempts ADD COLUMN proof_hash TEXT;
ALTER TABLE auth_oauth_attempts ADD COLUMN expires_at INTEGER;
