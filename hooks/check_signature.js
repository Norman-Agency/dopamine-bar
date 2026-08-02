#!/usr/bin/env node
'use strict';
const fs = require('fs');
const { readConfig } = require('../lib/state.js');
const { hasSignature, lastAssistantText } = require('../lib/signature.js');

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('error', () => process.exit(0));
process.stdin.on('end', () => {
  try {
    const input = JSON.parse(raw);
    if (input.stop_hook_active) process.exit(0); // anti-loop guard: never block twice
    const config = readConfig();
    if (!config.firstName || config.strictSignature === false) process.exit(0);
    const transcript = fs.readFileSync(input.transcript_path, 'utf8');
    const text = lastAssistantText(transcript);
    if (!text) process.exit(0); // nothing textual to sign (tool-only turn)
    if (!hasSignature(text, config.firstName)) {
      process.stdout.write(JSON.stringify({
        decision: 'block',
        reason: `DopamineBar: end your reply with the signature — **${config.firstName}** + a one-sentence plain-words recap + exactly ONE next action. Also show the progress bars above it if a task list exists.`,
      }));
    }
  } catch {
    // fail open: a broken hook must never trap the user
  }
  process.exit(0);
});
