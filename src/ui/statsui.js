// Strela — socle d'interface commun aux écrans Stats (refonte des stats, lot C1a, maquettes 01 à 03 de
// docs/maquettes-refonte-stats/). Quatre composants, HTML en chaîne comme le reste de l'appli :
//   statsFilterBar()   ligne d'état « Période : 30 jours · tous les départs » + RÉINITIALISER + FILTRES
//   filtersSheet()     feuille du bas FILTRES (période, départ, source, plage de dates, APPLIQUER)
//   playerPicker(…)    sélecteur de joueur compact (barre de titre) + liste qui s'ouvre par le bas
//   detailFold(…)      bloc replié « détail » : titre, résumé d'une ligne, chevron ; s'ouvre sans redessiner l'écran
// État des filtres : réglage `statsFilters` (store.settings, dans « display » : aucune migration, valeurs par défaut).
// Les écrans qui les utilisent mettent `statsFilterBar()` dans leur page et `filtersSheet()` + `playerSheet()` à la fin.
import { store, saveSetting, profilePlayer, appModes } from './store.js';
import { esc, ico } from './dom.js';
import { avatarHtml } from './avatars.js';
import { refresh } from './nav.js';
import { statsPlayers } from './screens/statsblocks.js';
import {
  normalizeFilters, isDefault, describeFilters, activeCount, periodText, startText, STARTS, dayBounds, isoDay, DEFAULT_FILTERS,
} from '../engine/statsfilter.js';

