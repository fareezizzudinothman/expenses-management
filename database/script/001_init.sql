-- 001_init: all tables of the Expenses app.
-- Run by hand:  database/script/apply.sh 001_init.sql
-- Impact: creates new tables only; safe to run again (nothing existing is changed).
-- Tables go into the schema given by search_path (POSTGRES_SCHEMA), never "public".
BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  is_admin      BOOLEAN NOT NULL DEFAULT FALSE,
  base_currency CHAR(3) NOT NULL DEFAULT 'MYR',
  language      VARCHAR(5) NOT NULL DEFAULT 'en' CHECK (language IN ('en','ms')),
  theme_mode    VARCHAR(10) NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light','dark')),
  theme_accent  VARCHAR(10) NOT NULL DEFAULT 'blue' CHECK (theme_accent IN ('blue','green','purple','orange','red')),
  avatar        TEXT NOT NULL DEFAULT '',          -- '' | 'emoji:...' | 'data:image/...'
  token_version INT NOT NULL DEFAULT 0,            -- +1 signs the user out everywhere
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id      SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name    VARCHAR(60) NOT NULL,
  type    VARCHAR(10) NOT NULL CHECK (type IN ('expense','income')),
  icon    VARCHAR(10) NOT NULL DEFAULT '📦',
  color   VARCHAR(9) NOT NULL DEFAULT '#6b7280',
  UNIQUE (user_id, name, type)
);

-- Fixed and variable monthly items, and instalments.
CREATE TABLE IF NOT EXISTS recurring (
  id             SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id    INT NOT NULL REFERENCES categories(id),
  name           VARCHAR(80) NOT NULL,
  type           VARCHAR(10) NOT NULL CHECK (type IN ('expense','income')),
  amount         NUMERIC(14,2) NOT NULL,
  currency       CHAR(3) NOT NULL,
  payment_method VARCHAR(20) NOT NULL DEFAULT 'transfer',
  due_day        INT NOT NULL DEFAULT 1 CHECK (due_day BETWEEN 1 AND 31),
  total_payments INT CHECK (total_payments BETWEEN 1 AND 600),   -- NULL = no end
  paid_before    INT NOT NULL DEFAULT 0 CHECK (paid_before >= 0),
  last_month     CHAR(7) NOT NULL,                               -- newest month already generated
  active         BOOLEAN NOT NULL DEFAULT TRUE,
  variable       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT recurring_amount_check CHECK (amount > 0 OR (variable AND amount = 0))
);
CREATE INDEX IF NOT EXISTS idx_recurring_user ON recurring(user_id);

CREATE TABLE IF NOT EXISTS transactions (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id     INT NOT NULL REFERENCES categories(id),
  type            VARCHAR(10) NOT NULL CHECK (type IN ('expense','income')),
  amount          NUMERIC(14,2) NOT NULL,
  currency        CHAR(3) NOT NULL,
  rate_to_base    NUMERIC(18,8) NOT NULL DEFAULT 1,
  amount_base     NUMERIC(14,2) NOT NULL,
  tx_date         DATE NOT NULL,
  note            TEXT NOT NULL DEFAULT '',
  payment_method  VARCHAR(20) NOT NULL DEFAULT 'cash',
  paid            BOOLEAN NOT NULL DEFAULT TRUE,                       -- unpaid never counts
  recurring_id    INT REFERENCES recurring(id) ON DELETE SET NULL,
  recurring_month CHAR(7),                                            -- month the entry is for
  kind            VARCHAR(10) NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal','fixed','variable')),
  covers          INT NOT NULL DEFAULT 1 CHECK (covers >= 1),          -- instalments paid by this row
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT transactions_amount_check CHECK (amount > 0 OR (NOT paid AND amount = 0))
);
CREATE INDEX IF NOT EXISTS idx_tx_user_date ON transactions(user_id, tx_date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_recurring_month ON transactions(recurring_id, recurring_month);

CREATE TABLE IF NOT EXISTS budgets (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  amount      NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  UNIQUE (user_id, category_id)
);

CREATE TABLE IF NOT EXISTS receipts (
  id             SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id INT REFERENCES transactions(id) ON DELETE CASCADE,   -- NULL until the transaction is saved
  position       SMALLINT NOT NULL DEFAULT 0,
  mime           VARCHAR(20) NOT NULL DEFAULT 'image/jpeg',
  data           BYTEA NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_receipts_user ON receipts(user_id);
CREATE INDEX IF NOT EXISTS idx_receipts_tx ON receipts(transaction_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key   VARCHAR(50) PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO app_settings(key, value) VALUES ('receipt_reader', 'free') ON CONFLICT DO NOTHING;

COMMIT;
