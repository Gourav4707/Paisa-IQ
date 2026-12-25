-- Paisa IQ Production Schema Upgrade Migration (Non-Destructive)
-- Converts floating-point money columns to NUMERIC(14, 2) preserving existing rows,
-- adds accounts, transfer support, deduplication/idempotency indexes, bank AA sync tables,
-- and Razorpay billing tables.
--
-- Note: In AI Studio Cloud SQL, schema synchronization runs via Drizzle Kit push
-- (`src/db/drizzle.config.ts`). This file documents the equivalent safe SQL migration
-- for standalone PostgreSQL deployments with existing production rows.

BEGIN;

-- 1. Convert floating-point monetary columns to exact NUMERIC(14, 2) preserving records
ALTER TABLE users
  ALTER COLUMN monthly_budget TYPE numeric(14, 2) USING ROUND(monthly_budget::numeric, 2),
  ALTER COLUMN target_savings TYPE numeric(14, 2) USING ROUND(target_savings::numeric, 2),
  ALTER COLUMN virtual_cash TYPE numeric(14, 2) USING ROUND(virtual_cash::numeric, 2);

ALTER TABLE transactions
  ALTER COLUMN amount TYPE numeric(14, 2) USING ROUND(amount::numeric, 2);

ALTER TABLE budget_limits
  ALTER COLUMN monthly_limit TYPE numeric(14, 2) USING ROUND(monthly_limit::numeric, 2);

ALTER TABLE savings_goals
  ALTER COLUMN target_amount TYPE numeric(14, 2) USING ROUND(target_amount::numeric, 2),
  ALTER COLUMN current_amount TYPE numeric(14, 2) USING ROUND(current_amount::numeric, 2);

ALTER TABLE split_expenses
  ALTER COLUMN total_amount TYPE numeric(14, 2) USING ROUND(total_amount::numeric, 2);

ALTER TABLE subscriptions
  ALTER COLUMN amount TYPE numeric(14, 2) USING ROUND(amount::numeric, 2);

ALTER TABLE net_worth_items
  ALTER COLUMN amount TYPE numeric(14, 2) USING ROUND(amount::numeric, 2);

ALTER TABLE paper_positions
  ALTER COLUMN avg_price TYPE numeric(14, 2) USING ROUND(avg_price::numeric, 2);

ALTER TABLE paper_trades
  ALTER COLUMN price TYPE numeric(14, 2) USING ROUND(price::numeric, 2),
  ALTER COLUMN total TYPE numeric(14, 2) USING ROUND(total::numeric, 2);

-- 2. Financial accounts
CREATE TABLE IF NOT EXISTS accounts (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'bank',
  opening_balance numeric(14, 2) NOT NULL DEFAULT 0.00,
  currency text NOT NULL DEFAULT 'INR',
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS accounts_user_idx ON accounts(user_id);

-- 3. Upgrade transactions with transfers, accounts, recurrence, and idempotency/dedup columns
ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS account_id integer REFERENCES accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS to_account_id integer REFERENCES accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dedup_hash text,
  ADD COLUMN IF NOT EXISTS client_request_id text,
  ADD COLUMN IF NOT EXISTS is_recurring boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS recurrence_rule text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at timestamp NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS transactions_user_date_idx ON transactions(user_id, date);
CREATE INDEX IF NOT EXISTS transactions_user_type_idx ON transactions(user_id, type);
CREATE INDEX IF NOT EXISTS transactions_user_category_idx ON transactions(user_id, category);
CREATE UNIQUE INDEX IF NOT EXISTS transactions_user_client_req_uidx ON transactions(user_id, client_request_id);
CREATE UNIQUE INDEX IF NOT EXISTS transactions_user_dedup_hash_uidx ON transactions(user_id, dedup_hash);

-- 4. Additional lookup indexes
CREATE INDEX IF NOT EXISTS savings_goals_user_idx ON savings_goals(user_id);
CREATE INDEX IF NOT EXISTS split_expenses_user_date_idx ON split_expenses(user_id, date);
CREATE INDEX IF NOT EXISTS subscriptions_user_billing_idx ON subscriptions(user_id, next_billing_date);
CREATE INDEX IF NOT EXISTS net_worth_items_user_idx ON net_worth_items(user_id);
CREATE INDEX IF NOT EXISTS paper_trades_user_time_idx ON paper_trades(user_id, traded_at);

-- 5. Bank Account Aggregator connections & sync logs
CREATE TABLE IF NOT EXISTS bank_connections (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  institution_name text NOT NULL,
  consent_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  encrypted_token text,
  consent_expires_at timestamp,
  last_synced_at timestamp,
  last_error text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS bank_connections_user_idx ON bank_connections(user_id);

CREATE TABLE IF NOT EXISTS bank_sync_logs (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  connection_id integer REFERENCES bank_connections(id) ON DELETE CASCADE,
  status text NOT NULL,
  imported_count integer NOT NULL DEFAULT 0,
  duplicate_count integer NOT NULL DEFAULT 0,
  error_message text,
  started_at timestamp NOT NULL DEFAULT now(),
  finished_at timestamp
);
CREATE INDEX IF NOT EXISTS bank_sync_logs_user_idx ON bank_sync_logs(user_id);

-- 6. Monetization & Razorpay billing
CREATE TABLE IF NOT EXISTS user_subscriptions (
  id serial PRIMARY KEY,
  user_id integer NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  plan text NOT NULL DEFAULT 'free',
  status text NOT NULL DEFAULT 'inactive',
  trial_starts_at timestamp,
  trial_ends_at timestamp,
  current_period_start timestamp,
  current_period_end timestamp,
  razorpay_customer_id text,
  razorpay_subscription_id text,
  razorpay_order_id text,
  cancelled_at timestamp,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payment_orders (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan text NOT NULL,
  amount_paise integer NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  razorpay_order_id text NOT NULL UNIQUE,
  razorpay_payment_id text,
  status text NOT NULL DEFAULT 'created',
  created_at timestamp NOT NULL DEFAULT now(),
  paid_at timestamp
);
CREATE INDEX IF NOT EXISTS payment_orders_user_idx ON payment_orders(user_id);

CREATE TABLE IF NOT EXISTS webhook_events (
  id serial PRIMARY KEY,
  provider text NOT NULL,
  event_id text NOT NULL UNIQUE,
  event_type text NOT NULL,
  processed_at timestamp NOT NULL DEFAULT now()
);

COMMIT;
