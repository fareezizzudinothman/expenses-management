// Every screen, clicked through in a real browser. All data is "(dummy)" and users start with zz_.
const { test, expect, devices } = require('@playwright/test');
const fs = require('fs');

test.describe.configure({ mode: 'serial' });
const SHOTS = process.env.SHOTS || '.';
const NAV = { Dashboard: '/', Transactions: '/transactions', Fixed: '/fixed', Budgets: '/budgets', Savings: '/savings', Categories: '/categories', Settings: '/settings' };
let context;
let page;
const problems = []; // console errors, blocked content and failed requests in any test

function watch(p) {
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d/.test(m.text()) && problems.push(m.text()));
  p.on('pageerror', (e) => problems.push(String(e)));
  p.on('response', (r) => r.status() >= 500 && problems.push(`${r.status()} ${r.url()}`));
  p.on('dialog', (d) => d.accept());
}
const go = async (name) => {
  await page.locator('.sidebar').getByRole('link', { name, exact: false }).click();
  await expect(page).toHaveURL((u) => u.pathname === NAV[name]);
};
const shot = async (name, p = page) => {
  await p.waitForTimeout(1300); // let the animations finish
  await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};
const modal = () => page.locator('.modal');
const save = async () => {
  await modal().getByRole('button', { name: 'Save' }).click();
  await expect(modal()).toHaveCount(0);
};
const yes = async () => {
  await modal().getByRole('button', { name: 'Delete' }).click();
  await expect(modal()).toHaveCount(0);
};
const row = (text) => page.locator('.tx-card tbody tr', { hasText: text });
const kpi = (n) => page.locator('.kpi .value').nth(n);
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });

async function receiptPhoto(lines) {
  const p = await context.newPage();
  await p.setViewportSize({ width: 700, height: 900 });
  await p.setContent(`<pre style="font:30px monospace;padding:40px;background:#fff;margin:0">${lines.join('\n')}</pre>`);
  const buffer = await p.screenshot();
  await p.close();
  return { name: 'receipt.png', mimeType: 'image/png', buffer };
}
const RECEIPT = ['   RESTORAN SEDAP SDN BHD', '      Jalan Ampang', '', 'Date: 02/12/2025', '', 'Nasi Lemak        10.00', 'Teh Tarik          2.50', 'Total (Incl. SST) RM12.50', 'Cash              20.00', 'Change             7.50'];

test.beforeAll(async ({ browser, baseURL }) => {
  context = await browser.newContext({ baseURL, viewport: { width: 1360, height: 900 }, timezoneId: 'Asia/Kuala_Lumpur', acceptDownloads: true });
  page = await context.newPage();
  watch(page);
});
test.afterAll(async () => {
  await context.close();
});

test('first visit: create the admin', async () => {
  await page.goto('/');
  await expect(page.getByText('Create the first account')).toBeVisible();
  await page.getByLabel('Username').fill('zz_admin');
  await page.getByLabel('Password', { exact: true }).fill('secret1');
  await page.getByLabel('Confirm password').fill('different');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByText('Passwords do not match')).toBeVisible();
  await page.getByLabel('Confirm password').fill('secret1');
  await page.getByRole('button', { name: 'Register' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, zz_admin' })).toBeVisible();
  await expect(page.getByText('Add your first transaction')).toBeVisible();
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.locator('.help-note')).toHaveCount(0);
  await page.locator('.help-btn').click();
  await expect(page.locator('.help-note')).toBeVisible();
});

test('language, theme and accent are kept after a reload', async () => {
  await page.getByRole('button', { name: 'BM' }).click();
  await expect(page.locator('.sidebar')).toContainText('Papan pemuka');
  await page.getByRole('button', { name: 'Tema', exact: true }).click();
  await page.locator('.topbar .sw-purple').click();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => ['lang', 'mode', 'accent'].forEach((k) => localStorage.removeItem(k))); // so it must come from the server
  await page.reload();
  await expect(page.locator('.sidebar')).toContainText('Papan pemuka');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'purple');
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.getByRole('button', { name: 'Theme', exact: true }).click();
  await page.locator('.topbar .sw-blue').click();
});

