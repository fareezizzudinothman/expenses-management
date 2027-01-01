// Rules for savings, shared by the routes. Money goes in with a 'saving' transaction and out with a 'withdraw' one.
const pool = require('./db');
const { fail } = require('./validate');

const MOVES = ['saving', 'withdraw'];
const NET = `COALESCE(SUM(CASE t.type WHEN 'saving' THEN t.amount_base ELSE -t.amount_base END),0)`;

// Every saving with what is in it now. `entries` = 0 means it can be deleted.
const listSavings = async (userId) =>
  (
    await pool.query(
      `SELECT s.id, s.name, s.icon, s.color, s.target::float AS target, s.target_date, s.closed, ${NET}::float AS saved, COUNT(t.id)::int AS entries
       FROM savings s LEFT JOIN transactions t ON t.saving_id=s.id
       WHERE s.user_id=$1 GROUP BY s.id ORDER BY s.closed, s.target_date NULLS LAST, s.name`,
      [userId],
    )
  ).rows;

// Runs `change` with the savings locked, then checks that none has less than nothing in it.
// Closed savings do not change: open them again first.
async function guardSavings(client, userId, ids, change) {
  ids = [...new Set(ids.filter(Boolean))].sort((a, b) => a - b);
  if (!ids.length) return change();
  const own = await client.query('SELECT id, closed FROM savings WHERE user_id=$1 AND id = ANY($2::int[]) ORDER BY id FOR UPDATE', [userId, ids]);
  if (own.rowCount !== ids.length) throw fail('invalid_input');
  if (own.rows.some((s) => s.closed)) throw fail('saving_closed', 409);
  const out = await change();
  const short = await client.query(`SELECT 1 FROM transactions t WHERE t.saving_id = ANY($1::int[]) GROUP BY t.saving_id HAVING ${NET} < 0`, [ids]);
  if (short.rowCount) throw fail('saving_short', 409);
  return out;
}

module.exports = { MOVES, listSavings, guardSavings };
