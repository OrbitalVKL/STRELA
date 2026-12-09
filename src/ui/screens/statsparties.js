// Strela — Stats › Parties › joueur (refonte des stats, lot C1b, maquette 02 de docs/maquettes-refonte-stats/) : #/stats/parties.
// Barre « STATS · PARTIES » + sélecteur de joueur, ligne d'état FILTRES, puis trois étages :
//   1. DERNIÈRE SÉANCE (une soirée, ou les parties d'un même jour) et SÉANCES PRÉCÉDENTES (par jour, dépliables) ;
//   2. CHIFFRES CLÉS : 6 tuiles, chacune comparée à l'habitude (engine/habit.js) et ouvrant sa fiche (infos.js) ;
//   3. COURBE : moyenne par séance, un point = une séance.
// Au filtre de départ Cricket, les six tuiles et la courbe sont ceux du Cricket (MPR, victoires, marques…).
// Puis DÉTAILS : blocs repliés (score, précision, finition, défis, verres, Cricket, carte, face-à-face, classement, records,
// badges). Le joueur choisi (profil principal par défaut, ou un ami en lecture seule) et les filtres viennent de statsui.js.
import { store, playerById, allGames, allCkGames } from '../store.js';
import { esc, ico, topBar, avg, pct, int, plural } from '../dom.js';
import { avatarHtml } from '../avatars.js';
import { backFrom, refresh } from '../nav.js';
import { playerStats, isShell } from '../../engine/stats.js';
import { cricketSoireeMap } from '../../engine/soiree.js';
import { cricketPlayerStats } from '../../engine/cricket.js';
import { x01Sources, x01Indicators } from '../../engine/indicators.js';
import { applyFilters } from '../../engine/statsfilter.js';
import { label, shortLabel, defOf } from '../../engine/glossary.js';
import { rankPlayers } from '../../engine/ranking.js';
import { recordsOfPlayer } from '../../engine/records.js';
import { drinkTally, drinksText } from '../../engine/alcohol.js';
import { groupSessions, gameRow, sessionWinner, sessionAverages, keyFigures } from '../../engine/statsparties.js';
import { statsFilterBar, filtersSheet, playerPicker, playerSheet, detailFold, pickedPlayer, currentFilters, isFoldOpen, openFold } from '../statsui.js';
import { board, countOf, pickedBoard } from './stats.js';
import { defisOf, worstPerGame, sectorTable, onesKpi, drinksBlock, cricketBlock, bestList, chartBlock, multiSummary, versusBody } from './statsblocks.js';
import { summaryHtml } from '../evolution.js';
import { badgeCounts, recentRewards, rewardTile, profileHref } from './profile.js';
import { refHref } from './infos.js';
import { sessionBannerHtml } from '../session-banner.js';

// ------------------------------------------------------------------ état de l'écran
const sp = { lastOpen: true, more: false };
/** Sommaire de maquette et tests : état préparé. */
export function presetStatsParties({ lastOpen = true, more = false } = {}) { sp.lastOpen = lastOpen; sp.more = more; }

// ------------------------------------------------------------------ dates (un seul format dans l'écran : jj/mm, avec HH:MM quand l'heure compte)
const DAYS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const p2 = n => String(n).padStart(2, '0');
export const dm = ms => { const d = new Date(ms); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; };
export const day0 = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const hhmm = ms => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
/** « Lun. 07/12 ». */
export const fullDay = ms => `${DAYS[new Date(ms).getDay()]} ${dm(ms)}`;
/** « 07/12 21:18 » : date d'une volée ou d'une partie. */
const dmTime = ms => `${dm(ms)} ${hhmm(ms)}`;
/** « aujourd'hui », « hier », « il y a 6 j ». */
export function ago(ms, now = Date.now()) {
  const n = Math.round((day0(now) - day0(ms)) / 86400000);
  return n <= 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : `il y a ${n} j`;
}
export const sign = (d, txt) => `${d > 0 ? '+' : d < 0 ? '−' : '±'}${txt}`;

