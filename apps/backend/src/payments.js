// Payment methods, in the order the app lists them.
const PAY = ['cash', 'debit_card', 'credit_card', 'qr_pay', 'ewallet', 'shopeepay', 'tiktokpay', 'transfer'];
const OLD = { card: 'debit_card' }; // names used before, e.g. in older CSV exports

const payment = (v, fallback) => {
  const k = String(v || '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
  return PAY.includes(k) ? k : OLD[k] || fallback;
};

module.exports = { PAY, payment };
