const test = require('node:test');
const assert = require('node:assert');
const { renderBar, renderPair } = require('../lib/bars.js');

test('renderBar 3/5 gives 60% with 6 filled cells of 10', () => {
  assert.strictEqual(renderBar(3, 5), '▓▓▓▓▓▓░░░░ 60% (3/5)');
});
test('renderBar 0/4 gives empty bar', () => {
  assert.strictEqual(renderBar(0, 4), '░░░░░░░░░░ 0% (0/4)');
});
test('renderBar full', () => {
  assert.strictEqual(renderBar(4, 4), '▓▓▓▓▓▓▓▓▓▓ 100% (4/4)');
});
test('renderBar total 0 shows placeholder, no crash', () => {
  assert.strictEqual(renderBar(0, 0), '░░░░░░░░░░ — (no list yet)');
});
test('renderPair joins task and project', () => {
  assert.strictEqual(
    renderPair({ done: 1, total: 2 }, { done: 1, total: 4 }),
    'Task ▓▓▓▓▓░░░░░ 50% (1/2) · Project ▓▓▓░░░░░░░ 25% (1/4)'
  );
});
test('renderPair with null project shows task only', () => {
  assert.strictEqual(renderPair({ done: 1, total: 2 }, null), 'Task ▓▓▓▓▓░░░░░ 50% (1/2)');
});
test('renderPair with both null returns empty string', () => {
  assert.strictEqual(renderPair(null, null), '');
});

test('renderBar 19/20 (95%) must not show full bar', () => {
  const result = renderBar(19, 20);
  assert.ok(result.includes('░'), 'Bar must have at least one empty cell for 95%');
  assert.ok(result.includes('95%'), 'Should show 95%');
});

test('renderBar 95/100 (95%) must not show full bar', () => {
  const result = renderBar(95, 100);
  assert.ok(result.includes('░'), 'Bar must have at least one empty cell for 95%');
});

test('renderBar 99/100 (99%) must not show full bar', () => {
  const result = renderBar(99, 100);
  assert.ok(result.includes('░'), 'Bar must have at least one empty cell for 99%');
});

test('renderBar 20/20 (100%) must show full bar', () => {
  assert.strictEqual(renderBar(20, 20), '▓▓▓▓▓▓▓▓▓▓ 100% (20/20)');
});

test('renderBar 1/50 (2%) must show at least one filled cell', () => {
  const result = renderBar(1, 50);
  assert.ok(result.includes('▓'), 'Bar must have at least one filled cell for 1/50');
  assert.ok(result.includes('░'), 'Bar must have empty cells for 1/50');
});
