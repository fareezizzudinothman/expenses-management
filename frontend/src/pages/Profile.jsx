import { useRef, useState } from 'react';
import { api, setToken } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import Avatar from '../Avatar';
import Icon from '../Icon';

const EMOJI = ['😀', '😎', '🤓', '🧕', '👨', '👩', '👶', '🐱', '🐯', '🐼', '🦊', '🐸', '🦁', '🐧', '🚀', '⚽'];

// Crop to a centred square and shrink in the browser, so only a small JPEG is uploaded.
async function shrink(file, size = 256) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, size, size);
  g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.85);
}

export default function Profile() {
  const { t, user, setUser, logout } = useApp();
  const file = useRef();
  const [msg, setMsg] = useState(null);
  const [pwMsg, setPwMsg] = useState(null);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });

  async function setAvatar(avatar) {
    try {
      setUser(await api('/auth/me', { method: 'PUT', body: { avatar } }));
      setMsg({ ok: 'saved' });
    } catch (e) {
      setMsg({ err: e.message });
    }
  }
  async function upload(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let data;
    try {
      data = await shrink(f);
    } catch {
      return setMsg({ err: 'bad_image' });
    }
    setAvatar(data);
  }
  async function changePw(e) {
    e.preventDefault();
    if (pw.next !== pw.confirm) return setPwMsg({ err: 'mismatch' });
    try {
      const r = await api('/auth/password', { method: 'PUT', body: { current: pw.current, next: pw.next } });
      setToken(r.token); // the old one no longer works, here or on other devices
      setPw({ current: '', next: '', confirm: '' });
      setPwMsg({ ok: 'passwordChanged' });
    } catch (x) {
      setPwMsg({ err: x.message });
    }
  }
  const Msg = ({ m }) =>
    m && (
      <p role="status" className={m.err ? 'error' : 'pos'}>
        {t(m.err || m.ok)}
      </p>
    );
  const field = (k, label, ac) => (
    <label>
      {t(label)}
      <input type="password" autoComplete={ac} value={pw[k]} onChange={(e) => setPw({ ...pw, [k]: e.target.value })} required />
    </label>
  );

  return (
    <>
      <div className="page-head">
        <h1>
          {t('profile')} <HelpButton page="profile" />
        </h1>
      </div>
      <HelpNote page="profile" />
      <div className="grid g2e">
        <section className="card">
          <div className="profile-head">
            <Avatar user={user} size={96} />
            <div>
              <h2>{user.username}</h2>
              <p className="muted">{t('usernameFixed')}</p>
            </div>
          </div>
          <div className="row">
            <button className="btn primary" onClick={() => file.current.click()}>
              {t('uploadPhoto')}
            </button>
            {user.avatar && (
              <button className="btn" onClick={() => setAvatar('')}>
                {t('removePhoto')}
              </button>
            )}
            <input ref={file} type="file" accept="image/*" hidden onChange={upload} />
          </div>
          <Msg m={msg} />
          <h3 className="mt">{t('chooseAvatar')}</h3>
          <div className="emoji-grid">
            {EMOJI.map((x) => (
              <button key={x} className={user.avatar === 'emoji:' + x ? 'on' : ''} onClick={() => setAvatar('emoji:' + x)}>
                {x}
              </button>
            ))}
          </div>
        </section>
        <section className="card">
          <h3>{t('changePassword')}</h3>
          <form onSubmit={changePw}>
            {field('current', 'current', 'current-password')}
            {field('next', 'newPassword', 'new-password')}
            {field('confirm', 'confirm', 'new-password')}
            <Msg m={pwMsg} />
            <button className="btn primary">{t('changePassword')}</button>
          </form>
          <button className="btn mt" onClick={logout}>
            <Icon n="logout" /> {t('logout')}
          </button>
        </section>
      </div>
    </>
  );
}