// ------------------------------------------------------------------ état
const ui = { open: false, draft: null, range: false, picker: false, player: null, folds: new Set(), path: null };
const here = () => decodeURIComponent(location.hash.replace(/^#/, ''));

/**
 * Filtres que les écrans de parties montrent : période, départ, source. L'exercice et le jeu de fléchettes (lot D) n'y sont pas
 * dans la feuille : ni la pastille, ni RÉINITIALISER, ni le décompte ne doivent s'allumer pour eux.
 */
const visible = (f, mode = 'parties', kind = 'x01') => (mode === 'period' ? { ...f, start: 'tous', source: 'toutes', exercise: 'tous', set: 'tous' } : mode === 'train' ? { ...f, start: 'tous', source: 'toutes' }
  // Parties solo : le choix X01 | CRICKET est propre à l'écran (jamais le départ « cricket » de Stats › Parties) ; au Cricket il n'y a pas de départ.
  : mode === 'solo' ? { ...f, exercise: 'tous', source: 'toutes', start: kind === 'cricket' || f.start === 'cricket' ? 'tous' : f.start } : { ...f, exercise: 'tous', set: 'tous' });
/** Mode d'un écran : 'train' (entraînement : période, exercice, jeu), 'solo' (parties solo : période, départ, jeu), sinon 'parties'. */
const modeOf = ({ train = null, solo = null } = {}) => (train && train.periodOnly ? 'period' : train ? 'train' : solo ? 'solo' : 'parties');
/** Remet à zéro les filtres visibles ; l'exercice et le jeu (propres à l'entraînement) restent tels quels (et, à l'entraînement, le départ et la source). */
const cleared = (f, mode = 'parties') => (mode === 'period' ? { ...DEFAULT_FILTERS, start: f.start, source: f.source, exercise: f.exercise, set: f.set } : mode === 'train' ? { ...DEFAULT_FILTERS, start: f.start, source: f.source } : mode === 'solo' ? { ...DEFAULT_FILTERS, source: f.source, exercise: f.exercise, start: f.start === 'cricket' ? 'cricket' : 'tous' } : { ...DEFAULT_FILTERS, exercise: f.exercise, set: f.set });
/** 0.32.0 : Stats › Comparer en mode Entraînement : seule la période se règle (comme à l'entraînement : ni départ ni source). */
const inCompareTraining = () => { const sp = store.settings.compare && store.settings.compare.space; return here().startsWith('/stats/comparer') && (sp === 'e' || (sp !== 'p' && !appModes().soiree)); };
/** Lot D1 : à l'entraînement (#/stats/entrainement…), les filtres sont la période, l'exercice et le jeu de fléchettes (ni départ ni source). */
const inTrain = () => here().startsWith('/stats/entrainement');
/** Lot D2 : sur Parties solo (#/stats/entrainement/parties), les filtres sont la période, le départ (X01, Cricket) et le jeu de fléchettes. */
const inSolo = () => here().startsWith('/stats/entrainement/parties');
const hereMode = () => (inSolo() ? 'solo' : inCompareTraining() ? 'period' : inTrain() ? 'train' : 'parties');
/** Filtres en vigueur (toujours complets). */
export const currentFilters = () => normalizeFilters(store.settings.statsFilters);
const saveFilters = f => saveSetting('statsFilters', normalizeFilters(f));
/** Sommaire (maquette) et tests : état de la feuille et des blocs. */
export function presetStatsUi({ filters, open = false, range = false, picker = false, player = null, folds = [], path = '/stats/essai' } = {}) {
  ui.path = path;
  if (filters) store.settings.statsFilters = normalizeFilters(filters);
  ui.open = open; ui.range = range; ui.picker = picker; ui.player = player; ui.folds = new Set(folds);
  ui.draft = open ? { ...currentFilters() } : null;
}
/** Ferme feuille et liste en changeant d'écran (sauf si elles ont été ouvertes pour l'écran où l'on arrive). */
export function closeStatsSheets(path) { if (ui.path === path) return; ui.open = false; ui.picker = false; ui.draft = null; }

// ------------------------------------------------------------------ (a) ligne d'état
/** Ligne d'état : filtres en clair, RÉINITIALISER (grisé quand rien n'est filtré) et FILTRES (marque rouge discrète si un filtre est actif). */
export function statsFilterBar({ train = null, solo = null } = {}) {
  const mode = modeOf({ train, solo });
  const f = visible(currentFilters(), mode, solo && solo.kind);
  const def = isDefault(f);
  const parts = [`Période : <b>${esc(periodText(f.period))}</b>`];
  if (train) { if (!train.periodOnly) parts.push(`<b>${esc(train.exercise)}</b>`, `<b>${esc(train.set)}</b>`); }
  else if (solo) parts.push(...(solo.kind === 'cricket' ? ['<b>Cricket</b>'] : [`<b>${esc(startText(f.start))}</b>`]), `<b>${esc(solo.set)}</b>`);
  else {
    parts.push(`<b>${esc(startText(f.start))}</b>`);
    if (f.source !== 'toutes') parts.push(`<b>${f.source === 'enligne' ? 'en ligne' : 'locales'}</b>`);
  }
  return `<div class="sx-stat"><div class="sx-sum">${parts.join(' · ')}</div>
    <div class="sx-row"><button type="button" class="sx-rst" data-act="sf-reset" aria-label="Réinitialiser les filtres"${def ? ' disabled' : ''}>${ico('close')} RÉINITIALISER</button><span class="sx-sp"></span>
    <button type="button" class="sx-fbtn" data-act="sf-open" aria-label="Filtres${def ? '' : ` (${activeCount(f)} actif${activeCount(f) > 1 ? 's' : ''})`}">${ico('filter')} FILTRES${def ? '' : '<span class="sx-dot" aria-hidden="true"></span>'}</button></div></div>`;
}

// ------------------------------------------------------------------ (b) feuille FILTRES
const PERIOD_BTNS = [['7j', '7 J'], ['30j', '30 J'], ['tout', 'TOUT']];
const rangeOn = p => !!p && typeof p === 'object';

/** Feuille du bas FILTRES (vide tant qu'elle n'est pas ouverte). */
export function filtersSheet({ train = null, solo = null } = {}) {
  if (!ui.open) return '';
  const mode = modeOf({ train, solo });
  const d = ui.draft || currentFilters();
  const changed = !isDefault(visible(d, mode, solo && solo.kind));
  const periodSeg = `<div class="seg" role="group" aria-label="Période">${PERIOD_BTNS.map(([k, l]) => `<button type="button" data-act="sf-period" data-arg="${k}" aria-pressed="${d.period === k}">${l}</button>`).join('')}<button type="button" data-act="sf-range" aria-pressed="${rangeOn(d.period) || ui.range}">PLAGE…</button></div>`;
  const rg = rangeOn(d.period) ? d.period : null;
  const range = rangeOn(d.period) || ui.range
    ? `<div class="sx-rng"><label>Du<input type="date" data-input="sf-from" value="${rg ? isoDay(rg.from) : ''}" aria-label="Début de la plage"></label><label>Au<input type="date" data-input="sf-to" value="${rg ? isoDay(rg.to) : ''}" aria-label="Fin de la plage"></label></div>`
    : '';
  const chip = (act, k, label, on) => `<button type="button" class="chip2" data-act="${act}" data-arg="${k}" aria-pressed="${on}">${label}</button>`;
  const starts = `<div class="sx-chips" role="group" aria-label="Départ">${chip('sf-start', 'tous', 'TOUS', d.start === 'tous' || (!!solo && d.start === 'cricket'))}${STARTS.map(s => chip('sf-start', s, String(s), d.start === s)).join('')}${solo ? '' : chip('sf-start', 'cricket', 'CRICKET', d.start === 'cricket')}</div>`;
  const sources = `<div class="seg" role="group" aria-label="Source">${[['toutes', 'TOUTES'], ['locales', 'LOCALES'], ['enligne', 'EN LIGNE']].map(([k, l]) => `<button type="button" data-act="sf-source" data-arg="${k}" aria-pressed="${d.source === k}">${l}</button>`).join('')}</div>`;
  const n = activeCount(visible(d, mode, solo && solo.kind));
  // Un jeu mémorisé que le joueur affiché n'a pas : l'écran retombe sur TOUS (sans toucher au réglage), la feuille aussi.
  const setOf = list => (d.set !== 'tous' && !list.some(x => x.id === d.set) ? 'tous' : d.set);
  const setPick = list => `<div class="sx-sec">Jeu de fléchettes${setOf(list) !== 'tous' ? '<i class="sx-d" aria-hidden="true"></i>' : ''}</div><div class="sx-chips" role="group" aria-label="Jeu de fléchettes">${chip('sf-set', 'tous', 'TOUS', setOf(list) === 'tous')}${list.map(x => chip('sf-set', esc(x.id), esc(x.name.toUpperCase()), setOf(list) === x.id)).join('')}</div>`;
  const picks = train && train.periodOnly ? '' : solo ? `${solo.kind === 'cricket' ? '' : `<div class="sx-sec">Départ${d.start !== 'tous' && d.start !== 'cricket' ? '<i class="sx-d" aria-hidden="true"></i>' : ''}</div>${starts}`}${setPick(solo.sets)}` : train ? `<div class="sx-sec">Exercice${d.exercise !== 'tous' ? '<i class="sx-d" aria-hidden="true"></i>' : ''}</div><div class="sx-chips" role="group" aria-label="Exercice">${chip('sf-exercise', 'tous', 'TOUS', d.exercise === 'tous')}${train.exercises.map(x => chip('sf-exercise', esc(x.k), esc(x.name.toUpperCase()), d.exercise === x.k)).join('')}</div>
      ${setPick(train.sets)}` : `<div class="sx-sec">Départ${d.start !== 'tous' ? '<i class="sx-d" aria-hidden="true"></i>' : ''}</div>${starts}
      <div class="sx-sec">Source${d.source !== 'toutes' ? '<i class="sx-d" aria-hidden="true"></i>' : ''}</div>${sources}`;
  return `<div class="sx-scrim" data-act="sf-close" data-layer></div>
    <div class="sx-sheet" role="dialog" aria-label="Filtres" data-layer><div class="sx-grip"></div>
      <div class="sx-hd"><span>FILTRES</span><button type="button" class="sx-x" data-act="sf-close" aria-label="Fermer">${ico('close')}</button></div>
      <div class="sx-sec">Période${d.period !== 'tout' ? '<i class="sx-d" aria-hidden="true"></i>' : ''}</div>${periodSeg}${range}
      ${picks}
      <div class="sx-btns"><button type="button" class="btn ghost" data-act="sf-draft-reset"${changed ? '' : ' disabled'}>RÉINITIALISER</button><button type="button" class="btn primary" data-act="sf-apply">APPLIQUER${n ? ` (${n})` : ''}</button></div></div>`;
}

// ------------------------------------------------------------------ (c) sélecteur de joueur
/** Joueurs proposés : profil principal d'abord, puis amis (lecture seule), puis joueurs du téléphone. */
export function pickerPlayers() {
  const list = statsPlayers();
  const me = profilePlayer();
  return { me: me && list.find(p => p.id === me.id) || null, friends: list.filter(p => p.friend && !(me && p.id === me.id)), locals: list.filter(p => !p.friend && !(me && p.id === me.id)) };
}
/** Joueur affiché : le dernier choisi s'il existe encore, sinon le profil principal, sinon le premier. */
export function pickedPlayer() {
  const list = statsPlayers();
  const p = list.find(x => x.id === ui.player);
  if (p) return p;
  const me = profilePlayer();
  return (me && list.find(x => x.id === me.id)) || list[0] || null;
}
/**
 * Joueur affiché à l'entraînement (lot D1) : le même choix, mais seuls le profil principal et les amis ont des stats d'entraînement
 * (une séance est toujours au nom du profil principal, lot A) ; un joueur du téléphone choisi dans Stats › Parties laisse la place au profil.
 */
export function pickedTrainPlayer() {
  const p = pickedPlayer();
  const me = profilePlayer();
  if (p && (p.friend || (me && p.id === me.id))) return p;
  const list = statsPlayers();
  return (me && list.find(x => x.id === me.id)) || list.find(x => x.friend) || p;
}
/** Choisit le joueur affiché (lien d'un profil, d'un classement…) ; sans effet si l'identifiant est inconnu. */
export function setPickedPlayer(id) { if (statsPlayers().some(p => p.id === id)) ui.player = id; }
/** Le bloc replié `key` est-il ouvert ? (pour les blocs dessinés hors de `detailFold`). */
export const isFoldOpen = key => ui.folds.has(key);
/** Ouvre le bloc replié `key` (avant un nouveau rendu). */
export function openFold(key) { ui.folds.add(key); }
/** Referme tous les blocs dont la clé commence par `prefix` (sommaire, tests : état de départ d'un écran). */
export function closeFolds(prefix) { for (const k of [...ui.folds]) if (k.startsWith(prefix)) ui.folds.delete(k); }
/** Bouton compact de la barre de titre : avatar et chevron (le profil principal porte son étoile dans la liste). À donner à `topBar` comme action. */
export function playerPicker({ train = false } = {}) {
  const p = train ? pickedTrainPlayer() : pickedPlayer();
  if (!p) return '';
  return `<button type="button" class="act sx-psel" data-act="sp-open" aria-label="Joueur affiché : ${esc(p.name)}. Changer"><span class="sx-avw">${avatarHtml(p, 30)}</span>${ico('down')}</button>`;
}
/** Liste des joueurs, ouverte par le bas (vide tant qu'elle n'est pas ouverte). */
export function playerSheet({ train = false } = {}) {
  if (!ui.picker) return '';
  const cur = train ? pickedTrainPlayer() : pickedPlayer();
  const { me, friends, locals: all } = pickerPlayers();
  const locals = train ? [] : all;
  const row = (p, extra = '') => `<button type="button" class="sx-prow" data-act="sp-pick" data-arg="${esc(p.id)}" aria-pressed="${!!cur && cur.id === p.id}">${avatarHtml(p, 34)}<span class="sx-nm">${esc(p.name)}</span>${extra}</button>`;
  const group = (title, list, extra) => (list.length ? `<div class="sx-sec">${title}</div>${list.map(p => row(p, extra)).join('')}` : '');
  return `<div class="sx-scrim" data-act="sp-close" data-layer></div>
    <div class="sx-sheet" role="dialog" aria-label="Choisir le joueur" data-layer><div class="sx-grip"></div>
      <div class="sx-hd"><span>JOUEUR</span><button type="button" class="sx-x" data-act="sp-close" aria-label="Fermer">${ico('close')}</button></div>
      ${me ? `<div class="sx-sec">Moi</div>${row(me, `<span class="sx-tag">${ico('starf')} PROFIL</span>`)}` : ''}
      ${group('Amis · lecture seule', friends, '<span class="sx-tag">AMI</span>')}
      ${group('Joueurs du téléphone', locals, '')}</div>`;
}

// ------------------------------------------------------------------ (d) bloc replié « détail »
/**
 * Bloc replié : titre et résumé d'une ligne toujours visibles, chevron ; le corps est dans la page (masqué) et s'ouvre ou se
 * ferme sans redessiner l'écran ; le résumé disparaît à l'ouverture (le corps donne les mêmes chiffres : un chiffre une seule fois). `key` : identifie le bloc (l'état ouvert / fermé est gardé d'un rendu à l'autre).
 */
export function detailFold(key, title, summary, body) {
  const open = ui.folds.has(key);
  return `<div class="sx-fold" data-fold="${esc(key)}"><button type="button" class="fold fs" data-act="sx-fold" data-arg="${esc(key)}" aria-expanded="${open}"><span><span class="ft">${esc(title)}</span>${summary ? `<span class="fsm"${open ? ' hidden' : ''}>${esc(summary)}</span>` : ''}</span>${ico(open ? 'up' : 'down')}</button>
    <div class="fold-body"${open ? '' : ' hidden'}>${body}</div></div>`;
}

// ------------------------------------------------------------------ actions
const draft = () => (ui.draft = ui.draft || { ...currentFilters() });
export const actions = {
  'sf-open'() { ui.path = here(); ui.open = true; ui.draft = { ...currentFilters() }; ui.range = rangeOn(ui.draft.period); refresh(); },
  'sf-close'() { ui.open = false; ui.draft = null; ui.range = false; refresh(); },
  'sf-reset'() { saveFilters(cleared(currentFilters(), hereMode())); refresh(); },
  'sf-draft-reset'() { ui.draft = cleared(draft(), hereMode()); ui.range = false; refresh(); },
  // Lot D2 : raccourci « parties par départ » de Parties solo : choisit le départ sans ouvrir la feuille.
  'ss-start'(k) { saveFilters({ ...currentFilters(), start: k === 'cricket' ? 'cricket' : k === 'tous' ? 'tous' : Number(k) }); refresh(); },
  'sf-exercise'(k) { draft().exercise = k || 'tous'; refresh(); },
  'sf-set'(id) { draft().set = id || 'tous'; refresh(); },
  'sf-period'(k) { draft().period = k; ui.range = false; refresh(); },
  'sf-range'() {
    const d = draft();
    if (!rangeOn(d.period)) {
      const now = Date.now();
      const b = dayBounds(isoDay(now - 30 * 86400000));
      d.period = { from: b.from, to: dayBounds(isoDay(now)).to };
    }
    ui.range = true;
    refresh();
  },
  'sf-start'(k) { draft().start = k === 'cricket' ? 'cricket' : k === 'tous' ? 'tous' : Number(k); refresh(); },
  'sf-source'(k) { draft().source = k; refresh(); },
  'sf-apply'() { saveFilters(draft()); ui.open = false; ui.draft = null; ui.range = false; refresh(); },
  'sp-open'() { ui.path = here(); ui.picker = true; refresh(); },
  'sp-close'() { ui.picker = false; refresh(); },
  'sp-pick'(id) { ui.player = id; ui.picker = false; refresh(); },
  // Ouvre ou ferme un bloc replié sans rien redessiner : seul le bloc touché change.
  'sx-fold'(key, el) {
    const open = !ui.folds.has(key);
    if (open) ui.folds.add(key); else ui.folds.delete(key);
    const wrap = el && el.closest('.sx-fold');
    if (!wrap) { refresh(); return; }
    el.setAttribute(el.classList.contains('ibtn') ? 'aria-pressed' : 'aria-expanded', String(open));
    const body = wrap.querySelector('.fold-body');
    if (body) body.hidden = !open;
    const fsm = el.querySelector('.fsm');
    if (fsm) fsm.hidden = open;
    const old = el.querySelector('svg:last-child');
    if (old && !el.classList.contains('ibtn')) old.outerHTML = ico(open ? 'up' : 'down');
  },
};
/** Champs date de la plage : un jour entier chacun (début 00:00, fin 23:59). */
export const inputs = {
  'sf-from'(v) { const b = dayBounds(v); const d = draft(); if (b) { const to = rangeOn(d.period) ? d.period.to : b.to; d.period = { from: b.from, to: Math.max(to, b.to) }; } refresh(); },
  'sf-to'(v) { const b = dayBounds(v); const d = draft(); if (b) { const from = rangeOn(d.period) ? d.period.from : b.from; d.period = { from: Math.min(from, b.from), to: b.to }; } refresh(); },
};
