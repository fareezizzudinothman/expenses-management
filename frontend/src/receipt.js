import { getToken } from './api';

// Shrinks a photo to a JPEG of at most 1600px on the long side, enough to read and small to store.
export async function photoToJpeg(file, max = 1600) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

// <img> cannot send the login header, so photos are fetched and shown as blob URLs.
const cache = new Map();
export async function receiptUrl(id) {
  if (!cache.has(id)) {
    cache.set(
      id,
      fetch(`/api/receipts/${id}`, { headers: { Authorization: 'Bearer ' + getToken() } })
        .then((r) => {
          if (!r.ok) throw new Error('server_error');
          return r.blob();
        })
        .then((b) => URL.createObjectURL(b))
        .catch((e) => {
          cache.delete(id);
          throw e;
        }),
    );
  }
  return cache.get(id);
}
