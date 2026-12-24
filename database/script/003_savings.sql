-- 003_savings: savings (goals) with money put in and taken out as transactions.
-- Run by hand:  database/script/apply.sh 003_savings.sql      (run it BEFORE updating the app)
-- Undo:         database/script/apply.sh 003_savings.rollback.sql
-- Impact: one new table and one new column. Existing data is not changed and the running app keeps working.
--   transactions.category_id may now be empty, but only for savings entries (checked by the database).
--   Takes well under a second. Safe to run again.
BEGIN;

CREATE TABLE IF NOT EXISTS savings (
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
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS saving_id INT REFERENCES savings(id);
CREATE INDEX IF NOT EXISTS idx_tx_saving ON transactions(saving_id) WHERE saving_id IS NOT NULL;
ALTER TABLE transactions ALTER COLUMN category_id DROP NOT NULL;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('expense','income','saving','withdraw'));

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_saving_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_saving_check CHECK (
  CASE WHEN type IN ('saving','withdraw') THEN saving_id IS NOT NULL AND category_id IS NULL AND paid
       ELSE saving_id IS NULL AND category_id IS NOT NULL END);

COMMIT;
