// Strela — comparaison de deux jeux de fléchettes (armurerie AR4, docs/armurerie-v2.md). JS pur, sans DOM.
// Aucun calcul nouveau : les chiffres « RÉSULTATS » sont ceux de Stats › Entraînement (statsentrainement.js : aimOf,
// soloFigures), filtrés par jeu de fléchettes (training.js › setsUsed). Séances mises de côté exclues.
import { exerciseSessions, soloSessions, aimOf, soloFigures, dartsOfSet } from './statsentrainement.js';

/** Séances de plus que ce nombre : l'écart n'a plus besoin d'être « à confirmer ». */
export const MIN_SESSIONS = 5;

/**
 * Nombre de séances (exercices et parties solo, une séance = un enregistrement) du joueur `pid` avec ce jeu, séances mises de côté
 * exclues : la définition unique de « séances » de l'armurerie (carte, fiche, Comparer).
 */
export function countSessions(trainings, pid, setId) {
  const f = { set: setId, period: 'tout' };
  return exerciseSessions(trainings, pid, f, { period: false }).length + soloSessions(trainings, pid, f, { period: false }).length;
}

/**
 * Résultats d'un jeu pour le joueur `pid` : { sessions (voir countSessions), darts, average (moyenne sur 3 fl. des parties solo
 * X01, ou null), precision (mm), spread (mm), hitRate (0 à 1) } ; un chiffre sans donnée vaut null.
 */
export function setResults(trainings, pid, setId) {
  const f = { set: setId, period: 'tout' };
  const ex = exerciseSessions(trainings, pid, f, { period: false });
  const solo = soloSessions(trainings, pid, f, { period: false });
  const aim = aimOf(ex, setId);
  const fig = soloFigures(solo, setId);
  const darts = [...ex, ...solo].reduce((n, r) => n + dartsOfSet(r, setId).length, 0);
  return {
    sessions: ex.length + solo.length, darts,
    average: fig.n01 ? fig.x01 : null,
    precision: aim.n ? aim.prec : null, spread: aim.n ? aim.spread : null, hitRate: aim.n ? aim.rate : null,
  };
}

/** Écart a − b d'un chiffre, ou null si l'un manque. */
export const gap = (a, b) => (Number.isFinite(a) && Number.isFinite(b) ? a - b : null);

/**
 * Meilleur des deux pour un chiffre : 'a', 'b' ou null (égalité ou donnée manquante). `dir` : 1 plus haut = mieux, -1 plus bas = mieux
 * (sens du glossaire) ; `eps` : écart en dessous duquel les deux sont égaux.
 */
export function better(a, b, dir, eps = 0) {
  const d = gap(a, b);
  if (d === null || !dir || Math.abs(d) <= eps) return null;
  return (d > 0) === (dir > 0) ? 'a' : 'b';
}
