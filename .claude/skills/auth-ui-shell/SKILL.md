---
name: auth-ui-shell
description: Username/password auth (JWT), app shell, BM/EN language switch, light/dark + accent themes, PWA. Use when changing login, layout, i18n strings or theme.
---

- Backend: `apps/backend/src/auth.js` (register/login/me/password, `requireAuth`, `requireAdmin`). Everyone can register; the first account is the admin (`/auth/setup` tells the login page what to show): see `user-management`. The token holds `token_version`: a password change signs out other devices.
- DB changes: `database/script/NNN_name.sql` (+ `.rollback.sql`), run manually by the user. The API never runs migrations.
- Frontend: `apps/frontend/src/store.jsx` (user, lang, theme, `t()`, `fmt()`), `i18n.js` (add every string in BOTH `en` and `ms`), `styles.css` (CSS vars; `data-theme`, `data-accent`).
- Language/theme persist in localStorage and on the user row (`PUT /api/auth/me`).
- Look, icons and animation: see `wallet-design`.
- PWA: `vite.config.js` (vite-plugin-pwa); icons in `apps/frontend/public`. Layout: sidebar on desktop, bottom nav on mobile (<860px).
