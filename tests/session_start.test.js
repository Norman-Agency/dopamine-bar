const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { projectKey } = require('../lib/state.js');

const hookPath = path.join(__dirname, '..', 'hooks', 'session_start.js');

function makeDataDir(config, stateProjects) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-session-start-'));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config), 'utf8');
  if (stateProjects) {
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ projects: stateProjects }), 'utf8');
  }
  return dir;
}

function makeCwd() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-session-start-cwd-'));
}

function writeProgress(cwd, md) {
  fs.writeFileSync(path.join(cwd, 'PROGRESS.md'), md, 'utf8');
}

function runHook(payload, dataDir) {
  return spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify(payload),
    env: { ...process.env, DOPAMINE_BAR_DATA: dataDir },
    encoding: 'utf8',
  });
}

function readState(dataDir) {
  return JSON.parse(fs.readFileSync(path.join(dataDir, 'state.json'), 'utf8'));
}

function additionalContext(result) {
  const out = JSON.parse(result.stdout);
  return out.hookSpecificOutput.additionalContext;
}

// The context text always contains a fixed example line ("Task ... 50%
// (2/4) · Project ... 25% (1/4)") documenting the expected FORMAT — that
// example must not be confused with the real "Current known state" line
// these tests actually verify.
function stateLine(context) {
  return context.split('\n').pop();
}

function cleanup(...dirs) {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
}

test('PROGRESS.md deleted: no project bar shown, and the memorized entry is removed from state', () => {
  const cwd = makeCwd(); // no PROGRESS.md written
  const key = projectKey(cwd);
  const dataDir = makeDataDir({ firstName: 'Norman' }, {
    [key]: { project: { done: 1, total: 4 }, updatedAt: Date.now() - 1000, cwd },
  });
  try {
    const result = runHook({ cwd, session_id: 'new-session' }, dataDir);
    assert.strictEqual(result.status, 0);
    const context = additionalContext(result);
    const line = stateLine(context);
    assert.ok(!line.includes('Project'), `expected no project bar, got: ${line}`);
    assert.ok(!line.includes('25%'), `expected no leftover percentage, got: ${line}`);
    const state = readState(dataDir);
    assert.strictEqual(state.projects[key].project, undefined);
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('task state written by a previous session does not appear in a new session', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({ firstName: 'Norman' }, {
    [key]: { task: { done: 5, total: 5 }, taskSessionId: 'session-A', updatedAt: Date.now(), cwd },
  });
  try {
    const result = runHook({ cwd, session_id: 'session-B' }, dataDir);
    assert.strictEqual(result.status, 0);
    const context = additionalContext(result);
    const line = stateLine(context);
    assert.ok(!line.includes('Task'), `expected no task bar, got: ${line}`);
    assert.ok(!line.includes('5/5'), `expected no leftover task count, got: ${line}`);
    const state = readState(dataDir);
    assert.strictEqual(state.projects[key].task, undefined);
    assert.strictEqual(state.projects[key].taskSessionId, undefined);
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('task state from the SAME session is shown (positive control)', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({ firstName: 'Norman' }, {
    [key]: { task: { done: 2, total: 4 }, taskSessionId: 'session-A', updatedAt: Date.now(), cwd },
  });
  try {
    const result = runHook({ cwd, session_id: 'session-A' }, dataDir);
    assert.strictEqual(result.status, 0);
    const context = additionalContext(result);
    assert.ok(context.includes('Task') && context.includes('2/4'), `expected task bar, got: ${context}`);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 2, total: 4 });
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('missing session_id in the payload is treated as a session change: task is erased', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({ firstName: 'Norman' }, {
    [key]: { task: { done: 3, total: 3 }, taskSessionId: 'session-A', updatedAt: Date.now(), cwd },
  });
  try {
    const result = runHook({ cwd }, dataDir); // no session_id at all
    assert.strictEqual(result.status, 0);
    const context = additionalContext(result);
    assert.ok(!context.includes('Task'), `expected no task bar, got: ${context}`);
    const state = readState(dataDir);
    assert.strictEqual(state.projects[key].task, undefined);
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('full regression scenario from the bug report: PROGRESS.md gone + brand new session shows nothing', () => {
  const cwd = makeCwd(); // no PROGRESS.md
  const key = projectKey(cwd);
  const dataDir = makeDataDir({ firstName: 'Norman' }, {
    [key]: {
      task: { done: 5, total: 5 },
      taskSessionId: 'old-session',
      project: { done: 1, total: 4 },
      updatedAt: Date.now() - 1000 * 60 * 60,
      cwd,
    },
  });
  try {
    const result = runHook({ cwd, session_id: 'brand-new-session' }, dataDir);
    assert.strictEqual(result.status, 0);
    const context = additionalContext(result);
    assert.ok(context.includes('No task list tracked yet for this project.'), `expected the honest fallback line, got: ${context}`);
    assert.ok(!context.includes('100% (5/5)') && !context.includes('25% (1/4)'), `expected no ghost numbers, got: ${context}`);
    const state = readState(dataDir);
    assert.strictEqual(state.projects[key].task, undefined);
    assert.strictEqual(state.projects[key].project, undefined);
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('PROGRESS.md present: project bar reflects the file, not the memorized value', () => {
  const cwd = makeCwd();
  writeProgress(cwd, '- [x] a\n- [x] b\n- [ ] c\n- [ ] d\n');
  const key = projectKey(cwd);
  const dataDir = makeDataDir({ firstName: 'Norman' }, {
    [key]: { project: { done: 1, total: 4 }, updatedAt: Date.now() - 1000, cwd },
  });
  try {
    const result = runHook({ cwd, session_id: 's1' }, dataDir);
    assert.strictEqual(result.status, 0);
    const context = additionalContext(result);
    assert.ok(context.includes('Project') && context.includes('2/4'), `expected refreshed project bar, got: ${context}`);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].project, { done: 2, total: 4 });
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('missing firstName still shows the setup invitation and never crashes', () => {
  const cwd = makeCwd();
  const dataDir = makeDataDir({}, {});
  try {
    const result = runHook({ cwd, session_id: 's1' }, dataDir);
    assert.strictEqual(result.status, 0);
    const context = additionalContext(result);
    assert.ok(context.includes('/dopamine-bar:setup'));
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('fail-open: malformed JSON input never crashes and never breaks the session', () => {
  const cwd = makeCwd();
  const dataDir = makeDataDir({ firstName: 'Norman' }, {});
  try {
    const result = spawnSync(process.execPath, [hookPath], {
      input: 'not json at all',
      env: { ...process.env, DOPAMINE_BAR_DATA: dataDir },
      encoding: 'utf8',
    });
    assert.strictEqual(result.status, 0);
  } finally {
    cleanup(dataDir, cwd);
  }
});
