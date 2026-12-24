import { useEffect, useRef, useState } from 'react';

// The device setting "reduce motion" switches all animation off (styles.css does the same for CSS).
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// A number that counts to its new value. `format` turns it into text.
export function CountUp({ value, format }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  const now = useRef(shown);
  useEffect(() => {
    const from = now.current;
    const set = (v) => {
      now.current = v;
      setShown(v);
    };
    if (from === value || reducedMotion() || document.hidden) return set(value);
    let frame;
    let start;
    const step = (time) => {
      start ??= time;
      const p = Math.min(1, (time - start) / 750);
      set(p === 1 ? value : from + (value - from) * (1 - (1 - p) ** 4));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return format(shown);
}

// Buttons in one row with a marker that slides to the chosen one. options: [[value, label], ...]
export function Seg({ options, value, onChange, title, wide }) {
  const at = options.findIndex(([v]) => v === value);
  return (
    <div className={'seg' + (wide ? ' wide' : '')} title={title} style={{ '--n': options.length, '--at': Math.max(at, 0) }}>
      <i className="seg-mark" />
      {options.map(([v, label]) => (
        <button type="button" key={v} className={v === value ? 'on' : ''} aria-pressed={v === value} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

// Grey placeholder cards while a page loads.
export function Skeleton({ cards = 4, className = 'grid g2e' }) {
  return (
    <div className={className} aria-hidden="true">
      {Array.from({ length: cards }, (_, i) => (
        <div className="card skeleton" key={i}>
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}
