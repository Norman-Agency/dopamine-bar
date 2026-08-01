const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseProgress, readProgressFile } = require('../lib/progress_file.js');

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
test('readProgressFile reads PROGRESS.md from a directory', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopabar-pf-'));
  fs.writeFileSync(path.join(dir, 'PROGRESS.md'), '- [x] a\n- [ ] b\n');
  assert.deepStrictEqual(readProgressFile(dir), { done: 1, total: 2 });
  fs.rmSync(dir, { recursive: true, force: true });
});
test('readProgressFile returns null when PROGRESS.md is missing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopabar-pf-'));
  assert.strictEqual(readProgressFile(dir), null);
  fs.rmSync(dir, { recursive: true, force: true });
});
