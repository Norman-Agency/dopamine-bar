#!/usr/bin/env node
'use strict';
const { writeProject } = require('../lib/state.js');
const { readProgressFile } = require('../lib/progress_file.js');

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('error', () => process.exit(0));
process.stdin.on('end', () => {
  try {
    const input = JSON.parse(raw);
    const todos = (input.tool_input && input.tool_input.todos) || [];
    const cwd = input.cwd || process.cwd();
    const patch = {
      task: { done: todos.filter((t) => t.status === 'completed').length, total: todos.length },
    };
    const proj = readProgressFile(cwd);
    if (proj) patch.project = proj;
    writeProject(cwd, patch);
  } catch {
    // never break the user's session over a tracking failure
  }
  process.exit(0);
});
