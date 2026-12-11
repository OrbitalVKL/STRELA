// Strela — Stats › Entraînement (refonte des stats, lot D1, 0.29.0 ; maquettes 05 et 05a de docs/maquettes-refonte-stats/) :
//   #/stats/entrainement              l'entrée : deux cartes, EXERCICES et PARTIES SOLO, avec la dernière séance et deux chiffres
//   #/stats/entrainement/exercices    Stats › Entraînement › Exercices : dernière séance, chiffres clés (dernière séance contre habitude),
//                                      courbe, détails repliés (tendances, dernier et meilleur, jeux de fléchettes, niveau, badges, cartes)
//   #/stats/entrainement/parties      Parties solo (X01 et Cricket en solo, lot D2) : dernière séance, chiffres clés contre habitude, courbe,
//                                      blocs repliés (évolution, triples et doubles, départs, carte de chaleur, jeux de cible, badges)
//   #/stats/entrainement/<joueur>     lien vers un joueur : le choisit, puis ouvre l'entrée
// Calculs dans src/engine/statsentrainement.js ; filtres (période, exercice, jeu de fléchettes) et sélecteur de joueur dans
// src/ui/statsui.js, comme Stats › Parties. Joueur : le profil principal, ou un ami en lecture seule. Séances mises de côté exclues.
// Un chiffre n'apparaît qu'une fois par écran : le résumé d'un bloc replié disparaît quand il est ouvert (detailFold).
import { allTrainings, allGames, anySetById, setsOfPlayer, saveSetting, playerById } from '../store.js';
import { esc, ico, topBar, plural } from '../dom.js';
import { statsBack, refresh, go } from '../nav.js';
import { EXERCISES, levelOf, LEVELS, goalOf } from '../../engine/training.js';
import { FUN_KEYS } from '../../engine/fun.js';
import { gameState } from '../../engine/stats.js';
import { applyFilters } from '../../engine/statsfilter.js';
import { soloFilters, soloPool, soloKeyFigures, soloRows, soloCurve, soloStarts, soloMetricCurve, soloMetricKeys } from '../../engine/statssolo.js';
import { x01PeriodHtml } from '../evolution.js';
import { label, defOf } from '../../engine/glossary.js';
import { timeAxis, labelIndexes } from '../../engine/trends.js';
import {
  EXERCISE_KEYS, trainFilters, exerciseSessions, soloSessions, dayGroups, aimOf, exerciseFigures, dayCurve, lastSessionRows, exerciseTable, exerciseTrends,
  bySetRows, exerciseFlags, soloFigures, sessionCurve, precisionTrends, goalsHeld, dartsOfSet,
} from '../../engine/statsentrainement.js';
import { LAST_LABEL, sensHtml, sensKeyHtml, pillHtml, pillText, deltaUnit, PILL_HELP } from '../deltapill.js';
import { statsFilterBar, filtersSheet, playerPicker, playerSheet, detailFold, pickedTrainPlayer, currentFilters, setPickedPlayer } from '../statsui.js';
import { dm, hhmm, fullDay, ago, sign, infoToggle } from './statsparties.js';
import { heatBoard, goalText, levelCard } from './training.js';
import { heatLegend } from '../heat.js';
import { trainBadgesGrid, honoursOf } from '../trainhonours.js';
import { sessionBannerHtml } from '../session-banner.js';
import { dayWord } from './statsentry.js';
import { exportBlock } from '../trainexport.js';
import { refHref } from './infos.js';
import { soloRecords, bySetGameRows } from '../../engine/statssolo.js';

// ------------------------------------------------------------------ état de l'écran
const se = { lastOpen: true, more: false, metric: null };
// Lot D (revue) : le choix X01 | CRICKET de Parties solo est le sien (`so.kind`), jamais le départ « cricket » partagé avec Stats › Parties.
/** Sommaire de maquette et tests : état préparé. */
export function presetStatsEntrainement({ lastOpen = true, more = false, metric = null } = {}) { se.lastOpen = lastOpen; se.more = more; se.metric = metric; }

// ------------------------------------------------------------------ formats
const dec1 = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
const dec2 = v => (v === null || v === undefined || !Number.isFinite(v) ? '—' : (Math.round(v * 100) / 100).toFixed(2).replace('.', ','));
const cm = mm => dec1(mm / 10);
const num = x => { const r = Math.round(x * 10) / 10; return Number.isInteger(r) ? String(r) : String(r).replace('.', ','); };
const known = v => v !== null && v !== undefined && Number.isFinite(v);
/** Valeur écrite d'un chiffre selon son format ('cm' : la valeur est en mm). */
const FMT = {
  cm: v => (known(v) ? `${cm(v)} cm` : '—'),
  pct: v => (known(v) ? `${Math.round(v * 100)} %` : '—'),
  int: v => (known(v) ? String(Math.round(v)) : '—'),
  avg: dec1,
  mpr: dec2,
  pts: v => (known(v) ? `${Math.round(v)} pts` : '—'),
};
/** Écart à l'habitude, dans l'unité du chiffre (« 0,3 cm », « 2 pts », « 6 fl. »). */
function deltaNum(fmt, d, lab = '') {
  const a = Math.abs(d);
  if (fmt === 'cm') return `${cm(a)} cm`;
  if (fmt === 'pct') return `${num(a * 100)} pt${a * 100 >= 2 ? 's' : ''}`;
  if (fmt === 'mpr') return dec2(a);
  if (fmt === 'pts') return `${Math.round(a)} pts`;
  if (fmt === 'int') return `${Math.round(a)}${lab === 'Fléchettes' ? ' fl.' : ''}`;
  return dec1(a);
}
/** « ▲ +2 pts · mieux » / « ▼ −0,3 cm · mieux » (la flèche suit la valeur, le mot dit si c'est mieux). */
function senseText(f, lab = '') {
  if (f.sense === 'egal') return 'égale à l\'habitude';
  return `${f.delta > 0 ? '▲' : '▼'} ${sign(f.delta, deltaNum(f.fmt, f.delta, lab))} · ${f.sense === 'mieux' ? 'mieux' : 'moins bien'}`;
}

/** Écart d'une tuile sans unité (cm : delta en mm ; pct : en points ; `dfmt` prime sur `fmt` quand il existe). */
function tileDeltaNum(f) {
  const fmt = f.dfmt || f.fmt, a = Math.abs(f.delta);
  if (fmt === 'cm') return cm(a);
  if (fmt === 'pct') return num(a * 100);
  if (fmt === 'mpr') return dec2(a);
  if (fmt === 'int') return String(Math.round(a));
  return num(a);
}
/** Pastille de la dernière séance : verte (mieux), rouge (moins bien) ou neutre (égale). */
function tilePill(f) {
  if (f.sense === 'egal') return LAST_LABEL + pillHtml({ eq: true });
  return LAST_LABEL + pillHtml({ delta: f.delta, better: f.sense === 'mieux', text: pillText(f.delta, tileDeltaNum(f), deltaUnit(f.term, f.dfmt === 'pts1' || f.dfmt === 'avg' ? '' : (f.dfmt || f.fmt))) });
}
/** Ligne « dernière séance » d'une tuile : pastille quand le chiffre a un sens, valeur seule sinon. */
function lastBlock(f, fmtOf) {
  if (f.sense === null) return `<span class="ktr">dernière séance ${fmtOf(f.last)}</span>`;
  return tilePill(f);
}

