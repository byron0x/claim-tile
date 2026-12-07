import test from 'node:test';
import assert from 'node:assert/strict';
import { mountClaimTile } from '../../../site/claim/mount.js';
import { handClaims, makeStage, settle } from '../../public/fake-dom.mjs';

function member(competition, amount, status = 'claimable') {
  return { payouts: [{ competition, amount, status }], pools: [] };
}

test('N5, N10: keyboard activation reuses the original button and its children through a retry', async () => {
  const { stage, window } = makeStage({ reduced: true });
  const hand = handClaims();
  const tile = mountClaimTile({ root: stage.root, claim: hand.claim }, { window });
  tile.update(member('art', '600', 'waiting'));
  const button = stage.find('.ct-claim');
  const words = stage.find('.ct-words');
  const fill = stage.find('.ct-fill');
  const panel = stage.find('.ct');

  function assertButton(phase, label) {
    assert.equal(stage.find('.ct'), panel);
    assert.equal(stage.find('.ct-claim'), button);
    assert.equal(stage.find('.ct-words'), words);
    assert.equal(stage.find('.ct-fill'), fill);
    assert.equal(panel.getAttribute('data-phase'), phase);
    assert.equal(button.tagName, 'BUTTON');
    assert.equal(button.hasAttribute('disabled'), false);
    assert.equal(words.textContent, label);
    assert.equal(stage.writes.length, 1);
  }

  stage.fire(button, 'focusin');
  stage.click(button);
  assertButton('quiet', 'Claim all');
  tile.update(member('art', '600'));
  assertButton('ready', 'Claim all');
  stage.fire(button, 'keydown', { key: 'Enter' });
  assert.equal(hand.asked.length, 0);
  stage.click(button);
  assertButton('running', 'Claiming 1 of 1');
  assert.equal(hand.asked.length, 1);
  hand.answer(false);
  await settle();
  assertButton('left', 'Try again');
  stage.fire(button, 'keydown', { key: ' ' });
  stage.fire(button, 'keyup', { key: ' ' });
  assert.equal(hand.asked.length, 1);
  stage.click(button);
  hand.answer(true);
  await settle();
  assertButton('quiet', 'Claim all');
  assert.deepEqual(hand.asked.map((item) => item.ref), ['factory:art', 'factory:art']);
  tile.destroy();
});

test('N4, N9: the next signed-in member can claim the same competition at their own amount', async () => {
  const { stage, window } = makeStage({ reduced: true });
  const hand = handClaims();
  const ended = [];
  const options = { root: stage.root, claim: hand.claim, ended: (result) => ended.push(result) };
  const tile = mountClaimTile(options, { window });
  tile.update(member('poster', '120'));
  const formerButton = stage.find('.ct-claim');
  stage.click(formerButton);
  hand.answer(true);
  await settle();
  tile.update(null);
  tile.update(member('poster', '350'));
  const currentButton = stage.find('.ct-claim');
  assert.notEqual(currentButton, formerButton);
  assert.equal(stage.find('.ct').getAttribute('data-phase'), 'ready');
  assert.equal(stage.find('.ct-num').textContent, '350');
  assert.equal(stage.listenerCount(), 1);
  assert.equal(stage.writes.length, 3);
  assert.equal(stage.writes[1], '');
  stage.click(currentButton);
  hand.answer(true);
  await settle();
  assert.deepEqual(hand.asked.map(({ ref, amount }) => [ref, amount]), [
    ['factory:poster', '120'], ['factory:poster', '350'],
  ]);
  assert.deepEqual(ended, [{ landed: 1, left: 0, amount: '120' }, { landed: 1, left: 0, amount: '350' }]);
  tile.destroy();
});

test('N1, N12: a root can be mounted again after teardown and only its current tile responds', async () => {
  const { stage, window } = makeStage({ reduced: true });
  const formerHand = handClaims();
  const former = mountClaimTile({ root: stage.root, claim: formerHand.claim }, { window });
  former.update(member('poster', '75'));
  former.destroy();
  const hand = handClaims();
  const current = mountClaimTile({ root: stage.root, claim: hand.claim }, { window });
  current.update(member('art', '250'));
  const words = stage.find('.ct-words');
  const writes = stage.writes.length;
  former.update(null);
  former.destroy();
  assert.equal(stage.root.hidden, false);
  assert.equal(stage.listenerCount(), 1);
  assert.equal(stage.writes.length, writes);
  assert.equal(stage.find('.ct-words'), words);
  stage.click(words);
  assert.deepEqual(formerHand.asked, []);
  assert.deepEqual(hand.asked.map((item) => item.ref), ['factory:art']);
  hand.answer(true);
  await settle();
  assert.equal(stage.find('.ct').getAttribute('data-phase'), 'quiet');
  current.destroy();
  assert.equal(stage.listenerCount(), 0);
  assert.equal(stage.root.hidden, true);
});
