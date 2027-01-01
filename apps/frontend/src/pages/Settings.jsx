import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, download } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import { Swatches } from '../App';
import { CURRENCIES, dataChanged } from '../currencies';
import Users from '../Users';
import Icon from '../Icon';
import { confirmBox } from '../Feedback';

export default function Settings() {
  const { t, user, setUser } = useApp();
  const [msg, setMsg] = useState('');
  const [backups, setBackups] = useState([]);
  const [busy, setBusy] = useState(false);
  const [app, setApp] = useState(null);
  const [skip, setSkip] = useState(true);
  const file = useRef();
  const flash = (m) => {
    setMsg(m);
    setTimeout(() => setMsg(''), 4000);
  };
  const loadBackups = () => user.is_admin && api('/backup').then(setBackups);
  useEffect(() => {
    api('/auth/me')
      .then(setUser)
      .catch(() => {});
    loadBackups();
    api('/settings').then(setApp);
  }, []);
  async function setReader(v) {
    try {
      setApp(await api('/settings', { method: 'PUT', body: { receipt_reader: v } }));
      flash(t('saved'));
    } catch (x) {
      flash(t(x.message));
    }
  }

  async function setCurrency(c) {
    try {
      setUser(await api('/auth/me', { method: 'PUT', body: { base_currency: c } }));
      flash(t('saved'));
    } catch (x) {
      flash(t(x.message));
    }
  }
  async function backup() {
    setBusy(true);
    try {
      await api('/backup', { method: 'POST' });
      loadBackups();
      flash(t('saved'));
    } catch (x) {
      flash(t(x.message));
    } finally {
      setBusy(false);
    }
  }
  async function importCsv(e) {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const r = await api('/data/import' + (skip ? '?skip_duplicates=1' : ''), { method: 'POST', body: await f.text(), raw: true });
      dataChanged();
      flash(
        `${t('imported')} ${r.imported} ${t('rows')}` +
          (r.skipped ? `, ${t('skippedRows').replace('{n}', r.skipped)}` : '') +
          (r.failed.length ? ` (✗ ${r.failed.join(', ')})` : ''),
      );
    } catch (x) {
      flash(t(x.message));
    }
    e.target.value = '';
  }
  const mb = (n) => (n / 1024).toFixed(1) + ' KB';

  return (
    <>
      <div className="page-head">
        <h1>
          {t('settings')} <HelpButton page="settings" />
        </h1>
        {msg && <span className="chip">{msg}</span>}
      </div>
      <HelpNote page="settings" />
      <div className="grid g2e">
        <Link to="/categories" className="card mobile-only settings-link">
          <span className="kpi-icon">
            <Icon n="categories" />
          </span>
          <b>{t('categories')}</b>
          <Icon n="next" />
        </Link>
        <div className="card mobile-only">
          <h3>{t('accent')}</h3>
          <Swatches />
        </div>
        <div className="card">
          <h3>{t('baseCurrency')}</h3>
          <select name="base" value={user.base_currency.trim()} disabled={user.base_currency_locked} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <p className="muted small">
            {user.base_currency_locked && <Icon n="lock" size={14} />} {t(user.base_currency_locked ? 'base_currency_locked' : 'baseCurrencyHint')}
          </p>
        </div>
        {app && (
          <div className="card">
            <h3>{t('receiptReader')}</h3>
            {[
              ['free', 'readerFree', 'readerFreeHint'],
              ['claude', 'readerAi', 'readerAiHint'],
            ].map(([v, name, hint]) => (
              <label key={v} className={'radio ' + (v === 'claude' && !app.claude_available ? 'off' : '')}>
                <input
                  type="radio"
                  name="reader"
                  value={v}
                  checked={app.receipt_reader === v}
                  disabled={!user.is_admin || (v === 'claude' && !app.claude_available)}
                  onChange={() => setReader(v)}
                />
                <span>
                  <b>{t(name)}</b>
                  <br />
                  <span className="muted small">{t(hint)}</span>
                </span>
              </label>
            ))}
            {!app.claude_available && <p className="muted small">{t('aiNoKey')}</p>}
            {!user.is_admin && <p className="muted small">{t('adminOnly')}</p>}
          </div>
        )}
        <div className="card">
          <h3>{t('data')} (CSV)</h3>
          <p className="muted">{t('importHint')}</p>
          <div className="row">
            <button className="btn" onClick={() => download('/data/export', 'transactions.csv')}>
              <Icon n="download" /> {t('exportCsv')}
            </button>
            <button className="btn" onClick={() => file.current.click()}>
              <Icon n="upload" /> {t('importCsv')}
            </button>
            <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={importCsv} />
          </div>
          <label className="check mt">
            <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} />
            {t('skipDuplicates')}
          </label>
        </div>
        {user.is_admin && <Users flash={flash} />}
        <div className="card">
          <h3>{t('backup')}</h3>
          {!user.is_admin ? (
            <p className="muted">{t('adminOnly')}</p>
          ) : (
            <>
              <p className="muted">{t('backupHint')}</p>
              <button className="btn primary" disabled={busy} onClick={backup}>
                <Icon n="database" /> {t('createBackup')}
              </button>
              {backups.length === 0 ? (
                <p className="muted">{t('noBackups')}</p>
              ) : (
                backups.map((b) => (
                  <div className="list-item" key={b.name}>
                    <span style={{ flex: 1, wordBreak: 'break-all' }}>
                      {b.name}
                      <div className="muted" style={{ fontSize: '.75rem' }}>
                        {mb(b.size)}
                      </div>
                    </span>
                    <button className="btn sm" onClick={() => download('/backup/' + b.name, b.name)}>
                      {t('download')}
                    </button>
                    <button
                      className="btn sm icon-only danger"
                      aria-label={t('delete')}
                      onClick={async () => {
                        if (await confirmBox(b.name)) {
                          await api('/backup/' + b.name, { method: 'DELETE' });
                          loadBackups();
                        }
                      }}
                    >
                      <Icon n="delete" size={16} />
                    </button>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
