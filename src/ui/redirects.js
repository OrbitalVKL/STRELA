// Strela — anciennes adresses renvoyées vers l'écran qui les remplace (refonte des stats, lot C4b, 0.28.0).
// Fonction pure (testée sans navigateur : tests/routes-redirections.test.js) : `legacyRoute(path, space)` rend
// { hash, player } (adresse de remplacement, et joueur à présélectionner dans Stats › Parties) ou null si l'adresse est
// toujours valide. `space` est l'espace de l'accueil ('p' parties, 'e' entraînement) : « #/tableau » sans espace suit celui-là.
//   #/tableau, #/tableau/p[/<joueur>[/<famille>]]   → #/stats/parties (ce joueur)
//   #/stats/<joueur>                                → #/stats/parties (ce joueur)
// Lien direct vers un joueur : #/stats/parties/<joueur> (statsentry.js : le choisit, puis ouvre #/stats/parties).
//   #/joueur/<joueur>/parties                       → #/stats/parties (ce joueur)
// Lot D3 (0.29.0) : le ménage de l'entraînement, même principe (Stats › Entraînement = #/stats/entrainement, un vrai écran) :
//   #/tableau/e[/<joueur>[/<famille>]]              → #/stats/entrainement (ce joueur) ; #/tableau suit l'espace de l'accueil
//   #/entrainement/stats                            → #/stats/entrainement
//   #/joueur/<joueur>/entrainement                  → #/stats/entrainement (ce joueur)
//   #/records/e[/<joueur>]                          → #/stats/entrainement (ce joueur) ; #/records suit l'espace de l'accueil
// 0.31.0 : l'écran Face-à-face est remplacé par Stats › Comparer :
//   #/face/<a>/<b>                                  → #/stats/comparer/<a>/<b> (statsentry.js les mémorise, puis ouvre #/stats/comparer)
// Conservés : #/seances (liste des séances de tous les joueurs, par jour : Stats › Entraînement › « Toutes les séances »), #/records/p,
// #/indicateur/…, #/entrainement/seance/<id>, #/entrainement/tri, #/armurerie, #/conseils.
const STATS_KEYS = new Set(['parties', 'entrainement', 'essai', 'comparer']);

/** Adresse de remplacement d'une ancienne adresse (`path` sans le « # », déjà décodé comme le fait app.js › draw), ou null. */
export function legacyRoute(path, space = 'p') {
  const parts = String(path || '').replace(/^#?\/?/, '').split('/');
  const [a, b, c] = parts;
  const train = player => ({ hash: '#/stats/entrainement', player: player || null });
  if (a === 'tableau') {
    const sp = b === 'e' || b === 'p' ? b : space;
    if (sp === 'e') return train(b === 'e' ? c : null);
    return { hash: '#/stats/parties', player: c !== undefined && b === 'p' ? c : null };
  }
  if (a === 'face' && b && c) return { hash: `#/stats/comparer/${b}/${c}`, player: null };
  if (a === 'stats' && b && !STATS_KEYS.has(b)) return { hash: '#/stats/parties', player: b };
  if (a === 'joueur' && c === 'parties' && b && b !== 'nouveau') return { hash: '#/stats/parties', player: b };
  if (a === 'joueur' && c === 'entrainement' && b && b !== 'nouveau') return train(b);
  if (a === 'entrainement' && b === 'stats') return train(null);
  if (a === 'records' && (b === 'e' || (b === undefined && space === 'e'))) return train(b === 'e' ? c : null);
  return null;
}
