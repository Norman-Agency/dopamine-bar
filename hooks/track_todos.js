#!/usr/bin/env node
'use strict';
process.on('uncaughtException', () => process.exit(0)); // global safety net: module load / stream errors the inner try/catch can't reach
const { writeProject, deleteProjectFields } = require('../lib/state.js');
const { readProgressFile } = require('../lib/progress_file.js');
const { readSessionTasks } = require('../lib/task_files.js');

// Wired in hooks.json to the TodoWrite matcher, the TaskCreate|TaskUpdate
// matcher and the Edit|Write|MultiEdit one, so this hook covers three jobs:
//  1) TodoWrite calls carry a todos array in tool_input -> track the task bar.
//     An empty list means the task is done/cleared: delete the entry instead
//     of writing {done:0,total:0}, which would look like a real empty task.
//  2) TaskCreate/TaskUpdate calls carry only the ONE task being touched, so
//     the count comes from the session's task directory instead. When that
//     directory is absent we touch nothing: on a TodoWrite harness it never
//     exists, and job 3 fires on every Write -> it would wipe a live task bar.
//  3) Any of the matched tools may have just edited PROGRESS.md, so on every
//     call we re-read it and update (or delete, if it's gone) the project
//     bar immediately, instead of waiting for the next SessionStart.
process.stdin.setEncoding('utf8'); // avoid splitting a multi-byte char across chunk boundaries
let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('error', () => process.exit(0));
process.stdin.on('end', () => {
  try {
    const input = JSON.parse(raw);
    const cwd = input.cwd || process.cwd();

    if (input.tool_input && Array.isArray(input.tool_input.todos)) {
      const todos = input.tool_input.todos;
      if (todos.length === 0) {
        deleteProjectFields(cwd, ['task', 'taskSessionId']);
      } else {
        writeProject(cwd, {
          task: { done: todos.filter((t) => t.status === 'completed').length, total: todos.length },
          taskSessionId: input.session_id,
        });
      }
    } else {
      const tasks = readSessionTasks(input.session_id);
      if (tasks && tasks.total === 0) {
        deleteProjectFields(cwd, ['task', 'taskSessionId']);
      } else if (tasks) {
        writeProject(cwd, { task: tasks, taskSessionId: input.session_id });
      }
    }

    const proj = readProgressFile(cwd);
    if (proj) {
      writeProject(cwd, { project: proj });
    } else {
      deleteProjectFields(cwd, ['project']);
    }
  } catch {
    // never break the user's session over a tracking failure
  }
  process.exit(0);
});
