const test = require('node:test');
const assert = require('node:assert');
const { parseProgress } = require('../lib/progress_file.js');

test('counts checked and unchecked boxes', () => {
  const md = '# P\n- [x] one\n- [ ] two\n- [X] three\n* [ ] four\ntext\n';
  assert.deepStrictEqual(parseProgress(md), { done: 2, total: 4 });
});
test('no boxes gives 0/0', () => {
  assert.deepStrictEqual(parseProgress('# empty\nhello'), { done: 0, total: 0 });
});
test('indented boxes count too', () => {
  assert.deepStrictEqual(parseProgress('  - [x] a\n  - [ ] b'), { done: 1, total: 2 });
});
