---
name: user-management
description: Admin adds users, resets passwords and deletes accounts (Settings > Users). Use when changing who can get an account or what an admin can do to other accounts.
---

- API: `backend/src/routes/users.js` (`/api/users`, admin only). UI: `frontend/src/Users.jsx`, shown in Settings.
- Public registration only works while the `users` table is empty (table lock in `backend/src/auth.js`, so only one first account can win).
- Resetting a password or deleting a user signs them out at once (`token_version`, checked on every request).
- An admin cannot reset or delete their own account here (`own_account`); use Profile.
- Forgotten admin password: there is no reset screen. Make a bcrypt hash in the api container and update `users.password_hash` with psql.
