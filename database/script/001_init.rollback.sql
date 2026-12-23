-- Rollback of 001_init. WARNING: deletes ALL app data. Make a backup first.
-- Run by hand:  database/script/apply.sh 001_init.rollback.sql
BEGIN;
DROP TABLE IF EXISTS receipts, budgets, transactions, recurring, categories, app_settings, users;
COMMIT;
