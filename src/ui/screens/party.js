// Strela — Killer et jeux de cible à plusieurs (0.34.0, docs/killer-et-cible.md). Même fonctionnement que le Cricket
// (lot 10) : la partie en cours est `store.pt`, les parties closes `store.ptGames`.
// Écrans : Killer (#/killer : tirage des numéros puis jeu ; #/killer/fin), jeu de cible (#/cible ; #/cible/fin), détail
// d'une partie close (#/partie-jeu/<id>). Moteurs : engine/killer.js, engine/cible.js.
// Saisie : une fléchette à la fois ; la main passe toute seule après 3 fléchettes (pas de VALIDER) ; ANNULER retire la
// dernière fléchette, même d'une volée précédente. SIMPLE / DOUBLE / TRIPLE armé, retombe sur SIMPLE après chaque fléchette.
import { store, playerById, ptState, savePt, archivePt, deletePt, startKiller, startCible, deleteGames } from '../store.js';
import { esc, ico, topBar, plural, maquetteButtons } from '../dom.js';
import { soireeGlass } from '../drinks.js';
import { boardSvg } from '../board.js';
import { avatarHtml, colorIndex } from '../avatars.js';
import { computeKiller, killerRanking } from '../../engine/killer.js';
import { computeCible, CIBLE_RACE } from '../../engine/cible.js';
import { FUN, funSummary } from '../../engine/fun.js';
import { EXERCISES } from '../../engine/training.js';
import { makeDart, formatDart } from '../../engine/darts.js';
import { log } from '../journal.js';
import { go, refresh, buzz, BUZZ, backFrom } from '../nav.js';
import { sound, dartSound, say } from '../feedback.js';
import { detailFold } from '../statsui.js';

/** Règles du Killer (texte court, écran « Nouvelle partie » et menu pause). */
export const KILLER_RULES = Object.freeze([
  'Chacun tire son numéro de la main gauche.',
  'On vise son numéro : simple +1, double +2, triple +3 vies.',
  '3 vies ou plus : KILLER. Il retire des vies aux autres, et en perd sur son propre numéro.',
  'Pas killer sur le numéro d\'un autre : on lui donne ses vies.',
  'Sous 0 : éliminé. Le dernier en vie gagne.',
]);

const colorOf = p => `var(--av-${colorIndex(p.avatar?.color)})`;
const nameOf = (g, rank) => playerById(g.config.players[rank]).name;
const caps = t => String(t).toUpperCase();
const vies = m => `${m} VIE${m > 1 ? 'S' : ''}`;
const MINUS = '−';

/** Nom d'un jeu de cible, en majuscules (« SERPENT »). */
export const cibleName = ex => caps((EXERCISES[ex] || { name: ex }).name);
/** Titre d'une de ces parties (historique, accueil). */
export const partyTitle = g => (g.config.game === 'killer' ? 'KILLER' : cibleName(g.config.exercise));

/** Fléchette lisible : S3, D11, T17, BULL, 50, RATÉ. */
export function dartLabel(d) {
  if (d.segment === 0) return 'RATÉ';
  if (d.segment === 25) return d.multiplier === 2 ? '50' : 'BULL';
  return `${d.multiplier === 3 ? 'T' : d.multiplier === 2 ? 'D' : 'S'}${d.segment}`;
}

function head(title, who, g) {
  return `<header class="ckhead inv" data-layer>
    <span class="t">${title}</span>
    <span class="who">${who}</span>
    ${soireeGlass()}
    <button type="button" class="act" data-act="pt-pause" aria-label="Pause">${ico('pause')}</button>
  </header>`;
}

function visitRow(g, darts) {
  const cells = [0, 1, 2].map(i => {
    const d = darts[i];
    return `<div class="ckd${d ? ' done' : ''}${!d && i === darts.length ? ' todo' : ''}"><span>${d ? dartLabel(d) : '–'}</span></div>`;
  }).join('');
  return `<div class="ckvisit">${cells}<button type="button" class="ckd undo" data-act="pt-undo" ${g.darts.length ? '' : 'disabled'} aria-label="Annuler la dernière fléchette">${ico('undo')}<small>ANNULER</small></button></div>`;
}

