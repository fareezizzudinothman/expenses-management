// Custom theme: turns the two colours a user picks into all the colours the app needs (see styles.css).
// The hue is kept; lightness is adjusted until text is readable (contrast 4.5:1), in light and dark mode.
export const DEFAULT_ACCENT = '#2563eb';
const READABLE = 4.6;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
const mix = (a, b, share) => hex(rgb(a).map((x, i) => x * share + rgb(b)[i] * (1 - share)));

function hsl(color) {
  const [r, g, b] = rgb(color).map((x) => x / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
const fromHsl = (h, s, l) =>
  hex(
    [0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12;
      return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    }),
  );

export function contrast(a, b) {
  const light = (c) => {
    const [r, g, bl] = rgb(c).map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Same hue, darker (step < 0) or lighter (step > 0) until it can be read on every one of `on`.
function readable(color, on, step) {
  const [h, s, l0] = hsl(color);
  let out = color;
  for (let i = 1; i <= 100 && on.some((c) => contrast(out, c) < READABLE); i++) out = fromHsl(h, s, Math.min(1, Math.max(0, l0 + i * step)));
  return out;
}

export function palette(accent, bg, mode) {
  const dark = mode === 'dark';
  const base = dark
    ? { bg: '#0b101a', card: '#151c2a', field: '#1b2434', border: '#263145', text: '#e8ecf5', muted: '#95a1b8' }
    : { bg: '#f2f4f8', card: '#ffffff', field: '#f6f7fa', border: '#e3e7ef', text: '#131a2a', muted: '#5d6880' };
  if (bg) {
    const [h, s] = hsl(bg);
    const tint = (share, l) => fromHsl(h, s * share, l);
    Object.assign(
      base,
      dark
        ? { bg: tint(0.5, 0.075), card: tint(0.42, 0.125), field: tint(0.4, 0.165), border: tint(0.36, 0.23), text: tint(0.3, 0.94) }
        : { bg: tint(0.75, 0.94), card: tint(0.7, 0.99), field: tint(0.7, 0.965), border: tint(0.45, 0.875), text: tint(0.35, 0.12) },
    );
    base.muted = readable(tint(0.22, dark ? 0.66 : 0.42), [base.bg, base.card, base.field], dark ? 0.01 : -0.01);
  }
  const soft = mix(accent, base.card, dark ? 0.2 : 0.12);
  const heroA = readable(accent, ['#ffffff'], -0.01);
  const [h, s, l] = hsl(heroA);
  return {
    ...Object.fromEntries(Object.entries(base).map(([k, v]) => ['--' + k, v])),
    '--accent': readable(accent, [base.bg, base.card, soft, dark ? '#0b101a' : '#ffffff'], dark ? 0.01 : -0.01),
    '--accent-soft': soft,
    '--on-accent': dark ? '#0b101a' : '#ffffff',
    '--hero-a': heroA,
    '--hero-b': fromHsl(h, s, l * 0.55),
  };
}

// Puts a custom theme on the page, or takes it off again (theme = null).
export function applyCustom(theme, mode) {
  const { style } = document.documentElement;
  for (const [k, v] of Object.entries(palette(DEFAULT_ACCENT, '', mode))) {
    if (theme) style.setProperty(k, palette(theme.accent, theme.bg, mode)[k] ?? v);
    else style.removeProperty(k);
  }
}