// ------------------------------------------------------------------ étage 1 : séances
const star = ico('starf');
function winnerCell(r, pid) {
  if (r.abandoned) return '<span class="spx-tag">abandon</span>';
  if (!r.winner) return '<span class="spx-tag">en cours</span>';
  const p = playerById(r.winner);
  return r.winner === pid ? `<b class="win">${star}<span class="ell">${esc(p.name)}</span></b>` : `<span class="ell">${esc(p.name)}</span>`;
}
/** Tableau « # · VAINQ. · MOY. · MEILL. · FL. » : une ligne par partie, chacune ouvre la partie. */
function sessionTable(session, pid) {
  const rows = session.games.map((g, i) => gameRow(g, pid, i + 1));
  const cell = (v, f) => (v === null || v === undefined ? '—' : f(v));
  const lines = rows.map(r => `<a class="spx-r" href="${esc(r.href)}" aria-label="Ouvrir la partie ${r.n}${r.cricket ? ' (Cricket)' : ''}">
      <span class="n">${r.n}</span><span class="w">${winnerCell(r, pid)}</span>
      <span>${cell(r.avg, r.cricket ? v => `${avg(v)}<small>mpr</small>` : avg)}</span><span>${cell(r.best, r.cricket ? v => `${v}<small>m.</small>` : int)}</span><span>${cell(r.darts, int)}</span></a>`).join('');
  const cricket = rows.some(r => r.cricket);
  return `<div class="spx-tbl"><div class="spx-hd" aria-hidden="true"><span>#</span><span>VAINQ.</span><span>MOY.</span><span>MEILL.</span><span>FL.</span></div>${lines}</div>
    <p class="note spx-leg">Moy. : moyenne / 3 fl. · Meill. : meilleure volée · Fl. : fléchettes lancées${cricket ? ' · Cricket : mpr = marques par volée, m. = marques' : ''}</p>`;
}
const kindsText = games => {
  const kinds = [...new Set(games.map(g => (g.config.game === 'cricket' ? 'Cricket' : String(g.config.startScore))))];
  const n = games.length;
  return kinds.length === 1 ? `${plural(n, 'partie', 'parties')} de ${kinds[0]}` : `${plural(n, 'partie', 'parties')} · ${kinds.join(', ')}`;
};
/** Phrase du vainqueur d'une séance. */
function winnerLine(session, pid) {
  const rows = session.games.map((g, i) => gameRow(g, pid, i + 1));
  const w = sessionWinner(rows);
  if (!w) return 'aucune partie terminée';
  const names = w.ids.map(id => `${id === pid ? star : ''}${esc(playerById(id).name)}`).join(', ');
  return `<b class="red">${names}</b> · ${w.wins} sur ${rows.length}${w.tie ? ' chacun' : ''}`;
}
/** `day` : écrire le jour avant la plage horaire (la dernière séance) ; dans une séance précédente, le titre du bloc le donne déjà. */
function sessionMeta(s, pid, day = true) {
  const range = s.games.length > 1 || s.end > s.at ? `${hhmm(s.at)} → ${hhmm(s.end)}` : hhmm(s.at);
  return `<div class="meta"><span>${day ? `<b>${fullDay(s.at)}</b> ` : '<b>'}${range}${day ? '' : '</b>'}</span><span>${kindsText(s.games)}${s.soiree ? ' · soirée' : ''}</span></div>
    <div class="meta spx-win"><span>Vainqueur : ${winnerLine(s, pid)}</span></div>
    ${s.soiree && store.games.some(g => g.soiree === s.soiree) ? `<a class="btn ghost spx-soi" href="#/soiree/${esc(s.soiree)}">${ico('glass')} TABLEAU DE BORD DE LA SOIRÉE</a>` : ''}`;
}
function lastCard(s, pid) {
  const open = sp.lastOpen;
  return `<section class="card2 spx-last${open ? "" : " closed"}" data-block="derniere"><h2><span>Dernière séance <span class="sub">· ${ago(s.at)}</span></span>
      <button type="button" class="spx-tg" data-act="sp-last" aria-expanded="${open}" aria-label="${open ? 'Replier' : 'Déplier'} la dernière séance">${ico(open ? 'up' : 'down')}</button></h2>
    ${open ? `${sessionMeta(s, pid)}${sessionTable(s, pid)}` : ''}</section>`;
}
/** Séances précédentes : groupées par jour, les 5 derniers jours d'abord, puis VOIR PLUS. */
function previous(sessions, pid) {
  if (!sessions.length) return '';
  const days = [];
  for (const s of sessions) {
    let d = days.find(x => x.day === s.day);
    if (!d) { d = { day: s.day, at: s.at, sessions: [] }; days.push(d); }
    d.sessions.push(s);
  }
  const shown = sp.more ? days : days.slice(0, 5);
  const group = d => {
    const games = d.sessions.flatMap(s => s.games);
    const rows = d.sessions.flatMap(s => s.games.map((g, i) => gameRow(g, pid, i + 1)));
    const w = sessionWinner(rows);
    const sum = `${plural(games.length, 'partie', 'parties')}${w ? ` · ${w.ids.map(id => playerById(id).name).join(', ')}` : ''}`;
    const body = d.sessions.map(s => `${sessionMeta(s, pid, false)}${sessionTable(s, pid)}`).join('');
    return detailFold(`sp-j-${d.day}`, fullDay(d.at), sum, body);
  };
  const more = days.length > shown.length ? `<button type="button" class="btn ghost spx-more" data-act="sp-more">VOIR PLUS (${days.length - shown.length})</button>` : '';
  return detailFold('sp-prev', `Séances précédentes · ${sessions.length}`, '', `${shown.map(group).join('')}${more}`);
}