// ------------------------------------------------------------------ contexte : joueur, filtres, séances
/** Un jeu de fléchettes mémorisé par un autre joueur (ou ailleurs) que le joueur affiché n'a pas : on retombe sur TOUS, sans toucher au réglage (0.23.4). */
const knownSet = (f, pid) => (f.set !== 'tous' && !setsOfPlayer(pid).some(x => x.id === f.set) ? { ...f, set: 'tous' } : f);
function context() {
  const p = pickedTrainPlayer();
  if (!p) return null;
  const f = knownSet(trainFilters(currentFilters()), p.id);
  const all = allTrainings();
  const setId = f.set === 'tous' ? null : f.set;
  const mine = all.filter(r => r.player === p.id);
  const sessions = exerciseSessions(all, p.id, f);
  return { p, pid: p.id, f, all, setId, sessions, habitSessions: exerciseSessions(all, p.id, f, { period: false }), mineAny: exerciseSessions(all, p.id, {}, { period: false }).length > 0 || mine.length > 0 };
}
const setName = id => (id ? (anySetById(id) || { name: 'Jeu inconnu' }).name : 'Sans jeu noté');
/** Données de la ligne d'état et de la feuille FILTRES de l'entraînement. */
function trainFilterInfo(c) {
  const exercises = EXERCISE_KEYS.filter(k => k === c.f.exercise || c.all.some(r => r.player === c.pid && !r.excluded && r.exercise === k)).map(k => ({ k, name: EXERCISES[k].name }));
  const sets = setsOfPlayer(c.pid).map(x => ({ id: x.id, name: x.name }));
  return { exercises, sets, exercise: c.f.exercise === 'tous' ? 'tous les exercices' : EXERCISES[c.f.exercise].name, set: c.f.set === 'tous' ? 'tous les jeux' : setName(c.f.set) };
}
function head(c, title) {
  const info = trainFilterInfo(c);
  return {
    top: topBar(title, statsBack(), playerPicker({ train: true })),
    bar: statsFilterBar({ train: info }),
    sheets: `${filtersSheet({ train: info })}${playerSheet({ train: true })}`,
    note: c.p.friend ? `<p class="note spx-ro">${ico('players')} Ami · lecture seule : ses séances, tes filtres.</p>` : '',
  };
}
const noPlayer = title => `<div class="screen">${topBar(title, statsBack())}<div class="empty"><div class="big">AUCUN JOUEUR</div><a class="btn primary" href="#/joueur/nouveau">CRÉER UN JOUEUR</a></div></div>`;

// ------------------------------------------------------------------ entrée #/stats/entrainement
const minutes = list => Math.round(list.reduce((a, r) => a + (r.endedAt > r.startedAt ? r.endedAt - r.startedAt : 0), 0) / 60000);
const hm = min => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`);
/** Dernière séance d'exercices : « Hier · Triple 20, tour des doubles… » et « 3 exercices · 22 min ». */
function exercisesLast(c) {
  const g = dayGroups(c.sessions)[0];
  if (!g) return null;
  const names = [...new Set(g.sessions.map(r => (EXERCISES[r.exercise] || EXERCISES.libre).name))];
  const shown = names.length <= 2 ? names.join(' et ') : `${names.slice(0, 2).join(', ')} et ${names.length - 2} autre${names.length - 2 > 1 ? 's' : ''}`;
  const min = minutes(g.sessions);
  return { line: `${dayWord(g.at)} · ${shown}`, sub: `${plural(g.sessions.length, 'exercice', 'exercices')}${min ? ` · ${hm(min)}` : ''}` };
}
/** Dernière séance de parties solo : « Hier · 3 parties de 301 en solo » et « 1 h 05 ». */
function soloLast(solo) {
  const g = dayGroups(solo)[0];
  if (!g) return null;
  const kinds = [...new Set(g.sessions.map(r => (r.exercise === 'cricket' ? 'Cricket' : String((r.game && r.game.startScore) || 501))))];
  const n = g.sessions.length;
  const what = kinds.length === 1 ? `${plural(n, 'partie', 'parties')} de ${kinds[0]}` : `${plural(n, 'partie', 'parties')} · ${kinds.join(', ')}`;
  const min = minutes(g.sessions);
  return { line: `${dayWord(g.at)} · ${what} en solo`, sub: min ? hm(min) : '' };
}
const kp = (lab, value) => `<div><small>${esc(lab)}</small><b>${value}</b></div>`;
function entryCard(kind, href, icon, title, sub, sum, empty, figs) {
  return `<a class="sx-entry ${kind}" href="${href}" data-entry="${kind}">${ico(icon)}<div><b>${title}</b><span class="n">${sub}</span></div>${ico('chev')}
    <div class="last"><small>Dernière séance</small>${sum ? `${esc(sum.line)}${sum.sub ? `<br><span class="dim">${esc(sum.sub)}</span>` : ''}` : `<span class="dim">${empty}</span>`}</div>
    ${figs ? `<div class="sxe-kp">${figs}</div>` : ''}</a>`;
}

/** #/stats/entrainement : l'entrée (deux cartes). */
export function statsEntrainementScreen() {
  const c = context();
  if (!c) return noPlayer('Entraînement');
  const h = head(c, 'Entraînement');
  const aim = aimOf(c.sessions, c.setId);
  const solo = soloSessions(c.all, c.pid, c.f);
  const sf = soloFigures(solo, c.setId);
  const exFigs = aim.n ? `${kp(label('precision'), aim.prec === null ? '—' : `${cm(aim.prec)}<small> cm</small>`)}${kp(label('hitRate'), aim.rate === null ? '—' : `${Math.round(aim.rate * 100)}<small> %</small>`)}` : '';
  const soloFigs = sf.n01 ? `${kp(label('average'), dec1(sf.x01))}${sf.nCk ? kp(label('mpr'), dec2(sf.cricket)) : kp(label('sessions'), String(dayGroups(solo).length))}`
    : sf.nCk ? `${kp(label('mpr'), dec2(sf.cricket))}${kp(label('sessions'), String(dayGroups(solo).length))}` : '';
  const cards = `${entryCard('ex', '#/stats/entrainement/exercices', 'sniper', 'EXERCICES', 'Secteurs, horloge, groupement… gestuelle', exercisesLast(c), 'Aucun exercice avec ces filtres', exFigs)}
    ${entryCard('solo', '#/stats/entrainement/parties', 'target', 'PARTIES SOLO', 'X01 et Cricket joués comme face à de vrais joueurs', soloLast(solo), 'Aucune partie solo avec ces filtres', soloFigs)}`;
  return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="entrainement">${h.top}
    <div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${h.bar}${h.note}<div class="sx-cards sxe-cards">${cards}</div></div>${h.sheets}</div>`;
}

// ------------------------------------------------------------------ Exercices : étage 1, séances
/** Tableau « EXERCICE · RÉSULTAT CLÉ · OBJECTIF » d'une séance : une ligne par exercice, chacune ouvre sa séance. */
function sessionTable(rows) {
  const lines = rows.map(x => {
    const r = x.r;
    const res = x.sv ? `<b>${FMT_SV(x.sv)}</b> <small>${esc(x.sv.label.toLowerCase())}</small>` : `<b>—</b>${r.stopped ? ' <small>arrêtée</small>' : ''}`;
    const met = x.met === true ? '<span class="o ok">✓ tenu</span>' : x.met === false ? '<span class="o ko">✕ non tenu</span>' : '<span class="o">—</span>';
    return `<a class="sxe-r" href="#/entrainement/seance/${esc(r.id)}" aria-label="Ouvrir la séance : ${esc(x.name)}"><span class="e">${esc(x.name)}</span><span class="v">${res}</span>${met}</a>`;
  }).join('');
  return `<div class="sxe-tbl"><div class="sxe-hd" aria-hidden="true"><span>EXERCICE</span><span>RÉSULTAT CLÉ</span><span>OBJECTIF</span></div>${lines}</div>`;
}
/** Résultat clé d'une séance : sessionValue → texte (pourcentage, nombre, moyenne, MPR). */
const FMT_SV = sv => (sv.fmt === 'pct' ? FMT.pct(sv.v) : sv.fmt === 'avg' ? dec1(sv.v) : sv.fmt === 'mpr' ? dec2(sv.v) : String(Math.round(sv.v)));
function sessionMeta(g, day = true) {
  const range = g.end > g.at ? `${hhmm(g.at)} → ${hhmm(g.end)}` : hhmm(g.at);
  return `<div class="meta"><span>${day ? `<b>${fullDay(g.at)}</b> ` : '<b>'}${range}${day ? '' : '</b>'}</span><span>${plural(g.sessions.length, 'exercice', 'exercices')}</span></div>`;
}
function lastCard(g, level) {
  const open = se.lastOpen;
  return `<section class="card2 spx-last${open ? '' : ' closed'}" data-block="derniere"><h2><span>Dernière séance <span class="sub">· ${ago(g.at)}</span></span>
      <button type="button" class="spx-tg" data-act="se-last" aria-expanded="${open}" aria-label="${open ? 'Replier' : 'Déplier'} la dernière séance">${ico(open ? 'up' : 'down')}</button></h2>
    ${open ? `${sessionMeta(g)}${sessionTable(lastSessionRows(g, level.level))}<p class="note spx-leg">Objectif : celui de ton niveau (${esc(LEVELS[level.level].toLowerCase())}).</p>` : ''}</section>`;
}
/** Séances précédentes : par jour, les 5 derniers jours d'abord, puis VOIR PLUS. */
function previous(groups, level) {
  if (!groups.length) return '';
  const shown = se.more ? groups : groups.slice(0, 5);
  const one = g => detailFold(`se-j-${g.key}`, fullDay(g.at), plural(g.sessions.length, 'exercice', 'exercices'), `${sessionMeta(g, false)}${sessionTable(lastSessionRows(g, level.level))}`);
  const more = groups.length > shown.length ? `<button type="button" class="btn ghost spx-more" data-act="se-more">VOIR PLUS (${groups.length - shown.length})</button>` : '';
  return detailFold('se-prev', `Séances précédentes · ${groups.length}`, '', `${shown.map(one).join('')}${more}`);
}

