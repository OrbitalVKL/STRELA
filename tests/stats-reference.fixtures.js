// Jeux fixes de la non-régression des stats (tests/stats-reference.test.js) : parties X01, Cricket, séances solo.
// Aucun test ici (le suffixe .fixtures.js n'est pas un fichier de tests).
import { ds } from './helpers.js';

const x01cfg = (startScore, over = {}) => ({ startScore, outMode: 'double', legsToWin: 1, players: ['A', 'B'], ...over });
const ckcfg = (over = {}) => ({ game: 'cricket', players: ['A', 'B'], mode: 'points', legsToWin: 1, ...over });

// g1 : 301 double, A gagne (180, 99 avec un raté, finition D11 depuis 22) ; B : 60 puis 121 (1 fl. manquante au bull).
export const g1 = { id: 'g1', startedAt: 1000, config: x01cfg(301),
  darts: ds('T20 T20 T20  S20 S20 S20  T19 T14 0  T20 T20 S1  D11') };
// g2 : 301 double, B gagne ; A a un bust (T20 T20 depuis 80).
export const g2 = { id: 'g2', startedAt: 2000, config: x01cfg(301),
  darts: ds('T20 S20 S20  S1 S1 S1  T20 T20 S1  T20 T20 T20  T20 T20  T20 T18 D2') };
// g3 : 301 abandonnée en pleine volée de B (2 fléchettes lancées).
export const g3 = { id: 'g3', startedAt: 3000, abandoned: true, config: x01cfg(301),
  darts: ds('T20 T20 T20  S20 S20') };
// g4 : 301 double en 2 manches ; B rate tout, A gagne les deux manches (T20 T20 T20, T19 T14 0, D11 chaque fois).
export const g4 = { id: 'g4', startedAt: 4000, config: x01cfg(301, { legsToWin: 2 }),
  darts: ds('T20 T20 T20  0 0 0  T19 T14 0  0 0 0  D11  0 0 0  T20 T20 T20  0 0 0  T19 T14 0  0 0 0  D11') };

// Cricket : ck1 A gagne (8 fl., 21 marques) ; ck2 abandonné avec une volée de B ouverte (2 fl., 2 marques).
export const ck1 = { id: 'ck1', startedAt: 1500, config: ckcfg(),
  darts: ds('T20 T19 T18  S20 S19 S18  T17 T16 T15  0 0 0  D25 S25') };
export const ck2 = { id: 'ck2', startedAt: 2500, abandoned: true, config: ckcfg(),
  darts: ds('T20 T19 T18  S20 S19') };

// Séances solo du joueur « pat » : X01 301 double finie ; Cricket solo ; X01 mise de côté (exclue) ; X01 arrêtée.
const dartsOf = list => list.map(d => ({ segment: d.segment, multiplier: d.multiplier }));
const trBase = { player: 'pat', mode: 'jeu' };
export const tr1 = { ...trBase, id: 'tr1', startedAt: 1100, endedAt: 1200, exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 },
  darts: dartsOf(ds('T20 T20 T20  T19 T14 0  D11')) };
export const tr2 = { ...trBase, id: 'tr2', startedAt: 1600, endedAt: 1700, exercise: 'cricket', game: { legs: 1 },
  darts: dartsOf(ds('T20 T19 T18  T17 T16 T15  D25 S25')) };
export const tr3 = { ...trBase, id: 'tr3', startedAt: 2600, endedAt: 2700, excluded: true, exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 },
  darts: dartsOf(ds('S1 S1 S1  S1 S1 S1')) };
export const tr4 = { ...trBase, id: 'tr4', startedAt: 3600, endedAt: 3700, stopped: true, exercise: 'x01', game: { startScore: 301, outMode: 'double', legs: 1 },
  darts: dartsOf(ds('T20 T20 S20  T20 T20')) };
