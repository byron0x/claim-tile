import assert from 'node:assert/strict';
import test from 'node:test';
import { mountClaimTile } from '../../../site/claim/mount.js';
import { makeStage } from '../../public/fake-dom.mjs';

function mount(reduced = false) {
  const { window, stage } = makeStage({ reduced });
  const tile = mountClaimTile({ root: stage.root, claim: () => true }, { window });
  return { stage, tile };
}

const rewards = (...amounts) => ({
  payouts: amounts.map((amount, index) => ({ competition: `round-${index}`, status: 'pending', amount })),
  pools: [],
});
const numberOf = stage => stage.find('.ct-num').textContent;

test('a refresh with a different reward breakdown preserves the original count and deadline', () => {
  const { stage, tile } = mount();
  tile.update(rewards('16000'));
  stage.advance(300);
  const displayed = numberOf(stage);
  const writes = stage.texts.length;
  tile.update(rewards('12000', '4000'));
  assert.equal(numberOf(stage), displayed);
  assert.equal(stage.texts.length, writes);
  assert.equal(stage.frameCount(), 1);
  stage.advance(600);
  stage.frame();
  assert.equal(numberOf(stage), '15,000');
  stage.advance(900);
  stage.frame();
  assert.equal(numberOf(stage), '16,000');
  assert.equal(stage.frameCount(), 0);
});

test('retargeting to the actual intermediate number cancels a move above safe integer precision', () => {
  const { stage, tile } = mount();
  tile.update(rewards('9'.repeat(30), '1'));
  stage.advance(900);
  stage.frame();
  const halfwayAmount = 15n * (10n ** 30n) / 16n;
  const formatted = halfwayAmount.toLocaleString('en-US');
  assert.equal(numberOf(stage), formatted);
  const writes = stage.texts.length;
  tile.update(rewards(halfwayAmount.toString()));
  stage.advance(2000);
  assert.equal(numberOf(stage), formatted);
  assert.equal(stage.texts.length, writes);
  assert.equal(stage.frameCount(), 0);
});

test('a one-unit move across the thousands separator has no redundant writes after reduced motion is lifted', () => {
  const { stage, tile } = mount(true);
  tile.update(rewards('1000'));
  assert.equal(numberOf(stage), '1,000');
  assert.equal(stage.frameCount(), 0);
  const num = stage.find('.ct-num');
  const writes = () => stage.texts.filter(entry => entry.element === num).map(entry => entry.text);
  const before = writes().length;
  stage.reduced = false;
  tile.update(rewards('999'));
  assert.equal(stage.frameCount(), 1);
  stage.advance(250);
  assert.equal(numberOf(stage), '1,000');
  stage.advance(250);
  stage.frame();
  assert.deepEqual(writes().slice(before), ['999']);
  assert.equal(stage.frameCount(), 0);
  stage.reduced = true;
  tile.update(rewards('1000'));
  assert.equal(numberOf(stage), '1,000');
  assert.equal(stage.frameCount(), 0);
});