function multRow(g) {
  const m = g.ui.mult;
  const mk = (val, label) => `<button type="button" class="ckk m tb${val}" data-act="pt-mult" data-arg="${val}" aria-pressed="${m === val}">${label}</button>`;
  return `<div class="krow mult">${mk(1, 'SIMPLE')}${mk(2, 'DOUBLE')}${mk(3, 'TRIPLE')}</div>`;
}

function pauseSheet(g, rules) {
  const ui = g.ui;
  const abandon = ui.confirm === 'abandon'
    ? `<div class="confirm" data-reveal><p><b>Abandonner la partie ?</b></p><p class="small dim">Elle restera dans l'historique, marquée « abandonnée ».</p>
        <div class="btns two"><button type="button" class="btn" data-act="pt-abandon-no">NON</button><button type="button" class="btn alert" data-act="pt-abandon-yes">ABANDONNER</button></div></div>`
    : '<button type="button" class="btn danger" data-act="pt-abandon">ABANDONNER LA PARTIE</button>';
  const del = ui.confirm === 'delete'
    ? `<div class="confirm" role="alert" data-reveal><p class="alert-h">SUPPRIMER LA PARTIE ?</p><p class="small">Elle disparaît complètement : ni historique, ni stats.</p>
        <div class="btns two"><button type="button" class="btn" data-act="pt-abandon-no">NON</button><button type="button" class="btn alert" data-act="pt-delete-yes">SUPPRIMER</button></div></div>`
    : '<button type="button" class="btn danger" data-act="pt-delete">SUPPRIMER LA PARTIE</button>';
  return `<div class="sheet-bg" role="dialog" aria-label="Pause" data-layer><div class="sheet">
    <header class="top" data-layer><h1><span>Pause</span></h1>${store.maquette ? `<a class="act mq" href="#/sommaire" aria-label="Sommaire de maquette">${ico('menu')}</a>` : ''}<button type="button" class="act" data-act="pt-resume" aria-label="Fermer">${ico('close')}</button></header>
    <div class="body" style="padding-top:16px">
      <button type="button" class="btn primary big" data-act="pt-resume">${ico('play')} REPRENDRE</button>
      <div class="sec" style="margin-bottom:0">Règles</div>
      ${rules}
      <div class="sec" style="margin-bottom:0">Partie</div>
      <a class="btn ghost" href="#/">ACCUEIL <small>la partie reste en cours</small></a>
      ${abandon}
      ${del}
    </div></div></div>`;
}

// ------------------------------------------------------------------ Killer : effet de la dernière fléchette
/** Ligne de l'effet de la dernière fléchette jouée (« T17 · GUILLAUME −3 VIES · N'EST PLUS KILLER »), ou null. */
export function killerEffectText(g, s) {
  const list = s.visit.darts.length ? s.visit : s.visits[s.visits.length - 1];
  if (!list || !list.darts.length) return null;
  const i = list.darts.length - 1;
  const d = list.darts[i], e = list.effects[i], p = list.player;
  const label = dartLabel(d);
  if (e.kind === 'none') return d.segment === 0 ? 'RATÉ' : `${label} · RIEN`;
  const before = computeKiller(g.config, g.darts.slice(0, -1)).killer;
  const after = s.killer;
  const m = e.amount;
  const who = caps(nameOf(g, p));
  const parts = [label];
  if (e.kind === 'self' && e.eliminated.includes(p)) return `${label} · TU T'ÉLIMINES`;
  if (e.kind === 'gain') {
    parts.push(`${who} +${vies(m)}`);
    if (!before[p] && after[p]) parts.push('KILLER');
  } else if (e.kind === 'self') {
    parts.push(`${who} ${MINUS}${vies(m)}`);
    if (before[p] && !after[p]) parts.push('N\'EST PLUS KILLER');
  } else if (e.kind === 'hit') {
    parts.push(`${caps(nameOf(g, e.target))} ${MINUS}${vies(m)}`);
    if (before[e.target] && !after[e.target]) parts.push('N\'EST PLUS KILLER');
  } else {
    parts.push(`${caps(nameOf(g, e.target))} +${m}`, `${who} ${MINUS}${vies(m)}`);
    if (!before[e.target] && after[e.target]) parts.push(`${caps(nameOf(g, e.target))} KILLER`);
  }
  for (const q of e.eliminated) if (!(e.kind === 'self' && q === p)) parts.push(q === p ? 'TU T\'ÉLIMINES' : q === e.target ? 'ÉLIMINÉ' : `${caps(nameOf(g, q))} ÉLIMINÉ`);
  return parts.join(' · ');
}

