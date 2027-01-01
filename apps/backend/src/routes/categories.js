const router = require('express').Router();
const pool = require('../db');
const { z, fail, parse, paramId, text } = require('../validate');

const Category = z.object({
  name: text(60).pipe(z.string().min(1)),
  type: z.enum(['expense', 'income']),
  icon: z.preprocess((v) => [...String(v || '📦')].slice(0, 8).join(''), z.string()),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .catch('#6b7280'),
});
const taken = (e) => {
  throw e.code === '23505' ? fail('category_exists', 409) : e;
};

router.get('/', async (req, res) => {
  res.json((await pool.query('SELECT * FROM categories WHERE user_id=$1 ORDER BY type, name', [req.user.id])).rows);
});

router.post('/', async (req, res) => {
  const c = parse(Category, req.body);
  const { rows } = await pool
    .query('INSERT INTO categories(user_id,name,type,icon,color) VALUES($1,$2,$3,$4,$5) RETURNING *', [req.user.id, c.name, c.type, c.icon, c.color])
    .catch(taken);
  res.json(rows[0]);
});

router.put('/:id', async (req, res) => {
  const id = paramId(req);
  const c = parse(Category, req.body);
  const row = await pool
    .inTransaction(async (db) => {
      const old = (await db.query('SELECT type FROM categories WHERE id=$1 AND user_id=$2 FOR UPDATE', [id, req.user.id])).rows[0];
      if (!old) throw fail('not_found', 404);
      // Rows keep the type they were saved with, so it cannot change once the category is used.
      if (old.type !== c.type) {
        const used = await db.query(
          `SELECT 1 FROM transactions WHERE category_id=$1 UNION ALL SELECT 1 FROM recurring WHERE category_id=$1
           UNION ALL SELECT 1 FROM budgets WHERE category_id=$1 LIMIT 1`,
          [id],
        );
        if (used.rowCount) throw fail('in_use', 409);
      }
      return (await db.query('UPDATE categories SET name=$2,type=$3,icon=$4,color=$5 WHERE id=$1 RETURNING *', [id, c.name, c.type, c.icon, c.color]))
        .rows[0];
    })
    .catch(taken);
  res.json(row);
});

router.delete('/:id', async (req, res) => {
  const id = paramId(req);
  try {
    const r = await pool.query('DELETE FROM categories WHERE id=$1 AND user_id=$2', [id, req.user.id]);
    if (!r.rowCount) throw fail('not_found', 404);
  } catch (e) {
    throw e.code === '23503' ? fail('in_use', 409) : e;
  }
  res.json({ ok: true });
});

module.exports = router;
