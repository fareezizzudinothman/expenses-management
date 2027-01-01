---
name: user-management
description: Who can register, and how the admin adds users, resets passwords and deletes accounts (Settings > Users). Use when changing who can get an account or what an admin can do to other accounts.
---

- API: `apps/backend/src/routes/users.js` (`/api/users`, admin only). UI: `apps/frontend/src/Users.jsx`, shown in Settings.
- Everyone can register on the login page. The first account is the admin (table lock in `apps/backend/src/auth.js`, so only one can be first). Setting `REGISTRATION`: `open` (default), `after_admin` (server: the owner makes the admin with `src/cli/create-admin.js` first), `closed`. At most `REGISTER_LIMIT` (10) new accounts per hour per IP.
- Resetting a password or deleting a user signs them out at once (`token_version`, checked on every request).
- An admin cannot reset or delete their own account here (`own_account`); use Profile.
- Forgotten admin password: there is no reset screen. Make a bcrypt hash in the api container and update `users.password_hash` with psql.
