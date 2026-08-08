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
  assert.strictEqual(hasSignature('tout est fait.\n**Anne-Marie** — resume. Next: go.', 'Anne-Marie'), true);
});

// NOTE: this used to assert hasSignature('all done. Thanks, Norman.', 'Norman')
// === true, back when a bare word-match anywhere in the tail was enough. It
// no longer holds, on purpose: "Thanks, Norman." has no marker attached to
// the name (a comma before, a period after — neither is a signature
// separator) and nothing follows it. That is exactly the "bare mention, no
// recap/action" shape the structural rule exists to reject — it belongs
// with the false positives below, not with the real signatures above.
test('a bare mention of the name with no attached marker is not a signature', () => {
  assert.strictEqual(hasSignature('all done. Thanks, Norman.', 'Norman'), false);
});
test('a word straddling the tail boundary is not mistaken for a signature', () => {
  const text = 'x'.repeat(500) + 'supernorman';
  assert.strictEqual(hasSignature(text, 'Norman'), false);
});
test('a signature just inside the tail window still counts', () => {
  const text = 'x'.repeat(500) + '\n**Norman** — recap. Next: go.';
  assert.strictEqual(hasSignature(text, 'Norman'), true);
});

// --- Adversarial review follow-up: bare word-match is not a signature. ---
// A signature has structure: the name touching a marker (asterisks, start
// of line, or an attached dash/colon), with real recap/action text after it.
// These four reproduce the false positives from the adversarial review —
// each is a bare mention of the name, not a signature — and must be false.

test('false positive: name quoted inside a blockquoted log line', () => {
  const text = 'investigating the failure.\n> Example error log: "user Norman not found"';
  assert.strictEqual(hasSignature(text, 'Norman'), false);
});

test('false positive: name alone on the last line, nothing else', () => {
  const text = 'All done, see the report.\nNorman';
  assert.strictEqual(hasSignature(text, 'Norman'), false);
});

test('false positive: name inside a fenced code block', () => {
  const text = 'All good.\n```js\nconst user = "Norman";\n```';
  assert.strictEqual(hasSignature(text, 'Norman'), false);
});

test('false positive: name inside a blockquote citation', () => {
  const text = 'context.\n> The user Norman reported this issue last week.';
  assert.strictEqual(hasSignature(text, 'Norman'), false);
});

// --- Authentic signature shapes, multiple languages, must be recognised. ---
// The rule is deliberately language-neutral: no keyword like "Next:" is
// required, only the structural pattern (name + attached marker + trailing
// text) shared by every real signature the product produces.

test('authentic signature: English, bold name + em dash', () => {
  const text = 'done.\n**Norman** — recap in one sentence. Next: one action.';
  assert.strictEqual(hasSignature(text, 'Norman'), true);
});

test('authentic signature: French, name at line start + em dash', () => {
  const text = 'fait.\nNorman — récapitulatif en une phrase. Prochaine action : une seule chose.';
  assert.strictEqual(hasSignature(text, 'Norman'), true);
});

test('authentic signature: Spanish, leading em dash + colon', () => {
  const text = 'listo.\n— Norman : resumen. Siguiente: una acción.';
  assert.strictEqual(hasSignature(text, 'Norman'), true);
});

test('authentic signature: compound name, bold + em dash', () => {
  const text = 'tout est fait.\n**Anne-Marie** — done. Next: ship it.';
  assert.strictEqual(hasSignature(text, 'Anne-Marie'), true);
});

test('tricky real case: a valid signature followed by a trailing code block', () => {
  const text = '**Norman** — recap in one sentence. Next: run the tests.\n```js\nconsole.log("ok");\n```';
  assert.strictEqual(hasSignature(text, 'Norman'), true);
});

// Real false positive observed in production (2026-08-08): the reply ended
// with an install-command code block, progress bars, then a valid signature.
// The 500-char tail window opened INSIDE the closed code block, so the only
// fence left in the tail was the CLOSING one — which stripNoise misread as
// an opening fence, swallowing everything after it, signature included. The
// Stop hook then blocked a correctly signed reply, in a loop.
test('real bug: tail window opening inside a closed code block must not swallow the signature', () => {
  const text = [
    'Install it like this:',
    '```',
    'x'.repeat(600), // pushes the opening fence out of the 500-char tail
    '```',
    '',
    'Project ▓▓▓▓▓▓▓▓▓▓ 100 % (9/9)',
    '',
    '**Norman** — plugin published. Next: install it.',
  ].join('\n');
  assert.strictEqual(hasSignature(text, 'Norman'), true);
});
