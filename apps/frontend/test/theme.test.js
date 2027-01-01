import test from 'node:test';
import assert from 'node:assert/strict';
import { contrast, palette } from '../src/theme.js';

const COLOURS = [
  '#000000',
  '#ffffff',
  '#808080',
  '#ffff00',
  '#00ff00',
  '#00ffff',
  '#0000ff',
  '#ff00ff',
  '#ff0000',
  '#2563eb',
  '#f5c6d6',
  '#123456',
  '#c0a060',
];

test('text stays readable (4.5:1) with any colours, in light and dark', () => {
  for (const mode of ['light', 'dark'])
    for (const accent of COLOURS)
      for (const bg of ['', ...COLOURS]) {
        const p = palette(accent, bg, mode);
        const ok = (a, b) => {
          const c = contrast(p[a] || a, p[b] || b);
          assert.ok(c >= 4.5, `${mode} accent ${accent} bg ${bg}: ${a} on ${b} is ${c.toFixed(2)}`);
        };
        for (const on of ['--bg', '--card', '--field']) ['--text', '--muted'].forEach((x) => ok(x, on));
        for (const on of ['--bg', '--card', '--accent-soft', '--on-accent']) ok('--accent', on);
        ok('#ffffff', '--hero-a');
        ok('#ffffff', '--hero-b');
        ok('--text', '--accent-soft');
        for (const x of mode === 'dark' ? ['#4ade80', '#f87171'] : ['#15803d', '#dc2626']) ok(x, '--card');
      }
});

test('a readable accent is kept exactly as picked', () => {
  assert.equal(palette('#7c3aed', '', 'light')['--accent'], '#7c3aed');
});
