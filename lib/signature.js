'use strict';

const TAIL_CHARS = 500;

function hasSignature(text, firstName) {
  if (!text || !firstName) return false;
  return text.slice(-TAIL_CHARS).toLowerCase().includes(String(firstName).toLowerCase());
}

function lastAssistantText(jsonl) {
  let result = '';
  for (const line of String(jsonl).split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry.type !== 'assistant' || !entry.message || !Array.isArray(entry.message.content)) continue;
    const text = entry.message.content
      .filter((c) => c && c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n');
    if (text) result = text;
  }
  return result;
}

module.exports = { hasSignature, lastAssistantText, TAIL_CHARS };