// ------------------------------------------------------------------ Killer : tirage des numéros
function killerDraw(g, s) {
  const ids = g.config.players;
  const players = ids.map(playerById);
  const n = ids.length;
  const done = s.numbers.filter(v => v !== null).length;
  const cur = players[s.drawCurrent];
  const last = s.drawLog[s.drawLog.length - 1];
  let msg = '';
  if (last && !last.ok && last.player === s.drawCurrent) {
    msg = last.reason === 'taken' ? `${last.dart.segment} EST DÉJÀ À ${caps(players[last.owner].name)} : RELANCE`
      : last.reason === 'bull' ? 'BULL : RELANCE' : 'HORS CIBLE : RELANCE';
  }
  const rows = players.map((pl, i) => `<li class="${i === s.drawCurrent ? 'on' : ''}" style="--pc:${colorOf(pl)}">${avatarHtml(pl, 30)}<span class="nm ell">${esc(pl.name)}</span><b>${s.numbers[i] === null ? '?' : s.numbers[i]}</b></li>`).join('');
  const key = t => {
    const owner = s.numbers.indexOf(t);
    return `<button type="button" class="ptk${owner >= 0 ? ' taken' : ''}" data-act="pt-hit" data-arg="${t}">${owner >= 0 ? `<i class="sw" style="background:${colorOf(players[owner])}"></i>` : ''}<b>${t}</b></button>`;
  };
  const nums = Array.from({ length: 20 }, (_, i) => key(i + 1)).join('');
  return `<div class="game ptgame ptdraw">
    ${head(`KILLER · NUMÉROS`, `${done}/${n}`, g)}
    <div class="ptmain"><div class="ptwho" style="--pc:${colorOf(cur)}">${avatarHtml(cur, 56)}<div><b class="nm ell">${esc(cur.name)}</b><span>LANCE DE LA MAIN GAUCHE</span></div></div>
    ${msg ? `<div class="ptmsg" role="status">${esc(msg)}</div>` : ''}
    <ul class="ptnums" aria-label="Numéros">${rows}</ul></div>
    <div class="ptside"><div class="ptpad nums">${nums}
      <button type="button" class="ptk wide" data-act="pt-hit" data-arg="B"><span>BULL · RELANCE</span></button>
      <button type="button" class="ptk wide" data-act="pt-hit" data-arg="0"><span>HORS CIBLE · RELANCE</span></button>
      <button type="button" class="ptk undo" data-act="pt-undo" ${g.darts.length ? '' : 'disabled'} aria-label="Annuler la dernière fléchette">${ico('undo')}<small>ANNULER</small></button>
    </div></div>
    ${g.ui.pause ? pauseSheet(g, `<ol class="rules">${KILLER_RULES.map(r => `<li>${esc(r)}</li>`).join('')}</ol>`) : ''}
  </div>`;
}

// ------------------------------------------------------------------ Killer : jeu
function livesCells(lives) {
  if (lives < 0) return '';
  const filled = Math.min(lives, 12);
  const total = Math.max(filled, 3);
  let out = '';
  for (let i = 0; i < total; i++) out += `<i${i < filled ? '' : ' class="e"'}></i>${i === 2 ? '<u></u>' : ''}`;
  return out;
}

