// Stats : période (7 j / 30 j / tout), carte des segments touchés (sur une cible). L'écran des stats d'un joueur est
// Stats › Parties (screens/statsparties.js), qui reprend ces morceaux (avec statsblocks.js) ; le face-à-face est dans compare.js.
import { heatScale } from '../heat.js';
import { refresh } from '../nav.js';
import { boardSvg } from '../board.js';

let period = 'tout'; // lot B : période par défaut unique (comme infos.js et Stats › Entraînement)
/** Partagés avec les écrans de Stats (statsblocks.js, statsparties.js). */
export const currentPeriod = () => period;
export const pickedBoard = () => picked.board;
let picked = { board: null };

// ------------------------------------------------------------------ cible (même dessin que le jeu, en carte de chaleur)
/** Nombre d'impacts d'une zone (« T20 », « D16 », « 5 », « 25 », « 50 »). */
export const countOf = (seg, key) => (key === '25' ? seg[25][0] : key === '50' ? seg[25][1]
  : key[0] === 'T' ? seg[Number(key.slice(1))][2] : key[0] === 'D' ? seg[Number(key.slice(1))][1] : seg[Number(key)][0]);

export function board(seg, { counts = false } = {}) {
  let max = 1;
  for (let s = 1; s <= 20; s++) max = Math.max(max, ...seg[s]);
  max = Math.max(max, seg[25][0], seg[25][1]);
  const op = c => (c > 0 ? Math.pow(c / max, 0.6) : 0); // 0 : zone jamais touchée (tramée), 1 : la plus touchée
  return boardSvg({ size: 380, heat: key => op(countOf(seg, key)), heatScale: heatScale(), act: 'board', selected: picked.board, cls: 'board', label: 'Carte des segments touchés',
    counts: counts ? sct => seg[sct].reduce((a, b) => a + b, 0) : null });
}

export const actions = {
  period(v) { period = v; picked = { board: null }; refresh(); },
  board(arg) { picked.board = picked.board === arg ? null : arg; refresh(); },
};
