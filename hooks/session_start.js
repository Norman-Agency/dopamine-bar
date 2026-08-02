#!/usr/bin/env node
'use strict';
process.on('uncaughtException', () => process.exit(0)); // global safety net: module load / stream errors the inner try/catch can't reach
const { readConfig, readState, projectKey, writeProject, deleteProjectFields } = require('../lib/state.js');
const { readProgressFile } = require('../lib/progress_file.js');
const { renderPair } = require('../lib/bars.js');

function buildContext(input) {
  const cwd = input.cwd || process.cwd();
  const sessionId = input.session_id;
  const config = readConfig();

  // The project bar must always reflect PROGRESS.md right now. The moment the
  // file disappears, the memorized value must be dropped too — never fall
  // back to it, or the bar shows a number nothing backs anymore (the "ghost
  // state" defect).
  const proj = readProgressFile(cwd);
  if (proj) {
    writeProject(cwd, { project: proj });
  } else {
    deleteProjectFields(cwd, ['project']);
  }

  const entry = readState().projects[projectKey(cwd)] || {};

  // The task bar describes THIS session's todo list only. A task state
  // written by a previous session must not leak into this one. If there is
  // no session_id to check against, treat it the same as a session change:
  // better to show nothing than a number that may not be true anymore.
  let task = entry.task;
  if (!sessionId || entry.taskSessionId !== sessionId) {
    if (entry.task !== undefined || entry.taskSessionId !== undefined) {
      deleteProjectFields(cwd, ['task', 'taskSessionId']);
    }
    task = undefined;
  }

  const bars = renderPair(task, proj);

  if (!config.firstName) {
    return [
      'DopamineBar is installed but not set up yet.',
      'Once, early in this session (not mid-task), invite the user to run /dopamine-bar:setup',
      'so replies can be signed with their first name. Do not repeat the invitation.',
    ].join('\n');
  }

  return [
    `DopamineBar is active. The user's first name is ${config.firstName}.`,
    'Rules for EVERY reply in this session:',
    `1. End every reply with the signature block: **${config.firstName}** — one plain-words sentence recapping what just happened. Next: exactly ONE concrete action.`,
    '2. Right above the signature, show the progress bars whenever a task list exists:',
    '   `Task ▓▓▓▓▓░░░░░ <PERCENT>% (<DONE>/<TOTAL>) · Project ▓▓▓░░░░░░░ <PERCENT>% (<DONE>/<TOTAL>)`',
    '   Replace <PERCENT>, <DONE>, and <TOTAL> with real numbers from actual task lists (the todo list state, PROGRESS.md checkboxes). NEVER reuse template values or invent a percentage.',
    '3. Maintain PROGRESS.md (checkbox milestones) when a milestone genuinely completes.',
    '4. Reply in the user\'s language.',
    bars ? `Current known state: ${bars}` : 'No task list tracked yet for this project.',
  ].join('\n');
}

let raw = '';
process.stdin.setEncoding('utf8'); // avoid splitting a multi-byte char across chunk boundaries
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('error', () => process.exit(0));
process.stdin.on('end', () => {
  let input = {};
  try { input = JSON.parse(raw); } catch { /* keep default */ }
  let context;
  try {
    context = buildContext(input);
  } catch {
    context = '';
  }
  if (context) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context },
    }));
  }
  process.exit(0);
});
