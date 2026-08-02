const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseProgress, readProgressFile } = require('../lib/progress_file.js');

test('counts checked and unchecked boxes', () => {
  const md = '# P\n- [x] one\n- [ ] two\n- [X] three\n* [ ] four\ntext\n';
  assert.deepStrictEqual(parseProgress(md), { done: 2, total: 4 });
});
test('no boxes gives 0/0', () => {
  assert.deepStrictEqual(parseProgress('# empty\nhello'), { done: 0, total: 0 });
});
test('indented boxes count too', () => {
  assert.deepStrictEqual(parseProgress('  - [x] a\n  - [ ] b'), { done: 1, total: 2 });
});
test('readProgressFile reads PROGRESS.md from a directory', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopabar-pf-'));
  fs.writeFileSync(path.join(dir, 'PROGRESS.md'), '- [x] a\n- [ ] b\n');
  assert.deepStrictEqual(readProgressFile(dir), { done: 1, total: 2 });
  fs.rmSync(dir, { recursive: true, force: true });
});
test('readProgressFile returns null when PROGRESS.md is missing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopabar-pf-'));
  assert.strictEqual(readProgressFile(dir), null);
  fs.rmSync(dir, { recursive: true, force: true });
});

// --- Regression: Defaut 1 (Critical) ---
// Un PROGRESS.md reel (3 faits faits / 1 restant = 75%) qui documente sa
// propre syntaxe via un bloc de code exemple (4 cases) ne doit PAS voir les
// lignes d'exemple comptees comme de vrais jalons. Repro exacte du rapport
// de revue adversariale : sans le correctif, ce fichier affiche 50% (4/8)
// au lieu des 75% (3/4) reels.
test('regression defaut 1: ignore les cases dans un bloc de code exemple', () => {
  const md = '# Progress\n' +
    '- [x] fact1\n' +
    '- [x] fact2\n' +
    '- [x] fact3\n' +
    '- [ ] fact4\n' +
    '\n' +
    'Exemple de syntaxe :\n' +
    '```\n' +
    '- [x] exemple fait\n' +
    '- [ ] exemple restant 1\n' +
    '- [ ] exemple restant 2\n' +
    '- [ ] exemple restant 3\n' +
    '```\n';
  assert.deepStrictEqual(parseProgress(md), { done: 3, total: 4 });
});

// --- Regression: Defaut 2 (Critical) ---
// Une case a deux espaces entre la puce et le crochet ne matche ni "fait"
// ni "a faire" avec l'ancienne regex (qui exige exactement un espace) : la
// ligne disparait du total sans etre comptee nulle part. Repro exacte du
// rapport : sans le correctif, ce fichier affiche 100% (2/2) alors qu'une
// tache reste ouverte ; le total correct est 3 (2 faits / 1 restant).
test('regression defaut 2: compte une case avec deux espaces entre la puce et le crochet', () => {
  const md = '- [x] a\n- [x] b\n-  [ ] c\n';
  assert.deepStrictEqual(parseProgress(md), { done: 2, total: 3 });
});

// --- Cas a ne pas casser ---

test('ne casse pas: cases dans des listes imbriquees (indentees) comptent', () => {
  const md = '- [x] parent\n  - [x] enfant fait\n  - [ ] enfant restant\n';
  assert.deepStrictEqual(parseProgress(md), { done: 2, total: 3 });
});

test('ne casse pas: case cochee en majuscule [X]', () => {
  assert.deepStrictEqual(parseProgress('- [X] fait\n'), { done: 1, total: 1 });
});

test('ne casse pas: case suivie de texte libre', () => {
  assert.deepStrictEqual(parseProgress('- [x] fait: voir la note ci-dessous (details, liens, etc.)\n'), { done: 1, total: 1 });
});

test('ne casse pas: lignes sans case sont ignorees', () => {
  const md = '# Titre\nUn paragraphe normal.\n- pas une case\n* toujours pas\n';
  assert.deepStrictEqual(parseProgress(md), { done: 0, total: 0 });
});

test('ne casse pas: fichier vide donne 0/0', () => {
  assert.deepStrictEqual(parseProgress(''), { done: 0, total: 0 });
});

test('ne casse pas: fichier sans aucune case donne un total de zero (pas de division par zero)', () => {
  const result = parseProgress('# Notes\nRien a cocher ici.\n');
  assert.deepStrictEqual(result, { done: 0, total: 0 });
  // L'appelant (statusline/bars) doit pouvoir tester total === 0 sans jamais
  // diviser par zero : on verifie explicitement que ce garde-fou est possible.
  assert.strictEqual(Number.isFinite(result.total) && result.total === 0, true);
});

test('puce "+" (troisieme puce markdown standard) est acceptee', () => {
  const md = '+ [x] fait\n+ [ ] restant\n';
  assert.deepStrictEqual(parseProgress(md), { done: 1, total: 2 });
});

test('tabulation entre la puce et le crochet est acceptee', () => {
  const md = '-\t[x] fait\n-\t[ ] restant\n';
  assert.deepStrictEqual(parseProgress(md), { done: 1, total: 2 });
});

test('espaces multiples a l\'interieur du crochet vide sont acceptes', () => {
  assert.deepStrictEqual(parseProgress('- [  ] restant\n'), { done: 0, total: 1 });
});

test('bloc de code avec tildes (~~~) est ignore comme les backticks', () => {
  const md = '- [x] fait\n~~~\n- [ ] exemple\n~~~\n';
  assert.deepStrictEqual(parseProgress(md), { done: 1, total: 1 });
});

test('bloc de code avec langage precise apres l\'ouverture (```md) est ignore', () => {
  const md = '- [x] fait\n```md\n- [ ] exemple\n```\n';
  assert.deepStrictEqual(parseProgress(md), { done: 1, total: 1 });
});

test('bloc de code avec delimiteurs indentes est ignore', () => {
  const md = '- [x] fait\n  ```\n  - [ ] exemple\n  ```\n';
  assert.deepStrictEqual(parseProgress(md), { done: 1, total: 1 });
});

test('bloc de code non referme jusqu\'a la fin du fichier est ignore integralement', () => {
  const md = '- [x] fait\n```\n- [ ] exemple 1\n- [x] exemple 2\n';
  assert.deepStrictEqual(parseProgress(md), { done: 1, total: 1 });
});

// --- Arbitrage: cases dans une citation ("> ...") ---
// Choix assume : une citation reproduit un contenu externe (message cite,
// extrait d'une autre source) au meme titre qu'un bloc de code d'exemple —
// ce n'est pas un fait du document lui-meme. Pour rester fidele a la
// promesse "aucun pourcentage n'est jamais invente", on ne compte PAS les
// cases situees dans une citation. Voir justification detaillee dans le
// rapport de mission.
test('arbitrage citations: les cases dans une ligne "> ..." ne comptent pas', () => {
  const md = '- [x] fait reel\n> - [x] cite depuis un autre message\n> - [ ] idem\n- [ ] restant reel\n';
  assert.deepStrictEqual(parseProgress(md), { done: 1, total: 2 });
});
