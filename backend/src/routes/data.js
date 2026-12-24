// Per-user CSV export / import of transactions.
const router = require('express').Router();
const pool = require('../db');
const { getRate, toBase } = require('../rates');
const { MOVES, guardSavings } = require('../savings');
const v = require('../validate');
const { z, fail, parse } = v;

const HEAD = ['date', 'type', 'category', 'amount', 'currency', 'rate', 'note', 'payment_method', 'paid'];
const BATCH = 500;

// A text starting with = + - @ would run as a formula in a spreadsheet: a leading ' stops that. Import removes it again.
const guard = (s) => (/^[=+\-@\t\r]/.test(s) || /^'[=+\-@]/.test(s) ? `'${s}` : s);
const unguard = (s) => (/^'['=+\-@\t\r]/.test(s) ? s.slice(1) : s);
const esc = (x) => {
  const s = String(x ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let quoted = false;
  const endRow = () => {
    row.push(cur);
    cur = '';
    rows.push(row);
    row = [];
  };
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cur += c;
      else if (text[i + 1] === '"') {
        cur += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cur);
      cur = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else cur += c;
  }
  if (cur !== '' || row.length) endRow();
  return rows;
}

// Variable bills still waiting for their amount are left out: they have nothing to import.
router.get('/export', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.tx_date, t.type, COALESCE(c.name, s.name) AS category, t.amount, t.currency, t.rate_to_base, t.note, t.payment_method, t.paid
     FROM transactions t LEFT JOIN categories c ON c.id=t.category_id LEFT JOIN savings s ON s.id=t.saving_id
     WHERE t.user_id=$1 AND t.amount > 0 ORDER BY t.tx_date, t.id`,
    [req.user.id],
  );
  const line = (r) =>
    [
      r.tx_date,
      r.type,
      guard(r.category),
      r.amount,
      r.currency.trim(),
      Number(r.rate_to_base),
      guard(r.note),
      r.payment_method,
      r.paid ? 'yes' : 'no',
    ]
      .map(esc)
      .join(',');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="transactions.csv"');
  res.send('\uFEFF' + [HEAD.join(','), ...rows.map(line)].join('\n'));
});

const Row = z.object({
  date: v.date,
  type: z.enum(['income', 'expense', ...MOVES]), // for savings, the category column holds the saving's name
  category: v.text(60),
  amount: v.money,
  currency: v.currency,
  rate: v.rate,
  note: v.text(500),
  payment_method: v.method('cash'),
});
const same = (r) => [r.date, r.type, Number(r.amount).toFixed(2), r.currency, r.note].join('|');

// ?skip_duplicates=1 leaves out rows already saved (same date, type, amount, currency and note).
router.post('/import', async (req, res) => {
  if (typeof req.body !== 'string') throw fail('bad_csv');
  const lines = parseCsv(req.body);
  const head = (lines.shift() || []).map((h) => h.trim().toLowerCase());
  if (!['date', 'type', 'category', 'amount'].every((h) => head.includes(h))) throw fail('bad_csv');
  const base = req.user.base_currency;

  const good = [];
  const failed = [];
  for (const [i, cells] of lines.entries()) {
    if (cells.every((x) => x.trim() === '')) continue;
    const o = Object.fromEntries(head.map((h, k) => [h, (cells[k] ?? '').trim()]));
    try {
      const r = parse(Row, {
        ...o,
        date: o.date.slice(0, 10),
        type: o.type.toLowerCase(),
        category: unguard(o.category) || 'Other',
        note: unguard(o.note || ''),
        currency: o.currency || base,
      });
      r.rate = r.currency === base ? 1 : (r.rate ?? (await getRate(r.currency, base, r.date)));
      r.amount_base = toBase(r.amount, r.rate);
      r.paid = MOVES.includes(r.type) || !['no', 'false', '0'].includes((o.paid || '').toLowerCase());
      good.push(r);
    } catch (e) {
      if (!e.expose) throw e;
      failed.push(i + 2);
    }
  }

  const result = await pool.inTransaction(async (c) => {
    let rows = good;
    if (req.query.skip_duplicates === '1') {
      const old = await c.query('SELECT tx_date AS date, type, amount, currency, note FROM transactions WHERE user_id=$1', [req.user.id]);
      const seen = new Set(old.rows.map(same));
      rows = good.filter((r) => !seen.has(same(r)));
    }
    const cats = new Map();
    const key = (type, name) => `${type}|${name.toLowerCase()}`;
    for (const x of (await c.query('SELECT id, name, type FROM categories WHERE user_id=$1', [req.user.id])).rows)
      cats.set(key(x.type, x.name), x.id);
    const pots = new Map(
      (await c.query('SELECT id, name FROM savings WHERE user_id=$1', [req.user.id])).rows.map((x) => [x.name.toLowerCase(), x.id]),
    );
    for (const r of rows) {
      r.category_id = null;
      r.saving_id = null;
      if (MOVES.includes(r.type)) {
        const name = r.category.toLowerCase();
        if (!pots.has(name))
          pots.set(name, (await c.query('INSERT INTO savings(user_id,name) VALUES($1,$2) RETURNING id', [req.user.id, r.category])).rows[0].id);
        r.saving_id = pots.get(name);
        continue;
      }
      const k = key(r.type, r.category);
      if (!cats.has(k))
        cats.set(
          k,
          (await c.query('INSERT INTO categories(user_id,name,type) VALUES($1,$2,$3) RETURNING id', [req.user.id, r.category, r.type])).rows[0].id,
        );
      r.category_id = cats.get(k);
    }
    const insert = async () => {
      for (let i = 0; i < rows.length; i += BATCH) {
        const part = rows.slice(i, i + BATCH);
        const col = (f) => part.map((r) => r[f]);
        await c.query(
          `INSERT INTO transactions(user_id,type,category_id,amount,currency,rate_to_base,amount_base,tx_date,note,payment_method,paid,saving_id)
         SELECT $1, * FROM unnest($2::text[],$3::int[],$4::numeric[],$5::text[],$6::numeric[],$7::numeric[],$8::date[],$9::text[],$10::text[],$11::bool[],$12::int[])`,
          [
            req.user.id,
            col('type'),
            col('category_id'),
            col('amount'),
            col('currency'),
            col('rate'),
            col('amount_base'),
            col('date'),
            col('note'),
            col('payment_method'),
            col('paid'),
            col('saving_id'),
          ],
        );
      }
    };
    await guardSavings(
      c,
      req.user.id,
      rows.map((r) => r.saving_id),
      insert,
    );
    return { imported: rows.length, skipped: good.length - rows.length };
  });
  res.json({ ...result, failed });
});

module.exports = router;
