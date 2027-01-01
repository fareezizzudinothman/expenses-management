---
name: camera-tab
description: The round camera button in the middle of the phone bottom bar that scans a receipt straight into a new transaction. Use when changing the bottom bar or this shortcut.
---

- `CameraButton` in `apps/frontend/src/App.jsx`: sits between tabs 3 and 4 of the phone bottom bar (`CAMERA_AT`; the sliding marker skips it; Categories is not in the bar, it opens from Settings); its file input uses `capture="environment"` so it opens the camera.
- After a photo it shrinks it (`photoToJpeg`) and navigates to `/transactions` with `state.photo`; `Transactions.jsx` opens a blank form, calls `onPhoto(photo, true)` and clears the state so a refresh does not scan again.
- Bottom-bar labels use short `bn_*` strings in `i18n.js` (both languages) so 6 tabs + camera fit at 320px.
- Desktop has no bottom bar; there the scan buttons are inside the Add form.
