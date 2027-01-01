import { useState } from 'react';
import { api } from './api';
import { useApp } from './store';
import { DEFAULT_ACCENT, palette } from './theme';
import { toast } from './Feedback';
import Icon from './Icon';
import Modal from './Modal';

// Small picture of the app in the chosen colours.
function Preview({ accent, bg, mode }) {
  const { t, fmt } = useApp();
  return (
    <div className="theme-preview" style={palette(accent, bg, mode)} data-testid={'preview-' + mode}>
      <small>
        <Icon n={mode === 'dark' ? 'moon' : 'sun'} size={14} /> {t(mode)}
      </small>
      <div className="tp-hero">
        {t('balance')}
        <b>{fmt(1234.5)}</b>
      </div>
      <div className="tp-card">
        <span>{t('note')}</span>
        <i>{t('save')}</i>
      </div>
    </div>
  );
}

export default function ThemeDialog({ onClose }) {
  const { t, user, setUser, custom, applyPref } = useApp();
  const [accent, setAccent] = useState(custom.accent || DEFAULT_ACCENT);
  const [bg, setBg] = useState(custom.bg);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    const patch = { theme_accent: 'custom', custom_accent: accent, custom_bg: bg };
    try {
      if (user) setUser(await api('/auth/me', { method: 'PUT', body: patch }));
      onClose();
      applyPref(patch);
      toast(t('saved'));
    } catch (x) {
      setErr(x.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={t('customTheme')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="row nowrap theme-pick">
          <label className="grow">
            {t('accent')}
            <input type="color" name="custom-accent" value={accent} onChange={(e) => setAccent(e.target.value)} />
          </label>
          <label className="grow">
            {t('background')}
            <input type="color" name="custom-bg" value={bg || '#f2f4f8'} onChange={(e) => setBg(e.target.value)} />
          </label>
        </div>
        {bg && (
          <button type="button" className="link-btn theme-reset" onClick={() => setBg('')}>
            {t('normalBackground')}
          </button>
        )}
        <div className="theme-previews">
          <Preview accent={accent} bg={bg} mode="light" />
          <Preview accent={accent} bg={bg} mode="dark" />
        </div>
        <p className="muted small">
          <Icon n="hint" size={15} /> {t('customThemeHint')}
        </p>
        {err && <p className="error">{t(err)}</p>}
        <div className="row modal-actions">
          <button className="btn primary" disabled={busy}>
            {t('save')}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t('cancel')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
