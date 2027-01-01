import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import Modal from '../Modal';
import Installment from '../Installment';
import Icon from '../Icon';
import { Seg, Skeleton } from '../motion';
import { confirmBox, toast } from '../Feedback';
import { CURRENCIES, PAYMENTS, DATA_CHANGED, dataChanged } from '../currencies';

export default function Fixed() {
  const { t, user, fmt } = useApp();
  const [list, setList] = useState(null);
  const [cats, setCats] = useState([]);
  const [edit, setEdit] = useState(null);
  const [settle, setSettle] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/recurring').then(setList);
  useEffect(() => {
    load();
    api('/categories').then(setCats);
    window.addEventListener(DATA_CHANGED, load);
    return () => window.removeEventListener(DATA_CHANGED, load);
  }, []);

  const set = (patch) => setEdit({ ...edit, ...patch });
  const open = (r) => {
    setErr('');
    setEdit(
      r
        ? {
            ...r,
            currency: r.currency.trim(),
            installment: !!r.total_payments,
            total_payments: r.total_payments || '',
            amount: r.variable ? '' : r.amount,
          }
        : {
            name: '',
            type: 'expense',
            category_id: '',
            amount: '',
            currency: user.base_currency.trim(),
            payment_method: 'transfer',
            due_day: 1,
            installment: false,
            total_payments: '',
            paid_before: 0,
            start: 'this',
          },
    );
  };
  async function save(e) {
    e.preventDefault();
    setErr('');
    try {
      await api(edit.id ? `/recurring/${edit.id}` : '/recurring', {
        method: edit.id ? 'PUT' : 'POST',
        body: { ...edit, variable: !!edit.variable && edit.type === 'expense', total_payments: edit.installment ? edit.total_payments : null },
      });
      setEdit(null);
      toast(t('saved'));
      dataChanged();
    } catch (x) {
      setErr(x.message);
    }
  }
  async function doSettle(e) {
    e.preventDefault();
    setErr('');
    try {
      await api(`/recurring/${settle.item.id}/settle`, { method: 'POST', body: { amount: settle.amount } });
      toast(`${settle.item.name} · ${t('completed')}`);
      setSettle(null);
      dataChanged();
    } catch (x) {
      setErr(x.message);
    }
  }
  const left = (r) => r.total_payments - r.paid_count;
  const done = (r) => r.total_payments && left(r) <= 0;
  async function act(fn) {
    try {
      await fn();
      dataChanged();
    } catch (x) {
      toast(t(x.message), true);
    }
  }
  const toggle = (r) => act(() => api(`/recurring/${r.id}/active`, { method: 'PUT', body: { active: !r.active } }));
  const del = async (r) => (await confirmBox(`${r.name}: ${t('deleteFixed')}`)) && act(() => api(`/recurring/${r.id}`, { method: 'DELETE' }));

  if (!list) return <Skeleton />;
  const groups = [
    ['fixedIncome', list.filter((r) => r.type === 'income' && !done(r))],
    ['fixedExpense', list.filter((r) => r.type === 'expense' && !r.total_payments && !r.variable)],
    ['variableExpense', list.filter((r) => r.variable)],
    ['installments', list.filter((r) => r.type === 'expense' && r.total_payments && !done(r))],
    ['completed', list.filter(done)],
  ];

  return (
    <>
      <div className="page-head">
        <h1>
          {t('fixedTitle')} <HelpButton page="fixed" />
        </h1>
        <div className="spacer" />
        <button className="btn primary" onClick={() => open()}>
          <Icon n="add" /> {t('add')}
        </button>
      </div>
      <HelpNote page="fixed" />
      <div className="grid g2e">
        {groups.map(([title, items]) => (
          <section className="card" key={title}>
            <h3>
              {t(title)} {items.length > 0 && <span className="count">{items.length}</span>}
            </h3>
            {items.length === 0 && <p className="muted">{t('none')}</p>}
            {items.map((r) => (
              <div className={'fixed-item ' + (r.active ? '' : 'is-paused')} key={r.id}>
                <div className="row nowrap">
                  <span className="cat-icon" style={{ '--tint': r.category_color }}>
                    {r.category_icon}
                  </span>
                  <div className="grow">
                    <b>{r.name}</b>
                    <div className="muted small">
                      {t('dueOn')} {r.due_day}
                      {!r.active && ` · ${t('paused')}`}
                    </div>
                  </div>
                  <div className="num-r">
                    {r.variable ? (
                      <>
                        <b>—</b>
                        <div className="muted small">{t('amountVaries')}</div>
                      </>
                    ) : (
                      <>
                        <b>{fmt(r.amount, r.currency.trim())}</b>
                        <div className="muted small">{t('perMonth')}</div>
                      </>
                    )}
                  </div>
                </div>
                {r.needs_rate && (
                  <p className="warn small">
                    <Icon n="warn" size={14} /> {t('needsRate')}
                  </p>
                )}
                {r.total_payments && <Installment p={r} showName={false} />}
                <div className="row">
                  <button className="btn sm" onClick={() => open(r)}>
                    {t('edit')}
                  </button>
                  {r.total_payments && !done(r) && (
                    <button
                      className="btn sm primary"
                      onClick={() => {
                        setErr('');
                        setSettle({ item: r, amount: (left(r) * r.amount).toFixed(2) });
                      }}
                    >
                      {t('settleNow')}
                    </button>
                  )}
                  {!done(r) && (
                    <button className="btn sm" onClick={() => toggle(r)}>
                      {t(r.active ? 'pause' : 'resume')}
                    </button>
                  )}
                  <button className="btn sm danger" onClick={() => del(r)}>
                    {t('delete')}
                  </button>
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>
      {settle && (
        <Modal onClose={() => setSettle(null)} title={`${t('settleNow')}: ${settle.item.name}`}>
          <form onSubmit={doSettle}>
            <p>
              {t('remaining')}: {left(settle.item)} × {fmt(settle.item.amount, settle.item.currency.trim())} ={' '}
              <b>{fmt(left(settle.item) * settle.item.amount, settle.item.currency.trim())}</b>
            </p>
            <label>
              {t('settleAmount')} ({settle.item.currency.trim()})
              <input
                name="settle"
                type="number"
                step="0.01"
                min="0.01"
                value={settle.amount}
                onChange={(e) => setSettle({ ...settle, amount: e.target.value })}
                required
              />
            </label>
            <p className="muted small">{t('settleHint')}</p>
            {err && <p className="error">{t(err)}</p>}
            <div className="row">
              <button className="btn primary">{t('settleConfirm')}</button>
              <button type="button" className="btn" onClick={() => setSettle(null)}>
                {t('cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {edit && (
        <Modal onClose={() => setEdit(null)} title={t(edit.id ? 'edit' : 'add')}>
          <form onSubmit={save}>
            <Seg
              wide
              value={edit.type}
              onChange={(ty) => set({ type: ty, category_id: '', ...(ty === 'income' && { variable: false }) })}
              options={['expense', 'income'].map((ty) => [ty, t(ty)])}
            />
            <label>
              {t('name')}
              <input
                name="name"
                placeholder={t('nameExample')}
                maxLength={80}
                value={edit.name}
                onChange={(e) => set({ name: e.target.value })}
                required
              />
            </label>
            <div className="row nowrap">
              {edit.variable ? (
                <p className="muted small" style={{ flex: 2, alignSelf: 'center' }}>
                  <Icon n="hint" size={15} /> {t('variableHint')}
                </p>
              ) : (
                <label style={{ flex: 2 }}>
                  {t('amount')} ({t('perMonth')})
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={edit.amount}
                    onChange={(e) => set({ amount: e.target.value })}
                    required
                  />
                </label>
              )}
              <label style={{ flex: 1 }}>
                {t('currency')}
                <select value={edit.currency} onChange={(e) => set({ currency: e.target.value })}>
                  {[...new Set([edit.currency, ...CURRENCIES])].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {t('category')}
              <select name="category" value={edit.category_id} onChange={(e) => set({ category_id: e.target.value })} required>
                <option value="" />
                {cats
                  .filter((c) => c.type === edit.type)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {c.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="row nowrap">
              <label style={{ flex: 1 }}>
                {t('dueDay')}
                <input name="due" type="number" min="1" max="31" value={edit.due_day} onChange={(e) => set({ due_day: e.target.value })} required />
              </label>
              <label style={{ flex: 1 }}>
                {t('payment')}
                <select value={edit.payment_method} onChange={(e) => set({ payment_method: e.target.value })}>
                  {PAYMENTS.map((p) => (
                    <option key={p} value={p}>
                      {t(p)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {t('kind')}
              <select
                name="kind"
                value={edit.variable ? 'v' : edit.installment ? 'i' : 'n'}
                onChange={(e) => set({ installment: e.target.value === 'i', variable: e.target.value === 'v' })}
              >
                <option value="n">{t('noEnd')}</option>
                <option value="i">{t('isInstallment')}</option>
                {edit.type === 'expense' && <option value="v">{t('isVariable')}</option>}
              </select>
            </label>
            {edit.installment && (
              <div className="row nowrap">
                <label style={{ flex: 1 }}>
                  {t('alreadyPaid')}
                  <input
                    name="before"
                    type="number"
                    min="0"
                    max="599"
                    value={edit.paid_before}
                    onChange={(e) => set({ paid_before: e.target.value })}
                    required
                  />
                </label>
                <label style={{ flex: 1 }}>
                  {t('howMany')}
                  <input
                    name="total"
                    type="number"
                    min="1"
                    max="600"
                    value={edit.total_payments}
                    onChange={(e) => set({ total_payments: e.target.value })}
                    required
                  />
                </label>
              </div>
            )}
            {edit.id ? (
              <p className="muted small">{t('editHint')}</p>
            ) : (
              <label>
                {t('start')}
                <select name="start" value={edit.start} onChange={(e) => set({ start: e.target.value })}>
                  <option value="this">{t('startThis')}</option>
                  <option value="next">{t('startNext')}</option>
                </select>
              </label>
            )}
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
