import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { api } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import Icon from '../Icon';
import SavingProgress from '../SavingProgress';
import { CountUp, Skeleton, reducedMotion } from '../motion';
import { monthNow, today, shiftMonth, DATA_CHANGED } from '../currencies';

const daysIn = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(y, mo, 0).getDate();
};
const axis = { stroke: 'var(--chart-axis)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false };

function ChartTip({ active, payload, label, title, fmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tip">
      <div className="muted">{title(label)}</div>
      {payload
        .filter((p) => p.value != null)
        .map((p) => (
          <div className="tip-row" key={p.dataKey}>
            <i style={{ background: p.color }} />
            <b>{fmt(p.value)}</b>
            <span>{p.name}</span>
          </div>
        ))}
    </div>
  );
}

// One ring: each part is an arc, with a 2px gap between parts. Hover a part (or read the legend) for its numbers.
function Donut({ title, parts, center, centerSub, fmt, extra }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const R = 40,
    C = 2 * Math.PI * R,
    gap = parts.filter((p) => p.value > 0).length > 1 ? 2 : 0;
  let at = 0;
  return (
    <section className="card donut-card">
      <h3>{title}</h3>
      <div className="donut">
        <svg viewBox="0 0 100 100" role="img" aria-label={`${title}: ${parts.map((p) => `${p.label} ${pct(p.value, total)}`).join(', ')}`}>
          <circle cx="50" cy="50" r={R} className="donut-track" />
          {total > 0 &&
            parts.map((p) => {
              const len = (p.value / total) * C;
              const arc = (
                <circle
                  key={p.label}
                  cx="50"
                  cy="50"
                  r={R}
                  stroke={p.color}
                  className="donut-arc"
                  style={{ '--c': C }}
                  strokeDasharray={`${Math.max(len - gap, 0.01)} ${C}`}
                  strokeDashoffset={-at}
                  transform="rotate(-90 50 50)"
                >
                  <title>{`${p.label}: ${pct(p.value, total)} · ${fmt(p.value)}`}</title>
                </circle>
              );
              at += len;
              return arc;
            })}
        </svg>
        <div className="donut-center">
          <b>{total > 0 ? center : '–'}</b>
          <span>{total > 0 ? centerSub : ''}</span>
        </div>
      </div>
      <ul className="donut-legend">
        {parts.map((p) => (
          <li key={p.label} title={`${p.label}: ${fmt(p.value)}`}>
            <i style={{ background: p.color }} />
            <span className="lg-name">{p.label}</span>
            <b>{pct(p.value, total)}</b>
            <span className="lg-amt">{fmt(p.value)}</span>
          </li>
        ))}
        {extra}
      </ul>
    </section>
  );
}
const pct = (v, total) => (total > 0 ? Math.round((v / total) * 100) + '%' : '0%');

// The row of three rings under the totals: always one line, also on phones.
function Donuts({ d, fmt, t }) {
  const over = Math.max(d.expense - d.income, 0);
  const saved = Math.min(Math.max(d.saved, 0), Math.max(d.income - d.expense, 0));
  const spentShare = d.income > 0 ? Math.round((d.expense / d.income) * 100) : null;
  const cats = d.by_category.slice(0, 4).map((c) => ({ label: `${c.icon} ${c.name}`, value: c.total, color: c.color }));
  const rest = d.by_category.slice(4).reduce((s, c) => s + c.total, 0);
  if (rest > 0) cats.push({ label: t('d_other'), value: rest, color: 'var(--chart-context)' });
  const top = d.by_category[0];
  const daily = Math.max(d.expense - d.fixed_expense, 0);
  return (
    <div className="donuts dash-row">
      <Donut
        title={t('d_spentSaved')}
        fmt={fmt}
        parts={
          d.income > 0
            ? [
                { label: t('d_spent'), value: Math.min(d.expense, d.income), color: 'var(--chart-expense)' },
                ...(saved > 0 ? [{ label: t('savings'), value: saved, color: 'var(--chart-saving)' }] : []),
                { label: t('d_left'), value: Math.max(d.income - d.expense - saved, 0), color: 'var(--chart-income)' },
              ]
            : [{ label: t('d_spent'), value: d.expense, color: 'var(--chart-expense)' }]
        }
        center={spentShare === null ? '–' : spentShare + '%'}
        centerSub={spentShare === null ? t('d_noIncome') : t('d_ofIncome')}
        extra={
          d.income === 0 ? (
            <li className="muted">{t('d_noIncome')}</li>
          ) : (
            over > 0 && (
              <li className="neg">
                {t('d_over')} {fmt(over)}
              </li>
            )
          )
        }
      />
      <Donut title={t('d_category')} fmt={fmt} parts={cats} center={top ? pct(top.total, d.expense) : '–'} centerSub={top ? top.name : ''} />
      <Donut
        title={t('d_fixedDaily')}
        fmt={fmt}
        parts={[
          { label: t('d_fixed'), value: d.fixed_expense, color: 'var(--chart-fixed)' },
          { label: t('d_daily'), value: daily, color: 'var(--chart-expense)' },
        ]}
        center={pct(d.fixed_expense, d.expense)}
        centerSub={t('d_fixed').toLowerCase()}
      />
    </div>
  );
}

// A chart card with a legend and a table view of the same numbers.
function ChartCard({ title, series, rows, head, rowLabel, fmt, t, children }) {
  const [table, setTable] = useState(false);
  return (
    <section className="card">
      <div className="card-head">
        <h3>{title}</h3>
        <button className="link-btn" onClick={() => setTable(!table)}>
          {t(table ? 'showChart' : 'showTable')}
        </button>
      </div>
      {table ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{head}</th>
                {series.map((s) => (
                  <th className="num" key={s.key}>
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{rowLabel(r)}</td>
                  {series.map((s) => (
                    <td className="num" key={s.key}>
                      {r[s.key] == null ? '–' : fmt(r[s.key])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="legend">
            {series.map((s) => (
              <span key={s.key}>
                <i className={s.line ? 'line' : ''} style={{ background: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
          <div className="plot">{children}</div>
        </>
      )}
    </section>
  );
}

function RankedBars({ items, fmt, t }) {
  if (!items.length) return <p className="muted">{t('none')}</p>;
  const max = Math.max(...items.map((i) => i.total));
  const sum = items.reduce((s, i) => s + i.total, 0);
  return items.map((i) => (
    <div className="rank" key={i.label}>
      <div className="rank-top">
        <span>{i.label}</span>
        <span>
          <b>{fmt(i.total)}</b> <small className="muted">{Math.round((i.total / sum) * 100)}%</small>
        </span>
      </div>
      <div className="rank-bar" style={{ width: `${(i.total / max) * 100}%` }} />
    </div>
  ));
}

function Delta({ now, before, upIsGood, label, t }) {
  if (!before) return <div className="sub">{t('noCompare')}</div>;
  const pct = Math.round(((now - before) / before) * 100);
  const cls = pct === 0 ? '' : pct > 0 === upIsGood ? 'pos' : 'neg';
  return (
    <div className="sub">
      <b className={cls}>
        {pct > 0 ? '▲' : pct < 0 ? '▼' : ''} {Math.abs(pct)}%
      </b>{' '}
      {label}
    </div>
  );
}

export default function Dashboard() {
  const { t, fmt, user, lang } = useApp();
  const [month, setMonth] = useState(monthNow());
  const [d, setD] = useState(null);
  const [budgets, setBudgets] = useState([]);
  const [reload, setReload] = useState(0);
  const [err, setErr] = useState('');

  useEffect(() => {
    let stale = false;
    setErr('');
    Promise.all([api('/dashboard?month=' + month), api('/budgets?month=' + month)])
      .then(([a, b]) => {
        if (!stale) {
          setD(a);
          setBudgets(b);
        }
      })
      .catch((e) => {
        if (!stale) setErr(e.message);
      });
    return () => {
      stale = true;
    };
  }, [month, reload]);
  useEffect(() => {
    const h = () => setReload((x) => x + 1);
    window.addEventListener(DATA_CHANGED, h);
    return () => window.removeEventListener(DATA_CHANGED, h);
  }, []);

  if (!d) return err ? <div className="error">{t(err)}</div> : <Skeleton cards={4} className="kpis" />;

  const locale = lang === 'ms' ? 'ms-MY' : 'en-MY';
  const monthName = (m, o) => new Date(m + '-01T00:00').toLocaleDateString(locale, o);
  const shown = d.month;
  const prev = shiftMonth(shown, -1);
  const isCurrent = shown === monthNow();
  const lastDay = isCurrent ? Number(today().slice(8)) : daysIn(shown);

  // The running month is compared with the same days of last month, a finished one with all of it.
  const prevTotal = (k) => d.daily.filter((r) => r.month === prev && (!isCurrent || r.day <= lastDay)).reduce((s, r) => s + r[k], 0);
  const vs = t(isCurrent ? 'vsPeriod' : 'vsMonth');
  const balance = d.income - d.expense - d.saved; // money put into savings is set aside, not spent

  const spent = (m, day) => d.daily.find((r) => r.month === m && r.day === day)?.expense || 0;
  const lastSpendDay = Math.max(lastDay, ...d.daily.filter((r) => r.month === shown).map((r) => r.day));
  let a = 0,
    b = 0;
  const pace = Array.from({ length: Math.max(daysIn(shown), daysIn(prev)) }, (_, i) => {
    const day = i + 1;
    a += spent(shown, day);
    b += spent(prev, day);
    return { day, current: day <= lastSpendDay && day <= daysIn(shown) ? a : null, previous: day <= daysIn(prev) ? b : null };
  });

  const short = (v) => new Intl.NumberFormat(locale, { notation: v >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(v);
  const flow = [
    { key: 'income', name: t('income'), color: 'var(--chart-income)' },
    { key: 'expense', name: t('expense'), color: 'var(--chart-expense)' },
  ];
  const paceSeries = [
    { key: 'current', name: monthName(shown, { month: 'long' }), color: 'var(--chart-expense)', line: true },
    { key: 'previous', name: monthName(prev, { month: 'long' }), color: 'var(--chart-context)', line: true },
  ];
  const empty = !d.recent.length && !d.pending.length && !d.savings.length;

  return (
    <div className={month !== shown && !err ? 'refetching' : ''}>
      <div className="page-head">
        <div>
          <h1>
            {t('hello')}, {user.username} <HelpButton page="dashboard" />
          </h1>
          <span className="muted">{monthName(shown, { month: 'long', year: 'numeric' })}</span>
        </div>
        <div className="spacer" />
        <div className="month-nav">
          <button className="btn" aria-label={t('prevMonth')} onClick={() => setMonth(shiftMonth(month, -1))}>
            <Icon n="prev" />
          </button>
          <input type="month" aria-label={t('month')} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <button className="btn" aria-label={t('nextMonth')} onClick={() => setMonth(shiftMonth(month, 1))}>
            <Icon n="next" />
          </button>
        </div>
      </div>
      <HelpNote page="dashboard" />
      {err && <p className="error">{t(err)}</p>}

      {empty ? (
        <div className="card empty">
          <span className="empty-icon">
            <Icon n="wallet" size={34} />
          </span>
          <h2>{t('welcome')}</h2>
          <p className="muted">{t('welcomeHint')}</p>
        </div>
      ) : (
        <>
          <div className="kpis">
            <div className="card kpi hero">
              <div className="label">{t('balance')}</div>
              <div className="value">
                <CountUp value={balance} format={fmt} />
              </div>
              {d.income > 0 && balance >= 0 && (
                <>
                  <div className="hero-bar">
                    <div style={{ width: `${Math.min(100, (balance / d.income) * 100)}%` }} />
                  </div>
                  <div className="sub">
                    {Math.round((balance / d.income) * 100)}% {t('incomeLeft')}
                  </div>
                </>
              )}
              {d.saved !== 0 && <div className="sub">{t(d.saved > 0 ? 'intoSavings' : 'outOfSavings').replace('{a}', fmt(Math.abs(d.saved)))}</div>}
            </div>
            <div className="card kpi">
              <div className="label">
                <span className="kpi-icon" style={{ '--tint': 'var(--chart-income)' }}>
                  <Icon n="income" />
                </span>
                {t('income')}
              </div>
              <div className="value">
                <CountUp value={d.income} format={fmt} />
              </div>
              <Delta now={d.income} before={prevTotal('income')} upIsGood label={vs} t={t} />
            </div>
            <div className="card kpi">
              <div className="label">
                <span className="kpi-icon" style={{ '--tint': 'var(--chart-expense)' }}>
                  <Icon n="expense" />
                </span>
                {t('expense')}
              </div>
              <div className="value">
                <CountUp value={d.expense} format={fmt} />
              </div>
              <Delta now={d.expense} before={prevTotal('expense')} upIsGood={false} label={vs} t={t} />
            </div>
            <div className="card kpi">
              <div className="label">
                <span className="kpi-icon">
                  <Icon n="average" />
                </span>
                {t('dailyAvg')}
              </div>
              <div className="value">
                <CountUp value={d.expense / lastDay} format={fmt} />
              </div>
              <div className="sub">{t('perDays').replace('{n}', lastDay)}</div>
            </div>
          </div>

          <Donuts d={d} fmt={fmt} t={t} />

          {d.savings.length > 0 && (
            <section className="card dash-row dash-savings">
              <div className="card-head">
                <h3>
                  {t('savings')} <span className="muted">· {fmt(d.savings.reduce((x, s) => x + s.saved, 0))}</span>
                </h3>
                <Link to="/savings">{t('viewAll')}</Link>
              </div>
              <div className="saving-grid">
                {d.savings.map((s) => (
                  <div key={s.id}>
                    <div className="saving-name">
                      {s.icon} {s.name}
                    </div>
                    <SavingProgress s={s} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid g2 dash-row">
            <ChartCard
              title={`${t('cashflow')}, ${t('last6').toLowerCase()}`}
              series={flow}
              rows={d.series}
              head={t('month')}
              rowLabel={(r) => monthName(r.month, { month: 'short', year: 'numeric' })}
              fmt={fmt}
              t={t}
            >
              <ResponsiveContainer>
                <BarChart data={d.series} barGap={2} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="month" {...axis} tickFormatter={(m) => monthName(m, { month: 'short' })} />
                  <YAxis {...axis} axisLine={false} width={48} tickFormatter={short} />
                  <Tooltip
                    cursor={{ fill: 'var(--chart-grid)', opacity: 0.5 }}
                    content={<ChartTip fmt={fmt} title={(m) => monthName(m, { month: 'long', year: 'numeric' })} />}
                  />
                  {flow.map((s) => (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      name={s.name}
                      fill={s.color}
                      maxBarSize={26}
                      radius={[7, 7, 2, 2]}
                      isAnimationActive={!reducedMotion()}
                      animationDuration={800}
                      animationEasing="ease-out"
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <section className="card">
              <div className="card-head">
                <h3>{t('byCategory')}</h3>
              </div>
              <RankedBars fmt={fmt} t={t} items={d.by_category.map((c) => ({ label: `${c.icon} ${c.name}`, total: c.total }))} />
            </section>
          </div>

          <div className="grid g2 dash-row">
            <ChartCard title={t('spendPace')} series={paceSeries} rows={pace} head={t('day')} rowLabel={(r) => r.day} fmt={fmt} t={t}>
              <ResponsiveContainer>
                <LineChart data={pace} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
                  <XAxis dataKey="day" {...axis} ticks={[1, 5, 10, 15, 20, 25, 30]} interval={0} />
                  <YAxis {...axis} axisLine={false} width={48} tickFormatter={short} />
                  <Tooltip cursor={{ stroke: 'var(--chart-axis)' }} content={<ChartTip fmt={fmt} title={(n) => `${t('day')} ${n}`} />} />
                  {[...paceSeries].reverse().map((s) => (
                    <Line
                      key={s.key}
                      dataKey={s.key}
                      name={s.name}
                      stroke={s.color}
                      strokeWidth={3}
                      strokeLinecap="round"
                      dot={false}
                      activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }}
                      isAnimationActive={!reducedMotion()}
                      animationDuration={800}
                      animationEasing="ease-out"
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <section className="card">
              <div className="card-head">
                <h3>{t('budgetStatus')}</h3>
                <Link to="/budgets">{t(budgets.length ? 'viewAll' : 'setBudget')}</Link>
              </div>
              {budgets.length === 0 && <p className="muted">{t('none')}</p>}
              {budgets.map((x) => {
                const r = x.spent / x.amount,
                  st = r > 1 ? 'over' : r >= 0.8 ? 'near' : 'ok';
                return (
                  <div className="rank" key={x.id}>
                    <div className="rank-top">
                      <span>
                        {x.icon} {x.name}
                      </span>
                      <small className={'status ' + st}>
                        <Icon n={{ over: 'warn', near: 'bell', ok: 'check' }[st]} size={13} />{' '}
                        {t({ over: 'over', near: 'nearLimit', ok: 'onTrack' }[st])}
                      </small>
                    </div>
                    <div className={'meter ' + st}>
                      <div style={{ width: `${Math.min(100, r * 100)}%` }} />
                    </div>
                    <small className="muted">
                      {fmt(x.spent)} / {fmt(x.amount)}
                    </small>
                  </div>
                );
              })}
            </section>
          </div>

          <div className="grid">
            <section className="card">
              <div className="card-head">
                <h3>{t('byPayment')}</h3>
              </div>
              <RankedBars fmt={fmt} t={t} items={d.by_payment.map((p) => ({ label: t(p.payment_method), total: p.total }))} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
