// Lot 7.8 (dans l'appli depuis la 0.8.0) : refonte des Stats et classement global des joueurs.
// - Stats d'un joueur : chiffres regroupés (Score, Finition, Volées, Résultats), explications derrière une icône (i),
//   courbe de n'importe quel chiffre partie par partie (une partie = un point, jours séparés, zoom ×1 à ×8 et
//   défilement horizontal), meilleures volées et pire volée de chaque partie repliées.
// - Classement (#/classement) : palmarès (le meilleur et le pire de chaque chiffre) et classement complet par chiffre.
// Tout est recalculé depuis les fléchettes (engine/stats.js), comme les Stats actuelles.
import { modeBand } from '../../modeband.js';
import { store, playerById, allGames, allCkGames, profilePlayer } from '../../store.js';
import { esc, ico, topBar, avg, pct, int, plural, when, OUT_SHORT } from '../../dom.js';
import { avatarHtml } from '../../avatars.js';
import { playerStats, inPeriod, gameState } from '../../../engine/stats.js';
import { drinkTally, averageByDrinks } from '../../../engine/alcohol.js';
import { refresh, backFrom, go } from '../../nav.js';
import { label, shortLabel, defOf } from '../../../engine/glossary.js';
import { board, countOf, tally, currentPeriod, pickedBoard } from '../stats.js';
import { gameDefis } from '../../../engine/defis.js';
import { cricketPlayerStats } from '../../../engine/cricket.js';
import { onesOf } from '../../../engine/soiree.js';
import { VERSUS_METRICS, versusOf, formOfEvening, eveningText, summaryLine } from '../../../engine/evolution.js';
import { trend } from '../../../engine/trends.js';
import { summaryHtml, arrow } from '../../evolution.js';
import { setPickedPlayer } from '../../statsui.js';

