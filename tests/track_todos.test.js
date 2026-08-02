const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { projectKey } = require('../lib/state.js');

const hookPath = path.join(__dirname, '..', 'hooks', 'track_todos.js');

function makeDataDir(stateProjects) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-track-todos-'));
  if (stateProjects) {
    fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ projects: stateProjects }), 'utf8');
  }
  return dir;
}

function makeCwd() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-track-todos-cwd-'));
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

function cleanup(...dirs) {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
}

function todo(status) {
  return { content: 'x', status, activeForm: 'x' };
}

test('non-empty todos: writes task with done/total and the session_id alongside it', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({});
  try {
    const result = runHook({
      cwd,
      session_id: 'sess-1',
      tool_input: { todos: [todo('completed'), todo('pending')] },
    }, dataDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 1, total: 2 });
    assert.strictEqual(state.projects[key].taskSessionId, 'sess-1');
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('empty todos list removes the task entry instead of writing {done:0,total:0}', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({
    [key]: { task: { done: 2, total: 2 }, taskSessionId: 'sess-1', updatedAt: Date.now(), cwd },
  });
  try {
    const result = runHook({ cwd, session_id: 'sess-1', tool_input: { todos: [] } }, dataDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.strictEqual(state.projects[key].task, undefined);
    assert.strictEqual(state.projects[key].taskSessionId, undefined);
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('PROGRESS.md edited (Edit/Write/MultiEdit style call, no todos): project entry refreshes immediately', () => {
  const cwd = makeCwd();
  writeProgress(cwd, '- [x] a\n- [ ] b\n- [ ] c\n- [ ] d\n'); // 1/4 memorized
  const key = projectKey(cwd);
  const dataDir = makeDataDir({
    [key]: { project: { done: 1, total: 4 }, updatedAt: Date.now(), cwd },
  });
  try {
    // Simulate the file being edited to 3/4 done, then the PostToolUse hook
    // firing for the Edit tool (tool_input has no `todos` field at all).
    writeProgress(cwd, '- [x] a\n- [x] b\n- [x] c\n- [ ] d\n');
    const result = runHook({
      cwd,
      session_id: 'sess-1',
      tool_input: { file_path: path.join(cwd, 'PROGRESS.md') },
    }, dataDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].project, { done: 3, total: 4 });
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('PROGRESS.md deleted then an Edit-style call fires: memorized project entry is removed', () => {
  const cwd = makeCwd(); // PROGRESS.md never written / already deleted
  const key = projectKey(cwd);
  const dataDir = makeDataDir({
    [key]: { project: { done: 2, total: 4 }, updatedAt: Date.now(), cwd },
  });
  try {
    const result = runHook({
      cwd,
      session_id: 'sess-1',
      tool_input: { file_path: path.join(cwd, 'other-file.txt') },
    }, dataDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.strictEqual(state.projects[key].project, undefined);
  } finally {
    cleanup(dataDir, cwd);
  }
});

test('fail-open: malformed JSON input never crashes', () => {
  const cwd = makeCwd();
  const dataDir = makeDataDir({});
  try {
    const result = spawnSync(process.execPath, [hookPath], {
      input: 'not json at all',
      env: { ...process.env, DOPAMINE_BAR_DATA: dataDir },
      encoding: 'utf8',
    });
    assert.strictEqual(result.status, 0);
    assert.strictEqual(result.stdout, '');
  } finally {
    cleanup(dataDir, cwd);
  }
});
