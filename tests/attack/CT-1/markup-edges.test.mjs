import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { owed, tileMarkup } from '../../../site/claim/owed.js';

const sample = readFileSync(new URL('../../../site/claim/sample.html', import.meta.url), 'utf8');
const tiles = new Map();
for (const match of sample.matchAll(/<div class="ct hv-glass" data-phase="(\w+)">[\s\S]*?<\/div>/g)) {
  if (!tiles.has(match[1])) tiles.set(match[1], match[0]);
}

function sampleWith(phase, display, words) {
  return tiles.get(phase)
    .replace(/<b class="ct-num">[\d,]+<\/b>/, `<b class="ct-num">${display}</b>`)
    .replace(/<span class="ct-words">[^<]+<\/span>/, `<span class="ct-words">${words}</span>`);
}

test('a forty-digit display sum keeps each zero-padded group in every phase', () => {
  const amount = '8' + '001'.repeat(13);
  const display = '8' + ',001'.repeat(13);
  const views = [
    ['quiet', 0, 0, 'Claim all'],
    ['ready', 0, 0, 'Claim all'],
    ['running', 109, 200, 'Claiming 109 of 200'],
    ['left', 0, 0, 'Try again'],
  ];
  for (const [phase, step, of, words] of views) {
    assert.equal(tileMarkup({ phase, step, of, amount }), sampleWith(phase, display, words));
  }
});

test('progress at one, two and three digits changes only the words in the running tile', () => {
  for (const [step, of] of [[1, 1], [1, 200], [9, 200], [10, 200], [99, 200], [100, 200], [200, 200]]) {
    const view = { phase: 'running', amount: '1000', step, of };
    assert.equal(tileMarkup(view), sampleWith('running', '1,000', `Claiming ${step} of ${of}`));
  }
});

test('zero displayed while the phase changes keeps the correct action and accessibility attributes', () => {
  const common = { amount: '0', step: 0, of: 0, title: 'Spring review' };
  assert.equal(tileMarkup({ ...common, phase: 'ready' }), sampleWith('ready', '0', 'Claim all'));
  const running = tileMarkup({ ...common, phase: 'running', step: 1, of: 1 });
  assert.equal(running, sampleWith('running', '0', 'Claiming 1 of 1'));
  assert.equal(tileMarkup({ ...common, phase: 'left' }), sampleWith('left', '0', 'Try again'));
  assert.equal(tileMarkup({ ...common, phase: 'quiet' }), sampleWith('quiet', '0', 'Claim all'));
});

test('each slug separator and each part of a leap-day bounty title is preserved', () => {
  const payouts = ['7--day', 'day-2', 'day--2'].map(competition => ({ competition, amount: '1', status: 'pending' }));
  const pools = ['security', 'bugs'].map(pool => ({ pool, day: '2000-02-29', pending: false, amount: '2' }));
  const titles = owed({ payouts, pools }).items.map(item => item.title);
  assert.deepEqual(titles, ['7  day', 'Day  2', 'Day 2', 'Bug bounty, 29 Feb 2000', 'Security bounty, 29 Feb 2000']);
});
