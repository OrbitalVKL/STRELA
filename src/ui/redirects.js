// Strela — anciennes adresses renvoyées vers l'écran qui les remplace (refonte des stats, lot C4b, 0.28.0).
// Fonction pure (testée sans navigateur : tests/routes-redirections.test.js) : `legacyRoute(path, space)` rend
// { hash, player } (adresse de remplacement, et joueur à présélectionner dans Stats › Parties) ou null si l'adresse est
// toujours valide. `space` est l'espace de l'accueil ('p' parties, 'e' entraînement) : « #/tableau » sans espace suit celui-là.
//   #/tableau, #/tableau/p[/<joueur>[/<famille>]]   → #/stats/parties (ce joueur)
//   #/stats/<joueur>                                → #/stats/parties (ce joueur)
// Lien direct vers un joueur : #/stats/parties/<joueur> (statsentry.js : le choisit, puis ouvre #/stats/parties).
//   #/joueur/<joueur>/parties                       → #/stats/parties (ce joueur)
//   #/stats/entrainement                            → #/tableau/e (jusqu'au lot D, Stats › Entraînement)
const STATS_KEYS = new Set(['parties', 'entrainement', 'essai']);
const dec = s => { try { return decodeURIComponent(s); } catch (e) { return s; } };

/** Adresse de remplacement d'une ancienne adresse (`path` sans le « # »), ou null. */
export function legacyRoute(path, space = 'p') {
  const parts = String(path || '').replace(/^#?\/?/, '').split('/');
  const [a, b, c] = parts;
  if (a === 'tableau') {
    const sp = b === 'e' || b === 'p' ? b : space;
    return sp === 'p' ? { hash: '#/stats/parties', player: c !== undefined && b === 'p' ? dec(c) : null } : null;
  }
  if (a === 'stats' && b && !STATS_KEYS.has(b)) return { hash: '#/stats/parties', player: dec(b) };
  if (a === 'stats' && b === 'entrainement') return { hash: '#/tableau/e', player: null };
  if (a === 'joueur' && c === 'parties' && b && b !== 'nouveau') return { hash: '#/stats/parties', player: dec(b) };
  return null;
}
