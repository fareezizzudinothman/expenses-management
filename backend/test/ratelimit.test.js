process.env.JWT_SECRET ||= 'test-secret-test-secret-test-secret';
process.env.AUTH_LIMIT = '10';
process.env.TRUST_PROXY_HOPS = '1'; // as on the server
const test = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/db');
const app = require('../src/app');

test('login is limited per visitor, not for everyone behind nginx', async () => {
  const server = await new Promise((go) => {
    const s = app.listen(0, () => go(s));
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
  server.closeAllConnections();
  server.close();
  await pool.end();
});
