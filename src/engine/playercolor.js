// Strela — couleur d'un joueur dans Comparer (0.33.0, docs/comparer.md « Retours du 09/12 »).
// Pur, sans DOM : conversions hex ↔ HSL, couleur dominante d'une image (pixels RGBA), ramenée à une clarté lisible
// dans le thème, et choix de deux couleurs assez différentes pour deux joueurs.
// Une couleur HSL est { h: 0…360, s: 0…1, l: 0…1 } ; les fonctions qui rendent du CSS rendent « hsl(h, s%, l%) ».

/** Teintes de repli (degrés) pour écarter deux joueurs trop proches : bleu, vert, violet, orange, cyan (pas de rouge : réservé dans la DA). */
export const FALLBACK_HUES = Object.freeze([210, 130, 280, 35, 180]);
/** Écart de teinte minimal (degrés) entre deux joueurs. */
export const MIN_HUE_GAP = 45;
/** Saturation en dessous de laquelle une couleur est un gris. */
export const GRAY_SAT = 0.1;
const LIGHTNESS = { dark: 0.58, light: 0.42 };

/** Écart circulaire entre deux teintes (0 à 180). */
export const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** « #RRGGBB » → { h, s, l }. */
export function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex));
  if (!m) return { h: 0, s: 0, l: 0.5 };
  const n = parseInt(m[1], 16);
  return rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
}
/** r, g, b (0 à 255) → { h, s, l }. */
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}
/** { h, s, l } → « #rrggbb ». */
export function hslToHex({ h, s, l }) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return `#${[r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}
const css = ({ h, s, l }) => `hsl(${Math.round(((h % 360) + 360) % 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;

/**
 * Couleur dominante d'une image : histogramme des teintes par cases de 10°, parmi les pixels assez colorés
 * (saturation ≥ 0,25, clarté entre 0,15 et 0,9), chacun pesant sa saturation. Aucun pixel coloré → gris.
 * `pixels` : Uint8ClampedArray RGBA (ImageData.data).
 */
export function dominantColor(pixels) {
  const bins = Array.from({ length: 36 }, () => ({ w: 0, sin: 0, cos: 0, s: 0, l: 0 }));
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const { h, s, l } = rgbToHsl(pixels[i], pixels[i + 1], pixels[i + 2]);
    if (s < 0.25 || l < 0.15 || l > 0.9) continue;
    const b = bins[Math.floor(h / 10) % 36], rad = (h * Math.PI) / 180;
    b.w += s; b.sin += Math.sin(rad) * s; b.cos += Math.cos(rad) * s; b.s += s * s; b.l += l * s;
  }
  let best = null;
  for (const b of bins) if (b.w > 0 && (!best || b.w > best.w)) best = b;
  if (!best) return { h: 0, s: 0, l: 0.5 };
  return { h: ((Math.atan2(best.sin, best.cos) * 180) / Math.PI + 360) % 360, s: best.s / best.w, l: best.l / best.w };
}

const isGray = c => c.s < GRAY_SAT;
/** Même teinte, clarté du thème (sombre 0,58, clair 0,42), saturation entre 0,40 et 0,75 ; un gris reste gris. Rend { h, s, l }. */
export function readableHsl(c, theme = 'dark') {
  const l = LIGHTNESS[theme === 'light' ? 'light' : 'dark'];
  return isGray(c) ? { h: c.h, s: 0, l } : { h: c.h, s: Math.min(0.75, Math.max(0.4, c.s)), l };
}
/** Couleur lisible, en CSS. */
export const readable = (c, theme = 'dark') => css(readableHsl(c, theme));

/**
 * Couleurs de deux joueurs (a garde la sienne). Teintes trop proches (écart < 45°), ou deux gris : b prend,
 * dans FALLBACK_HUES, la teinte la plus éloignée de celle de a. Rend { a, b } en CSS.
 */
export function pickPair(ca, cb, theme = 'dark') {
  const A = readableHsl(ca, theme);
  let B = readableHsl(cb, theme);
  const close = isGray(A) && isGray(B) ? true : !isGray(A) && !isGray(B) && hueGap(A.h, B.h) < MIN_HUE_GAP;
  if (close) {
    const ref = isGray(A) ? null : A.h;
    const hue = ref === null ? FALLBACK_HUES[0] : FALLBACK_HUES.reduce((best, h) => (hueGap(h, ref) > hueGap(best, ref) ? h : best), FALLBACK_HUES[0]);
    B = readableHsl({ h: hue, s: 0.6, l: B.l }, theme);
  }
  return { a: css(A), b: css(B) };
}
