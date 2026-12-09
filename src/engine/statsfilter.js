// Strela — filtres communs des écrans Stats (refonte des stats, lot C1a). Pur : aucun DOM, aucune base.
// L'état (réglage `statsFilters`) tient en un petit objet toujours complet :
//   period    '7j' | '30j' | 'tout' | { from, to }  (plage en millisecondes, bornes comprises)
//   start     'tous' | 101 | 201 | 301 | 501 | 701 | 'cricket'
//   source    'toutes' | 'locales' | 'enligne'
//   exercise  'tous' | clé d'un exercice   (utilisé au lot D, Stats › Entraînement)
//   set       'tous' | id d'un jeu de fléchettes (lot D)
import { inPeriod, filterByStart } from './stats.js';

export const STARTS = Object.freeze([101, 201, 301, 501, 701]);
export const DEFAULT_FILTERS = Object.freeze({ period: 'tout', start: 'tous', source: 'toutes', exercise: 'tous', set: 'tous' });
export const PERIOD_KEYS = Object.freeze(['7j', '30j', 'tout']);
export const SOURCE_KEYS = Object.freeze(['toutes', 'locales', 'enligne']);

const isRange = p => !!p && typeof p === 'object' && Number.isFinite(p.from) && Number.isFinite(p.to) && p.from <= p.to;

/** Remet un réglage lu (peut être absent, ancien ou abîmé) à la forme exacte : toute valeur inconnue prend sa valeur par défaut. */
export function normalizeFilters(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const period = PERIOD_KEYS.includes(r.period) ? r.period : isRange(r.period) ? { from: Number(r.period.from), to: Number(r.period.to) } : DEFAULT_FILTERS.period;
  const n = Number(r.start);
  const start = r.start === 'cricket' ? 'cricket' : STARTS.includes(n) ? n : DEFAULT_FILTERS.start;
  const source = SOURCE_KEYS.includes(r.source) ? r.source : DEFAULT_FILTERS.source;
  const text = v => (typeof v === 'string' && v && v !== 'tous' ? v : 'tous');
  return { period, start, source, exercise: text(r.exercise), set: text(r.set) };
}

/** Vrai si tous les filtres sont à leur valeur par défaut. */
export function isDefault(filters) {
  const f = normalizeFilters(filters);
  return f.period === 'tout' && f.start === 'tous' && f.source === 'toutes' && f.exercise === 'tous' && f.set === 'tous';
}

const inRange = (list, p) => list.filter(g => g.startedAt >= p.from && g.startedAt <= p.to);
/** Parties de la période (7j, 30j, tout ou plage). */
export function filterPeriod(list, period, now = Date.now()) {
  return isRange(period) ? inRange(list, period) : inPeriod(list, period, now);
}

/** Source : « en ligne » = partie jouée en ligne (champ `online`) ; « locales » = les autres. */
export function filterSource(list, source) {
  if (source === 'enligne') return list.filter(g => !!g.online);
  if (source === 'locales') return list.filter(g => !g.online);
  return [...list];
}

/**
 * Applique les filtres aux parties X01 et Cricket : { games, ckGames }. Le départ vient de `filterByStart` (un départ
 * numérique écarte le Cricket ; « cricket » écarte tout le X01). `pid` : joueur dont on lit les chiffres (départ d'un
 * joueur à handicap). Ne modifie pas les listes reçues.
 */
export function applyFilters(games, ckGames, filters, pid = null, now = Date.now()) {
  const f = normalizeFilters(filters);
  let x = filterPeriod(games, f.period, now);
  let c = filterPeriod(ckGames, f.period, now);
  x = filterSource(x, f.source);
  c = filterSource(c, f.source);
  if (f.start === 'cricket') x = [];
  else if (f.start !== 'tous') { x = filterByStart(x, f.start, pid); c = []; }
  return { games: x, ckGames: c };
}

const pad = n => String(n).padStart(2, '0');
const dm = ms => { const d = new Date(ms); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
const PERIOD_TEXT = { '7j': '7 jours', '30j': '30 jours', tout: 'tout' };
const SOURCE_TEXT = { toutes: 'toutes', locales: 'locales', enligne: 'en ligne' };

/** « 30 jours », « tout », « du 01/12 au 07/12 ». */
export const periodText = p => (isRange(p) ? `du ${dm(p.from)} au ${dm(p.to)}` : PERIOD_TEXT[p] || 'tout');
/** « tous les départs », « départ 301 », « Cricket ». */
export const startText = s => (s === 'cricket' ? 'Cricket' : s === 'tous' ? 'tous les départs' : `départ ${s}`);

/** Libellés des filtres actifs (ceux qui ne sont pas à leur valeur par défaut), dans l'ordre : période, départ, source, exercice, jeu. */
export function describeFilters(filters) {
  const f = normalizeFilters(filters);
  const out = [];
  if (f.period !== 'tout') out.push(`Période : ${periodText(f.period)}`);
  if (f.start !== 'tous') out.push(`Départ : ${f.start === 'cricket' ? 'Cricket' : f.start}`);
  if (f.source !== 'toutes') out.push(`Source : ${SOURCE_TEXT[f.source]}`);
  if (f.exercise !== 'tous') out.push(`Exercice : ${f.exercise}`);
  if (f.set !== 'tous') out.push(`Jeu : ${f.set}`);
  return out;
}

/** Nombre de filtres actifs (pastille du bouton FILTRES). */
export const activeCount = filters => describeFilters(filters).length;

/** Début et fin (millisecondes) d'un jour « AAAA-MM-JJ » (champ date), à l'heure du téléphone ; null si illisible. */
export function dayBounds(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  const from = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0).getTime();
  const to = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59, 999).getTime();
  return Number.isFinite(from) ? { from, to } : null;
}
/** « AAAA-MM-JJ » d'un instant (pour remplir un champ date). */
export function isoDay(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
