---
name: install-app
description: The Install button that installs the PWA on phones. Use when changing install behaviour, the manifest or icons.
---

- `apps/frontend/src/install.js` keeps Chrome's `beforeinstallprompt` (imported early in `main.jsx`). `InstallButton.jsx` sits in `TopControls`, so it shows on the login page and the top bar.
- Shown only on phones, hidden once installed (standalone display mode or `appinstalled`).
- Android with a saved prompt: the native install dialog. iPhone, or no prompt: a step-by-step guide.
- Real install needs HTTPS (localhost is the only exception). Over plain http on a LAN IP the browser offers no install; the guide says so.
- Manifest and icons: `apps/frontend/vite.config.js`, `apps/frontend/public/icon-*.png`.
