---
name: profile
description: Profile page (fixed username, password change, photo upload or emoji avatar). Use when changing the profile, avatars or admin checks.
---

- UI `apps/frontend/src/pages/Profile.jsx`, shown via `apps/frontend/src/Avatar.jsx`; opened from the picture in the top bar.
- `users.avatar` (005): `''`, `emoji:🐱`, or a `data:image/...` JPEG shrunk to 256px in the browser. Stored in the DB so backups include it. Validated in `apps/backend/src/auth.js` (no SVG, max 300 KB).
- Username is never editable. `requireAdmin` reads `is_admin` from the DB, not the token.
