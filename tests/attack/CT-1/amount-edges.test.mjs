import assert from 'node:assert/strict';
import test from 'node:test';
import { amountText, between, owed } from '../../../site/claim/owed.js';

test('O8: long sums retain interior zeros and the last digit at each comma alignment', () => {
  const formatted = [
    '67,000,001,020,003,400,050,006,700,008,090,901,001',
    '567,000,001,020,003,400,050,006,700,008,090,901,001',
    '4,567,000,001,020,003,400,050,006,700,008,090,901,001',
  ];
  for (const text of formatted) {
    assert.equal(amountText(text.replaceAll(',', '')), text);
  }
});

test('M3, M4, O5: all 200 largest legal rewards carry into a 33-digit sum', () => {
  const amount = '9'.repeat(30);
  const payouts = Array.from({ length: 100 }, (_, i) => ({
    competition: 'sample-' + i, amount, status: i % 2 === 0 ? 'claimable' : 'pending',
  }));
  const pools = Array.from({ length: 100 }, (_, i) => ({
    pool: 'bugs', day: (2000 + i) + '-01-01', amount, pending: i % 2 === 0,
  }));

  const ledger = owed({ payouts, pools });
  assert.equal(ledger.items.length, 200);
  assert.ok(ledger.items.every(item => item.amount === amount));
  assert.equal(ledger.total, '199999999999999999999999999999800');
});

test('O9: a three-unit move crosses its exact step boundaries on either side of a power of ten', () => {
  const low = 10n ** 39n - 2n;
  const high = low + 3n;
  for (const [part, steps] of [[0, 0n], [3333, 0n], [3334, 1n], [6666, 1n], [6667, 2n], [9999, 2n], [10000, 3n]]) {
    assert.equal(between(String(low), String(high), part), String(low + steps));
    assert.equal(between(String(high), String(low), part), String(high - steps));
  }
});

test('O9: a non-round share of a 40-digit interval retains the last units in both directions', () => {
  const low = '1000000000000000000000000000000000000123';
  const high = '9999999999999999999999999999999999999993';
  assert.equal(between(low, high, 8765), '8888500000000000000000000000000000000009');
  assert.equal(between(high, low, 8765), '2111500000000000000000000000000000000107');
});
