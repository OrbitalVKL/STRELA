// Strela — Stats › Entraînement (refonte des stats, lot D1, 0.29.0 ; maquettes 05 et 05a de docs/maquettes-refonte-stats/) :
//   #/stats/entrainement              l'entrée : deux cartes, EXERCICES et PARTIES SOLO, avec la dernière séance et deux chiffres
//   #/stats/entrainement/exercices    Stats › Entraînement › Exercices : dernière séance, chiffres clés (dernière séance contre habitude),
//                                      courbe, détails repliés (tendances, dernier et meilleur, jeux de fléchettes, niveau, badges, cartes)
//   #/stats/entrainement/parties      Parties solo (X01 et Cricket en solo) : page minimale, le lot D2 la remplit
//   #/stats/entrainement/<joueur>     lien vers un joueur : le choisit, puis ouvre l'entrée
// Calculs dans src/engine/statsentrainement.js ; filtres (période, exercice, jeu de fléchettes) et sélecteur de joueur dans
// src/ui/statsui.js, comme Stats › Parties. Joueur : le profil principal, ou un ami en lecture seule. Séances mises de côté exclues.
// Un chiffre n'apparaît qu'une fois par écran : le résumé d'un bloc replié disparaît quand il est ouvert (detailFold).
import { allTrainings, anySetById, setsOfPlayer } from '../store.js';
import { esc, ico, topBar, plural } from '../dom.js';
import { backFrom, refresh } from '../nav.js';
import { EXERCISES, levelOf, LEVELS, goalOf } from '../../engine/training.js';
import { label, defOf } from '../../engine/glossary.js';
import { timeAxis, labelIndexes } from '../../engine/trends.js';
import {
  EXERCISE_KEYS, trainFilters, exerciseSessions, soloSessions, dayGroups, aimOf, exerciseFigures, dayCurve, lastSessionRows, exerciseTable, exerciseTrends,
  bySetRows, exerciseFlags, exerciseDarts, soloFigures, sessionCurve, precisionTrends, goalsHeld,
} from '../../engine/statsentrainement.js';
import { statsFilterBar, filtersSheet, playerPicker, playerSheet, detailFold, pickedTrainPlayer, currentFilters } from '../statsui.js';
import { dm, hhmm, fullDay, ago, sign, infoToggle } from './statsparties.js';
import { heatBoard, goalText, levelCard } from './training.js';
import { heatLegend } from '../heat.js';
import { trainBadgesGrid, honoursOf } from '../trainhonours.js';
import { sessionBannerHtml } from '../session-banner.js';
import { dayWord } from './statsentry.js';

// ------------------------------------------------------------------ état de l'écran
const se = { lastOpen: true, more: false, metric: null };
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
};
/** Écart à l'habitude, dans l'unité du chiffre (« 0,3 cm », « 2 pts », « 6 fl. »). */
function deltaNum(fmt, d, lab = '') {
  const a = Math.abs(d);
  if (fmt === 'cm') return `${cm(a)} cm`;
  if (fmt === 'pct') return `${num(a * 100)} pt${a * 100 >= 2 ? 's' : ''}`;
  if (fmt === 'mpr') return dec2(a);
  if (fmt === 'int') return `${Math.round(a)}${lab === 'Fléchettes' ? ' fl.' : ''}`;
  return dec1(a);
}
/** « ▲ +2 pts · mieux » / « ▼ −0,3 cm · mieux » (la flèche suit la valeur, le mot dit si c'est mieux). */
function senseText(f, lab = '') {
  if (f.sense === 'egal') return 'égale à l\'habitude';
  return `${f.delta > 0 ? '▲' : '▼'} ${sign(f.delta, deltaNum(f.fmt, f.delta, lab))} · ${f.sense === 'mieux' ? 'mieux' : 'moins bien'}`;
}

