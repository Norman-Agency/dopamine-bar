'use strict';

const TAIL_CHARS = 500;

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasSignature(text, firstName) {
  if (!text || !firstName) return false;
  const tail = String(text).slice(-(TAIL_CHARS + 1));
  const escaped = escapeRegExp(firstName);
  // The name must stand as its own word: not glued to another word
  // character (rules out "path"/"timed"/"maximum"/"analysis"), and not
  // glued to an identifier/path/URL separator (-, _, /, @) or followed by
  // ".letter" (rules out "norman-agency.com", "docs/norman/…", "norman@…").
  const pattern = new RegExp(
    `(?<![\\w\\-_/@])${escaped}(?![\\w\\-_/@])(?!\\.[A-Za-z])`,
    'i'
  );
  return pattern.test(tail);
}

function lastAssistantText(jsonl) {
  let lastAssistantEntry = null;
  for (const line of String(jsonl).split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry.type !== 'assistant') continue;
    lastAssistantEntry = entry;
  }
  if (!lastAssistantEntry || !lastAssistantEntry.message || !Array.isArray(lastAssistantEntry.message.content)) {
    return '';
  }
  return lastAssistantEntry.message.content
    .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
    .map((c) => c.text)
    .join('\n');
}

module.exports = { hasSignature, lastAssistantText, TAIL_CHARS };
