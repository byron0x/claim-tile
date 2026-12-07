import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

function stylesheet(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
}

const tile = stylesheet('../../../site/claim/tile.css');
const kit = stylesheet('../../../site/kit/kit.css');

// Keyframes have a block of declarations for each stop. Follow the animation's actual name from its selector.
const frames = new Map([...tile.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)]
  .map(([, name, body]) => [name, body]));
const reducedQuery = /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g;
const reduced = [...tile.matchAll(reducedQuery)].map(match => match[1]).join('\n');
const normal = tile.replace(reducedQuery, '');

function property(sheet, selector, key) {
  let result;
  for (const [, selectors, declarations] of sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(',').some(s => s.trim() === selector)) continue;
    for (const declaration of declarations.split(';')) {
      const colon = declaration.indexOf(':');
      if (declaration.slice(0, colon).trim() === key) result = declaration.slice(colon + 1).trim();
    }
  }
  return result;
}

function activeFrames(attribute, toggle, element) {
  const selector = `.ct[${attribute}="${toggle}"] ${element}`;
  const shorthand = property(normal, selector, 'animation');
  assert.ok(shorthand, selector);
  const name = shorthand.split(/\s+/).find(word => frames.has(word));
  assert.ok(name, shorthand);
  return { name, body: frames.get(name), shorthand };
}

test('both pulse values play the same one-shot ring, number and coin movements', () => {
  for (const element of ['.ct-ring', '.ct-num', '.ct-coin']) {
    const first = activeFrames('data-pulse', 'a', element);
    const next = activeFrames('data-pulse', 'b', element);
    assert.notEqual(first.name, next.name, `${element} can start again on a successive landing`);
    assert.equal(first.body.replace(/\s+/g, ''), next.body.replace(/\s+/g, ''), element);
    for (const { shorthand } of [first, next]) {
      assert.doesNotMatch(shorthand, /\binfinite\b/, `${element} moves once per landed claim`);
    }
  }
});

test('each burst stays opaque through two thirds and then fades completely', () => {
  const first = activeFrames('data-burst', 'a', '.ct-burst img');
  const next = activeFrames('data-burst', 'b', '.ct-burst img');
  assert.notEqual(first.name, next.name);
  assert.equal(property(normal, '.ct-burst img', 'opacity'), '0');
  for (const { body, shorthand } of [first, next]) {
    assert.match(shorthand, /(?:^|\s)(?:900ms|0?\.9s)(?:\s|$)/);
    assert.doesNotMatch(shorthand, /\binfinite\b/);
    const stops = [...body.matchAll(/(from|to|[\d.]+%)\s*\{([^{}]*)\}/g)]
      .filter(([, , decls]) => /\bopacity\s*:/.test(decls))
      .map(([, label, decls]) => ({
        percent: label === 'from' ? 0 : label === 'to' ? 100 : parseFloat(label),
        opacity: Number(/\bopacity\s*:\s*([\d.]+)/.exec(decls)[1]),
      })).sort((a, b) => a.percent - b.percent);
    assert.deepEqual(stops[0], { percent: 0, opacity: 1 });
    assert.ok(stops.some(stop => Math.abs(stop.percent - 200 / 3) < 1 && stop.opacity === 1));
    assert.ok(stops.filter(stop => stop.percent < 66).every(stop => stop.opacity === 1));
    assert.deepEqual(stops.at(-1), { percent: 100, opacity: 0 });
  }
});

test('reduced motion pins the button sheen to the resting kit position even while hovered', () => {
  const atRest = property(kit, '.hv-btn-primary::after', 'background-position');
  const swept = property(kit, '.hv-btn-primary:hover:not(:disabled)::after', 'background-position');
  assert.ok(atRest && swept && atRest !== swept, 'the kit moves a separate pseudo-element on hover');
  assert.equal(property(reduced, '.ct-claim::after', 'transition'), 'none');
  assert.equal(property(reduced, '.ct .ct-claim:hover::after', 'background-position'), atRest);
  for (const phase of ['quiet', 'running']) {
    const selector = `.ct[data-phase="${phase}"] .ct-claim::after`;
    assert.equal(property(normal, selector, 'transition'), 'none', phase);
    assert.equal(property(normal, selector, 'background-position'), atRest, phase);
  }
});
