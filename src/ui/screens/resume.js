// Strela — résumé d'une partie (refonte des stats, lot C2, 0.27.3, maquette 04 de docs/maquettes-refonte-stats/).
// En haut du détail d'une partie X01 (#/partie/<id>) et de Cricket (#/cricket/partie/<id>) : qui (avatar, victoire), le joueur
// regardé (sélecteur s'ils sont plusieurs), ses tuiles comparées à son habitude, la phrase de progression, la carte de chaleur
// de CETTE partie. Le tour par tour, les joueurs, les verres restent dessous, repliés. Les calculs : engine/resume.js.
import { store, profilePlayer, playerById, allGames, allCkGames } from '../store.js';
import { esc, ico, avg, pct, when } from '../dom.js';
import { avatarHtml } from '../avatars.js';
import { boardSvg } from '../board.js';
import { heatScale, heatLegend } from '../heat.js';
import { refresh } from '../nav.js';
import { label, defOf } from '../../engine/glossary.js';
import { x01Summary, cricketSummaryOf, hasPlayed } from '../../engine/resume.js';
import { countOf } from './stats.js';
import { isFoldOpen, pickedPlayer } from '../statsui.js';
import { statsPlayers } from './statsblocks.js';

// ------------------------------------------------------------------ joueur regardé
const pick = { gid: null, pid: null };
/**
 * Joueur du résumé : le dernier choisi pour cette partie, sinon celui du contexte d'arrivée (ami ou joueur choisi dans Stats,
 * joueur du badge) s'il a joué la partie, sinon le profil principal s'il y joue, sinon le gagnant, sinon le premier.
 */
export function resumePlayer(g, winnerId = null) {
  const ids = g.config.players;
  if (pick.gid === g.id && ids.includes(pick.pid)) return pick.pid;
  const ctx = pickedPlayer();
  if (ctx && ids.includes(ctx.id)) return ctx.id;
  const me = profilePlayer();
  if (me && ids.includes(me.id)) return me.id;
  return winnerId && ids.includes(winnerId) ? winnerId : ids[0];
}
/** Joueur dont les tuiles sont montrées en haut du détail, ou null s'il n'a pas lancé (les tableaux du dessous n'y répètent pas ses chiffres). */
export function tilesPlayer(g, { cricket = false, winnerId = null } = {}) {
  const pid = resumePlayer(g, winnerId);
  return hasPlayed(g, pid, cricket) ? pid : null;
}
/** Sommaire, tests et fenêtre d'un badge : joueur préparé. */
export function presetResumePlayer(gid = null, pid = null) { pick.gid = gid; pick.pid = pid; }

