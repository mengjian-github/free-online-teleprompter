-- The pay surface: one row per plan, one per checkout the Worker started, one
-- per verified payment (owner-accounts.md, payments). A checkout is granted by
-- the signed webhook alone; the return row only proves the redirect came back.
CREATE TABLE IF NOT EXISTS pay_plans (
  tier_id TEXT PRIMARY KEY,
  product_id TEXT,
  price_id TEXT,
  price_usd TEXT NOT NULL,
  period TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pay_checkouts (
  checkout_id TEXT PRIMARY KEY,
  email TEXT,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_usd TEXT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  provider_order TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pay_purchases (
  checkout_id TEXT PRIMARY KEY,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_usd TEXT NOT NULL,
  currency TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS pay_checkouts_order ON pay_checkouts (provider_order);
