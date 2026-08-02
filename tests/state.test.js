const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dopabar-'));
process.env.DOPAMINE_BAR_DATA = tmp;
const state = require('../lib/state.js');

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

test('projectKey keeps the full resolved path (lowercased, forward slashes)', () => {
  assert.strictEqual(state.projectKey('C:\\Users\\Bob\\My Proj'), 'c:/users/bob/my proj');
});

test('projectKey gives different keys for my_project and my-project', () => {
  const a = state.projectKey('C:\\Users\\bob\\work\\my_project');
  const b = state.projectKey('C:\\Users\\bob\\work\\my-project');
  assert.notStrictEqual(a, b);
});

test('projectKey gives different keys for My Project and My-Project', () => {
  const a = state.projectKey('C:\\Users\\bob\\work\\My Project');
  const b = state.projectKey('C:\\Users\\bob\\work\\My-Project');
  assert.notStrictEqual(a, b);
});

test('projectKey gives different keys for proj.v2 and proj_v2', () => {
  const a = state.projectKey('C:\\Users\\bob\\work\\proj.v2');
  const b = state.projectKey('C:\\Users\\bob\\work\\proj_v2');
  assert.notStrictEqual(a, b);
});

test('projectKey gives a non-ascii subfolder its own key, distinct from its parent', () => {
  const parent = state.projectKey('C:\\Users\\bob\\work\\parent');
  const child = state.projectKey('C:\\Users\\bob\\work\\parent\\日本語プロジェクト🚀');
  assert.notStrictEqual(parent, child);
});

test('readConfig returns {} when missing', () => {
  assert.deepStrictEqual(state.readConfig(), {});
});
test('writeConfig then readConfig roundtrips', () => {
  state.writeConfig({ firstName: 'Norman', strictSignature: true });
  assert.strictEqual(state.readConfig().firstName, 'Norman');
});
test('writeProject merges task and project independently', () => {
  state.writeProject('C:\\p1', { task: { done: 1, total: 3 } });
  state.writeProject('C:\\p1', { project: { done: 2, total: 5 } });
  const p = state.readState().projects[state.projectKey('C:\\p1')];
  assert.deepStrictEqual(p.task, { done: 1, total: 3 });
  assert.deepStrictEqual(p.project, { done: 2, total: 5 });
  assert.ok(typeof p.updatedAt === 'number');
});
test('corrupt state file is tolerated', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), '{not json');
  assert.deepStrictEqual(state.readState(), { projects: {} });
});

test('readState tolerates a JSON array root', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), '[]');
  assert.deepStrictEqual(state.readState(), { projects: {} });
});
test('readState tolerates a JSON null root', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), 'null');
  assert.deepStrictEqual(state.readState(), { projects: {} });
});
test('readState tolerates a JSON string root', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), '"texte"');
  assert.deepStrictEqual(state.readState(), { projects: {} });
});
test('readState tolerates a null projects field', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), JSON.stringify({ projects: null }));
  assert.deepStrictEqual(state.readState(), { projects: {} });
});
test('readState tolerates an array projects field', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), JSON.stringify({ projects: [] }));
  assert.deepStrictEqual(state.readState(), { projects: {} });
});
test('readState self-heals: a write after a malformed file produces a valid file', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), 'null');
  state.writeProject('C:\\healed', { task: { done: 1, total: 1 } });
  const reloaded = JSON.parse(fs.readFileSync(path.join(tmp, 'state.json'), 'utf8'));
  assert.ok(reloaded.projects && typeof reloaded.projects === 'object');
  assert.ok(reloaded.projects[state.projectKey('C:\\healed')]);
});

test('readConfig tolerates a JSON array root', () => {
  fs.writeFileSync(path.join(tmp, 'config.json'), '[]');
  assert.deepStrictEqual(state.readConfig(), {});
});
test('readConfig tolerates a JSON null root', () => {
  fs.writeFileSync(path.join(tmp, 'config.json'), 'null');
  assert.deepStrictEqual(state.readConfig(), {});
});
test('readConfig tolerates a JSON string root', () => {
  fs.writeFileSync(path.join(tmp, 'config.json'), '"texte"');
  assert.deepStrictEqual(state.readConfig(), {});
});

test('deleteProjectFields removes an existing field, other fields survive', () => {
  const key = state.projectKey('C:\\k2');
  fs.writeFileSync(path.join(tmp, 'state.json'), JSON.stringify({
    projects: { [key]: { task: { done: 1, total: 2 }, project: { done: 3, total: 4 }, cwd: 'C:\\k2', updatedAt: 1 } }
  }));
  state.deleteProjectFields('C:\\k2', ['task']);
  const p = state.readState().projects[key];
  assert.ok(!Object.prototype.hasOwnProperty.call(p, 'task'), 'task field should be removed');
  assert.deepStrictEqual(p.project, { done: 3, total: 4 }, 'other fields survive');
  assert.ok(typeof p.updatedAt === 'number' && p.updatedAt > 1, 'updatedAt is refreshed on change');
});

test('deleteProjectFields is a no-op when the field is absent', () => {
  const key = state.projectKey('C:\\k3');
  fs.writeFileSync(path.join(tmp, 'state.json'), JSON.stringify({
    projects: { [key]: { project: { done: 1, total: 1 }, cwd: 'C:\\k3', updatedAt: 42 } }
  }));
  state.deleteProjectFields('C:\\k3', ['task', 'taskSessionId']);
  const p = state.readState().projects[key];
  assert.deepStrictEqual(p.project, { done: 1, total: 1 });
  assert.strictEqual(p.updatedAt, 42, 'updatedAt untouched when nothing changed');
});

test('deleteProjectFields is a no-op when the project entry does not exist', () => {
  fs.writeFileSync(path.join(tmp, 'state.json'), JSON.stringify({ projects: {} }));
  assert.doesNotThrow(() => state.deleteProjectFields('C:\\does-not-exist', ['task']));
  assert.deepStrictEqual(state.readState(), { projects: {} });
});

test.after(() => {
  cleanup(tmp);
});
