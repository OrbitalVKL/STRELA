// Lot B : le glossaire des chiffres (src/engine/glossary.js) est complet et docs/glossaire-stats.md le cite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLOSSARY, label, defOf, term } from '../src/engine/glossary.js';

const REQUIRED = ['average', 'first9', 'bestVisit', 'worstVisit', 'won', 'played', 'checkoutRate', 'doubleHitRate', 'tripleRate', 'busts', 'offRate',
  'bestFinish', 'shortestLeg', 'tons', 'ton', 'ton40', 'max', 'mpr', 'marks', 'ones', 'bulls', 'habit'];
const doc = readFileSync(new URL('../docs/glossaire-stats.md', import.meta.url), 'utf8');

test('le glossaire contient les clés demandées, chacune avec nom, forme courte, sens et définition', () => {
  for (const k of REQUIRED) assert.ok(GLOSSARY[k], `clé ${k}`);
  for (const [k, t] of Object.entries(GLOSSARY)) {
    assert.ok(t.label && t.short && t.def && t.src, `${k} : label, short, def, src`);
    assert.ok([-1, 0, 1].includes(t.dir), `${k} : dir`);
    assert.equal(typeof t.unit, 'string', `${k} : unit`);
  }
  assert.equal(label('checkoutRate'), 'Réussite au double de fin');
  assert.equal(label('doubleHitRate'), 'Fléchettes dans un double');
  assert.equal(label('kingOfOnes'), 'Roi des uns (à vie)');
  assert.throws(() => term('inconnue'), /clé inconnue/);
  assert.ok(defOf('habit').includes('précédentes'));
});

test('deux notions ne portent jamais le même nom', () => {
  const names = Object.values(GLOSSARY).map(t => t.label);
  assert.equal(new Set(names).size, names.length);
});

test('docs/glossaire-stats.md cite chaque clé et chaque nom', () => {
  for (const [k, t] of Object.entries(GLOSSARY)) {
    assert.ok(doc.includes(`\`${k}\``), `le doc cite la clé ${k}`);
    assert.ok(doc.includes(t.label), `le doc cite le nom « ${t.label} »`);
  }
});