// ------------------------------------------------------------------ formats
/** « 03/12 20:42 » : date du Cricket (jour et mois sur deux chiffres, heure). */
const dayMonthTime = ms => {
  const d = new Date(ms), z = x => String(x).padStart(2, '0');
  return `${z(d.getDate())}/${z(d.getMonth() + 1)} ${z(d.getHours())}:${z(d.getMinutes())}`;
};
const num = x => { const r = Math.round(x * 10) / 10; return Number.isInteger(r) ? String(r) : String(r).replace('.', ','); };
const dec2 = v => (v === null || v === undefined ? '—' : (Math.round(v * 100) / 100).toFixed(2).replace('.', ','));
// fin : entier sans décimale quand c'en est un (8 fléchettes), sinon une décimale (7,5).
const fin = v => (v === null || v === undefined ? '—' : Number.isInteger(Math.round(v * 10) / 10) ? String(Math.round(v * 10) / 10) : avg(v));
const VALUE = { avg, fin, int: v => (v === null || v === undefined ? '—' : String(Math.round(v))), pct, dec2, win: v => (v === null || v === undefined ? '—' : v ? 'Gagnée' : 'Perdue'), done: v => (v === null || v === undefined ? '—' : v ? 'Oui' : 'Non') };
const HABIT = { avg, fin, int: avg, pct, dec2, win: pct, done: pct };
function deltaText(t) {
  const d = Math.abs(t.delta);
  const n = t.fmt === 'pct' ? `${num(d * 100)} pt${d * 100 >= 2 ? 's' : ''}` : t.fmt === 'dec2' ? dec2(d) : t.fmt === 'fin' ? fin(d) : avg(d);
  return `${t.delta > 0 ? '+' : '−'}${n}`;
}
function trendLine(t) {
  if (t.sense === null) return '';
  if (t.sense === 'egal') return '<span class="ktr eq">comme d\'habitude</span>';
  const better = t.sense === 'mieux';
  return `<span class="ktr ${better ? 'up' : 'down'}">${t.delta > 0 ? '▲' : '▼'} ${deltaText(t)} · ${better ? 'mieux' : 'moins bien'}</span>`;
}
function tile(t, pid, linkable, space = 'p') {
  const hab = t.habit === null ? 'pas encore d\'habitude' : t.fmt === 'win' ? `habitude ${pct(t.habit)} de victoires` : t.fmt === 'done' ? `habitude ${pct(t.habit)} de parties finies` : `habitude ${HABIT[t.fmt](t.habit)}`;
  const inner = `<small>${esc(label(t.term))}</small><b>${VALUE[t.fmt](t.value)}${t.extra ? `<small> · ${esc(t.extra)}</small>` : ''}</b>${trendLine(t)}<span class="kd">${hab}</span>`;
  const cls = `ktile${t.wide ? ' rs-wide' : ''}`;
  return t.ind && linkable
    ? `<a class="${cls}" href="#/indicateur/${space}/${encodeURIComponent(pid)}/${t.ind}" data-k="${t.k}">${inner}<span class="ksrc">${ico('chev')}</span></a>`
    : `<div class="${cls}" data-k="${t.k}">${inner}</div>`;
}

// ------------------------------------------------------------------ carte de chaleur de la partie
function heat(seg) {
  let max = 1;
  for (let s = 1; s <= 20; s++) max = Math.max(max, ...seg[s]);
  max = Math.max(max, seg[25][0], seg[25][1]);
  const op = c => (c > 0 ? Math.pow(c / max, 0.6) : 0);
  return boardSvg({ size: 320, heat: key => op(countOf(seg, key)), heatScale: heatScale(), cls: 'board', label: 'Carte de chaleur de la partie', counts: sct => seg[sct].reduce((a, b) => a + b, 0) });
}

// ------------------------------------------------------------------ (i) replié
const HABIT_INFO = `${esc(defOf('habit').split(' Sans filtre')[0])} Ici, la flèche compare cette partie à cette habitude : ▲ mieux, ▼ moins bien. Pour le nombre de fléchettes de la finition, seules les parties du même départ comptent.`;
function habitInfo() {
  const key = 'rs-i-habitude';
  const open = isFoldOpen(key);
  return `<div class="sx-fold" data-fold="${key}"><button type="button" class="defrow" data-act="sx-fold" data-arg="${key}" aria-expanded="${open}">${ico('info')}<span>Habitude : c'est quoi ?</span>${ico(open ? 'up' : 'down')}</button>
    <div class="fold-body spx-ibody"${open ? '' : ' hidden'}><p class="infobox" role="note">${HABIT_INFO}</p></div></div>`;
}

// ------------------------------------------------------------------ le bloc
/**
 * Résumé du haut du détail. `g` : la partie ; `cricket` : Cricket ; `winnerId` : gagnant (identifiant) ou null.
 * Rend l'en-tête (joueur, date, issue), le sélecteur, le titre, les tuiles, le (i) Habitude, la phrase et la carte de chaleur.
 */
