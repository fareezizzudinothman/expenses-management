import { useEffect, useState } from 'react';
import { useApp } from './store';
import { HELP } from './help';
import Icon from './Icon';

// "How it works" note for a page. Open the first time a page is visited; "Got it" hides it (remembered on
// this device), and the help button in the page title shows it again.
const EVENT = 'help-toggle';
const key = (page) => 'help_' + page;
const isOpen = (page) => localStorage.getItem(key(page)) !== 'hidden';
const setOpen = (page, open) => {
  localStorage.setItem(key(page), open ? 'shown' : 'hidden');
  window.dispatchEvent(new Event(EVENT));
};
function useOpen(page) {
  const [open, set] = useState(() => isOpen(page));
  useEffect(() => {
    const h = () => set(isOpen(page));
    window.addEventListener(EVENT, h);
    return () => window.removeEventListener(EVENT, h);
  }, [page]);
  return open;
}

export function HelpButton({ page }) {
  const { t } = useApp();
  const open = useOpen(page);
  return (
    <button
      type="button"
      className={'help-btn' + (open ? ' on' : '')}
      aria-label={t('howItWorks')}
      aria-expanded={open}
      title={t('howItWorks')}
      onClick={() => setOpen(page, !open)}
    >
      <Icon n="help" />
    </button>
  );
}

export function HelpNote({ page }) {
  const { t, lang } = useApp();
  const open = useOpen(page);
  if (!open) return null;
  const items = HELP[lang]?.[page] || HELP.en[page] || [];
  return (
    <aside className="card help-note" aria-label={t('howItWorks')}>
      <div className="help-head">
        <b>
          <Icon n="hint" /> {t('howItWorks')}
        </b>
        <button type="button" className="btn sm" onClick={() => setOpen(page, false)}>
          {t('gotIt')}
        </button>
      </div>
      <ul>
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </aside>
  );
}
