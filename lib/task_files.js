'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

// Claude Code stores the Task* tool list as one JSON file per task under
// <config>/tasks/<session_id>/. A TaskCreate/TaskUpdate payload only ever
// carries the SINGLE task being touched, so done/total cannot be derived from
// tool_input the way it is for TodoWrite — the directory is the only source.
function tasksDir(sessionId) {
  const config = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  return path.join(config, 'tasks', String(sessionId));
}

// path.join collapses '..', so an id like '..' or 'x/..' would resolve to the
// config root and make us count unrelated JSON as tasks (~/.claude holds files
// with a "status" field of their own). A session id is always a single path
// segment; anything else is refused rather than normalized.
function isSafeSegment(id) {
  const s = String(id);
  return s !== '' && s !== '.' && s !== '..' && path.basename(s) === s && !path.isAbsolute(s);
}

// Returns {done, total}, or null meaning "no usable answer — leave the stored
// task entry exactly as it is". Two cases return null, and both are
// load-bearing:
//  - no directory at all: on a TodoWrite-based harness it never exists, and
//    the caller must not wipe a bar TodoWrite legitimately filled;
//  - a .json we could not read or parse: we then don't know the real total, so
//    publishing a count would mean showing a number no live list backs. A
//    stale bar is recoverable, a confidently wrong one is not.
function readSessionTasks(sessionId) {
  if (!sessionId || !isSafeSegment(sessionId)) return null;
  const dir = tasksDir(sessionId);
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return null; // no directory => this harness does not use the Task* tools
  }

  let done = 0;
  let total = 0;
  for (const name of names) {
    if (!name.endsWith('.json')) continue; // the dir also holds .lock / .highwatermark
    let task;
    try {
      task = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
    } catch {
      return null; // mid-rewrite, locked or truncated: the count would be an undercount
    }
    if (!task || typeof task !== 'object' || Array.isArray(task) || typeof task.status !== 'string') continue;
    total += 1;
    if (task.status === 'completed') done += 1;
  }
  return { done, total };
}

module.exports = { tasksDir, readSessionTasks };