test('custom theme: pick, cancel, save, kept after a reload', async () => {
  const css = (name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
  const open = () => page.locator('.topbar').getByRole('button', { name: 'Custom theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue'); // the theme fades over, so wait for it
  const before = [await css('--accent'), await css('--bg')];
  await open();
  await modal().getByLabel('Accent colour').fill('#0f766e');
  await modal().getByLabel('Background').fill('#f0c8a0');
  await shot('custom-theme');
  await modal().getByRole('button', { name: 'Cancel' }).click();
  expect([await css('--accent'), await css('--bg')]).toEqual(before);
  await open();
  await modal().getByLabel('Accent colour').fill('#0f766e');
  await modal().getByLabel('Background').fill('#f0c8a0');
  await save();
  await expect.poll(() => css('--hero-a')).toBe('#0f766e');
  const tint = await css('--bg');
  expect(tint).not.toBe(before[1]);
  await shot('custom-theme-saved');
  await page.evaluate(() => ['accent', 'custom_accent', 'custom_bg'].forEach((k) => localStorage.removeItem(k))); // must come from the server
  await page.reload();
  await expect.poll(() => css('--hero-a')).toBe('#0f766e');
  expect(await css('--bg')).toBe(tint);
  await page.getByRole('button', { name: 'Theme', exact: true }).click(); // dark uses its own version of the colours
  await expect.poll(() => css('--bg')).not.toBe(tint);
  await shot('custom-theme-dark');
  await page.getByRole('button', { name: 'Theme', exact: true }).click();
  await page.locator('.topbar .sw-blue').click();
  await expect.poll(async () => [await css('--accent'), await css('--bg')]).toEqual(before);
  await page.waitForLoadState('networkidle');
});

test('categories: add, edit, delete', async () => {
  await go('Categories');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await modal().getByLabel('Name').fill('Pets (dummy)');
  await save();
  const item = page.locator('.list-item', { hasText: 'Pets (dummy)' });
  await item.getByRole('button', { name: 'Edit' }).click();
  await modal().getByLabel('Name').fill('Cats (dummy)');
  await save();
  await page.locator('.list-item', { hasText: 'Cats (dummy)' }).getByRole('button', { name: 'Delete' }).click();
  await yes();
  await expect(page.getByText('Cats (dummy)')).toHaveCount(0);
});

test('base currency can change before there is data', async () => {
  await go('Settings');
  await page.locator('select[name=base]').selectOption('USD');
  await expect(page.locator('.page-head .chip')).toHaveText('Saved');
  await page.locator('select[name=base]').selectOption('MYR');
  await expect(page.locator('select[name=base]')).toHaveValue('MYR');
});

test('income, and an expense in a foreign currency with a real exchange rate', async () => {
  await go('Transactions');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await modal().getByRole('button', { name: 'Income' }).click();
  await modal().getByLabel('Amount').fill('5000');
  await modal().getByLabel('Category').selectOption({ label: '💰 Salary' });
  await modal().getByLabel('Note').fill('Pay (dummy)');
  await save();
  await expect(row('Pay (dummy)')).toContainText('5,000.00');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await modal().getByLabel('Amount').fill('100');
  await modal().getByLabel('Currency').selectOption('SAR');
  await expect(modal().getByLabel('Exchange rate')).toBeVisible();
  await modal().getByLabel('Category').selectOption({ label: '🛍️ Shopping' });
  await modal().getByLabel('Payment method').selectOption({ label: 'Credit card' });
  await modal().getByLabel('Note').fill('Umrah gift (dummy)');
  await save();
  await expect(row('Umrah gift')).toContainText('≈');
  await row('Umrah gift').getByRole('button', { name: 'Edit' }).click();
  expect(Number(await modal().getByLabel('Exchange rate').inputValue())).toBeGreaterThan(0.5);
  await modal().getByLabel('Exchange rate').fill('1.2');
  await save();
  await expect(row('Umrah gift')).toContainText('120.00');
});

test('receipt: read, what you typed is kept, view, remove', async () => {
  // while a dialog is still gliding out, its fields must not exist twice
  await expect(page.locator('.closing')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add transaction' }).click();
  const twice = await page.evaluate(async () => {
    document.querySelector('.modal .modal-head button').click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { closing: document.querySelectorAll('.closing').length, fields: document.querySelectorAll('.closing [name], .closing input[type=file]').length };
  });
  expect(twice).toEqual({ closing: 1, fields: 0 });
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await modal().getByLabel('Note').fill('My own note (dummy)');
  await page.locator('input[name=receipt-gallery]').setInputFiles(await receiptPhoto(RECEIPT));
  await expect(modal().getByText('Free reader')).toBeVisible({ timeout: 40000 });
  await expect(modal().getByLabel('Amount')).toHaveValue('12.50');
  await expect(modal().getByLabel('Date')).toHaveValue('2025-12-02');
  await expect(modal().getByLabel('Note')).toHaveValue('My own note (dummy)');
  await expect(modal().getByLabel('Category').locator('option:checked')).toHaveText('🍔 Food');
  await expect(modal().locator('img.receipt-thumb')).toBeVisible();
  await shot('receipt-form');
  await modal().getByLabel('Date').fill(today());
  await save();
  await row('My own note').getByRole('button', { name: 'Receipt' }).click();
  await expect(page.locator('img.receipt-full')).toBeVisible();
  await modal().getByRole('button', { name: 'Close' }).click();
  await row('My own note').getByRole('button', { name: 'Edit' }).click();
  await modal().getByRole('button', { name: 'Remove photo' }).click();
  await save();
  await expect(row('My own note').getByRole('button', { name: 'Receipt' })).toHaveCount(0);
  // delete asks first: Cancel and Esc keep the row
  await row('My own note').getByRole('button', { name: 'Delete' }).click();
  await modal().getByRole('button', { name: 'Cancel' }).click();
  await row('My own note').getByRole('button', { name: 'Delete' }).click();
  await page.keyboard.press('Escape');
  await expect(modal()).toHaveCount(0);
  await expect(row('My own note')).toHaveCount(1);
});

test('variable bill: checklist needs an amount, pay, undo', async () => {
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await modal().getByRole('button', { name: 'Variable' }).click();
  await modal().getByLabel('Name').fill('TNB (dummy)');
  await modal().getByLabel('Category').selectOption({ label: '💡 Bills' });
  await save();
  await expect(row('TNB (dummy)')).toContainText('Amount needed');
  // its note can be changed while the amount is still unknown
  await row('TNB (dummy)').getByRole('button', { name: 'Edit' }).click();
  await modal().getByLabel('Note').fill('TNB home (dummy)');
  await save();
  await page.locator('.fs-head').click();
  const item = page.locator('.fs-item', { hasText: 'TNB home' });
  await item.getByRole('button', { name: 'Mark paid', exact: true }).click();
  await expect(item.getByText('Type the amount first')).toBeVisible();
  await item.getByRole('spinbutton').fill('88.80');
  await item.getByRole('button', { name: 'Mark paid', exact: true }).click();
  await expect(page.locator('.fs-item.is-paid', { hasText: 'TNB home' })).toContainText('88.80');
  await page.locator('.fs-item.is-paid .fs-check').click();
  await expect(page.locator('.fs-item.is-paid')).toHaveCount(0);
  await row('TNB home').getByRole('button', { name: 'Mark paid' }).click(); // the amount is remembered
  await expect(page.locator('.fs-item.is-paid')).toHaveCount(1);
});

test('fixed: add, pause, resume, instalment, settle', async () => {
  await go('Fixed');
  const add = async (name, amount, kind, extra = {}) => {
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await modal().locator('input[name=name]').fill(name);
    await modal().locator('input[name=amount]').fill(amount);
    await modal().locator('select[name=category]').selectOption({ label: '💡 Bills' });
    await modal().locator('select[name=kind]').selectOption(kind);
    for (const [k, x] of Object.entries(extra)) await modal().locator(`input[name=${k}]`).fill(x);
    await save();
  };
  await add('Rent (dummy)', '900', 'n');
  await add('Phone (dummy)', '100', 'i', { before: '2', total: '10' });
  await add('Car (dummy)', '200', 'i', { before: '1', total: '5' });
  const item = (n) => page.locator('.fixed-item', { hasText: n });
  await item('Rent').getByRole('button', { name: 'Pause' }).click();
  await expect(item('Rent')).toContainText('Paused');
  await item('Rent').getByRole('button', { name: 'Resume' }).click();
  await expect(item('Rent')).not.toContainText('Paused');
  await expect(item('Phone')).toContainText('2 / 10 paid');
  await item('Phone').getByRole('button', { name: 'Settle now' }).click();
  await expect(modal()).toContainText('8 ×');
  await modal().locator('input[name=settle]').fill('750');
  await modal().getByRole('button', { name: 'Record as paid' }).click();
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Completed' }) })).toContainText('10 / 10 paid');
  await item('Rent').getByRole('button', { name: 'Edit' }).click();
  await modal().locator('input[name=amount]').fill('950');
  await save();
  await expect(item('Rent')).toContainText('950.00');
  await shot('fixed');
});

test('side panel: count, pay, close, drag', async () => {
  await expect(page.locator('.sp-badge')).toHaveText('2'); // rent and car
  const tab = page.locator('.sp-tab');
  const before = await tab.boundingBox();
  await page.mouse.move(before.x + 15, before.y + 20);
  await page.mouse.down();
  await page.mouse.move(before.x + 15, before.y + 160, { steps: 5 });
  await page.mouse.up();
  expect((await tab.boundingBox()).y).toBeGreaterThan(before.y + 100);
  await expect(page.locator('.side-panel.open')).toHaveCount(0); // dragging does not open it
  await tab.click();
  const panel = page.locator('.side-panel.open');
  await panel.locator('.pending', { hasText: 'Rent' }).getByRole('button', { name: 'Mark paid' }).click();
  await expect(panel.locator('.pending')).toHaveCount(1);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/side-panel.png` });
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await tab.click();
  await page.mouse.click(300, 400); // outside
  await expect(panel).toHaveCount(0);
});

test('budgets', async () => {
  await go('Budgets');
  for (const [c, a] of [['🍔 Food', '100'], ['🛍️ Shopping', '130'], ['💡 Bills', '500']]) {
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await modal().getByLabel('Category').selectOption({ label: c });
    await modal().getByLabel('Monthly budget').fill(a);
    await save();
  }
  await expect(page.locator('.card', { hasText: 'Food' }).last()).toContainText('87.50'); // 100 - 12.50 left
  await expect(page.locator('.bar.over')).toHaveCount(1);
  await shot('budgets');
});

test('dashboard: totals, charts, months', async () => {
  await go('Dashboard');
  // 120 gift + 12.50 food + 88.80 TNB + 750 phone + 950 rent
  await expect(kpi(1)).toContainText('5,000.00');
  await expect(kpi(2)).toContainText('1,921.30');
  await expect(kpi(0)).toContainText('3,078.70');
  await expect(page.locator('.donut-card')).toHaveCount(3);
  const tops = await page.locator('.donut-card').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  await expect(page.locator('.donut-card').nth(2)).toContainText('93%'); // fixed 1788.80 of 1921.30
  for (const s of ['Over budget', 'Near limit', 'On track']) await expect(page.locator('main')).toContainText(s);
  await expect(page.locator('.recharts-bar-rectangle').first()).toBeAttached();
  await shot('dashboard');
  await page.getByRole('button', { name: 'Show table' }).first().click();
  await expect(page.locator('main table')).toContainText('1,921.30');
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(kpi(2)).toContainText('0.00');
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(kpi(2)).toContainText('1,921.30');
});

test('history: filters and search', async () => {
  await go('Transactions');
  await expect(page.locator('.tx-card tbody tr')).toHaveCount(7);
  await shot('history');
  await page.getByPlaceholder('Search').fill('rent');
  await expect(page.locator('.tx-card tbody tr')).toHaveCount(1);
  await page.getByPlaceholder('Search').fill('');
  await page.locator('main select').first().selectOption('income');
  await expect(page.locator('.tx-card tbody tr')).toHaveCount(1);
  await page.locator('main select').first().selectOption('');
});

test('settings: locked currency, CSV, backup, users', async () => {
  await go('Settings');
  await expect(page.locator('select[name=base]')).toBeDisabled();
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export CSV/ }).click()]);
  const text = fs.readFileSync(await csv.path(), 'utf8');
  expect(text.trim().split('\n')).toHaveLength(8);
  const file = (s) => ({ name: 'in.csv', mimeType: 'text/csv', buffer: Buffer.from(s) });
  await page.locator('input[accept*=csv]').setInputFiles(file(`${text}\n${today()},expense,Food,3.30,MYR,1,Imported (dummy),cash,yes\nbad,expense,Food,1`));
  await expect(page.locator('.page-head .chip')).toHaveText('Imported 1 rows, 7 duplicates skipped (✗ 10)');
  await page.getByRole('button', { name: /Create backup/ }).click();
  const dump = page.locator('.list-item', { hasText: 'backup_' });
  await expect(dump).toHaveCount(1);
  const [sql] = await Promise.all([page.waitForEvent('download'), dump.getByRole('button', { name: 'Download' }).click()]);
  expect(fs.readFileSync(await sql.path(), 'utf8')).toContain('Umrah gift (dummy)');
  await page.getByRole('button', { name: 'Add user' }).click();
  await modal().getByLabel('Username').fill('zz_siti');
  await modal().getByLabel('Password').fill('secret1');
  await save();
  await expect(page.locator('[data-testid=users]')).toContainText('zz_siti');
  await shot('settings');
  await dump.getByRole('button', { name: 'Delete' }).click();
  await yes();
  await expect(dump).toHaveCount(0);
});

test('profile: avatar and password', async () => {
  await page.locator('.topbar .who').click();
  await page.locator('.emoji-grid button', { hasText: '🐱' }).click();
  await expect(page.locator('.topbar .avatar')).toHaveText('🐱');
  await page.locator('main input[type=file]').setInputFiles(await receiptPhoto(['photo']));
  await expect(page.locator('.topbar img.avatar')).toBeVisible();
  await page.getByLabel('Current password').fill('secret1');
  await page.getByLabel('New password').fill('secret2');
  await page.getByLabel('Confirm password').fill('secret2');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed')).toBeVisible();
  await page.reload(); // still logged in here
  await expect(page.locator('.topbar .who')).toContainText('zz_admin');
  await shot('profile');
});

test('savings: target, put in, take out, form tab, dashboard, close', async () => {
  const add = async (name, target, date) => {
    await page.getByRole('button', { name: 'New saving' }).click();
    await modal().getByLabel('Name').fill(name);
    if (target) await modal().getByLabel(/^Target \(/).fill(target);
    if (date) await modal().getByLabel('Target date').fill(date);
    await save();
  };
  const card = (name) => page.locator('.saving-card', { hasText: name });
  const amount = async (name, button, value) => {
    await card(name).getByRole('button', { name: button }).click();
    await modal().getByLabel(/^Amount/).fill(value);
  };
  await go('Dashboard');
  await expect(kpi(0)).toContainText('3,075.40'); // the numbers count up, so wait for the end
  await expect(kpi(2)).toContainText('1,924.60');
  const before = await kpi(0).innerText();
  const spentBefore = await kpi(2).innerText();
  await go('Savings');
  await expect(page.locator('main')).toContainText('No savings yet');
  await add('Umrah (dummy)', '1000', `${Number(today().slice(0, 4)) + 1}-12-31`);
  await add('Emergency (dummy)');
  await expect(card('Emergency')).toContainText('No target set');
  await amount('Umrah', 'Put in', '300');
  await save();
  await expect(card('Umrah')).toContainText('RM 300.00');
  await expect(card('Umrah')).toContainText('30%');
  await expect(card('Umrah')).toContainText('a month to reach it by');
  await amount('Umrah', 'Take out', '500');
  await modal().getByRole('button', { name: 'Save' }).click();
  await expect(modal()).toContainText('not enough money in this saving');
  await modal().getByLabel(/^Amount/).fill('50');
  await save();
  await expect(card('Umrah')).toContainText('RM 250.00');

  // from the transaction form
  await go('Transactions');
  await page.getByRole('button', { name: 'Add transaction' }).click();
  await modal().getByRole('button', { name: 'Saving', exact: true }).click();
  await expect(modal().getByLabel('Payment method')).toHaveCount(0);
  await modal().getByLabel('Amount').fill('100');
  await modal().getByLabel('Saving').selectOption({ index: 1 });
  await modal().getByLabel('Note').fill('First step (dummy)');
  await shot('saving-form');
  await save();
  await expect(row('First step')).toContainText('−RM 100.00');
  await page.locator('main select').first().selectOption('saving');
  await expect(page.locator('.tx-card tbody tr')).toHaveCount(3);
  await row('First step').getByRole('button', { name: 'Edit' }).click();
  await expect(modal().getByRole('button', { name: 'Expense' })).toHaveCount(0);
  await modal().getByLabel('Amount').fill('120');
  await save();
  await expect(row('First step')).toContainText('120.00');
  await shot('history-savings');
  await page.locator('main select').first().selectOption('');

  // the balance goes down by what was saved; the expenses stay the same
  await go('Dashboard');
  const num = (s) => Number(s.replace(/[^0-9.-]/g, ''));
  await expect.poll(async () => num(await kpi(0).innerText())).toBeCloseTo(num(before) - 370, 2);
  await expect(kpi(2)).toHaveText(spentBefore);
  await expect(page.locator('.kpi.hero')).toContainText('370.00 put into savings');
  await expect(page.locator('.dash-savings')).toContainText('Umrah (dummy)');
  await expect(page.locator('.donut-card').first()).toContainText('Savings');
  await shot('dashboard-savings');

  // empty it, close it, open it again
  await go('Savings');
  await shot('savings');
  const left = num((await card('Umrah').locator('.saving-top b').first().innerText()));
  await amount('Umrah', 'Take out', String(left));
  await save();
  await card('Umrah').getByRole('button', { name: 'Close' }).click();
  await expect(card('Umrah')).toHaveCount(0);
  await page.locator('.saving-closed').getByRole('button', { name: 'Open again' }).click();
  await expect(card('Umrah')).toHaveCount(1);
  await amount('Umrah', 'Put in', '400');
  await save();
  await expect(card('Umrah')).toContainText('RM 400.00');
});

test('another user sees only their own data; everyone can register', async ({ browser, baseURL }) => {
  const c = await browser.newContext({ baseURL });
  const p = await c.newPage();
  watch(p);
  await p.goto('/');
  await expect(p.getByText("Don't have an account?")).toBeVisible();
  await expect(p.getByLabel('Confirm password')).toHaveCount(0);
  await shot('login', p);
  await p.getByLabel('Username').fill('zz_siti');
  await p.getByLabel('Password').fill('wrong!');
  await p.getByRole('button', { name: 'Login' }).click();
  await expect(p.getByText('Wrong username or password')).toBeVisible();
  await p.getByLabel('Password').fill('secret1');
  await p.getByRole('button', { name: 'Login' }).click();
  await expect(p.getByText('Add your first transaction')).toBeVisible();
  await p.goto('/settings');
  await expect(p.getByText('Admin only').first()).toBeVisible();
  await expect(p.locator('[data-testid=users]')).toHaveCount(0);
  await c.close();

  // a new person makes their own account and is not an admin
  const c2 = await browser.newContext({ baseURL });
  const n = await c2.newPage();
  watch(n);
  await n.goto('/');
  await n.getByRole('button', { name: 'Make an account' }).click();
  await expect(n.getByText('Make your own account')).toBeVisible();
  await shot('register', n);
  await n.getByLabel('Username').fill('zz_siti');
  await n.getByLabel('Password', { exact: true }).fill('secret1');
  await n.getByLabel('Confirm password').fill('secret1');
  await n.getByRole('button', { name: 'Register' }).click();
  await expect(n.locator('.error')).toBeVisible(); // the name is taken
  await n.getByLabel('Username').fill('zz_new');
  await n.getByRole('button', { name: 'Register' }).click();
  await expect(n.getByRole('heading', { name: 'Hello, zz_new' })).toBeVisible();
  await expect(n.getByText('Add your first transaction')).toBeVisible();
  await n.goto('/settings');
  await expect(n.getByText('Admin only').first()).toBeVisible();
  await expect(n.locator('[data-testid=users]')).toHaveCount(0);
  await c2.close();
});

test('phone: bottom bar, camera scan, no sideways scrolling', async ({ browser, baseURL }) => {
  const c = await browser.newContext({ ...devices['Pixel 7'], baseURL, timezoneId: 'Asia/Kuala_Lumpur' });
  const p = await c.newPage();
  watch(p);
  await p.goto('/');
  await p.getByLabel('Username').fill('zz_admin');
  await p.getByLabel('Password').fill('secret2');
  await p.getByRole('button', { name: 'Login' }).click();
  await expect(p.locator('.bottomnav')).toBeVisible();
  await expect(p.locator('.sidebar')).toBeHidden();
  await expect(p.locator('.topbar img.avatar')).toBeVisible();
  await p.getByRole('button', { name: /Install/ }).click();
  await expect(p.locator('.modal')).toContainText('Install the app');
  await p.locator('.modal').getByRole('button', { name: 'Close' }).click();
  for (const url of ['/', '/transactions', '/fixed', '/budgets', '/savings', '/categories', '/settings', '/profile']) {
    await p.goto(url);
    await expect(p.locator('h1')).toBeVisible();
    await p.waitForLoadState('networkidle');
    const extra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(extra, `${url} is wider than the screen`).toBeLessThanOrEqual(0);
    await shot(`phone${url.replace('/', '-')}`, p);
  }
  // Categories has no place in the phone bar: it opens from Settings
  await expect(p.locator('.bottomnav a')).toHaveCount(6);
  await p.locator('.bottomnav').getByRole('link', { name: 'Settings' }).click();
  await p.locator('main').getByRole('link', { name: 'Categories' }).click();
  await expect(p).toHaveURL(/\/categories$/);
  await p.locator('input[name=camera-tab]').setInputFiles(await receiptPhoto(RECEIPT));
  await expect(p.locator('.modal').getByText('Free reader')).toBeVisible({ timeout: 40000 });
  await expect(p.locator('.modal').getByLabel('Amount')).toHaveValue('12.50');
  await expect(p.locator('.modal').getByLabel('Note')).toHaveValue('Restoran Sedap');
  await p.locator('.modal').getByRole('button', { name: 'Cancel' }).click();
  await c.close();
});

test('smallest phone (320 px) in Malay: nothing is wider than the screen', async ({ browser, baseURL }) => {
  const c = await browser.newContext({ ...devices['Pixel 7'], baseURL, viewport: { width: 320, height: 740 }, storageState: await context.storageState() });
  const p = await c.newPage();
  watch(p);
  await p.goto('/');
  await p.getByRole('button', { name: 'BM' }).click();
  await p.waitForLoadState('networkidle');
  for (const path of [...Object.values(NAV), '/profile']) {
    await p.goto(path);
    await p.waitForLoadState('networkidle');
    await p.waitForTimeout(700);
    // compare with 320, not innerWidth: innerWidth grows together with a page that is too wide
    const wide = await p.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('.topbar *, .page .card, .page .btn, .bottomnav *')]
        .filter((e) => e === document.documentElement ? e.scrollWidth > 320 : e.checkVisibility() && e.getBoundingClientRect().right > 320.5)
        .map((e) => `${e.tagName}.${e.getAttribute('class')}`),
    );
    expect(wide, path).toEqual([]);
    if (path === '/transactions') await shot('phone-320', p);
    // labels in the bottom bar must not run into each other
    const touching = await p.evaluate(() => {
      const text = [...document.querySelectorAll('.bottomnav a, .bottomnav label, .bottomnav button')].map((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        return { name: e.textContent.trim(), box: r.getBoundingClientRect() };
      }).filter((x) => x.name && x.box.width).sort((x, y) => x.box.left - y.box.left);
      return text.slice(1).filter((x, i) => x.box.left < text[i].box.right).map((x) => x.name);
    });
    expect(touching, path).toEqual([]);
  }
  await p.getByRole('button', { name: 'EN', exact: true }).click();
  await p.waitForLoadState('networkidle');
  await c.close();
});

test('reduced motion switches the animation off', async ({ browser, baseURL }) => {
  const c = await browser.newContext({ baseURL, reducedMotion: 'reduce', storageState: await context.storageState() });
  const p = await c.newPage();
  watch(p);
  await p.goto('/');
  await expect(p.locator('.kpi .value').nth(1)).toHaveText(/5,000\.00/);
  const running = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().duration > 1).length);
  expect(running).toBe(0);
  await c.close();
});

test('installable, with security headers, and nothing went wrong in the browser', async ({ request }) => {
  for (const url of ['/', '/sw.js', '/fixed']) {
    const h = (await request.get(url)).headers();
    expect(h['content-security-policy'], url).toContain("frame-ancestors 'none'");
    expect(h['x-content-type-options'], url).toBe('nosniff');
  }
  expect((await request.get('/sw.js')).headers()['cache-control']).toBe('no-cache');
  const m = await (await request.get('/manifest.webmanifest')).json();
  expect([m.name, m.display, m.icons.length]).toEqual(['Expenses Tracker', 'standalone', 2]);
  expect(await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))).toBe(true);
  expect(problems).toEqual([]);
});
