// Free receipt reader rules: total, date, shop and currency from text.
const test = require('node:test');
const assert = require('node:assert/strict');
const parse = require('../src/receipts/parse');
const TODAY = '2026-12-24';
const read = (s) => parse(s, TODAY);

test('total lines', () => {
  const cases = [
    ['SHOP\nSubtotal 25.00\nService charge 1.50\nTotal (Incl. SST) 26.50\nCash 50.00\nChange 23.50', 26.5, 'total'],
    ['SHOP\nTotal 26.52\nRounding -0.02\nTotal after rounding 26.50\nCash 50.00', 26.5, 'total'],
    ['SHOP\nTotal 26.52\nRounding Adj -0.02\nNet Total 26.50\nCash 50.00', 26.5, 'total'],
    ['SHOP\nTotal 10.60\nTotal SST 0.60\nTotal Tax 0.60\nTotal Rounding 0.01', 10.6, 'total'],
    ['SHOP\nTotal before tax 10.00\nTotal 10.60', 10.6, 'total'],
    ['SHOP\nTotal 10.60\nTotal excl. SST 10.00', 10.6, 'total'],
    ['KEDAI\nJumlah Besar RM 1,234.50\nTunai 1,300.00\nBaki 65.50', 1234.5, 'total'],
    ['KEDAI\nJumlah termasuk cukai 9.90', 9.9, 'total'],
    ['SHOP\nTotal\n9.90\nCash 10.00', 9.9, 'total'],
    ['SHOP\nTotal Qty 3\nItem 5.00\nSubtotal 15.00', 15, 'subtotal'],
    ['SHOP\nNasi 5.00\nAyam 7.50\nCash 50.00', 7.5, 'guess'],
    ['SHOP\nthank you', null, null],
  ];
  for (const [text, total, by] of cases) {
    const r = read(text);
    assert.deepEqual([r.total, r.totalBy], [total, by], text);
  }
});

test('dates are day first and never in the future', () => {
  assert.equal(read('A\n05/12/2026').date, '2026-12-05');
  assert.equal(read('A\n2026-11-30 10:00').date, '2026-11-30');
  assert.equal(read('A\n12 Ogos 2026').date, '2026-08-12');
  assert.equal(read('A\n3 Mac 26').date, '2026-03-03');
  assert.equal(read('A\n25/12/2026').date, null);
  assert.equal(read('A\n31/02/2026').date, null);
});

test('shop and currency', () => {
  const r = read('RESTORAN SEDAP SDN BHD\nNo 5 Jalan Ampang\n50450 Kuala Lumpur\nTotal RM 12.00');
  assert.equal(r.merchant, 'Restoran Sedap');
  assert.equal(r.currency, 'MYR');
  assert.equal(read('SHOP\nTotal S$ 5.00').currency, 'SGD');
  assert.equal(read('SHOP\nTotal 5.00').currency, null);
});
