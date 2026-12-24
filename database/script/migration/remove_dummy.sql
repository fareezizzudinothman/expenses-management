-- Removes dummy and test data. Run ONLY on a temporary copy (export_clean.sh does this), never on the live database.
-- Dummy rows are the ones whose name/note contains "(dummy)"; test users start with "zz_".
BEGIN;
DELETE FROM users WHERE username LIKE 'zz\_%';                         -- cascades to their data
DELETE FROM transactions
 WHERE note ILIKE '%(dummy)%'
    OR saving_id IN (SELECT id FROM savings WHERE name ILIKE '%(dummy)%')
    OR recurring_id IN (SELECT id FROM recurring WHERE name ILIKE '%(dummy)%');  -- receipts cascade
DELETE FROM savings WHERE name ILIKE '%(dummy)%';
DELETE FROM recurring WHERE name ILIKE '%(dummy)%';
DELETE FROM budgets;                                                    -- set real budgets in production
DELETE FROM receipts WHERE transaction_id IS NULL;                      -- photos never saved with a transaction
COMMIT;
