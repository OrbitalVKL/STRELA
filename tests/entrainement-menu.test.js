// Menu Entraînement en tuiles (docs/menu-entrainement.md) : liste des tuiles (pur ; training.js touche au DOM, l'ordre
// de HUB_KEYS est donc recalculé ici et comparé à l'écran dans entrainement-menu-parcours).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_EXERCISES, EXERCISES, LEVEL_EXERCISES, FUN_KEYS } from '../src/engine/training.js';
import { TRAIN_ICON_KEYS, trainIcon } from '../src/ui/trainicons.js';

const expectedHubKeys = () => [...new Set(['x01', 'cricket', 'libre', ...LEVEL_EXERCISES.debutant, ...LEVEL_EXERCISES.intermediaire, ...FUN_KEYS])];
const HUB_KEYS = expectedHubKeys();

test('HUB_KEYS : sans doublon, couvre tous les exercices, X01 / Cricket / Libre en tête', () => {
  assert.equal(new Set(HUB_KEYS).size, HUB_KEYS.length);
  assert.deepEqual([...HUB_KEYS].sort(), [...ALL_EXERCISES].sort());
  assert.deepEqual(HUB_KEYS.slice(0, 3), ['x01', 'cricket', 'libre']);
  assert.equal(HUB_KEYS.length, 25);
});

test('icônes des tuiles : une par clé, repli sur une cible', () => {
  for (const k of HUB_KEYS) assert.ok(TRAIN_ICON_KEYS.includes(k), `icône de ${k}`);
  for (const k of HUB_KEYS) assert.ok(EXERCISES[k].short, `explication de ${k}`);
  assert.match(trainIcon('x01'), /^<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">/);
  assert.equal(trainIcon('inconnue'), trainIcon('bull'));
});
