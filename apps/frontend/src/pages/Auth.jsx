import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';
import { TopControls } from '../App';
import Icon from '../Icon';

export default function Auth() {
  const { t, login, lang, mode: theme, accent, custom } = useApp();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ username: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // open: people can make an account here. first: there are no accounts yet, so this one is the admin.
  const [setup, setSetup] = useState({ open: false, first: false });
  useEffect(() => {
    api('/auth/setup')
      .then((r) => {
        setSetup(r);
        if (r.open && r.first) setMode('register');
      })
      .catch(() => {});
  }, []);
  const swap = () => {
    setMode(mode === 'login' ? 'register' : 'login');
    setErr('');
    setF({ ...f, password: '', confirm: '' });
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (mode === 'register' && f.password !== f.confirm) return setErr('mismatch');
    setBusy(true);
    try {
      const r = await api(`/auth/${mode}`, {
        method: 'POST',
        body: {
          username: f.username,
          password: f.password,
          language: lang,
          theme_mode: theme,
          theme_accent: accent,
          custom_accent: custom.accent,
          custom_bg: custom.bg,
        },
      });
      login(r.token, r.user);
    } catch (e2) {
      setErr(e2.message);
      if (e2.message === 'registration_closed') {
        setSetup({ open: false, first: false });
        setMode('login');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <section className="auth-side">
        <div className="brand">
          <span className="logo">
            <Icon n="wallet" />
          </span>
          {t('app')}
        </div>
        <div className="auth-art" aria-hidden="true">
          <div className="art-card c3" />
          <div className="art-card c2" />
          <div className="art-card c1">
            <i className="art-chip" />
            <span>
              {['🍔', '🚗', '💡', '🛍️'].map((x) => (
                <b key={x}>{x}</b>
              ))}
            </span>
          </div>
        </div>
        <div className="auth-words">
          <p className="tagline">{t('tagline')}</p>
          <p>{t('taglineSub')}</p>
        </div>
      </section>
      <div className="auth-top">
        <TopControls />
      </div>
      <form className="auth" onSubmit={submit}>
        <h1>{t('app')}</h1>
        <h2>{t(mode)}</h2>
        {mode === 'register' && <p className="muted">{t(setup.first ? 'firstAccount' : 'newAccount')}</p>}
        <label>
          {t('username')}
          <input value={f.username} onChange={set('username')} autoComplete="username" required />
        </label>
        <label>
          {t('password')}
          <input
            type="password"
            value={f.password}
            onChange={set('password')}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            required
          />
        </label>
        {mode === 'register' && (
          <label>
            {t('confirm')}
            <input type="password" value={f.confirm} onChange={set('confirm')} autoComplete="new-password" required />
          </label>
        )}
        {err && <div className="error">{t(err)}</div>}
        <button className="btn primary" disabled={busy}>
          {t(mode)}
        </button>
        {setup.open && !setup.first && (
          <p className="muted">
            {t(mode === 'login' ? 'noAccount' : 'haveAccount')}{' '}
            <button type="button" className="link-btn" onClick={swap}>
              {t(mode === 'login' ? 'makeAccount' : 'login')}
            </button>
          </p>
        )}
        {!setup.open && <p className="muted">{t('askAdmin')}</p>}
      </form>
    </div>
  );
}
