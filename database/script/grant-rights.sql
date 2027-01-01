-- What the user of the app may do on the server: read and change rows, never change tables.
-- "apply-sql.sh --new" runs it. Run it again after restoring a backup, because a backup has no rights in it.
-- The script fills in :schema and :app_user. Safe to run again.
BEGIN;

GRANT USAGE ON SCHEMA :"schema" TO :"app_user";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA :"schema" TO :"app_user";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA :"schema" TO :"app_user"; -- SELECT: the Backup button

-- Tables that a later SQL file makes get the same rights.
ALTER DEFAULT PRIVILEGES IN SCHEMA :"schema" GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_user";
ALTER DEFAULT PRIVILEGES IN SCHEMA :"schema" GRANT USAGE, SELECT ON SEQUENCES TO :"app_user";

-- The app only reads the list of SQL files.
REVOKE INSERT, UPDATE, DELETE ON :"schema".schema_patches FROM :"app_user";

COMMIT;
