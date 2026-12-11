// Strela — navigation et retours physiques, partagés par les écrans (évite les imports circulaires avec app.js).
import { store } from './store.js';
import { isApk, call, gameScreen } from './native.js';

let renderer = () => {};
export const setRenderer = fn => { renderer = fn; };

/** Redessine l'écran courant. */
export const refresh = () => renderer();

/** Va à une adresse interne (« #/jeu ») ; `replace` évite d'empiler l'historique du navigateur. */
export function go(hash, { replace = false } = {}) {
  if (location.hash === hash) { refresh(); return; }
  if (replace) { history.replaceState(null, '', hash); refresh(); }
  else location.hash = hash;
}

// Adresse précédente (tenue par app.js) : un « retour » revient en arrière si c'est d'où l'on vient.
let prev = '';
let cur = '';
/** Note l'adresse affichée ; renvoie vrai si l'on revient à un écran déjà ouvert (retour), faux si l'on avance. */
export function noteRoute(hash) { if (hash !== cur) { prev = cur; cur = hash; } return trackFamily(hash); }

// Version 0.8.1 : « d'où l'on vient », par famille d'écrans (premier mot de l'adresse : stats, partie, soiree…).
// Ouvrir une famille l'empile ; y revenir dépile ce qui a été ouvert depuis ; changer d'écran dans une famille (un autre
// joueur dans les Stats) ne change pas d'où elle a été ouverte. Le retour d'un écran de détail (backFrom) revient à
// l'écran d'avant sa famille : des Stats ouvertes depuis le tableau de bord d'une soirée y reviennent, au lieu de
// l'accueil. Jamais vers le jeu (on n'y revient que par REPRENDRE).
// Classement et tableau d'honneur : écrans de groupe à part. (Lot D3 : #/entrainement/stats est renvoyé vers Stats › Entraînement avant
// d'être noté, plus d'alias.)
const FAMILY_ALIAS = { classement: 'groupe', honneur: 'groupe' };
const NO_RETURN = new Set(['jeu', 'manche', 'fin', 'nouvelle', 'recadrage']);
// Lot 8 : les écrans de l'entraînement, des conseils et de l'armurerie forment chacun leur famille (stats, séance, une
// fiche, un jeu), pour revenir à celui d'où l'on vient (une fiche ouverte depuis l'analyse d'une séance y revient).
// L'entraînement en cours n'est pas un écran de partie : on peut y revenir (pause → conseils → retour).
const SUB_FAMILY = new Set(['entrainement', 'conseils', 'armurerie']);
const family = h => {
  const parts = String(h).replace(/^#\/?/, '').split(/[/?]/);
  // 0.30.1 : toutes les Stats (#/stats, /parties, /entrainement et ses pages) forment une seule famille, avec leur propre
  // arbre (statsBack) : le retour remonte d'un cran dans les Stats, jamais d'un coup à l'accueil.
  const f = SUB_FAMILY.has(parts[0]) && parts[1] ? `${parts[0]}/${parts[1]}` : parts[0];
  return FAMILY_ALIAS[f] || f;
};
const stack = [];
function trackFamily(hash) {
  const f = family(hash);
  if (f === '') { const back = stack.length > 1; stack.length = 0; stack.push({ f, hash }); return back; }
  const i = stack.findIndex(e => e.f === f);
  // `entry` : l'écran par lequel on est entré dans la famille (les Stats ne reviennent à leur « d'où l'on vient » que depuis lui).
  if (i < 0) { stack.push({ f, hash, entry: f === 'stats' ? statsKey(hash) : hash }); return false; }
  // Retour : on redescend dans la pile vers un écran ouvert plus tôt, à la même adresse ; dans les Stats, remonter
  // vers un écran parent (Parties → l'entrée) est aussi un retour.
  const back = i < stack.length - 1 ? stack[i].hash === hash
    : f === 'stats' && isStatsAncestor(statsKey(hash), statsKey(stack[i].hash));
  stack.length = i + 1; stack[i].hash = hash;
  // Remonté au-dessus de l'écran d'entrée (Parties → entrée des Stats) : c'est désormais lui, l'entrée.
  if (f === 'stats' && isStatsAncestor(statsKey(hash), stack[i].entry)) stack[i].entry = statsKey(hash);
  return back;
}

// ------------------------------------------------------------------ arbre des Stats (0.30.1)
// #/stats (entrée) ─┬─ #/stats/parties (et #/stats/parties/<joueur>, lien vers un joueur)
//                   ├─ #/stats/entrainement ─┬─ /exercices
//                   │                        └─ /parties (parties solo)
//                   ├─ #/stats/comparer (0.31.0, et #/stats/comparer/<a>/<b>)
//                   └─ #/stats/essai (banc d'essai)
/** Écran des Stats d'une adresse (sans le joueur d'un lien direct, sans paramètres). */
export function statsKey(hash) {
  const p = String(hash).replace(/^#\/?/, '').split('?')[0].split('/');
  if (p[0] !== 'stats' || !p[1]) return '#/stats';
  if (p[1] === 'parties' || p[1] === 'essai' || p[1] === 'comparer') return `#/stats/${p[1]}`;
  if (p[1] === 'entrainement') return p[2] === 'exercices' || p[2] === 'parties' ? `#/stats/entrainement/${p[2]}` : '#/stats/entrainement';
  return '#/stats';
}
/** Écran parent dans les Stats ; null pour l'entrée #/stats. */
export function statsParent(hash) {
  const k = statsKey(hash);
  if (k === '#/stats') return null;
  return k.startsWith('#/stats/entrainement/') ? '#/stats/entrainement' : '#/stats';
}
const isStatsAncestor = (a, b) => { for (let k = statsParent(b); k; k = statsParent(k)) if (k === a) return true; return false; };
/**
 * Lien Retour d'un écran des Stats (demande de Guillaume, 09/12) : l'écran par lequel on est entré dans les Stats revient
 * d'où on l'a ouvert (tableau de bord d'une soirée, classement…), sauf l'accueil ; sinon on remonte d'un cran
 * (Parties → entrée des Stats, Exercices → Stats › Entraînement), et l'entrée revient d'où les Stats ont été ouvertes.
 */
export function statsBack(hash = location.hash) {
  const key = statsKey(hash);
  const top = stack[stack.length - 1];
  if (top && top.f === 'stats' && top.entry === key) {
    const from = stack[stack.length - 2];
    if (from && from.f !== '' && !NO_RETURN.has(from.f)) return from.hash;
  }
  const parent = statsParent(key);
  // 0.33.0 : le menu des Stats n'est plus jamais sauté (il a toujours au moins deux cartes, avec Comparer).
  return parent || backFrom('#/');
}
/** Adresse du lien Retour d'un écran de détail : l'écran d'où sa famille a été ouverte, sinon `fallback`. */
export function backFrom(fallback) {
  const from = stack[stack.length - 2];
  return from && !NO_RETURN.has(from.f) ? from.hash : fallback;
}
/**
 * 0.35.0 : l'écran d'où l'on vient, même si c'est un jeu (backFrom ne revient jamais vers le jeu). Sert à l'écran Verres,
 * ouvert depuis le bouton verre d'un jeu : son lien Retour revient à la partie. null sans écran d'avant.
 */
export function previousHash() {
  const from = stack[stack.length - 2];
  return from ? from.hash : null;
}
export function goBackTo(hash) {
  if (prev === hash) history.back();
  else go(hash, { replace: true });
}

/**
 * Vibration : 'absent' (le navigateur ne sait pas faire), 'off' (réglage sur NON), 'refused' (navigator.vibrate a
 * renvoyé false : Chrome refuse tant que l'utilisateur n'a pas encore touché la page, ou motif invalide), 'sent'
 * (demande transmise). « Transmise » ne veut pas dire « ressentie » : Chrome sur Android ne fait rien quand le
 * téléphone est en mode silencieux, et Android coupe les vibrations des pages quand le retour haptique est désactivé.
 * Lot 5 : dans l'APK, le vibreur natif d'Android (Bridge.vibrate, mêmes motifs) : 'native' (confiée au vibreur),
 * 'absent' (pas de vibreur), 'refused' (erreur).
 */
export function buzz(pattern, { force = false } = {}) {
  if (!force && !store.settings.vibrate) return isApk() || typeof navigator.vibrate === 'function' ? 'off' : 'absent';
  if (isApk()) {
    const r = call('vibrate', JSON.stringify(pattern));
    return r === 'sent' ? 'native' : r === 'absent' ? 'absent' : 'refused';
  }
  if (typeof navigator.vibrate !== 'function') return 'absent';
  let ok = false;
  try { ok = navigator.vibrate(pattern); } catch (e) { ok = false; }
  return ok ? 'sent' : 'refused';
}
// Durées en ms. Une impulsion de moins de ~20 ms se sent à peine sur les moteurs linéaires des Pixel.
export const BUZZ = Object.freeze({ dart: 25, bust: 450, leg: [60, 70, 60, 70, 160], undo: [15, 50, 15], test: [40, 120, 40, 120, 300] });

// Écran toujours allumé pendant la partie (Wake Lock), libéré en quittant le jeu. Dans l'APK (lot 5) :
// FLAG_KEEP_SCREEN_ON et plein écran immersif, pilotés par la page à travers la passerelle.
let lock = null;
let wanted = false;
export async function keepAwake(on) {
  wanted = on;
  if (isApk()) { gameScreen(on); return; }
  try {
    if (on && !lock && navigator.wakeLock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } else if (!on && lock) {
      const l = lock; lock = null; await l.release();
    }
  } catch (e) { lock = null; }
}
// Le verrou saute quand l'appli passe en arrière-plan : on le reprend au retour.
document.addEventListener('visibilitychange', () => { if (wanted && document.visibilityState === 'visible') keepAwake(true); });
export const isAwake = () => !!lock;
