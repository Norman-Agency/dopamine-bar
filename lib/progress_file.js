'use strict';
const fs = require('fs');
const path = require('path');

// Puce markdown standard : "-", "*" ou "+". Une sequence d'espaces/tabs est
// acceptee entre la puce et le crochet (au lieu d'exactement un espace) ;
// idem a l'interieur du crochet pour la case vide ("[ ]", "[  ]", "[\t]"...).
const DONE_RE = /^[ \t]*[-*+][ \t]+\[[xX]\]/;
const OPEN_RE = /^[ \t]*[-*+][ \t]+\[[ \t]+\]/;
// Debut d'une cloture de bloc de code : trois (ou plus) accents graves ou
// tildes, avec eventuellement une indentation avant et un langage/texte
// apres (ignore pour la detection ouverture/fermeture).
const FENCE_RE = /^[ \t]*(`{3,}|~{3,})/;
// Citation markdown ("> ...") : contenu cite, pas un fait du document —
// voir arbitrage dans le rapport de mission.
const QUOTE_RE = /^[ \t]*>/;

function parseProgress(text) {
  const lines = String(text).split(/\r\n|\n|\r/);
  let done = 0;
  let open = 0;
  let fenceChar = null; // caractere du bloc de code ouvert, ou null si aucun
  let fenceLen = 0;

  for (const line of lines) {
    const fenceMatch = line.match(FENCE_RE);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const char = marker[0];
      const len = marker.length;
      if (fenceChar === null) {
        // Ouverture d'un bloc de code (langage optionnel apres, ignore).
        fenceChar = char;
        fenceLen = len;
      } else if (char === fenceChar && len >= fenceLen) {
        // Fermeture : meme caractere, au moins autant de repetitions.
        fenceChar = null;
        fenceLen = 0;
      }
      continue;
    }
    if (fenceChar !== null) continue; // a l'interieur d'un bloc de code : ignore
    if (QUOTE_RE.test(line)) continue; // citation : ignore
    if (DONE_RE.test(line)) done++;
    else if (OPEN_RE.test(line)) open++;
  }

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
