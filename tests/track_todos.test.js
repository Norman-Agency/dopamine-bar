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

// One empty config dir shared by every test that has no task directory of its
// own. Created once instead of per call, which used to leak a temp dir on each
// runHook and pile up hundreds of them in %TEMP% over a few suite runs.
const emptyConfigDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-empty-config-'));
test.after(() => fs.rmSync(emptyConfigDir, { recursive: true, force: true }));

function runHook(payload, dataDir, configDir) {
  const env = { ...process.env, DOPAMINE_BAR_DATA: dataDir };
  // Point the hook at a throwaway ~/.claude so a test never reads (or writes)
  // the real task list of the session running the suite.
  env.CLAUDE_CONFIG_DIR = configDir || emptyConfigDir;
  return spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify(payload),
    env,
    encoding: 'utf8',
  });
}

function task(id, status) {
  return { id: String(id), subject: 'x', description: 'x', status, blocks: [], blockedBy: [] };
}

// Mirrors the on-disk layout Claude Code uses for the Task* tools:
// <config>/tasks/<session_id>/<id>.json, one file per task.
function makeTasksDir(sessionId, statuses) {
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-config-'));
  const dir = path.join(configDir, 'tasks', sessionId);
  fs.mkdirSync(dir, { recursive: true });
  // The marker files real task dirs carry. They are given task-shaped, PARSEABLE
  // contents on purpose: an empty .lock is rejected by the JSON.parse guard
  // whether or not the .json extension filter exists, so a blank one would let
  // a filterless implementation pass every assertion below.
  fs.writeFileSync(path.join(dir, '.lock'), JSON.stringify(task(98, 'completed')), 'utf8');
  fs.writeFileSync(path.join(dir, '.highwatermark'), JSON.stringify(task(99, 'completed')), 'utf8');
  statuses.forEach((status, i) => {
    fs.writeFileSync(path.join(dir, `${i + 1}.json`), JSON.stringify(task(i + 1, status)), 'utf8');
  });
  return configDir;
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

test('Task* call: counts the session task files, in_progress counts toward total only', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({});
  // The in_progress entry is the point: a task being worked on is NOT done, and
  // the marker files (.lock/.highwatermark) hold task-shaped JSON so this also
  // pins the .json extension filter rather than the parse fallback.
  const configDir = makeTasksDir('sess-1', ['completed', 'in_progress', 'pending']);
  try {
    // A TaskCreate/TaskUpdate payload carries a single task in tool_input, never
    // a list — so done/total can only come from the directory on disk.
    const result = runHook({
      cwd,
      session_id: 'sess-1',
      tool_name: 'TaskUpdate',
      tool_input: { taskId: '2', status: 'in_progress' },
    }, dataDir, configDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 1, total: 3 });
    assert.strictEqual(state.projects[key].taskSessionId, 'sess-1');
  } finally {
    cleanup(dataDir, cwd, configDir);
  }
});

test('Task* call: a task file that is not a task object is ignored, both bars survive', () => {
  const cwd = makeCwd();
  writeProgress(cwd, '- [x] a\n- [x] b\n- [ ] c\n');
  const key = projectKey(cwd);
  const dataDir = makeDataDir({});
  const configDir = makeTasksDir('sess-1', ['completed', 'pending']);
  const dir = path.join(configDir, 'tasks', 'sess-1');
  // Parses fine, is not a task. Without the shape guard the null one throws a
  // TypeError that the hook swallows — taking the PROGRESS.md refresh with it.
  fs.writeFileSync(path.join(dir, '3.json'), 'null', 'utf8');
  fs.writeFileSync(path.join(dir, '4.json'), '[]', 'utf8');
  fs.writeFileSync(path.join(dir, '5.json'), JSON.stringify({ id: '5', subject: 'no status yet' }), 'utf8');
  try {
    const result = runHook({ cwd, session_id: 'sess-1', tool_name: 'TaskCreate', tool_input: {} }, dataDir, configDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 1, total: 2 });
    assert.deepStrictEqual(state.projects[key].project, { done: 2, total: 3 });
  } finally {
    cleanup(dataDir, cwd, configDir);
  }
});

