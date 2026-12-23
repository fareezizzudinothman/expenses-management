const router = require('express').Router();
const pool = require('../db');
const { generateOne } = require('../recurring');
const { getRate, toBase } = require('../rates');
const { today, thisMonth, addMonth, dueDate } = require('../dates');
const v = require('../validate');
const { z, fail, parse, paramId } = v;

const Item = z.object({
  name: v.text(80).pipe(z.string().min(1)),
  category_id: v.id,
  amount: z.any().optional(),
  currency: v.currency,
  payment_method: v.method('transfer'),
  due_day: z.coerce.number().int().min(1).max(31),
  variable: z
    .any()
    .optional()
    .transform((x) => x === true),
  total_payments: z.any().optional(),
  paid_before: z.any().optional(),
  start: z.enum(['this', 'next']).catch('this'),
});
const Plan = z.object({ total: z.coerce.number().int().min(1).max(600), before: z.coerce.number().int().min(0) }).refine((p) => p.before < p.total);

async function clean(userId, body) {
  const b = parse(Item, body);
  const amount = b.variable ? 0 : parse(v.money, b.amount); // variable: the amount is typed when paying
  const cat = (await pool.query('SELECT type FROM categories WHERE id=$1 AND user_id=$2', [b.category_id, userId])).rows[0];
  if (!cat || (b.variable && cat.type !== 'expense')) throw fail('invalid_input');
  const plan =
    b.total_payments && !b.variable
      ? parse(Plan, { total: b.total_payments, before: b.paid_before || 0 }, 'bad_installment')
      : { total: null, before: 0 };
  return { ...b, ...plan, amount, type: cat.type };
}

