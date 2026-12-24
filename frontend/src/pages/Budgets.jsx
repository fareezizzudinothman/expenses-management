import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import Modal from '../Modal';
import Icon from '../Icon';
import { CountUp, Skeleton } from '../motion';
import { confirmBox, toast } from '../Feedback';
import { monthNow, DATA_CHANGED } from '../currencies';

export default function Budgets() {
  const { t, fmt } = useApp();
  const [month, setMonth] = useState(monthNow());
  const [data, setRows] = useState(null);
  const rows = data || [];
  const [cats, setCats] = useState([]);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/budgets?month=' + month).then(setRows);
  useEffect(() => {
    load();
    window.addEventListener(DATA_CHANGED, load);
    return () => window.removeEventListener(DATA_CHANGED, load);
  }, [month]);
  useEffect(() => {
    api('/categories').then((c) => setCats(c.filter((x) => x.type === 'expense')));
  }, []);

  async function save(e) {
    e.preventDefault();
    try {
      await api('/budgets', { method: 'PUT', body: edit });
      setEdit(null);
      toast(t('saved'));
      load();
    } catch (x) {
      setErr(x.message);
    }
  }
  async function del(b) {
    if (await confirmBox(`${b.icon} ${b.name} · ${fmt(b.amount)}`)) {
      await api(`/budgets/${b.id}`, { method: 'DELETE' });
      load();
    }
  }

  const totalB = rows.reduce((s, r) => s + r.amount, 0),
    totalS = rows.reduce((s, r) => s + r.spent, 0);

  return (
    <>
      <div className="page-head">
        <h1>
          {t('budgets')} <HelpButton page="budgets" />
        </h1>
        <div className="spacer" />
        <input type="month" style={{ width: 160 }} value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <button
          className="btn primary"
          onClick={() => {
            setErr('');
            setEdit({ category_id: '', amount: '' });
          }}
        >
          <Icon n="add" /> {t('add')}
        </button>
      </div>
      <HelpNote page="budgets" />
      <p className="muted">{t('budgetNote')}</p>
      {rows.length > 0 && (
        <div className="card stat hero">
          <div className="label">
            {t('total')}: {t('spent')} / {t('budget')}
          </div>
          <div className="value">
            <CountUp value={totalS} format={fmt} /> <small>/ {fmt(totalB)}</small>
          </div>
          <div className="hero-bar">
            <div style={{ width: `${Math.min(100, (totalS / totalB) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="grid g2e">
        {rows.map((b) => {
          const pct = Math.min(100, (b.spent / b.amount) * 100),
            over = b.spent > b.amount;
          return (
            <div className="card" key={b.id}>
              <div className="row">
                <span className="cat-icon" style={{ '--tint': b.color }}>
                  {b.icon}
                </span>
                <b>{b.name}</b>
                <div className="spacer" />
                <button
                  className="btn sm icon-only"
                  aria-label={t('edit')}
                  title={t('edit')}
                  onClick={() => {
                    setErr('');
                    setEdit({ category_id: b.category_id, amount: b.amount });
                  }}
                >
                  <Icon n="edit" size={16} />
                </button>
                <button className="btn sm icon-only danger" aria-label={t('delete')} title={t('delete')} onClick={() => del(b)}>
                  <Icon n="delete" size={16} />
                </button>
              </div>
              <div className={'bar ' + (over ? 'over' : pct >= 80 ? 'near' : '')} style={{ margin: '12px 0 8px' }}>
                <div style={{ width: pct + '%' }} />
              </div>
              <div className="row">
                <span>
                  {t('spent')}: <b>{fmt(b.spent)}</b> / {fmt(b.amount)}
                </span>
                <div className="spacer" />
                <span className={over ? 'neg' : 'pos'}>
                  {over ? `${t('over')} ${fmt(b.spent - b.amount)}` : `${t('left')} ${fmt(b.amount - b.spent)}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {!data && <Skeleton />}
      {data && rows.length === 0 && (
        <div className="card">
          <p className="muted none">
            <Icon n="budgets" size={30} />
            {t('none')}
          </p>
        </div>
      )}
      {edit && (
        <Modal onClose={() => setEdit(null)} title={t('budget')}>
          <form onSubmit={save}>
            <label>
              {t('category')}
              <select value={edit.category_id} onChange={(e) => setEdit({ ...edit, category_id: e.target.value })} required>
                <option value="" />
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('budget')}
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={edit.amount}
                onChange={(e) => setEdit({ ...edit, amount: e.target.value })}
                required
              />
            </label>
            {err && <p className="error">{t(err)}</p>}
            <div className="row">
              <button className="btn primary">{t('save')}</button>
              <button type="button" className="btn" onClick={() => setEdit(null)}>
                {t('cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