test('Task* call: every task deleted removes the entry, and the Project bar is left standing', () => {
  const cwd = makeCwd();
  writeProgress(cwd, '- [x] a\n- [ ] b\n- [ ] c\n- [ ] d\n');
  const key = projectKey(cwd);
  const dataDir = makeDataDir({
    [key]: { task: { done: 1, total: 2 }, taskSessionId: 'sess-1', updatedAt: Date.now(), cwd },
  });
  const configDir = makeTasksDir('sess-1', []); // dir exists, holds only the marker files
  try {
    const result = runHook({ cwd, session_id: 'sess-1', tool_name: 'TaskUpdate', tool_input: {} }, dataDir, configDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.strictEqual(state.projects[key].task, undefined);
    assert.strictEqual(state.projects[key].taskSessionId, undefined);
    // Clearing the task list must never take the project bar down with it.
    assert.deepStrictEqual(state.projects[key].project, { done: 1, total: 4 });
  } finally {
    cleanup(dataDir, cwd, configDir);
  }
});

test('no CLAUDE_CONFIG_DIR: the task dir is found under the home directory', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({});
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dopamine-bar-home-'));
  fs.mkdirSync(path.join(home, '.claude', 'tasks', 'sess-1'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', 'tasks', 'sess-1', '1.json'), JSON.stringify(task(1, 'completed')), 'utf8');
  try {
    // Nearly every real install has CLAUDE_CONFIG_DIR unset, so the
    // os.homedir() default is the path users actually take. Every other test
    // sets the env var, which left this line with no coverage at all.
    const env = { ...process.env, DOPAMINE_BAR_DATA: dataDir, HOME: home, USERPROFILE: home };
    delete env.CLAUDE_CONFIG_DIR;
    const result = spawnSync(process.execPath, [hookPath], {
      input: JSON.stringify({ cwd, session_id: 'sess-1', tool_name: 'TaskCreate', tool_input: {} }),
      env,
      encoding: 'utf8',
    });
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 1, total: 1 });
  } finally {
    cleanup(dataDir, cwd, home);
  }
});

test('a session id that is not a single path segment is refused, not normalized', () => {
  const cwd = makeCwd();
  const key = projectKey(cwd);
  const dataDir = makeDataDir({
    [key]: { task: { done: 1, total: 2 }, taskSessionId: 'sess-1', updatedAt: Date.now(), cwd },
  });
  const configDir = makeTasksDir('sess-1', ['completed']);
  // path.join collapses '..', so this would otherwise resolve to <config>/tasks
  // and count any stray JSON carrying a "status" field as a task.
  fs.writeFileSync(path.join(configDir, 'tasks', 'stray.json'), JSON.stringify({ status: 'completed' }), 'utf8');
  try {
    const result = runHook({ cwd, session_id: '..', tool_name: 'TaskCreate', tool_input: {} }, dataDir, configDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 1, total: 2 }); // untouched
  } finally {
    cleanup(dataDir, cwd, configDir);
  }
});

test('no task dir for this session: an Edit-style call leaves a TodoWrite task entry alone', () => {
  const cwd = makeCwd();
  writeProgress(cwd, '- [x] a\n- [ ] b\n');
  const key = projectKey(cwd);
  const dataDir = makeDataDir({
    [key]: { task: { done: 3, total: 4 }, taskSessionId: 'sess-1', updatedAt: Date.now(), cwd },
  });
  const configDir = makeTasksDir('some-other-session', ['pending']);
  try {
    // Regression guard: on a TodoWrite harness there is no task dir for the
    // current session, and a plain Write must never wipe the task bar.
    const result = runHook({
      cwd,
      session_id: 'sess-1',
      tool_name: 'Write',
      tool_input: { file_path: path.join(cwd, 'PROGRESS.md') },
    }, dataDir, configDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 3, total: 4 });
    assert.deepStrictEqual(state.projects[key].project, { done: 1, total: 2 });
  } finally {
    cleanup(dataDir, cwd, configDir);
  }
});

test('Task* call: an unreadable task file leaves the stored count alone rather than undercounting', () => {
  const cwd = makeCwd();
  writeProgress(cwd, '- [x] a\n- [ ] b\n');
  const key = projectKey(cwd);
  const dataDir = makeDataDir({
    [key]: { task: { done: 1, total: 3 }, taskSessionId: 'sess-1', updatedAt: Date.now(), cwd },
  });
  const configDir = makeTasksDir('sess-1', ['completed', 'pending']);
  // Mid-rewrite by the tool that owns the file. Counting the other two would
  // publish 1/2 for a 3-task list — a number no live list backs. Skipping the
  // update keeps the last good count until the next Task* event corrects it.
  fs.writeFileSync(path.join(configDir, 'tasks', 'sess-1', '3.json'), '{ not json', 'utf8');
  try {
    const result = runHook({ cwd, session_id: 'sess-1', tool_name: 'TaskCreate', tool_input: {} }, dataDir, configDir);
    assert.strictEqual(result.status, 0);
    const state = readState(dataDir);
    assert.deepStrictEqual(state.projects[key].task, { done: 1, total: 3 });
    assert.strictEqual(state.projects[key].taskSessionId, 'sess-1');
    assert.deepStrictEqual(state.projects[key].project, { done: 1, total: 2 }); // still refreshed
  } finally {
    cleanup(dataDir, cwd, configDir);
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
