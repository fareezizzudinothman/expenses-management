import { useEffect, useState } from 'react';
import { api } from './api';
import { useApp } from './store';
import Modal from './Modal';
import Icon from './Icon';
import { confirmBox } from './Feedback';

// Admin card in Settings: people can register on the login page; the admin can also add, help or remove them here.
export default function Users({ flash }) {
  const { t, user, lang } = useApp();
  const [list, setList] = useState([]);
  const [form, setForm] = useState(null); // { user } to reset a password, {} to add a person
  const [err, setErr] = useState('');
  const load = () =>
    api('/users')
      .then(setList)
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);
  const open = (u) => {
    setErr('');
    setForm({ user: u, username: '', password: '' });
  };

  async function save(e) {
    e.preventDefault();
    setErr('');
    try {
      if (form.user) await api(`/users/${form.user.id}/password`, { method: 'PUT', body: { password: form.password } });
      else await api('/users', { method: 'POST', body: { username: form.username, password: form.password, language: lang } });
      setForm(null);
      load();
      flash(t(form.user ? 'passwordChanged' : 'userAdded'));
    } catch (x) {
      setErr(x.message);
    }
  }
  async function del(u) {
    if (!(await confirmBox(t('deleteUser').replace('{u}', u.username)))) return;
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' });
      load();
    } catch (x) {
      flash(t(x.message));
    }
  }

  return (
    <div className="card" data-testid="users">
      <h3>{t('users')}</h3>
      <p className="muted">{t('usersHint')}</p>
      <button className="btn primary" onClick={() => open(null)}>
        <Icon n="add" /> {t('addUser')}
      </button>
      {list.map((u) => (
        <div className="list-item" key={u.id}>
          <div className="grow">
            <b>{u.username}</b>{' '}
            <span className="muted small">{[u.is_admin && t('admin'), u.id === user.id && t('you')].filter(Boolean).join(' · ')}</span>
          </div>
          {u.id !== user.id && (
            <>
              <button className="btn sm" onClick={() => open(u)}>
                {t('resetPassword')}
              </button>
              <button className="btn sm icon-only danger" aria-label={t('delete')} onClick={() => del(u)}>
                <Icon n="delete" size={16} />
              </button>
            </>
          )}
        </div>
      ))}
      {form && (
        <Modal onClose={() => setForm(null)} title={form.user ? t('newPasswordFor').replace('{u}', form.user.username) : t('addUser')}>
          <form onSubmit={save}>
            {!form.user && (
              <label>
                {t('username')}
                <input
                  name="new-username"
                  autoComplete="off"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  required
                />
              </label>
            )}
            <label>
              {t(form.user ? 'newPassword' : 'password')}
              <input
                name="new-user-password"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </label>
            {err && <p className="error">{t(err)}</p>}
            <div className="row">
              <button className="btn primary">{t('save')}</button>
              <button type="button" className="btn" onClick={() => setForm(null)}>
                {t('cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
