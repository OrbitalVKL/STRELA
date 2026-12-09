// Clôture automatique (lot C3, 0.27.4) : moteur pur src/engine/autoclose.js, et champs facultatifs de la base.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastActivity, shouldClose, closeAt, isClosed, IDLE_MS } from '../src/engine/autoclose.js';
import { trainingRecord, soireeRecord, currentRecord } from '../src/data/db.js';

const H = 3600000, MIN = 60000;
const T0 = Date.UTC(2026, 11, 7, 20, 0, 0);

test('limites : 5 h 59, 6 h 00, 6 h 01', () => {
  const rec = { startedAt: T0, activeAt: T0 };
  assert.equal(shouldClose(rec, T0 + 6 * H - MIN), false, '5 h 59 : non');
  assert.equal(shouldClose(rec, T0 + 6 * H), true, '6 h 00 : oui (après 6 h d\'inactivité)');
  assert.equal(shouldClose(rec, T0 + 6 * H + MIN), true, '6 h 01 : oui');
  assert.equal(IDLE_MS, 6 * H);
  assert.equal(shouldClose(rec, T0 + 2 * H, H), true, 'délai réglable');
});

test('la fin est la dernière activité, pas le constat', () => {
  const rec = { startedAt: T0, activeAt: T0 + H };
  assert.equal(closeAt(rec), T0 + H);
  assert.equal(closeAt(rec, T0 + 30 * H), T0 + H);
  assert.equal(closeAt(rec, T0), T0, 'jamais après maintenant');
});

test('plusieurs parties : la plus récente fait foi (fin, dernière fléchette, activité, verres)', () => {
  const soiree = {
    startedAt: T0, drinks: { a: [{ t: T0 + 3 * H }], b: [T0 + 1 * H] },
    games: [
      { startedAt: T0 + 10 * MIN, endedAt: T0 + H },
      { startedAt: T0 + H, endedAt: T0 + 2 * H, drinks: { a: [{ t: T0 + 2 * H - 5 * MIN, at: 3 }] } },
      { startedAt: T0 + 3 * H + 10 * MIN, endedAt: null, activeAt: T0 + 4 * H, finishedAt: T0 + 4 * H - MIN },
    ],
  };
  assert.equal(lastActivity(soiree), T0 + 4 * H);
  assert.equal(shouldClose(soiree, T0 + 10 * H - MIN), false);
  assert.equal(shouldClose(soiree, T0 + 10 * H), true);
  assert.equal(closeAt(soiree), T0 + 4 * H);
});

test('verres seuls : le dernier verre est l\'activité ; un verre à l\'ancien format (instant seul) compte', () => {
  const s = { startedAt: T0, drinks: { a: [{ t: T0 + 2 * H }, T0 + 3 * H] } };
  assert.equal(lastActivity(s), T0 + 3 * H);
  assert.equal(shouldClose(s, T0 + 9 * H), true);
  assert.equal(shouldClose(s, T0 + 9 * H - MIN), false);
});

test('séance vide ou sans activité connue : son début fait foi ; rien de lisible : jamais close', () => {
  assert.equal(lastActivity({ startedAt: T0, darts: [] }), T0);
  assert.equal(shouldClose({ startedAt: T0, darts: [], endedAt: null }, T0 + 7 * H), true);
  assert.equal(lastActivity({}), null);
  assert.equal(lastActivity(null), null);
  assert.equal(shouldClose({}, T0 + 100 * H), false);
  assert.equal(closeAt({}), null);
});

test('horloge qui recule : activité dans le futur, rien n\'est clos', () => {
  const rec = { startedAt: T0, activeAt: T0 + 10 * H };
  assert.equal(shouldClose(rec, T0 + 2 * H), false);
  assert.equal(shouldClose(rec, T0), false);
  assert.equal(closeAt(rec, T0 + 2 * H), T0 + 2 * H);
});

test('un enregistrement déjà clos ne se clôt pas', () => {
  assert.equal(isClosed({ startedAt: T0, endedAt: T0 + H }), true);
  assert.equal(shouldClose({ startedAt: T0, endedAt: T0 + H }, T0 + 50 * H), false);
  assert.equal(shouldClose({ startedAt: T0, closedAt: T0 + H }, T0 + 50 * H), false);
});

