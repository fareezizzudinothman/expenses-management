import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useApp } from './store';
import { dataChanged } from './currencies';
import PayControl from './PayControl';
import Icon from './Icon';
import { toast } from './Feedback';

// Checklist under the History filters for the chosen month: fixed and variable expenses, not paid and paid.
// Click a not-paid item to tick it paid (a variable one needs its amount first); click a paid one to undo.
// Starts closed every time; the user opens it.
export default function FixedStatus({ month }) {
  const { t, fmt, lang } = useApp();
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const h = () => setTick((x) => x + 1);
    window.addEventListener('data-changed', h);
    return () => window.removeEventListener('data-changed', h);
  }, []);
  useEffect(() => {
    let live = true;
    api('/transactions/fixed-status?month=' + month)
      .then((r) => live && setRows(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [month, tick]);
  if (!rows || !rows.length) return null;

  const locale = lang === 'ms' ? 'ms-MY' : 'en-MY';
  const day = (d) => new Date(d.slice(0, 10) + 'T00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' });
  const monthName = (m) => new Date(m + '-01T00:00').toLocaleDateString(locale, { month: 'long' });
  const unpaid = rows.filter((r) => !r.paid),
    paid = rows.filter((r) => r.paid);
  const sum = (list) => list.reduce((s, r) => s + Number(r.amount_base), 0);
  const by = (list, g) => list.filter((r) => r.grp === g);
  const counted = rows.filter((r) => r.grp !== 'earlier_unpaid');
  const share = Math.round((counted.filter((r) => r.paid).length / (counted.length || 1)) * 100);

  return (
    <section className="card fixed-status">
      <button type="button" className="fs-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="kpi-icon">
          <Icon n="calendar" />
        </span>
        <h3>{t('fixedVarThisMonth')}</h3>
        <span className="fs-sum">
          <span className="pos">
            <Icon n="check" size={15} /> {paid.length} · {fmt(sum(paid))}
          </span>
          <span className={unpaid.length ? 'unpaid' : 'muted'}>
            <Icon n="clock" size={13} /> {unpaid.length}
          </span>
        </span>
        <span className={'fs-caret' + (open ? ' up' : '')}>
          <Icon n="down" />
        </span>
      </button>
      <div className="meter ok" title={`${share}%`}>
        <div style={{ width: share + '%' }} />
      </div>
      {open && (
        <p className="muted small fs-hint">
          <Icon n="hint" size={15} /> {t('checklistHint')}
        </p>
      )}
      {open && (
        <div className="fs-cols">
          <div>
            <h4>
              {t('notPaid')} ({unpaid.length})
            </h4>
            {!unpaid.length && <p className="muted small">✓ {t('allPaid')}</p>}
            <Group
              title={t('fs_earlierUnpaid')}
              items={by(unpaid, 'earlier_unpaid')}
              render={(r) => <Item key={r.id} r={r} day={day} monthName={monthName} fmt={fmt} t={t} />}
            />
            <Group
              title={t('fs_fixed')}
              items={by(unpaid, 'fixed')}
              render={(r) => <Item key={r.id} r={r} day={day} monthName={monthName} fmt={fmt} t={t} />}
            />
            <Group
              title={t('fs_variable')}
              items={by(unpaid, 'variable')}
              render={(r) => <Item key={r.id} r={r} day={day} monthName={monthName} fmt={fmt} t={t} />}
            />
          </div>
          <div>
            <h4>
              {t('paidList')} ({paid.length})
            </h4>
            {!paid.length && <p className="muted small">{t('none')}</p>}
            <Group
              title={t('fs_fixed')}
              items={by(paid, 'fixed')}
              render={(r) => <Item key={r.id} r={r} day={day} monthName={monthName} fmt={fmt} t={t} />}
            />
            <Group
              title={t('fs_variable')}
              items={by(paid, 'variable')}
              render={(r) => <Item key={r.id} r={r} day={day} monthName={monthName} fmt={fmt} t={t} />}
            />
            <Group
              title={t('fs_earlierPaid')}
              items={by(paid, 'earlier_paid')}
              render={(r) => <Item key={r.id} r={r} day={day} monthName={monthName} fmt={fmt} t={t} />}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function Group({ title, items, render }) {
  if (!items.length) return null;
  return (
    <div className="fs-group">
      <div className="fs-gtitle">
        {title} · {items.length}
      </div>
      {items.map(render)}
    </div>
  );
}

function Item({ r, day, monthName, fmt, t }) {
  const amountBox = useRef();
  const [busy, setBusy] = useState(false);
  async function click() {
    if (busy) return;
    if (!r.paid && r.variable) {
      amountBox.current?.focus();
      return;
    } // a variable expense needs its amount first
    setBusy(true);
    try {
      await api(`/transactions/${r.id}/${r.paid ? 'unpay' : 'pay'}`, { method: 'PUT', body: {} });
      dataChanged();
    } catch (x) {
      toast(t(x.message), true);
    } finally {
      setBusy(false);
    }
  }
  const earlier = r.grp.startsWith('earlier');
  const sub = r.paid ? `✓ ${t('paidOn').replace('{d}', day(r.tx_date))}` : `${t('due')} ${day(r.tx_date)}`;
  return (
    <div className={'fs-item' + (r.paid ? ' is-paid' : '') + (busy ? ' busy' : '')}>
      <button
        type="button"
        className="fs-check"
        onClick={click}
        aria-pressed={r.paid}
        title={t(r.paid ? 'fs_undo' : r.variable ? 'fs_enterAmount' : 'markPaid')}
      >
        <span className="fs-box">{r.paid && <Icon n="check" size={14} />}</span>
        <span className="cat-icon" style={{ '--tint': r.category_color }}>
          {r.category_icon}
        </span>
        <span className="grow">
          <b>{r.note}</b>
          <span className="muted small">
            {sub}
            {earlier && ` · ${t('forMonth').replace('{m}', monthName(r.recurring_month))}`}
            {r.variable && ` · ${t('fs_variableTag')}`}
          </span>
        </span>
        {(r.paid || !r.variable) && <b className="fs-amt">{fmt(r.amount, r.currency.trim())}</b>}
      </button>
      {!r.paid && r.variable && <PayControl row={{ ...r, type: 'expense' }} inputRef={amountBox} compact />}
    </div>
  );
}
