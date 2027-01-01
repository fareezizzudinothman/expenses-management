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
const ACCENTS = ['blue', 'green', 'purple', 'orange', 'red', 'custom'];
const COLOUR = /^(#[0-9a-f]{6})?$/;
// 42703 = no such column, 23514 = 'custom' not allowed yet: the database still needs 002_custom_theme.sql.
const themeError = (e) => (['42703', '23514'].includes(e.code) ? fail('theme_patch_needed', 409) : e);

// Saved amounts, budgets and saving targets are not converted, so the base currency is fixed once any exist.
const LOCKED = `(EXISTS(SELECT 1 FROM transactions WHERE user_id=users.id) OR EXISTS(SELECT 1 FROM recurring WHERE user_id=users.id)
  OR EXISTS(SELECT 1 FROM budgets WHERE user_id=users.id) OR EXISTS(SELECT 1 FROM savings WHERE user_id=users.id)) AS base_currency_locked`;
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
  custom_accent: u.custom_accent || '',
  custom_bg: u.custom_bg || '',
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
    if (rows[0].theme_accent === 'custom') {
      const colour = (v) => (COLOUR.test(v || '') ? v || '' : '');
      const saved = await client.query('UPDATE users SET custom_accent=$2, custom_bg=$3 WHERE id=$1 RETURNING *', [
        rows[0].id,
        colour(prefs.custom_accent),
        colour(prefs.custom_bg),
      ]);
      rows[0] = saved.rows[0];
    }
    await seedCategories(client, rows[0].id);
    return rows[0];
  } catch (e) {
    if (e.code === '23505') throw fail('username_taken', 409);
    throw themeError(e);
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

// Who can make an account on the login page (setting REGISTRATION):
//   open         everyone; the very first account is the admin (default)
//   after_admin  everyone, but only after the owner made the admin with src/cli/create-admin.js. For a public
//                server: otherwise a stranger could be first and become the admin.
//   closed       nobody; the admin adds people in Settings
const hasUsers = async (db) => (await db.query('SELECT 1 FROM users LIMIT 1')).rowCount > 0;
const mayRegister = (first) => {
  const mode = process.env.REGISTRATION || 'open';
  return mode === 'open' || (mode === 'after_admin' && !first);
};
router.get('/setup', async (_req, res) => {
  const first = !(await hasUsers(pool));
  res.json({ open: mayRegister(first), first });
});

// allowed(first) decides if the account may be made; first = there are no accounts yet, so this one is the admin.
async function createAccount(body, allowed) {
  const { username, password } = credentials(body);
  const hash = await hashPassword(password);
  return pool.inTransaction(async (c) => {
    await c.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE'); // two first registrations at once: only one is the admin
    const first = !(await hasUsers(c));
    if (!allowed(first)) throw fail('registration_closed', 403);
    return createUser(c, { username, hash, admin: first, prefs: body });
  });
}

// So nobody can fill the database with accounts. Mistakes, such as a name that is taken, do not count.
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.REGISTER_LIMIT || 10),
  skipFailedRequests: true,
  standardHeaders: false,
  legacyHeaders: false,
  message: { error: 'too_many_accounts' },
});

router.post('/register', limiter, registerLimiter, async (req, res) => {
  const u = await createAccount(req.body, mayRegister);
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
  custom_accent: z.string().regex(COLOUR).optional(),
  custom_bg: z.string().regex(COLOUR).optional(),
  base_currency: currency.optional(),
});
router.put('/me', requireAuth, async (req, res) => {
  const { avatar } = req.body;
  if (avatar !== undefined && !(typeof avatar === 'string' && validAvatar(avatar))) throw fail('bad_image');
  const p = parse(Prefs, req.body);
  if (p.base_currency && p.base_currency !== req.user.base_currency && (await loadUser(req.user.id)).base_currency_locked)
    throw fail('base_currency_locked', 409);
  // Only the columns that were sent: the app also works before 002_custom_theme.sql has been run.
  const changes = Object.entries({ ...p, avatar }).filter(([, v]) => v !== undefined);
  if (changes.length) {
    const set = changes.map(([column], i) => `${column}=$${i + 2}`).join(', '); // names come from Prefs, never from the request
    try {
      await pool.query(`UPDATE users SET ${set} WHERE id=$1`, [req.user.id, ...changes.map(([, v]) => v)]);
    } catch (e) {
      throw themeError(e);
    }
  }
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

module.exports = { router, requireAuth, requireAdmin, credentials, hashPassword, createUser, createAccount };