test('champs facultatifs de la base : gardés, et un ancien enregistrement se lit sans erreur', () => {
  const d = { segment: 20, multiplier: 1, ring: 'in' };
  const open = { id: 't1', startedAt: T0, endedAt: null, player: 'p', exercise: 'groupement', darts: [d], activeAt: T0 + MIN };
  assert.equal(trainingRecord(open).activeAt, T0 + MIN);
  const closed = trainingRecord({ ...open, endedAt: T0 + 2 * MIN, stopped: true, autoClosed: true });
  assert.equal(closed.autoClosed, true);
  assert.equal(closed.activeAt, undefined, 'activeAt ne sert qu\'à une séance ouverte');
  assert.equal(trainingRecord({ ...open, endedAt: T0 + 2 * MIN }).autoClosed, undefined);
  const old = trainingRecord({ id: 't0', startedAt: T0, endedAt: T0 + MIN, player: 'p', exercise: 'groupement', darts: [d] });
  assert.equal('autoClosed' in old, false);
  assert.equal('activeAt' in old, false);
  assert.equal(soireeRecord({ id: 's', startedAt: T0, players: ['a'], drinks: {}, activeAt: T0 + H }).activeAt, T0 + H);
  assert.equal('activeAt' in soireeRecord({ id: 's', startedAt: T0, players: ['a'], drinks: {} }), false);
  const cur = currentRecord({ id: 'g', startedAt: T0, config: { players: ['a'] }, darts: [], validated: 0, activeAt: T0 + H });
  assert.equal(cur.activeAt, T0 + H);
  assert.equal('activeAt' in currentRecord({ id: 'g', startedAt: T0, config: { players: ['a'] }, darts: [], validated: 0 }), false);
});

test('sauvegarde → restauration : `autoClosed`, `activeAt` de la soirée et de la séance ouverte sont gardés', async () => {
  const { makeBackup, parseBackup } = await import('../src/data/backup.js');
  const d = { segment: 20, multiplier: 1, ring: 'in' };
  const closedT = { id: 't1', startedAt: T0, endedAt: T0 + MIN, player: 'p', exercise: 'groupement', darts: [d], stopped: true, autoClosed: true };
  const openT = { id: 't2', startedAt: T0, endedAt: null, player: 'p', exercise: 'groupement', darts: [d], activeAt: T0 + 5 * MIN };
  const soiree = { id: 's1', startedAt: T0, players: ['p'], drinks: {}, activeAt: T0 + 9 * MIN };
  const player = { id: 'p', name: 'P', avatar: { kind: 'initials', color: 0 }, archived: false };
  const text = JSON.stringify(makeBackup({ players: [player], games: [], current: null, display: null, lastSetup: null, trainings: [closedT], training: openT, soiree }));
  const back = parseBackup(text);
  assert.equal(back.trainings.find(r => r.id === 't1').autoClosed, true);
  assert.equal(back.training.activeAt, T0 + 5 * MIN);
  assert.equal(back.settings.soiree.activeAt, T0 + 9 * MIN);
  // Une sauvegarde d'avant (sans ces champs) se lit sans erreur.
  const old = JSON.parse(text);
  for (const r of old.trainings) { delete r.autoClosed; delete r.activeAt; }
  delete old.settings.soiree.activeAt;
  const back2 = parseBackup(JSON.stringify(old));
  assert.equal(back2.trainings.length, 1);
  assert.equal(back2.training.id, 't2');
  assert.equal('activeAt' in back2.settings.soiree, false);
});

test('synchronisation : `autoClosed` voyage dans l\'enregistrement, format inchangé ; un ancien client l\'ignore', async () => {
  const { toCloud } = await import('../src/engine/sync.js');
  const d = { segment: 20, multiplier: 1, ring: 'in' };
  const rec = trainingRecord({ id: 't1', startedAt: T0, endedAt: T0 + MIN, player: 'p', exercise: 'groupement', darts: [d], stopped: true, autoClosed: true });
  const row = toCloud(rec, 'training');
  assert.equal(row.fmt, 1, 'fmt inchangé');
  assert.equal(row.donnees.rec.autoClosed, true);
  // Un ancien client relit la séance par `trainingRecord` d'avant (liste blanche de champs) : le champ inconnu est écarté.
  const { autoClosed, ...legacy } = row.donnees.rec; // eslint-disable-line no-unused-vars
  assert.equal(trainingRecord(legacy).id, 't1');
});
