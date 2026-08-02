#!/usr/bin/env node
'use strict';

// This script is COPIED ALONE into the user's personal ~/.claude/dopamine-bar
// folder by /dopamine-bar:statusline — it must stay fully self-contained
// (no require('../lib/...'), a relative path would break once it is copied
// out of this repo). Every helper below therefore duplicates lib/state.js /
// lib/bars.js on purpose; keep the two in sync by hand.

const FALLBACK_LINE = 'DopamineBar — no task list yet';

process.on('uncaughtException', () => { // global safety net: module load / stream errors the inner try/catch can't reach
  try { process.stdout.write(FALLBACK_LINE); } catch { /* stdout itself is gone, nothing left to do */ }
  process.exit(0);
});

const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA = process.env.DOPAMINE_BAR_DATA || path.join(os.homedir(), '.claude', 'dopamine-bar');

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8')); } catch { return fallback; }
}

// Mirrors lib/state.js#projectKey exactly. Must stay byte-for-byte in sync:
// if this key differs from the hooks' key, the permanent bar reads a
// DIFFERENT project's entry and shows someone else's numbers.
function projectKey(cwd) {
  return path.resolve(String(cwd)).replace(/\\/g, '/').toLowerCase();
}

// state.json can be syntactically valid JSON that is still the wrong SHAPE
// ([], null, "text", {"projects":null}...). Treat anything that isn't "an
// object with a projects object" as empty state instead of ever letting
// `.projects[key]` throw mid-render (that used to exit 1 with a raw stack
// trace printed into the terminal UI).
function readState() {
  const raw = readJson('state.json', null);
  if (
    raw && typeof raw === 'object' && !Array.isArray(raw) &&
    raw.projects && typeof raw.projects === 'object' && !Array.isArray(raw.projects)
  ) {
    return raw;
  }
  return { projects: {} };
}

// Mirrors lib/bars.js#renderBar exactly: full block fill is reserved for
// ratio === 1, so a 95% task never reads as "done" at a glance; a done>0
// task still shows at least one filled block even when rounding floors it.
function bar(done, total, width = 10) {
  if (!total || total < 1) return '';
  const ratio = Math.min(Math.max(done / total, 0), 1);
  let filled;
  if (ratio === 1) {
    filled = width;
  } else {
    filled = Math.round(ratio * width);
    filled = Math.min(filled, width - 1);
    if (done > 0 && filled === 0) filled = 1;
  }
  const pct = Math.round(ratio * 100);
  return '▓'.repeat(filled) + '░'.repeat(width - filled) + ` ${pct}% (${done}/${total})`;
}

function buildStatusLine(raw) {
  let input = {};
  try { input = JSON.parse(raw); } catch { /* keep default {} */ }

  const cwd = (input.workspace && input.workspace.current_dir) || input.cwd || process.cwd();
  // Same top-level field session_start.js and track_todos.js already rely on
  // (Claude Code sends `session_id` at the root of every hook payload,
  // including the status line's). No nested variant is used anywhere else
  // in this codebase; if it is ever missing, showing nothing beats a lie.
  const sessionId = typeof input.session_id === 'string' && input.session_id ? input.session_id : null;

  const state = readState();
  const entryRaw = state.projects[projectKey(cwd)];
  const entry = (entryRaw && typeof entryRaw === 'object' && !Array.isArray(entryRaw)) ? entryRaw : {};
  const config = readJson('config.json', {});

  const parts = [];
  // Défaut 1: a task entry only belongs on the permanent bar if THIS session
  // wrote it. No sessionId, no taskSessionId, or a mismatch => it belongs to
  // a different session's todo list; never show it.
  if (entry.task && sessionId && entry.taskSessionId === sessionId && entry.task.total > 0) {
    parts.push('Task ' + bar(entry.task.done, entry.task.total));
  }
  // The project segment describes the folder (PROGRESS.md), not the
  // session, so it is never gated on sessionId.
  if (entry.project && entry.project.total > 0) {
    parts.push('Project ' + bar(entry.project.done, entry.project.total));
  }
  if (config.firstName) parts.push(config.firstName);
  return parts.length ? parts.join(' · ') : FALLBACK_LINE;
}

let raw = '';
process.stdin.setEncoding('utf8'); // avoid splitting a multi-byte char across chunk boundaries
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('error', () => { try { process.stdout.write(FALLBACK_LINE); } catch { /* nothing left to do */ } process.exitCode = 0; });
process.stdin.on('end', () => {
  let output;
  try {
    output = buildStatusLine(raw);
  } catch {
    output = FALLBACK_LINE; // never let a rendering exception surface as a stack trace mid-UI
  }
  process.stdout.write(output);
  process.exitCode = 0;
});
