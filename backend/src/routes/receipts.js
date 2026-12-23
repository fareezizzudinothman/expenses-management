const router = require('express').Router();
const pool = require('../db');
const { scan } = require('../receipts');
const { paramId } = require('../validate');

const MAX_LOOSE = 20; // photos not saved with a transaction yet, per user

// Accepts the JPEG the browser made (already shrunk). Saved unattached until a transaction is saved with it.
// scan: read it. with: earlier photos of the same long receipt (ids, in order), read together with this one.
router.post('/', async (req, res) => {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(String(req.body.image || ''));
  const buffer = m && Buffer.from(m[1], 'base64');
  if (!buffer || buffer.length > 4 * 1024 * 1024 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return res.status(400).json({ error: 'bad_image' });
  const { rows } = await pool.query('INSERT INTO receipts(user_id, data) VALUES($1,$2) RETURNING id', [req.user.id, buffer]);
  // Keep only the newest unsaved photos of this user, so abandoned scans cannot fill the database.
  await pool.query(
    'DELETE FROM receipts WHERE id IN (SELECT id FROM receipts WHERE user_id=$1 AND transaction_id IS NULL ORDER BY id DESC OFFSET $2)',
    [req.user.id, MAX_LOOSE],
  );
  let result = {};
  if (req.body.scan) {
    const ids = (Array.isArray(req.body.with) ? req.body.with : [])
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0 && n < 2 ** 31)
      .slice(0, 4);
    const earlier = ids.length
      ? (await pool.query('SELECT id, data FROM receipts WHERE user_id=$1 AND id = ANY($2::int[])', [req.user.id, ids])).rows
      : [];
    const pages = [...ids.map((id) => earlier.find((r) => r.id === id)?.data).filter(Boolean), buffer];
    try {
      result = await scan(req.user.id, pages);
    } catch (e) {
      console.error('receipt scan:', e.message);
      result = { scan_failed: true };
    }
  }
  res.json({ id: rows[0].id, ...result });
});

router.get('/:id', async (req, res) => {
  const { rows } = await pool.query('SELECT mime, data FROM receipts WHERE id=$1 AND user_id=$2', [paramId(req), req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'not_found' });
  res.set({ 'Content-Type': rows[0].mime, 'Cache-Control': 'private, max-age=86400' }).send(rows[0].data);
});

module.exports = router;
