// Admin only: add people, reset a password, remove an account.
const router = require('express').Router();
const pool = require('../db');
const { credentials, hashPassword, createUser } = require('../auth');
const { fail, paramId } = require('../validate');

router.get('/', async (_req, res) => {
  res.json((await pool.query('SELECT id, username, is_admin, created_at FROM users ORDER BY id')).rows);
});

router.post('/', async (req, res) => {
  const { username, password } = credentials(req.body);
  const hash = await hashPassword(password);
  const u = await pool.inTransaction((c) => createUser(c, { username, hash, admin: false, prefs: req.body }));
  res.status(201).json({ id: u.id, username: u.username, is_admin: u.is_admin, created_at: u.created_at });
});

router.put('/:id/password', async (req, res) => {
  const id = paramId(req);
  if (id === req.user.id) throw fail('own_account'); // own password: Profile, with the current one
  const password = String(req.body.password || '');
  if (password.length < 6) throw fail('weak_password');
  const r = await pool.query('UPDATE users SET password_hash=$2, token_version=token_version+1 WHERE id=$1', [id, await hashPassword(password)]);
  if (!r.rowCount) throw fail('not_found', 404);
  res.json({ ok: true });
});

router.delete('/:id', async (req, res) => {
  const id = paramId(req);
  if (id === req.user.id) throw fail('own_account');
  const r = await pool.query('DELETE FROM users WHERE id=$1', [id]);
  if (!r.rowCount) throw fail('not_found', 404);
  res.json({ ok: true });
});

module.exports = router;