// ------------------------------------------------------------------ étage 2 : chiffres clés
const decFr = v => (v === null || v === undefined ? '—' : (Math.round(v * 100) / 100).toFixed(2).replace('.', ','));
const FORMAT = { avg: v => avg(v), mpr: decFr, pct: v => pct(v), int: v => (v === null || v === undefined ? '—' : String(Math.round(v))) };
/** Écart de la dernière séance à l'habitude, dans l'unité du chiffre (« 1,8 », « 2 pts », « 0,12 »). */
function deltaNum(f) {
  const d = Math.abs(f.delta);
  const num = x => { const r = Math.round(x * 10) / 10; return Number.isInteger(r) ? String(r) : String(r).replace('.', ','); };
  return f.dfmt === 'pct' ? `${num(d * 100)} pt${d * 100 >= 2 ? 's' : ''}` : f.dfmt === 'mpr' ? decFr(d) : f.dfmt === 'int' ? String(Math.round(d)) : avg(d);
}
/** Première ligne sous la valeur : « dernière séance ▲ +1,8 » (mieux / moins bien), ou la valeur seule quand ni l'un ni l'autre. */
function lastLine(f) {
  if (f.last === null || f.last === undefined) return '';
  if (f.sense === null) return `<span class="ktr">dernière séance ${FORMAT[f.fmt](f.last)}</span>`;
  if (f.sense === 'egal') return '<span class="ktr eq">dernière séance égale</span>';
  const cls = f.sense === 'mieux' ? 'up' : 'down';
  return `<span class="ktr ${cls}">dernière séance ${f.delta > 0 ? '▲' : '▼'} ${sign(f.delta, deltaNum(f))}</span>`;
}
function tile(f, pid) {
  const lab = label(f.term);
  const t = f.tally;
  const extra = t ? ` · ${t.won}/${t.finished}` : '';
  const hab = f.habit === null ? 'pas encore d\'habitude' : `habitude ${FORMAT[f.dfmt](f.habit)}`;
  const ab = t && t.abandoned ? `<span class="kd">${plural(t.abandoned, 'abandon', 'abandons')} à part</span>` : '';
  return `<a class="ktile" href="#/indicateur/p/${encodeURIComponent(pid)}/${f.k}/filtres" data-k="${f.k}"><small>${esc(lab)}${extra}</small><b>${FORMAT[f.fmt](f.value)}</b>
    ${lastLine(f)}<span class="kd">${hab}</span>${ab}<span class="ksrc">${ico('chev')}</span></a>`;
}
/** Bloc (i) replié : un bouton, son texte masqué qui s'ouvre sans redessiner l'écran. */
export function infoToggle(key, text, { row = false, title = '' } = {}) {
  const open = isFoldOpen(key);
  const body = `<div class="fold-body spx-ibody"${open ? '' : ' hidden'}><p class="infobox" role="note">${text}</p></div>`;
  const btn = row
    ? `<button type="button" class="defrow" data-act="sx-fold" data-arg="${key}" aria-expanded="${open}">${ico('info')}<span>${esc(title)}</span>${ico(open ? 'up' : 'down')}</button>`
    : `<button type="button" class="ibtn" data-act="sx-fold" data-arg="${key}" aria-pressed="${open}" aria-label="Explication : ${esc(title)}">${ico('info')}</button>`;
  return { btn, body, wrap: inner => `<div class="sx-fold" data-fold="${key}">${inner}${body}</div>` };
}

