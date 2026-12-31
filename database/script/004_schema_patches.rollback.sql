-- Rollback of 004_schema_patches.
-- Run by hand:  database/script/apply.sh 004_schema_patches.rollback.sql
-- Go back to the older app version as well: the newer one reports "not ready" without this table.
-- Impact: only the list of SQL files is deleted. No other data is changed.
BEGIN;
DROP TABLE IF EXISTS schema_patches;
COMMIT;
