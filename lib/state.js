'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

function dataDir() {
  return process.env.DOPAMINE_BAR_DATA || path.join(os.homedir(), '.claude', 'dopamine-bar');
}

function ensureDir() {
  fs.mkdirSync(dataDir(), { recursive: true });
}

function projectKey(cwd) {
  return String(cwd).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir(), file), 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, obj) {
  ensureDir();
  const target = path.join(dataDir(), file);
  const tmp = target + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
    fs.renameSync(tmp, target);
  } catch (err) {
    try { fs.rmSync(tmp, { force: true }); } catch { /* best effort cleanup */ }
    throw err;
  }
}

function readConfig() { return readJson('config.json', {}); }
function writeConfig(obj) { writeJson('config.json', obj); }
function readState() { return readJson('state.json', { projects: {} }); }

function writeProject(cwd, patch) {
  const s = readState();
  const key = projectKey(cwd);
  s.projects[key] = Object.assign({}, s.projects[key], patch, { updatedAt: Date.now(), cwd: String(cwd) });
  writeJson('state.json', s);
}

module.exports = { dataDir, projectKey, readConfig, writeConfig, readState, writeProject };