// ------------------------------------------------------------------ étage 3 : courbe
function curve(points, { cricket = false } = {}) {
  const pts = points.slice(-7);
  const fmt = cricket ? decFr : avg;
  if (pts.length < 2) return `<p class="note spx-leg">Il faut au moins deux séances avec du ${cricket ? 'Cricket' : 'X01'} pour tracer la courbe.</p>`;
  const W = 326, H = 200, L = 20, R = 20, top = 40, bot = 160;
  const vals = pts.map(p => p.avg);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
  const x = i => L + (i * (W - L - R)) / (pts.length - 1);
  const y = v => bot - ((v - lo) / (hi - lo)) * (bot - top);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.avg).toFixed(1)}`).join(' ');
  const dots = pts.map((p, i) => {
    const last = i === pts.length - 1;
    return `<rect x="${(x(i) - (last ? 6.5 : 5.5)).toFixed(1)}" y="${(y(p.avg) - (last ? 6.5 : 5.5)).toFixed(1)}" width="${last ? 13 : 11}" height="${last ? 13 : 11}" class="${last ? 'spx-pl' : 'spx-p'}"/>
      <text x="${x(i).toFixed(1)}" y="${(y(p.avg) - 12).toFixed(1)}" text-anchor="middle" class="spx-v">${fmt(p.avg)}</text>
      <text x="${x(i).toFixed(1)}" y="190" text-anchor="middle" class="spx-d">${dm(p.at)}</text>`;
  }).join('');
  const hits = pts.map((p, i) => `<a class="spx-hit" style="left:calc(${((x(i) / W) * 100).toFixed(2)}% - 22px)" href="${esc(p.href)}" aria-label="Ouvrir la séance du ${dm(p.at)} : ${cricket ? 'MPR' : 'moyenne'} ${fmt(p.avg)}"></a>`).join('');
  return `<div class="spx-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${cricket ? 'MPR' : 'Moyenne'} par séance"><line class="spx-ax" x1="8" x2="318" y1="${bot + 8}" y2="${bot + 8}"/>
      <polyline class="spx-ln" points="${line}"/>${dots}</svg>${hits}</div>
    <p class="note spx-leg">Une séance = un point · rouge = la dernière · un appui ouvre la soirée, ou la première partie de la séance</p>`;
}

// ------------------------------------------------------------------ blocs repliés « DÉTAILS »
const kp = (key, lab, value, cls = '') => `<div class="kpi ${cls}" data-k="${key}"><small>${lab}</small><b>${value}</b></div>`;

function scoreBlock(games, pid, st, ind) {
  if (!st.played) return '';
  const sum = `${shortLabel('first9').toLowerCase()} ${avg(st.first9)} · ${label('tons').toLowerCase()} ×${ind.tons} · ${label('worstVisit').toLowerCase()} ${ind.worstVisit ? ind.worstVisit.value : '—'}`;
  const body = `<div class="kpis">${kp('first9', label('first9'), avg(st.first9), 'wide')}${kp('tons', label('tons'), ind.tons, 'wide')}${kp('ton', label('ton'), st.ton)}${kp('ton40', label('ton40'), st.ton40)}
      ${kp('max', label('max'), st.max)}${kp('worstVisit', label('worstVisit'), ind.worstVisit ? ind.worstVisit.value : '—')}${kp('busts', label('busts'), st.busts)}</div>
    <p class="note">${esc(defOf('worstVisit'))}</p>
    <div class="sec"><span>Le plus de 1</span></div>${onesKpi(games, pid, st)}
    ${detailFold('sp-best', 'Meilleures volées suivantes', '2e à 11e', `${bestList(games, pid, 10, { skip: 1, date: dmTime })}<p class="note">La meilleure volée est dans les chiffres clés.</p>`)}
    ${detailFold('sp-worst', 'Pire volée de chaque partie', plural(st.perGame.length, 'partie', 'parties'), worstPerGame(st.perGame, dmTime))}`;
  return detailFold('sp-score', 'Score', sum, body);
}
function precisionBlock(st) {
  if (!st.played) return '';
  const seg = st.segments;
  const sum = `${label('bulls').toLowerCase()} ${seg[25][0] + seg[25][1]} · hors cible ${seg.total ? pct(seg.miss / seg.total) : '—'}`;
  const body = `<div class="kpis">${kp('t20', 'Triples 20', seg[20][2])}${kp('bulls', `${label('bulls')} (25 · 50)`, seg[25][0] + seg[25][1])}
      ${kp('misses', label('misses'), `${seg.miss}<small> / ${seg.total} fl.</small>`, 'wide')}</div><p class="note">${esc(defOf('misses'))}</p>`;
  return detailFold('sp-precision', 'Précision', sum, body);
}
/** Finition : plus grosse finition et manche la plus courte lues dans x01Indicators, comme les Records et la fiche (jamais playerStats.shortestLeg). */
function finishBlock(st, ind) {
  if (!st.played) return '';
  const fin = ind.bestFinish ? int(ind.bestFinish.value) : '—';
  const leg = ind.shortestLeg ? `${ind.shortestLeg.value}<small> fl.</small>` : '—';
  const sum = `${shortLabel('bestFinish').toLowerCase()} ${fin} · ${shortLabel('shortestLeg').toLowerCase()} ${ind.shortestLeg ? `${ind.shortestLeg.value} fl.` : '—'}`;
  const body = `<div class="kpis">${kp('bestFinish', label('bestFinish'), fin)}${kp('shortest', label('shortestLeg'), leg)}</div>
    <p class="note">${esc(defOf('bestFinish'))} ${esc(defOf('shortestLeg'))} La manche la plus courte ne compte que les départs de 301 et plus.</p>`;
  return detailFold('sp-finition', 'Finition', sum, body);
}
function defisBlock(games, pid) {
  const d = defisOf(games, pid);
  const body = d.n ? `<div class="kpis">${kp('defisOk', 'Défis réussis', `${d.ok}<small> / ${d.n}</small>`)}${kp('defisRate', 'Taux de réussite', pct(d.ok / d.n))}${kp('defisKo', 'Défis ratés', d.gages, 'wide')}</div>
    <p class="note">Défis tirés au sort pendant ses volées (option « Défis » au lancement).</p>` : '<p class="note">Aucun défi sur ces parties.</p>';
  return detailFold('sp-defis', 'Défis', d.n ? `${d.ok} réussis sur ${d.n}` : 'aucun', body);
}
function drinksBlockUi(games, pid) {
  const t = drinkTally(...games.map(g => g.drinks && g.drinks[pid]));
  const sum = t.units ? drinksText(t) : 'aucun';
  const lv = drinksBlock(games, pid);
  return detailFold('sp-verres', 'Verres', sum, lv || '<p class="note">Aucun verre compté sur ces parties.</p>');
}
function cricketUi(ckGames, pid) {
  const c = cricketPlayerStats(ckGames, pid);
  if (!c.played) return '';
  const sum = `${label('mpr')} ${decFr(c.mpr)} · ${c.marks} marques · ${c.won} / ${c.finished} gagnées${c.abandoned ? ` · ${plural(c.abandoned, 'abandon', 'abandons')}` : ''}`;
  return detailFold('sp-cricket', 'Cricket', sum, cricketBlock(pid, ckGames));
}
function boardBlock(st) {
  if (!st.played) return '';
  const pb = pickedBoard();
  const read = pb ? `<b>${pb}</b> : ${plural(countOf(st.segments, pb), 'impact', 'impacts')}` : 'Touchez une case de la cible pour lire le nombre d\'impacts.';
  const body = `${board(st.segments, { counts: true })}<p class="note spx-leg">Chiffre sur chaque secteur : impacts (simple, double, triple) ; au centre : le bull. Plus la case est foncée, plus elle a été touchée. ${read}</p>${sectorTable(st.segments)}`;
  return detailFold('sp-cible', 'Carte de chaleur', `${plural(st.segments.total, 'fléchette', 'fléchettes')} · ${st.segments.miss} à côté`, body);
}
function faceBlock(pid, st) {
  const heads = Object.entries(st.headToHead).sort((a, b) => b[1].played - a[1].played);
  if (!heads.length) return '';
  const list = heads.map(([oid, h]) => {
    const o = playerById(oid);
    return `<li><a class="h2h-row" href="#/face/${esc(pid)}/${esc(oid)}">${avatarHtml(o, 32)}<span class="nm ell b">${esc(o.name)}</span><span class="sc">${h.won} – ${h.lost}</span>${ico('chev')}</a></li>`;
  }).join('');
  return detailFold('sp-face', 'Face-à-face', plural(heads.length, 'adversaire', 'adversaires'), `<ul class="h2h">${list}</ul><p class="note">Victoires – défaites contre chacun. Un appui ouvre le détail du duel.</p>`);
}
function rankBlock(pid, f) {
  const all = applyFilters(allGames(), allCkGames(), f);
  const rows = rankPlayers(all.games, all.ckGames).filter(r => store.players.some(p => p.id === r.id && !p.remote));
  const me = rows.findIndex(r => r.id === pid);
  if (me < 0) return '';
  const lines = rows.map((r, i) => {
    const p = playerById(r.id);
    const detail = [r.x01.played ? `moy. ${avg(r.x01.average)}` : '', r.cricket.played ? `mpr ${decFr(r.cricket.mpr)}` : ''].filter(Boolean).join(' · ');
    return `<li class="${r.id === pid ? 'me' : ''}"><a href="#/stats/parties/${esc(r.id)}"><span class="rk">${i + 1}</span>${avatarHtml(p, 30)}<span class="nmc"><span class="nm ell">${esc(p.name)}</span><small>${esc(detail)}</small></span>
      <span class="meta2"><b>${r.won}</b><small>sur ${r.finished}${r.winRate !== null ? ` · ${pct(r.winRate)}` : ''}</small></span></a></li>`;
  }).join('');
  return detailFold('sp-classement', 'Classement', `${me + 1}${me ? 'e' : 'er'} sur ${rows.length}`, `<ol class="spx-rank">${lines}</ol><p class="note">Victoires sur les parties terminées (X01 et Cricket), avec les filtres de l'écran. Un appui ouvre les stats du joueur.</p>
    <a class="btn ghost" href="#/classement">${ico('stats')} CLASSEMENT PAR CHIFFRE <small>palmarès, tous les joueurs</small></a>`);
}
/** Records : seulement ce que les chiffres clés et les blocs Score / Finition ne montrent pas (meilleure moyenne, meilleur départ). */
function recordsBlock(pid) {
  const r = recordsOfPlayer(allGames(), pid);
  const items = [[label('bestAverage'), r.avg, avg], [`Meilleur départ (${label('first9').toLowerCase()})`, r.first9, avg]].filter(x => x[1] && x[1].value);
  if (!items.length) return '';
  const last = Math.max(...items.map(x => x[1].at));
  const lines = items.map(([lab, x, fmt]) => `<li><a href="${esc(refHref(x.ref))}"><span class="rl">${esc(lab)}</span><b>${fmt(x.value)}</b><small>${dm(x.at)}</small>${ico('chev')}</a></li>`).join('');
  const go = (k, l) => `<button type="button" class="btn ghost spx-go" data-act="sp-goto" data-arg="${k}">voir ${l} ${ico('chev')}</button>`;
  return detailFold('sp-records', 'Records', `${plural(items.length, 'record', 'records')} · dernier ${dm(last)}`, `<ul class="spx-recs">${lines}</ul>
    <p class="note">Depuis toujours. Meilleure moyenne, manche la plus courte et meilleur départ ne comptent que les départs de 301 et plus. Un appui ouvre la partie. Meilleure volée et plus grosse finition : dans les chiffres clés et les blocs ci-dessous.</p>
    <div class="spx-gos">${go('sp-score', 'SCORE')}${go('sp-finition', 'FINITION')}</div>`);
}
function badgesBlock(p) {
  const c = badgeCounts(p.id);
  const recent = recentRewards(p).slice(0, 6);
  const body = `${recent.length ? `<ul class="badges">${recent.map(rewardTile).join('')}</ul>` : '<p class="note">Pas encore de badge : ils arrivent avec les parties et les séances.</p>'}
    <a class="btn ghost" href="${profileHref(p.id, 'badges')}">${ico('trophy')} TOUS LES BADGES</a>`;
  return detailFold('sp-badges', 'Badges', `${c.got} / ${c.total} gagnés`, body);
}

/** Courbe d'un chiffre partie par partie (zoom, comparaison avec un autre joueur) et phrase de tendance : l'ancien onglet Parties du profil. */
function chartPartBlock(games, pid, st) {
  if (!st.played) return '';
  const body = `${summaryHtml(multiSummary(st), 'Pas encore de tendance nette sur la période (il faut au moins quatre parties).')}${chartBlock(games, pid, true)}`;
  return detailFold('sp-courbe-partie', 'Courbe partie par partie', 'tous les chiffres, zoom, comparaison', body);
}
/** Les chiffres qui se comparent, ce joueur et ses amis liés. */
function versusBlock(allGamesOfFilters, pid, ckGames) {
  const v = versusBody(allGamesOfFilters, pid, ckGames);
  return v ? detailFold('sp-versus', v.title, v.summary, v.body) : '';
}
/** Toutes les parties : l'historique complet (soirées, filtres, regrouper en soirée, supprimer), avec les parties de tous les joueurs. */
function allGamesBlock() {
  const n = [...store.games, ...store.ckGames].filter(g => !isShell(g)).length;
  if (!n) return '';
  return detailFold('sp-toutes', 'Toutes les parties', plural(n, 'partie', 'parties'), `<p class="note">Les parties de tous les joueurs, rangées par soirée ou par jour : filtres, regrouper des parties en soirée, tableau de bord d'une soirée, suppression.</p>
    <a class="btn ghost" href="#/historique">${ico('history')} OUVRIR L'HISTORIQUE COMPLET</a>`);
}