// ------------------------------------------------------------------ contexte : joueur, filtres, séances
function context() {
  const p = pickedTrainPlayer();
  if (!p) return null;
  const f = trainFilters(currentFilters());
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
    top: topBar(title, backFrom('#/stats'), playerPicker({ train: true })),
    bar: statsFilterBar({ train: info }),
    sheets: `${filtersSheet({ train: info })}${playerSheet({ train: true })}`,
    note: c.p.friend ? `<p class="note spx-ro">${ico('players')} Ami · lecture seule : ses séances, tes filtres.</p>` : '',
  };
}
const noPlayer = title => `<div class="screen">${topBar(title, backFrom('#/stats'))}<div class="empty"><div class="big">AUCUN JOUEUR</div><a class="btn primary" href="#/joueur/nouveau">CRÉER UN JOUEUR</a></div></div>`;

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
  const cards = `${entryCard('train', '#/stats/entrainement/exercices', 'sniper', 'EXERCICES', 'Secteurs, horloge, groupement… gestuelle', exercisesLast(c), 'Aucun exercice avec ces filtres', exFigs)}
    ${entryCard('soiree', '#/stats/entrainement/parties', 'target', 'PARTIES SOLO', 'X01 et Cricket joués comme face à de vrais joueurs', soloLast(solo), 'Aucune partie solo avec ces filtres', soloFigs)}`;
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
function tile(f, pid) {
  const lab = label(f.term);
  const val = f.value === null || f.value === undefined ? '—' : f.fmt === 'cm' ? `${cm(f.value)}<small> cm</small>` : f.fmt === 'pct' ? `${Math.round(f.value * 100)}<small> %</small>` : String(Math.round(f.value));
  let lastLine = '';
  if (f.k === 'sessions') lastLine = f.last ? `<span class="ktr">dernière séance · ${plural(f.last, 'exercice', 'exercices')}</span>` : '';
  else if (known(f.last)) {
    if (f.sense === null) lastLine = `<span class="ktr">dernière séance ${FMT[f.fmt](f.last)}</span>`;
    else lastLine = `<span class="ktr ${f.sense === 'mieux' ? 'up' : f.sense === 'moins' ? 'down' : 'eq'}">dernière séance ${senseText(f)}</span>`;
  }
  const hab = f.k === 'sessions' ? '' : `<span class="kd">${f.habit === null ? 'pas encore d\'habitude' : `habitude ${FMT[f.fmt](f.habit)}`}</span>`;
  const inner = `<small>${esc(lab)}</small><b>${val}</b>${lastLine}${hab}`;
  return f.k === 'sessions'
    ? `<div class="ktile" data-k="${f.k}">${inner}</div>`
    : `<a class="ktile" href="#/indicateur/e/${encodeURIComponent(pid)}/${f.k}/stats" data-k="${f.k}">${inner}<span class="ksrc">${ico('chev')}</span></a>`;
}

