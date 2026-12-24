import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from './api';
import { useApp } from './store';
import Installment from './Installment';
import PayControl from './PayControl';
import Icon from './Icon';
import { sign, tone } from './savings';
import { monthNow, today, DATA_CHANGED } from './currencies';

// A tab on the right edge of every page. It opens a panel with what is due this month, instalments and
// recent transactions. Clicking or tapping anywhere outside it (or Esc) closes it.
export default function SidePanel() {
  const { t, fmt, lang } = useApp();
  const [open, setOpen] = useState(false);
  const [d, setD] = useState(null);
  const [plans, setPlans] = useState([]);
  const [tick, setTick] = useState(0);
  const { pathname } = useLocation();
  // The tab can be dragged up or down; its place is kept (as a share of the screen height) on this device.
  const [ratio, setRatio] = useState(() => {
    const v = parseFloat(localStorage.sidePanelTabY);
    return v >= 0 && v <= 1 ? v : 0.3;
  });
  const [, redraw] = useState(0);
  const drag = useRef(null);
  const dragged = useRef(false); // the click that follows a drag must not open the panel
  useEffect(() => {
    const h = () => redraw((x) => x + 1);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  const TAB = 56;
  const limits = () => {
    const bar = document.querySelector('.bottomnav');
    const bottomBar = bar && getComputedStyle(bar).display !== 'none' ? bar.offsetHeight + 24 : 16; // stays above the phone's bottom bar
    return [70, Math.max(70, window.innerHeight - TAB - bottomBar)]; // and below the top bar
  };
  const [minY, maxY] = limits();
  const top = Math.round(minY + ratio * (maxY - minY));
  function down(e) {
    drag.current = { y: e.clientY, top, moved: false };
    dragged.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const g = drag.current;
    if (!g) return;
    const dy = e.clientY - g.y;
    if (!g.moved && Math.abs(dy) < 6) return; // a small wobble is still a tap
    g.moved = true;
    const y = Math.min(maxY, Math.max(minY, g.top + dy));
    setRatio(maxY > minY ? (y - minY) / (maxY - minY) : 0);
  }
  function up() {
    const g = drag.current;
    drag.current = null;
    if (!g) return;
    if (g.moved) {
      localStorage.sidePanelTabY = String(ratio);
      dragged.current = true;
    }
  }
  // Opening on click (not on finger lift) so a phone's follow-up click cannot land on the backdrop and close it.
  function click() {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    setOpen(true);
  }
  const locale = lang === 'ms' ? 'ms-MY' : 'en-MY';
  const day = (s) => new Date(s.slice(0, 10) + 'T00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' });

  useEffect(() => {
    const h = () => setTick((x) => x + 1);
    window.addEventListener(DATA_CHANGED, h);
    return () => window.removeEventListener(DATA_CHANGED, h);
  }, []);
  // Loaded on every page change too, so the count on the tab stays right.
  useEffect(() => {
    let live = true;
    Promise.all([api('/dashboard?month=' + monthNow()), api('/recurring')])
      .then(([a, b]) => {
        if (!live) return;
        setD(a);
        setPlans(b.filter((x) => x.total_payments && x.paid_count < x.total_payments));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [tick, pathname]);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const key = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);

  const due = d?.pending.length || 0;

  return (
    <>
      <button
        className={'sp-tab' + (open ? ' hidden' : '')}
        style={{ top }}
        aria-label={t('quickView')}
        aria-expanded={open}
        title={t('dragHint')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onClick={click}
      >
        <Icon n="panel" size={20} />
        {due > 0 && <b className="sp-badge">{due}</b>}
      </button>
      {open && <div className="sp-back" onClick={() => setOpen(false)} />}
      <aside className={'side-panel' + (open ? ' open' : '')} aria-hidden={!open}>
        <div className="sp-head">
          <h2>{t('quickView')}</h2>
          <button className="btn sm icon-only" aria-label={t('close')} onClick={() => setOpen(false)}>
            <Icon n="close" size={16} />
          </button>
        </div>
        <p className="muted small sp-hint">
          <Icon n="hint" size={15} /> {t('panelHint')}
        </p>
        {d && (
          <>
            <section className="sp-sec">
              <div className="card-head">
                <h3>{t('upcoming')}</h3>
                <Link to="/fixed">{t('viewAll')}</Link>
              </div>
              {d.pending.length === 0 && <p className="muted">✓ {t('allPaid')}</p>}
              {d.pending.map((r) => (
                <div className="list-item pending" key={r.id}>
                  <span className="cat-icon" style={{ '--tint': r.category_color }}>
                    {r.category_icon}
                  </span>
                  <div className="grow">
                    <b>{r.note}</b>
                    <div className="muted small">
                      {r.tx_date < today() ? <span className="unpaid">{t('overdue')}</span> : t('due')} {day(r.tx_date)}
                    </div>
                  </div>
                  <div className="sp-right">
                    {!r.variable && (
                      <b className={r.type === 'income' ? 'pos' : ''}>
                        {r.type === 'income' ? '+' : '−'}
                        {fmt(r.amount, r.currency.trim())}
                      </b>
                    )}
                    <PayControl key={r.id + ':' + r.amount} row={r} compact />
                  </div>
                </div>
              ))}
            </section>
            <section className="sp-sec">
              <div className="card-head">
                <h3>{t('installments')}</h3>
                <Link to="/fixed">{t('viewAll')}</Link>
              </div>
              {plans.length === 0 && <p className="muted">{t('none')}</p>}
              {plans.map((p) => (
                <Installment key={p.id} p={p} />
              ))}
            </section>
            <section className="sp-sec">
              <div className="card-head">
                <h3>{t('recent')}</h3>
                <Link to="/transactions">{t('viewAll')}</Link>
              </div>
              {d.recent.length === 0 && <p className="muted">{t('none')}</p>}
              {d.recent.map((r) => (
                <div className="list-item" key={r.id}>
                  <span className="cat-icon" style={{ '--tint': r.category_color }}>
                    {r.category_icon}
                  </span>
                  <div className="grow">
                    <b>{r.category_name}</b>
                    <div className="muted small">
                      {day(r.tx_date)}
                      {r.note && ` · ${r.note}`}
                    </div>
                  </div>
                  <b className={r.type === 'expense' ? '' : tone(r.type)}>
                    {sign(r.type)}
                    {fmt(r.amount, r.currency.trim())}
                  </b>
                </div>
              ))}
            </section>
          </>
        )}
      </aside>
    </>
  );
}
