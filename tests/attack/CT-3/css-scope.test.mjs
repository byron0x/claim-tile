import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../../site/claim/tile.css', import.meta.url), 'utf8');

// Preserve literal attribute values so that pulse A and pulse B remain distinct selectors.
function blocks(text) {
  const result = [];
  const parents = [];
  const tokens = /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{}]|[^{}"'\/]+|./gs;
  let pending = '';
  for (const [token] of text.matchAll(tokens)) {
    if (token.startsWith('/*')) pending += ' ';
    else if (token === '{') {
      parents.push(pending.trim());
      pending = '';
    } else if (token === '}') {
      const header = parents.pop();
      if (pending.trim()) result.push({ header, parents: [...parents], body: pending });
      pending = '';
    } else pending += token;
  }
  return result;
}

const rules = blocks(css);
const reduced = rule => rule.parents.some(p => /^@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/i.test(p));
const selectorList = header => header.split(/,(?![^(]*\))/).map(s => s.trim().replace(/\s+/g, ' '));
const motion = rule => [...rule.body.matchAll(/(?:^|;)\s*(animation|transition)\s*:\s*([^;]+)/gi)]
  .map(([, prop, value]) => [prop.toLowerCase(), value.trim().toLowerCase()]);

test('each conditional selector disables its own motion even when its attribute has two values', () => {
  const laterOverrides = new Set();
  for (const rule of [...rules].reverse()) {
    if (!rule.header.startsWith('.')) continue;
    for (const selector of selectorList(rule.header)) {
      for (const [property, value] of motion(rule)) {
        const key = [selector, property].join('\n');
        if (reduced(rule) && value === 'none') laterOverrides.add(key);
        if (!reduced(rule) && value !== 'none') {
          assert.ok(laterOverrides.has(key), selector + ' needs a later reduced-motion override for ' + property);
        }
      }
    }
  }
});

test('tile variables used by transforms resolve, and literal offsets and rotations have compatible units', () => {
  const properties = new Map();
  for (const rule of rules) {
    for (const [, name, value] of rule.body.matchAll(/(?:^|;)\s*(--ct-[\w-]+)\s*:\s*([^;]+)/g)) {
      if (!properties.has(name)) properties.set(name, []);
      properties.get(name).push(value.trim());
    }
  }
  const call = /\b(translate[xy]?|rotate|scale[xy]?)\(\s*(var\([^()]+\)(?:\s*,\s*var\([^()]+\))*)\s*\)/gi;
  const units = { translate: ['px', 'em', '%'], rotate: ['deg', 'turn'], scale: ['', '%'] };
  for (const rule of rules) {
    for (const [, transform] of rule.body.matchAll(/(?:^|;)\s*transform\s*:\s*([^;]+)/gi)) {
      for (const [, fn, args] of transform.matchAll(call)) {
        for (const [, name, fallback] of args.matchAll(/var\(\s*(--ct-[\w-]+)\s*(,)?/g)) {
          if (!fallback && name !== '--ct-done') assert.ok(properties.has(name), 'Missing transform variable ' + name);
          for (const value of properties.get(name) ?? []) {
            const literal = /^([+-]?(?:\d*\.)?\d+)([a-z]+|%)?$/i.exec(value);
            if (!literal) continue;
            const unit = (literal[2] ?? '').toLowerCase();
            if (unit === '' && Number(literal[1]) === 0) continue;
            const kind = fn.toLowerCase().replace(/[xy]$/, '');
            assert.ok(units[kind].includes(unit), fn + ' cannot use ' + name + ' = ' + value);
          }
        }
      }
    }
  }
});