// ------------------------------------------------------------------ étage 3 : courbe
function curveSvg(points, fmt) {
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
      <text x="${x(i).toFixed(1)}" y="${(y(p.v) - 12).toFixed(1)}" text-anchor="middle" class="spx-v">${cm(p.v)}</text>
      <text x="${x(i).toFixed(1)}" y="190" text-anchor="middle" class="spx-d">${dm(p.at)}</text>`;
  }).join('');
  const hits = pts.map((p, i) => `<a class="spx-hit" style="left:calc(${((x(i) / W) * 100).toFixed(2)}% - 22px)" href="#/entrainement/seance/${esc(p.id)}" aria-label="Ouvrir la séance du ${dm(p.at)} : ${FMT[fmt](p.v)}"></a>`).join('');
  return `<div class="spx-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Précision par séance"><line class="spx-ax" x1="8" x2="318" y1="${bot + 8}" y2="${bot + 8}"/>
      <polyline class="spx-ln" points="${line}"/>${dots}</svg>${hits}</div>
    <p class="note spx-leg">Une séance = un point · rouge = la dernière · un appui ouvre sa première séance du jour · plus bas = mieux</p>`;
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
    ${prec.length ? `<div class="sec"><span>Précision et groupement · 10 dernières séances</span></div><table class="sectab trtab trends"><thead><tr><th>Exercice</th><th>${esc(label('precision'))} (cm)</th><th>${esc(label('spread'))} (cm)</th></tr></thead><tbody>
      ${prec.map(r => `<tr${r.key ? '' : ' class="all"'}><th class="ell">${esc(r.name)} <small>${r.n}</small></th>${cell(r.prec)}${cell(r.spread)}</tr>`).join('')}</tbody></table>
      <p class="note">Moyenne des dix dernières séances de la période, et une flèche quand la progression dépasse 5 % (il en faut quatre). Plus bas = mieux : une flèche vers le bas est un progrès.</p>` : ''}`;
  return detailFold('se-tend', 'Tendances par exercice', sum, body);
}
function bestBlock(c, level) {
  const rows = exerciseTable(c.sessions);
  if (!rows.length) return '';
  const fmtSv = (sv, fmt) => (sv ? FMT_SV({ ...sv, fmt: sv.fmt || fmt }) : '—');
  const body = `<table class="sectab trtab"><thead><tr><th>Exercice</th><th>Séances</th><th>Dernière</th><th>Meilleure</th></tr></thead><tbody>
    ${rows.map(r => { const g = goalOf(r.key, level.level); return `<tr><th class="ell">${esc(r.name)}${g ? `<small class="goal">obj. ${esc(goalText(r.key, level.level))}</small>` : ''}</th><td>${r.count}</td><td>${fmtSv(r.last)}</td><td>${fmtSv(r.best)}</td></tr>`; }).join('')}</tbody></table>
    <p class="note">Résultat clé de chaque exercice (le chiffre qui sert à son objectif) ; objectif de ton niveau sous le nom.</p>`;
  return detailFold('se-best', 'Dernier et meilleur', 'par exercice, avec objectif', body);
}
function setsBlock(c) {
  const rows = bySetRows(c.sessions, c.setId);
  if (!rows.length) return '';
  const body = `<table class="sectab trtab"><thead><tr><th>Jeu</th><th>Séances</th><th>${esc(label('precision'))}</th><th>Cible</th><th>${esc(label('spread'))}</th></tr></thead><tbody>
    ${rows.map(x => `<tr><th class="ell">${esc(setName(x.k))}</th><td>${x.n}</td><td>${x.prec === null ? '—' : cm(x.prec)}</td><td>${x.rate === null ? '—' : `${Math.round(x.rate * 100)} %`}</td><td>${x.spread === null ? '—' : cm(x.spread)}</td></tr>`).join('')}</tbody></table>
    <p class="note">Pour comparer tes jeux de fléchettes : séances, précision et groupement en cm, part dans la cible. Une séance où le jeu a changé compte pour chacun, avec ses seules fléchettes.</p>`;
  return detailFold('se-sets', 'Par jeu de fléchettes', rows.map(x => setName(x.k)).join(' · '), body);
}
function levelBlock(c, level) {
  const held = goalsHeld(c.sessions, level.level);
  const body = `${levelCard(c.pid)}<p class="note">Objectif tenu sur ${plural(held.held, 'séance', 'séances')} complète${held.of > 1 ? 's' : ''} sur ${held.of} (exercices avec un objectif, période affichée). Les objectifs sont ceux d'un joueur amateur de ton niveau.</p>`;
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
    <p class="note">Triples et doubles : sur un exercice la cible est imposée, ces chiffres sont dans les parties solo.</p>`;
  return detailFold('se-impacts', 'Impacts', `${x.off} hors cible · ${x.bulls} au centre`, body);
}
function heatBlock(c) {
  const darts = exerciseDarts(c.sessions, c.setId);
  if (!darts.length) return '';
  const hb = heatBoard(darts);
  const body = `<div class="heatbox">${hb.svg}</div><p class="note center">${plural(hb.off, 'fléchette', 'fléchettes')} hors cible, non dessinée${hb.off > 1 ? 's' : ''}.</p>
    <p class="note">Chaque fléchette d'un exercice, par zone : ${esc(heatLegend())} (échelle au choix dans Réglages › Affichage). Sur un exercice, la cible est imposée : la carte montre où tombent tes fléchettes autour d'elle. Le simple intérieur et le simple extérieur sont comptés à part ; une fléchette saisie sans anneau compte pour moitié dans chacun.</p>`;
  return detailFold('se-carte', 'Carte de chaleur', `${plural(hb.total, 'fléchette', 'fléchettes')} · exercices`, body);
}
/** Courbe d'un chiffre séance par séance : précision, groupement, dans la cible, hors cible, et le résultat de l'exercice filtré. */
function curveBlock(c) {
  const keys = c.f.exercise === 'tous' ? ['prec', 'spread', 'rate', 'off'] : ['prec', 'spread', 'exercise', 'rate', 'off'];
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
  return detailFold('se-toutes', 'Toutes les séances', plural(n, 'séance', 'séances'), `<p class="note">Toutes les séances d'entraînement (exercices et parties solo), les mises de côté comprises : ouvrir une séance, la mettre de côté, la supprimer.</p>
    <a class="btn ghost" href="#/seances">${ico('history')} OUVRIR LES SÉANCES</a>`);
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
    return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="exercices">${h.top}<div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${h.bar}${h.note}${emptyState(c, anyEver)}<div class="spx-details">${allSessionsBlock(c)}</div></div>${h.sheets}</div>`;
  }
  const level = levelOf(c.all, c.pid);
  const groups = dayGroups(c.sessions);
  const figs = exerciseFigures({ sessions: c.sessions, habitSessions: c.habitSessions, setId: c.setId });
  const keyInfo = infoToggle('se-i-cles', 'La grande valeur porte sur les séances des filtres de l\'écran. Dessous : la dernière séance comparée à ton habitude (▲ ▼ : le sens du chiffre ; « mieux » ou « moins bien » : ce que ça vaut), puis l\'habitude elle-même. Précision et groupement : plus bas = mieux. Un appui ouvre la fiche du chiffre.', { title: 'Chiffres clés' });
  const habInfo = infoToggle('se-i-habitude', esc(defOf('habit')), { row: true, title: 'Habitude : c\'est quoi ?' });
  const curveInfo = infoToggle('se-i-courbe', 'Chaque point est une séance (les exercices d\'une même journée) : la précision, écart moyen à la cible en cm. Les 7 dernières séances des filtres ; le point rouge est la plus récente. Plus bas = mieux. Un appui ouvre la première séance du jour.', { title: 'Courbe' });
  const details = [trendsBlock(c), bestBlock(c, level), setsBlock(c), levelBlock(c, level), badgesBlock(c), impactsBlock(c), heatBlock(c), curveBlock(c), allSessionsBlock(c)].join('');
  return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="exercices">${h.top}
    <div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${h.bar}${h.note}
      ${lastCard(groups[0], level)}${previous(groups.slice(1), level)}
      ${keyInfo.wrap(`<div class="sec"><span>Chiffres clés</span>${keyInfo.btn}</div>`)}
      <div class="kgrid spx-grid">${figs.map(f => tile(f, c.pid)).join('')}</div>
      ${habInfo.wrap(habInfo.btn)}
      <div class="sec"><span>Courbe</span></div>
      <section class="card2 spx-curve" data-block="courbe"><div class="sx-fold" data-fold="se-i-courbe"><h2><span>${esc(label('precision'))} par séance · cm</span>${curveInfo.btn}</h2>${curveInfo.body}${curveSvg(dayCurve(c.sessions, 'prec', c.setId), 'cm')}</div></section>
      <div class="sec"><span>Détails</span></div>
      <div class="spx-details">${details}</div>
      <div class="spx-foot"></div>
    </div>${h.sheets}</div>`;
}

// ------------------------------------------------------------------ Parties solo (page minimale : le lot D2 la remplit)
/** #/stats/entrainement/parties : en attendant le lot D2, la dernière séance et les chemins vers les séances et les chiffres existants. */
export function statsSoloScreen() {
  const c = context();
  if (!c) return noPlayer('Parties solo');
  const h = head(c, 'Parties solo');
  const solo = soloSessions(c.all, c.pid, c.f);
  const sf = soloFigures(solo, c.setId);
  const last = soloLast(solo);
  const figs = sf.n ? `<div class="kpis">${sf.n01 ? kpi('average', label('average'), dec1(sf.x01)) : ''}${sf.nCk ? kpi('mpr', label('mpr'), dec2(sf.cricket)) : ''}${kpi('sessions', label('sessions'), String(dayGroups(solo).length))}</div>` : '';
  return `<div class="screen spx sxe" data-player="${esc(c.pid)}" data-space="parties-solo">${h.top}
    <div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${h.bar}${h.note}
      <section class="card2 sxe-soon" data-block="bientot"><h2><span>Parties solo</span></h2>
        <p class="note">Les stats détaillées des parties solo (X01 et Cricket joués seul) arrivent bientôt dans cet écran. En attendant, tes séances et tes chiffres sont ici.</p>
        ${last ? `<div class="meta"><span><b>Dernière séance</b></span><span>${esc(last.line)}${last.sub ? ` · ${esc(last.sub)}` : ''}</span></div>` : '<p class="note">Aucune partie solo avec ces filtres.</p>'}
        ${figs}
        <a class="btn ghost" href="#/seances">${ico('history')} VOIR LES SÉANCES</a>
        <a class="btn ghost" href="#/tableau/e/${encodeURIComponent(c.pid)}">${ico('stats')} VOIR LES CHIFFRES EN TUILES</a></section>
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
  'se-last'() { se.lastOpen = !se.lastOpen; refresh(); },
  'se-more'() { se.more = true; refresh(); },
  'se-metric'(k) { se.metric = k; refresh(); },
};
