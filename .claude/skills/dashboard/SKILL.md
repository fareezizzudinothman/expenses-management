---
name: dashboard
description: Dashboard summary (KPIs, cash flow, spending pace, category, payment and budget charts). Use when changing dashboard queries, charts or chart colours.
---

- API `GET /api/dashboard?month=YYYY-MM` in `apps/backend/src/routes/dashboard.js`; all sums use `amount_base`. `daily` covers the selected and previous month.
- UI `apps/frontend/src/pages/Dashboard.jsx`: recharts for cash flow (columns) and spending pace (cumulative lines); plain HTML bars for category, payment method and budgets.
- The running month is compared with the same days of last month; a finished month with the whole previous month.
- Chart colours are `--chart-*` in `styles.css`: income blue, expense orange, separate light/dark steps. They do not follow the accent. Check colour-blind safety before changing them.
- Balance = income − expense − `saved` (see `savings`).
- Animation: totals use `CountUp`; recharts get `isAnimationActive={!reducedMotion()}`; rings and bars draw in with CSS. See `wallet-design`.
- `ChartCard` gives every recharts chart a legend and a table view; keep both for new charts.
- Never pass a function that returns a promise straight to `useEffect` (it blanks the app on unmount); wrap it: `useEffect(() => { load(); }, [])`.

## Rings row (under the totals)
- `Donuts` / `Donut` in `apps/frontend/src/pages/Dashboard.jsx`: hand-made SVG rings (2px gap between parts, `<title>` hover, legend with % and amount as the readable version).
- Spent, savings, left (of the income; "Over income by" when spending is higher), By category (top 4 + Other, each category's own colour), Fixed vs daily (`fixed_expense` from `/api/dashboard`: paid expense with `recurring_id` this month).
- Always one line of three (`.donuts` grid, also at 320px); on phones titles wrap to two lines and amounts are hidden. Colours: `--chart-expense`, `--chart-income`, `--chart-fixed`, `--chart-context`.
- Home has no Add button; adding is on History ("+ Add transaction") and the phone camera button.
