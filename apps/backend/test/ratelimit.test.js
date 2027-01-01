process.env.JWT_SECRET ||= 'test-secret-test-secret-test-secret';
process.env.AUTH_LIMIT = '10';
process.env.REGISTER_LIMIT = '2';
process.env.TRUST_PROXY_HOPS = '1'; // as on the server
const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/db');
const app = require('../src/app');

test('login is limited per visitor, not for everyone behind nginx', async (t) => {
  const server = await new Promise((go) => {
    const s = app.listen(0, () => go(s));
  });
  t.after(async () => {
    server.closeAllConnections(); // also after a failure, or the process never ends
    server.close();
    await pool.end();
  });
  const login = (ip) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: '{"username":"zz_nobody","password":"wrong"}',
    }).then((r) => r.status);
  const codes = [];
  for (let i = 0; i < 12; i++) codes.push(await login('10.0.0.1'));
  assert.deepEqual(codes, [...Array(10).fill(401), 429, 429]);
  assert.equal(await login('10.0.0.2'), 401);

  // new accounts have their own limit for each visitor; a refused one does not count
  const register = (ip, username) =>
    fetch(`http://127.0.0.1:${server.address().port}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify({ username, password: 'secret1' }),
    }).then((r) => r.status);
  const made = [];
  for (const name of ['x', 'zz_limit1', 'zz_limit1', 'zz_limit2', 'zz_limit3']) made.push(await register('10.0.0.3', name));
  assert.deepEqual(made, [400, 200, 409, 200, 429]);
  assert.equal(await register('10.0.0.4', 'zz_limit4'), 200);
  await pool.query("DELETE FROM users WHERE username LIKE 'zz\\_limit%'");
});
