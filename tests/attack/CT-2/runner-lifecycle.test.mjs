import assert from 'node:assert/strict';
import test from 'node:test';
import { makeRunner, runView } from '../../../site/claim/run.js';

const item = (key, amount) => ({ kind: 'payout', ref: 'factory:' + key, title: key, amount });
const tick = () => new Promise(resolve => setImmediate(resolve));

test('the page receives the running view before each ordinary adapter call', async () => {
  const items = [item('first', '20'), item('second', '3'), item('third', '2')];
  const replies = [true, Promise.resolve(false), true];
  const events = [];
  let ending;
  const runner = makeRunner({
    change(answer) {
      const view = runView(answer.state);
      events.push([view.phase, view.amount, view.step]);
      if (answer.ended) ending = answer.ended;
    },
    claim(reward) {
      events.push(reward.ref);
      return replies.shift();
    },
  });
  runner.owed(items);
  assert.deepEqual(events, [['ready', '25', 0]]);
  runner.press();
  assert.deepEqual(events.slice(1), [['running', '25', 1], 'factory:first']);
  await tick();
  assert.deepEqual(events.slice(3), [
    ['running', '5', 2], 'factory:second', ['running', '5', 3], 'factory:third', ['left', '3', 0],
  ]);
  assert.deepEqual(ending, { landed: 2, left: 1, amount: '22' });
});

test('a failed adapter leaves the view available for a later user-initiated retry', async () => {
  let attempts = 0;
  const ends = [];
  const runner = makeRunner({
    claim() {
      attempts++;
      if (attempts === 1) throw new Error('Fixture unavailable');
      return true;
    },
    change(answer) {
      if (answer.ended) ends.push([answer.ended, answer.burst]);
    },
  });
  runner.owed([item('spring', '19')]);
  runner.press();
  await tick();
  assert.deepEqual(runView(runner.state()), { phase: 'left', amount: '19', step: 0, of: 0 });
  assert.deepEqual(ends, [[{ landed: 0, left: 1, amount: '0' }, false]]);
  runner.press();
  await tick();
  assert.equal(attempts, 2);
  assert.deepEqual(ends[1], [{ landed: 1, left: 0, amount: '19' }, true]);
});

test('a signed-out view stops receiving updates and a fresh view begins quiet', async () => {
  let resolveReply;
  const views = [];
  const runner = makeRunner({
    claim: () => new Promise(resolve => { resolveReply = resolve; }),
    change: answer => views.push(runView(answer.state)),
  });
  runner.owed([item('winter', '8')]);
  runner.press();
  const last = runner.state();
  runner.stop();
  resolveReply(true);
  await tick();
  assert.equal(views.length, 2);
  assert.deepEqual(runner.state(), last);
  const nextPage = makeRunner({ claim: () => true, change: () => {} });
  assert.deepEqual(runView(nextPage.state()), { phase: 'quiet', amount: '0', step: 0, of: 0 });
});
