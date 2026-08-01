'use strict';
const fs = require('fs');
const path = require('path');

function parseProgress(text) {
  const done = (text.match(/^\s*[-*] \[[xX]\]/gm) || []).length;
  const open = (text.match(/^\s*[-*] \[ \]/gm) || []).length;
  return { done, total: done + open };
}

function readProgressFile(cwd) {
  try {
    const p = path.join(cwd, 'PROGRESS.md');
    if (!fs.existsSync(p)) return null;
    return parseProgress(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

module.exports = { parseProgress, readProgressFile };
