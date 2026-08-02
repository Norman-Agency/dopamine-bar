const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const hookPath = path.join(__dirname, '..', 'hooks', 'check_signature.js');

function makeDataDir(config) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-check-signature-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config), 'utf8');
  return dir;
}

function writeTranscript(dir, entries) {
  const file = path.join(dir, 'transcript.jsonl');
  fs.writeFileSync(file, entries.map((e) => JSON.stringify(e)).join('\n'), 'utf8');
  return file;
}

function assistantTurn(text) {
  return { type: 'assistant', message: { content: [{ type: 'text', text }] } };
}

function runHook(payload, dataDir) {
  return spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify(payload),
    env: { ...process.env, DOPAMINE_BAR_DATA: dataDir },
    encoding: 'utf8',
  });
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

test('unsigned reply with strictSignature on blocks with a decision JSON', () => {
  const dir = makeDataDir({ firstName: 'Norman', strictSignature: true });
  try {
    const transcriptPath = writeTranscript(dir, [assistantTurn('all done, no signature here.')]);
    const result = runHook({ transcript_path: transcriptPath }, dir);
    assert.strictEqual(result.status, 0);
    assert.ok(result.stdout.includes('"decision":"block"'), `expected block decision, got: ${result.stdout}`);
  } finally {
    cleanup(dir);
  }
});

test('signed reply passes silently', () => {
  const dir = makeDataDir({ firstName: 'Norman', strictSignature: true });
  try {
    const transcriptPath = writeTranscript(dir, [assistantTurn('all done.\n**Norman** — recap. Next: rest.')]);
    const result = runHook({ transcript_path: transcriptPath }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, '');
  } finally {
    cleanup(dir);
  }
});

test('stop_hook_active suppresses a second block (anti-loop)', () => {
  const dir = makeDataDir({ firstName: 'Norman', strictSignature: true });
  try {
    const transcriptPath = writeTranscript(dir, [assistantTurn('all done, no signature here.')]);
    const result = runHook({ transcript_path: transcriptPath, stop_hook_active: true }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, '');
  } finally {
    cleanup(dir);
  }
});

test('opt-out: strictSignature false skips the check', () => {
  const dir = makeDataDir({ firstName: 'Norman', strictSignature: false });
  try {
    const transcriptPath = writeTranscript(dir, [assistantTurn('all done, no signature here.')]);
    const result = runHook({ transcript_path: transcriptPath }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, '');
  } finally {
    cleanup(dir);
  }
});

test('opt-out: missing firstName skips the check', () => {
  const dir = makeDataDir({});
  try {
    const transcriptPath = writeTranscript(dir, [assistantTurn('all done, no signature here.')]);
    const result = runHook({ transcript_path: transcriptPath }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, '');
  } finally {
    cleanup(dir);
  }
});

test('fail-open: unreadable transcript_path never blocks', () => {
  const dir = makeDataDir({ firstName: 'Norman', strictSignature: true });
  try {
    const missingPath = path.join(dir, 'does-not-exist.jsonl');
    const result = runHook({ transcript_path: missingPath }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, '');
  } finally {
    cleanup(dir);
  }
});
