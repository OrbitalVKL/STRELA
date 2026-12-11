// Strela — ordre de passage « tiré au sort » en soirée : il suit le classement de la soirée. JS pur, sans DOM.
//
// Règle : les joueurs pas encore classés lancent en premier (mélangés entre eux), puis les classés dans l'ordre inverse
// du classement (le premier du classement lance en dernier). Des ex æquo (mêmes victoires, taux, moyenne X01 et MPR du
// Cricket) sont mélangés entre eux, à leur place. Sans aucun joueur classé (première partie de la soirée), c'est un
// vrai tirage au sort.
import { shuffled, random32 } from './shuffle.js';

/** Clé de comparaison d'une ligne du classement : null et undefined sont égaux entre eux. */
function tieKey(r) {
  const v = x => (x === null || x === undefined ? null : x);
  return JSON.stringify([v(r.won), v(r.winRate), v(r.x01 && r.x01.average), v(r.cricket && r.cricket.mpr)]);
}

/**
 * Ordre de passage d'une partie de soirée. `players` : identifiants des joueurs ; `ranking` : lignes de
 * ranking.js › rankPlayers (du premier au dernier) ; `next` : source 32 bits (tests déterministes).
 * Ne modifie pas ses entrées.
 */
export function soireeOrder(players, ranking, next = random32) {
  const inGame = new Set(players);
  const ranked = (ranking || []).filter(r => inGame.has(r.id));
  const rankedIds = new Set(ranked.map(r => r.id));
  if (!ranked.length) return shuffled(players, next);
  const unranked = players.filter(id => !rankedIds.has(id));
  // Groupes d'ex æquo consécutifs, du premier au dernier du classement.
  const groups = [];
  for (const r of ranked) {
    const last = groups[groups.length - 1];
    if (last && last.key === tieKey(r)) last.ids.push(r.id);
    else groups.push({ key: tieKey(r), ids: [r.id] });
  }
  const out = shuffled(unranked, next);
  for (const g of groups.reverse()) out.push(...shuffled(g.ids, next));
  return out;
}
