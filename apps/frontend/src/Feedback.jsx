import { useEffect, useState } from 'react';
import Icon from './Icon';
import Modal from './Modal';
import { useApp } from './store';

// Short messages at the bottom of the screen, and the "are you sure?" dialog. Used from anywhere:
//   toast(text)            toast(text, true) for an error
//   if (await confirmBox(text)) ...
let show = () => {};
let ask = () => Promise.resolve(false);
export const toast = (text, error) => show(text, error);
export const confirmBox = (text) => ask(text);

let id = 0;
export default function Feedback() {
  const { t } = useApp();
  const [list, setList] = useState([]);
  const [question, setQuestion] = useState(null);
  useEffect(() => {
    show = (text, error) => {
      const item = { id: ++id, text, error };
      setList((l) => [...l.slice(-2), item]);
      setTimeout(() => setList((l) => l.map((x) => (x === item ? { ...x, leaving: true } : x))), error ? 5000 : 2400);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== item.id)), error ? 5250 : 2650);
    };
    ask = (text) => new Promise((answer) => setQuestion({ text, answer }));
  }, []);
  const reply = (yes) => {
    question.answer(yes);
    setQuestion(null);
  };
  return (
    <>
      <div className="toasts" role="status" aria-live="polite">
        {list.map((x) => (
          <div key={x.id} className={'toast' + (x.error ? ' bad' : '') + (x.leaving ? ' leaving' : '')}>
            <Icon n={x.error ? 'warn' : 'check'} />
            {x.text}
          </div>
        ))}
      </div>
      {question && (
        <Modal title={t('areYouSure')} onClose={() => reply(false)}>
          <p>{question.text}</p>
          <div className="row modal-actions">
            <button type="button" className="btn danger-solid" onClick={() => reply(true)}>
              {t('delete')}
            </button>
            <button type="button" className="btn" onClick={() => reply(false)}>
              {t('cancel')}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
