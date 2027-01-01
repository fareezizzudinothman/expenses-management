// API tests. They need an EMPTY throwaway database (see test.sh): every table is wiped at the start.
process.env.JWT_SECRET ||= 'test-secret-test-secret-test-secret';
process.env.AUTH_LIMIT = '1000';
process.env.REGISTER_LIMIT = '1000';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
process.env.MIGRATION_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-'));

const pool = require('../src/db');
const app = require('../src/app');
const { generateAll } = require('../src/recurring');
const { PATCHES } = require('../src/routes/health');
const { problems } = require('../src/config');
const { today, thisMonth, addMonth, dueDate } = require('../src/dates');

// The exchange rate service is replaced by a fake one; everything else goes over the real network stack.
const realFetch = globalThis.fetch;
const RATES = { USD: 4, SGD: 3, SAR: 1.1 };
let ratesDown = false;
const rateDates = [];
globalThis.fetch = async (url, opts) => {
  if (!String(url).includes('frankfurter')) return realFetch(url, opts);
  const q = new URL(url).searchParams;
  rateDates.push(q.get('date'));
  const rate = RATES[q.get('base')];
  if (ratesDown || !rate) return new Response('{"message":"not found"}', { status: 404 });
  return Response.json([{ date: q.get('date'), base: q.get('base'), quote: q.get('quotes'), rate }]);
};

let server;
let url;
let admin;
let ali;
let siti;