router.get('/', async (req, res) => {
  // needs_rate: this month's entry is missing, which only happens when no exchange rate could be fetched.
  const { rows } = await pool.query(
    `SELECT r.*, r.amount::float AS amount, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
       r.paid_before + s.paid AS paid_count, s.last_paid,
       (r.active AND r.last_month < $2 AND (r.total_payments IS NULL OR r.paid_before + s.made < r.total_payments)) AS needs_rate
     FROM recurring r JOIN categories c ON c.id=r.category_id
     CROSS JOIN LATERAL (SELECT COALESCE(SUM(t.covers),0)::int AS made, COALESCE(SUM(t.covers) FILTER (WHERE t.paid),0)::int AS paid,
       MAX(t.tx_date) FILTER (WHERE t.paid) AS last_paid FROM transactions t WHERE t.recurring_id=r.id) s
     WHERE r.user_id=$1 ORDER BY r.active DESC, r.due_day, r.name`,
    [req.user.id, thisMonth()],
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const c = await clean(req.user.id, req.body);
  const last = c.start === 'next' ? thisMonth() : addMonth(thisMonth(), -1);
  const { rows } = await pool.query(
    `INSERT INTO recurring(user_id,category_id,name,type,amount,currency,payment_method,due_day,total_payments,paid_before,last_month,variable)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [req.user.id, c.category_id, c.name, c.type, c.amount, c.currency, c.payment_method, c.due_day, c.total, c.before, last, c.variable],
  );
  await generateOne(rows[0].id).catch((e) => console.error('fixed item', rows[0].id, e.message)); // the timer retries
  res.json(rows[0]);
});

// New values apply to this month's unpaid entry and later months. Paid and older entries keep theirs.
router.put('/:id', async (req, res) => {
  const id = paramId(req);
  const c = await clean(req.user.id, req.body);
  const now = thisMonth();
  const date = dueDate(now, c.due_day);
  const rate = await getRate(c.currency, req.user.base_currency, date);
  await pool.inTransaction(async (db) => {
    const own = await db.query('SELECT 1 FROM recurring WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, req.user.id]);
    if (!own.rowCount) throw fail('not_found', 404);
    const made = (await db.query('SELECT COALESCE(SUM(covers),0)::int AS n FROM transactions WHERE recurring_id=$1', [id])).rows[0].n;
    if (c.total && c.before + made > c.total) throw fail('bad_installment');
    await db.query(
      `UPDATE recurring SET category_id=$2,name=$3,type=$4,amount=$5,currency=$6,payment_method=$7,due_day=$8,total_payments=$9,paid_before=$10,variable=$11 WHERE id=$1`,
      [id, c.category_id, c.name, c.type, c.amount, c.currency, c.payment_method, c.due_day, c.total, c.before, c.variable],
    );
    // A variable item keeps any amount already typed into this month's entry.
    await db.query(
      `UPDATE transactions SET category_id=$3,note=$4,type=$5,amount=CASE WHEN $12 THEN amount ELSE $6 END,currency=$7,payment_method=$8,tx_date=$9,rate_to_base=$10,
         amount_base=CASE WHEN $12 THEN round(amount*$10::numeric, 2) ELSE $11 END, kind=$13
       WHERE recurring_id=$1 AND recurring_month=$2 AND NOT paid`,
      [
        id,
        now,
        c.category_id,
        c.name,
        c.type,
        c.amount,
        c.currency,
        c.payment_method,
        date,
        rate,
        toBase(c.amount, rate),
        c.variable,
        c.variable ? 'variable' : 'fixed',
      ],
    );
  });
  res.json({ ok: true });
});

// Pays off everything that is left in one transaction. It replaces entries that were not paid yet.
// last_month goes back to before those entries, so deleting the settlement brings them back.
router.post('/:id/settle', async (req, res) => {
  const id = paramId(req);
  const amount = parse(v.money, req.body.amount);
  const item = (await pool.query('SELECT currency FROM recurring WHERE id=$1 AND user_id=$2 AND total_payments IS NOT NULL', [id, req.user.id]))
    .rows[0];
  if (!item) throw fail('not_found', 404);
  const day = today();
  const rate = await getRate(item.currency, req.user.base_currency, day);
  await pool.inTransaction(async (db) => {
    const r = (await db.query('SELECT * FROM recurring WHERE id=$1 AND currency=$2 AND total_payments IS NOT NULL FOR UPDATE', [id, item.currency]))
      .rows[0];
    if (!r) throw fail('not_found', 404);
    const removed = await db.query('DELETE FROM transactions WHERE recurring_id=$1 AND NOT paid RETURNING recurring_month', [id]);
    const done = (await db.query('SELECT COALESCE(SUM(covers),0)::int AS n FROM transactions WHERE recurring_id=$1', [id])).rows[0].n;
    const left = r.total_payments - r.paid_before - done;
    if (left < 1) throw fail('already_settled', 409);
    await db.query(
      `INSERT INTO transactions(user_id,type,category_id,amount,currency,rate_to_base,amount_base,tx_date,note,payment_method,paid,recurring_id,covers,kind)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,TRUE,$11,$12,'fixed')`,
      [r.user_id, r.type, r.category_id, amount, r.currency, rate, toBase(amount, rate), day, r.name, r.payment_method, id, left],
    );
    const oldest = removed.rows
      .map((x) => x.recurring_month)
      .filter(Boolean)
      .sort()[0];
    if (oldest) await db.query('UPDATE recurring SET last_month=$2 WHERE id=$1', [id, addMonth(oldest, -1)]);
  });
  res.json({ ok: true });
});

// Resuming starts from the current month; months that passed while paused are not filled in.
router.put('/:id/active', async (req, res) => {
  const id = paramId(req);
  const { active } = parse(z.object({ active: z.boolean() }), req.body);
  const r = await pool.query(
    `UPDATE recurring SET active=$3, last_month = CASE WHEN $3 AND NOT active THEN GREATEST(last_month, $4) ELSE last_month END
     WHERE id=$1 AND user_id=$2`,
    [id, req.user.id, active, addMonth(thisMonth(), -1)],
  );
  if (!r.rowCount) throw fail('not_found', 404);
  if (active) await generateOne(id).catch((e) => console.error('fixed item', id, e.message));
  res.json({ ok: true });
});

// Paid history stays in Transactions; entries that were never paid go away with the item.
router.delete('/:id', async (req, res) => {
  const p = [paramId(req), req.user.id];
  await pool.inTransaction(async (db) => {
    await db.query('DELETE FROM transactions WHERE recurring_id=$1 AND user_id=$2 AND NOT paid', p);
    if (!(await db.query('DELETE FROM recurring WHERE id=$1 AND user_id=$2', p)).rowCount) throw fail('not_found', 404);
  });
  res.json({ ok: true });
});

module.exports = router;
