const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');

const { renderBar, renderPair } = require('../lib/bars.js');

const scriptPath = path.join(__dirname, '..', 'scripts', 'statusline.js');

// Duplicated on purpose, kept independent from lib/state.js: scripts/statusline.js
// is a self-contained copy (no require('../lib/...')) and must compute the
// SAME project key as lib/state.js#projectKey without importing it. Tests
// build state.json fixtures with this local copy so they stay valid no
// matter which of the two files a concurrent change lands in first.
function projectKeyLocal(cwd) {
  return path.resolve(String(cwd)).replace(/\\/g, '/').toLowerCase();
}

function makeDataDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-statusline-'));
}

function writeState(dir, rawOrProjects) {
  const content = typeof rawOrProjects === 'string' ? rawOrProjects : JSON.stringify({ projects: rawOrProjects });
  fs.writeFileSync(path.join(dir, 'state.json'), content, 'utf8');
}

function writeConfig(dir, config) {
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config), 'utf8');
}

function runStatusline(payload, dataDir) {
  return spawnSync(process.execPath, [scriptPath], {
    input: JSON.stringify(payload),
    env: { ...process.env, DOPAMINE_BAR_DATA: dataDir },
    encoding: 'utf8',
  });
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

const CWD = path.join(os.tmpdir(), 'dopamine-bar-statusline-fixture-project');

test('task written by another session is never shown; the project segment still is', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, {
      [key]: { task: { done: 5, total: 5 }, taskSessionId: 'session-A', project: { done: 1, total: 4 } },
    });
    const result = runStatusline({ cwd: CWD, session_id: 'session-B' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stderr, '');
    assert.ok(!result.stdout.includes('Task'), `must not leak session-A's task, got: ${result.stdout}`);
    assert.ok(result.stdout.includes('Project ' + renderBar(1, 4)), `project segment missing, got: ${result.stdout}`);
  } finally {
    cleanup(dir);
  }
});

test('task written by the CURRENT session is shown', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, {
      [key]: { task: { done: 5, total: 5 }, taskSessionId: 'session-A', project: { done: 1, total: 4 } },
    });
    const result = runStatusline({ cwd: CWD, session_id: 'session-A' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stderr, '');
    assert.strictEqual(result.stdout, renderPair({ done: 5, total: 5 }, { done: 1, total: 4 }));
  } finally {
    cleanup(dir);
  }
});

test('missing session_id in the payload: task is withheld rather than guessed', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, { [key]: { task: { done: 2, total: 4 }, taskSessionId: 'session-A' } });
    const result = runStatusline({ cwd: CWD }, dir); // no session_id at all
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stderr, '');
    assert.strictEqual(result.stdout, 'DopamineBar — no task list yet');
  } finally {
    cleanup(dir);
  }
});

test('no state.json at all: neutral fallback line, no crash', () => {
  const dir = makeDataDir();
  try {
    const result = runStatusline({ cwd: CWD, session_id: 'whatever' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stderr, '');
    assert.strictEqual(result.stdout, 'DopamineBar — no task list yet');
  } finally {
    cleanup(dir);
  }
});

for (const malformed of ['[]', 'null', '"texte"', '{"projects":null}']) {
  test(`malformed-but-valid state.json (${malformed}) never crashes and never prints a trace`, () => {
    const dir = makeDataDir();
    try {
      writeState(dir, malformed);
      const result = runStatusline({ cwd: CWD, session_id: 'whatever' }, dir);
      assert.strictEqual(result.status, 0, `expected exit 0, got ${result.status}, stderr: ${result.stderr}`);
      assert.strictEqual(result.stderr, '', 'no stack trace / error output allowed');
      assert.strictEqual(result.stdout, 'DopamineBar — no task list yet');
    } finally {
      cleanup(dir);
    }
  });
}

test('zero or negative total: both segments withheld', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, {
      [key]: {
        task: { done: 1, total: 0 },
        taskSessionId: 'session-A',
        project: { done: 2, total: -3 },
      },
    });
    const result = runStatusline({ cwd: CWD, session_id: 'session-A' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stderr, '');
    assert.strictEqual(result.stdout, 'DopamineBar — no task list yet');
  } finally {
    cleanup(dir);
  }
});

test('95% ratio never shows a fully filled bar', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, { [key]: { task: { done: 19, total: 20 }, taskSessionId: 'session-A' } });
    const result = runStatusline({ cwd: CWD, session_id: 'session-A' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, 'Task ' + renderBar(19, 20));
    assert.ok(!result.stdout.includes('▓▓▓▓▓▓▓▓▓▓'), `95% must not render as a full bar, got: ${result.stdout}`);
    assert.ok(result.stdout.includes('░'), `95% must keep at least one empty cell, got: ${result.stdout}`);
  } finally {
    cleanup(dir);
  }
});

test('100% ratio shows a fully filled bar', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, { [key]: { task: { done: 20, total: 20 }, taskSessionId: 'session-A' } });
    const result = runStatusline({ cwd: CWD, session_id: 'session-A' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, 'Task ' + renderBar(20, 20));
    assert.ok(result.stdout.includes('▓▓▓▓▓▓▓▓▓▓'), `100% must render a full bar, got: ${result.stdout}`);
  } finally {
    cleanup(dir);
  }
});

test('config firstName is appended after the bars', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, { [key]: { project: { done: 1, total: 4 } } });
    writeConfig(dir, { firstName: 'Norman' });
    const result = runStatusline({ cwd: CWD, session_id: 'session-A' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, renderPair(null, { done: 1, total: 4 }) + ' · Norman');
  } finally {
    cleanup(dir);
  }
});

// --- Parity net -------------------------------------------------------
// This is the regression net the mission asked for: for the same fixtures,
// the permanent bar (this script, self-contained) must render byte-for-byte
// what lib/bars.js renders for the hooks. If this test ever fails without
// either file having changed, the two surfaces have silently diverged again.
test('parity: statusline.js output matches lib/bars.js for identical task+project data', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    const task = { done: 3, total: 7 };
    const project = { done: 1, total: 4 };
    writeState(dir, { [key]: { task, taskSessionId: 'session-A', project } });
    const result = runStatusline({ cwd: CWD, session_id: 'session-A' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, renderPair(task, project));
  } finally {
    cleanup(dir);
  }
});

test('parity: 95% ratio bar cell rendering matches lib/bars.js#renderBar exactly', () => {
  const dir = makeDataDir();
  try {
    const key = projectKeyLocal(CWD);
    writeState(dir, { [key]: { task: { done: 95, total: 100 }, taskSessionId: 'session-A' } });
    const result = runStatusline({ cwd: CWD, session_id: 'session-A' }, dir);
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, 'Task ' + renderBar(95, 100));
  } finally {
    cleanup(dir);
  }
});