function killerPlay(g, s) {
  const ids = g.config.players;
  const players = ids.map(playerById);
  const cur = s.currentPlayer;
  const rows = players.map((pl, i) => {
    const out = s.out[i];
    const tag = out ? '<i class="ptag out">ÉLIMINÉ</i>' : s.killer[i] ? '<i class="ptag">KILLER</i>' : '';
    return `<li class="ptrow${i === cur ? ' on' : ''}${out ? ' out' : ''}" style="--pc:${colorOf(pl)}">
      <b class="pn">${s.numbers[i]}</b>${avatarHtml(pl, 34)}
      <div class="pm"><span class="l1"><span class="nm ell">${esc(pl.name)}</span>${tag}</span><span class="klives">${livesCells(s.lives[i])}</span></div>
      <div class="pv"><b>${s.lives[i] < 0 ? `${MINUS}${-s.lives[i]}` : s.lives[i]}</b><small>${out ? 'SORTI' : s.lives[i] > 1 ? 'VIES' : 'VIE'}</small></div></li>`;
  }).join('');
  const effect = killerEffectText(g, s);
  const info = effect || (g.darts.length === s.drawLog.length ? `NUMÉROS TIRÉS · ${caps(nameOf(g, cur))} COMMENCE` : '');
  const keys = players.map((pl, i) => {
    const out = s.out[i];
    return `<button type="button" class="ptk pl${i === cur ? ' me' : ''}" data-act="pt-hit" data-arg="${s.numbers[i]}" ${out ? 'disabled' : ''}><i class="sw" style="background:${colorOf(pl)}"></i><small class="ell">${esc(pl.name)}</small><b>${s.numbers[i]}</b></button>`;
  }).join('');
  const cols = ids.length + 2 <= 6 ? 3 : 4;
  const filler = '<span class="ptk" aria-hidden="true"></span>'.repeat((cols - ((ids.length + 2) % cols)) % cols);
  return `<div class="game ptgame ptplay">
    ${head(`KILLER · TOUR ${s.round}`, `À <b class="nm">${esc(players[cur].name)}</b>`, g)}
    <div class="ptmain"><ul class="ptrows" style="--n:${ids.length}">${rows}</ul></div>
    <div class="ptside"><div class="ptinfo${info ? '' : ' empty'}" role="status">${esc(info)}</div>
    ${visitRow(g, s.visit.darts)}
    <div class="ptpad kill${g.ui.mult > 1 ? ` armed m${g.ui.mult}` : ''}" style="--c:${cols}">${keys}
      <button type="button" class="ptk" data-act="pt-hit" data-arg="B"><span>BULL</span></button>
      <button type="button" class="ptk" data-act="pt-hit" data-arg="0"><span>AUTRE · RATÉ</span></button>${filler}</div>
    ${multRow(g)}</div>
    ${g.ui.pause ? pauseSheet(g, `<ol class="rules">${KILLER_RULES.map(r => `<li>${esc(r)}</li>`).join('')}</ol>`) : ''}
  </div>`;
}

export function killerScreen() {
  const g = store.pt;
  if (!g || g.config.game !== 'killer') { go('#/', { replace: true }); return ''; }
  const s = ptState();
  if (s.status === 'finished') { go('#/killer/fin', { replace: true }); return ''; }
  return s.phase === 'draw' ? killerDraw(g, s) : killerPlay(g, s);
}

// ------------------------------------------------------------------ jeu de cible
const targetText = t => (!t ? '' : t.s === 25 ? 'BULL' : t.s === 0 ? 'LIBRE' : String(t.s));

/** Avancement d'un joueur dans son jeu : { k (fait), total, cont (barre continue) }. */
function cibleProgress(ex, f, ps) {
  const x = ps.fs.extra || {};
  if (f.order) return { k: x.reached, total: x.total };
  if (ex === 'golf') return { k: ps.done ? 9 : x.holes.length, total: 9 };
  if (ex === 'cent') return { k: 100 - x.remaining, total: 100, cont: true };
  const total = f.volleys || 10;
  // Volées complètes seulement (extra.rounds compte aussi la volée entamée).
  return { k: ps.done ? total : Math.min(total, Math.floor(ps.darts.length / 3)), total };
}

/** Barre de progression : cases (les faites pleines, la case en cours cernée à la couleur du joueur) ou barre continue. */
function cibleBar(pr, ps) {
  if (pr.cont) return `<span class="cbtrack cont" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, pr.k))}%"></i></span>`;
  const cells = Array.from({ length: pr.total }, (_, k) => `<i class="${k < pr.k ? 'on' : ''}${k === pr.k && !ps.done ? ' now' : ''}"></i>`).join('');
  return `<span class="cbtrack" style="--k:${pr.total}" aria-hidden="true">${cells}</span>`;
}

