-- Rollback of 003_savings. WARNING: deletes all savings and the money put in / taken out. Make a backup first.
-- Run by hand:  database/script/apply.sh 003_savings.rollback.sql
-- Go back to the older app version as well: the newer one needs this patch.
-- Impact: income, expenses, budgets and fixed items are not changed.
BEGIN;

DELETE FROM transactions WHERE type IN ('saving','withdraw');
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_saving_check;
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('expense','income'));
ALTER TABLE transactions ALTER COLUMN category_id SET NOT NULL;
ALTER TABLE transactions DROP COLUMN IF EXISTS saving_id;
DROP TABLE IF EXISTS savings;

COMMIT;
