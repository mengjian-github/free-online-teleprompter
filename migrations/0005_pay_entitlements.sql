-- Orders, buyer entitlements and Stripe event dedupe shared by the verified
-- site webhook (/api/pay/webhook) and the platform relay (/api/pay/relay).
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  email TEXT,
  user_sub TEXT,
  plan TEXT,
  billing_period TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  stripe_session_id TEXT,
  payment_intent_id TEXT,
  subscription_id TEXT,
  customer_id TEXT,
  amount REAL,
  currency TEXT,
  livemode INTEGER,
  project_id TEXT,
  event_id TEXT,
  created_at INTEGER,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS orders_session_idx ON orders (stripe_session_id);
CREATE INDEX IF NOT EXISTS orders_pi_idx ON orders (payment_intent_id);

CREATE TABLE IF NOT EXISTS accounts (
  user_id TEXT PRIMARY KEY,
  email TEXT,
  tier TEXT NOT NULL DEFAULT 'free',
  billing_period TEXT,
  trial_ends_at INTEGER,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT,
  status TEXT,
  livemode INTEGER,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS accounts_email_idx ON accounts (email);

CREATE TABLE IF NOT EXISTS shipsite_stripe_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT,
  order_id TEXT,
  created_at INTEGER
);
