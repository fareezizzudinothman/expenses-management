---
name: help-notes
description: The "How it works" notes on every page and the one-line hints (Add form tabs, checklist, side panel). Use when adding a page or feature, or when behaviour changes so the notes must be updated.
---

- Text lives in `apps/frontend/src/help.js` (`HELP.en` / `HELP.ms`, one array of short lines per page key). Keep each line one sentence or two, and say WHEN things happen (e.g. "on the 1st of each month").
- `apps/frontend/src/Help.jsx`: `<HelpButton page="x" />` (help icon in the page title) and `<HelpNote page="x" />` (card right after `.page-head`). Shown on the first visit; "Got it" hides it, saved per page in `localStorage.help_<page>`; the button toggles it.
- Pages wired: dashboard, transactions, fixed, budgets, categories, settings, profile. A new page needs both components and a key in both languages.
- One-line hints use i18n keys: `expenseTabHint`, `incomeTabHint` (Add form), `variableHint`, `checklistHint` (FixedStatus), `panelHint` (SidePanel).
- When behaviour changes (timing, rules, buttons), update the matching lines in both languages.
