-- Rollback of 002_custom_theme.
-- Run by hand:  database/script/apply.sh 002_custom_theme.rollback.sql
-- Impact: deletes the saved custom colours; users with a custom theme go back to blue. Nothing else is changed.
BEGIN;

UPDATE users SET theme_accent = 'blue' WHERE theme_accent = 'custom';
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_theme_accent_check;
ALTER TABLE users ADD CONSTRAINT users_theme_accent_check
  CHECK (theme_accent IN ('blue','green','purple','orange','red'));
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_custom_colours_check;
ALTER TABLE users DROP COLUMN IF EXISTS custom_accent;
ALTER TABLE users DROP COLUMN IF EXISTS custom_bg;

COMMIT;
