// Creates the monthly "not paid yet" transactions for fixed and variable items.
const pool = require('./db');
const { getRate, toBase } = require('./rates');
const { thisMonth, addMonth, dueDate } = require('./dates');

async function generateOne(id) {
  const { rows } = await pool.query(
    `SELECT r.*, u.base_currency, (SELECT COALESCE(SUM(covers),0)::int FROM transactions WHERE recurring_id=r.id) AS made
     FROM recurring r JOIN users u ON u.id=r.user_id WHERE r.id=$1 AND r.active`,
    [id],
  );
  const r = rows[0];
  if (!r) return;
  // Exchange rates are fetched first, so no lock is held while waiting for the network.
  const months = [];
  let left = r.total_payments ? r.total_payments - r.paid_before - r.made : Infinity;
  for (let m = addMonth(r.last_month, 1); m <= thisMonth() && left > 0; m = addMonth(m, 1), left--) months.push(m);
  if (!months.length) return;
  const entries = [];
  let error = null;
  for (const m of months) {
    const date = dueDate(m, r.due_day);
    try {
      entries.push({ m, date, rate: await getRate(r.currency, r.base_currency, date) });
    } catch (e) {
      error = e; // keep the months that worked; the timer retries the rest
      break;
    }
  }
  await pool.inTransaction(async (c) => {
    const now = (await c.query('SELECT * FROM recurring WHERE id=$1 AND active FOR UPDATE', [id])).rows[0];
    // Changed in the meantime (edited, settled, already generated): leave it for the next run.
    if (!now || ['last_month', 'currency', 'amount', 'due_day', 'total_payments'].some((k) => now[k] !== r[k])) return;
    for (const { m, date, rate } of entries) {
      await c.query(
        `INSERT INTO transactions(user_id,type,category_id,amount,currency,rate_to_base,amount_base,tx_date,note,payment_method,paid,recurring_id,recurring_month,kind)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,FALSE,$11,$12,$13) ON CONFLICT (recurring_id, recurring_month) DO NOTHING`,
        [
          now.user_id,
          now.type,
          now.category_id,
          now.amount,
          now.currency,
          rate,
          toBase(now.amount, rate),
          date,
          now.name,
          now.payment_method,
          id,
          m,
          now.variable ? 'variable' : 'fixed',
        ],
      );
      await c.query('UPDATE recurring SET last_month=$2 WHERE id=$1', [id, m]);
    }
  });
  if (error) throw error;
}

// One failing item (for example no exchange rate) must not stop the others; it is retried next run.
async function generateAll() {
  const { rows } = await pool.query('SELECT id FROM recurring WHERE active AND last_month < $1', [thisMonth()]);
  for (const { id } of rows) {
    try {
      await generateOne(id);
    } catch (e) {
      console.error('fixed item', id, e.message);
    }
  }
}

module.exports = { generateAll, generateOne };
