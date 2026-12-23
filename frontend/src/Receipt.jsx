import { useEffect, useRef, useState } from 'react';
import { useApp } from './store';
import Modal from './Modal';
import Icon from './Icon';
import { photoToJpeg, receiptUrl } from './receipt';

export function ReceiptImage({ id, className, onClick }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let live = true;
    receiptUrl(id)
      .then((u) => live && setSrc(u))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id]);
  return src ? <img className={className} src={src} alt="" onClick={onClick} /> : <span className={className + ' loading'} />;
}

// All photos of a receipt, top to bottom, scrolled to the one that was tapped.
export function ReceiptViewer({ ids, start = 0, onClose }) {
  const { t } = useApp();
  const box = useRef();
  useEffect(() => {
    const el = box.current?.children[start];
    if (start && el) setTimeout(() => el.scrollIntoView({ block: 'start' }), 300);
  }, [start]);
  return (
    <Modal title={t('receipt') + (ids.length > 1 ? ` (${ids.length})` : '')} onClose={onClose}>
      <div className="receipt-pages" ref={box}>
        {ids.map((id) => (
          <ReceiptImage key={id} id={id} className="receipt-full" />
        ))}
      </div>
      <button className="btn" onClick={onClose}>
        {t('close')}
      </button>
    </Modal>
  );
}

// Take a photo or pick one from the gallery. Calls onPhoto with a shrunk JPEG data URL.
export function PhotoButtons({ onPhoto, busy }) {
  const { t } = useApp();
  const camera = useRef(),
    gallery = useRef();
  async function pick(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      onPhoto(await photoToJpeg(f));
    } catch {
      onPhoto(null);
    }
  }
  return (
    <div className="row">
      <button type="button" className="btn" disabled={busy} onClick={() => camera.current.click()}>
        <Icon n="camera" /> {t('takePhoto')}
      </button>
      <button type="button" className="btn" disabled={busy} onClick={() => gallery.current.click()}>
        <Icon n="image" /> {t('fromGallery')}
      </button>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={gallery} name="receipt-gallery" type="file" accept="image/*" hidden onChange={pick} />
    </div>
  );
}
