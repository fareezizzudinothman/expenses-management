import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import Modal from '../Modal';
import Icon from '../Icon';
import SavingProgress from '../SavingProgress';
import { CountUp, Seg, Skeleton } from '../motion';
import { confirmBox, toast } from '../Feedback';
import { today, DATA_CHANGED, dataChanged } from '../currencies';

const EMPTY = { name: '', icon: '🐷', color: '#0d9488', target: '', target_date: '' };

export default function Savings() {
  const { t, fmt, user } = useApp();
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null);
  const [move, setMove] = useState(null); // { saving, type, amount, tx_date, note }
  const [err, setErr] = useState('');
  useEffect(() => {
    const load = () => {
      api('/savings')
        .then(setList)
        .catch((x) => toast(t(x.message), true));
    };
    load();
    window.addEventListener(DATA_CHANGED, load);
    return () => window.removeEventListener(DATA_CHANGED, load);
  }, []);

  // Runs a change, reloads every page part, and shows a problem in the open dialog or as a message.
  async function act(fn, done) {
    setErr('');
    try {
      await fn();
      setEdit(null);
      setMove(null);
      toast(done);
      dataChanged();
    } catch (x) {
      if (edit || move) setErr(x.message);
      else toast(t(x.message), true);
    }
  }
  const save = (e) => {
    e.preventDefault();
    act(() => api(edit.id ? `/savings/${edit.id}` : '/savings', { method: edit.id ? 'PUT' : 'POST', body: edit }), t('saved'));
  };
  const saveMove = (e) => {
    e.preventDefault();
    const body = {
      type: move.type,
      saving_id: move.saving.id,
      amount: move.amount,
      currency: user.base_currency.trim(),
      tx_date: move.tx_date,
      note: move.note,
      payment_method: 'transfer',
    };
    act(() => api('/transactions', { method: 'POST', body }), t('saved'));
  };
  const del = async (s) => (await confirmBox(`${s.icon} ${s.name}`)) && act(() => api(`/savings/${s.id}`, { method: 'DELETE' }), t('deleted'));
  const setClosed = (s, closed) =>
    act(() => api(`/savings/${s.id}/closed`, { method: 'PUT', body: { closed } }), t(closed ? 'savingClosed' : 'savingOpened'));
  const openEdit = (s) => {
    setErr('');
    setEdit({ ...s, target: s.target ?? '', target_date: s.target_date ?? '' });
  };
  const openMove = (saving, type) => {
    setErr('');
    setMove({ saving, type, amount: '', tx_date: today(), note: '' });
  };

  const open = (list || []).filter((s) => !s.closed);
  const closed = (list || []).filter((s) => s.closed);
  const saved = open.reduce((x, s) => x + s.saved, 0);
  const goals = open.filter((s) => s.target);
  const target = goals.reduce((x, s) => x + s.target, 0);
  const towards = goals.reduce((x, s) => x + Math.min(s.saved, s.target), 0); // extra in one saving does not fill another

  return (
    <>
      <div className="page-head">
        <h1>
          {t('savings')} <HelpButton page="savings" />
        </h1>
        <div className="spacer" />
        <button className="btn primary" onClick={() => openEdit(EMPTY)}>
          <Icon n="add" /> {t('newSaving')}
        </button>
      </div>
      <HelpNote page="savings" />
      {open.length > 0 && (
        <div className="card stat hero">
          <div className="label">{t('totalSaved')}</div>
          <div className="value">
            <CountUp value={saved} format={fmt} />
          </div>
          {target > 0 && (
            <>
              <div className="hero-bar">
                <div style={{ width: `${(towards / target) * 100}%` }} />
              </div>
              <div className="sub">
                {Math.floor((towards / target) * 100)}% {t('ofTargets')} ({fmt(target)})
              </div>
            </>
          )}
        </div>
      )}
      {!list && <Skeleton />}
      <div className="grid g2e">
        {open.map((s) => (
          <section className="card saving-card" key={s.id}>
            <div className="row nowrap">
              <span className="cat-icon" style={{ '--tint': s.color }}>
                {s.icon}
              </span>
              <b className="grow">{s.name}</b>
              <button className="btn sm icon-only" aria-label={t('edit')} title={t('edit')} onClick={() => openEdit(s)}>
                <Icon n="edit" size={16} />
              </button>
              {s.entries === 0 && (
                <button className="btn sm icon-only danger" aria-label={t('delete')} title={t('delete')} onClick={() => del(s)}>
                  <Icon n="delete" size={16} />
                </button>
              )}
            </div>
            <SavingProgress s={s} />
            <div className="row">
              <button className="btn sm primary" onClick={() => openMove(s, 'saving')}>
                {t('putIn')}
              </button>
              {s.saved > 0 && (
                <button className="btn sm" onClick={() => openMove(s, 'withdraw')}>
                  {t('takeOut')}
                </button>
              )}
              {s.entries > 0 && s.saved === 0 && (
                <button className="btn sm" onClick={() => setClosed(s, true)}>
                  {t('closeSaving')}
                </button>
              )}
            </div>
          </section>
        ))}
      </div>
      {list && open.length === 0 && (
        <div className="card">
          <p className="muted none">
            <Icon n="savings" size={30} />
            {t('noSavings')}
          </p>
        </div>
      )}
      {closed.length > 0 && (
        <section className="card saving-closed">
          <h3>
            {t('closedSavings')} <span className="count">{closed.length}</span>
          </h3>
          {closed.map((s) => (
            <div className="list-item" key={s.id}>
              <span className="cat-icon" style={{ '--tint': s.color }}>
                {s.icon}
              </span>
              <b className="grow">{s.name}</b>
              <button className="btn sm" onClick={() => setClosed(s, false)}>
                {t('openAgain')}
              </button>
            </div>
          ))}
        </section>
      )}

      {edit && (
        <Modal onClose={() => setEdit(null)} title={t(edit.id ? 'edit' : 'newSaving')}>
          <form onSubmit={save}>
            <label>
              {t('name')}
              <input
                value={edit.name}
                maxLength={60}
                placeholder={t('savingExample')}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                required
              />
            </label>
            <label>
              {t('target')} ({user.base_currency.trim()}, {t('optional')})
              <input type="number" step="0.01" min="0.01" value={edit.target} onChange={(e) => setEdit({ ...edit, target: e.target.value })} />
            </label>
            <label>
              {t('targetDate')} ({t('optional')})
              <input type="date" value={edit.target_date} onChange={(e) => setEdit({ ...edit, target_date: e.target.value })} />
            </label>
            <div className="row nowrap">
              <label className="grow">
                {t('icon')}
                <input value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} />
              </label>
              <label className="grow">
                {t('color')}
                <input type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} />
              </label>
            </div>
            {err && <p className="error">{t(err)}</p>}
            <div className="row modal-actions">
              <button className="btn primary">{t('save')}</button>
              <button type="button" className="btn" onClick={() => setEdit(null)}>
                {t('cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {move && (
        <Modal onClose={() => setMove(null)} title={`${move.saving.icon} ${move.saving.name}`}>
          <form onSubmit={saveMove}>
            <Seg
              wide
              value={move.type}
              onChange={(type) => setMove({ ...move, type })}
              options={[
                ['saving', t('putIn')],
                ['withdraw', t('takeOut')],
              ]}
            />
            <p className="muted small">
              {t('inSaving')}: <b>{fmt(move.saving.saved)}</b>
            </p>
            <label>
              {t('amount')} ({user.base_currency.trim()})
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={move.amount}
                onChange={(e) => setMove({ ...move, amount: e.target.value })}
                required
              />
            </label>
            <label>
              {t('date')}
              <input type="date" value={move.tx_date} onChange={(e) => setMove({ ...move, tx_date: e.target.value })} required />
            </label>
            <label>
              {t('note')}
              <input value={move.note} onChange={(e) => setMove({ ...move, note: e.target.value })} />
            </label>
            {err && <p className="error">{t(err)}</p>}
            <div className="row modal-actions">
              <button className="btn primary">{t('save')}</button>
              <button type="button" className="btn" onClick={() => setMove(null)}>
                {t('cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
