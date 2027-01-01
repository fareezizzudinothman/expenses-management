// Exchange rates from Frankfurter v2 (free, no key). Rate = 1 `from` in `to`.
const { today } = require('./dates');
const { fail, round2, MAX } = require('./validate');

const URL_BASE = process.env.RATES_URL || 'https://api.frankfurter.dev/v2/rates';
const cache = new Map();

async function getRate(from, to, date) {
  from = from.trim().toUpperCase();
  to = to.trim().toUpperCase();
  if (from === to) return 1;
  const now = today();
  if (date > now) date = now; // no rates for the future: use today's
  const key = `${date}|${from}|${to}`;
  if (cache.has(key)) return cache.get(key);
  let rate;
  try {
    const r = await fetch(`${URL_BASE}?date=${date}&base=${from}&quotes=${to}`, { signal: AbortSignal.timeout(8000) });
    const body = r.ok ? await r.json() : [];
    rate = Array.isArray(body) ? Number(body.find((x) => x.quote === to)?.rate) : 0;
  } catch (e) {
    console.error('exchange rate', from, to, date, e.message);
  }
  if (!(rate > 0)) throw fail('rate_unavailable', 502);
  if (cache.size > 5000) cache.clear();
  cache.set(key, rate);
  return rate;
}

function toBase(amount, rate) {
  const n = round2(Number(amount) * Number(rate));
  if (n > MAX) throw fail('invalid_input');
  return n;
}

module.exports = { getRate, toBase };
