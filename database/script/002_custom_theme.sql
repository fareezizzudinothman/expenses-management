-- 002_custom_theme: lets each user save their own theme colours.
-- Run by hand:  database/script/apply.sh 002_custom_theme.sql
-- Undo:         database/script/apply.sh 002_custom_theme.rollback.sql
-- Impact: adds two columns to "users" and allows 'custom' in theme_accent. No existing data is changed,
-- the running app keeps working before and after, and it takes well under a second. Safe to run again.
BEGIN;

-- '' = not chosen. custom_bg '' = the normal background.
ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_accent VARCHAR(7) NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_bg     VARCHAR(7) NOT NULL DEFAULT '';

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_custom_colours_check;
ALTER TABLE users ADD CONSTRAINT users_custom_colours_check
  CHECK (custom_accent ~ '^(#[0-9a-f]{6})?$' AND custom_bg ~ '^(#[0-9a-f]{6})?$');

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_theme_accent_check;
ALTER TABLE users ADD CONSTRAINT users_theme_accent_check
  CHECK (theme_accent IN ('blue','green','purple','orange','red','custom'));

COMMIT;
