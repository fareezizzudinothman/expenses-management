import { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { api, getToken, setToken } from './api';
import { dict } from './i18n';
import { reducedMotion } from './motion';
import { applyCustom, DEFAULT_ACCENT } from './theme';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const [lang, setLang] = useState(localStorage.getItem('lang') || 'en');
  const [mode, setMode] = useState(localStorage.getItem('mode') || 'light');
  const [accent, setAccent] = useState(localStorage.getItem('accent') || 'blue');
  const [custom, setCustom] = useState({ accent: localStorage.getItem('custom_accent') || '', bg: localStorage.getItem('custom_bg') || '' });

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.documentElement.dataset.accent = accent;
    applyCustom(accent === 'custom' ? { accent: custom.accent || DEFAULT_ACCENT, bg: custom.bg } : null, mode);
    localStorage.setItem('custom_accent', custom.accent);
    localStorage.setItem('custom_bg', custom.bg);
    document.documentElement.lang = lang;
    localStorage.setItem('mode', mode);
    localStorage.setItem('accent', accent);
    localStorage.setItem('lang', lang);
  }, [mode, accent, custom, lang]);

  const adopt = useCallback((u) => {
    setUser(u);
    setLang(u.language);
    setMode(u.theme_mode);
    setAccent(u.theme_accent);
    setCustom({ accent: u.custom_accent || '', bg: u.custom_bg || '' });
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then(adopt)
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, [adopt]);

  const t = (k) => dict[lang][k] || dict.en[k] || k;
  // Changes the screen only; `pref` also saves to the account.
  const applyPref = (patch) => {
    const apply = () => {
      if (patch.language) setLang(patch.language);
      if (patch.theme_mode) setMode(patch.theme_mode);
      if (patch.theme_accent) setAccent(patch.theme_accent);
      if (patch.custom_accent) setCustom({ accent: patch.custom_accent, bg: patch.custom_bg });
    };
    // Colours fade over to the new theme where the browser can do that.
    if ((patch.theme_mode || patch.theme_accent) && document.startViewTransition && !reducedMotion())
      document.startViewTransition(() => flushSync(apply));
    else apply();
  };
  const pref = (patch) => {
    applyPref(patch);
    if (user)
      api('/auth/me', { method: 'PUT', body: patch })
        .then(setUser)
        .catch(() => {});
  };
  const login = (token, u) => {
    setToken(token);
    adopt(u);
  };
  const logout = () => {
    setToken(null);
    setUser(null);
  };
  const fmt = (n, cur) =>
    new Intl.NumberFormat(lang === 'ms' ? 'ms-MY' : 'en-MY', {
      style: 'currency',
      currency: cur || user?.base_currency || 'MYR',
    }).format(n || 0);

  return <Ctx.Provider value={{ user, setUser, ready, lang, mode, accent, custom, t, pref, applyPref, login, logout, fmt }}>{children}</Ctx.Provider>;
}
