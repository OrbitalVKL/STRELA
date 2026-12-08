// Strela — « Habitude » et comparaison (lot B, 0.27.0). JS pur, sans DOM. Une seule définition pour tous les écrans :
//   habitude = moyenne des valeurs connues d'un joueur sur TOUTES ses parties PRÉCÉDENTES, hors soirée en cours ;
//   pour l'entraînement : toutes les séances précédentes du même type (exercice), hors celle affichée et hors séances
//   mises de côté. Aucun filtre de période : la période des stats ne change pas l'habitude.
// Une valeur absente (null, undefined, pas un nombre) n'entre pas dans la moyenne ; un vrai zéro y entre.
import { playerStats } from './stats.js';
import { countedTrainings, sessionValue } from './training.js';

/** Habitude : moyenne des valeurs connues, ou null s'il n'y en a aucune. */
export function habit(values) {
  const v = values.filter(x => typeof x === 'number' && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/**
 * Parties précédentes d'un joueur : celles où il joue, hors soirée en cours, plus anciennes que la référence.
 * opts : { exclude: [identifiants de parties à écarter, la soirée affichée], eveningId (identifiant de soirée à écarter),
 * before (instant : seules les parties commencées avant) }. Sans `before`, la référence est la plus ancienne des parties
 * écartées trouvées dans `games` (toutes les parties d'avant la soirée) ; sans partie écartée, aucune borne.
 */
export function previousGames(games, pid, { exclude = [], eveningId = null, before = null } = {}) {
  const out = new Set(exclude);
  const gone = games.filter(g => out.has(g.id) || (eveningId && g.soiree === eveningId));
  const limit = before ?? (gone.length ? Math.min(...gone.map(g => g.startedAt)) : null);
  return games.filter(g => g.config.players.includes(pid) && !out.has(g.id) && !(eveningId && g.soiree === eveningId)
    && (limit === null || g.startedAt < limit)).sort((a, b) => a.startedAt - b.startedAt);
}

/** Séances précédentes du même joueur et du même exercice que `rec`, hors `rec` et hors mises de côté, de la plus ancienne. */
export function previousSessions(list, rec) {
  // X01 en solo : on ne compare qu'à départ égal (301 avec 301) ; sans départ lisible sur la séance, ancien comportement.
  const start = rec.exercise === 'x01' && rec.game && Number.isFinite(rec.game.startScore) ? rec.game.startScore : null;
  return countedTrainings(list).filter(x => x.id !== rec.id && x.player === rec.player && x.exercise === rec.exercise && x.darts.length
    && (start === null || (x.game && x.game.startScore === start))
    && Number.isFinite(x.endedAt) && x.startedAt < rec.startedAt).sort((a, b) => a.startedAt - b.startedAt);
}

/**
 * Habitude d'un joueur.
 *   kind 'game' : `list` = parties X01 ; valeur d'une partie = opts.metric (clé de playerStats, 'average' par défaut, ou
 *     fonction (stats, partie) → nombre) ; opts comme previousGames.
 *   kind 'training' : `list` = séances ; opts.session = la séance affichée (exclue, et seules celles d'avant comptent) ;
 *     valeur d'une séance = opts.metric (fonction séance → nombre) ou, par défaut, la valeur de la liste des séances.
 * Renvoie un nombre ou null.
 */
export function habitOf(kind, list, pid, opts = {}) {
  if (kind === 'training') {
    const rec = opts.session;
    if (!rec) return null;
    const fn = opts.metric || (r => { const sv = sessionValue(r); return sv ? sv.v : null; });
    return habit(previousSessions(list.filter(r => r.player === pid), rec).map(r => { try { return fn(r); } catch (e) { return null; } }));
  }
  const m = opts.metric || 'average';
  const fn = typeof m === 'function' ? m : s => s[m];
  return habit(previousGames(list, pid, opts).map(g => fn(playerStats([g], pid), g)));
}

/**
 * Comparaison à l'habitude : { value, habit, delta, sense } ; sense 'mieux' | 'moins' (moins bien) | 'egal' (écart d'au
 * plus `eps`) | null (valeur ou habitude absente). dir 1 : plus haut = mieux ; -1 : plus bas = mieux.
 */
export function compare(value, habitValue, dir = 1, eps = 0) {
  const known = x => typeof x === 'number' && Number.isFinite(x);
  if (!known(value) || !known(habitValue)) return { value: known(value) ? value : null, habit: known(habitValue) ? habitValue : null, delta: null, sense: null };
  const delta = value - habitValue;
  const sense = Math.abs(delta) <= eps ? 'egal' : (delta > 0) === (dir > 0) ? 'mieux' : 'moins';
  return { value, habit: habitValue, delta, sense };
}