function ciblePlay(g, s) {
  const ex = g.config.exercise;
  const f = FUN[ex];
  const ids = g.config.players;
  const players = ids.map(playerById);
  const n = ids.length;
  const cur = s.currentPlayer;
  const curPs = s.players[cur];
  const aim = curPs.fs.cur;
  // Les deux secteurs qui suivent la cible visée dans le parcours (jeux à parcours seulement).
  let next = [];
  if (f.order && aim) { const i = f.order.indexOf(aim.s); if (i >= 0) next = f.order.slice(i + 1, i + 3); }
  const pc = `--pc:${colorOf(players[cur])}`;
  const aimText = aim ? targetText(aim) : '';
  const free = !!aim && aim.s === 0;
  // Progression dans l'ordre du tour, en partant du joueur qui lance ; les joueurs finis passent en fin de liste, sans numéro.
  const order = Array.from({ length: n }, (_, k) => (cur + k) % n);
  const seq = [...order.filter(i => !s.players[i].done), ...order.filter(i => s.players[i].done)];
  let rank = 0;
  const rows = seq.map(i => {
    const pl = players[i];
    const ps = s.players[i];
    const fs = ps.fs;
    const pr = cibleProgress(ex, f, ps);
    const val = f.order ? `<b>${ps.darts.length}</b> <small>FL.</small>`
      : ex === 'cent' ? `<b>${fs.extra.remaining}</b><small>RESTE</small>`
      : `<b>${fs.live}</b><small>${esc(f.unit)}</small>`;
    const q = ps.done ? `<span class="pq">${ico('check')}</span>` : `<span class="pq"><small>VISE</small><b${fs.cur && fs.cur.s === 0 ? ' class="fr"' : ''}>${esc(targetText(fs.cur)) || '—'}</b></span>`;
    const num = ps.done ? '' : ++rank;
    const mark = i === cur ? '<i class="po" aria-hidden="true">▶</i>' : `<i class="po">${num}</i>`;
    return `<li class="ptrow${i === cur ? ' on' : ''}${ps.done ? ' fin' : ''}" style="--pc:${colorOf(pl)}">
      ${mark}${avatarHtml(pl, 28)}
      <span class="nm ell">${esc(pl.name)}</span>${cibleBar(pr, ps)}${q}<span class="pv">${val}</span></li>`;
  }).join('');
  const m = g.ui.mult;
  const key = t => `<button type="button" class="ptk${aim && aim.s === t ? ' aim' : ''}" data-act="pt-hit" data-arg="${t}">${aim && aim.s === t ? '<small>VISE</small>' : ''}<b>${t}</b></button>`;
  const aside = aim
    ? `<small class="l">VISE</small><b class="big${free ? ' free' : ''}">${esc(aimText)}</b>${f.order ? (next.length ? `<small class="then">PUIS ${next.join(' · ')}</small>` : '') : `<small class="then">${esc(curPs.fs.status || '')}</small>`}`
    : `<small class="then">${esc(curPs.fs.status || '')}</small>`;
  return `<div class="game ptgame ptcible">
    <header class="cbhead" data-layer style="${pc}">
      ${avatarHtml(players[cur], 42)}
      <div class="cbwho" role="status" aria-atomic="true" aria-label="${esc(`À ${players[cur].name}${aim ? (free ? ', visée libre' : `, vise ${aim.s === 25 ? 'le bull' : aimText}`) : ''}`)}"><small class="ell">${cibleName(ex)} · TOUR ${s.round} · FLÉCHETTE ${Math.min(3, s.visit.darts.length + 1)}/3</small><b class="nm ell">À ${esc(players[cur].name)}</b></div>
      ${soireeGlass()}
      <button type="button" class="act" data-act="pt-pause" aria-label="Pause">${ico('pause')}</button>
    </header>
    <div class="ptmain" style="--n:${n}">
      <div class="cbtarget" style="${pc}"><div class="cbboard">${boardSvg({ size: 236, focus: aim && !free ? { s: aim.s, next } : null, label: aim ? (free ? 'Cible : visée libre' : `Cible : ${aimText} à viser`) : 'Cible' })}</div><div class="cbaim">${aside}</div></div>
      <div class="cbtitle">PROGRESSION · ORDRE DU TOUR</div>
      <ul class="ptrows">${rows}</ul></div>
    <div class="ptside">
    ${visitRow(g, s.visit.darts)}
    ${multRow(g)}
    <div class="ptpad nums${m > 1 ? ` armed m${m}` : ''}" style="${pc}">${Array.from({ length: 20 }, (_, i) => key(i + 1)).join('')}
      <button type="button" class="ptk${aim && aim.s === 25 ? ' aim' : ''}" data-act="pt-hit" data-arg="25">${aim && aim.s === 25 ? '<small>VISE</small>' : ''}<b>25</b></button>
      <button type="button" class="ptk" data-act="pt-hit" data-arg="50"><b>50</b></button>
      <button type="button" class="ptk wide3" data-act="pt-hit" data-arg="0"><span>HORS CIBLE</span></button></div></div>
    ${g.ui.pause ? pauseSheet(g, `<p class="note" style="margin:0">${esc((EXERCISES[ex] || {}).goal || '')}</p><p class="note" style="margin:0">${CIBLE_RACE.includes(ex) ? 'Course : dès qu\'un joueur a fini, on termine le tour, puis la partie s\'arrête.' : 'La partie s\'arrête quand tout le monde a fini.'}</p>`) : ''}
  </div>`;
}

