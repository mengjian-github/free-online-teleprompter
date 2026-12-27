-- Subscription/plan projection written by Stripe fulfillment and read by account entitlements.
CREATE TABLE IF NOT EXISTS shipsite_plans (
  user_id TEXT PRIMARY KEY,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT,
  current_period_end TEXT
);
