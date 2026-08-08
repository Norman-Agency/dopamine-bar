'use strict';

const TAIL_CHARS = 500;

// How many of the trailing non-empty (non-noise) lines are searched for a
// signature. A real signature is always a single line (name + recap +
// action all together); 3 gives just enough headroom to also catch the
// rarer two-line split (bare name, then the recap on the next line) plus
// one line of immediately preceding context — without reopening the door
// to unrelated earlier content (quoted logs, disclaimers, etc.) the way
// searching the full 500-char tail did.
const TAIL_LINES = 3;

// Separator characters accepted as a signature marker when attached to the
// name: em dash (—), en dash (–), colon (:), hyphen (-).
const SEPARATOR_CLASS = '\\u2014\\u2013:\\-';

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Removes fenced code blocks (```...```) and blockquote lines (starting
// with '>') from the text, line by line. These are exactly the shapes an
// adversarial transcript uses to smuggle a bare mention of the name past
// the checker (a quoted log line, a citation, a code snippet) without any
// real recap/action attached to it.
function stripNoise(text) {
  const kept = [];
  let inFence = false;
  for (const line of String(text).split('\n')) {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      continue; // the fence delimiter itself is never signature content
    }
    if (inFence) continue;
    if (trimmed.startsWith('>')) continue; // blockquote / citation line
    kept.push(line);
  }
  return kept;
}

function lastNonEmptyLines(lines, n) {
  const nonEmpty = lines.filter((l) => l.trim().length > 0);
  return nonEmpty.slice(-n);
}

// Does a recognised signature marker touch the [start, end) occurrence of
// the name within `line`? Four shapes count, matching the authentic
// signatures observed in product output:
//   - wrapped in markdown bold: **Name**
//   - at the very start of the line: "Name — recap", "Name: recap"
//   - preceded by a free-standing separator: "— Name : recap"
//   - followed by a free-standing separator: "Name — recap", "Name: recap"
// "Free-standing" is the load-bearing word: the separator must have
// whitespace (or the line boundary) on the side facing away from the name.
// That is what distinguishes a real "Norman — recap" from a glued
// "norman-agency.com", where the hyphen is immediately followed by another
// identifier character with no space at all.
function hasMarker(line, start, end) {
  const before = line.slice(0, start);
  const after = line.slice(end);

  if (/\*\*$/.test(before) && /^\*\*/.test(after)) return true;
  if (start === 0) return true;
  if (new RegExp(`(^|\\s)[${SEPARATOR_CLASS}]\\s?$`).test(before)) return true;
  if (new RegExp(`^\\s?[${SEPARATOR_CLASS}](\\s|$)`).test(after)) return true;

  return false;
}

// Is there real text left after the name — on the same line (once the
// marker punctuation itself is stripped off), or does a next line exist at
// all? A bare "Norman" with nothing following, on either count, is not a
// signature — it is exactly the "name alone on the last line" false
// positive from the review.
function hasRemainderText(line, end, hasNextLine) {
  const rest = line.slice(end).replace(/^[\s*—–:\-]+/, '');
  if (rest.trim().length > 0) return true;
  return hasNextLine;
}

function hasSignature(text, firstName) {
  if (!text || !firstName) return false;

  // Strip noise from the FULL text, then truncate — never the reverse. A
  // tail window cut first can open inside a closed code block, leaving only
  // the closing fence in view; stripNoise would misread it as an opening
  // fence and swallow everything after it, signature included (real false
  // positive: a reply ending with an install-command block, 2026-08-08).
  const cleaned = stripNoise(String(text)).join('\n');
  const tail = cleaned.slice(-(TAIL_CHARS + 1));
  const lines = lastNonEmptyLines(tail.split('\n'), TAIL_LINES);
  if (lines.length === 0) return false;

  const escaped = escapeRegExp(firstName);
  // The name must stand as its own word: not glued to another word
  // character (rules out "path"/"timed"/"maximum"/"analysis"), and not
  // glued to a path/email separator (/, @) or followed by ".letter" (rules
  // out "docs/norman/…", "norman@…", "norman.co…"). A hyphen is
  // deliberately NOT excluded here — unlike '/' and '@' it is a legitimate
  // signature separator, handled (and disambiguated from URL glue) by
  // hasMarker() below.
  const namePattern = new RegExp(
    `(?<![\\w/@])${escaped}(?![\\w/@])(?!\\.[A-Za-z])`,
    'ig'
  );

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    namePattern.lastIndex = 0;
    let match;
    while ((match = namePattern.exec(line)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (hasMarker(line, start, end)) {
        const hasNextLine = i < lines.length - 1;
        if (hasRemainderText(line, end, hasNextLine)) return true;
      }
      if (match[0].length === 0) namePattern.lastIndex += 1;
    }
  }
  return false;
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
