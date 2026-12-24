const router = require('express').Router();
const pool = require('../db');
const { thisMonth } = require('../dates');
const v = require('../validate');
const { z, fail, parse, paramId } = v;

// Monthly budget per expense category, with spent amount for the given month (base currency).
router.get('/', async (req, res) => {
  const { month = thisMonth() } = parse(z.object({ month: v.empty(v.month) }), req.query);
  const { rows } = await pool.query(
    `SELECT b.id, b.category_id, b.amount::float AS amount, c.name, c.icon, c.color,
       COALESCE((SELECT SUM(t.amount_base) FROM transactions t WHERE t.user_id=b.user_id AND t.category_id=b.category_id
         AND t.paid AND t.type='expense' AND t.tx_date >= $2::date AND t.tx_date < $2::date + interval '1 month'),0)::float AS spent
     FROM budgets b JOIN categories c ON c.id=b.category_id WHERE b.user_id=$1 ORDER BY c.name`,
    [req.user.id, `${month}-01`],
  );
  res.json(rows);
});

router.put('/', async (req, res) => {
  const b = parse(z.object({ category_id: v.id, amount: v.money }), req.body);
  const r = await pool.query(
    `INSERT INTO budgets(user_id,category_id,amount) SELECT $1, id, $3 FROM categories WHERE id=$2 AND user_id=$1 AND type='expense'
     ON CONFLICT (user_id,category_id) DO UPDATE SET amount=EXCLUDED.amount`,
    [req.user.id, b.category_id, b.amount],
  );
  if (!r.rowCount) throw fail('invalid_input');
  res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
  const r = await pool.query('DELETE FROM budgets WHERE id=$1 AND user_id=$2', [paramId(req), req.user.id]);
  if (!r.rowCount) throw fail('not_found', 404);
  res.json({ ok: true });
});

module.exports = router;