export function cibleScreen() {
  const g = store.pt;
  if (!g || g.config.game !== 'cible') { go('#/', { replace: true }); return ''; }
  const s = ptState();
  if (s.status === 'finished') { go('#/cible/fin', { replace: true }); return ''; }
  return ciblePlay(g, s);
}

// ------------------------------------------------------------------ fin de partie et détail
/** Lignes du classement d'une partie de Killer. */
function killerRanks(g, s) {
  return killerRanking(s).map(({ player: p, place }) => {
    const pl = playerById(g.config.players[p]);
    const st = s.stats[p];
    let sub;
    if (s.status === 'finished' && p === s.winner) sub = `Killer ${plural(st.killerVisits, 'tour', 'tours')}`;
    else if (st.outRound === null) sub = 'Encore en jeu';
    else if (st.outBy === p) sub = `S'est éliminé au tour ${st.outRound}`;
    else sub = `Éliminé au tour ${st.outRound} par ${nameOf(g, st.outBy)}`;
    return `<li><b class="pl">${place}</b>${avatarHtml(pl, 36)}<div class="pm"><span class="nm ell">${esc(pl.name)} <small>N° ${s.numbers[p]}</small></span><span class="sub">${esc(sub)}</span></div>
      <span class="stat"><b>${st.taken}</b><small>RETIRÉES</small></span><span class="stat"><b>${st.selfLost}</b><small>PERDUES</small></span></li>`;
  }).join('');
}

/** Lignes du classement d'un jeu de cible. */
function cibleRanks(g, s) {
  const ex = g.config.exercise;
  const f = FUN[ex];
  return s.ranking.map(({ player: p, place }) => {
    const pl = playerById(g.config.players[p]);
    const ps = s.players[p];
    // Gagnant unique : son résumé est déjà dans l'en-tête, sa ligne garde le score seul.
    const inHead = s.status === 'finished' && s.winner !== null && s.winner !== undefined && p === s.winner;
    const sum = inHead ? '' : funSummary(ex, ps.fs, ps.darts.length);
    return `<li><b class="pl">${place}</b>${avatarHtml(pl, 36)}<div class="pm"><span class="nm ell">${esc(pl.name)}</span>${sum ? `<span class="sub">${esc(sum)}</span>` : ''}</div>
      <span class="stat one"><b>${ps.score === null ? '—' : ps.score}</b><small>${ps.score === null ? (ps.done ? 'SANS SCORE' : 'ARRÊTÉ') : esc(f.unit.toUpperCase())}</small></span></li>`;
  }).join('');
}

