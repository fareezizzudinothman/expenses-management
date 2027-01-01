export const CURRENCIES = [
  'MYR',
  'USD',
  'SGD',
  'EUR',
  'GBP',
  'JPY',
  'AUD',
  'CNY',
  'IDR',
  'THB',
  'INR',
  'SAR',
  'BND',
  'HKD',
  'KRW',
  'AED',
  'NZD',
  'CAD',
  'PHP',
  'VND',
];
export const PAYMENTS = ['cash', 'debit_card', 'credit_card', 'qr_pay', 'ewallet', 'shopeepay', 'tiktokpay', 'transfer'];
export const today = () => new Date().toLocaleDateString('en-CA');
export const monthNow = () => today().slice(0, 7); // local time, not UTC
export const shiftMonth = (m, n) => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
// Pages listen for this to reload after something is paid elsewhere (e.g. in the side panel).
export const DATA_CHANGED = 'data-changed';
export const dataChanged = () => window.dispatchEvent(new Event(DATA_CHANGED));
