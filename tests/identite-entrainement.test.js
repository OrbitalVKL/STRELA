// 0.26.1 (lot A « Identité ») : le profil principal voyage avec la sauvegarde (aller-retour, REMPLACER TOUT et FUSIONNER).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, parseBackup, importPlan } from '../src/data/backup.js';

const P = id => ({ id, name: id, avatar: { kind: 'initials', color: 0 }, archived: false });
const local = (extra = {}) => ({ players: [], games: [], current: null, display: {}, lastSetup: null, trainings: [], training: null, dartSets: [], ...extra });
const roundTrip = state => parseBackup(JSON.stringify(makeBackup(state)));

test('sauvegarde : le profil principal est exporté puis restauré (remplacer tout)', () => {
  const b = roundTrip({ players: [P('a'), P('b')], games: [], current: null, display: { profile: 'b', theme: 'dark' }, lastSetup: null });
  const plan = importPlan(local({ players: [P('z')], display: { profile: 'z' } }), b, 'replace');
  assert.equal(plan.state.display.profile, 'b');
  assert.ok(plan.ops.some(o => o.store === 'settings' && o.key === 'display' && o.put.profile === 'b'));
});

test('sauvegarde : un profil qui ne désigne aucun joueur de la sauvegarde est retiré', () => {
  const b = roundTrip({ players: [P('a')], games: [], current: null, display: { profile: 'fantome' }, lastSetup: null });
  const plan = importPlan(local({ display: {} }), b, 'replace');
  assert.equal('profile' in plan.state.display, false);
});

test('sauvegarde : la fusion garde le profil du téléphone, et en adopte un s\'il n\'en a pas', () => {
  const b = roundTrip({ players: [P('a'), P('b')], games: [], current: null, display: { profile: 'b' }, lastSetup: null });
  const keep = importPlan(local({ players: [P('z')], display: { profile: 'z' } }), b, 'merge');
  assert.equal(keep.state.display.profile, 'z');
  const implicit = importPlan(local({ players: [P('z')], display: {} }), b, 'merge');
  assert.equal(implicit.state.display.profile, undefined, 'téléphone qui a déjà des joueurs : son profil implicite ne change pas');
  const adopt = importPlan(local(), b, 'merge');
  assert.equal(adopt.state.display.profile, 'b');
  assert.ok(adopt.ops.some(o => o.store === 'settings' && o.key === 'display'));
});

test('sauvegarde : les derniers choix de l\'entraînement perdent leur joueur', () => {
  const b = roundTrip({ players: [P('a')], games: [], current: null, display: {}, lastSetup: null, trSetup: { player: 'a', setId: 's', mode: 'libre' } });
  assert.deepEqual(b.settings.training, { setId: 's', mode: 'libre' });
});