export function resumeHtml(g, { cricket = false, winnerId = null, sub = '', solo = false, history = null } = {}) {
  const pid = resumePlayer(g, winnerId);
  const p = playerById(pid);
  const mine = pid === (profilePlayer() || {}).id;
  const sum = cricket ? cricketSummaryOf(g, pid, history || allCkGames(), { third: !mine, solo }) : x01Summary(g, pid, history || allGames(), { third: !mine, solo });
  const linkable = statsPlayers().some(q => q.id === pid); // joueur distant, supprimé ou inconnu : pas de fiche à ouvrir
  const others = g.config.players.filter(id => id !== pid).map(id => `<b>${esc(playerById(id).name)}</b>`);
  const names = others.length > 1 ? `${others.slice(0, -1).join(', ')} et ${others[others.length - 1]}` : others[0];
  const outcome = solo ? (g.abandoned ? 'Partie arrêtée' : !sum.played ? 'N\'a pas lancé' : sum.won ? 'Partie finie' : 'Partie non terminée') : g.abandoned ? 'Partie abandonnée' : !sum.played ? 'N\'a pas lancé' : winnerId === null ? 'Partie non terminée'
    : sum.won ? `Victoire${names ? ` contre ${names}` : ''}` : names ? `Défaite · gagnée par <b>${esc(playerById(winnerId).name)}</b>` : 'Partie terminée';
  const volees = sum.visits ? ` · ${sum.visits} volée${sum.visits > 1 ? 's' : ''}` : '';
  const multi = g.config.players.length > 1;
  const who = multi ? `<div class="rs-who" role="group" aria-label="Joueur du résumé">${g.config.players.map(id => {
    const q = playerById(id);
    return `<button type="button" class="rs-p" data-act="rs-pick" data-arg="${esc(`${g.id}|${id}`)}" aria-pressed="${id === pid}">${avatarHtml(q, 30)}<span class="nm ell">${esc(q.name)}</span></button>`;
  }).join('')}</div>` : '';
  // L'étoile de victoire est hors de l'ellipse du nom : un nom long ne la fait pas disparaître.
  const head = `<div class="rs-head">${avatarHtml(p, 56)}<div class="rs-id"><div class="rs-nm"><b class="nm ell">${esc(p.name)}</b>${sum.won ? `<span class="rs-star">${ico('starf')}</span>` : ''}</div>
      <span class="rs-date">${esc(cricket && !solo ? dayMonthTime(g.startedAt) : when(g.startedAt))}${sub ? ` · ${sub}` : ''}</span></div></div>
    <p class="rs-out">${outcome}${volees}</p>`;
  // Le nombre de fléchettes n'est dit qu'une fois : si la tuile « Fléchettes pour finir » le montre déjà, la légende le tait.
  const finTile = sum.tiles.find(t => t.k === 'dartsToFinish');
  const legend = finTile && finTile.value === sum.darts ? esc(heatLegend())
    : `<b>${esc(`${sum.darts} fléchette${sum.darts > 1 ? 's' : ''} sur cette partie`)}</b><br>${esc(heatLegend())}`;
  const tiles = sum.played
    ? `<div class="sec"><span>${mine ? 'Ton résumé' : `Résumé · ${esc(p.name)}`}</span></div>
      <div class="kgrid spx-grid rs-grid">${sum.tiles.map(t => tile(t, pid, linkable, solo ? 'e' : 'p')).join('')}</div>${habitInfo()}
      ${sum.phrase ? `<p class="rs-prog">${ico('trophy')}<span>${esc(sum.phrase)}</span></p>` : ''}
      <div class="sec"><span>Carte de chaleur</span></div>
      <section class="card2 rs-heat">${heat(sum.segments)}<p class="note rs-leg">${legend}</p></section>`
    : '<p class="note">Aucune fléchette de ce joueur dans cette partie.</p>';
  return `${who}${head}${tiles}`;
}

export const actions = {
  'rs-pick'(arg) { const i = String(arg).indexOf('|'); pick.gid = String(arg).slice(0, i); pick.pid = String(arg).slice(i + 1); refresh(); },
};
