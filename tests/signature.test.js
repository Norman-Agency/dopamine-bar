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