const dec1 = v => (v === null || v === undefined || Number.isNaN(v) ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
const DAYS = ['DIM.', 'LUN.', 'MAR.', 'MER.', 'JEU.', 'VEN.', 'SAM.'];

/**
 * Chiffres : `game` (valeur d'une partie, pour la courbe ; absent = pas de courbe), `all` (sur la période, pour le
 * classement), `fmt`, `dir` (1 : plus haut = mieux ; 0 : ni mieux ni pire, les verres), `info` (explication).
 */
export const METRICS = Object.freeze([
  { k: 'average', label: label('average'), fmt: avg, dir: 1, game: s => s.average, all: s => s.average, info: defOf('average') },
  { k: 'first9', label: label('first9'), chip: '9 premières fléchettes', fmt: avg, dir: 1, game: s => s.first9, all: s => s.first9, info: defOf('first9') },
  { k: 'winRate', label: label('won'), fmt: pct, dir: 1, all: s => (s.finished ? s.won / s.finished : null), info: defOf('winRate') },
  { k: 'bestVisit', label: label('bestVisit'), fmt: int, dir: 1, game: s => s.bestVisit, all: s => s.bestVisit, info: defOf('bestVisit') },
  { k: 'worstVisit', label: label('worstVisit'), fmt: int, dir: 1, game: s => s.worstVisit,
    all: s => (s.perGame.length ? s.perGame.reduce((n, r) => n + r.worst, 0) / s.perGame.length : null), allFmt: dec1, unit: 'moy. par partie',
    info: `${defOf('worstVisit')} Au classement : moyenne de la pire volée de chaque partie.` },
  { k: 'tripleRate', label: label('tripleRate'), fmt: pct, dir: 1, pct: true, game: s => s.tripleRate, all: s => s.tripleRate, info: defOf('tripleRate') },
  { k: 'checkoutRate', label: label('checkoutRate'), fmt: pct, dir: 1, pct: true, game: s => s.checkoutRate, all: s => s.checkoutRate, info: defOf('checkoutRate') },
  { k: 'doubleHitRate', label: label('doubleHitRate'), fmt: pct, dir: 1, pct: true, game: s => s.doubleHitRate, all: s => s.doubleHitRate, info: defOf('doubleHitRate') },
  { k: 'tons', label: label('tons'), fmt: dec1, dir: 1, game: s => s.ton + s.ton40 + s.max, all: s => (s.played ? (s.ton + s.ton40 + s.max) / s.played : null),
    gameFmt: int, unit: '/ partie', info: 'Volées de 100 et plus (180 compris). Au classement : par partie jouée.' },
  { k: 'busts', label: label('busts'), fmt: dec1, dir: -1, game: s => s.busts, gameFmt: int, all: s => (s.played ? s.busts / s.played : null), unit: '/ partie',
    info: 'Volées en bust (le reste repasse au-dessus de zéro, ou à 1 en sortie double). Moins il y en a, mieux c\'est. Au classement : par partie jouée.' },
  { k: 'max', label: label('max'), fmt: int, dir: 1, all: s => s.max, info: 'Nombre de 180 sur la période.' },
  { k: 'bestFinish', label: label('bestFinish'), fmt: int, dir: 1, all: s => s.bestFinish, info: defOf('bestFinish') },
  // Lot 7.8 (retours du 20/11) : le classement « le plus de 1 » ; son détenteur est le roi des uns (KPI des stats).
  { k: 'ones', label: label('ones'), fmt: int, dir: 0, top: 'ROI DES UNS (PÉRIODE)', game: s => onesOf(s), gameFmt: int, all: s => onesOf(s),
    info: 'Fléchettes tombées dans le 1 (simple, double ou triple) sur la période. Le premier du classement est le roi des uns. Ni mieux ni pire… en théorie.' },
  // 0.11.1 : défis réussis sur la période (classement et palmarès).
  { k: 'defis', label: 'Défis réussis', fmt: int, dir: 1, game: (s, g, id) => defisOf([g], id).ok, gameFmt: int, all: (s, games, id) => { const d = defisOf(games, id); return d.n ? d.ok : null; },
    info: 'Défis tirés au sort pendant ses volées et réussis sur la période (parties lancées avec l\'option « Défis »).' },
  // 0.11.2 : verres de 25 cl et pintes comptés à part ailleurs ; pour une courbe ou un classement, un seul nombre : le volume.
  { k: 'drinks', label: 'Volume bu', fmt: int, dir: 0, game: (s, g, id) => Math.round(drinkTally(g.drinks && g.drinks[id]).liters * 100),
    all: (s, games, id) => (s.played ? Math.round(drinkTally(...games.map(g => g.drinks && g.drinks[id])).liters * 100 / s.played) : null),
    gameFmt: int, unit: 'cl / partie', info: 'Ce qui a été bu pendant les parties, en centilitres (un verre : 25 cl, une pinte : 50 cl). Au classement : par partie jouée. Ni mieux ni pire.' },
]);
const metric = k => METRICS.find(m => m.k === k) || METRICS[0];

// ------------------------------------------------------------------ état de l'écran
const ui = {
  info: new Set(),     // explications ouvertes (clés)
  folds: new Set(['pp-courbe']), // sections dépliées (0.24.0 : la courbe du profil d'office)
  metric: 'average',   // chiffre de la courbe
  zoom: 1,             // ×1, ×2, ×4, ×8
  point: null,         // partie touchée sur la courbe (identifiant)
  rank: 'average',     // chiffre du classement complet
  compare: null,       // lot 9 : joueur comparé sur la courbe (identifiant), ou null
};
/** Sommaire de maquette : état préparé. */
export function presetStats2(state = {}) {
  Object.assign(ui, { info: new Set(), metric: 'average', zoom: 1, point: null, rank: 'average', compare: null }, state);
  if (state.info) ui.info = new Set(state.info);
  ui.folds = new Set(['pp-courbe', ...(state.folds || [])]); // 0.24.0 : la courbe du profil ouverte d'office
}

const infoBtn = key => `<button type="button" class="ibtn" data-act="v2-info" data-arg="${key}" aria-pressed="${ui.info.has(key)}" aria-label="Explication">${ico('info')}</button>`;
const infoBox = (key, html) => (ui.info.has(key) ? `<p class="infobox" role="note">${html}</p>` : '');
const sec = (title, key, extra = '') => `<div class="sec">${title}${extra}${key ? infoBtn(key) : ''}</div>`;

function fold(key, title, count, body) {
  const open = ui.folds.has(key);
  return `<button type="button" class="fold" data-act="v2-fold" data-arg="${key}" aria-expanded="${open}">
      <span>${title}</span><span class="n">${count}</span>${ico(open ? 'up' : 'down')}</button>
    ${open ? `<div class="fold-body">${body}</div>` : ''}`;
}

const tabs = active => `<div class="pad tabs2"><div class="seg">
    <a href="#/stats" role="button" aria-pressed="${active === 'joueur'}">Stats</a>
    <a href="#/classement" role="button" aria-pressed="${active === 'classement'}">Classement</a>
    <a href="#/honneur" role="button" aria-pressed="false">Honneur</a></div></div>`;

// Lot 9.2 : parties locales, en ligne, ou toutes (le choix n'apparaît qu'une fois une partie en ligne jouée).
let source = 'tout';
export const presetSource = v => { source = v; };
const bySource = games => (source === 'local' ? games.filter(g => !g.online) : source === 'ligne' ? games.filter(g => g.online) : games);
const periodSeg = () => {
  const p = currentPeriod();
  const b = (v, l) => `<button type="button" data-act="period" data-arg="${v}" aria-pressed="${p === v}">${l}</button>`;
  const hasOnline = allGames().some(g => g.online) || allCkGames().some(g => g.online);
  const o = (v, l) => `<button type="button" data-act="stats-source" data-arg="${v}" aria-pressed="${source === v}">${l}</button>`;
  return `<div class="seg">${b('7j', '7 jours')}${b('30j', '30 jours')}${b('tout', 'Tout')}</div>${hasOnline ? `<div class="seg" style="margin-top:6px" role="group" aria-label="Parties">${o('tout', 'Toutes')}${o('local', 'Locales')}${o('ligne', 'En ligne')}</div>` : ''}`;
};

// ------------------------------------------------------------------ courbe
/** Parties du joueur sur la période (de la plus ancienne à la plus récente), avec la valeur du chiffre `m`. */
function series(games, pid, m, cmp = null) {
  // Lot 9 : avec un joueur comparé, les parties de l'un ou de l'autre ; v (joueur) et v2 (comparé), null s'il n'y a pas joué.
  const val = (g, id) => (g.config.players.includes(id) ? m.game(playerStats([g], id), g, id) : null);
  return games.filter(g => g.config.players.includes(pid) || (cmp && g.config.players.includes(cmp))).sort((a, b) => a.startedAt - b.startedAt)
    .map(g => ({ g, v: val(g, pid), v2: cmp ? val(g, cmp) : null }));
}

const dayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function chart(pts, m, pid) {
  const vals = pts.filter(p => p.v !== null && p.v !== undefined);
  if (vals.length < 2) return '<p class="note">Il faut au moins deux parties avec ce chiffre sur la période pour tracer la courbe.</p>';
  const scale = v => (m.pct ? v * 100 : v);
  const H = 196, T = 26, B = 22, VIEW = 326; // VIEW : largeur visible (px CSS) de la zone de tracé
  const n = pts.length;
  const base = Math.max(8, (VIEW - 24) / Math.max(1, n - 1));
  const step = base * ui.zoom;
  const W = Math.max(VIEW, 12 + (n - 1) * step + 12);
  const xs = i => 12 + i * step;
  const ys = vals.map(p => scale(p.v));
  const ys2 = pts.filter(p => p.v2 !== null && p.v2 !== undefined).map(p => scale(p.v2));
  let lo = Math.min(...ys, ...ys2), hi = Math.max(...ys, ...ys2);
  if (m.pct) { lo = 0; hi = 100; } else {
    const pad = Math.max(2, (hi - lo) * 0.12);
    lo = Math.max(0, Math.floor((lo - pad) / 5) * 5); hi = Math.ceil((hi + pad) / 5) * 5;
    if (hi === lo) hi = lo + 5;
  }
  const y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [];
  const span = hi - lo, stepT = span > 120 ? 50 : span > 60 ? 20 : span > 25 ? 10 : 5;
  for (let v = Math.ceil(lo / stepT) * stepT; v <= hi; v += stepT) ticks.push(v);
  // Jours : séparateur et date au début de chaque journée (si la place le permet).
  const days = [];
  pts.forEach((p, i) => {
    const k = dayKey(p.g.startedAt);
    if (!days.length || days[days.length - 1].k !== k) days.push({ k, i0: i, i1: i, at: p.g.startedAt });
    else days[days.length - 1].i1 = i;
  });
  const dayMarks = days.map((d, j) => {
    const x0 = j ? (xs(d.i0) + xs(days[j - 1].i1)) / 2 : 0;
    const x1 = j < days.length - 1 ? (xs(d.i1) + xs(days[j + 1].i0)) / 2 : W;
    const dt = new Date(d.at);
    const count = d.i1 - d.i0 + 1;
    // Largeur d'un caractère de Martian Mono à 10 px ≈ 6,6 px (+ espacement) : on prend l'étiquette la plus longue qui tient.
    const fits = t => t.length * 7 + 8 <= x1 - x0;
    const dd = `${dt.getDate()}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = [`${DAYS[dt.getDay()]} ${dd} ·${count}`, `${DAYS[dt.getDay()]} ${dd}`, dd, `${dt.getDate()}`].find(fits) || '';
    return `${j ? `<line class="day" x1="${x0.toFixed(1)}" x2="${x0.toFixed(1)}" y1="${T - 18}" y2="${H - B}"/>` : ''}
      ${j % 2 ? `<rect class="dayband" x="${x0.toFixed(1)}" y="${T - 18}" width="${(x1 - x0).toFixed(1)}" height="${H - B - T + 18}"/>` : ''}
      ${label ? `<text class="dl" x="${((x0 + x1) / 2).toFixed(1)}" y="${T - 7}" text-anchor="middle">${label}</text>` : ''}`;
  }).join('');
  const meanV = ys.reduce((a, b) => a + b, 0) / ys.length;
  const line = pts.map((p, i) => (p.v === null || p.v === undefined ? null : `${xs(i).toFixed(1)},${y(scale(p.v)).toFixed(1)}`)).filter(Boolean).join(' ');
  const sel = ui.point;
  // Version 0.8.1 : la valeur écrite à côté des points (demande de Guillaume) ; quand les points sont serrés, un sur
  // `every` (le dernier et celui touché toujours) — zoomer les montre tous.
  const every = Math.max(1, Math.ceil(30 / step));
  const has = v => v !== null && v !== undefined;
  const line2 = pts.map((p, i) => (has(p.v2) ? `${xs(i).toFixed(1)},${y(scale(p.v2)).toFixed(1)}` : null)).filter(Boolean).join(' ');
  const dots = pts.map((p, i) => {
    if (!has(p.v) && !has(p.v2)) return '';
    const on = p.g.id === sel;
    const cx = xs(i);
    const r = ui.zoom >= 4 ? 4.5 : 3.5;
    const hit = Math.max(14, Math.min(40, step));
    const label = i % every === 0 || i === n - 1 || on;
    let out = '';
    if (has(p.v)) {
      const cy = y(scale(p.v));
      out += `<rect class="pt${on ? ' on' : ''}" x="${(cx - r).toFixed(1)}" y="${(cy - r).toFixed(1)}" width="${2 * r}" height="${2 * r}"/>
      ${label ? `<text class="pv${on ? ' on' : ''}" x="${cx.toFixed(1)}" y="${(cy - 8).toFixed(1)}" text-anchor="middle">${(m.gameFmt || m.fmt)(p.v)}</text>` : ''}`;
    }
    // Lot 9 : joueur comparé — carré creux, valeur sous le point.
    if (has(p.v2)) {
      const cy = y(scale(p.v2));
      out += `<rect class="pt2" x="${(cx - r + 0.75).toFixed(1)}" y="${(cy - r + 0.75).toFixed(1)}" width="${2 * r - 1.5}" height="${2 * r - 1.5}"/>
      ${label ? `<text class="pv2" x="${cx.toFixed(1)}" y="${(cy + 15).toFixed(1)}" text-anchor="middle">${(m.gameFmt || m.fmt)(p.v2)}</text>` : ''}`;
    }
    return `${out}<rect x="${(cx - hit / 2).toFixed(1)}" y="${T - 18}" width="${hit.toFixed(1)}" height="${H - T + 18}" fill="transparent" data-act="v2-point" data-arg="${esc(p.g.id)}"/>`;
  }).join('');
  const axis = `<svg class="chart2 axis" viewBox="0 0 34 ${H}" width="34" height="${H}" aria-hidden="true">
    ${ticks.map(v => `<text x="30" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${v}${m.pct ? '' : ''}</text>`).join('')}
    ${m.pct ? `<text x="30" y="${T - 7}" text-anchor="end">%</text>` : ''}</svg>`;
  const plot = `<svg class="chart2" viewBox="0 0 ${W.toFixed(0)} ${H}" width="${W.toFixed(0)}" height="${H}" role="img" aria-label="${esc(m.label)} partie par partie">
    ${dayMarks}
    ${ticks.map(v => `<line class="ax" x1="0" x2="${W.toFixed(0)}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`).join('')}
    <line class="mean" x1="0" x2="${W.toFixed(0)}" y1="${y(meanV).toFixed(1)}" y2="${y(meanV).toFixed(1)}"/>
    ${line2 ? `<polyline class="ln2" points="${line2}"/>` : ''}<polyline class="ln" points="${line}"/>${dots}
  </svg>`;
  return `<div class="chartbox">${axis}<div class="chscroll" data-hscroll="${esc(`courbe:${pid}`)}">${plot}</div></div>
    <div class="chlegend"><span><i class="lg-ln"></i> ${ui.compare ? `<span class="nm">${esc(playerById(pid).name)}</span>` : 'partie par partie'}</span>${ui.compare ? `<span><i class="lg-ln2"></i> <span class="nm">${esc(playerById(ui.compare).name)}</span></span>` : ''}<span><i class="lg-mean"></i> moyenne ${m.pct ? `${Math.round(meanV)} %` : dec1(meanV)}</span><span>${plural(n, 'partie', 'parties')} · ${plural(days.length, 'jour', 'jours')}</span></div>`;
}

function chartBlock(games, pid, inFold = false) {
  const m = metric(ui.metric);
  // Lot 9 : comparer avec un autre joueur (deux courbes sur le même graphique).
  const others = [...new Set(games.flatMap(g => g.config.players))].filter(id => id !== pid && store.players.some(p => p.id === id && !p.archived && !p.remote));
  if (ui.compare === pid || (ui.compare && !others.includes(ui.compare))) ui.compare = null;
  const pts = series(games, pid, m, ui.compare);
  const chip = x => `<button type="button" class="chip2" data-act="v2-metric" data-arg="${x.k}" aria-pressed="${x.k === m.k}">${esc(x.chip || x.label)}</button>`;
  const z = ui.zoom;
  const zoom = `<div class="zoom" role="group" aria-label="Zoom">
      <button type="button" data-act="v2-zoom" data-arg="out" ${z <= 1 ? 'disabled' : ''} aria-label="Dézoomer">${ico('zoomout')}</button>
      <b>×${z}</b>
      <button type="button" data-act="v2-zoom" data-arg="in" ${z >= 8 ? 'disabled' : ''} aria-label="Zoomer">${ico('zoomin')}</button></div>`;
  const picked = pts.find(p => p.g.id === ui.point);
  const read = picked
    ? `<a class="chread" href="#/partie/${esc(picked.g.id)}"><span><b>${when(picked.g.startedAt)}</b><small>${picked.g.config.startScore} · ${OUT_SHORT[picked.g.config.outMode]} · ${plural(picked.g.config.players.length, 'joueur', 'joueurs')}</small></span>
        <span>${esc(m.label)} <b>${(m.gameFmt || m.fmt)(picked.v)}</b></span>${ico('chev')}</a>`
    : '<p class="note center">Touchez un point pour lire la partie (heure, chiffre) et l\'ouvrir.</p>';
  return `${inFold ? `<div class="pvhint">${infoBtn('courbe')}<span>Un point par partie ; touchez-en un pour l\'ouvrir.</span></div>` : sec('Courbe', 'courbe')}
    ${infoBox('courbe', 'Chaque point est une partie, dans l\'ordre où elles ont été jouées : plusieurs parties du même soir ne s\'entassent plus. Les jours sont séparés par un filet et une bande grisée. La valeur est écrite au-dessus des points ; quand ils sont serrés, un sur deux ou trois : zoomez (×2 à ×8) pour les voir tous, puis faites glisser la courbe du doigt.')}
    <div class="chips2">${METRICS.filter(x => x.game).map(chip).join('')}</div>
    <div class="chtools"><span class="small dim caps">${esc(m.label)}${m.pct ? ' (%)' : ''}</span>${zoom}</div>
    ${chart(pts, m, pid)}
    ${others.length ? `<div class="cmp"><span class="small dim caps">Comparer avec</span><div class="chips2">
      <button type="button" class="chip2" data-act="v2-compare" data-arg="" aria-pressed="${!ui.compare}">PERSONNE</button>
      ${others.map(id => { const q = playerById(id); return `<button type="button" class="chip2 pc" data-act="v2-compare" data-arg="${esc(id)}" aria-pressed="${ui.compare === id}">${avatarHtml(q, 20)}<span class="nm">${esc(q.name)}</span></button>`; }).join('')}</div></div>` : ''}
    ${read}`;
}

// ------------------------------------------------------------------ lot 9 : la moyenne au fil des verres
/** Barres : moyenne du joueur selon le nombre de verres déjà bus quand il lance (0, 1, 2, 3, 4, 5 et +). */
export function drinksLevelsHtml(lv) {
  const shown = lv.levels.filter(L => L.darts);
  const max = Math.max(1, ...shown.map(L => L.average));
  const sober = lv.sober;
  return `<ul class="dlev">${lv.levels.map(L => {
    if (!L.darts) return `<li class="none"><span class="lb">${esc(L.label)}</span><span class="bar"></span><b>—</b></li>`;
    const d = sober !== null && L.level > 0 && L.darts >= 9 ? L.average - sober : null;
    return `<li class="${L.level === lv.best ? 'best' : ''}${L.darts < 9 ? ' few' : ''}"><span class="lb">${esc(L.label)}</span>
      <span class="bar"><i style="width:${Math.round((L.average / max) * 100)}%"></i></span><b>${dec1(L.average)}</b>
      <small>${d === null ? `${L.visits} vol.` : `${d >= 0 ? '+' : '−'}${dec1(Math.abs(d))}`}</small></li>`;
  }).join('')}</ul>`;
}
/** Phrase du meilleur niveau et de l'écart après 4 verres et plus (rien si trop peu de volées). */
export function drinksLevelsLine(lv) {
  const parts = [];
  if (lv.best !== null) parts.push(`Meilleur niveau : <b>${esc(lv.levels[lv.best].label)}</b> (${dec1(lv.levels[lv.best].average)})`);
  const heavy = lv.levels.slice(4).reduce((a, L) => ({ darts: a.darts + L.darts, points: a.points + L.points }), { darts: 0, points: 0 });
  if (lv.sober !== null && heavy.darts >= 9) {
    const d = (heavy.points / heavy.darts) * 3 - lv.sober;
    parts.push(`à partir de 4 verres : <b>${d >= 0 ? '+' : '−'}${dec1(Math.abs(d))} points</b> par rapport à jeun`);
  }
  return parts.length ? `<p class="note">${parts.join(' ; ')}.</p>` : '';
}
export function drinksBlock(games, pid) {
  const mine = games.filter(g => g.config.players.includes(pid));
  if (!mine.some(g => (g.drinks && g.drinks[pid] && g.drinks[pid].length) || (g.drinksBefore && g.drinksBefore[pid]))) return '';
  const lv = averageByDrinks(mine.map(g => ({ state: gameState(g), game: g })), pid);
  return `${sec('Au fil des verres', 'verres')}
    ${infoBox('verres', 'Moyenne sur 3 fléchettes selon le nombre de verres déjà bus au moment de lancer (ceux de la soirée avant la partie compris ; une pinte compte pour 2). À droite : l\'écart avec la moyenne à jeun (ou le nombre de volées s\'il y en a trop peu). En gras : le niveau où il joue le mieux (9 fléchettes au moins).')}
    ${drinksLevelsHtml(lv)}${drinksLevelsLine(lv)}`;
}

// ------------------------------------------------------------------ volées repliées
function visitsOf(games, pid) {
  const out = [];
  for (const g of games) {
    const p = g.config.players.indexOf(pid);
    if (p < 0) continue;
    for (const v of gameState(g).visits) if (v.player === p) out.push({ g, v });
  }
  return out;
}

/** Meilleures volées : `skip` volées passées (celle déjà en tuile), `date` : format de la date (par défaut `when`). */
export function bestList(games, pid, n = 10, { skip = 0, date = when } = {}) {
  const top = visitsOf(games, pid).sort((a, b) => b.v.scored - a.v.scored || b.g.startedAt - a.g.startedAt).slice(skip, skip + n);
  return `<ol class="vlist" start="${skip + 1}">${top.map((x, i) => `<li><a href="#/partie/${esc(x.g.id)}"><span class="rk">${skip + i + 1}</span><b class="sc">${x.v.scored}</b>
      <span class="dl">${date(x.g.startedAt)}</span><span class="g">${x.g.config.startScore}</span>${ico('chev')}</a></li>`).join('')}</ol>`;
}

export function worstPerGame(rows, date = when) {
  return `<ul class="worst">${rows.slice(0, 30).map(r => `<li><a href="#/partie/${esc(r.gameId)}"><span class="d">${date(r.at)}</span><span class="g">${r.startScore}</span>
      <span class="w"><small>PIRE</small><b>${r.worst}</b></span><span class="bv"><small>MEILL.</small><b>${r.best}</b></span>${ico('chev')}</a></li>`).join('')}</ul>
    ${rows.length > 30 ? '<p class="note">Les 30 parties les plus récentes de la période.</p>' : ''}`;
}

/** Secteurs les plus touchés : tableau S / D / T / total (les 8 premiers, puis le bull). */
export function sectorTable(seg) {
  const rows = [];
  for (let i = 1; i <= 20; i++) rows.push({ k: String(i), s: seg[i][0], d: seg[i][1], t: seg[i][2] });
  rows.sort((a, b) => (b.s + b.d + b.t) - (a.s + a.d + a.t));
  const top = rows.slice(0, 8);
  const bull = { k: 'BULL', s: seg[25][0], d: seg[25][1], t: null };
  const tr = r => `<tr><th>${r.k}</th><td>${r.s}</td><td>${r.d}</td><td>${r.t ?? '—'}</td><td><b>${r.s + r.d + (r.t || 0)}</b></td></tr>`;
  return `<table class="sectab"><thead><tr><th>Secteur</th><th>S</th><th>D</th><th>T</th><th>Total</th></tr></thead>
    <tbody>${top.map(tr).join('')}${tr(bull)}</tbody></table>`;
}

// ------------------------------------------------------------------ écran Stats (joueur)
/** Lot 10 : chiffres du Cricket du joueur sur la période (à part des chiffres X01), ou '' s'il n'en a pas joué. */
export function cricketBlock(pid, ckGames = bySource(inPeriod(allCkGames(), currentPeriod()))) {
  const c = cricketPlayerStats(ckGames, pid);
  if (!c.played) return '';
  const mpr = c.mpr === null ? '—' : (Math.round(c.mpr * 100) / 100).toFixed(2).replace('.', ',');
  return `${sec('Cricket', 'cricket')}
    ${infoBox('cricket', '<b>MPR</b> : marques par volée de 3 fléchettes (celles qui ferment une cible et celles qui rapportent des points). <b>Meilleure volée</b> : le plus de marques en une volée (9 au plus). Une volée pas finie ne compte pas. Le Cricket est compté à part : ses marques et son MPR n\'entrent dans aucun chiffre du X01 (moyenne, volées, finitions). Seuls le taux de victoire de Stats › Parties (sans filtre de départ) et le classement comptent les deux jeux.')}
    <div class="kpis"><div class="kpi" data-k="ckmpr"><small>MPR</small><b>${mpr}</b></div><div class="kpi" data-k="ckwon"><small>Victoires</small><b>${c.won}<small> / ${c.finished}</small></b></div>
      <div class="kpi" data-k="ckbest"><small>Meilleure volée</small><b>${c.best}<small> marques</small></b></div><div class="kpi" data-k="ckdarts"><small>Fléchettes</small><b>${c.darts}</b></div></div>
    ${c.abandoned ? `<p class="note">${plural(c.abandoned, 'partie abandonnée', 'parties abandonnées')} : hors des victoires et de leur total.</p>` : ''}`;
}

/**
 * Lot 10 (étape 5) : joueurs du sélecteur des stats — moi d'abord, puis mes amis, puis les joueurs du téléphone (les
 * archivés seulement s'ils ont joué). Jamais les joueurs distants (adversaires en ligne, joueurs des téléphones d'amis).
 */
export function statsPlayers() {
  const me = profilePlayer();
  const played = id => allGames().some(g => g.config.players.includes(id)) || allCkGames().some(g => g.config.players.includes(id));
  const pool = store.players.filter(p => !p.remote && (!p.archived || played(p.id)));
  const rank = p => (me && p.id === me.id ? 0 : p.friend ? 1 : 2);
  return pool.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(x => x.p);
}

/**
 * 0.24.0 (profil des joueurs, choix de Guillaume : profil A) : #/stats et #/stats/<id> ouvrent l'onglet Parties du profil
 * (#/joueur/<id>/parties) ; sans joueur choisi, le mien (sinon le premier). Les anciens liens restent bons.
 */
export function stats2Screen(id) {
  const players = statsPlayers(); // lot 10 : moi, mes amis, puis les joueurs du téléphone (adversaires en ligne à part)
  if (!players.length) return `<div class="screen">${topBar('Stats', '#/')}<div class="empty"><div class="big">AUCUN JOUEUR</div></div></div>`;
  const me = profilePlayer();
  const pid = id && store.players.some(p => p.id === id) ? id : me && players.some(p => p.id === me.id) ? me.id : players[0].id;
  setPickedPlayer(pid); // lot C1b : #/stats/<joueur> ouvre Stats › Parties sur ce joueur
  go('#/stats/parties', { replace: true });
  return '';
}

/** Blocs repliables de l'onglet Parties (0.24.0) : la courbe est ouverte d'office, le reste comme on l'a laissé. */
const pfold = (key, title, sub, body) => (body ? fold(key, `<span class="ft">${title}</span>${sub ? `<small class="fsub">${sub}</small>` : ''}`, '', body) : '');

/**
 * 0.24.0 : onglet Parties du profil — les chiffres de l'ancien écran Stats d'un joueur, rangés : période, chiffres clés
 * toujours visibles, puis des blocs repliables (score et volées, précision, finition, défis, courbe, meilleures et pires
 * volées, face-à-face, verres, Cricket, carte). Records et badges : onglets Résumé et Badges.
 */
// ------------------------------------------------------------------ lot 9.6 B4 : ce qui se compare entre joueurs
/** Résumé en clair : moyenne, busts et meilleure volée, partie après partie sur la période. */
function multiSummary(st) {
  const tl = [...st.timeline].sort((a, b) => a.at - b.at).map(x => x.average);
  const pg = [...st.perGame].reverse();
  return summaryLine([
    { short: 'ta moyenne', t: trend(tl, 1) },
    { short: 'les busts', t: trend(pg.map(x => x.busts), -1) },
    { short: 'ta meilleure volée', t: trend(pg.map(x => x.best), 1) },
  ]);
}

/** Parties de la dernière soirée du joueur (même soirée, sinon même jour que sa dernière partie). */
export function lastEvening(games, pid) {
  const mine = games.filter(g => g.config.players.includes(pid)).sort((a, b) => b.startedAt - a.startedAt);
  if (!mine.length) return [];
  const last = mine[0];
  const day = t => new Date(t).toDateString();
  return mine.filter(g => (last.soiree ? g.soiree === last.soiree : !g.soiree && day(g.startedAt) === day(last.startedAt)));
}

/**
 * Forme du soir : moyenne de sa dernière soirée contre son habitude (engine/habit.js : toutes ses parties d'avant, hors
 * soirée en cours, sans filtre de période : `all` = toutes ses parties, `games` = celles de la période affichée).
 */
export function formOf(games, pid, all = games) {
  const ev = lastEvening(games, pid);
  if (!ev.length) return null;
  const f = formOfEvening(ev, all, pid);
  return f ? { ...f, at: ev[0].startedAt } : null;
}
function formHtml(games, pid) {
  const f = formOf(games, pid, bySource(allGames()));
  if (!f) return '';
  return `${sec('Forme du soir', 'forme')}
    ${infoBox('forme', 'La moyenne de ta dernière soirée (ou de ton dernier jour de jeu) comparée à ton habitude : la moyenne de toutes tes parties d\'avant, sans tenir compte de la période.')}
    <ul class="evl"><li data-k="forme"><span>${esc(when(f.at))} · ${plural(f.games, 'partie', 'parties')}</span><b>${avg(f.tonight)}</b>${arrow(f.state, f.usual, avg)}</li></ul>
    <p class="note">${esc(eveningText(f))}</p>`;
}

/** Face aux autres : les chiffres qui se comparent, ce joueur et ses amis liés (ou moi, pour un ami). { summary, body } ou null. */
export function versusBody(games, pid) {
  const p = playerById(pid);
  const me = profilePlayer();
  const others = p.friend ? (me && me.id !== pid ? [me] : []) : store.players.filter(q => q.friend && q.id !== pid && !q.archived);
  const cols = [p, ...others].map(q => ({ q, v: versusOf(playerStats(games, q.id)) })).filter((c, i) => i === 0 || c.v.played);
  if (cols.length < 2) return null;
  const shown = cols.slice(0, 3);
  const best = m => { const vs = shown.map(c => c.v[m.k]).filter(v => v !== null && v !== undefined); return vs.length ? (m.dir > 0 ? Math.max(...vs) : Math.min(...vs)) : null; };
  const f = m => (m.fmt === 'pct' ? pct : m.fmt === 'int' ? v => (v === null || v === undefined ? '—' : String(v)) : avg);
  return { title: p.friend ? 'Face à moi' : 'Face à mes amis', summary: shown.slice(1).map(c => c.q.name).join(', '), body: `
    ${infoBox('versus', `Sur les parties de la période (celles jouées ensemble et celles de chacun chez lui) : ${VERSUS_METRICS.map(m => `<b>${esc(m.label)}</b> : ${esc(m.info)}`).join(' ')} En gras : le meilleur de la ligne.`)}
    <table class="sectab vstab"><thead><tr><th>${infoBtn('versus')}</th>${shown.map(c => `<th class="ell">${esc(c.q.name)}</th>`).join('')}</tr></thead><tbody>
    ${VERSUS_METRICS.map(m => { const b = best(m); return `<tr data-k="${m.k}"><th>${esc(m.label)}</th>${shown.map(c => `<td${c.v[m.k] !== null && c.v[m.k] === b && shown.length > 1 ? ' class="vbest"' : ''}>${f(m)(c.v[m.k])}</td>`).join('')}</tr>`; }).join('')}
    <tr><th>Parties</th>${shown.map(c => `<td>${c.v.played}</td>`).join('')}</tr></tbody></table>` };
}
function versusFold(games, pid) {
  const v = versusBody(games, pid);
  return v ? pfold('pp-versus', v.title, v.summary, v.body) : '';
}

export function playerGamesHtml(pid) {
  const p = playerById(pid);
  const games = bySource(inPeriod(allGames(), currentPeriod()));
  const st = playerStats(games, pid);
  const head = `<div class="pad" style="margin-top:12px">${periodSeg()}</div>`;
  if (!st.played) {
    const ck = cricketBlock(pid);
    if (ck) return `<div class="stats2">${head}<div class="pad"><p class="note">Aucune partie de 101 à 701 sur cette période.</p>${ck}</div></div>`;
    return `<div class="stats2">${head}<div class="empty"><div class="big">AUCUNE PARTIE</div><p><span class="nm">${esc(p.name)}</span> n'a pas joué sur cette période.</p>
      ${currentPeriod() !== 'tout' ? '<button type="button" class="btn primary" data-act="period" data-arg="tout">VOIR DEPUIS TOUJOURS</button>' : ''}</div></div>`;
  }
  const k = (key, label, value, cls = '') => `<div class="kpi ${cls}" data-k="${key}"><small>${label}</small><b>${value}</b></div>`;
  const drinkT = drinkTally(...games.filter(g => g.config.players.includes(pid)).map(g => g.drinks && g.drinks[pid]));
  const heads = Object.entries(st.headToHead).sort((a, b) => b[1].played - a[1].played);
  const h2h = heads.map(([oid, h]) => {
    const o = playerById(oid);
    return `<li><a class="h2h-row" href="#/face/${esc(pid)}/${esc(oid)}">${avatarHtml(o, 32)}<span class="nm ell b">${esc(o.name)}</span><span class="sc">${tally(h.won, h.lost)}</span>${ico('chev')}</a></li>`;
  }).join('');
  const pb = pickedBoard();
  const readBoard = pb ? `<b>${pb}</b> : ${plural(countOf(st.segments, pb), 'impact', 'impacts')}` : 'Touchez une case de la cible pour lire le nombre d\'impacts.';
  const d = defisOf(games, pid);
  const ck = cricketPlayerStats(bySource(inPeriod(allCkGames(), currentPeriod())), pid);
  const drinks = drinksBlock(games, pid);
  return `<div class="stats2">${head}
    <div class="pad">
      ${summaryHtml(multiSummary(st), 'Pas encore de tendance nette sur la période (il faut au moins quatre parties).')}
      ${formHtml(games, pid)}
      ${infoBox('score', `<b>${label('average')}</b> : ${defOf('average')} <b>${label('first9')}</b> : ${defOf('first9')}`)}
      <div class="kpis" style="margin-top:12px">
        ${k('average', label('average'), avg(st.average), 'hero wide')}
        ${k('first9', label('first9'), avg(st.first9), 'w2')}${k('won', label('won'), `${st.won}<small> / ${st.finished}</small>`)}
      </div>
      ${st.abandoned ? `<p class="note">${plural(st.abandoned, 'partie abandonnée', 'parties abandonnées')} : hors des victoires et de leur total.</p>` : ''}
      <div class="pfolds">
      ${versusFold(games, pid)}
      ${pfold('pp-score', 'Score et volées', `meilleure ${st.bestVisit} · 100+ ${st.ton + st.ton40 + st.max}`, `
        ${infoBox('pire', `<b>${label('worstVisit')}</b> : ${defOf('worstVisit')}`)}
        <div class="kpis">${k('bestVisit', label('bestVisit'), st.bestVisit)}${k('worstVisit', `${label('worstVisit')} ${infoBtn('pire')}`, st.worstVisit ?? '—')}
          <div class="kpi wide tons"><div data-k="ton"><small>${label('ton')}</small><b>${st.ton}</b></div><div data-k="ton40"><small>${label('ton40')}</small><b>${st.ton40}</b></div><div data-k="max"><small>${label('max')}</small><b>${st.max}</b></div><div data-k="busts"><small>${label('busts')}</small><b>${st.busts}</b></div></div>
          ${k('drinks', `Verres en ${plural(st.played, 'partie', 'parties')}`, `${drinkT.glasses}${drinkT.pints ? `<small> · ${plural(drinkT.pints, 'pinte', 'pintes')}</small>` : ''}`, 'wide')}</div>
        ${sec('Le plus de 1', 'uns')}
        ${infoBox('uns', 'Fléchettes tombées dans le 1 sur la période. Le roi des uns est le joueur qui en a le plus (classement « Le plus de 1 »). Le badge « Roi des uns (à vie) », lui, compte toutes les parties depuis toujours, quelle que soit la période.')}
        ${onesKpi(games, pid, st)}`)}
      ${pfold('pp-precision', 'Précision', `triples ${pct(st.tripleRate)} · ${shortLabel('doubleHitRate').toLowerCase()} ${pct(st.doubleHitRate)}`, `
        ${infoBox('precision', `<b>${label('tripleRate')}</b> : ${defOf('tripleRate')} <b>${label('doubleHitRate')}</b> : ${defOf('doubleHitRate')} <b>${label('checkoutRate')}</b> : ${defOf('checkoutRate')}`)}
        <div class="kpis">${k('triple', `${label('tripleRate')} ${infoBtn('precision')}`, pct(st.tripleRate))}${k('double', label('doubleHitRate'), pct(st.doubleHitRate))}${k('checkout', label('checkoutRate'), pct(st.checkoutRate))}
          ${k('t20', 'Triples 20', st.segments[20][2])}${k('bulls', `${label('bulls')} (25 · 50)`, st.segments[25][0] + st.segments[25][1])}
          ${k('misses', label('misses'),`${st.segments.miss}<small> / ${st.segments.total} fl.</small>`, 'wide')}</div>`)}
      ${pfold('pp-finition', 'Finition', `meilleure ${int(st.bestFinish)}`, `
        <div class="kpis">${k('bestFinish', label('bestFinish'), int(st.bestFinish))}${k('shortest', label('shortestLeg'), `${st.shortestLeg ?? '—'}${st.shortestLeg ? '<small> fl.</small>' : ''}`)}</div>`)}
      ${pfold('pp-defis', 'Défis', d.n ? `${d.ok} réussis sur ${d.n}` : 'aucun', d.n ? `
        ${infoBox('defis', 'Défis tirés au sort pendant ses volées (option « Défis » au lancement), sur la période.')}
        <div class="kpis">${k('defisOk', `Défis réussis ${infoBtn('defis')}`, `${d.ok}<small> / ${d.n}</small>`)}${k('defisRate', 'Taux de réussite', pct(d.ok / d.n))}
          ${k('defisKo', 'Défis ratés', d.gages, 'wide')}</div>` : '')}
      ${pfold('pp-courbe', 'Courbe', esc(metric(ui.metric).label.toLowerCase()), chartBlock(games, pid, true))}
      ${pfold('pp-volees', 'Meilleures et pires volées', `${plural(st.perGame.length, 'partie', 'parties')}`, `
        ${infoBox('volees', 'Les 10 meilleures volées de la période, et la pire volée de chaque partie (sans les bust ni les volées de finition). Touchez une ligne pour ouvrir la partie.')}
        ${fold('best', 'Meilleures volées', 10, bestList(games, pid))}
        ${fold('worst', 'Pire volée de chaque partie', st.perGame.length, worstPerGame(st.perGame))}`)}
      ${pfold('pp-face', 'Face-à-face', plural(heads.length, 'adversaire', 'adversaires'), h2h ? `<ul class="h2h">${h2h}</ul>` : '')}
      ${pfold('pp-verres', 'Au fil des verres', 'moyenne selon les verres bus', drinks)}
      ${pfold('pp-cricket', 'Cricket', ck.played ? `MPR ${ck.mpr === null ? '—' : (Math.round(ck.mpr * 100) / 100).toFixed(2).replace('.', ',')} · ${ck.won} / ${ck.finished}${ck.abandoned ? ` · ${plural(ck.abandoned, 'abandon', 'abandons')}` : ''}` : '', cricketBlock(pid))}
      ${pfold('pp-cible', 'Carte de la cible', `${st.segments.total} fl. · ${st.segments.miss} à côté`, `
        ${infoBox('cible', 'Chaque fléchette lancée sur la période, par zone : plus la case est foncée, plus elle a été touchée.')}
        ${board(st.segments, { counts: true })}
        <p class="note center">Chiffre sur chaque secteur : impacts dans ce secteur (simple, double et triple), au centre : le bull (25 et 50). ${readBoard}</p>
        ${sectorTable(st.segments)}`)}
      </div>
    </div></div>`;
}

/** 0.11.1 : défis du joueur sur la période (réussis, tirés, ratés : `gages`) et ses badges (depuis toujours). */
export function defisOf(games, pid) {
  let ok = 0, n = 0, gages = 0;
  for (const g of games) {
    const p = g.config.players.indexOf(pid);
    if (p < 0 || !g.defis) continue;
    for (const d of gameDefis(g, gameState(g))) if (d.player === p) { n += 1; if (d.ok) ok += 1; else gages += 1; } // 0.11.2 : gages = défis ratés (plus notés)
  }
  return { ok, n, gages };
}

/** Lot 7.8 : fléchettes du joueur dans le 1, et le détenteur du classement « le plus de 1 » (roi des uns). */
export function onesKpi(games, pid, st) {
  const mine = onesOf(st);
  const rows = rankingData(games).filter(r => r.vals.ones > 0).sort((a, b) => b.vals.ones - a.vals.ones || b.s.played - a.s.played);
  const king = rows[0] || null;
  const tie = king ? rows.filter(r => r.vals.ones === king.vals.ones).length - 1 : 0;
  const me = !!king && rows.some(r => r.id === pid && r.vals.ones === king.vals.ones);
  const name = king ? esc(playerById(king.id).name) : '—';
  return `<div class="kpis"><div class="kpi" data-k="ones"><small>Fléchettes dans le 1</small><b>${mine}</b></div>
    <div class="kpi king${me ? ' me' : ''}" data-k="king"><small>${ico('crown')} Roi des uns (période)</small><b><span class="nm ell">${me ? esc(playerById(pid).name) : name}</span></b>
      <small>${!king ? 'personne pour l\'instant' : `${plural(king.vals.ones, 'fléchette', 'fléchettes')} dans le 1${tie ? ` · ex æquo avec ${plural(tie, 'autre', 'autres')}` : ''}`}</small></div></div>`;
}

// ------------------------------------------------------------------ classement global
function rankingData(games) {
  const ids = [...new Set(games.flatMap(g => g.config.players))].filter(id => store.players.some(p => p.id === id && !p.remote));
  return ids.map(id => {
    const s = playerStats(games, id);
    const vals = {};
    for (const m of METRICS) vals[m.k] = m.all(s, games, id);
    return { id, s, vals };
  }).filter(r => r.s.played > 0);
}

/** Classés du meilleur au moins bon (verres : du plus au moins) ; valeurs absentes à la fin. */
function ranked(rows, m) {
  return [...rows].sort((a, b) => {
    const x = a.vals[m.k], y = b.vals[m.k];
    if (x === null || x === undefined) return 1;
    if (y === null || y === undefined) return -1;
    return (m.dir < 0 ? x - y : y - x) || b.s.played - a.s.played;
  });
}

export function rankingScreen() {
  const games = bySource(inPeriod(allGames(), currentPeriod()));
  const rows = rankingData(games);
  const head = `${topBar('Classement', backFrom('#/'))}${modeBand('soiree')}${tabs('classement')}<div class="pad" style="margin-top:10px">${periodSeg()}</div>`;
  if (rows.length < 2) {
    return `<div class="screen">${head}<div class="empty"><div class="big">PAS ASSEZ DE JOUEURS</div><p>Il faut au moins deux joueurs avec une partie sur la période.</p>
      <button type="button" class="btn primary" data-act="period" data-arg="tout">VOIR DEPUIS TOUJOURS</button></div></div>`;
  }
  const who = (r, size = 26) => { const p = playerById(r.id); return `${avatarHtml(p, size)}<span class="nm ell">${esc(p.name)}</span>`; };
  const cards = METRICS.map(m => {
    const list = ranked(rows, m).filter(r => r.vals[m.k] !== null && r.vals[m.k] !== undefined);
    if (list.length < 2) return '';
    const top = list[0], low = list[list.length - 1];
    if (top.vals[m.k] === low.vals[m.k]) return ''; // tout le monde pareil (aucun 180…) : rien à dire
    const [a, b] = m.dir ? ['MEILLEUR', 'PIRE'] : ['LE PLUS', 'LE MOINS']; // bust (dir -1) : classés du moins au plus
    return `<li class="palm"><button type="button" data-act="v2-rank" data-arg="${m.k}" aria-pressed="${ui.rank === m.k}">
      <span class="pl">${esc(m.label)}${m.unit ? ` <small>${m.unit}</small>` : ''}</span>
      <span class="pr best"><small>${ico('up')} ${a}</small>${who(top)}<b>${(m.allFmt || m.fmt)(top.vals[m.k])}</b></span>
      <span class="pr worst"><small>${ico('down')} ${b}</small>${who(low)}<b>${(m.allFmt || m.fmt)(low.vals[m.k])}</b></span></button></li>`;
  }).join('');
  const m = metric(ui.rank);
  const list = ranked(rows, m);
  const last = list.filter(r => r.vals[m.k] !== null && r.vals[m.k] !== undefined).length - 1;
  const chip = x => `<button type="button" class="chip2" data-act="v2-rank" data-arg="${x.k}" aria-pressed="${x.k === m.k}">${esc(x.chip || x.label)}</button>`;
  const table = list.map((r, i) => {
    const v = r.vals[m.k];
    const tag = i === 0 && v !== null ? `<span class="tag inv">${m.top || (m.dir ? 'EN TÊTE' : 'LE PLUS')}</span>` : i === last && i > 0 ? `<span class="tag">${m.dir ? 'LANTERNE ROUGE' : 'LE MOINS'}</span>` : '';
    const p = playerById(r.id);
    return `<li class="${i === 0 ? 'first' : ''}"><a href="#/stats/${esc(r.id)}"><span class="rk">${v === null || v === undefined ? '–' : i + 1}</span>${avatarHtml(p, 34)}
      <span class="nmc"><span class="nm ell">${esc(p.name)}</span>${tag}</span>
      <span class="meta"><b>${(m.allFmt || m.fmt)(v)}</b><small>${plural(r.s.played, 'partie', 'parties')}</small></span>${ico('chev')}</a></li>`;
  }).join('');
  return `<div class="screen ranking2">${head}
    <div class="pad">
      ${sec('Palmarès', 'palmares')}
      ${infoBox('palmares', 'Pour chaque chiffre, le meilleur et le pire joueur sur la période (au moins une partie jouée). Touchez une carte pour voir le classement complet de ce chiffre en dessous.')}
      <ul class="palms">${cards}</ul>
      ${sec('Classement', 'classement', `<span class="n">${rows.length}</span>`)}
      ${infoBox('classement', `<b>${esc(m.label)}</b> : ${m.info}`)}
      <div class="chips2">${METRICS.map(chip).join('')}</div>
      <ol class="rank2">${table}</ol>
    </div></div>`;
}

export const actions = {
  'stats-source'(v) { source = ['local', 'ligne'].includes(v) ? v : 'tout'; refresh(); }, // lot 9.2
  'v2-info'(k) { if (ui.info.has(k)) ui.info.delete(k); else ui.info.add(k); refresh(); },
  'v2-fold'(k) { if (ui.folds.has(k)) ui.folds.delete(k); else ui.folds.add(k); refresh(); },
  'v2-metric'(k) { ui.metric = k; ui.point = null; refresh(); },
  'v2-zoom'(d) { ui.zoom = Math.min(8, Math.max(1, d === 'in' ? ui.zoom * 2 : ui.zoom / 2)); refresh(); },
  'v2-point'(id) { ui.point = ui.point === id ? null : id; refresh(); },
  'v2-rank'(k) { ui.rank = k; refresh(); },
  'v2-compare'(id) { ui.compare = id || null; refresh(); },
};
