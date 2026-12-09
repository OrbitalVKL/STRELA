// Strela — couleurs des joueurs dans Comparer (0.33.0) : celle de l'avatar, ou la couleur dominante de la photo.
// Le calcul d'une photo est asynchrone (image lue sur un canvas de 32 × 32) et mémorisé par adresse ; en attendant,
// on prend la couleur de fond de l'avatar, puis on redessine (nav.js › refresh) quand la photo est lue.
import { AVATAR_COLORS } from './theme.js';
import { colorIndex } from './avatars.js';
import { refresh } from './nav.js';
import { hexToHsl, dominantColor, pickPair } from '../engine/playercolor.js';

const cache = new Map(); // adresse de la photo → { h, s, l } | 'attente'

/** Thème effectivement affiché : 'dark' ou 'light'. */
export function currentTheme() {
  const t = typeof document !== 'undefined' ? document.documentElement.dataset.theme : 'dark';
  if (t === 'light' || t === 'dark') return t;
  try { return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { return 'dark'; }
}

/** Lit la photo sur un canvas réduit, mémorise sa couleur dominante, puis redessine l'écran. */
function readPhoto(url) {
  cache.set(url, 'attente');
  try {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 32; c.height = 32;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 32, 32);
        cache.set(url, dominantColor(ctx.getImageData(0, 0, 32, 32).data));
      } catch (e) { cache.set(url, null); }
      if (location.hash.startsWith('#/stats/comparer')) refresh();
    };
    img.onerror = () => cache.set(url, null);
    img.src = url;
  } catch (e) { cache.set(url, null); }
}

/** Couleur de base d'un joueur (HSL) : photo lue, sinon fond d'avatar. */
export function baseColor(player) {
  const av = (player && player.avatar) || {};
  if (av.kind === 'photo' && av.photo && typeof Image !== 'undefined') {
    const v = cache.get(av.photo);
    if (v === undefined) readPhoto(av.photo);
    else if (v && v !== 'attente') return v;
  }
  return hexToHsl(AVATAR_COLORS[colorIndex(av.color)]);
}

/** Couleurs { a, b } (CSS) des deux joueurs, lisibles dans le thème, assez différentes l'une de l'autre. */
export const pairColors = (pa, pb) => pickPair(baseColor(pa), baseColor(pb), currentTheme());