// ------------------------------------------------------------------ étage 2 : chiffres clés
/** Fiche d'un chiffre ouverte depuis une tuile : porte sur les filtres de l'écran d'origine (`via` : 'exercices' ou 'solo'). */
const ficheHref = (pid, key, via) => `#/indicateur/e/${encodeURIComponent(pid)}/${key}/${via}`;
function tile(f, pid) {
  const lab = label(f.term);
  const val = f.value === null || f.value === undefined ? '—' : f.fmt === 'cm' ? `${cm(f.value)}<small> cm</small>` : f.fmt === 'pct' ? `${Math.round(f.value * 100)}<small> %</small>` : String(Math.round(f.value));
  let lastLine = '';
  if (f.k === 'sessions') lastLine = f.last ? `<span class="ktr">dernière séance · ${plural(f.last, 'exercice', 'exercices')}</span>` : '';
  else if (known(f.last)) lastLine = lastBlock(f, FMT[f.fmt]);
  const hab = f.k === 'sessions' ? '' : `<span class="kd">${f.habit === null ? 'pas encore d\'habitude' : `habitude ${FMT[f.fmt](f.habit)}`}</span>`;
  const inner = `<small class="kl"><span>${esc(lab)}</span>${sensHtml(f.dir)}</small><b>${val}</b>${lastLine}${hab}`;
  return f.k === 'sessions'
    ? `<div class="ktile" data-k="${f.k}">${inner}</div>`
    : `<a class="ktile" href="${ficheHref(pid, f.k, 'exercices')}" data-k="${f.k}">${inner}<span class="ksrc">${ico('chev')}</span></a>`;
}

// ------------------------------------------------------------------ étage 3 : courbe
function curveSvg(points, fmt, { title = 'Précision par séance', note = 'Une séance = un point · rouge = la dernière · un appui ouvre sa première séance du jour · plus bas = mieux' } = {}) {
  const pts = points.slice(-7);
  if (pts.length < 2) return '<p class="note spx-leg">Il faut au moins deux séances avec ce chiffre pour tracer la courbe.</p>';
  const W = 326, H = 200, L = 20, R = 20, top = 40, bot = 160;
  const vals = pts.map(p => p.v);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
  const x = i => L + (i * (W - L - R)) / (pts.length - 1);
  const y = v => bot - ((v - lo) / (hi - lo)) * (bot - top);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const dots = pts.map((p, i) => {
    const last = i === pts.length - 1;
    return `<rect x="${(x(i) - (last ? 6.5 : 5.5)).toFixed(1)}" y="${(y(p.v) - (last ? 6.5 : 5.5)).toFixed(1)}" width="${last ? 13 : 11}" height="${last ? 13 : 11}" class="${last ? 'spx-pl' : 'spx-p'}"/>
      <text x="${x(i).toFixed(1)}" y="${(y(p.v) - 12).toFixed(1)}" text-anchor="middle" class="spx-v">${fmt === 'cm' ? cm(p.v) : FMT[fmt](p.v)}</text>
      <text x="${x(i).toFixed(1)}" y="190" text-anchor="middle" class="spx-d">${dm(p.at)}</text>`;
  }).join('');
  const hits = pts.map((p, i) => `<a class="spx-hit" style="left:calc(${((x(i) / W) * 100).toFixed(2)}% - 22px)" href="#/entrainement/seance/${esc(p.id)}" aria-label="Ouvrir la séance du ${dm(p.at)} : ${FMT[fmt](p.v)}"></a>`).join('');
  return `<div class="spx-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><line class="spx-ax" x1="8" x2="318" y1="${bot + 8}" y2="${bot + 8}"/>
      <polyline class="spx-ln" points="${line}"/>${dots}</svg>${hits}</div>
    <p class="note spx-leg">${esc(note)}</p>`;
}

