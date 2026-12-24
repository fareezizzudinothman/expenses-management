import Icon from './Icon';
import { CountUp } from './motion';
import { useApp } from './store';
import { progress } from './savings';

// Amount, bar and "how much a month" of one saving (Savings page and dashboard).
export default function SavingProgress({ s }) {
  const { t, fmt, lang } = useApp();
  const p = progress(s);
  const date =
    s.target_date &&
    new Date(s.target_date + 'T00:00').toLocaleDateString(lang === 'ms' ? 'ms-MY' : 'en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className="saving">
      <div className="saving-top">
        <span>
          <b>
            <CountUp value={s.saved} format={fmt} />
          </b>
          {s.target && <span className="muted"> / {fmt(s.target)}</span>}
        </span>
        {p.pct !== null && <b>{p.pct}%</b>}
      </div>
      {p.pct !== null && (
        <div className="meter" style={{ '--c': s.color }}>
          <div style={{ width: p.pct + '%' }} />
        </div>
      )}
      <small className={p.late ? 'warn' : 'muted'}>
        {p.pct === null && t('noTarget')}
        {p.done && (
          <span className="pos">
            <Icon n="check" size={14} /> {t('targetReached')}
          </span>
        )}
        {p.late && t('targetLate').replace('{d}', date).replace('{a}', fmt(p.left))}
        {p.perMonth && t('perMonthNeeded').replace('{a}', fmt(p.perMonth)).replace('{d}', date)}
        {p.left > 0 && !s.target_date && t('leftToSave').replace('{a}', fmt(p.left))}
      </small>
    </div>
  );
}
