const router = require('express').Router();
const pool = require('../db');
const v = require('../validate');
const { listSavings } = require('../savings');
const { z, fail, parse, paramId } = v;

const Saving = z.object({
  name: v.text(60).pipe(z.string().min(1)),
  icon: z.preprocess((x) => [...String(x || '🐷')].slice(0, 8).join(''), z.string()),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .catch('#0d9488'),
  target: v.empty(v.money),
  target_date: v.empty(v.date),
});
const taken = (e) => {
  throw e.code === '23505' ? fail('saving_exists', 409) : e;
};
const values = (s) => [s.name, s.icon, s.color, s.target ?? null, s.target_date ?? null];

router.get('/', async (req, res) => res.json(await listSavings(req.user.id)));

router.post('/', async (req, res) => {
  const s = parse(Saving, req.body);
  const { rows } = await pool
    .query('INSERT INTO savings(user_id,name,icon,color,target,target_date) VALUES($1,$2,$3,$4,$5,$6) RETURNING id', [req.user.id, ...values(s)])
    .catch(taken);
  res.json(rows[0]);
});

router.put('/:id', async (req, res) => {
  const id = paramId(req);
  const s = parse(Saving, req.body);
  const r = await pool
    .query('UPDATE savings SET name=$3,icon=$4,color=$5,target=$6,target_date=$7 WHERE id=$1 AND user_id=$2', [id, req.user.id, ...values(s)])
    .catch(taken);
  if (!r.rowCount) throw fail('not_found', 404);
  res.json({ ok: true });
});

// Close a finished saving (only when it is empty), or open it again.
router.put('/:id/closed', async (req, res) => {
  const id = paramId(req);
  const { closed } = parse(z.object({ closed: z.boolean() }), req.body);
  await pool.inTransaction(async (c) => {
    if (!(await c.query('SELECT 1 FROM savings WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, req.user.id])).rowCount) throw fail('not_found', 404);
    if (closed) {
      const left = await c.query(
        "SELECT SUM(CASE type WHEN 'saving' THEN amount_base ELSE -amount_base END) AS saved FROM transactions WHERE saving_id=$1",
        [id],
      );
      if (Number(left.rows[0].saved) > 0) throw fail('saving_not_empty', 409);
    }
    await c.query('UPDATE savings SET closed=$2 WHERE id=$1', [id, closed]);
  });
  res.json({ ok: true });
});

// A saving with money moves stays, so past months keep their totals. Close it instead.
router.delete('/:id', async (req, res) => {
  try {
    const r = await pool.query('DELETE FROM savings WHERE id=$1 AND user_id=$2', [paramId(req), req.user.id]);
    if (!r.rowCount) throw fail('not_found', 404);
  } catch (e) {
    throw e.code === '23503' ? fail('saving_in_use', 409) : e;
  }
  res.json({ ok: true });
});

module.exports = router;
