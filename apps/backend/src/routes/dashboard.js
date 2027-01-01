const router = require('express').Router();
const pool = require('../db');
const { thisMonth } = require('../dates');
const { listSavings } = require('../savings');
const { z, parse, month: Month, empty } = require('../validate');

router.get('/', async (req, res) => {
  const { month = thisMonth() } = parse(z.object({ month: empty(Month) }), req.query);
  const start = month + '-01';
  const uid = req.user.id;

  const totals = await pool.query(
    `SELECT type, COALESCE(SUM(amount_base),0)::float AS total FROM transactions
     WHERE paid AND user_id=$1 AND tx_date >= $2::date AND tx_date < $2::date + interval '1 month' GROUP BY type`,
    [uid, start],
  );
  const sum = (ty) => totals.rows.find((r) => r.type === ty)?.total || 0;
  // Paid fixed items (bills, instalments) this month, to compare with everyday spending. `kind` stays after the item is deleted.
  const fixed = (
    await pool.query(
      `SELECT COALESCE(SUM(amount_base),0)::float AS total FROM transactions
     WHERE paid AND user_id=$1 AND type='expense' AND kind <> 'normal' AND tx_date >= $2::date AND tx_date < $2::date + interval '1 month'`,
      [uid, start],
    )
  ).rows[0].total;

  const byCat = await pool.query(
    `SELECT c.name, c.icon, c.color, SUM(t.amount_base)::float AS total
     FROM transactions t JOIN categories c ON c.id=t.category_id
     WHERE t.paid AND t.user_id=$1 AND t.type='expense' AND t.tx_date >= $2::date AND t.tx_date < $2::date + interval '1 month'
     GROUP BY c.id ORDER BY total DESC`,
    [uid, start],
  );

  const series = await pool.query(
    `SELECT to_char(m, 'YYYY-MM') AS month,
       COALESCE(SUM(t.amount_base) FILTER (WHERE t.type='income'),0)::float AS income,
       COALESCE(SUM(t.amount_base) FILTER (WHERE t.type='expense'),0)::float AS expense
     FROM generate_series($2::date - interval '5 months', $2::date, interval '1 month') m
     LEFT JOIN transactions t ON t.paid AND t.user_id=$1 AND date_trunc('month', t.tx_date) = m
     GROUP BY m ORDER BY m`,
    [uid, start],
  );

  // Daily totals for the selected and previous month (client compares like-for-like periods).
  const daily = await pool.query(
    `SELECT to_char(tx_date, 'YYYY-MM') AS month, extract(day FROM tx_date)::int AS day,
       COALESCE(SUM(amount_base) FILTER (WHERE type='income'),0)::float AS income,
       COALESCE(SUM(amount_base) FILTER (WHERE type='expense'),0)::float AS expense
     FROM transactions WHERE paid AND user_id=$1 AND tx_date >= $2::date - interval '1 month' AND tx_date < $2::date + interval '1 month'
     GROUP BY 1, 2 ORDER BY 1, 2`,
    [uid, start],
  );

  const byPayment = await pool.query(
    `SELECT payment_method, SUM(amount_base)::float AS total FROM transactions
     WHERE paid AND user_id=$1 AND type='expense' AND tx_date >= $2::date AND tx_date < $2::date + interval '1 month'
     GROUP BY 1 ORDER BY total DESC`,
    [uid, start],
  );

  const recent = await pool.query(
    `SELECT t.*, COALESCE(c.name, s.name) AS category_name, COALESCE(c.icon, s.icon) AS category_icon, COALESCE(c.color, s.color) AS category_color
     FROM transactions t LEFT JOIN categories c ON c.id=t.category_id LEFT JOIN savings s ON s.id=t.saving_id WHERE t.paid AND t.user_id=$1 ORDER BY t.tx_date DESC, t.id DESC LIMIT 6`,
    [uid],
  );

  // Fixed items waiting to be paid: the selected month, plus anything still open from earlier months.
  const pending = await pool.query(
    `SELECT t.id, t.type, t.amount, t.currency, t.tx_date, t.note, c.icon AS category_icon, c.color AS category_color, COALESCE(r.variable, FALSE) AS variable
     FROM transactions t JOIN categories c ON c.id=t.category_id LEFT JOIN recurring r ON r.id=t.recurring_id
     WHERE NOT t.paid AND t.user_id=$1 AND t.tx_date < $2::date + interval '1 month' ORDER BY t.tx_date, t.id`,
    [uid, start],
  );

  res.json({
    month,
    pending: pending.rows,
    income: sum('income'),
    expense: sum('expense'),
    saved: Math.round((sum('saving') - sum('withdraw')) * 100) / 100, // put into savings this month, minus taken out
    savings: (await listSavings(uid)).filter((s) => !s.closed),
    fixed_expense: fixed,
    by_category: byCat.rows,
    daily: daily.rows,
    by_payment: byPayment.rows,
    series: series.rows,
    recent: recent.rows,
  });
});

module.exports = router;
