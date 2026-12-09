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
import { x01Summary, cricketSummaryOf } from '../../engine/resume.js';
import { countOf } from './stats.js';
import { isFoldOpen } from '../statsui.js';

// ------------------------------------------------------------------ joueur regardé
const pick = { gid: null, pid: null };
/** Joueur du résumé : le dernier choisi pour cette partie, sinon le profil principal s'il y joue, sinon le gagnant, sinon le premier. */
export function resumePlayer(g, winnerId = null) {
  const ids = g.config.players;
  if (pick.gid === g.id && ids.includes(pick.pid)) return pick.pid;
  const me = profilePlayer();
  if (me && ids.includes(me.id)) return me.id;
  return winnerId && ids.includes(winnerId) ? winnerId : ids[0];
}
/** Sommaire et tests : joueur préparé. */
export function presetResumePlayer(gid = null, pid = null) { pick.gid = gid; pick.pid = pid; }

// ------------------------------------------------------------------ formats
const num = x => { const r = Math.round(x * 10) / 10; return Number.isInteger(r) ? String(r) : String(r).replace('.', ','); };
const dec2 = v => (v === null || v === undefined ? '—' : (Math.round(v * 100) / 100).toFixed(2).replace('.', ','));
const VALUE = { avg, int: v => (v === null || v === undefined ? '—' : String(Math.round(v))), pct, dec2, win: v => (v === null || v === undefined ? '—' : v ? 'Gagnée' : 'Perdue') };
const HABIT = { avg, int: avg, pct, dec2, win: pct };
function deltaText(t) {
  const d = Math.abs(t.delta);
  const n = t.fmt === 'pct' ? `${num(d * 100)} pt${d * 100 >= 2 ? 's' : ''}` : t.fmt === 'dec2' ? dec2(d) : avg(d);
  return `${t.delta > 0 ? '+' : '−'}${n}`;
}
function trendLine(t) {
  if (t.sense === null) return '';
  if (t.sense === 'egal') return '<span class="ktr eq">comme d\'habitude</span>';
  const better = t.sense === 'mieux';
  return `<span class="ktr ${better ? 'up' : 'down'}">${t.delta > 0 ? '▲' : '▼'} ${deltaText(t)} · ${better ? 'mieux' : 'moins bien'}</span>`;
}
function tile(t, pid) {
  const hab = t.habit === null ? 'pas encore d\'habitude' : t.fmt === 'win' ? `habitude ${pct(t.habit)} de victoires` : `habitude ${HABIT[t.fmt](t.habit)}`;
  const inner = `<small>${esc(label(t.term))}</small><b>${VALUE[t.fmt](t.value)}</b>${trendLine(t)}<span class="kd">${hab}</span>`;
  const cls = `ktile${t.wide ? ' rs-wide' : ''}`;
  return t.ind
    ? `<a class="${cls}" href="#/indicateur/p/${encodeURIComponent(pid)}/${t.ind}" data-k="${t.k}">${inner}<span class="ksrc">${ico('chev')}</span></a>`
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
export function resumeHtml(g, { cricket = false, winnerId = null, sub = '' } = {}) {
  const pid = resumePlayer(g, winnerId);
  const p = playerById(pid);
  const sum = cricket ? cricketSummaryOf(g, pid, allCkGames()) : x01Summary(g, pid, allGames());
  const others = g.config.players.filter(id => id !== pid).map(id => `<b>${esc(playerById(id).name)}</b>`);
  const names = others.length > 1 ? `${others.slice(0, -1).join(', ')} et ${others[others.length - 1]}` : others[0];
  const outcome = g.abandoned ? 'Partie abandonnée' : !sum.played ? 'N\'a pas lancé' : winnerId === null ? 'Partie non terminée'
    : sum.won ? `Victoire${names ? ` contre ${names}` : ''}` : names ? `Défaite · gagnée par <b>${esc(playerById(winnerId).name)}</b>` : 'Partie terminée';
  const volees = sum.visits ? ` · ${sum.visits} volée${sum.visits > 1 ? 's' : ''}` : '';
  const multi = g.config.players.length > 1;
  const who = multi ? `<div class="rs-who" role="group" aria-label="Joueur du résumé">${g.config.players.map(id => {
    const q = playerById(id);
    return `<button type="button" class="rs-p" data-act="rs-pick" data-arg="${esc(`${g.id}|${id}`)}" aria-pressed="${id === pid}">${avatarHtml(q, 30)}<span class="nm ell">${esc(q.name)}</span></button>`;
  }).join('')}</div>` : '';
  const head = `<div class="rs-head">${avatarHtml(p, 56)}<div class="rs-id"><b class="nm ell">${esc(p.name)}${sum.won ? ` <span class="rs-star">${ico('starf')}</span>` : ''}</b>
      <span class="rs-date">${esc(when(g.startedAt))}${sub ? ` · ${sub}` : ''}</span></div></div>
    <p class="rs-out">${outcome}${volees}</p>`;
  const mine = pid === (profilePlayer() || {}).id;
  const tiles = sum.played
    ? `<div class="sec"><span>${mine ? 'Ton résumé' : `Résumé · ${esc(p.name)}`}</span></div>
      <div class="kgrid spx-grid rs-grid">${sum.tiles.map(t => tile(t, pid)).join('')}</div>${habitInfo()}
      ${sum.phrase ? `<p class="rs-prog">${ico('trophy')}<span>${esc(sum.phrase)}</span></p>` : ''}
      <div class="sec"><span>Carte de chaleur</span></div>
      <section class="card2 rs-heat">${heat(sum.segments)}<p class="note rs-leg"><b>${esc(`${sum.darts} fléchette${sum.darts > 1 ? 's' : ''} sur cette partie`)}</b><br>${esc(heatLegend())}</p></section>`
    : '<p class="note">Aucune fléchette de ce joueur dans cette partie.</p>';
  return `${who}${head}${tiles}`;
}

export const actions = {
  'rs-pick'(arg) { const i = String(arg).indexOf('|'); pick.gid = String(arg).slice(0, i); pick.pid = String(arg).slice(i + 1); refresh(); },
};
