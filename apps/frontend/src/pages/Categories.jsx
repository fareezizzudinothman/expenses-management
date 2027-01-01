import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../store';
import { HelpButton, HelpNote } from '../Help';
import Modal from '../Modal';
import Icon from '../Icon';
import { confirmBox, toast } from '../Feedback';

const EMPTY = { name: '', type: 'expense', icon: '📦', color: '#6b7280' };

export default function Categories() {
  const { t } = useApp();
  const [list, setList] = useState([]);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/categories').then(setList);
  useEffect(() => {
    load();
  }, []);

  async function save(e) {
    e.preventDefault();
    setErr('');
    try {
      await api(edit.id ? `/categories/${edit.id}` : '/categories', { method: edit.id ? 'PUT' : 'POST', body: edit });
      setEdit(null);
      toast(t('saved'));
      load();
    } catch (x) {
      setErr(x.message);
    }
  }
  async function del(c) {
    if (!(await confirmBox(`${c.icon} ${c.name}`))) return;
    try {
      await api(`/categories/${c.id}`, { method: 'DELETE' });
      load();
    } catch (x) {
      toast(t(x.message), true);
    }
  }

  // A plain function, not a component: a component made here would be new (and animate again) on every key press.
  const group = (type) => (
    <div className="card">
      <h3>{t(type)}</h3>
      {list
        .filter((c) => c.type === type)
        .map((c) => (
          <div className="list-item" key={c.id}>
            <span className="cat-icon" style={{ '--tint': c.color }}>
              {c.icon}
            </span>
            <b style={{ flex: 1 }}>{c.name}</b>
            <button className="btn sm" onClick={() => setEdit(c)}>
              {t('edit')}
            </button>
            <button className="btn sm danger" onClick={() => del(c)}>
              {t('delete')}
            </button>
          </div>
        ))}
    </div>
  );

  return (
    <>
      <div className="page-head">
        <h1>
          {t('categories')} <HelpButton page="categories" />
        </h1>
        <div className="spacer" />
        <button
          className="btn primary"
          onClick={() => {
            setErr('');
            setEdit({ ...EMPTY });
          }}
        >
          <Icon n="add" /> {t('add')}
        </button>
      </div>
      <HelpNote page="categories" />
      <div className="grid g2e">
        {group('expense')}
        {group('income')}
      </div>
      {edit && (
        <Modal onClose={() => setEdit(null)} title={t(edit.id ? 'edit' : 'add')}>
          <form onSubmit={save}>
            <label>
              {t('name')}
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} required />
            </label>
            <label>
              {t('type')}
              <select value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })}>
                <option value="expense">{t('expense')}</option>
                <option value="income">{t('income')}</option>
              </select>
            </label>
            <div className="row">
              <label style={{ flex: 1 }}>
                {t('icon')}
                <input value={edit.icon} onChange={(e) => setEdit({ ...edit, icon: e.target.value })} />
              </label>
              <label style={{ flex: 1 }}>
                {t('color')}
                <input type="color" value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} />
              </label>
            </div>
            {err && <div className="error">{t(err)}</div>}
            <div className="row">
              <button className="btn primary">{t('save')}</button>
              <button type="button" className="btn" onClick={() => setEdit(null)}>
                {t('cancel')}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
