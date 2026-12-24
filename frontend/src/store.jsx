import { createContext, useContext, useEffect, useLayoutEffect, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { api, getToken, setToken } from './api';
import { dict } from './i18n';
import { reducedMotion } from './motion';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const [lang, setLang] = useState(localStorage.getItem('lang') || 'en');
  const [mode, setMode] = useState(localStorage.getItem('mode') || 'light');
  const [accent, setAccent] = useState(localStorage.getItem('accent') || 'blue');

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.documentElement.dataset.accent = accent;
    document.documentElement.lang = lang;
    localStorage.setItem('mode', mode);
    localStorage.setItem('accent', accent);
    localStorage.setItem('lang', lang);
  }, [mode, accent, lang]);

  const adopt = useCallback((u) => {
    setUser(u);
    setLang(u.language);
    setMode(u.theme_mode);
    setAccent(u.theme_accent);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api('/auth/me')
      .then(adopt)
      .catch(() => setToken(null))
      .finally(() => setReady(true));
  }, [adopt]);

  const t = (k) => dict[lang][k] || dict.en[k] || k;
  const pref = (patch) => {
    const apply = () => {
      if (patch.language) setLang(patch.language);
      if (patch.theme_mode) setMode(patch.theme_mode);
      if (patch.theme_accent) setAccent(patch.theme_accent);
    };
    // Colours fade over to the new theme where the browser can do that.
    if ((patch.theme_mode || patch.theme_accent) && document.startViewTransition && !reducedMotion())
      document.startViewTransition(() => flushSync(apply));
    else apply();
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

  return <Ctx.Provider value={{ user, setUser, ready, lang, mode, accent, t, pref, login, logout, fmt }}>{children}</Ctx.Provider>;
}
