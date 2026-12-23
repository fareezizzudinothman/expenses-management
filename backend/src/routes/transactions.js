const router = require('express').Router();
const pool = require('../db');
const { getRate, toBase } = require('../rates');
const { today, thisMonth } = require('../dates');
const v = require('../validate');
const { z, fail, parse, paramId } = v;

const MAX_PHOTOS = 5;
const Tx = z.object({
  category_id: v.id,
  amount: v.empty(v.money),
  currency: v.currency,
  rate: v.rate,
  tx_date: v.date,
  note: v.text(500),
  payment_method: v.method('cash'),
  paid: z.boolean().optional(),
  receipt_ids: z.array(v.id).optional(),
});

// Checks the values, finds the category type and the exchange rate. No DB transaction is open yet.
async function build(user, body, { allowNoAmount = false } = {}) {
  const t = parse(Tx, body);
  if (t.amount === undefined && !allowNoAmount) throw fail('invalid_input');
  const cat = (await pool.query('SELECT type FROM categories WHERE id=$1 AND user_id=$2', [t.category_id, user.id])).rows[0];
  if (!cat) throw fail('invalid_input');
  const amount = t.amount ?? 0;
  const rate = t.currency === user.base_currency ? 1 : (t.rate ?? (await getRate(t.currency, user.base_currency, t.tx_date)));
  return { ...t, type: cat.type, amount, rate, amount_base: toBase(amount, rate) };
}

// ids: the photos of this transaction in order. Photos left out are deleted; undefined leaves them as they are.
async function setReceipts(client, userId, txId, ids) {
  if (!ids) return;
  ids = [...new Set(ids)].slice(0, MAX_PHOTOS);
  await client.query('DELETE FROM receipts WHERE transaction_id=$1 AND user_id=$2 AND NOT (id = ANY($3::int[]))', [txId, userId, ids]);
  for (const [i, id] of ids.entries())
    await client.query(
      'UPDATE receipts SET transaction_id=$1, position=$2 WHERE id=$3 AND user_id=$4 AND (transaction_id IS NULL OR transaction_id=$1)',
      [txId, i, id, userId],
    );
}

const SELECT = `SELECT t.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
    COALESCE((SELECT array_agg(rc.id ORDER BY rc.position, rc.id) FROM receipts rc WHERE rc.transaction_id=t.id), '{}') AS receipt_ids,
    r.total_payments, COALESCE(r.variable, FALSE) AS variable,
    r.paid_before + (SELECT COALESCE(SUM(x.covers),0) FROM transactions x WHERE x.recurring_id=r.id AND x.recurring_month<=t.recurring_month)::int AS payment_no
  FROM transactions t JOIN categories c ON c.id=t.category_id LEFT JOIN recurring r ON r.id=t.recurring_id`;

const Filter = z.object({
  month: v.empty(v.month),
  type: v.empty(z.enum(['income', 'expense'])),
  category_id: v.empty(v.id),
  q: v.empty(z.string().max(200)),
});

router.get('/', async (req, res) => {
  const { month, type, category_id, q } = parse(Filter, req.query);
  const p = [req.user.id];
  const add = (x) => `$${p.push(x)}`;
  let where = 'WHERE t.user_id=$1';
  let order = '';
  if (month) {
    const from = `${add(`${month}-01`)}::date`;
    // The current month also lists earlier items that are still waiting to be paid, at the top.
    const late = `(NOT t.paid AND t.tx_date < ${from})`;
    const inMonth = `(t.tx_date >= ${from} AND t.tx_date < ${from} + interval '1 month')`;
    if (month === thisMonth()) {
      where += ` AND (${inMonth} OR ${late})`;
      order = `${late} DESC, `;
    } else where += ` AND ${inMonth}`;
  }
  if (type) where += ` AND t.type=${add(type)}`;
  if (category_id) where += ` AND t.category_id=${add(category_id)}`;
  if (q) where += ` AND t.note ILIKE ${add(`%${q.replace(/[\\%_]/g, '\\$&')}%`)}`;
  res.json((await pool.query(`${SELECT} ${where} ORDER BY ${order}t.tx_date DESC, t.id DESC LIMIT 1000`, p)).rows);
});

