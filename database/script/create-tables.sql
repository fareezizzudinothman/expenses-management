-- All tables in their newest form, for a new installation. On the server: sudo bash database/scripts/apply-sql.sh --new
-- It gives the same result as running every NNN_name.sql in order; apps/backend/test.sh compares the two.
-- After each new NNN_name.sql: make the same change here and add its name to the list at the end.
-- New columns go last in a table, as ALTER TABLE does. The script fills in :schema and makes it the search_path.
BEGIN;

CREATE SCHEMA :"schema";

CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(50) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  is_admin      BOOLEAN NOT NULL DEFAULT FALSE,
  base_currency CHAR(3) NOT NULL DEFAULT 'MYR',
  language      VARCHAR(5) NOT NULL DEFAULT 'en' CHECK (language IN ('en','ms')),
  theme_mode    VARCHAR(10) NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light','dark')),
  theme_accent  VARCHAR(10) NOT NULL DEFAULT 'blue' CHECK (theme_accent IN ('blue','green','purple','orange','red','custom')),
  avatar        TEXT NOT NULL DEFAULT '',          -- '' | 'emoji:...' | 'data:image/...'
  token_version INT NOT NULL DEFAULT 0,            -- +1 signs the user out everywhere
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  custom_accent VARCHAR(7) NOT NULL DEFAULT '',    -- '' = not chosen
  custom_bg     VARCHAR(7) NOT NULL DEFAULT '',    -- '' = the normal background
  CONSTRAINT users_custom_colours_check CHECK (custom_accent ~ '^(#[0-9a-f]{6})?$' AND custom_bg ~ '^(#[0-9a-f]{6})?$')
);

CREATE TABLE categories (
  id      SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name    VARCHAR(60) NOT NULL,
  type    VARCHAR(10) NOT NULL CHECK (type IN ('expense','income')),
  icon    VARCHAR(10) NOT NULL DEFAULT '📦',
  color   VARCHAR(9) NOT NULL DEFAULT '#6b7280',
  UNIQUE (user_id, name, type)
);

-- Fixed and variable monthly items, and instalments.
CREATE TABLE recurring (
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
CREATE INDEX idx_recurring_user ON recurring(user_id);

-- Savings goals. Money put in and taken out are transactions.
CREATE TABLE savings (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        VARCHAR(60) NOT NULL,
  icon        VARCHAR(10) NOT NULL DEFAULT '🐷',
  color       VARCHAR(9) NOT NULL DEFAULT '#0d9488',
  target      NUMERIC(14,2) CHECK (target > 0),     -- in the base currency; NULL = no target
  target_date DATE,                                 -- NULL = no date
  closed      BOOLEAN NOT NULL DEFAULT FALSE,       -- finished: hidden from the form and the dashboard
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name)
);

-- 'saving' = money put into a saving, 'withdraw' = taken out again. Neither is income or expense.
CREATE TABLE transactions (
  id              SERIAL PRIMARY KEY,
  user_id         INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id     INT REFERENCES categories(id),                      -- empty only for savings
  type            VARCHAR(10) NOT NULL CHECK (type IN ('expense','income','saving','withdraw')),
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
  saving_id       INT REFERENCES savings(id),
  CONSTRAINT transactions_amount_check CHECK (amount > 0 OR (NOT paid AND amount = 0)),
  CONSTRAINT transactions_saving_check CHECK (
    CASE WHEN type IN ('saving','withdraw') THEN saving_id IS NOT NULL AND category_id IS NULL AND paid
         ELSE saving_id IS NULL AND category_id IS NOT NULL END)
);
CREATE INDEX idx_tx_user_date ON transactions(user_id, tx_date DESC);
CREATE INDEX idx_tx_saving ON transactions(saving_id) WHERE saving_id IS NOT NULL;
CREATE UNIQUE INDEX idx_tx_recurring_month ON transactions(recurring_id, recurring_month);

CREATE TABLE budgets (
  id          SERIAL PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  amount      NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  UNIQUE (user_id, category_id)
);

CREATE TABLE receipts (
  id             SERIAL PRIMARY KEY,
  user_id        INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_id INT REFERENCES transactions(id) ON DELETE CASCADE,   -- NULL until the transaction is saved
  position       SMALLINT NOT NULL DEFAULT 0,
  mime           VARCHAR(20) NOT NULL DEFAULT 'image/jpeg',
  data           BYTEA NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_receipts_user ON receipts(user_id);
CREATE INDEX idx_receipts_tx ON receipts(transaction_id);

CREATE TABLE app_settings (
  key   VARCHAR(50) PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO app_settings(key, value) VALUES ('receipt_reader', 'free');

-- Which SQL files this installation has. The app is only "ready" if none is missing.
CREATE TABLE schema_patches (
  name       VARCHAR(100) PRIMARY KEY,     -- file name without .sql
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO schema_patches(name) VALUES ('001_init'), ('002_custom_theme'), ('003_savings'), ('004_schema_patches');

COMMIT;
