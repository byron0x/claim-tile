import assert from 'node:assert/strict';
import test from 'node:test';
import { mountClaimTile } from '../../../site/claim/mount.js';
import { handClaims, makeStage, settle } from '../../public/fake-dom.mjs';

const payout = (competition, amount) => ({ competition, amount, status: 'claimable' });

test('the page sees the settled phase, balance and button state in each completion callback', async () => {
  const { stage, window } = makeStage({ reduced: true });
  const hand = handClaims();
  const snapshots = [];
  const tile = mountClaimTile({
    root: stage.root, claim: hand.claim,
    ended(result) {
      const button = stage.find('.ct-claim');
      snapshots.push({
        result, phase: stage.find('.ct').getAttribute('data-phase'), words: stage.find('.ct-words').textContent,
        amount: stage.find('.ct-num').textContent, disabled: button.getAttribute('aria-disabled'),
        busy: button.hasAttribute('aria-busy'), share: stage.find('.ct').style.getPropertyValue('--ct-done'),
      });
    },
  }, { window });
  tile.update({ payouts: [payout('summer', '250'), payout('spring', '2000')], pools: [] });
  const initialButton = stage.find('.ct-claim');
  stage.click(initialButton);
  hand.answer(true);
  await settle();
  assert.deepEqual(snapshots, []);
  assert.equal(stage.find('.ct-num').textContent, '250');
  hand.answer(false);
  await settle();
  assert.deepEqual(snapshots, [{
    result: { landed: 1, left: 1, amount: '2000' }, phase: 'left', words: 'Try again', amount: '250',
    disabled: null, busy: false, share: '0',
  }]);
  stage.click(initialButton);
  hand.answer(true);
  await settle();
  assert.deepEqual(snapshots[1], {
    result: { landed: 1, left: 0, amount: '250' }, phase: 'quiet', words: 'Claim all', amount: '0',
    disabled: 'true', busy: false, share: '0',
  });
  assert.equal(stage.find('.ct-claim'), initialButton);
  assert.equal(stage.frameCount(), 0);
  tile.destroy();
});

test('the last animation frame clears without rewriting an amount already rounded to its target', () => {
  const { stage, window } = makeStage();
  const tile = mountClaimTile({ root: stage.root, claim: () => true }, { window });
  tile.update({ payouts: [payout('spring', '10000')], pools: [] });
  const number = stage.find('.ct-num');
  stage.now = 1650;
  stage.frame();
  assert.equal(number.textContent, '10,000');
  assert.equal(stage.frameCount(), 1);
  const writes = stage.texts.length;
  stage.now = 1800;
  stage.frame();
  assert.equal(stage.frameCount(), 0);
  assert.equal(stage.texts.length, writes);
  assert.equal(number.textContent, '10,000');
  tile.destroy();
});
