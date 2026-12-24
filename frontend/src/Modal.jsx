import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { useApp } from './store';
import { reducedMotion } from './motion';

const stack = []; // open dialogs: Esc closes only the top one

// Dialog: slides up from the bottom on phones, fades in at the centre on wide screens.
export default function Modal({ title, onClose, children }) {
  const { t } = useApp();
  const box = useRef();
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const me = {};
    const before = document.activeElement;
    stack.push(me);
    if (!box.current.contains(document.activeElement)) box.current.querySelector('.modal').focus();
    const key = (e) => {
      if (e.key !== 'Escape' || stack.at(-1) !== me) return;
      e.stopImmediatePropagation();
      close.current();
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      stack.splice(stack.indexOf(me), 1);
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  // React removes the dialog at once; a picture of it plays the closing animation.
  useLayoutEffect(() => {
    const el = box.current;
    return () => {
      if (reducedMotion()) return;
      const ghost = el.cloneNode(true);
      ghost.className = 'modal-bg closing';
      ghost.firstChild.className = 'modal-ghost';
      ghost.inert = true;
      ghost.setAttribute('aria-hidden', 'true');
      // Only a picture: no names, ids or file inputs that could be mistaken for the next dialog's fields.
      const chosen = el.querySelectorAll('select');
      ghost.querySelectorAll('select').forEach((x, i) => (x.selectedIndex = chosen[i].selectedIndex));
      ghost.querySelectorAll('input[type=file]').forEach((x) => x.remove());
      ghost.querySelectorAll('[name], [id]').forEach((x) => ['name', 'id'].forEach((k) => x.removeAttribute(k)));
      document.body.append(ghost);
      ghost.firstChild.scrollTop = el.firstChild.scrollTop;
      setTimeout(() => ghost.remove(), 200);
    };
  }, []);

  return createPortal(
    <div className="modal-bg" ref={box} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn plain" title={t('close')} aria-label={t('closeDialog')} onClick={onClose}>
            <Icon n="close" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
