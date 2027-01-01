// Finds the total, date and shop name in text read from a receipt (free reader).
const MONTHS = {
  jan: 1,
  feb: 2,
  mar: 3,
  mac: 3,
  apr: 4,
  may: 5,
  mei: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  ogo: 8,
  ogos: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  okt: 10,
  nov: 11,
  dec: 12,
  dis: 12,
};
// 12.50, 1,234.50, 12,50 and "12. 50" (text recognition sometimes adds a space after the point)
const AMOUNT = /(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)(?:[.,]|\. )(\d{2})(?![\d])/g;
const TOTAL_WORDS =
  /\b(grand\s*total|jumlah\s*besar|nett?\s*total|net\s*amount|amount\s*due|total\s*(amount|due|payable|sales|rm|myr)?|jumlah|to\s*pay|perlu\s*dibayar)\b/i;
const STRONG_TOTAL = /\b(grand\s*total|jumlah\s*besar|nett?\s*total|net\s*amount|amount\s*due|total\s*(due|payable)|to\s*pay|perlu\s*dibayar)\b/i;
// Lines that are never the total. Tax and rounding words only count when they come first: "Total SST" and
// "Rounding" are not the total, but "Total (Incl. SST)" and "Total after rounding" are.
const NOT_TOTAL =
  /sub\s*-?\s*total|total\s*[:.-]*\s*(qty|quantity|items?|disc\w*|saving\w*|tax|sst|gst|cukai|service|rounding|pembundaran)\b|total\b.*\b(excl\w*|before)\b|\b(service\s*charge|change|baki|cash|tunai|tendered|discount|diskaun|qty)\b|^\W*(tax|gst|sst|cukai|rounding|pembundaran)\b/i;

// Lines whose amount is money handed over, not the bill.
const PAYMENT = /\b(cash|tunai|change|baki|tendered|visa|master\w*|card|kad|debit|credit|e-?wallet|tng)\b/i;
const amountsIn = (line) => [...line.matchAll(AMOUNT)].map((m) => Number(m[1].replace(/,/g, '') + '.' + m[2]));

function findTotal(lines) {
  const picks = [];
  lines.forEach((line, i) => {
    if (!TOTAL_WORDS.test(line) || NOT_TOTAL.test(line)) return;
    let nums = amountsIn(line);
    if (!nums.length && lines[i + 1] && !NOT_TOTAL.test(lines[i + 1])) nums = amountsIn(lines[i + 1]);
    if (nums.length) picks.push({ value: nums[nums.length - 1], strong: STRONG_TOTAL.test(line), i });
  });
  const strong = picks.filter((p) => p.strong);
  const best = (strong.length ? strong : picks).at(-1); // the last one is usually after rounding
  if (best) return { value: best.value, by: 'total' };
  const sub = lines
    .filter((l) => /sub\s*-?\s*total/i.test(l))
    .flatMap(amountsIn)
    .at(-1);
  if (sub) return { value: sub, by: 'subtotal' };
  const all = lines
    .filter((l) => !PAYMENT.test(l) && !/tax|sst|gst|rounding|pembundaran|disc/i.test(l))
    .flatMap(amountsIn)
    .filter((n) => n > 0 && n < 100000);
  return all.length ? { value: Math.max(...all), by: 'guess' } : { value: null, by: null };
}

function validDate(y, m, d, today) {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1 || y < 2000) return null;
  const iso = dt.toISOString().slice(0, 10);
  return iso <= today ? iso : null; // a receipt is never from the future
}

function findDate(text, today) {
  let m;
  const iso = /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g;
  while ((m = iso.exec(text))) {
    const d = validDate(+m[1], +m[2], +m[3], today);
    if (d) return d;
  }
  // Malaysian receipts write day first: 05/12/2026, 5-12-26
  const dmy = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})\b/g;
  while ((m = dmy.exec(text))) {
    let [day, mon] = [+m[1], +m[2]];
    if (mon > 12 && day <= 12) [day, mon] = [mon, day];
    const d = validDate(+m[3], mon, day, today);
    if (d) return d;
  }
  const words = /\b(\d{1,2})\s*([a-z]{3,4})[a-z]*[\s,-]*(\d{2,4})\b|\b([a-z]{3,4})[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/gi;
  while ((m = words.exec(text))) {
    const [day, mon, year] = m[1] ? [m[1], m[2], m[3]] : [m[5], m[4], m[6]];
    const mo = MONTHS[mon.toLowerCase()];
    if (mo) {
      const d = validDate(+year, mo, +day, today);
      if (d) return d;
    }
  }
  return null;
}