// Checklist of fixed and variable expenses for a month:
//  - entries for that month (paid or not),
//  - earlier months' entries still not paid ("last month"),
//  - earlier months' entries paid during this month ("from last month", counted in this month).
router.get('/fixed-status', async (req, res) => {
  const { month = thisMonth() } = parse(z.object({ month: v.empty(v.month) }), req.query);
  const { rows } = await pool.query(
    `SELECT t.id, t.note, t.amount::float AS amount, t.currency, t.amount_base::float AS amount_base, t.paid, t.tx_date, t.recurring_month,
       r.variable, c.icon AS category_icon, c.color AS category_color,
       CASE WHEN t.recurring_month=$2 THEN (CASE WHEN r.variable THEN 'variable' ELSE 'fixed' END)
            WHEN NOT t.paid THEN 'earlier_unpaid' ELSE 'earlier_paid' END AS grp
     FROM transactions t JOIN categories c ON c.id=t.category_id JOIN recurring r ON r.id=t.recurring_id
     WHERE t.user_id=$1 AND t.type='expense' AND t.recurring_month IS NOT NULL AND (
       t.recurring_month=$2
       OR (t.recurring_month<$2 AND NOT t.paid)
       OR (t.recurring_month<$2 AND t.paid AND t.tx_date >= ($2 || '-01')::date AND t.tx_date < ($2 || '-01')::date + interval '1 month'))
     ORDER BY t.recurring_month, t.tx_date, t.id`,
    [req.user.id, month],
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const t = await build(req.user, req.body);
  const row = await pool.inTransaction(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO transactions(user_id,type,category_id,amount,currency,rate_to_base,amount_base,tx_date,note,payment_method)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [req.user.id, t.type, t.category_id, t.amount, t.currency, t.rate, t.amount_base, t.tx_date, t.note, t.payment_method],
    );
    await setReceipts(c, req.user.id, rows[0].id, t.receipt_ids);
    return rows[0];
  });
  res.json(row);
});

router.put('/:id', async (req, res) => {
  const id = paramId(req);
  const old = (await pool.query('SELECT paid, kind FROM transactions WHERE id=$1 AND user_id=$2', [id, req.user.id])).rows[0];
  if (!old) throw fail('not_found', 404);
  const paid = typeof req.body.paid === 'boolean' ? req.body.paid : old.paid;
  // A variable bill waiting for its amount can still have its note, category or date changed.
  const waiting = old.kind === 'variable' && !paid;
  const body = waiting && !(Number(req.body.amount) > 0) ? { ...req.body, amount: undefined } : req.body;
  if (old.kind === 'variable' && paid && !(Number(req.body.amount) > 0)) throw fail('amount_needed');
  const t = await build(req.user, body, { allowNoAmount: waiting });
  await pool.inTransaction(async (c) => {
    await c.query(
      `UPDATE transactions SET type=$3,category_id=$4,amount=$5,currency=$6,rate_to_base=$7,amount_base=$8,tx_date=$9,note=$10,payment_method=$11,paid=$12
       WHERE id=$1 AND user_id=$2`,
      [id, req.user.id, t.type, t.category_id, t.amount, t.currency, t.rate, t.amount_base, t.tx_date, t.note, t.payment_method, paid],
    );
    await setReceipts(c, req.user.id, id, t.receipt_ids);
  });
  res.json({ ok: true });
});

// Marks paid today, so it counts in the month whose money paid for it.
// amount (optional) sets the amount first: needed for variable expenses, whose entries start at 0.
router.put('/:id/pay', async (req, res) => {
  const id = paramId(req);
  const { amount: given } = parse(z.object({ amount: v.empty(v.money) }), req.body, 'amount_needed');
  const tx = (await pool.query('SELECT amount, currency FROM transactions WHERE id=$1 AND user_id=$2 AND NOT paid', [id, req.user.id])).rows[0];
  if (!tx) throw fail('not_found', 404);
  const amount = given ?? Number(tx.amount);
  if (!(amount > 0)) throw fail('amount_needed');
  const day = today();
  const rate = await getRate(tx.currency, req.user.base_currency, day);
  await pool.query(
    'UPDATE transactions SET paid=TRUE, tx_date=$3, amount=$4, rate_to_base=$5, amount_base=$6 WHERE id=$1 AND user_id=$2 AND NOT paid',
    [id, req.user.id, day, amount, rate, toBase(amount, rate)],
  );
  res.json({ ok: true });
});

// Undo "paid" on a fixed or variable item: back to not paid, on its due date in the month it is for.
router.put('/:id/unpay', async (req, res) => {
  const r = await pool.query(
    `UPDATE transactions t SET paid=FALSE,
       tx_date = LEAST((t.recurring_month || '-01')::date + (r.due_day - 1), ((t.recurring_month || '-01')::date + interval '1 month' - interval '1 day')::date)
     FROM recurring r
     WHERE t.id=$1 AND t.user_id=$2 AND t.paid AND r.id=t.recurring_id AND t.recurring_month IS NOT NULL`,
    [paramId(req), req.user.id],
  );
  if (!r.rowCount) throw fail('not_found', 404);
  res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
  const r = await pool.query('DELETE FROM transactions WHERE id=$1 AND user_id=$2', [paramId(req), req.user.id]);
  if (!r.rowCount) throw fail('not_found', 404);
  res.json({ ok: true });
});

module.exports = router;
