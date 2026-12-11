// Écarts des chiffres clés (0.35.1) : carré de sens, pastille verte / rouge, vrai signe et vrai triangle, unité écrite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deltaUnit, sensHtml, sensKeyHtml, pillText, pillHtml, num1 } from '../src/ui/deltapill.js';

test('unités : points, taux en %, busts, fléchettes, marques, mpr, cm', () => {
  assert.equal(deltaUnit('average', 'avg'), 'pts');
  assert.equal(deltaUnit('bestVisit', 'avg'), 'pts');
  assert.equal(deltaUnit('bustCost', 'pts1'), 'pts');
  assert.equal(deltaUnit('checkoutRate', 'pct'), '%', 'un écart de taux est en %, plus en « pts »');
  assert.equal(deltaUnit('won', 'pct'), '%', 'victoires : taux, glossaire sans unité');
  assert.equal(deltaUnit('busts', 'avg'), 'busts');
  assert.equal(deltaUnit('bustsPerGame', 'avg'), 'busts');
  assert.equal(deltaUnit('dartsToFinish', 'fin'), 'fl.');
  assert.equal(deltaUnit('marks', 'fin'), 'marques');
  assert.equal(deltaUnit('ckBestVisit', 'int'), 'marques');
  assert.equal(deltaUnit('mpr', 'mpr'), 'mpr');
  assert.equal(deltaUnit('precision', 'cm'), 'cm');
  assert.equal(deltaUnit('inconnu', 'avg'), '', 'clé inconnue : pas d\'unité, pas d\'erreur');
});

test('texte : vrai signe moins, unité à la suite', () => {
  assert.equal(pillText(-6.9, num1(-6.9), 'pts'), '−6,9 pts');
  assert.equal(pillText(4.4, num1(4.4), '%'), '+4,4 %');
  assert.equal(pillText(2, num1(2), ''), '+2');
  assert.equal(num1(-0.04), '0');
});

test('pluriels : singulier sous 2, unités invariables intactes', () => {
  assert.equal(pillText(1, '1', 'busts'), '+1 bust');
  assert.equal(pillText(-1, '1', 'volées'), '−1 volée');
  assert.equal(pillText(1.5, '1,5', 'pts'), '+1,5 pt');
  assert.equal(pillText(-1.9, '1,9', 'pts'), '−1,9 pt');
  assert.equal(pillText(2, '2', 'pts'), '+2 pts');
  assert.equal(pillText(-0.5, '0,5', 'marques'), '−0,5 marque');
  assert.equal(pillText(3, '3', 'marques'), '+3 marques');
  assert.equal(pillText(1, '1', 'fl.'), '+1 fl.');
  assert.equal(pillText(-1, '1', '%'), '−1 %');
  assert.equal(pillText(1, '1', 'mpr'), '+1 mpr');
  assert.equal(pillText(1, '1', 'cm'), '+1 cm');
  assert.equal(pillText(1, '1', 'm.'), '+1 m.');
});

test('légende : seulement les sens présents ; aria-label sur le carré', () => {
  const up = sensKeyHtml([{ dir: 1 }, { dir: 1 }]);
  assert.match(up, /plus haut = mieux/);
  assert.doesNotMatch(up, /plus bas = mieux/);
  const down = sensKeyHtml([{ dir: -1 }]);
  assert.match(down, /plus bas = mieux/);
  assert.doesNotMatch(down, /plus haut = mieux/);
  assert.match(sensHtml(1), /aria-label="plus haut = mieux"/);
  assert.match(sensHtml(-1), /aria-label="plus bas = mieux"/);
});

test('pastille : la couleur suit mieux / moins bien, le triangle et le signe suivent la variation', () => {
  // busts en baisse : mieux (vert), triangle vers le bas, signe moins
  const busts = pillHtml({ delta: -0.9, better: true, text: pillText(-0.9, '0,9', deltaUnit('busts', 'avg')) });
  assert.match(busts, /class="pas g"/);
  assert.match(busts, /▼ −0,9 bust/);
  // moyenne en baisse : moins bien (rouge), triangle vers le bas
  const avg = pillHtml({ delta: -6.9, better: false, text: pillText(-6.9, '6,9', 'pts') });
  assert.match(avg, /class="pas r"/);
  assert.match(avg, /▼ −6,9 pts/);
  // taux en hausse : mieux
  const rate = pillHtml({ delta: 0.044, better: true, text: pillText(0.044, '4,4', '%') });
  assert.match(rate, /class="pas g"/);
  assert.match(rate, /▲ \+4,4 %/);
  // hors cible en hausse : moins bien (rouge), triangle vers le haut
  const off = pillHtml({ delta: 3.2, better: false, text: pillText(3.2, '3,2', '%') });
  assert.match(off, /class="pas r"/);
  assert.match(off, /▲ \+3,2 %/);
  // mots gardés pour l'accessibilité, pas dans le texte visible
  assert.match(busts, /aria-label="mieux que d'habitude/);
  assert.match(avg, /title="moins bien que d'habitude"/);
  assert.doesNotMatch(busts.replace(/<[^>]+>/g, ''), /mieux|moins bien/);
  // égalité : pastille neutre
  assert.match(pillHtml({ eq: true }), /class="pas eq"[^>]*>= égal</);
});

test('carré de sens : ↑ plus haut = mieux, ↓ plus bas = mieux, rien sans sens ; légende seulement s\'il y en a un', () => {
  assert.match(sensHtml(1), /class="sens" title="plus haut = mieux" aria-label="plus haut = mieux">↑</);
  assert.match(sensHtml(-1), /class="sens" title="plus bas = mieux" aria-label="plus bas = mieux">↓</);
  assert.equal(sensHtml(0), '');
  assert.equal(sensHtml(undefined), '');
  assert.match(sensKeyHtml([{ dir: 1 }, { dir: -1 }]), /class="sens-key".*plus haut = mieux.*plus bas = mieux/);
  assert.equal(sensKeyHtml([{ dir: 0 }, { dir: 0 }]), '');
});

test('jeton de couleur du texte des pastilles dans les deux thèmes', () => {
  const css = readFileSync(new URL('../assets/theme.css', import.meta.url), 'utf8');
  assert.ok((css.match(/--pas-ink:/g) || []).length >= 2, '--pas-ink défini en sombre et en clair');
  const app = readFileSync(new URL('../assets/app.css', import.meta.url), 'utf8');
  assert.match(app, /\.pas\.g \{ background: var\(--board-green\)/);
  assert.match(app, /\.pas\.r \{ background: var\(--red\)/);
});