/** Courbe d'un chiffre (zoom par défilement, abscisses proportionnelles au temps réel, valeur écrite au-dessus de chaque point). */
function chart(pts, fmtFn, pct, key) {
  if (pts.length < 2) return '<p class="note">Il faut au moins deux séances avec ce chiffre pour tracer la courbe.</p>';
  const H = 190, T = 22, B = 20;
  const ax = timeAxis(pts.map(p => p.at), { left: 26, width: Math.max(250, (pts.length - 1) * 40), gap: 36 });
  const W = Math.max(300, ax.width + 52);
  const xs = ax.xs;
  const vals = pts.map(p => (pct ? p.v * 100 : p.v));
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (pct) { lo = 0; hi = 100; } else { const pad = Math.max(1, (hi - lo) * 0.15); lo = Math.max(0, lo - pad); hi += pad; }
  const y = v => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const line = vals.map((v, i) => `${xs[i].toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const show = new Set(labelIndexes(xs, 66));
  const dots = pts.map((p, i) => `<a href="#/entrainement/seance/${esc(p.id)}" aria-label="Ouvrir la séance du ${dm(p.at)}"><rect class="pt" x="${(xs[i] - 3.5).toFixed(1)}" y="${(y(vals[i]) - 3.5).toFixed(1)}" width="7" height="7"/></a>
    <text class="pv" x="${xs[i].toFixed(1)}" y="${(y(vals[i]) - 8).toFixed(1)}" text-anchor="middle">${fmtFn(p.v)}</text>
    ${show.has(i) ? `<text x="${xs[i].toFixed(1)}" y="${H - 4}" text-anchor="middle">${dm(p.at)}</text><line class="tick" x1="${xs[i].toFixed(1)}" x2="${xs[i].toFixed(1)}" y1="${H - B + 2}" y2="${H - B + 6}"/>` : ''}`).join('');
  return `<div class="chartbox"><div class="chscroll" data-hscroll="${esc(key)}"><svg class="chart2" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Courbe de progression">
      <line class="mean" x1="0" x2="${W}" y1="${y(mean).toFixed(1)}" y2="${y(mean).toFixed(1)}"/><polyline class="ln" points="${line}"/>${dots}</svg></div></div>
    <div class="chlegend"><span><i class="lg-ln"></i> ${plural(pts.length, 'point', 'points')}, placés selon leur date</span><span><i class="lg-mean"></i> moyenne ${pct ? `${Math.round(mean)} %` : fmtFn(mean)}</span></div>`;
}

// ------------------------------------------------------------------ blocs repliés « DÉTAILS »
const kpi = (key, lab, value, cls = '') => `<div class="kpi ${cls}" data-k="${key}"><small>${lab}</small><b>${value}</b></div>`;
const trd = t => {
  if (!t || t.arrow === null) return '<span class="trd na">—</span>';
  if (t.arrow === 'flat') return '<span class="trd flat">→ <small>stable</small></span>';
  return `<span class="trd ${t.better ? 'good' : 'bad'}">${t.arrow === 'up' ? '↗' : '↘'} <small>${t.better ? 'mieux' : 'moins bien'}</small></span>`;
};

function trendsBlock(c) {
  const rows = exerciseTrends(c.sessions, c.all, c.pid);
  const prec = precisionTrends(c.sessions, c.setId);
  if (!rows.length && !prec.length) return '';
  const better = rows.filter(r => r.sense === 'mieux').length, worse = rows.filter(r => r.sense === 'moins').length;
  const sum = `${plural(rows.length, 'exercice', 'exercices')} · ${better} mieux · ${worse} moins bien`;
  const line = r => `<li><span class="nm">${esc(r.name)}</span>${r.sense === null
    ? '<span class="tr"><small>pas encore d\'habitude</small></span>'
    : `<span class="tr ${r.sense === 'mieux' ? 'up' : r.sense === 'moins' ? 'down' : 'eq'}"><b>${senseText(r, r.label)}</b><small>habitude ${FMT[r.fmt](r.habit)}</small></span>`}</li>`;
  const cell = t => (t.mean === null ? '<td>—</td>' : `<td><b>${cm(t.mean)}</b> ${trd(t)}</td>`);
  const body = `${rows.length ? `<ul class="sxe-trl">${rows.map(line).join('')}</ul><p class="note">La dernière séance de chaque exercice comparée à l'habitude : ${esc(defOf('habit'))}</p>` : ''}
    ${prec.length ? `<div class="sec"><span>${esc(label('precision'))} et ${esc(label('spread').toLowerCase())} · 10 dernières séances</span></div><table class="sectab trtab trends"><thead><tr><th>Exercice</th><th>${esc(label('precision'))} (cm)</th><th>${esc(label('spread'))} (cm)</th></tr></thead><tbody>
      ${prec.map(r => `<tr${r.key ? '' : ' class="all"'}><th class="ell">${esc(r.name)} <small>${r.n}</small></th>${cell(r.prec)}${cell(r.spread)}</tr>`).join('')}</tbody></table>
      <p class="note">Moyenne des dix dernières séances de la période, et une flèche quand la progression dépasse 5 % (il en faut quatre). Plus bas = mieux : une flèche vers le bas est un progrès.</p>` : ''}`;
  return detailFold('se-tend', 'Tendances par exercice', sum, body);
}
function bestBlock(c, level) {
  const rows = exerciseTable(c.sessions);
  if (!rows.length) return '';
  const fmtSv = (sv, fmt) => (sv ? FMT_SV({ ...sv, fmt: sv.fmt || fmt }) : '—');
  const body = `<table class="sectab trtab"><thead><tr><th>Exercice</th><th>Faits</th><th>Dernière</th><th>Meilleure</th></tr></thead><tbody>
    ${rows.map(r => { const g = goalOf(r.key, level.level); return `<tr><th class="ell"><a href="${ficheHref(c.pid, `ex-${r.key}`, 'exercices')}">${esc(r.name)}</a>${g ? `<small class="goal">obj. ${esc(goalText(r.key, level.level))}</small>` : ''}</th><td>${r.count}</td><td>${fmtSv(r.last)}</td><td>${r.bestId ? `<a href="${esc(refHref({ kind: 'training', id: r.bestId }))}">${fmtSv(r.best)}<small class="goal">${dm(r.bestAt)}</small></a>` : fmtSv(r.best)}</td></tr>`; }).join('')}</tbody></table>
    <p class="note">Résultat clé de chaque exercice (le chiffre qui sert à son objectif) ; objectif de ton niveau sous le nom. La meilleure ouvre la séance où elle a été faite, avec sa date ; le nom de l'exercice ouvre sa fiche (les cinq meilleures, les cinq dernières).</p>`;
  return detailFold('se-best', 'Dernier et meilleur', 'par exercice, avec objectif', body);
}
function setsBlock(c) {
  const rows = bySetRows(c.sessions, c.setId);
  if (rows.length < 2) return ''; // un seul jeu : ses chiffres sont déjà dans les tuiles
  const body = `<table class="sectab trtab"><thead><tr><th>Jeu</th><th>Exercices</th><th>${esc(label('precision'))}</th><th>Cible</th><th>${esc(label('spread'))}</th></tr></thead><tbody>
    ${rows.map(x => `<tr><th class="ell">${esc(setName(x.k))}</th><td>${x.n}</td><td>${x.prec === null ? '—' : cm(x.prec)}</td><td>${x.rate === null ? '—' : `${Math.round(x.rate * 100)} %`}</td><td>${x.spread === null ? '—' : cm(x.spread)}</td></tr>`).join('')}</tbody></table>
    <p class="note">Pour comparer tes jeux de fléchettes : exercices faits, précision et groupement en cm, part dans la cible. Une séance où le jeu a changé compte pour chacun, avec ses seules fléchettes.</p>`;
  return detailFold('se-sets', 'Par jeu de fléchettes', rows.map(x => setName(x.k)).join(' · '), body);
}
function levelBlock(c, level) {
  const held = goalsHeld(c.sessions, level.level);
  const body = `${levelCard(c.pid)}<p class="note">Objectif tenu sur ${plural(held.held, 'exercice', 'exercices')} sur ${held.of} (exercices avec un objectif, période affichée). Les objectifs sont ceux d'un joueur amateur de ton niveau.</p>`;
  return detailFold('se-niveau', 'Niveau et séances tenues', `${LEVELS[level.level].toLowerCase()} · objectif tenu ${held.held} fois`, body);
}
function badgesBlock(c) {
  const h = honoursOf(c.pid);
  if (!h.sessions) return '';
  const got = h.badges.filter(b => b.tier).length;
  const feats = h.feats.length;
  const body = `${trainBadgesGrid(c.pid)}`;
  return detailFold('se-badges', 'Badges et petits défis', `${got} badge${got > 1 ? 's' : ''} · ${plural(feats, 'petit défi réussi', 'petits défis réussis')}`, body);
}
function impactsBlock(c) {
  const x = exerciseFlags(c.sessions, c.setId);
  if (!x.darts) return '';
  const body = `<div class="kpis">${kpi('darts', label('darts'), String(x.darts))}${kpi('offRate', label('offRate'), x.offRate === null ? '—' : `${Math.round(x.offRate * 100)} %<small> · ${x.off} fl.</small>`)}
      ${kpi('rings', label('rings'), x.si + x.se ? `${x.si}<small> / ${x.se}</small>` : '—')}${kpi('bulls', `${label('bulls')} (25 · 50)`, String(x.bulls))}</div>
    ${x.approx || x.noPos ? `<p class="note approx">≈ ${x.approx ? `${plural(x.approx, 'fléchette saisie', 'fléchettes saisies')} au pavé, placée${x.approx > 1 ? 's' : ''} au centre de leur case : précision et groupement approchés.` : ''}${x.noPos ? ` ${plural(x.noPos, 'hors cible', 'hors cible')} au pavé, compté${x.noPos > 1 ? 's' : ''} sans distance.` : ''}</p>` : ''}
    <p class="note">Triples, doubles et carte de chaleur : sur un exercice la cible est imposée, ces chiffres sont dans les parties solo.</p>`;
  return detailFold('se-impacts', 'Impacts', `${x.off} hors cible · ${x.bulls} au centre`, body);
}
/** Courbe d'un chiffre séance par séance : précision, groupement, dans la cible, hors cible, et le résultat de l'exercice filtré. */
function curveBlock(c) {
  // La courbe de la précision est déjà dessinée sous les chiffres clés (7 dernières séances) : ici seulement quand elle a plus de points à montrer.
  const longPrec = dayCurve(c.sessions, 'prec', c.setId).length > 7;
  const keys = [...(longPrec ? ['prec'] : []), 'spread', ...(c.f.exercise === 'tous' ? [] : ['exercise']), 'rate', 'off'];
  const mk = keys.includes(se.metric) ? se.metric : keys[0];
  const cur = sessionCurve(c.sessions, mk, c.setId);
  const names = { prec: `${label('precision')} (cm)`, spread: `${label('spread')} (cm)`, rate: label('hitRate'), off: label('offRate'), exercise: sessionCurve(c.sessions, 'exercise', c.setId).label || 'Résultat' };
  const fmtFn = cur.fmt === 'cm' ? v => cm(v) : v => FMT[cur.fmt](v).replace(/ %$/, ' %');
  const info = { prec: defOf('precision'), spread: defOf('spread'), rate: defOf('hitRate'), off: defOf('offRate'), exercise: 'Le résultat de l\'exercice : dans la cible, fléchettes pour boucler l\'horloge, moyenne par volée, part près du centre ou score du jeu de cible.' }[mk];
  const body = `<div class="chips2">${keys.map(k => `<button type="button" class="chip2" data-act="se-metric" data-arg="${k}" aria-pressed="${k === mk}">${esc(names[k])}</button>`).join('')}</div>
    ${chart(cur.points, fmtFn, cur.fmt === 'pct', `se:${c.pid}:${mk}`)}<p class="note">${esc(info)} Chaque point est une séance d'exercice, dans l'ordre ; la valeur est écrite au-dessus.</p>`;
  return detailFold('se-courbe', 'Courbe d\'un chiffre', 'tous les chiffres, séance par séance', body);
}
function allSessionsBlock(c) {
  const n = c.all.filter(r => r.player === c.pid && r.darts && r.darts.length).length;
  if (!n) return '';
  return detailFold('se-toutes', 'Toutes les séances', `${plural(n, 'exercice ou partie', 'exercices et parties')} enregistré${n > 1 ? 's' : ''}`, `<p class="note">Tout ce qui est enregistré (exercices et parties solo), les mises de côté comprises : ouvrir une séance, la mettre de côté, la supprimer. La liste s'ouvre sur ${esc(c.p.name)}.</p>
    <a class="btn ghost" href="#/seances/${encodeURIComponent(c.pid)}">${ico('history')} TOUTES LES SÉANCES</a>`);
}

// ------------------------------------------------------------------ l'écran Exercices
function emptyState(c, any) {
  if (!any) {
    return `<div class="empty"><div class="big">AUCUN EXERCICE</div><p><span class="nm">${esc(c.p.name)}</span> n'a pas encore fait d'exercice.</p>
      ${c.p.friend ? '' : '<a class="btn primary" href="#/entrainement">S\'ENTRAÎNER</a>'}</div>`;
  }
  return `<div class="empty" data-empty="filtres"><div class="big">AUCUN EXERCICE</div><p>Aucun exercice de <span class="nm">${esc(c.p.name)}</span> avec ces filtres.</p>
    <button type="button" class="btn primary" data-act="sf-reset">RÉINITIALISER LES FILTRES</button></div>`;
}

/** #/stats/entrainement/exercices : Stats › Entraînement › Exercices du joueur choisi. */
export function statsExercicesScreen() {
  const c = context();
  if (!c) return noPlayer('Exercices');
  const h = head(c, 'Exercices');
  const anyEver = exerciseSessions(c.all, c.pid, {}, { period: false }).length > 0;
  if (!c.sessions.length) {
    return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="exercices">${h.top}<div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${h.bar}${h.note}${emptyState(c, anyEver)}<div class="spx-details">${allSessionsBlock(c)}${exportBlock(c, 'exercices')}</div></div>${h.sheets}</div>`;
  }
  const level = levelOf(c.all, c.pid);
  const groups = dayGroups(c.sessions);
  const figs = exerciseFigures({ sessions: c.sessions, habitSessions: c.habitSessions, setId: c.setId });
  const keyInfo = infoToggle('se-i-cles', 'La grande valeur porte sur les séances des filtres de l\'écran. Dessous : l\'écart de la dernière séance à ton habitude, puis l\'habitude elle-même. ' + PILL_HELP + ' Précision et groupement : plus bas = mieux. Un appui ouvre la fiche du chiffre.', { title: 'Chiffres clés' });
  const habInfo = infoToggle('se-i-habitude', esc(defOf('habit')), { row: true, title: 'Habitude : c\'est quoi ?' });
  const curveInfo = infoToggle('se-i-courbe', 'Chaque point est une séance (les exercices d\'une même journée) : la précision, écart moyen à la cible en cm. Les 7 dernières séances des filtres ; le point rouge est la plus récente. Plus bas = mieux. Un appui ouvre la première séance du jour.', { title: 'Courbe' });
  const details = [trendsBlock(c), bestBlock(c, level), setsBlock(c), levelBlock(c, level), badgesBlock(c), impactsBlock(c), curveBlock(c), allSessionsBlock(c), exportBlock(c, 'exercices')].join('');
  return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="exercices">${h.top}
    <div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${h.bar}${h.note}
      ${lastCard(groups[0], level)}${previous(groups.slice(1), level)}
      ${keyInfo.wrap(`<div class="sec"><span>Chiffres clés</span>${keyInfo.btn}</div>`)}${sensKeyHtml(figs)}
      <div class="kgrid spx-grid">${figs.map(f => tile(f, c.pid)).join('')}</div>
      ${habInfo.wrap(habInfo.btn)}
      <div class="sec"><span>Courbe</span></div>
      <section class="card2 spx-curve" data-block="courbe"><div class="sx-fold" data-fold="se-i-courbe"><h2><span>${esc(label('precision'))} par séance · cm</span>${curveInfo.btn}</h2>${curveInfo.body}${curveSvg(dayCurve(c.sessions, 'prec', c.setId), 'cm')}</div></section>
      <div class="sec"><span>Détails</span></div>
      <div class="spx-details">${details}</div>
      <div class="spx-foot"></div>
    </div>${h.sheets}</div>`;
}

// ------------------------------------------------------------------ Parties solo (lot D2, maquette 05b)
// Sélecteur X01 | CRICKET, dernière séance (une journée de parties), chiffres clés contre habitude (engine/statssolo.js : les mêmes
// calculs que Stats › Parties, une séance solo étant lue comme une partie), courbe, blocs repliés. Pas de précision en cm.
const so = { lastOpen: true, more: false, src: 'solo', kind: 'x01', metric: null };
/** Sommaire de maquette et tests : état préparé (src : 'solo', 'parties' ou 'deux' ; kind : 'x01' ou 'cricket'). */
export function presetStatsSolo({ lastOpen = true, more = false, src = 'solo', kind = 'x01', metric = null } = {}) { so.lastOpen = lastOpen; so.more = more; so.src = src; so.kind = kind === 'cricket' ? 'cricket' : 'x01'; so.metric = metric; }

const SOLO_FMT = { avg: dec1, int: v => (known(v) ? String(Math.round(v)) : '—'), pct: v => (known(v) ? `${Math.round(v * 100)} %` : '—'), mpr: dec2, pts: v => (known(v) ? `${Math.round(v)} pts` : '—'), pts1: v => (known(v) ? `${dec1(v)} pts` : '—') };
function soloContext() {
  const p = pickedTrainPlayer();
  if (!p) return null;
  // Le départ « cricket » de Stats › Parties ne dit rien ici : le choix X01 | CRICKET est `so.kind`.
  const raw = soloFilters(currentFilters());
  const f = knownSet({ ...raw, start: raw.start === 'cricket' ? 'tous' : raw.start }, p.id);
  const all = allTrainings();
  const kind = so.kind;
  return { p, pid: p.id, f, all, kind, setId: f.set === 'tous' ? null : f.set, sessions: soloPool(all, p.id, f, { kind }), habitSessions: soloPool(all, p.id, f, { period: false, kind }) };
}
function soloHead(c, title) {
  const sets = setsOfPlayer(c.pid).map(x => ({ id: x.id, name: x.name }));
  const solo = { sets, kind: c.kind, set: c.f.set === 'tous' ? 'tous les jeux' : setName(c.f.set) };
  return {
    top: topBar(title, statsBack(), playerPicker({ train: true })),
    bar: statsFilterBar({ solo }),
    sheets: `${filtersSheet({ solo })}${playerSheet({ train: true })}`,
    note: c.p.friend ? `<p class="note spx-ro">${ico('players')} Ami · lecture seule : ses parties solo, tes filtres.</p>` : '',
  };
}
/** Sélecteur X01 | CRICKET : propre à cet écran (`so.kind`), il ne change ni le départ ni aucun filtre de Stats › Parties. */
function kindSwitch(c) {
  return `<div class="seg sxs-kind" role="group" aria-label="Jeu">${[['x01', 'X01'], ['cricket', 'CRICKET']].map(([k, l]) => `<button type="button" data-act="ss-kind" data-arg="${k}" aria-pressed="${c.kind === k}">${l}</button>`).join('')}</div>`;
}

// ---- étage 1 : séances
const kindsOf = list => [...new Set(list.map(r => (r.exercise === 'cricket' ? 'Cricket' : String((r.game && r.game.startScore) || 501))))];
function soloMeta(g, day = true) {
  const kinds = kindsOf(g.sessions), n = g.sessions.length;
  const what = kinds.length === 1 ? `${plural(n, 'partie', 'parties')} de ${kinds[0]}` : `${plural(n, 'partie', 'parties')} · ${kinds.join(', ')}`;
  const range = g.end > g.at ? `${hhmm(g.at)} → ${hhmm(g.end)}` : hhmm(g.at);
  return `<div class="meta"><span>${day ? `<b>${fullDay(g.at)}</b> ` : '<b>'}${range}${day ? '' : '</b>'}</span><span>${what} en solo</span></div>`;
}
/** Tableau « # · PARTIE · MOY. · MEILL. · FL. » d'une séance : une ligne par partie, chacune ouvre sa fiche. */
function soloTable(g, c) {
  const rows = soloRows(g, c.kind, c.pid);
  const cell = (v, f) => (v === null || v === undefined ? '—' : f(v));
  const lines = rows.map(r => `<a class="spx-r" href="${esc(r.href)}" aria-label="Ouvrir la partie ${r.n}${c.kind === 'cricket' ? ' (Cricket)' : ` de ${esc(r.label)}`}">
      <span class="n">${r.n}</span><span class="w"><span class="ell">${esc(r.label)}</span> <span class="spx-tag">${r.done ? 'fini' : 'arrêtée'}</span></span>
      <span>${cell(r.avg, c.kind === 'cricket' ? v => `${dec2(v)}<small>mpr</small>` : dec1)}</span><span>${cell(r.best, c.kind === 'cricket' ? v => `${v}<small>m.</small>` : String)}</span><span>${cell(r.darts, String)}</span></a>`).join('');
  return `<div class="spx-tbl"><div class="spx-hd" aria-hidden="true"><span>#</span><span>PARTIE</span><span>MOY.</span><span>MEILL.</span><span>FL.</span></div>${lines}</div>
    <p class="note spx-leg">Moy. : moyenne / 3 fl. · Meill. : meilleure volée · Fl. : fléchettes lancées${c.kind === 'cricket' ? ' · Cricket : mpr = marques par volée, m. = marques' : ''}. Un appui ouvre la fiche de la partie.</p>`;
}
function soloLastCard(g, c) {
  const open = so.lastOpen;
  return `<section class="card2 spx-last${open ? '' : ' closed'}" data-block="derniere"><h2><span>Dernière séance <span class="sub">· ${ago(g.at)}</span></span>
      <button type="button" class="spx-tg" data-act="ss-last" aria-expanded="${open}" aria-label="${open ? 'Replier' : 'Déplier'} la dernière séance">${ico(open ? 'up' : 'down')}</button></h2>
    ${open ? `${soloMeta(g)}${soloTable(g, c)}` : ''}</section>`;
}
function soloPrevious(groups, c) {
  if (!groups.length) return '';
  const shown = so.more ? groups : groups.slice(0, 5);
  const one = g => detailFold(`ss-j-${g.key}`, fullDay(g.at), plural(g.sessions.length, 'partie', 'parties'), `${soloMeta(g, false)}${soloTable(g, c)}`);
  const more = groups.length > shown.length ? `<button type="button" class="btn ghost spx-more" data-act="ss-more">VOIR PLUS (${groups.length - shown.length})</button>` : '';
  return detailFold('ss-prev', `Séances précédentes · ${groups.length}`, '', `${shown.map(one).join('')}${more}`);
}

// ---- étage 2 : chiffres clés
function soloTile(f, pid) {
  const val = SOLO_FMT[f.fmt](f.value);
  let lastLine = '';
  if (known(f.last)) lastLine = lastBlock(f, SOLO_FMT[f.fmt]);
  const hab = `<span class="kd">${f.habit === null ? 'pas encore d\'habitude' : `habitude ${SOLO_FMT[f.dfmt](f.habit)}`}</span>`;
  const inner = `<small class="kl"><span>${esc(label(f.term))}</span>${sensHtml(f.dir)}</small><b>${val}</b>${lastLine}${hab}`;
  return f.ind ? `<a class="ktile" href="${ficheHref(pid, f.ind, 'solo')}" data-k="${f.k}">${inner}<span class="ksrc">${ico('chev')}</span></a>`
    : `<div class="ktile" data-k="${f.k}">${inner}</div>`;
}

// ---- fléchettes : solo, parties, ou les deux (le filtre « source » de l'ancien écran)
function gameDartsOf(g, pid) {
  const i = g.config.players.indexOf(pid);
  const out = [];
  try { for (const v of gameState(g).visits) if (v.player === i) out.push(...v.darts); } catch (e) { /* illisible */ }
  return out;
}
/** Parties X01 du joueur dans la période et au départ des filtres (sans jeu de fléchettes : une partie n'en note pas). */
function ownGames(c) {
  if (c.kind !== 'x01' || c.setId) return [];
  return applyFilters(allGames().filter(g => g.config.players.includes(c.pid) && g.darts.length), [], c.f, c.pid).games;
}
/** Fléchettes de la source choisie : { darts, solo, parties }. */
function sourceDarts(c) {
  const solo = c.sessions.flatMap(r => dartsOfSet(r, c.setId));
  const games = ownGames(c);
  const parties = games.flatMap(g => gameDartsOf(g, c.pid));
  const src = games.length || so.src === 'solo' ? so.src : 'solo';
  return { darts: src === 'solo' ? solo : src === 'parties' ? parties : [...solo, ...parties], solo: solo.length, parties: parties.length, games: games.length, src };
}
const SRC_WORDS = { solo: 'parties solo', parties: 'tes parties', deux: 'parties solo et tes parties' };
function srcSwitch(sd) {
  if (!sd.games) return '';
  return `<div class="seg sxs-src" role="group" aria-label="Fléchettes comptées">${[['solo', 'SOLO'], ['parties', 'PARTIES'], ['deux', 'LES DEUX']].map(([k, l]) => `<button type="button" data-act="ss-src" data-arg="${k}" aria-pressed="${sd.src === k}">${l}</button>`).join('')}</div>`;
}

// ---- blocs repliés « DÉTAILS »
function evolutionBlock(c) {
  if (c.kind !== 'x01') return '';
  const evo = x01PeriodHtml(c.sessions, trd, ['avg', 'best', 'busts', 'finRate', 'offRate']); // déjà en tuile (moyenne, meilleure volée, busts, double de fin) ou dans Triples et doubles (hors cible) ; « Moyenne perdue à cause des busts » ≠ « Coût des busts » : les deux restent
  if (!evo.html) return '';
  return detailFold('ss-evo', 'Évolution séance à séance', evo.summary || 'chaque chiffre et sa tendance', evo.html);
}
function triplesBlock(c) {
  const sd = sourceDarts(c);
  const n = sd.darts.length;
  if (!n) return '';
  const part = m => sd.darts.filter(d => d.multiplier === m && d.segment > 0).length;
  const t = part(3), d2 = part(2), off = sd.darts.filter(d => d.segment === 0).length;
  const body = `${srcSwitch(sd)}<div class="kpis">${kpi('triples', label('tripleRate'), `${Math.round((t / n) * 100)} %<small> · ${t} fl.</small>`)}${kpi('doubles', label('doubleHitRate'), `${Math.round((d2 / n) * 100)} %<small> · ${d2} fl.</small>`)}
      ${kpi('offRate', label('offRate'), `${Math.round((off / n) * 100)} %<small> · ${off} fl.</small>`)}${c.kind === 'cricket' && sd.src === 'solo' ? '' : kpi('darts', label('darts'), String(n))}</div>
    <p class="note">Sur un jeu on vise comme en partie : ces chiffres comptent ${esc(SRC_WORDS[sd.src])}. ${esc(defOf('doubleHitRate'))}</p>`;
  return detailFold('ss-triples', 'Triples et doubles', `${Math.round((t / n) * 100)} % triples · ${Math.round((d2 / n) * 100)} % doubles`, body);
}
function startsBlock(c) {
  if (c.kind !== 'x01') return '';
  const info = soloStarts(c.all, c.pid, c.f);
  if (info.total < 1 || (info.starts.length < 2 && c.f.start === 'tous')) return '';
  const chip = (k, l, n, on) => `<button type="button" class="chip2" data-act="ss-start" data-arg="${k}" aria-pressed="${on}">${l} <small>${n}</small></button>`;
  const body = `<div class="chips2" role="group" aria-label="Départ">${chip('tous', 'TOUS', info.total, c.f.start === 'tous')}${info.starts.map(x => chip(x.start, String(x.start), x.n, c.f.start === x.start)).join('')}</div>
    <p class="note">Les chiffres de l'écran portent sur les parties du départ choisi (même choix que dans FILTRES). Période et jeu de fléchettes des filtres respectés.</p>`;
  return detailFold('ss-departs', 'Parties par départ', c.f.start === 'tous' ? plural(info.total, 'partie', 'parties') : `filtre ${c.f.start}`, body);
}
function soloHeatBlock(c) {
  const sd = sourceDarts(c);
  if (!sd.darts.length) return '';
  const hb = heatBoard(sd.darts);
  const body = `${srcSwitch(sd)}<div class="heatbox">${hb.svg}</div><p class="note center">${plural(hb.off, 'fléchette', 'fléchettes')} hors cible, non dessinée${hb.off > 1 ? 's' : ''}.</p>
    <p class="note">Chaque fléchette (${esc(SRC_WORDS[sd.src])}), par zone : ${esc(heatLegend())} (échelle au choix dans Réglages › Affichage).</p>`;
  return detailFold('ss-carte', 'Carte de chaleur', `${plural(hb.total, 'fléchette', 'fléchettes')} · ${SRC_WORDS[sd.src]}`, body);
}
/** Jeux de cible (serpent, golf, Shanghai…) : leur résultat et les badges d'entraînement (période et jeu de fléchettes des filtres). */
function funBlock(c) {
  const list = exerciseSessions(c.all, c.pid, { period: c.f.period, set: c.f.set }).filter(r => FUN_KEYS.includes(r.exercise));
  const rows = exerciseTable(list);
  const h = honoursOf(c.pid);
  if (!rows.length && !h.sessions) return '';
  const fmtSv = sv => (sv ? FMT_SV(sv) : '—');
  const table = rows.length ? `<table class="sectab trtab"><thead><tr><th>Jeu</th><th>Faits</th><th>Dernier</th><th>Meilleur</th></tr></thead><tbody>
    ${rows.map(r => `<tr><th class="ell">${esc(r.name)}</th><td>${r.count}</td><td>${fmtSv(r.last)}</td><td>${fmtSv(r.best)}</td></tr>`).join('')}</tbody></table>
    <p class="note">Score de chaque jeu de cible (dernière séance et meilleure), séances des filtres de période et de jeu de fléchettes.</p>` : '<p class="note">Aucun jeu de cible avec ces filtres.</p>';
  const got = h.badges.filter(b => b.tier).length;
  const body = `${table}${h.sessions ? `<div class="sec"><span>Badges et petits défis</span></div>${trainBadgesGrid(c.pid)}` : ''}`;
  return detailFold('ss-jeux', 'Jeux de cible et badges', `${plural(rows.length, 'jeu', 'jeux')} · ${got} badge${got > 1 ? 's' : ''}`, body);
}
/** Comparaison des jeux de fléchettes sur les parties solo (lot D3 : ex-tableau « En jeu » des anciennes stats d'entraînement). */
function soloSetsBlock(c) {
  const rows = bySetGameRows(c.sessions, c.setId);
  if (rows.length < 2) return ''; // un seul jeu : ses chiffres sont déjà dans les tuiles
  const cricket = c.kind === 'cricket';
  const pc = v => (known(v) ? `${Math.round(v * 100)} %` : '—');
  const body = `<table class="sectab trtab"><thead><tr><th>Jeu</th><th>${esc(label('darts'))}</th><th>${esc(cricket ? label('mpr') : label('average'))}</th><th>Triples</th><th>Doubles</th></tr></thead><tbody>
    ${rows.map(x => `<tr><th class="ell">${esc(setName(x.k))}</th><td>${x.n}</td><td>${cricket ? dec2(x.value) : dec1(x.value)}</td><td>${pc(x.triples)}</td><td>${pc(x.doubles)}</td></tr>`).join('')}</tbody></table>
    <p class="note">Pour comparer tes jeux de fléchettes sur les parties solo : fléchettes, ${cricket ? 'MPR' : 'moyenne sur 3 fléchettes'}, part de triples et de doubles. Une partie où le jeu a changé compte pour chacun, avec ses seules fléchettes.</p>`;
  return detailFold('ss-sets', 'Par jeu de fléchettes', rows.map(x => setName(x.k)).join(' · '), body);
}
/** Records des parties solo (lot D3 : ex-Records d'entraînement) : seulement ce que les chiffres clés ne montrent pas, chacun avec sa date. */
function soloRecordsBlock(c) {
  const pool = soloPool(c.all, c.pid, { ...c.f, set: 'tous' }, { period: false, start: false, kind: c.kind });
  const recs = soloRecords(pool, c.kind, c.pid);
  if (!recs.length) return '';
  const last = Math.max(...recs.map(x => x.at));
  const name = x => (x.k === 'ckBestMpr' ? `Meilleur ${label('mpr')} d'une partie` : x.k === 'bestFirst9' ? `Meilleur départ (${label('first9').toLowerCase()})` : x.k === 'tons' ? `Le plus de ${label('tons').toLowerCase()} en une séance` : label(x.term));
  const val = x => (x.fmt === 'mpr' ? dec2(x.value) : x.fmt === 'avg' ? dec1(x.value) : String(Math.round(x.value)));
  const lines = recs.map(x => `<li><a href="${esc(refHref(x.ref))}"><span class="rl">${esc(name(x))}</span><b>${val(x)}</b><small>${dm(x.at)}</small>${ico('chev')}</a></li>`).join('');
  return detailFold('ss-records', 'Records', `${plural(recs.length, 'record', 'records')} · dernier ${dm(last)}`, `<ul class="spx-recs">${lines}</ul>
    <p class="note">${c.kind === 'cricket' ? 'Depuis toujours. Un appui ouvre la séance. Meilleure volée : dans les chiffres clés.' : 'Depuis toujours, tous départs. Meilleure moyenne, manche la plus courte et meilleur départ ne comptent que les départs de 301 et plus. Un appui ouvre la séance. Meilleure volée : dans les chiffres clés.'}</p>`);
}
/** Courbe d'un chiffre, partie par partie : chaque chiffre de l'Évolution du X01, les parts de triples, doubles et hors cible (rien de l'ancien écran n'est perdu). */
function soloCurveBlock(c) {
  const keys = soloMetricKeys(c.kind);
  const mk = keys.includes(so.metric) ? so.metric : keys[0];
  const cur = soloMetricCurve(c.sessions, c.kind, mk, c.pid, c.setId);
  if (!cur.points.length && mk === keys[0] && !c.sessions.length) return '';
  const names = Object.fromEntries(keys.map(k => [k, soloMetricCurve([], c.kind, k, c.pid).label]));
  const fmtFn = { pct: v => `${Math.round(v * 100)} %`, int: v => String(Math.round(v)), pm: v => `±${Math.round(v)}`, mpr: dec2, dec1 }[cur.fmt] || dec1;
  const body = `<div class="chips2">${keys.map(k => `<button type="button" class="chip2" data-act="ss-metric" data-arg="${k}" aria-pressed="${k === mk}">${esc(names[k])}</button>`).join('')}</div>
    ${chart(cur.points, fmtFn, cur.fmt === 'pct', `ss:${c.pid}:${c.kind}:${mk}`)}<p class="note">${esc(cur.info)} Chaque point est une partie solo, dans l'ordre ; la valeur est écrite au-dessus.</p>`;
  return detailFold('ss-courbe', 'Courbe d\'un chiffre', 'chaque chiffre, partie par partie', body);
}
function soloAllBlock(c) {
  const n = c.all.filter(r => r.player === c.pid && r.darts && r.darts.length && isGameSessionRec(r)).length;
  if (!n) return '';
  return detailFold('ss-toutes', 'Toutes les séances', `${plural(n, 'partie solo enregistrée', 'parties solo enregistrées')}`, `<p class="note">Tout ce qui est enregistré (exercices et parties solo), les mises de côté comprises : ouvrir une séance, la mettre de côté, la supprimer. La liste s'ouvre sur ${esc(c.p.name)}.</p>
    <a class="btn ghost" href="#/seances/${encodeURIComponent(c.pid)}">${ico('history')} TOUTES LES SÉANCES</a>`);
}
const isGameSessionRec = r => r.exercise === 'x01' || r.exercise === 'cricket';

function soloEmpty(c, any) {
  const what = c.kind === 'cricket' ? 'de Cricket' : 'de X01';
  if (!any) {
    return `<div class="empty"><div class="big">AUCUNE PARTIE SOLO</div><p><span class="nm">${esc(c.p.name)}</span> n'a pas encore joué ${what} en solo.</p>
      ${c.p.friend ? '' : '<a class="btn primary" href="#/entrainement">JOUER EN SOLO</a>'}</div>`;
  }
  return `<div class="empty" data-empty="filtres"><div class="big">AUCUNE PARTIE SOLO</div><p>Aucune partie solo ${what} de <span class="nm">${esc(c.p.name)}</span> avec ces filtres.</p>
    <button type="button" class="btn primary" data-act="sf-reset">RÉINITIALISER LES FILTRES</button></div>`;
}

/** #/stats/entrainement/parties : Stats › Entraînement › Parties solo du joueur choisi. */
export function statsSoloScreen() {
  const c = soloContext();
  if (!c) return noPlayer('Parties solo');
  const h = soloHead(c, 'Parties solo');
  const anyEver = soloPool(c.all, c.pid, { ...c.f, period: 'tout', set: 'tous', start: 'tous' }, { kind: c.kind }).length > 0;
  const lead = `${sessionBannerHtml(Date.now(), { count: false })}${kindSwitch(c)}${h.bar}${h.note}`;
  if (!c.sessions.length) {
    return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="parties-solo" data-kind="${c.kind}">${h.top}<div class="pad">${lead}${soloEmpty(c, anyEver)}<div class="spx-details">${startsBlock(c)}${funBlock(c)}${soloAllBlock(c)}${exportBlock(c, 'solo')}</div></div>${h.sheets}</div>`;
  }
  const groups = dayGroups(c.sessions);
  const fg = soloKeyFigures({ sessions: c.sessions, habitSessions: c.habitSessions, kind: c.kind, pid: c.pid });
  const cricket = c.kind === 'cricket';
  const keyInfo = infoToggle('ss-i-cles', 'La grande valeur porte sur les parties des filtres de l\'écran. Dessous : l\'écart de la dernière séance à ton habitude, puis l\'habitude elle-même. ' + PILL_HELP + ' Un appui ouvre la fiche du chiffre.', { title: 'Chiffres clés' });
  const habInfo = infoToggle('ss-i-habitude', esc(defOf('habit')), { row: true, title: 'Habitude : c\'est quoi ?' });
  const curveInfo = infoToggle('ss-i-courbe', `Chaque point est une séance (les parties d'une même journée) : ${cricket ? 'les marques par volée (MPR)' : 'la moyenne sur 3 fléchettes'}. Les 7 dernières séances des filtres ; le point rouge est la plus récente. Un appui ouvre la première partie du jour.`, { title: 'Courbe' });
  const t = fg.tally;
  const tally = `<p class="note sxs-tally" data-block="issues">${plural(t.finished, 'partie finie', 'parties finies')}${t.abandoned ? ` · ${plural(t.abandoned, 'abandon', 'abandons')} à part (hors des moyennes de victoire)` : ''}</p>`;
  const details = [soloRecordsBlock(c), evolutionBlock(c), triplesBlock(c), soloSetsBlock(c), startsBlock(c), soloHeatBlock(c), soloCurveBlock(c), funBlock(c), soloAllBlock(c), exportBlock(c, 'solo')].join('');
  return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="parties-solo" data-kind="${c.kind}">${h.top}
    <div class="pad">${lead}
      ${soloLastCard(groups[0], c)}${soloPrevious(groups.slice(1), c)}
      ${keyInfo.wrap(`<div class="sec"><span>Chiffres clés</span>${keyInfo.btn}</div>`)}${sensKeyHtml(fg.figures)}
      <div class="kgrid spx-grid">${fg.figures.map(f => soloTile(f, c.pid)).join('')}</div>${tally}
      ${habInfo.wrap(habInfo.btn)}
      <div class="sec"><span>Courbe</span></div>
      <section class="card2 spx-curve" data-block="courbe"><div class="sx-fold" data-fold="ss-i-courbe"><h2><span>${cricket ? esc(label('mpr')) : esc(label('average'))} par séance</span>${curveInfo.btn}</h2>${curveInfo.body}${curveSvg(soloCurve(c.sessions, c.kind, c.pid), cricket ? 'mpr' : 'avg', { title: `${cricket ? 'MPR' : 'Moyenne'} par séance`, note: 'Une séance = un point · rouge = la dernière · un appui ouvre sa première partie' })}</div></section>
      <div class="sec"><span>Détails</span></div>
      <div class="spx-details">${details}</div>
      <div class="spx-foot"></div>
    </div>${h.sheets}</div>`;
}

// ------------------------------------------------------------------ route et actions
/** Route #/stats/entrainement[/…] (appelée par statsentry.js). */
export function statsEntrainementRoute(sub) {
  if (!sub) return statsEntrainementScreen();
  if (sub === 'exercices') return statsExercicesScreen();
  if (sub === 'parties') return statsSoloScreen();
  return null; // l'appelant traite le lien vers un joueur
}

export const actions = {
  // Sélecteur Soirée / Entraînement du haut de certains écrans (modeband.js, lot 9.5 C1) : même joueur ; l'adresse est remplacée (pas empilée) :
  // le retour ramène à l'écran d'où l'on est venu. (Lot D3 : ex-action de trainstats.js.)
  'stats-mode'(arg) {
    const [mode, pid] = String(arg).split(':');
    saveSetting('statsMode', mode === 'train' ? 'train' : 'soiree');
    if (mode === 'train') { if (pid) setPickedPlayer(pid); go('#/stats/entrainement', { replace: true }); }
    else go(pid && playerById(pid) && !playerById(pid).remote ? `#/stats/parties/${pid}` : '#/stats', { replace: true });
  },
  'se-last'() { se.lastOpen = !se.lastOpen; refresh(); },
  'se-more'() { se.more = true; refresh(); },
  'se-metric'(k) { se.metric = k; refresh(); },
  'ss-last'() { so.lastOpen = !so.lastOpen; refresh(); },
  'ss-more'() { so.more = true; refresh(); },
  'ss-src'(k) { so.src = ['solo', 'parties', 'deux'].includes(k) ? k : 'solo'; refresh(); },
  // Sélecteur X01 | CRICKET : état propre à Parties solo, aucun filtre n'est touché (le départ de Stats › Parties reste comme il est).
  'ss-kind'(k) { so.kind = k === 'cricket' ? 'cricket' : 'x01'; so.metric = null; refresh(); },
  'ss-metric'(k) { so.metric = k; refresh(); },
};
