import { monthNow, today } from './currencies';

// Money into or out of a saving. It changes the balance, but is neither income nor expense.
export const isMove = (type) => type === 'saving' || type === 'withdraw';
// How an amount is shown in a list: money coming into the balance is +, the rest is −.
export const sign = (type) => (type === 'income' || type === 'withdraw' ? '+' : '−');
export const tone = (type) => (isMove(type) ? 'save' : type === 'income' ? 'pos' : 'neg');

const months = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));

// Progress of one saving. perMonth: what to put in each month, this month included, to be on time.
export function progress(s) {
  if (!s.target) return { pct: null };
  const left = Math.max(Math.round((s.target - s.saved) * 100) / 100, 0);
  const late = !!s.target_date && s.target_date < today();
  return {
    pct: Math.floor(Math.min(100, (s.saved / s.target) * 100)),
    left,
    done: left === 0,
    late: late && left > 0,
    perMonth: s.target_date && !late && left > 0 ? Math.ceil((left / (months(s.target_date) - months(monthNow()) + 1)) * 100) / 100 : null,
  };
}
