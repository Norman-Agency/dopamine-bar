const test = require('node:test');
const assert = require('node:assert');
const { hasSignature, lastAssistantText } = require('../lib/signature.js');

test('signature present near the end passes', () => {
  assert.strictEqual(hasSignature('long text...\n**Norman** — done. Next: test.', 'Norman'), true);
});
test('case-insensitive match', () => {
  assert.strictEqual(hasSignature('...\nnorman — voilà. Next: go.', 'Norman'), true);
});
test('name only at the very start does not count', () => {
  assert.strictEqual(hasSignature('Norman asked me to do X. ' + 'x'.repeat(600), 'Norman'), false);
});
test('missing name fails', () => {
  assert.strictEqual(hasSignature('all done, see you', 'Norman'), false);
});
test('empty text fails safely', () => {
  assert.strictEqual(hasSignature('', 'Norman'), false);
});
test('lastAssistantText extracts final assistant text from JSONL', () => {
  const jsonl = [
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'first' }] } }),
    JSON.stringify({ type: 'user', message: { content: 'hi' } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'final **Norman** — ok. Next: rest.' }] } }),
  ].join('\n');
  assert.match(lastAssistantText(jsonl), /final \*\*Norman\*\*/);
});
test('lastAssistantText tolerates malformed lines', () => {
  assert.strictEqual(lastAssistantText('not json\n{broken'), '');
});
test('a tool-only final turn yields no text to sign', () => {
  const jsonl = [
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'Let me read the file.' }] } }),
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: {} }] } }),
  ].join('\n');
  assert.strictEqual(lastAssistantText(jsonl), '');
});
test('substring of a longer word does not count as a signature', () => {
  assert.strictEqual(hasSignature('the new file path is lib/state.js.', 'Pat'), false);
  assert.strictEqual(hasSignature('the request timed out once.', 'Tim'), false);
  assert.strictEqual(hasSignature('set the maximum retries to 3.', 'Max'), false);
  assert.strictEqual(hasSignature('the analysis is in report.md.', 'Ana'), false);
  assert.strictEqual(hasSignature('I also refactored the helper.', 'Al'), false);
});
test('a name inside a url or path does not count as a signature', () => {
  assert.strictEqual(hasSignature('cloned from norman-agency.com/tools', 'Norman'), false);
  assert.strictEqual(hasSignature('see docs/norman/readme.md', 'Norman'), false);
  assert.strictEqual(hasSignature('mail norman@example.com', 'Norman'), false);
});
test('real signature shapes are recognised', () => {
  assert.strictEqual(hasSignature('all done.\n**Norman** — recap. Next: ship it.', 'Norman'), true);
  assert.strictEqual(hasSignature('all done.\nNorman — recap. Next: ship it.', 'Norman'), true);
  assert.strictEqual(hasSignature('all done. Thanks, Norman.', 'Norman'), true);
  assert.strictEqual(hasSignature('tout est fait.\n**Anne-Marie** — resume. Next: go.', 'Anne-Marie'), true);
});
test('a word straddling the tail boundary is not mistaken for a signature', () => {
  const text = 'x'.repeat(500) + 'supernorman';
  assert.strictEqual(hasSignature(text, 'Norman'), false);
});
test('a signature just inside the tail window still counts', () => {
  const text = 'x'.repeat(500) + '\n**Norman** — recap. Next: go.';
  assert.strictEqual(hasSignature(text, 'Norman'), true);
});
