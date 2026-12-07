import assert from 'node:assert/strict';
import test from 'node:test';
import { nextRun, runView, startRun } from '../../../site/claim/run.js';

const spring = { kind: 'payout', ref: 'factory:spring', title: 'Spring', amount: '9007199254740993' };
const day = { kind: 'pool', ref: 'pool:bugs:2026-12-06', title: 'Bug bounty, 6 Dec 2026', amount: '2' };
const winter = { kind: 'payout', ref: 'factory:winter', title: 'Winter', amount: '5' };
const press = { type: 'press' };

function start(items) {
  const ready = nextRun(startRun(), { type: 'owed', items });
  return nextRun(ready.state, press);
}

function settle(previous, type, item) {
  assert.deepEqual(previous.claim, item);
  return nextRun(previous.state, { type, ref: item.ref });
}

test('an item landing between two declines reduces the displayed balance exactly once', () => {
  const first = start([spring, day, winter]);
  assert.deepEqual(runView(first.state), { phase: 'running', amount: '9007199254741000', step: 1, of: 3 });
  const second = settle(first, 'failed', spring);
  assert.deepEqual(runView(second.state), { phase: 'running', amount: '9007199254741000', step: 2, of: 3 });
  assert.equal(second.pulse, false);
  assert.equal(second.ended, null);
  const third = settle(second, 'landed', day);
  assert.deepEqual(runView(third.state), { phase: 'running', amount: '9007199254740998', step: 3, of: 3 });
  assert.equal(third.pulse, true);
  assert.equal(third.burst, false);
  assert.equal(third.ended, null);
  const end = settle(third, 'failed', winter);
  assert.deepEqual(runView(end.state), { phase: 'left', amount: '9007199254740998', step: 0, of: 0 });
  assert.deepEqual(end.ended, { landed: 1, left: 2, amount: '2' });
  assert.deepEqual(end.state.failed, [spring.ref, winter.ref]);
  assert.equal(end.claim, null);
  assert.equal(end.pulse, false);
  assert.equal(end.burst, false);
});

test('successive user retries report only the outcomes of their own run', () => {
  const failedFirst = settle(start([day, winter]), 'failed', day);
  const declined = settle(failedFirst, 'failed', winter);
  assert.deepEqual(declined.ended, { landed: 0, left: 2, amount: '0' });
  assert.equal(declined.burst, false);
  const retry = nextRun(declined.state, press);
  assert.deepEqual(runView(retry.state), { phase: 'running', amount: '7', step: 1, of: 2 });
  const declinedAgain = settle(retry, 'failed', day);
  const partial = settle(declinedAgain, 'landed', winter);
  assert.deepEqual(partial.ended, { landed: 1, left: 1, amount: '5' });
  assert.equal(partial.pulse, true);
  assert.equal(partial.burst, false);
  const finalRetry = nextRun(partial.state, press);
  assert.deepEqual(runView(finalRetry.state), { phase: 'running', amount: '2', step: 1, of: 1 });
  const complete = settle(finalRetry, 'landed', day);
  assert.deepEqual(complete.ended, { landed: 1, left: 0, amount: '2' });
  assert.deepEqual(runView(complete.state), { phase: 'quiet', amount: '0', step: 0, of: 0 });
  assert.deepEqual(complete.state.landed, [winter.ref, day.ref]);
  assert.equal(complete.burst, true);
  assert.equal(complete.pulse, true);
});

test('a fresh list after completion leaves the previous celebration behind and waits for a press', () => {
  const complete = settle(start([day]), 'landed', day);
  assert.equal(complete.burst, true);
  const refreshed = nextRun(complete.state, { type: 'owed', items: [day, winter] });
  assert.deepEqual(runView(refreshed.state), { phase: 'ready', amount: '5', step: 0, of: 0 });
  assert.equal(refreshed.claim, null);
  assert.equal(refreshed.ended, null);
  assert.equal(refreshed.pulse, false);
  assert.equal(refreshed.burst, false);
  const secondRun = nextRun(refreshed.state, press);
  const secondEnd = settle(secondRun, 'landed', winter);
  assert.deepEqual(secondEnd.ended, { landed: 1, left: 0, amount: '5' });
  assert.equal(secondEnd.burst, true);
});
