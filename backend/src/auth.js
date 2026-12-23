const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const pool = require('./db');
const { seedCategories } = require('./seed');
const { z, fail, parse, currency } = require('./validate');

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.startsWith('change_me')) throw new Error('Set JWT_SECRET in .env (openssl rand -hex 32)');

const LANGS = ['en', 'ms'];
const MODES = ['light', 'dark'];
const ACCENTS = ['blue', 'green', 'purple', 'orange', 'red'];

// Saved amounts and budgets are not converted, so the base currency is fixed once any exist.
const LOCKED = `(EXISTS(SELECT 1 FROM transactions WHERE user_id=users.id) OR EXISTS(SELECT 1 FROM recurring WHERE user_id=users.id)
  OR EXISTS(SELECT 1 FROM budgets WHERE user_id=users.id)) AS base_currency_locked`;
const loadUser = async (id) => (await pool.query(`SELECT *, ${LOCKED} FROM users WHERE id=$1`, [id])).rows[0];

const publicUser = (u) => ({
  id: u.id,
  username: u.username,
  is_admin: u.is_admin,
  base_currency: u.base_currency,
  base_currency_locked: !!u.base_currency_locked,
  language: u.language,
  theme_mode: u.theme_mode,
  theme_accent: u.theme_accent,
  avatar: u.avatar,
});

const sign = (u) => jwt.sign({ id: u.id, tv: u.token_version }, SECRET, { expiresIn: '30d', algorithm: 'HS256' });

// The account is checked on every request: a changed password, a new role or a deleted user works at once.
async function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  let claims;
  try {
    claims = jwt.verify(h.startsWith('Bearer ') ? h.slice(7) : '', SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'unauthorized' });
  }
  const u = (await pool.query('SELECT id, is_admin, base_currency, token_version FROM users WHERE id=$1', [claims.id])).rows[0];
  if (!u || u.token_version !== claims.tv) return res.status(401).json({ error: 'unauthorized' });
  req.user = { id: u.id, is_admin: u.is_admin, base_currency: u.base_currency.trim() };
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user.is_admin) return res.status(403).json({ error: 'forbidden' });
  next();
}

function credentials(body) {
  const username = String(body?.username || '')
    .trim()
    .toLowerCase();
  const password = String(body?.password || '');
  if (!/^[a-z0-9_.-]{3,30}$/.test(username)) throw fail('invalid_username');
  if (password.length < 6) throw fail('weak_password');
  return { username, password };
}
const hashPassword = (p) => bcrypt.hash(p, 10);

// Inserts a user with the default categories. `client` is inside a transaction.
async function createUser(client, { username, hash, admin, prefs = {} }) {
  const pick = (list, v) => (list.includes(v) ? v : list[0]);
  try {
    const { rows } = await client.query(
      `INSERT INTO users(username,password_hash,is_admin,language,theme_mode,theme_accent) VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
      [username, hash, admin, pick(LANGS, prefs.language), pick(MODES, prefs.theme_mode), pick(ACCENTS, prefs.theme_accent)],
    );
    await seedCategories(client, rows[0].id);
    return rows[0];
  } catch (e) {
    if (e.code === '23505') throw fail('username_taken', 409);
    throw e;
  }
}

const validAvatar = (a) =>
  a === '' || /^emoji:[^\s<>]{1,16}$/u.test(a) || (a.length <= 300000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(a));

const router = express.Router();
const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.AUTH_LIMIT || 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too_many_attempts' },
});

// Registration is only for the first account (the admin). The admin adds everyone else in Settings.
router.get('/setup', async (_req, res) => {
  res.json({ open: !(await pool.query('SELECT 1 FROM users LIMIT 1')).rowCount });
});

router.post('/register', limiter, async (req, res) => {
  const { username, password } = credentials(req.body);
  const hash = await hashPassword(password);
  const u = await pool.inTransaction(async (c) => {
    await c.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE'); // two first registrations at once: only one wins
    if ((await c.query('SELECT 1 FROM users LIMIT 1')).rowCount) throw fail('registration_closed', 403);
    return createUser(c, { username, hash, admin: true, prefs: req.body });
  });
  res.json({ token: sign(u), user: publicUser(u) });
});

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);
router.post('/login', limiter, async (req, res) => {
  const username = String(req.body?.username || '')
    .trim()
    .toLowerCase();
  const u = (await pool.query(`SELECT *, ${LOCKED} FROM users WHERE username=$1`, [username])).rows[0];
  // Always compare, so the answer takes as long for an unknown username.
  const ok = await bcrypt.compare(String(req.body?.password || ''), u?.password_hash || DUMMY_HASH);
  if (!u || !ok) return res.status(401).json({ error: 'invalid_credentials' });
  res.json({ token: sign(u), user: publicUser(u) });
});

router.get('/me', requireAuth, async (req, res) => res.json(publicUser(await loadUser(req.user.id))));

const Prefs = z.object({
  language: z.enum(LANGS).optional(),
  theme_mode: z.enum(MODES).optional(),
  theme_accent: z.enum(ACCENTS).optional(),
  base_currency: currency.optional(),
});
router.put('/me', requireAuth, async (req, res) => {
  const { avatar } = req.body;
  if (avatar !== undefined && !(typeof avatar === 'string' && validAvatar(avatar))) throw fail('bad_image');
  const p = parse(Prefs, req.body);
  if (p.base_currency && p.base_currency !== req.user.base_currency && (await loadUser(req.user.id)).base_currency_locked)
    throw fail('base_currency_locked', 409);
  await pool.query(
    `UPDATE users SET language=COALESCE($2,language), theme_mode=COALESCE($3,theme_mode), theme_accent=COALESCE($4,theme_accent),
       base_currency=COALESCE($5,base_currency), avatar=COALESCE($6,avatar) WHERE id=$1`,
    [req.user.id, p.language ?? null, p.theme_mode ?? null, p.theme_accent ?? null, p.base_currency ?? null, avatar ?? null],
  );
  res.json(publicUser(await loadUser(req.user.id)));
});

// Signs out every other device; this one gets a new token.
router.put('/password', limiter, requireAuth, async (req, res) => {
  const u = await loadUser(req.user.id);
  if (!(await bcrypt.compare(String(req.body.current || ''), u.password_hash))) throw fail('wrong_password');
  const next = String(req.body.next || '');
  if (next.length < 6) throw fail('weak_password');
  const { rows } = await pool.query('UPDATE users SET password_hash=$2, token_version=token_version+1 WHERE id=$1 RETURNING *', [
    u.id,
    await hashPassword(next),
  ]);
  res.json({ ok: true, token: sign(rows[0]) });
});

module.exports = { router, requireAuth, requireAdmin, credentials, hashPassword, createUser };
