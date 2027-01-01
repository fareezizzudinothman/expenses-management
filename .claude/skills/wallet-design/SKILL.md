---
name: wallet-design
description: The "Modern wallet" look and the animations (colours, cards, line icons, dialogs, messages, count-up numbers, reduced motion). Use when changing styles, adding a screen, icon, dialog or animation.
---

## Look
- Everything is in `apps/frontend/src/styles.css`: tokens first, then shell, blocks, dialogs, login, dashboard, history, checklist, side panel, entrances, smaller screens. Use the tokens, no new colours in components.
- `--hero-a` / `--hero-b` make the gradient of the balance card, logo, scan button and login panel. Text on it is always white. `--on-accent` is the text on `--accent` (white in light, near black in dark).
- Category tiles: `<span className="cat-icon" style={{ '--tint': category_color }}>`; the API sends `category_color` with every transaction.
- Icons: `<Icon n="edit" />` (`Icon.jsx`, lucide-react). Add new ones to the map there. An icon-only button needs an `aria-label` from `t()`.
- Font: Figtree, bundled. The CSP blocks outside fonts, scripts and styles.

- Custom colours: see `custom-theme`.

## Shared parts
- `Modal.jsx`: drawn at the end of `<body>`; Esc closes only the top one. React removes it at once and a copy plays the closing animation, so tests and code never wait for it.
- `Feedback.jsx`: `toast(text, isError)` and `await confirmBox(text)`. Do not use `alert` / `confirm`.
- `motion.jsx`: `CountUp` (always ends on the exact value), `Seg` (sliding marker), `Skeleton`, `reducedMotion()`.

## Animation rules
- Animate only `transform`, `opacity` and ring dashes; keep it under about 1 second and never make the user wait for it.
- `prefers-reduced-motion` switches off all CSS animation at the end of `styles.css`; animation made in JS must check `reducedMotion()`.
- Do not define components inside components (they are created again on each key press and the animation restarts).

## After a change
- Run `e2e/run.sh` and look at the pictures it saves: desktop and phone. Also check dark mode, all 5 accents (text contrast 4.5:1), Malay (longer words) and 320 px.
