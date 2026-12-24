import { useEffect, useState } from 'react';
import { useApp } from './store';
import Modal from './Modal';
import Icon from './Icon';
import { subscribe, canPrompt, isInstalled, isIos, isMobile, prompt } from './install';

// Shown on phones only, until the app is installed.
export default function InstallButton() {
  const { t } = useApp();
  const [, refresh] = useState(0);
  const [help, setHelp] = useState(false);
  useEffect(() => subscribe(() => refresh((n) => n + 1)), []);

  if (isInstalled() || !isMobile()) return null;
  async function click() {
    if (canPrompt()) {
      if (await prompt()) refresh((n) => n + 1);
    } else setHelp(true);
  }
  const ios = isIos();
  return (
    <>
      <button className="btn primary install-btn" onClick={click}>
        <Icon n="download" size={16} /> {t('install')}
      </button>
      {help && (
        <Modal title={t('installTitle')} onClose={() => setHelp(false)}>
          <ol className="steps">
            {ios ? (
              <>
                <li>
                  {t('iosStep1')} <span className="key">⬆︎</span>
                </li>
                <li>{t('iosStep2')}</li>
                <li>{t('stepAdd')}</li>
              </>
            ) : (
              <>
                <li>
                  {t('androidStep1')} <span className="key">⋮</span>
                </li>
                <li>{t('androidStep2')}</li>
                <li>{t('stepAdd')}</li>
              </>
            )}
          </ol>
          {ios && <p className="muted small">{t('iosSafari')}</p>}
          {!window.isSecureContext && <p className="muted small">{t('needsHttps')}</p>}
          <button className="btn primary" onClick={() => setHelp(false)}>
            {t('close')}
          </button>
        </Modal>
      )}
    </>
  );
}
