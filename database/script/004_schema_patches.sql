-- 004_schema_patches: remembers which SQL files were run, so the app can say if one is missing.
-- Run by hand:  database/script/apply.sh 004_schema_patches.sql      (run it BEFORE updating the app)
-- Undo:         database/script/apply.sh 004_schema_patches.rollback.sql
-- Impact: one new small table. Existing data is not changed and the running app keeps working.
--   Stops without changing anything if 001, 002 or 003 was not run yet. Safe to run again.
-- Every later file adds its own name, inside its transaction:
--   INSERT INTO schema_patches(name) VALUES ('005_name') ON CONFLICT DO NOTHING;
BEGIN;

DO $$
BEGIN
  IF to_regclass('users') IS NULL THEN RAISE EXCEPTION 'Run 001_init.sql first'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('users') AND attname = 'custom_accent' AND NOT attisdropped)
    THEN RAISE EXCEPTION 'Run 002_custom_theme.sql first'; END IF;
  IF to_regclass('savings') IS NULL THEN RAISE EXCEPTION 'Run 003_savings.sql first'; END IF;
END $$;

CREATE TABLE IF NOT EXISTS schema_patches (
  name       VARCHAR(100) PRIMARY KEY,     -- file name without .sql
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO schema_patches(name) VALUES ('001_init'), ('002_custom_theme'), ('003_savings'), ('004_schema_patches')
  ON CONFLICT DO NOTHING;

COMMIT;
