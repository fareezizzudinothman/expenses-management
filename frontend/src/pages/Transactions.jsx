import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import Modal from '../Modal';
import { ReceiptImage, ReceiptViewer, PhotoButtons } from '../Receipt';
import { CURRENCIES, PAYMENTS, monthNow, today, shiftMonth, DATA_CHANGED, dataChanged } from '../currencies';
import FixedStatus from '../FixedStatus';
import PayControl from '../PayControl';
import Icon from '../Icon';
import { isMove, sign, tone } from '../savings';
import { Seg, Skeleton } from '../motion';
import { confirmBox, toast } from '../Feedback';

const MAX_PHOTOS = 5;

export default function Transactions() {
  const { t, user, fmt, lang } = useApp();
  const [rows, setRows] = useState(null);
  const [leaving, setLeaving] = useState(null); // row that is being deleted
  const [cats, setCats] = useState([]);
  const [pots, setPots] = useState([]); // savings
  const [f, setF] = useState({ month: monthNow(), type: '', category_id: '', q: '' });
  const { state, key: navKey, pathname } = useLocation();
  const navigate = useNavigate();
  const [edit, setEdit] = useState(() => (state?.add ? blank() : null));
  const [err, setErr] = useState('');
  const [scan, setScan] = useState(null); // { busy } or { note } after reading a receipt
  const [view, setView] = useState(null); // { ids, start } of the photos being viewed
  const auto = useRef({}); // values the scanner filled in; a later photo may improve them, but never what you typed
  const editNow = useRef(null);
  editNow.current = edit;

  const load = () => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
    api('/transactions?' + p).then(setRows);
  };
  useEffect(() => {
    api('/categories').then(setCats);
  }, []);
  // Arrived from the camera button: open a new transaction and read the photo.
  useEffect(() => {
    if (!state || !('photo' in state)) return;
    setErr('');
    setScan(null);
    auto.current = {};
    setEdit(blank());
    onPhoto(state.photo, true, []);
    navigate(pathname, { replace: true, state: null }); // so a refresh does not scan again
  }, [navKey]);
  const [tick, setTick] = useState(0); // bumped when something changes elsewhere, e.g. paid in the side panel
  useEffect(() => {
    const h = () => setTick((x) => x + 1);
    window.addEventListener(DATA_CHANGED, h);
    return () => window.removeEventListener(DATA_CHANGED, h);
  }, []);
  useEffect(load, [f, tick]);
  useEffect(() => {
    api('/savings')
      .then(setPots)
      .catch(() => {});
  }, [tick]);

  function blank() {
    return {
      type: 'expense',
      category_id: '',
      amount: '',
      currency: user.base_currency.trim(),
      rate: '',
      tx_date: today(),
      note: '',
      payment_method: 'cash',
      receipt_ids: [],
    };
  }
  async function save(e) {
    e.preventDefault();
    setErr('');
    if (edit.variable && !edit.id) return saveVariable();
    try {
      await api(edit.id ? `/transactions/${edit.id}` : '/transactions', {
        method: edit.id ? 'PUT' : 'POST',
        body: isMove(edit.type) ? { ...edit, receipt_ids: [] } : edit,
      });
      setEdit(null);
      toast(t('saved'));
      dataChanged();
    } catch (x) {
      setErr(x.message);
    }
  }
  // Variable tab: sets up a monthly bill without an amount. Each month it appears as "not paid yet";
  // the amount is typed in when it is marked paid.
  async function saveVariable() {
    try {
      await api('/recurring', {
        method: 'POST',
        body: {
          variable: true,
          type: 'expense',
          name: edit.note,
          category_id: edit.category_id,
          currency: edit.currency,
          payment_method: edit.payment_method,
          due_day: edit.due_day,
          start: edit.start,
        },
      });
      setEdit(null);
      toast(t('saved'));
      dataChanged();
    } catch (x) {
      setErr(x.message);
    }
  }
  const setTab = (tab) =>
    setEdit({
      ...edit,
      type: tab === 'variable' ? 'expense' : tab,
      variable: tab === 'variable',
      category_id: '',
      saving_id: '',
      payment_method: tab === 'saving' ? 'transfer' : isMove(edit.type) ? 'cash' : edit.payment_method,
      due_day: edit.due_day || Number(today().slice(8)),
      start: edit.start || 'this',
    });
  const moving = isMove(edit?.type); // the Saving tab: money in or out of a saving
  const tab = edit?.variable ? 'variable' : moving ? 'saving' : edit?.type;

  // Uploads the photo. For a new transaction all its photos (a long receipt can take several) are read
  // together, and the form is filled in: empty fields, and fields an earlier photo filled that you have not changed.
  async function onPhoto(image, isNew = !editNow.current?.id, ids = editNow.current?.receipt_ids || []) {
    if (!image) return setScan({ note: 'bad_image', error: true });
    if (ids.length >= MAX_PHOTOS) return setScan({ note: 'maxPhotos', error: true });
    setScan({ busy: true });
    try {
      const r = await api('/receipts', { method: 'POST', body: { image, scan: isNew, with: ids } });
      setEdit((e) => {
        const next = { ...e, receipt_ids: [...(e.receipt_ids || []), r.id] };
        const f = r.fields;
        if (!isNew || !f) return next;
        const a = auto.current;
        const mine = (k, untouched) => e[k] === '' || e[k] === untouched || e[k] === a[k]; // not typed by you
        const put = (k, v) => {
          next[k] = v;
          a[k] = v;
        };
        if (f.amount && mine('amount')) put('amount', Number(f.amount).toFixed(2));
        if (f.tx_date && mine('tx_date', today())) {
          put('tx_date', f.tx_date);
          next.rate = '';
        }
        if (f.note && mine('note')) put('note', f.note);
        if (f.currency && mine('currency', user.base_currency.trim())) {
          put('currency', f.currency);
          next.rate = '';
        }
        if (f.category_id && mine('category_id')) {
          next.type = 'expense';
          put('category_id', String(f.category_id));
        }
        return next;
      });
      const found = r.fields && (r.fields.amount || r.fields.tx_date || r.fields.note);
      setScan(
        !isNew
          ? null
          : {
              note: r.scan_failed ? 'scanFailed' : r.not_receipt ? 'notReceipt' : found ? 'scanned' : 'scanNothing',
              reader: r.reader,
              fallback: r.fallback,
              error: r.scan_failed || r.not_receipt || !found,
              warn: found && r.total_guessed && 'totalGuessed',
            },
      );
    } catch (x) {
      setScan({ note: x.message, error: true });
    }
  }
  const dropPhoto = (id) => setEdit((e) => ({ ...e, receipt_ids: e.receipt_ids.filter((x) => x !== id) }));
  async function del(r) {
    if (!(await confirmBox(`${r.note || r.category_name} · ${fmt(r.amount, r.currency.trim())}`))) return;
    try {
      await api(`/transactions/${r.id}`, { method: 'DELETE' });
      setLeaving(r.id);
      setTimeout(dataChanged, 220);
    } catch (x) {
      toast(t(x.message), true);
    }
  }
  const open = (r) => {
    setErr('');
    setScan(null);
    auto.current = {};
    setEdit(
      r
        ? {
            ...r,
            variable: false,
            amount: Number(r.amount) > 0 ? r.amount : '',
            currency: r.currency.trim(),
            tx_date: r.tx_date.slice(0, 10),
            rate: Number(r.rate_to_base) === 1 ? '' : Number(r.rate_to_base),
          }
        : blank(),
    );
  };
  const intoSavings = (rows || []).filter((r) => isMove(r.type)).reduce((s, r) => s + (r.type === 'saving' ? 1 : -1) * Number(r.amount_base), 0);
  const sum = (ty) => (rows || []).filter((r) => r.paid && r.type === ty).reduce((s, r) => s + Number(r.amount_base), 0);
  const typeCats = edit ? cats.filter((c) => c.type === edit.type) : [];
  const monthName = (d) => new Date(d.slice(0, 7) + '-01T00:00').toLocaleDateString(lang === 'ms' ? 'ms-MY' : 'en-MY', { month: 'long' });
  // "For January · Paid with February salary", so late payments show which money was used.
  const remark = (r) => {
    if (!r.recurring_id) return '';
    const parts = [];
    if (r.total_payments && r.recurring_month) parts.push(`${r.payment_no} / ${r.total_payments}`);
    if (!r.recurring_month) parts.push(r.covers > 1 ? t('settledMonths').replace('{n}', r.covers) : t('settledLast'));
    if (r.recurring_month && r.recurring_month !== (r.paid ? r.tx_date : today()).slice(0, 7))
      parts.push(t('forMonth').replace('{m}', monthName(r.recurring_month)));
    if (r.paid && r.type === 'expense') parts.push(t('paidWith').replace('{m}', monthName(r.tx_date)));
    return parts.join(' · ');
  };
  // A variable bill waiting for its amount can be edited without one.
  const waiting = edit?.id && edit.kind === 'variable' && !edit.paid;
  const same = edit && edit.currency === user.base_currency.trim();

  return (
    <>
      <div className="page-head">
        <h1>
          {t('transactions')} <HelpButton page="transactions" />
        </h1>
        <div className="spacer" />
        <button className="btn primary" onClick={() => open()}>
          <Icon n="add" /> {t('addTx')}
        </button>
      </div>
      <HelpNote page="transactions" />
      <div className="card filters">
        <div className="row">
          <div className="month-nav">
            <button
              type="button"
              className="btn"
              aria-label={t('prevMonth')}
              onClick={() => setF({ ...f, month: shiftMonth(f.month || monthNow(), -1) })}
            >
              <Icon n="prev" />
            </button>
            <input type="month" aria-label={t('month')} value={f.month} onChange={(e) => setF({ ...f, month: e.target.value })} />
            <button
              type="button"
              className="btn"
              aria-label={t('nextMonth')}
              onClick={() => setF({ ...f, month: shiftMonth(f.month || monthNow(), 1) })}
            >
              <Icon n="next" />
            </button>
          </div>
          <select style={{ width: 140 }} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, category_id: '' })}>
            <option value="">{t('all')}</option>
            <option value="expense">{t('expense')}</option>
            <option value="income">{t('income')}</option>
            <option value="saving">{t('savings')}</option>
          </select>
          <select style={{ width: 180 }} value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}>
            <option value="">
              {t('category')}: {t('all')}
            </option>
            {cats
              .filter((c) => !f.type || c.type === f.type)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
          </select>
          <input style={{ width: 180 }} placeholder={t('search')} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
          <div className="spacer" />
          <span className="sums">
            <span className="pos">+{fmt(sum('income'))}</span>
            <span className="neg">−{fmt(sum('expense'))}</span>
            {rows?.some((r) => isMove(r.type)) && (
              <span className="save" title={t('savings')}>
                <Icon n="savings" size={16} /> {fmt(intoSavings)}
              </span>
            )}
          </span>
        </div>
      </div>
      <FixedStatus month={f.month || monthNow()} />
      <div className="card tx-card">
        {!rows ? (
          <Skeleton cards={3} className="" />
        ) : rows.length === 0 ? (
          <p className="muted none">
            <Icon n="receipt" size={30} />
            {t('none')}
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>{t('date')}</th>
                <th>{t('category')}</th>
                <th className="hide-m">{t('note')}</th>
                <th className="hide-m">{t('payment')}</th>
                <th className="num">{t('amount')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={leaving === r.id ? 'leaving' : ''}>
                  <td className="date">{r.tx_date.slice(0, 10)}</td>
                  <td className="tx-main">
                    <span className="cat-icon" style={{ '--tint': r.category_color }}>
                      {r.category_icon}
                    </span>
                    <div className="tx-what">
                      <b>{r.category_name}</b>
                      {isMove(r.type) && <span className="count">{t(r.type === 'saving' ? 'savedIn' : 'takenOut')}</span>}
                      {r.receipt_ids?.length > 0 && (
                        <button className="receipt-btn" aria-label={t('receipt')} onClick={() => setView({ ids: r.receipt_ids, start: 0 })}>
                          <Icon n="receipt" size={15} />
                          {r.receipt_ids.length > 1 && <sub>{r.receipt_ids.length}</sub>}
                        </button>
                      )}
                      {r.recurring_id ? (
                        <div className="muted small">
                          <span className="show-m">{r.note} </span>
                          {remark(r)}
                        </div>
                      ) : (
                        r.note && <div className="muted small show-m">{r.note}</div>
                      )}
                      {!r.paid && <div className="unpaid">{t(r.type === 'income' ? 'notReceived' : 'notPaid')}</div>}
                    </div>
                  </td>
                  <td className="hide-m">{r.note}</td>
                  <td className="hide-m">{t(r.payment_method)}</td>
                  <td className={'num ' + tone(r.type)}>
                    {!r.paid && r.variable && !(Number(r.amount) > 0) ? (
                      <span className="muted small">{t('amountNeeded')}</span>
                    ) : (
                      <>
                        {sign(r.type)}
                        {fmt(r.amount, r.currency.trim())}
                      </>
                    )}
                    {r.currency.trim() !== user.base_currency.trim() && (
                      <div className="muted" style={{ fontSize: '.75rem' }}>
                        ≈ {fmt(r.amount_base)}
                      </div>
                    )}
                  </td>
                  <td className="num acts">
                    {!r.paid && (
                      <>
                        <PayControl key={r.id + ':' + r.amount} row={r} compact />{' '}
                      </>
                    )}
                    <button className="btn sm icon-only" aria-label={t('edit')} title={t('edit')} onClick={() => open(r)}>
                      <Icon n="edit" size={16} />
                    </button>{' '}
                    <button className="btn sm icon-only danger" aria-label={t('delete')} title={t('delete')} onClick={() => del(r)}>
                      <Icon n="delete" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {edit && (
        <Modal onClose={() => setEdit(null)} title={t(edit.id ? 'edit' : 'add')}>
          <form onSubmit={save}>
            {!edit.variable && !moving && (
              <div className="receipt-box">
                {edit.receipt_ids.length > 0 && (
                  <div className="receipt-strip">
                    {edit.receipt_ids.map((id, i) => (
                      <div key={id} className="receipt-page">
                        <ReceiptImage id={id} className="receipt-thumb" onClick={() => setView({ ids: edit.receipt_ids, start: i })} />
                        {!scan?.busy && (
                          <button type="button" className="receipt-x" aria-label={t('removeReceipt')} onClick={() => dropPhoto(id)}>
                            <Icon n="close" size={13} />
                          </button>
                        )}
                        {edit.receipt_ids.length > 1 && <span className="receipt-no">{i + 1}</span>}
                      </div>
                    ))}
                  </div>
                )}
                <div className="grow">
                  <div className="small muted">
                    {t(
                      edit.receipt_ids.length
                        ? edit.receipt_ids.length < MAX_PHOTOS
                          ? 'addMorePhotos'
                          : 'maxPhotos'
                        : edit.id
                          ? 'attachReceipt'
                          : 'scanReceipt',
                    )}
                  </div>
                  {scan?.busy ? (
                    <div className="scanning">
                      <i className="scan-line" />
                      {t(edit.id ? 'uploading' : 'reading')}
                    </div>
                  ) : (
                    edit.receipt_ids.length < MAX_PHOTOS && <PhotoButtons onPhoto={(img) => onPhoto(img)} />
                  )}
                </div>
              </div>
            )}
            {scan?.note && !edit.variable && !moving && (
              <p className={'small ' + (scan.error ? 'error' : 'pos')} role="status">
                {t(scan.note)}
                {scan.reader && <span className="muted"> · {t(scan.reader === 'claude' ? 'readerAi' : 'readerFree')}</span>}
                {scan.fallback && <span className="muted"> ({t('fallback_' + scan.fallback)})</span>}
                {scan.warn && (
                  <span className="warn">
                    <br />
                    <Icon n="warn" size={14} /> {t(scan.warn)}
                  </span>
                )}
              </p>
            )}
            {!(edit.id && moving) && (
              <Seg
                wide
                value={tab}
                onChange={setTab}
                options={(edit.id ? ['expense', 'income'] : ['expense', 'variable', 'income', 'saving']).map((k) => [k, t('tab_' + k)])}
              />
            )}
            {moving && (
              <Seg
                wide
                value={edit.type}
                onChange={(type) => setEdit({ ...edit, type })}
                options={[
                  ['saving', t('putIn')],
                  ['withdraw', t('takeOut')],
                ]}
              />
            )}
            {!edit.variable && !edit.id && (
              <p className="muted small tab-hint">
                <Icon n="hint" size={15} /> {t(moving ? 'savingTabHint' : edit.type === 'income' ? 'incomeTabHint' : 'expenseTabHint')}
              </p>
            )}
            {edit.variable ? (
              <VariableFields edit={edit} setEdit={setEdit} cats={cats} t={t} />
            ) : (
              <>
                <div className="row">
                  <label style={{ flex: 2 }}>
                    {t('amount')}
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={edit.amount}
                      onChange={(e) => setEdit({ ...edit, amount: e.target.value })}
                      required={!waiting}
                    />
                  </label>
                  <label style={{ flex: 1 }}>
                    {t('currency')}
                    <select value={edit.currency} onChange={(e) => setEdit({ ...edit, currency: e.target.value, rate: '' })}>
                      {[...new Set([edit.currency, ...CURRENCIES])].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {!same && (
                  <label>
                    {t('rate')} ({edit.currency} → {user.base_currency.trim()})
                    <input
                      type="number"
                      step="any"
                      placeholder={t('rateHint')}
                      value={edit.rate}
                      onChange={(e) => setEdit({ ...edit, rate: e.target.value })}
                    />
                  </label>
                )}
                {moving ? (
                  <label>
                    {t('saving')}
                    <select value={edit.saving_id} onChange={(e) => setEdit({ ...edit, saving_id: e.target.value })} required>
                      <option value="" />
                      {pots
                        .filter((s) => !s.closed || s.id === edit.saving_id)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.icon} {s.name} ({fmt(s.saved)})
                          </option>
                        ))}
                    </select>
                    {!pots.some((s) => !s.closed) && <Link to="/savings">{t('createSavingFirst')}</Link>}
                  </label>
                ) : (
                  <label>
                    {t('category')}
                    <select value={edit.category_id} onChange={(e) => setEdit({ ...edit, category_id: e.target.value })} required>
                      <option value="" />
                      {typeCats.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.icon} {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <div className="row">
                  <label style={{ flex: 1 }}>
                    {t('date')}
                    <input type="date" value={edit.tx_date} onChange={(e) => setEdit({ ...edit, tx_date: e.target.value, rate: '' })} required />
                  </label>
                  {!moving && (
                    <label style={{ flex: 1 }}>
                      {t('payment')}
                      <select value={edit.payment_method} onChange={(e) => setEdit({ ...edit, payment_method: e.target.value })}>
                        {PAYMENTS.map((p) => (
                          <option key={p} value={p}>
                            {t(p)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <label>
                  {t('note')}
                  <input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />
                </label>
                {edit.id && (edit.recurring_id || !edit.paid) && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={edit.paid}
                      onChange={(e) => setEdit({ ...edit, paid: e.target.checked, ...(e.target.checked && { tx_date: today() }) })}
                    />
                    {t(edit.type === 'income' ? 'received' : 'paid')}
                  </label>
                )}
              </>
            )}
            {err && <div className="error">{t(err)}</div>}
            <div className="row modal-actions">
              <button className="btn primary" disabled={scan?.busy}>
                {t('save')}
              </button>
              <button type="button" className="btn" onClick={() => setEdit(null)}>
                {t('cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {view && <ReceiptViewer ids={view.ids} start={view.start} onClose={() => setView(null)} />}
    </>
  );
}

// Variable tab of the Add form: a monthly bill whose amount changes, so no amount here.
function VariableFields({ edit, setEdit, cats, t }) {
  const set = (p) => setEdit({ ...edit, ...p });
  return (
    <>
      <p className="muted small variable-hint">
        <Icon n="hint" size={15} /> {t('variableHint')}
      </p>
      <label>
        {t('name')}
        <input
          name="variable-name"
          placeholder={t('variableExample')}
          maxLength={80}
          value={edit.note}
          onChange={(e) => set({ note: e.target.value })}
          required
        />
      </label>
      <label>
        {t('category')}
        <select value={edit.category_id} onChange={(e) => set({ category_id: e.target.value })} required>
          <option value="" />
          {cats
            .filter((c) => c.type === 'expense')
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
          <input
            name="variable-due"
            type="number"
            min="1"
            max="31"
            value={edit.due_day}
            onChange={(e) => set({ due_day: e.target.value })}
            required
          />
        </label>
        <label style={{ flex: 1 }}>
          {t('currency')}
          <select value={edit.currency} onChange={(e) => set({ currency: e.target.value })}>
            {[...new Set([edit.currency, ...CURRENCIES])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row nowrap">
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
        <label style={{ flex: 1 }}>
          {t('start')}
          <select value={edit.start} onChange={(e) => set({ start: e.target.value })}>
            <option value="this">{t('startThis')}</option>
            <option value="next">{t('startNext')}</option>
          </select>
        </label>
      </div>
    </>
  );
}