// ------------------------------------------------------------------ l'écran
function emptyState(p, f, hasAny) {
  if (!hasAny) {
    return `<div class="empty"><div class="big">AUCUNE PARTIE</div><p><span class="nm">${esc(p.name)}</span> n'a pas encore joué.</p>
      ${p.friend ? '' : `<a class="btn primary" href="#/nouvelle">NOUVELLE PARTIE</a>`}</div>`;
  }
  return `<div class="empty" data-empty="filtres"><div class="big">AUCUNE PARTIE</div><p>Aucune partie de <span class="nm">${esc(p.name)}</span> avec ces filtres.</p>
    <button type="button" class="btn primary" data-act="sf-reset">RÉINITIALISER LES FILTRES</button></div>`;
}

/** #/stats/parties : l'écran Stats › Parties du joueur choisi. */
export function statsPartiesScreen() {
  const p = pickedPlayer();
  if (!p) return `<div class="screen">${topBar('Stats · Parties', backFrom('#/stats'))}<div class="empty"><div class="big">AUCUN JOUEUR</div><a class="btn primary" href="#/joueur/nouveau">CRÉER UN JOUEUR</a></div></div>`;
  const pid = p.id;
  const f = currentFilters();
  const top = topBar('Stats · Parties', backFrom('#/stats'), playerPicker());
  const note = p.friend ? `<p class="note spx-ro">${ico('players')} Ami · lecture seule : ses parties, tes filtres.</p>` : '';
  const mineAll = [...allGames(), ...allCkGames()].filter(g => g.config.players.includes(pid));
  const flt = applyFilters(allGames(), allCkGames(), f, pid);
  const games = flt.games.filter(g => g.config.players.includes(pid));
  const ckGames = flt.ckGames.filter(g => g.config.players.includes(pid));
  const sheets = `${filtersSheet()}${playerSheet()}`;
  if (!games.length && !ckGames.length) {
    return `<div class="screen spx">${top}<div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${statsFilterBar()}${note}${emptyState(p, f, mineAll.length > 0)}<div class="spx-details">${allGamesBlock()}</div></div>${sheets}</div>`;
  }
  // Le Cricket est rattaché aux soirées comme au tableau de bord et à l'Historique (engine/soiree.js).
  const soireeOf = cricketSoireeMap(store.games, store.ckGames);
  const sessions = groupSessions([...games, ...ckGames], pid, soireeOf);
  const last = sessions[0];
  const cricketMode = f.start === 'cricket';
  // Habitude : mêmes filtres de départ et de source, mais pas de filtre de période ; la séance affichée en est exclue (engine/statsparties.js).
  const past = applyFilters(allGames(), allCkGames(), { ...f, period: 'tout' }, pid);
  const mine = list => list.filter(g => g.config.players.includes(pid));
  const figs = keyFigures({ games, ckGames, habitGames: mine(past.games), habitCkGames: mine(past.ckGames), pid, start: f.start, soireeOf });
  const keyInfo = infoToggle('sp-i-cles', `La grande valeur porte sur les parties des filtres de l'écran. Dessous : la dernière séance comparée à ton habitude (▲ mieux, ▼ moins bien), puis l'habitude elle-même. Un appui ouvre la fiche du chiffre.${cricketMode ? ' Au filtre Cricket, ce sont les chiffres du Cricket.' : f.start === 'tous' ? ' Victoires : X01 et Cricket ensemble ; les autres chiffres : le X01.' : ' Départ choisi : le X01 de ce départ seulement.'}`, { title: 'Chiffres clés' });
  const habInfo = infoToggle('sp-i-habitude', esc(defOf('habit')), { row: true, title: 'Habitude : c\'est quoi ?' });
  const curveInfo = infoToggle('sp-i-courbe', `Chaque point est une séance (une soirée, ou les parties d'un même jour) : ${cricketMode ? 'le MPR de ses parties de Cricket' : 'la moyenne / 3 fl. de ses parties de X01'}. Les 7 dernières séances des filtres ; le point rouge est la plus récente. Un appui ouvre la soirée, ou la première partie de la séance (pour un ami : toujours la première partie).`, { title: 'Courbe' });
  const st = playerStats(games, pid);
  const ind = x01Indicators(x01Sources('p', { games }, pid), pid);
  const x01Details = cricketMode ? [] : [scoreBlock(games, pid, st, ind), precisionBlock(st), finishBlock(st, ind), defisBlock(games, pid), drinksBlockUi(games, pid)];
  // Au filtre Cricket, les tuiles portent déjà tous les chiffres du bloc Cricket : il ne revient pas.
  const details = [...x01Details, cricketMode ? '' : chartPartBlock(games, pid, st), cricketMode ? '' : cricketUi(ckGames, pid), cricketMode ? '' : boardBlock(st), faceBlock(pid, st), cricketMode ? '' : versusBlock(flt.games, pid, f.start === 'tous' ? flt.ckGames : []), rankBlock(pid, f), cricketMode ? '' : recordsBlock(pid), badgesBlock(p), allGamesBlock()].join('');
  const curveTitle = cricketMode ? 'MPR par séance' : 'Moyenne par séance';
  return `<div class="screen spx" data-player="${esc(pid)}">${top}
    <div class="pad">${sessionBannerHtml(Date.now(), { count: false })}${statsFilterBar()}${note}
      ${lastCard(last, pid)}${previous(sessions.slice(1), pid)}
      ${keyInfo.wrap(`<div class="sec"><span>Chiffres clés</span>${keyInfo.btn}</div>`)}
      <div class="kgrid spx-grid">${figs.map(x => tile(x, pid)).join('')}</div>
      ${habInfo.wrap(habInfo.btn)}
      <div class="sec"><span>Courbe</span></div>
      <section class="card2 spx-curve" data-block="courbe"><div class="sx-fold" data-fold="sp-i-courbe"><h2><span>${curveTitle}</span>${curveInfo.btn}</h2>${curveInfo.body}${curve(sessionAverages(sessions, pid, { cricket: cricketMode, friend: !!p.friend }), { cricket: cricketMode })}</div></section>
      <div class="sec"><span>Détails</span></div>
      <div class="spx-details">${details}</div>
      <div class="spx-foot"></div>
    </div>${sheets}</div>`;
}

export const actions = {
  'sp-last'() { sp.lastOpen = !sp.lastOpen; refresh(); },
  'sp-more'() { sp.more = true; refresh(); },
  // « voir SCORE / FINITION » : ouvre le bloc et s'y rend.
  'sp-goto'(key) {
    openFold(key);
    refresh();
    requestAnimationFrame(() => { const el = document.querySelector(`.sx-fold[data-fold="${key}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); });
  },
};
