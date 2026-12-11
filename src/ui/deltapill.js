// Écarts à l'habitude des tuiles de chiffres clés (0.35.1) : carré de sens ↑ / ↓ près du libellé, pastille verte / rouge
// avec le vrai signe, le vrai triangle et l'unité écrite. Commun à Stats › Parties, Stats › Entraînement et au résumé d'une partie.
import { esc } from './dom.js';
import { term } from '../engine/glossary.js';

// Unités qui ne viennent pas (ou pas telles quelles) du glossaire.
const UNIT_OF = {
  busts: 'busts', bustsPerGame: 'busts', mpr: 'mpr', marks: 'marques', tons: 'volées', ton: 'volées', ton40: 'volées', max: 'volées',
  tonsPerGame: 'volées', bulls: 'bulls',
};

/** Unité d'un écart : un taux (`fmt` 'pct') s'écrit « % », une longueur « cm », sinon l'unité du chiffre dans le glossaire (« pts », « fl. », « marques »…). */
export function deltaUnit(termKey, fmt = '') {
  if (fmt === 'pct') return '%';
  if (fmt === 'cm') return 'cm';
  if (UNIT_OF[termKey]) return UNIT_OF[termKey];
  let u = '';
  try { u = term(termKey).unit || ''; } catch (e) { /* clé inconnue : pas d'unité */ }
  return u;
}

/** Nombre français à une décimale au plus (« 6,9 », « 2 »). */
export function num1(x) {
  const r = Math.round(Math.abs(x) * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
}

/** Carré de sens : ↑ si le chiffre est meilleur quand il monte (dir > 0), ↓ s'il est meilleur quand il baisse, rien sinon. */
export function sensHtml(dir) {
  if (!dir) return '';
  return dir > 0 ? '<span class="sens" title="plus haut = mieux" aria-label="plus haut = mieux">↑</span>' : '<span class="sens" title="plus bas = mieux" aria-label="plus bas = mieux">↓</span>';
}

/** Légende d'un bloc de tuiles (à mettre une fois), vide si aucune tuile n'a de carré. `tiles` : chiffres portant `dir`. */
export function sensKeyHtml(tiles) {
  const up = tiles.some(t => t && t.dir > 0), down = tiles.some(t => t && t.dir < 0);
  if (!up && !down) return '';
  return `<div class="sens-key">${up ? `<span>${sensHtml(1)} plus haut = mieux</span>` : ''}${down ? `<span>${sensHtml(-1)} plus bas = mieux</span>` : ''}</div>`;
}

// Unités qui s'accordent (singulier sous 2, règle française) ; « % », « mpr », « fl. », « cm », « m. » ne changent pas.
const SINGULAR = { pts: 'pt', busts: 'bust', volées: 'volée', marques: 'marque', bulls: 'bull', séances: 'séance' };

/** Unité accordée avec le nombre écrit (`numTxt`, « 1,5 » → singulier). */
export function unitFor(unit, numTxt) {
  const v = parseFloat(String(numTxt).replace(',', '.'));
  return SINGULAR[unit] && Math.abs(v) < 2 ? SINGULAR[unit] : unit;
}

/** « −6,9 pts » : vrai signe, nombre déjà écrit (`numTxt`), unité accordée (facultative). */
export function pillText(delta, numTxt, unit = '') {
  const u = unitFor(unit, numTxt);
  return `${delta > 0 ? '+' : '−'}${numTxt}${u ? ` ${u}` : ''}`;
}

/**
 * Pastille d'écart. Verte si c'est mieux, rouge si c'est moins bien (la couleur suit le sens, pas le signe) ; le triangle et le signe
 * suivent la vraie variation. `eq` : égal à l'habitude (pastille neutre). `text` : pillText(...).
 */
export function pillHtml({ delta, better, eq = false, text = '' }) {
  if (eq) return '<span class="pas eq" title="comme d\'habitude" aria-label="comme d\'habitude">= égal</span>';
  const word = better ? 'mieux que d\'habitude' : 'moins bien que d\'habitude';
  return `<span class="pas ${better ? 'g' : 'r'}" role="img" title="${word}" aria-label="${word} : ${esc(text)}">${delta > 0 ? '▲' : '▼'} ${esc(text)}</span>`;
}

/** Petite étiquette posée juste au-dessus de la pastille de la dernière séance (Stats › Parties et Entraînement). */
export const LAST_LABEL = '<span class="ktr lastlab">dernière séance</span>';

/** Texte d'aide commun aux (i) des tuiles. */
export const PILL_HELP = 'Pastille verte : mieux que d\'habitude ; rouge : moins bien. Le carré ↑ ou ↓ près du nom dit dans quel sens le chiffre est meilleur. L\'écart est dans l\'unité du chiffre (points de moyenne, % pour un taux).';
