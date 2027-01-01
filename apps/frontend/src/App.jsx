import { useRef, useState } from 'react';
import { Routes, Route, Navigate, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from './store';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Categories from './pages/Categories';
import Budgets from './pages/Budgets';
import Fixed from './pages/Fixed';
import Savings from './pages/Savings';
import Settings from './pages/Settings';
import Profile from './pages/Profile';
import Avatar from './Avatar';
import Icon from './Icon';
import InstallButton from './InstallButton';
import { Seg } from './motion';
import { photoToJpeg } from './receipt';
import SidePanel from './SidePanel';
import ThemeDialog from './ThemeDialog';

const ACCENTS = ['blue', 'green', 'purple', 'orange', 'red'];
const NAV = [
  ['/', 'dashboard'],
  ['/transactions', 'transactions'],
  ['/fixed', 'fixed'],
  ['/budgets', 'budgets'],
  ['/savings', 'savings'],
  ['/categories', 'categories'],
  ['/settings', 'settings'],
];
const PHONE_NAV = NAV.filter(([, k]) => k !== 'categories'); // no room for it: phones open Categories from Settings
const CAMERA_AT = 3; // place of the camera button in the phone bar

// Middle button of the phone bar: opens the camera, then the Add form reads the receipt.
function CameraButton() {
  const { t } = useApp();
  const input = useRef();
  const navigate = useNavigate();
  async function pick(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let photo = null;
    try {
      photo = await photoToJpeg(f);
    } catch {
      /* the form shows "cannot be used as a picture" */
    }
    navigate('/transactions', { state: { photo } });
  }
  return (
    <>
      <button className="bn-camera" aria-label={t('scanReceiptShort')} onClick={() => input.current.click()}>
        <span>
          <Icon n="camera" size={25} />
        </span>
        <small>{t('scanReceiptShort')}</small>
      </button>
      <input ref={input} name="camera-tab" type="file" accept="image/*" capture="environment" hidden onChange={pick} />
    </>
  );
}

export function Swatches() {
  const { t, accent, custom, pref } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <div className="swatches" title={t('accent')}>
      {ACCENTS.map((a) => (
        <button key={a} className={`sw sw-${a} ${accent === a ? 'on' : ''}`} onClick={() => pref({ theme_accent: a })} aria-label={a} />
      ))}
      <button
        className={'sw sw-custom' + (accent === 'custom' ? ' on' : '')}
        style={custom.accent ? { background: custom.accent } : undefined}
        title={t('customTheme')}
        aria-label={t('customTheme')}
        onClick={() => setOpen(true)}
      >
        <Icon n="edit" size={11} />
      </button>
      {open && <ThemeDialog onClose={() => setOpen(false)} />}
    </div>
  );
}

export function TopControls() {
  const { t, lang, mode, pref } = useApp();
  return (
    <div className="controls">
      <InstallButton />
      <Seg
        title={t('language')}
        value={lang}
        onChange={(v) => pref({ language: v })}
        options={[
          ['en', 'EN'],
          ['ms', 'BM'],
        ]}
      />
      <button
        className="icon-btn theme-btn"
        title={t('theme')}
        aria-label={t('theme')}
        onClick={() => pref({ theme_mode: mode === 'dark' ? 'light' : 'dark' })}
      >
        <Icon key={mode} n={mode === 'dark' ? 'sun' : 'moon'} />
      </button>
      <Swatches />
    </div>
  );
}

export default function App() {
  const { user, ready, t, logout } = useApp();
  const { pathname } = useLocation();
  if (!ready)
    return (
      <div className="center">
        <span className="logo pulse">
          <Icon n="wallet" size={26} />
        </span>
      </div>
    );
  if (!user) return <Auth />;
  const at = NAV.findIndex(([to]) => to === pathname);
  const phoneAt = PHONE_NAV.findIndex(([to]) => to === (pathname === '/categories' ? '/settings' : pathname));
  const marker = (i) => ({ '--at': Math.max(i, 0), opacity: i < 0 ? 0 : 1 });
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo">
            <Icon n="wallet" />
          </span>
          {t('app')}
        </div>
        <nav className="nav-list">
          <i className="nav-mark" style={marker(at)} />
          {NAV.map(([to, k]) => (
            <NavLink key={to} to={to} end={to === '/'} className="nav">
              <Icon n={k} />
              {t(k)}
            </NavLink>
          ))}
        </nav>
        <button className="nav logout" onClick={logout}>
          <Icon n="logout" />
          {t('logout')}
        </button>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="brand mobile-only" title={t('app')}>
            <span className="logo">
              <Icon n="wallet" />
            </span>
            <span className="brand-text">{t('app')}</span>
          </div>
          <div className="spacer" />
          <TopControls />
          <Link to="/profile" className="who" aria-label={t('profile')}>
            <Avatar user={user} size={34} />
            <span>{user.username}</span>
          </Link>
        </header>
        <main className="content">
          <div className="page" key={pathname}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/transactions" element={<Transactions />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/fixed" element={<Fixed />} />
              <Route path="/budgets" element={<Budgets />} />
              <Route path="/savings" element={<Savings />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="*" element={<Navigate to="/" />} />
            </Routes>
          </div>
        </main>
        <SidePanel />
      </div>
      <nav className="bottomnav">
        <i className="bn-mark" style={marker(phoneAt >= CAMERA_AT ? phoneAt + 1 : phoneAt)} />
        {PHONE_NAV.map(([to, k], n) => [
          n === CAMERA_AT && <CameraButton key="camera" />,
          <NavLink key={to} to={to} end={to === '/'} className="bn">
            <Icon n={k} size={21} />
            <small>{t('bn_' + k)}</small>
          </NavLink>,
        ])}
      </nav>
    </div>
  );
}