function endBody(g, s) {
  const killer = g.config.game === 'killer';
  const finished = s.status === 'finished';
  const win = killer ? (finished ? s.winner : null) : s.winner;
  let headHtml;
  if (!finished) {
    headHtml = `<div class="result-head"><div style="min-width:0"><span class="t dim">${g.abandoned ? 'ABANDONNÉE' : 'EN COURS'}</span><span class="nm">${killer ? 'KILLER' : esc(cibleName(g.config.exercise))}</span></div></div>`;
  } else if (win !== null && win !== undefined) {
    const p = playerById(g.config.players[win]);
    const sub = killer ? `N° ${s.numbers[win]} · ${plural(s.lives[win], 'VIE', 'VIES')} · ${plural(s.round, 'TOUR', 'TOURS')}`
      : funSummary(g.config.exercise, s.players[win].fs, s.players[win].darts.length);
    headHtml = `<div class="result-head">${avatarHtml(p, 88)}<div style="min-width:0"><span class="t dim">VAINQUEUR</span><span class="nm">${esc(p.name)}</span><span class="small b">${esc(sub)}</span></div></div>`;
  } else {
    const names = s.winners.map(i => nameOf(g, i)).join(' · ');
    headHtml = `<div class="result-head"><div style="min-width:0"><span class="t dim">ÉGALITÉ</span><span class="nm">${esc(names)}</span></div></div>`;
  }
  const ranks = killer ? killerRanks(g, s) : cibleRanks(g, s);
  const note = killer ? 'RETIRÉES = vies enlevées aux autres en killer. PERDUES = vies perdues par sa faute.'
    : CIBLE_RACE.includes(g.config.exercise) ? 'La partie s\'arrête à la fin du tour où le premier boucle : tout le monde a lancé autant de volées.' : 'La partie s\'arrête quand tout le monde a fini.';
  return { headHtml, list: `<ol class="ptrank">${ranks}</ol><p class="note">${note}</p>` };
}

function visitsList(g, s) {
  const items = s.visits.map(v => `<li><span class="nm ell">${esc(nameOf(g, v.player))}</span><span class="ds">${v.darts.map(dartLabel).join(' · ')}</span><b>${v.round}</b></li>`).join('');
  return `<ul class="ckvis">${items}</ul><p class="note">Chiffre à droite : numéro du tour.</p>`;
}

export function partyEnd() {
  const g = store.pt;
  if (!g) { go('#/', { replace: true }); return ''; }
  const s = ptState();
  const route = `#/${g.config.game}`;
  if (s.status !== 'finished') { go(route, { replace: true }); return ''; }
  const killer = g.config.game === 'killer';
  const { headHtml, list } = endBody(g, s);
  const next = playerById(g.config.players[1 % g.config.players.length]);
  return `<div class="screen has-dock">
    <div class="inv" style="padding:14px 16px;display:flex;justify-content:space-between;align-items:center">
      <b class="caps" style="letter-spacing:.12em">${killer ? 'Killer' : esc(cibleName(g.config.exercise))} terminé</b></div>
    ${headHtml}
    <div class="pad">
      <div class="sec" style="margin-top:6px">Classement</div>
      ${list}
      <button type="button" class="btn ghost" style="margin-top:14px" data-act="pt-undo-end">ANNULER LA DERNIÈRE FLÉCHETTE</button>
      ${store.maquette ? `<div class="mq-row">${maquetteButtons('mq')}</div>` : ''}
    </div>
    <div class="dock btns" data-layer>
      <button type="button" class="btn primary big" data-act="pt-rematch">REVANCHE <small>${g.shuffled ? 'ORDRE TIRÉ AU SORT' : g.config.players.length < 2 ? 'MÊMES RÉGLAGES' : `${esc(next.name).toUpperCase()} COMMENCE`}</small></button>
      <button type="button" class="btn" data-act="pt-home">TERMINER</button>
    </div>
  </div>`;
}

const detailUi = { del: null };

/** Détail d'une partie close (historique) : même écran de fin, en lecture, avec les volées. */
export function partyDetail(arg) {
  const id = String(arg).replace(/\/v\d+$/, '');
  const g = store.ptGames.find(x => x.id === id);
  if (!g) return `<div class="screen">${topBar('Partie', backFrom('#/historique'))}<div class="empty"><div class="big">PARTIE INTROUVABLE</div></div></div>`;
  const s = g.config.game === 'killer' ? computeKiller(g.config, g.darts) : computeCible(g.config, g.darts);
  const { headHtml, list } = endBody(g, s);
  const confirm = detailUi.del === id
    ? `<div class="confirm" role="alert" data-reveal><p class="alert-h">SUPPRIMER LA PARTIE ?</p><p class="small">Elle disparaît de l'historique. Les joueurs restent.</p>
        <div class="btns two"><button type="button" class="btn" data-act="ptd-del-no">NON</button><button type="button" class="btn alert" data-act="ptd-del-yes" data-arg="${esc(id)}">SUPPRIMER</button></div></div>`
    : `<button type="button" class="btn danger" data-act="ptd-del" data-arg="${esc(id)}">${ico('trash')} SUPPRIMER LA PARTIE</button>`;
  return `<div class="screen spx rs">${topBar(partyTitle(g), backFrom('#/historique'))}
    ${headHtml}
    <div class="pad">
      <div class="sec" style="margin-top:6px">Classement</div>
      ${list}
      ${detailFold(`pt-vol-${id}`, 'Volées', plural(s.visits.length, 'volée', 'volées'), visitsList(g, s))}
      <div style="margin-top:22px">${confirm}</div>
    </div></div>`;
}

