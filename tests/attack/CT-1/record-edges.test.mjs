import assert from 'node:assert/strict';
import test from 'node:test';
import { owed } from '../../../site/claim/owed.js';

const payout = (competition, amount = '1', status = 'claimable') => ({ competition, amount, status });
const poolDay = (day, amount = '1', pending = false) => ({ pool: 'bugs', day, amount, pending });

test('month ends are inclusive and the following day number is invalid even for zero rewards', () => {
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (const [year, february] of [[2000, 29], [2001, 28], [2096, 29], [2099, 28]]) {
    const ends = [31, february, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const days = ends.map((end, i) => `${year}-${String(i + 1).padStart(2, '0')}-${end}`);
    const pools = days.map(day => poolDay(day)).reverse();
    const expected = days.map((day, i) => ({
      kind: 'pool', ref: `pool:bugs:${day}`, title: `Bug bounty, ${ends[i]} ${names[i]} ${year}`, amount: '1',
    }));
    assert.deepEqual(owed({ payouts: [], pools }), { items: expected, total: '12' });
    for (const [i, day] of days.entries()) {
      const invalid = day.slice(0, -2) + (ends[i] + 1);
      assert.throws(() => owed({ payouts: [], pools: [poolDay(invalid, '0')] }), RangeError, invalid);
    }
  }
});

test('similar slugs keep literal hyphens in references and sort lexically through numeric suffixes', () => {
  const slugs = ['a-2', 'a1', 'a-10', 'a0', 'a--1', 'a-1', '000', 'a'];
  const payouts = slugs.map(slug => payout(slug));
  const { items, total } = owed({ payouts, pools: [] });
  assert.deepEqual(items.map(item => [item.ref, item.title]), [
    ['factory:000', '000'], ['factory:a', 'A'], ['factory:a--1', 'A  1'], ['factory:a-1', 'A 1'],
    ['factory:a-10', 'A 10'], ['factory:a-2', 'A 2'], ['factory:a0', 'A0'], ['factory:a1', 'A1'],
  ]);
  assert.equal(total, '8');
  assert.deepEqual(payouts.map(item => item.competition), slugs);
});

test('duplicate identities still count when both rewards would be omitted', () => {
  const payouts = [payout('winter', '0', 'pending'), payout('winter', '5', 'claimed')];
  assert.throws(() => owed({ payouts, pools: [] }), RangeError);
  const pools = [poolDay('2028-02-29', '0'), poolDay('2028-02-29', '0', true)];
  assert.throws(() => owed({ payouts: [], pools }), RangeError);
});

test('a type error in the last pool takes precedence over an oversized payout list and invalid dates', () => {
  const payouts = Array.from({ length: 101 }, (_, i) => payout(`spring-${i}`, '0', 'waiting'));
  const pools = [poolDay('2001-02-29', '0'), poolDay('2001-03-01', '0', 0)];
  assert.throws(() => owed({ payouts, pools }), TypeError);
  assert.throws(() => owed({ payouts, pools: pools.slice(0, 1) }), RangeError);
});
