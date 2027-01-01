---
name: custom-theme
description: The user's own theme (any accent colour plus a background tint, saved to the account). Use when changing the colour picker, how colours are worked out, or the custom theme columns.
---

- Database: `users.theme_accent = 'custom'` with `custom_accent` / `custom_bg` (`#rrggbb` lowercase or `''`; empty background = the normal one). Patch `database/script/002_custom_theme.sql`, with rollback; run by hand.
- API: `PUT /api/auth/me` (`apps/backend/src/auth.js`) updates only the columns that were sent, so the app also works before the patch; saving a custom theme then answers `theme_patch_needed`.
- `apps/frontend/src/theme.js`: `palette(accent, bg, mode)` makes every colour token; `applyCustom` puts them on `<html>` as inline variables and removes them for the ready-made accents. A new colour token in `styles.css` that should follow the theme must be added there too.
- `apps/frontend/src/ThemeDialog.jsx`: the dialog with both previews, opened by the last swatch (`Swatches` in `App.jsx`: top bar, login page, Settings on phones). Nothing changes until Save. The colours are kept when the user goes back to a ready-made accent.
- `store.jsx`: `custom`, `applyPref` (screen only) and `pref` (screen + account). localStorage `custom_accent` / `custom_bg` avoid a flash while loading.
- Chart colours never follow the theme (colour-blind safety).
- Tests: `npm test` in `apps/frontend/` checks 4.5:1 contrast for extreme colours; also `apps/backend/test/api.test.js` and `e2e/app.spec.js`.
