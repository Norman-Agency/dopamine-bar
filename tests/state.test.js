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

test('projectKey slugs a windows path', () => {
  assert.strictEqual(state.projectKey('C:\\Users\\bob\\My Proj'), 'c-users-bob-my-proj');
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

test.after(() => {
  cleanup(tmp);
});
