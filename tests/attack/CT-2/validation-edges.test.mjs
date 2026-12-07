import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRun, runView, startRun } from '../../../site/claim/run.js';

const payout = name => ({ kind: 'payout', ref: `factory:${name}`, title: name, amount: '8' });
const listKeys = ['owed', 'run', 'landed', 'failed'];

test('separate starts own every list, and repeated views return fresh records', () => {
  const first = startRun();
  const second = startRun();
  assert.deepEqual(first, second);
  for (const key of listKeys) assert.notStrictEqual(first[key], second[key], key);
  const view = runView(first);
  assert.deepEqual(view, { phase: 'quiet', amount: '0', step: 0, of: 0 });
  assert.notStrictEqual(view, runView(first));
});

test('both state consumers check all field types before inconsistent state values', () => {
  const badValue = { ...startRun(), phase: 'left', owed: [payout('spring')] };
  const event = { type: 'landed', ref: 42 };
  const readState = [runView, state => nextRun(state, event)];
  for (const read of readState) {
    assert.throws(() => read({ ...badValue, failed: [false] }), TypeError);
    assert.throws(() => read(badValue), RangeError);
  }
  assert.throws(() => nextRun({ ...badValue, phase: 'ready' }, event), TypeError);
});

test('an invalid final event item type is checked before the item limit and earlier invalid amounts', () => {
  const items = Array.from({ length: 201 }, (_, i) => payout(`round-${i}`));
  items[0].amount = '0';
  items[200].title = false;
  const event = { type: 'owed', items };
  const before = structuredClone(event);
  assert.throws(() => nextRun(startRun(), event), TypeError);
  assert.deepEqual(event, before);
  const typed = [...items.slice(0, 200), payout('round-200')];
  assert.throws(() => nextRun(startRun(), { type: 'owed', items: typed }), RangeError);
});

test('a refresh after many earlier landings copies records and preserves the active run', () => {
  const landed = Array.from({ length: 201 }, (_, i) => `factory:past-${i}`);
  const state = {
    phase: 'running', owed: [payout('spring')], run: [payout('spring')], next: 0, landed, failed: [],
  };
  const event = { type: 'owed', items: [payout('past-200'), payout('summer'), payout('spring')] };
  const before = structuredClone({ state, event });
  const fresh = nextRun(state, event).state;
  assert.deepEqual(fresh.owed, event.items.slice(1));
  assert.deepEqual(fresh.run, state.run);
  assert.deepEqual(fresh.landed, landed);
  assert.deepEqual(runView(fresh), { phase: 'running', amount: '16', step: 1, of: 1 });
  for (const key of listKeys) assert.notStrictEqual(fresh[key], state[key], key);
  assert.notStrictEqual(fresh.run[0], state.run[0]);
  assert.notStrictEqual(fresh.owed[0], event.items[1]);
  assert.notStrictEqual(fresh.owed[1], event.items[2]);
  assert.deepEqual({ state, event }, before);
});
