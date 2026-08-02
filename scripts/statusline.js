#!/usr/bin/env node
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = process.env.DOPAMINE_BAR_DATA || path.join(os.homedir(), '.claude', 'dopamine-bar');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8')); } catch { return fallback; }
}
function key(cwd) {
  return String(cwd).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function bar(done, total, width = 10) {
  if (!total || total < 1) return '';
  const ratio = Math.min(Math.max(done / total, 0), 1);
  const filled = Math.round(ratio * width);
  return '▓'.repeat(filled) + '░'.repeat(width - filled) + ` ${Math.round(ratio * 100)}% (${done}/${total})`;
}

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  let cwd = process.cwd();
  try {
    const input = JSON.parse(raw);
    cwd = (input.workspace && input.workspace.current_dir) || input.cwd || cwd;
  } catch { /* keep default cwd */ }
  const entry = readJson('state.json', { projects: {} }).projects[key(cwd)] || {};
  const config = readJson('config.json', {});
  const parts = [];
  if (entry.task && entry.task.total > 0) parts.push('Task ' + bar(entry.task.done, entry.task.total));
  if (entry.project && entry.project.total > 0) parts.push('Project ' + bar(entry.project.done, entry.project.total));
  if (config.firstName) parts.push(config.firstName);
  process.stdout.write(parts.length ? parts.join(' · ') : 'DopamineBar — no task list yet');
});
