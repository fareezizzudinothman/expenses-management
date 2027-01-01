// Fills an empty app with invented data and takes the pictures for README.md. Started by screenshots.sh.
// The names have no "(dummy)", because this data only exists in a database that is deleted right after.
const { chromium, devices } = require('@playwright/test');

const URL = 'http://localhost:4004';
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
let token;
async function api(method, path, body) {
  const r = await fetch(`${URL}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`);
  return r.json();
}

async function fill() {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${URL}/api/health/ready`).then((r) => r.ok, () => false)) break;
    await new Promise((go) => setTimeout(go, 500));
  }
  token = (await api('POST', '/auth/register', { username: 'aina', password: 'demo-password' })).token;
  await api('PUT', '/auth/me', { avatar: 'emoji:🐱' });
  const cats = Object.fromEntries((await api('GET', '/categories')).map((c) => [c.name, c.id]));
  const add = (category, tx_date, amount, note, payment_method = 'qr_pay', more = {}) =>
    api('POST', '/transactions', { category_id: cats[category], tx_date, amount, note, payment_method, currency: 'MYR', ...more });

  // earlier months, for the charts
  for (const [i, m] of MONTHS.entries()) {
    await add('Salary', `${m}-01`, 5200, 'Salary', 'transfer');
    await add('Bills', `${m}-02`, 2140 + i * 12, 'Rent and bills', 'transfer');
    for (const [d, c, a, n] of [['05', 'Food', 310, 'Groceries'], ['09', 'Transport', 180, 'Petrol'], ['14', 'Shopping', 150, 'Clothes'], ['21', 'Food', 290, 'Groceries'], ['26', 'Entertainment', 85, 'Cinema']])
      await add(c, `${m}-${d}`, a + ((i * 37) % 90), n);
  }

  // this month: fixed items, and most of them paid
  const fixed = (name, category, amount, due_day, more = {}) =>
    api('POST', '/recurring', { name, category_id: cats[category], amount, currency: 'MYR', due_day, payment_method: 'transfer', ...more });
  await fixed('Salary', 'Salary', 5200, 1);
  await fixed('Rent', 'Bills', 1200, 1);
  await fixed('Internet', 'Bills', 129, 5);
  await fixed('Netflix', 'Entertainment', 45, 8);
  await fixed('Car loan', 'Transport', 650, 10, { total_payments: 60, paid_before: 23 });
  await fixed('Phone', 'Shopping', 120, 15, { total_payments: 24, paid_before: 9 });
  await fixed('Electricity', 'Bills', 0, 12, { variable: true });
  await fixed('Water', 'Bills', 0, 25, { variable: true });
  for (const t of await api('GET', '/transactions?month=2026-12')) {
    if (['Phone', 'Water'].includes(t.note)) continue; // still to pay
    await api('PUT', `/transactions/${t.id}/pay`, t.note === 'Electricity' ? { amount: 142.3 } : {});
  }

  for (const [d, c, a, n, pay] of [
    ['02', 'Food', 86.4, 'Groceries', 'debit_card'], ['03', 'Transport', 60, 'Petrol', 'debit_card'], ['04', 'Food', 12.5, 'Nasi lemak and teh tarik', 'cash'],
    ['06', 'Food', 48.9, 'Dinner with family', 'qr_pay'], ['07', 'Shopping', 129.9, 'Running shoes', 'credit_card'], ['09', 'Food', 94.2, 'Groceries', 'debit_card'],
    ['11', 'Health', 35, 'Pharmacy', 'cash'], ['12', 'Entertainment', 38, 'Cinema', 'qr_pay'], ['13', 'Transport', 55, 'Petrol', 'debit_card'],
    ['15', 'Food', 102.7, 'Groceries', 'debit_card'], ['17', 'Food', 23.8, 'Lunch', 'qr_pay'], ['18', 'Transport', 14, 'LRT top-up', 'cash'],
  ]) await add(c, `2026-12-${d}`, a, n, pay);
  await add('Shopping', '2026-12-16', 24.9, 'Gift from Singapore', 'credit_card', { currency: 'SGD', rate: 3.25 });

  for (const [c, a] of [['Food', 600], ['Transport', 850], ['Shopping', 250], ['Entertainment', 150]]) await api('PUT', '/budgets', { category_id: cats[c], amount: a });
  const save = async (name, icon, color, target, target_date, parts) => {
    const { id } = await api('POST', '/savings', { name, icon, color, target, target_date });
    for (const [tx_date, amount] of parts) await api('POST', '/transactions', { type: 'saving', saving_id: id, amount, tx_date, currency: 'MYR', note: '', payment_method: 'transfer' });
  };
  await save('Umrah', '🕋', '#0d9488', 9000, '2027-10-01', [['2026-10-02', 1200], ['2026-11-02', 1200], ['2026-12-02', 600]]);
  await save('Emergency fund', '🛟', '#2563eb', 6000, null, [['2026-09-03', 1500], ['2026-11-03', 900], ['2026-12-03', 200]]);
}

const RECEIPT = `<div style="font:26px/1.5 monospace;width:560px;padding:36px;background:#fff;color:#222;white-space:pre">     KEDAI KOPI MESRA
      Jalan Ampang, KL

Date: 18/12/2026   19:42

Nasi Ayam           9.50
Mee Goreng          8.00
Teh Tarik x2        6.40

Total           RM 23.90
Cash               30.00
Change              6.10

      Terima kasih!</div>`;

(async () => {
  await fill();
  const browser = await chromium.launch();
  const open = async (options, signedIn = true, mode = 'light') => {
    const c = await browser.newContext({ baseURL: URL, timezoneId: 'Asia/Kuala_Lumpur', reducedMotion: 'reduce', ...options });
    await c.addInitScript(([t, m]) => {
      if (t) localStorage.setItem('token', t);
      localStorage.setItem('mode', m);
      for (const p of ['dashboard', 'transactions', 'fixed', 'budgets', 'savings', 'categories', 'settings', 'profile']) localStorage.setItem(`help_${p}`, 'hidden');
    }, [signedIn && token, mode]);
    const p = await c.newPage();
    await p.clock.setFixedTime(new Date(process.env.DEMO_DATE));
    return p;
  };
  const shot = async (p, name, path) => {
    if (path) {
      await p.goto(path);
      await p.locator('h1').first().waitFor();
      await p.waitForLoadState('networkidle');
    }
    await p.waitForTimeout(700);
    await p.screenshot({ path: `/out/${name}.png` });
  };

  const desk = { viewport: { width: 1360, height: 860 } };
  await shot(await open(desk, false), 'login', '/');
  const p = await open(desk);
  const helper = await p.context().newPage();
  await helper.setContent(RECEIPT);
  const photo = { name: 'receipt.png', mimeType: 'image/png', buffer: await helper.locator('div').screenshot() };
  await helper.close();
  await shot(p, 'dashboard', '/');
  for (const page of ['transactions', 'fixed', 'budgets', 'savings']) await shot(p, page, `/${page}`);

  const { defaultBrowserType: _, ...pixel } = devices['Pixel 7'];
  const phone = { ...pixel, viewport: { width: 400, height: 800 }, deviceScaleFactor: 1.5 };
  const m = await open(phone);
  await shot(m, 'phone-dashboard', '/');
  await shot(m, 'phone-transactions', '/transactions');
  await m.locator('input[name=camera-tab]').setInputFiles(photo);
  await m.locator('.modal').getByText('Free reader').waitFor({ timeout: 60000 });
  await shot(m, 'phone-scan');
  // dark comes from the account, so it is last
  await api('PUT', '/auth/me', { theme_mode: 'dark' });
  await shot(await open(phone, true, 'dark'), 'phone-dark', '/');
  await shot(await open(desk, true, 'dark'), 'dashboard-dark', '/');
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
