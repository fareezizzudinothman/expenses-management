// Android/Chrome offers an install prompt once; keep it so the Install button can show it later.
let deferred = null;
const subs = new Set();
const notify = () => subs.forEach((f) => f());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  notify();
});
window.addEventListener('appinstalled', () => {
  deferred = null;
  localStorage.setItem('installed', '1');
  notify();
});

export const subscribe = (f) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const canPrompt = () => !!deferred;
export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true || localStorage.getItem('installed') === '1';
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isMobile = () => isIos() || /android|mobile/i.test(navigator.userAgent);

export async function prompt() {
  if (!deferred) return false;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  if (outcome === 'accepted') localStorage.setItem('installed', '1');
  notify();
  return outcome === 'accepted';
}