// ------------------------------------------------------------------ actions
function dartFor(arg, g) {
  if (arg === '0') return makeDart(0, 1);
  if (arg === 'B' || arg === '25') return makeDart(25, 1);
  if (arg === '50') return makeDart(25, 2);
  const n = Number(arg);
  const killerDraw = g.config.game === 'killer' && ptState().phase === 'draw';
  return makeDart(n, killerDraw ? 1 : g.ui.mult);
}

function hit(arg) {
  const g = store.pt;
  if (!g || g.ui.pause) return false;
  const s = ptState();
  if (s.status !== 'playing') return false;
  const dart = dartFor(arg, g);
  if (!dart) return false;
  g.darts = [...g.darts, dart];
  g.ui.mult = 1;
  savePt();
  log('saisie', `${g.config.game === 'killer' ? 'Killer' : cibleName(g.config.exercise)} : fléchette ${g.darts.length} ${formatDart(dart)}`);
  const after = ptState();
  buzz(BUZZ.dart);
  sound(dartSound(dart));
  const killer = g.config.game === 'killer';
  if (killer && after.phase === 'play') {
    const list = after.visit.darts.length ? after.visit : after.visits[after.visits.length - 1];
    const e = list && list.effects[list.darts.length - 1];
    if (e && e.eliminated.length) { buzz(BUZZ.bust); sound('bust'); }
  }
  if (after.status === 'finished') {
    sound('finish');
    if (killer) say(`Partie, ${nameOf(g, after.winner)} !`);
    else if (after.winner !== null) say(`Partie, ${nameOf(g, after.winner)} !`);
    go(`#/${g.config.game}/fin`);
    return true;
  }
  refresh();
  return true;
}

function undoPt() {
  const g = store.pt;
  if (!g || !g.darts.length) return;
  g.darts = g.darts.slice(0, -1);
  g.ui.mult = 1;
  savePt();
  buzz(BUZZ.undo);
  sound('undo');
}

export const actions = {
  'pt-hit'(arg) { hit(String(arg)); },
  'pt-mult'(arg) { const g = store.pt; if (!g) return; const m = Number(arg); g.ui.mult = g.ui.mult === m ? 1 : m; refresh(); },
  'pt-undo'() { undoPt(); refresh(); },
  'pt-pause'() { if (store.pt) { store.pt.ui.pause = true; store.pt.ui.confirm = false; refresh(); } },
  'pt-resume'() { if (store.pt) { store.pt.ui.pause = false; store.pt.ui.confirm = false; refresh(); } },
  'pt-abandon'() { store.pt.ui.confirm = 'abandon'; refresh(); },
  'pt-delete'() { store.pt.ui.confirm = 'delete'; refresh(); },
  'pt-abandon-no'() { store.pt.ui.confirm = false; refresh(); },
  'pt-abandon-yes'() { archivePt(true); go('#/'); },
  'pt-delete-yes'() { deletePt(); go('#/'); },
  'pt-undo-end'() { const g = store.pt; undoPt(); go(`#/${g ? g.config.game : ''}`, { replace: true }); },
  'pt-home'() { archivePt(false); go('#/'); },
  'pt-rematch'() {
    const g = store.pt;
    if (!g) { go('#/', { replace: true }); return; }
    const c = g.config;
    const shuffled = !!g.shuffled;
    const players = shuffled ? [...c.players] : [...c.players.slice(1), c.players[0]];
    archivePt(false);
    if (c.game === 'killer') startKiller({ players, shuffle: shuffled });
    else startCible({ players, exercise: c.exercise, shuffle: shuffled });
    go(`#/${c.game}`, { replace: true });
  },
  'ptd-del'(id) { detailUi.del = id; refresh(); },
  'ptd-del-no'() { detailUi.del = null; refresh(); },
  'ptd-del-yes'(id) { detailUi.del = null; deleteGames([id]); go(backFrom('#/historique')); },
};
