import { useApp } from './store';

// Progress of one instalment plan: 2 / 10 paid, months left, amount still to pay.
export default function Installment({ p, showName = true }) {
  const { t, fmt, lang } = useApp();
  const date =
    p.last_paid &&
    new Date(p.last_paid + 'T00:00').toLocaleDateString(lang === 'ms' ? 'ms-MY' : 'en-MY', { day: 'numeric', month: 'long', year: 'numeric' });
  const left = p.total_payments - p.paid_count;
  return (
    <div className="rank">
      <div className="rank-top">
        <span>{showName && `${p.category_icon} ${p.name}`}</span>
        <b>
          {p.paid_count} / {p.total_payments} {t('paidOf')}
        </b>
      </div>
      <div className="meter">
        <div style={{ width: `${Math.min(100, (p.paid_count / p.total_payments) * 100)}%` }} />
      </div>
      <small className="muted">
        {left <= 0
          ? `✓ ${t('finished')}${date ? `, ${date}` : ''}`
          : `${left === 1 ? t('monthLeft') : t('monthsLeft').replace('{n}', left)} · ${fmt(left * p.amount, p.currency.trim())} ${t('stillOwed')}`}
      </small>
    </div>
  );
}