function client(token) {
  const call = async (method, p, body, headers = {}) => {
    const r = await realFetch(url + p, {
      method,
      headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await r.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      /* CSV or SQL */
    }
    return { status: r.status, data, headers: r.headers };
  };
  const ok = (m) => async (p, b, h) => {
    const r = await call(m, p, b, h);
    assert.ok(r.status < 300, `${m} ${p} -> ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
    return r.data;
  };
  return { call, get: ok('GET'), post: ok('POST'), put: ok('PUT'), del: ok('DELETE') };
}
async function fails(promise, status, error) {
  const r = await promise;
  assert.deepEqual([r.status, r.data.error], [status, error]);
}
const cat = async (u, name) => (await u.get('/categories')).find((c) => c.name === name).id;
const list = (u, q = '') => u.get(`/transactions?month=${thisMonth()}${q}`);
const tx = (o) => ({ amount: 10, currency: 'MYR', tx_date: today(), note: 'test (dummy)', payment_method: 'cash', ...o });

before(async () => {
  assert.match(process.env.POSTGRES_DB, /test/, 'refusing to run: POSTGRES_DB must contain "test"');
  await pool.query('DELETE FROM users'); // everything else goes with them; the app user may not TRUNCATE
  await new Promise((go) => (server = app.listen(0, go)));
  url = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await pool.end();
});

test('health and unknown routes', async () => {
  const c = client();
  assert.deepEqual(await c.get('/health/live'), { status: 'ok' });
  assert.deepEqual(await c.get('/health/ready'), { status: 'ok' });
  await fails(c.call('GET', '/nope'), 404, 'not_found');
});

test('ready needs every SQL change and a folder for backups', async () => {
  // test.sh gives the folder database/script, so a forgotten entry in PATCHES is found here
  const files = fs.readdirSync(process.env.SQL_DIR).filter((f) => /^\d.*\.sql$/.test(f) && !f.endsWith('.rollback.sql'));
  assert.deepEqual(
    PATCHES,
    files.map((f) => f.replace('.sql', '')),
  );
  const c = client();
  const notReady = async () => assert.deepEqual((await c.call('GET', '/health/ready')).data, { status: 'not_ready' });
  PATCHES.push('999_missing');
  await notReady();
  PATCHES.pop();
  const dir = process.env.MIGRATION_DIR;
  process.env.MIGRATION_DIR = '/nowhere';
  await notReady();
  process.env.MIGRATION_DIR = dir;
  await c.get('/health/ready');
});

test('wrong settings are named, without their values', () => {
  const good = { POSTGRES_USER: 'a', POSTGRES_PASSWORD: 'b', POSTGRES_DB: 'c', JWT_SECRET: 'd' };
  assert.deepEqual(problems(good), []);
  const bad = problems({ ...good, POSTGRES_USER: '', JWT_SECRET: 'change_me_x', POSTGRES_PORT: 'abc', APP_TZ: 'Mars/Base', REGISTRATION: 'no' });
  assert.deepEqual(
    bad.map((p) => p.split(':')[0]),
    ['POSTGRES_USER', 'JWT_SECRET', 'POSTGRES_PORT', 'REGISTRATION', 'APP_TZ'],
  );
  assert.ok(!bad.join().includes('change_me_x'));
});

test('pages: security headers, caching, and React addresses', async () => {
  const get = (p) => realFetch(url.replace('/api', '') + p);
  const home = await get('/');
  const html = await home.text();
  assert.match(html, /<div id="root">/);
  assert.match(home.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(await (await get('/transactions')).text(), html);
  assert.equal((await get('/sw.js')).headers.get('cache-control'), 'no-cache');
  assert.match((await get(/\/assets\/[^"]+\.js/.exec(html)[0])).headers.get('cache-control'), /max-age=31536000, immutable/);
  assert.equal((await get('/assets/missing.js')).status, 404);
});

test('before there is an admin, a public server lets nobody register', async () => {
  const c = client();
  for (const mode of ['after_admin', 'closed']) {
    process.env.REGISTRATION = mode;
    assert.deepEqual(await c.get('/auth/setup'), { open: false, first: true });
    await fails(c.call('POST', '/auth/register', { username: 'zz_stranger', password: 'secret1' }), 403, 'registration_closed');
  }
  delete process.env.REGISTRATION;
});

test('everyone can register; only the very first account is the admin', async () => {
  const c = client();
  assert.deepEqual(await c.get('/auth/setup'), { open: true, first: true });
  await fails(c.call('POST', '/auth/register', { username: 'a', password: 'secret1' }), 400, 'invalid_username');
  await fails(c.call('POST', '/auth/register', { username: 'zz_admin', password: '123' }), 400, 'weak_password');
  const all = await Promise.all(
    [1, 2, 3, 4, 5].map((n) =>
      c.post('/auth/register', { username: `ZZ_person${n}`, password: 'secret1', language: 'ms', theme_accent: 'red', is_admin: true }),
    ),
  );
  const admins = all.filter((r) => r.user.is_admin);
  assert.equal(admins.length, 1);
  assert.equal(admins[0].user.language, 'ms');
  assert.match(admins[0].user.username, /^zz_person/);
  admin = client(admins[0].token);
  assert.equal((await admin.get('/categories')).length, 10);

  const other = client(all.find((r) => !r.user.is_admin).token);
  assert.equal((await other.get('/categories')).length, 10);
  for (const p of ['/users', '/backup']) await fails(other.call('GET', p), 403, 'forbidden');
  await fails(c.call('POST', '/auth/register', { username: 'zz_person1', password: 'secret1' }), 409, 'username_taken');

  process.env.REGISTRATION = 'after_admin';
  assert.deepEqual(await c.get('/auth/setup'), { open: true, first: false });
  assert.equal((await c.post('/auth/register', { username: 'zz_later', password: 'secret1' })).user.is_admin, false);
  process.env.REGISTRATION = 'closed';
  assert.deepEqual(await c.get('/auth/setup'), { open: false, first: false });
  await fails(c.call('POST', '/auth/register', { username: 'zz_late', password: 'secret1' }), 403, 'registration_closed');
  delete process.env.REGISTRATION;

  // the other tests count accounts, so only the admin stays
  for (const u of await admin.get('/users')) if (!u.is_admin) await admin.del(`/users/${u.id}`);
});

test('admin adds users; others cannot', async () => {
  for (const username of ['zz_ali', 'zz_siti']) await admin.post('/users', { username, password: 'secret1' });
  await fails(admin.call('POST', '/users', { username: 'zz_ali', password: 'secret1' }), 409, 'username_taken');
  const login = async (u, p) => (await client().post('/auth/login', { username: u, password: p })).token;
  ali = client(await login('zz_ali', 'secret1'));
  siti = client(await login('ZZ_Siti', 'secret1'));
  for (const p of ['/users', '/backup']) await fails(ali.call('GET', p), 403, 'forbidden');
  await fails(ali.call('PUT', '/settings', { receipt_reader: 'claude' }), 403, 'forbidden');
  await fails(client().call('POST', '/auth/login', { username: 'zz_ali', password: 'wrong' }), 401, 'invalid_credentials');
  await fails(client().call('GET', '/transactions'), 401, 'unauthorized');
  await fails(client('rubbish').call('GET', '/transactions'), 401, 'unauthorized');
});

test('a token in the URL is not accepted', async () => {
  const { token } = await client().post('/auth/login', { username: 'zz_ali', password: 'secret1' });
  await fails(client().call('GET', `/auth/me?token=${token}`), 401, 'unauthorized');
});

test('password change signs out other devices; deleting a user signs them out', async () => {
  const c = client();
  await admin.post('/users', { username: 'zz_temp', password: 'secret1' });
  const one = await c.post('/auth/login', { username: 'zz_temp', password: 'secret1' });
  const two = await c.post('/auth/login', { username: 'zz_temp', password: 'secret1' });
  await fails(client(one.token).call('PUT', '/auth/password', { current: 'bad', next: 'secret2' }), 400, 'wrong_password');
  await fails(client(one.token).call('PUT', '/auth/password', { current: 'secret1', next: '1' }), 400, 'weak_password');
  const r = await client(one.token).put('/auth/password', { current: 'secret1', next: 'secret2' });
  await fails(client(two.token).call('GET', '/auth/me'), 401, 'unauthorized');
  const temp = client(r.token);
  const id = (await temp.get('/auth/me')).id;
  await temp.post('/transactions', tx({ category_id: await cat(temp, 'Food') }));
  await admin.put(`/users/${id}/password`, { password: 'secret3' });
  await fails(temp.call('GET', '/auth/me'), 401, 'unauthorized');
  const again = await c.post('/auth/login', { username: 'zz_temp', password: 'secret3' });
  await admin.del(`/users/${id}`);
  await fails(client(again.token).call('GET', '/auth/me'), 401, 'unauthorized');
  await fails(admin.call('DELETE', `/users/${(await admin.get('/auth/me')).id}`), 400, 'own_account');
});

test('preferences and avatar', async () => {
  const u = await ali.put('/auth/me', { language: 'ms', theme_mode: 'dark', theme_accent: 'green', avatar: 'emoji:🐱' });
  assert.deepEqual([u.language, u.theme_mode, u.theme_accent, u.avatar], ['ms', 'dark', 'green', 'emoji:🐱']);
  await fails(ali.call('PUT', '/auth/me', { avatar: 'javascript:alert(1)' }), 400, 'bad_image');
  await fails(ali.call('PUT', '/auth/me', { language: 'fr' }), 400, 'invalid_input');
});

test('custom theme: saved with its colours, other preferences leave it alone', async () => {
  let u = await ali.put('/auth/me', { theme_accent: 'custom', custom_accent: '#ff8800', custom_bg: '#d0f0e0' });
  assert.deepEqual([u.theme_accent, u.custom_accent, u.custom_bg], ['custom', '#ff8800', '#d0f0e0']);
  u = await ali.put('/auth/me', { theme_mode: 'light' });
  assert.deepEqual([u.theme_accent, u.custom_accent, u.theme_mode], ['custom', '#ff8800', 'light']);
  u = await ali.put('/auth/me', { theme_accent: 'red', custom_bg: '' });
  assert.deepEqual([u.theme_accent, u.custom_accent, u.custom_bg], ['red', '#ff8800', '']);
  for (const bad of ['red', '#fff', '#ff8800;color:red', 5]) await fails(ali.call('PUT', '/auth/me', { custom_accent: bad }), 400, 'invalid_input');
  assert.equal((await siti.get('/auth/me')).custom_accent, '');
  await ali.put('/auth/me', {});
});

test('bad input is a 400, never a 500', async () => {
  const food = await cat(ali, 'Food');
  const bad = [
    ['GET', '/transactions?category_id=abc'],
    ['GET', '/transactions?month=2026-13'],
    ['GET', '/dashboard?month=x'],
    ['GET', '/budgets?month=2026-00'],
    ['GET', '/receipts/abc'],
    ['DELETE', '/transactions/abc'],
    ['DELETE', '/categories/99999999999999'],
    ['PUT', '/transactions/1e9999/pay', {}],
    ['POST', '/transactions', tx({ category_id: food, amount: -5 })],
    ['POST', '/transactions', tx({ category_id: food, amount: 0 })],
    ['POST', '/transactions', tx({ category_id: food, amount: 1e15 })],
    ['POST', '/transactions', tx({ category_id: food, amount: 'abc' })],
    ['POST', '/transactions', tx({ category_id: food, tx_date: '2026-02-31' })],
    ['POST', '/transactions', tx({ category_id: food, currency: 'RINGGIT' })],
    ['POST', '/transactions', tx({ category_id: 999999 })],
    ['POST', '/budgets'],
    ['PUT', '/budgets', { category_id: food, amount: 0 }],
    ['POST', '/recurring', { name: '' }],
    ['POST', '/categories', { name: ' ', type: 'expense' }],
  ].filter(([m, p]) => !(m === 'POST' && p === '/budgets'));
  for (const [m, p, b] of bad) {
    const r = await ali.call(m, p, b);
    assert.deepEqual([r.status, r.data.error], [400, 'invalid_input'], `${m} ${p} ${JSON.stringify(b)}`);
  }
  await fails(ali.call('POST', '/categories', '{bad json'), 400, 'invalid_input');
  await fails(ali.call('POST', '/categories', JSON.stringify({ name: 'x'.repeat(11 * 1024 * 1024) })), 413, 'too_large');
});

test('categories: add, rename, duplicate, type lock, delete', async () => {
  const c = await ali.post('/categories', { name: 'Pets', type: 'expense', icon: '🐶', color: '#112233' });
  assert.equal((await ali.put(`/categories/${c.id}`, { ...c, name: 'Pet', type: 'income' })).type, 'income'); // unused: allowed
  await ali.put(`/categories/${c.id}`, { ...c, name: 'Pet' });
  await fails(ali.call('POST', '/categories', { name: 'Pet', type: 'expense' }), 409, 'category_exists');
  const { id } = await ali.post('/transactions', tx({ category_id: c.id }));
  await fails(ali.call('PUT', `/categories/${c.id}`, { ...c, type: 'income' }), 409, 'in_use');
  await fails(ali.call('DELETE', `/categories/${c.id}`), 409, 'in_use');
  await ali.del(`/transactions/${id}`);
  await ali.del(`/categories/${c.id}`);
});

test('transactions: money, currency, filters, edit, delete', async () => {
  const food = await cat(ali, 'Food');
  const a = await ali.post('/transactions', tx({ category_id: food, amount: '12.345', note: '100% off_er' }));
  const b = await ali.post('/transactions', tx({ category_id: food, amount: 10.5, currency: 'USD', note: 'usd (dummy)' }));
  const c = await ali.post('/transactions', tx({ category_id: food, amount: 10, currency: 'USD', rate: 4.123456, note: 'own rate' }));
  const by = Object.fromEntries((await list(ali)).map((r) => [r.id, r]));
  assert.equal(by[a.id].amount, '12.35');
  assert.equal(by[b.id].amount_base, '42.00');
  assert.equal(by[c.id].amount_base, '41.23');
  assert.deepEqual(
    (await list(ali, '&q=100%25')).map((r) => r.id),
    [a.id],
  ); // % and _ are plain text
  assert.equal((await list(ali, '&type=income')).length, 0);
  assert.equal((await list(ali, `&category_id=${food}`)).length, 3);
  await fails(ali.call('POST', '/transactions', tx({ category_id: food, currency: 'VND' })), 502, 'rate_unavailable');
  await ali.post('/transactions', tx({ category_id: food, currency: 'SGD', tx_date: '2099-01-01', note: 'future' }));
  assert.equal(rateDates.at(-1), today()); // no future rates
  await ali.put(`/transactions/${a.id}`, tx({ category_id: await cat(ali, 'Bonus'), amount: 7 }));
  assert.equal((await list(ali, '&type=income'))[0].amount, '7.00');
  // someone else cannot see or touch it
  assert.equal((await list(siti)).length, 0);
  await fails(siti.call('PUT', `/transactions/${a.id}`, tx({ category_id: await cat(siti, 'Food') })), 404, 'not_found');
  await fails(siti.call('DELETE', `/transactions/${a.id}`), 404, 'not_found');
  await fails(siti.call('POST', '/transactions', tx({ category_id: food })), 400, 'invalid_input');
  for (const r of await ali.get('/transactions')) await ali.del(`/transactions/${r.id}`);
});

test('base currency locks after the first data', async () => {
  assert.equal((await siti.put('/auth/me', { base_currency: 'sgd' })).base_currency, 'SGD');
  await siti.put('/auth/me', { base_currency: 'MYR' });
  const { id } = await siti.post('/transactions', tx({ category_id: await cat(siti, 'Food') }));
  assert.equal((await siti.get('/auth/me')).base_currency_locked, true);
  await fails(siti.call('PUT', '/auth/me', { base_currency: 'USD' }), 409, 'base_currency_locked');
  await siti.put('/auth/me', { base_currency: 'MYR' }); // the same value is fine
  await siti.del(`/transactions/${id}`);
  await siti.put('/budgets', { category_id: await cat(siti, 'Food'), amount: 5 });
  await fails(siti.call('PUT', '/auth/me', { base_currency: 'USD' }), 409, 'base_currency_locked');
  await siti.del(`/budgets/${(await siti.get('/budgets'))[0].id}`);
});

const fixed = async (u, o = {}) =>
  (
    await u.post('/recurring', {
      name: 'Rent (dummy)',
      category_id: await cat(u, 'Bills'),
      amount: 900,
      currency: 'MYR',
      payment_method: 'transfer',
      due_day: 31,
      ...o,
    })
  ).id;
const entries = async (id) => (await pool.query('SELECT * FROM transactions WHERE recurring_id=$1 ORDER BY recurring_month', [id])).rows;
const item = async (u, id) => (await u.get('/recurring')).find((r) => r.id === id);
const setLast = (id, m) => pool.query('UPDATE recurring SET last_month=$2 WHERE id=$1', [id, m]);

test('fixed item: created unpaid, pay, undo, catch-up, edit, delete', async () => {
  const id = await fixed(ali);
  let [e] = await entries(id);
  assert.deepEqual([e.paid, e.kind, e.recurring_month, e.tx_date], [false, 'fixed', thisMonth(), dueDate(thisMonth(), 31)]);
  const dash = () => ali.get('/dashboard');
  assert.equal((await dash()).expense, 0); // unpaid never counts
  assert.equal((await dash()).pending.length, 1);
  await ali.put(`/transactions/${e.id}/pay`);
  await fails(ali.call('PUT', `/transactions/${e.id}/pay`), 404, 'not_found'); // already paid
  [e] = await entries(id);
  assert.deepEqual([e.paid, e.tx_date], [true, today()]);
  assert.deepEqual([(await dash()).expense, (await dash()).fixed_expense], [900, 900]);
  await ali.put(`/transactions/${e.id}/unpay`);
  assert.equal((await entries(id))[0].tx_date, dueDate(thisMonth(), 31));

  // server was off for two months: missing months are added once
  await pool.query('DELETE FROM transactions WHERE recurring_id=$1', [id]);
  await setLast(id, addMonth(thisMonth(), -3));
  await Promise.all([generateAll(), generateAll()]);
  await generateAll();
  assert.deepEqual(
    (await entries(id)).map((x) => x.recurring_month),
    [-2, -1, 0].map((n) => addMonth(thisMonth(), n)),
  );
  assert.equal((await list(ali)).filter((r) => r.recurring_id === id).length, 3); // late ones are listed too
  assert.equal((await list(ali))[0].recurring_month < thisMonth(), true);

  const status = await ali.get('/transactions/fixed-status');
  assert.deepEqual(
    status.map((r) => r.grp),
    ['earlier_unpaid', 'earlier_unpaid', 'fixed'],
  );
  await ali.put(`/transactions/${status[0].id}/pay`);
  assert.equal((await ali.get('/transactions/fixed-status'))[0].grp, 'earlier_paid');

  // edit: only this month's unpaid entry changes
  await ali.put(`/recurring/${id}`, { name: 'Rent 2 (dummy)', category_id: await cat(ali, 'Bills'), amount: 950, currency: 'MYR', due_day: 5 });
  assert.deepEqual(
    (await entries(id)).map((x) => Number(x.amount)),
    [900, 900, 950],
  );

  // delete: unpaid go, paid stay, and the dashboard split does not change
  const before = (await dash()).fixed_expense;
  await ali.del(`/recurring/${id}`);
  assert.equal((await ali.get('/transactions')).length, 1);
  assert.equal((await dash()).fixed_expense, before);
  await ali.del(`/transactions/${(await ali.get('/transactions'))[0].id}`);
});

test('fixed item: start next month, pause and resume', async () => {
  const id = await fixed(ali, { start: 'next' });
  assert.equal((await entries(id)).length, 0);
  assert.equal((await item(ali, id)).needs_rate, false);
  await ali.put(`/recurring/${id}/active`, { active: false });
  await setLast(id, addMonth(thisMonth(), -4));
  await generateAll();
  assert.equal((await entries(id)).length, 0);
  await ali.put(`/recurring/${id}/active`, { active: true });
  assert.deepEqual(
    (await entries(id)).map((x) => x.recurring_month),
    [thisMonth()],
  ); // skipped months are not filled in
  await ali.del(`/recurring/${id}`);
});

test('instalments: numbers, end, settle, undo settlement', async () => {
  const plan = { name: 'Phone (dummy)', total_payments: 5, paid_before: 1, amount: 100 };
  await fails(
    ali.call('POST', '/recurring', { ...plan, category_id: await cat(ali, 'Bills'), currency: 'MYR', due_day: 1, paid_before: 5 }),
    400,
    'bad_installment',
  );
  const id = await fixed(ali, plan);
  await pool.query('DELETE FROM transactions WHERE recurring_id=$1', [id]);
  await setLast(id, addMonth(thisMonth(), -10));
  await generateAll();
  assert.equal((await entries(id)).length, 4); // 1 paid before + 4 = 5, then it stops
  await ali.put(`/transactions/${(await entries(id))[0].id}/pay`);
  assert.equal((await item(ali, id)).paid_count, 2);
  assert.equal((await ali.get('/transactions')).find((r) => r.recurring_id === id && r.paid).payment_no, 2);
  await ali.post(`/recurring/${id}/settle`, { amount: 250 });
  let rows = await entries(id);
  assert.deepEqual(
    rows.map((r) => [r.covers, Number(r.amount), r.paid]),
    [
      [1, 100, true],
      [3, 250, true],
    ],
  );
  assert.equal((await item(ali, id)).paid_count, 5);
  await fails(ali.call('POST', `/recurring/${id}/settle`, { amount: 1 }), 409, 'already_settled');
  await generateAll();
  assert.equal((await entries(id)).length, 2);
  await ali.del(`/transactions/${rows[1].id}`);
  await generateAll();
  rows = await entries(id);
  assert.deepEqual(
    rows.map((r) => r.paid),
    [true, false, false, false],
  ); // the unpaid months are back
  await ali.del(`/recurring/${id}`);
  for (const r of await ali.get('/transactions')) await ali.del(`/transactions/${r.id}`);
});

test('variable expense: needs an amount to be paid, can be edited before', async () => {
  await fails(
    ali.call('POST', '/recurring', { name: 'x', category_id: await cat(ali, 'Salary'), currency: 'MYR', due_day: 1, variable: true }),
    400,
    'invalid_input',
  );
  const id = await fixed(ali, { name: 'TNB (dummy)', variable: true, amount: '', due_day: 15 });
  const [e] = await entries(id);
  assert.deepEqual([Number(e.amount), e.kind], [0, 'variable']);
  await fails(ali.call('PUT', `/transactions/${e.id}/pay`, {}), 400, 'amount_needed');
  await fails(ali.call('PUT', `/transactions/${e.id}/pay`, { amount: 0 }), 400, 'amount_needed');
  await ali.put(`/transactions/${e.id}`, tx({ category_id: await cat(ali, 'Health'), amount: '', note: 'changed', paid: false }));
  assert.deepEqual([(await entries(id))[0].note, Number((await entries(id))[0].amount)], ['changed', 0]);
  await fails(ali.call('PUT', `/transactions/${e.id}`, tx({ category_id: await cat(ali, 'Bills'), amount: '', paid: true })), 400, 'amount_needed');
  await ali.put(`/transactions/${e.id}/pay`, { amount: '88.80' });
  assert.equal((await ali.get('/dashboard')).fixed_expense, 88.8);
  assert.doesNotMatch(await ali.get('/data/export'), /,0\.00,/);
  await ali.del(`/transactions/${e.id}`);
  await ali.del(`/recurring/${id}`);
});

test('no exchange rate: the item says so and is added later', async () => {
  ratesDown = true;
  const id = await fixed(ali, { currency: 'SAR', due_day: 1 });
  assert.equal((await item(ali, id)).needs_rate, true);
  ratesDown = false;
  await generateAll();
  assert.equal((await item(ali, id)).needs_rate, false);
  assert.equal(Number((await entries(id))[0].amount_base), 990);
  await ali.del(`/recurring/${id}`);
});

test('budgets count paid expenses only', async () => {
  const food = await cat(ali, 'Food');
  await fails(ali.call('PUT', '/budgets', { category_id: await cat(ali, 'Salary'), amount: 5 }), 400, 'invalid_input');
  await fails(ali.call('PUT', '/budgets', { category_id: await cat(siti, 'Food'), amount: 5 }), 400, 'invalid_input');
  await ali.put('/budgets', { category_id: food, amount: 100 });
  await ali.put('/budgets', { category_id: food, amount: 200 });
  const { id } = await ali.post('/transactions', tx({ category_id: food, amount: 30 }));
  const old = await ali.post('/transactions', tx({ category_id: food, amount: 99, tx_date: `${addMonth(thisMonth(), -1)}-10` }));
  const unpaid = await ali.post('/transactions', tx({ category_id: food, amount: 50 }));
  await ali.put(`/transactions/${unpaid.id}`, tx({ category_id: food, amount: 50, paid: false }));
  const [b, ...rest] = await ali.get('/budgets');
  assert.deepEqual([b.amount, b.spent, rest.length], [200, 30, 0]);
  assert.equal((await ali.get(`/budgets?month=${addMonth(thisMonth(), -1)}`))[0].spent, 99);
  const d = await ali.get('/dashboard');
  assert.equal(d.series.length, 6);
  assert.deepEqual(
    [d.expense, d.series.at(-1).expense, d.series.at(-2).expense, d.by_category[0].total, d.by_payment[0].total],
    [30, 30, 99, 30, 30],
  );
  assert.equal(d.pending.length, 1);
  assert.equal(d.recent.length, 2);
  await ali.del(`/budgets/${b.id}`);
  for (const x of [id, old.id, unpaid.id]) await ali.del(`/transactions/${x}`);
});

test('savings: put in, take out, never below zero, not an expense, close and delete', async () => {
  const umrah = await ali.post('/savings', { name: 'Umrah (dummy)', target: 10000, target_date: '2030-12-31', icon: '🕋' });
  const car = await ali.post('/savings', { name: 'Car (dummy)' });
  await fails(ali.call('POST', '/savings', { name: 'Car (dummy)' }), 409, 'saving_exists');
  await fails(ali.call('POST', '/savings', { name: '' }), 400, 'invalid_input');
  await fails(ali.call('POST', '/savings', { name: 'x', target: -5 }), 400, 'invalid_input');
  const pot = async (id) => (await ali.get('/savings')).find((s) => s.id === id);
  const move = (type, amount, o = {}) => ({ type, saving_id: umrah.id, amount, currency: 'MYR', tx_date: today(), note: 'x (dummy)', ...o });

  const salary = await ali.post('/transactions', tx({ category_id: await cat(ali, 'Salary'), amount: 1000 }));
  const a = await ali.post('/transactions', move('saving', 300));
  const b = await ali.post('/transactions', move('withdraw', 100));
  await ali.post('/transactions', move('saving', 10, { currency: 'USD', saving_id: car.id }));
  let u = await pot(umrah.id);
  assert.deepEqual([u.saved, u.target, u.target_date, u.entries], [200, 10000, '2030-12-31', 2]);
  assert.equal((await pot(car.id)).saved, 40); // 10 USD at 4
  const d = await ali.get('/dashboard');
  assert.deepEqual([d.income, d.expense, d.saved, d.savings.length, d.by_category.length, d.by_payment.length], [1000, 0, 240, 2, 0, 0]);
  assert.equal(d.series.at(-1).expense, 0);
  assert.equal(d.recent.find((r) => r.id === a.id).category_name, 'Umrah (dummy)');
  assert.equal((await list(ali, '&type=saving')).length, 3);
  assert.equal((await list(ali)).length, 4);

  // never more out than in: on adding, editing, deleting, moving to another saving, and two at once
  await fails(ali.call('POST', '/transactions', move('withdraw', 200.01)), 409, 'saving_short');
  await fails(ali.call('PUT', `/transactions/${a.id}`, move('saving', 99)), 409, 'saving_short');
  await fails(ali.call('DELETE', `/transactions/${a.id}`), 409, 'saving_short');
  await fails(ali.call('PUT', `/transactions/${a.id}`, move('saving', 300, { saving_id: car.id })), 409, 'saving_short');
  const both = await Promise.all([1, 2].map(() => ali.call('POST', '/transactions', move('withdraw', 150))));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  await ali.del(`/transactions/${both.find((r) => r.status === 200).data.id}`);
  await ali.put(`/transactions/${b.id}`, move('withdraw', 50, { paid: false })); // a saving entry is always counted
  assert.equal((await pot(umrah.id)).saved, 250);

  // bad input and other people's savings
  await fails(ali.call('POST', '/transactions', move('saving', 5, { saving_id: '' })), 400, 'invalid_input');
  await fails(siti.call('POST', '/transactions', move('saving', 5)), 400, 'invalid_input');
  await fails(siti.call('PUT', `/savings/${umrah.id}`, { name: 'mine' }), 404, 'not_found');
  await fails(siti.call('DELETE', `/savings/${umrah.id}`), 404, 'not_found');
  await fails(siti.call('PUT', `/savings/${umrah.id}/closed`, { closed: true }), 404, 'not_found');
  assert.equal((await siti.get('/savings')).length, 0);

  // CSV keeps savings; an import that would take out too much changes nothing
  const file = await ali.get('/data/export');
  assert.match(file, /saving,Umrah \(dummy\),300\.00/);
  const csv = (body) => siti.call('POST', '/data/import', body, { 'Content-Type': 'text/csv' });
  assert.equal((await csv(file)).data.imported, 4);
  assert.deepEqual(
    (await siti.get('/savings')).map((s) => s.saved).sort((x, y) => x - y),
    [40, 250],
  );
  await fails(csv('date,type,category,amount\n2026-01-01,withdraw,Umrah (dummy),251\n2026-01-01,expense,Never made,1'), 409, 'saving_short');
  assert.equal(
    (await siti.get('/categories')).some((c) => c.name === 'Never made'),
    false,
  );
  for (const r of await siti.get('/transactions?type=saving')) if (r.type === 'withdraw') await siti.del(`/transactions/${r.id}`);
  for (const r of await siti.get('/transactions')) await siti.del(`/transactions/${r.id}`);

  // close only when empty; a closed one does not change; delete only without entries
  await fails(ali.call('PUT', `/savings/${umrah.id}/closed`, { closed: true }), 409, 'saving_not_empty');
  await fails(ali.call('DELETE', `/savings/${umrah.id}`), 409, 'saving_in_use');
  await ali.post('/transactions', move('withdraw', 250));
  await ali.put(`/savings/${umrah.id}/closed`, { closed: true });
  await fails(ali.call('POST', '/transactions', move('saving', 5)), 409, 'saving_closed');
  await fails(ali.call('DELETE', `/transactions/${b.id}`), 409, 'saving_closed');
  assert.equal((await ali.get('/dashboard')).savings.length, 1);
  await ali.put(`/savings/${umrah.id}/closed`, { closed: false });
  for (const s of await siti.get('/savings')) await siti.del(`/savings/${s.id}`);

  // a saving entry can become a normal one, a bill cannot become a saving
  const food = await cat(ali, 'Food');
  await ali.put(`/transactions/${salary.id}`, move('saving', 1000));
  u = await pot(umrah.id);
  assert.equal(u.saved, 1000);
  await ali.put(`/transactions/${salary.id}`, tx({ category_id: food, amount: 5 }));
  assert.equal((await pot(umrah.id)).saved, 0);
  const bill = await fixed(ali);
  await fails(ali.call('PUT', `/transactions/${(await entries(bill))[0].id}`, move('saving', 5)), 400, 'invalid_input');
  await ali.del(`/recurring/${bill}`);
  assert.equal((await ali.get('/auth/me')).base_currency_locked, true);
  // start with taking out, so no saving goes below zero on the way
  for (const type of ['withdraw', 'saving', 'expense'])
    for (const r of await ali.get('/transactions')) if (r.type === type) await ali.del(`/transactions/${r.id}`);
  for (const s of [umrah, car]) await ali.del(`/savings/${s.id}`);
});

test('CSV: export, formula protection, round trip, duplicates, bad lines, large files', async () => {
  const csv = (u, body, q = '') => u.post(`/data/import${q}`, body, { 'Content-Type': 'text/csv' });
  const food = await cat(ali, 'Food');
  await ali.post('/transactions', tx({ category_id: food, amount: 5, currency: 'USD', rate: 4.5, note: '=HYPERLINK("x"),\nline' }));
  await ali.post('/transactions', tx({ category_id: food, amount: 6, note: "'=already" }));
  const file = await ali.get('/data/export');
  assert.match((await ali.call('GET', '/data/export')).headers.get('content-type'), /text\/csv/);
  assert.match(file, /"'=HYPERLINK/);
  assert.deepEqual(await csv(ali, file, '?skip_duplicates=1'), { imported: 0, skipped: 2, failed: [] });
  assert.deepEqual(await csv(siti, file), { imported: 2, skipped: 0, failed: [] });
  const copy = await siti.get('/transactions');
  assert.deepEqual(copy.map((r) => r.note).sort(), ["'=already", '=HYPERLINK("x"),\nline']);
  assert.equal(copy.find((r) => r.currency === 'USD').amount_base, '22.50'); // the rate came along
  const bad =
    'date,type,category,amount,paid\n2026-01-05,expense,New cat,5,no\n2026-02-31,expense,Food,5,yes\nx,expense,Food,5,yes\n2026-01-05,other,Food,5,\n2026-01-05,income,Bonus,-1,\n';
  assert.deepEqual(await csv(siti, bad), { imported: 1, skipped: 0, failed: [3, 4, 5, 6] });
  assert.equal((await siti.get('/transactions?month=2026-01'))[0].paid, false);
  await fails(siti.call('POST', '/data/import', 'hello', { 'Content-Type': 'text/csv' }), 400, 'bad_csv');
  const big = ['date,type,category,amount,note', ...Array.from({ length: 5000 }, (_, i) => `2025-03-01,expense,Food,1.10,row ${i}`)].join('\n');
  assert.equal((await csv(siti, big)).imported, 5000);
  assert.equal((await siti.get('/dashboard?month=2025-03')).expense, 5500);
  for (const r of await ali.get('/transactions')) await ali.del(`/transactions/${r.id}`);
});

test('receipts: scan, attach, order, remove, privacy, limit', async () => {
  const sharp = require('sharp');
  const lines = [
    'RESTORAN SEDAP',
    'Jalan Ampang',
    'Date: 05/12/2025',
    'Nasi Lemak      10.00',
    'Teh Tarik        2.50',
    'Total (Incl. SST)  RM 12.50',
    'Cash            20.00',
    'Change           7.50',
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700"><rect width="900" height="700" fill="white"/>${lines
    .map((l, i) => `<text x="60" y="${90 + i * 75}" font-size="44" font-family="sans-serif" xml:space="preserve">${l}</text>`)
    .join('')}</svg>`;
  const dataUrl = (b) => `data:image/jpeg;base64,${b.toString('base64')}`;
  const image = dataUrl(
    await sharp({ create: { width: 30, height: 30, channels: 3, background: 'white' } })
      .jpeg()
      .toBuffer(),
  );
  const fonts = fs.existsSync('/usr/share/fonts');
  if (fonts) {
    const r = await ali.post('/receipts', { image: dataUrl(await sharp(Buffer.from(svg)).jpeg().toBuffer()), scan: true });
    assert.deepEqual(
      [r.reader, r.fields.amount, r.fields.tx_date, r.fields.note, r.fields.currency],
      ['free', 12.5, '2025-12-05', 'Restoran Sedap', 'MYR'],
    );
    assert.equal(r.fields.category_id, await cat(ali, 'Food'));
  } else console.log('no fonts in this image: the picture of a receipt is not read here');
  for (const bad of ['x', 'data:image/png;base64,AAAA', 'data:image/jpeg;base64,AAAA'])
    await fails(ali.call('POST', '/receipts', { image: bad }), 400, 'bad_image');
  const a = (await ali.post('/receipts', { image })).id;
  const b = (await ali.post('/receipts', { image })).id;
  await fails(siti.call('GET', `/receipts/${a}`), 404, 'not_found');
  const food = await cat(ali, 'Food');
  const { id } = await ali.post('/transactions', tx({ category_id: food, receipt_ids: [b, a] }));
  const row = async () => (await ali.get('/transactions')).find((r) => r.id === id);
  assert.deepEqual((await row()).receipt_ids, [b, a]);
  assert.equal((await ali.call('GET', `/receipts/${a}`)).headers.get('content-type'), 'image/jpeg');
  await ali.put(`/transactions/${id}`, tx({ category_id: food })); // not given: unchanged
  assert.equal((await row()).receipt_ids.length, 2);
  await ali.put(`/transactions/${id}`, tx({ category_id: food, receipt_ids: [a] }));
  await fails(ali.call('GET', `/receipts/${b}`), 404, 'not_found');
  // someone else's photo cannot be attached
  const other = await siti.post('/transactions', tx({ category_id: await cat(siti, 'Food'), receipt_ids: [a] }));
  assert.deepEqual((await siti.get(`/transactions?month=${thisMonth()}`)).find((r) => r.id === other.id).receipt_ids, []);
  for (let i = 0; i < 25; i++) await ali.post('/receipts', { image });
  assert.equal(
    (await pool.query("SELECT COUNT(*)::int n FROM receipts WHERE transaction_id IS NULL AND user_id=(SELECT id FROM users WHERE username='zz_ali')"))
      .rows[0].n,
    20,
  );
  assert.equal((await row()).receipt_ids.length, 1); // saved photos are never touched
  await ali.del(`/transactions/${id}`);
  await fails(ali.call('GET', `/receipts/${a}`), 404, 'not_found');
});

test('AI reader: used when chosen, falls back to the free reader on any error', async () => {
  const http = require('node:http');
  const sharp = require('sharp');
  const image = `data:image/jpeg;base64,${(
    await sharp({ create: { width: 40, height: 40, channels: 3, background: 'white' } })
      .jpeg()
      .toBuffer()
  ).toString('base64')}`;
  delete process.env.ANTHROPIC_API_KEY;
  await pool.query("DELETE FROM app_settings WHERE key='receipt_reader'"); // saving must work without the row
  assert.deepEqual(await admin.put('/settings', { receipt_reader: 'claude' }), { receipt_reader: 'claude', claude_available: false });
  assert.deepEqual(await ali.get('/settings'), { receipt_reader: 'claude', claude_available: false });
  let r = await ali.post('/receipts', { image, scan: true });
  assert.deepEqual([r.reader, r.fallback], ['free', 'no_key']);

  let mode = 'ok';
  const fake = http.createServer((req, res) => {
    req.resume().on('end', () => {
      if (mode === 'error')
        return res
          .writeHead(400, { 'Content-Type': 'application/json' })
          .end('{"type":"error","error":{"type":"invalid_request_error","message":"no"}}');
      const text = JSON.stringify({ is_receipt: true, merchant: 'Tealive', date: '2025-12-01', total: 9.9, currency: 'myr', category: 'Food' });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(
        JSON.stringify({
          id: 'msg_1',
          type: 'message',
          role: 'assistant',
          model: 'claude-opus-5-5',
          content: [{ type: 'text', text }],
          stop_reason: mode === 'refusal' ? 'refusal' : 'end_turn',
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      );
    });
  });
  await new Promise((go) => fake.listen(0, go));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.ANTHROPIC_API_KEY = 'fake';
  r = await ali.post('/receipts', { image, scan: true });
  assert.deepEqual(
    [r.reader, r.fallback, r.fields],
    ['claude', null, { amount: 9.9, tx_date: '2025-12-01', note: 'Tealive', currency: 'MYR', category_id: await cat(ali, 'Food') }],
  );
  for (mode of ['error', 'refusal']) {
    r = await ali.post('/receipts', { image, scan: true });
    assert.deepEqual([r.reader, r.fallback], ['free', 'ai_failed'], mode);
  }
  fake.closeAllConnections();
  fake.close();
  await admin.put('/settings', { receipt_reader: 'free' });
});

test('backup: create, list, download, delete', async () => {
  const { name } = await admin.post('/backup');
  assert.equal((await admin.get('/backup'))[0].name, name);
  const sql = await admin.get(`/backup/${name}`);
  assert.match(sql, /CREATE TABLE \w+\.transactions/);
  assert.match(sql, /PostgreSQL database dump complete/);
  await fails(admin.call('GET', '/backup/..%2F..%2Fetc%2Fpasswd'), 404, 'not_found');
  await admin.del(`/backup/${name}`);
  assert.deepEqual(await admin.get('/backup'), []);
  assert.deepEqual(fs.readdirSync(process.env.MIGRATION_DIR), []);
});