// Lines that are not the shop name: headings, contact details, addresses (start with a street word or hold a postcode), item and total lines.
const SKIP =
  /receipt|resit|invoice|invois|tax|cukai|\btel\b|phone|fax|www\.|@|\.com|^no[.:\s]|gst|sst|reg\b|address|welcome|selamat|thank|terima kasih|^(jalan|jln|lot|lorong|taman)\b|\b\d{5}\b|total|jumlah|qty|date|tarikh|time|masa|\d+[.,]\d{2}\b/i;
const titleCase = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(/&-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase()) : s);

const tidy = (s) =>
  s
    .replace(/[|_*=~#"“”‘’!]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[^\p{L}\d(]+|[^\p{L}\d)'’]+$/gu, '');
const key = (s) =>
  tidy(s)
    .toLowerCase()
    .replace(/[^\p{L}\d]/gu, '');

// The shop name is near the top. Photos often have noise there (logos, edges), so each candidate is scored:
// a real word helps, and a line that a second reading of the same photo also found (confirm) helps most.
function findMerchant(lines, confirm) {
  const seen = new Set(
    String(confirm || '')
      .split(/\r?\n/)
      .map(key)
      .filter(Boolean),
  );
  // The name sits above the address, phone number and items: stop at the first of those.
  const end = lines.findIndex((l, i) => i > 0 && /\b\d{5,6}\b|\btel\b|phone|\d+(?:[.,]|\. )\d{2}\b/i.test(l));
  const head = lines.slice(0, end > 0 ? Math.min(end, 10) : 10);
  const words = (s) =>
    new Set(
      tidy(s)
        .toLowerCase()
        .match(/\p{L}{4,}/gu) || [],
    );
  // The name is often printed twice (logo, then text): a line sharing words with other header lines is likely it.
  const shared = (i) => head.filter((o, j) => j !== i && [...words(o)].some((w) => words(head[i]).has(w))).length;
  let best = null;
  head.forEach((raw, pos) => {
    const line = tidy(raw);
    const letters = (line.match(/\p{L}/gu) || []).length;
    if (line.length < 3 || line.length > 45 || letters < 3 || letters / line.length < 0.6 || SKIP.test(line)) return;
    if (!/\p{L}{3,}/u.test(line)) return;
    const name = line
      .replace(/\((m|\d+-?\w?)\)|\b(sdn\.?\s*bhd\.?|berhad|bhd\.?)/gi, '')
      .replace(/\s+/g, ' ')
      .replace(/[\s,.-]+$/, '')
      .trim();
    if (name.length < 3) return;
    const score =
      (seen.has(key(line)) ? 0.75 : 0) +
      shared(pos) * 0.5 +
      (/\p{L}{4,}/u.test(name) ? 1 : 0) +
      Math.min(name.split(' ').length, 4) * 0.2 -
      pos * 0.15;
    if (!best || score > best.score) best = { name, score };
  });
  return best ? titleCase(best.name).slice(0, 60) : null;
}

// Only when the receipt says so; otherwise the form keeps your own currency.
function findCurrency(text) {
  if (/\bRM\s?\d|\bMYR\b|ringgit/i.test(text)) return 'MYR';
  if (/S\$|\bSGD\b|singapore/i.test(text)) return 'SGD';
  if (/US\$|\bUSD\b/.test(text)) return 'USD';
  if (/\bTHB\b|฿|thailand/i.test(text)) return 'THB';
  if (/\bIDR\b|\bRp\.?\s?\d|indonesia/i.test(text)) return 'IDR';
  return null;
}

// confirm: text from a second reading of the same photos, used to tell the shop name from noise.
module.exports = function parseReceipt(text, today, confirm) {
  const lines = String(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const total = findTotal(lines);
  return {
    merchant: findMerchant(lines, confirm),
    date: findDate(text, today),
    total: total.value,
    totalBy: total.by,
    currency: findCurrency(text),
    category: null,
  };
};
