import { useState } from 'react';
import { api } from './api';
import { useApp } from './store';
import { dataChanged } from './currencies';
import { toast } from './Feedback';

// "Mark paid" for an unpaid entry. A variable expense (amount changes each month) shows an amount box,
// which must be filled in before it can be marked paid.
export default function PayControl({ row, inputRef, compact }) {
  const { t } = useApp();
  const needs = row.variable;
  const [amount, setAmount] = useState(Number(row.amount) > 0 ? Number(row.amount).toFixed(2) : '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function pay(e) {
    e?.preventDefault();
    e?.stopPropagation();
    setErr('');
    if (needs && !(Number(amount) > 0)) {
      setErr('amount_needed');
      inputRef?.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await api(`/transactions/${row.id}/pay`, { method: 'PUT', body: needs ? { amount } : {} });
      toast(`${row.note} · ${t(row.type === 'income' ? 'received' : 'paid')}`);
      dataChanged();
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  }
  const label = t(row.type === 'income' ? 'markReceived' : 'markPaid');
  if (!needs)
    return (
      <button type="button" className="btn sm primary" disabled={busy} onClick={pay}>
        {label}
      </button>
    );
  return (
    <form className={'pay-amount' + (compact ? ' compact' : '')} onSubmit={pay} onClick={(e) => e.stopPropagation()}>
      <input
        ref={inputRef}
        type="number"
        step="0.01"
        min="0.01"
        inputMode="decimal"
        placeholder={`${row.currency.trim()} 0.00`}
        aria-label={`${row.note}: ${t('amount')}`}
        value={amount}
        onChange={(e) => {
          setAmount(e.target.value);
          setErr('');
        }}
        className={err ? 'invalid' : ''}
      />
      <button className="btn sm primary" disabled={busy}>
        {label}
      </button>
      {err && <span className="error small pay-err">{t(err)}</span>}
    </form>
  );
}
