// Soirée (lot 7.6, demande de Guillaume) : on débute la soirée avec ses joueurs ; « Nouvelle partie » les reprend, et
// leurs verres continuent d'une partie à l'autre (plus besoin de recompter les verres des parties d'avant). On ajoute
// des joueurs en cours de soirée (ici, ou en les ajoutant à une nouvelle partie). TERMINER LA SOIRÉE ne supprime rien :
// les parties gardent leurs verres et le cumul de la soirée (store.js, « soirée »).
import {
  store, activePlayers, playerById, currentState, resumeRoute, startSoiree, endSoiree, joinSoiree, leaveSoiree,
  soireeDrinks, soireeTotal, soireeAddDrink, soireeRemoveDrink, soireeDrinkTally, soireeEndBlocked, soireeDrinkEntries,
} from '../store.js';
import { esc, ico, topBar, plural } from '../dom.js';
import { avatarHtml } from '../avatars.js';
import { go, refresh, buzz, BUZZ, previousHash } from '../nav.js';
import { litersText } from '../../engine/alcohol.js';
import { autoBackup } from '../autobackup.js';
import { drinkSizeSeg, plusDrink, plusLabel, pintMode, drinkCount, drinkPair } from '../drinks.js';

let blockedMsg = null; // fin refusée : message d'une ligne
let ending = false; // confirmation de TERMINER LA SOIRÉE
let adding = false; // 0.35.0 : choix du joueur à ajouter (AJOUTER UN JOUEUR)

const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')} H ${String(d.getMinutes()).padStart(2, '0')}`; };

function draft() {
  if (!store.soireeDraft) {
    // Proposés d'office : les joueurs de la dernière partie (encore actifs).
    const active = new Set(activePlayers().map(p => p.id));
    store.soireeDraft = { players: ((store.lastSetup && store.lastSetup.players) || []).filter(id => active.has(id)) };
  }
  return store.soireeDraft;
}

const poolHtml = (ids, act) => {
  const pool = activePlayers().filter(p => !ids.includes(p.id));
  if (!store.players.length) return `<div class="empty" style="padding:20px 0"><p style="margin:0 0 14px">Aucun joueur pour l'instant.</p><a class="btn" href="#/joueur/nouveau">${ico('plus')} CRÉER UN JOUEUR</a></div>`;
  return pool.length
    ? `<div class="pool">${pool.map(p => `<button type="button" data-act="${act}" data-arg="${esc(p.id)}">${avatarHtml(p, 48)}<span class="nm ell">${esc(p.name)}</span></button>`).join('')}
       <a class="btn ghost" href="#/joueur/nouveau" style="min-height:104px;flex-direction:column;gap:6px;font-size:11px">${ico('plus')}NOUVEAU</a></div>`
    : '<p class="note">Tous les joueurs sont dans la soirée.</p>';
};

export function soireeScreen() {
  return store.soiree ? running() : before();
}

/** Avant : choisir les joueurs, DÉBUTER LA SOIRÉE. */
function before() {
  ending = false;
  const d = draft();
  const chosen = d.players.map(playerById);
  const list = chosen.length
    ? `<ol class="order">${chosen.map((p, i) => `<li>${avatarHtml(p, 40)}<span class="nm ell">${esc(p.name)}</span>
        <button type="button" class="mv" data-act="soiree-unpick" data-arg="${i}" aria-label="Retirer ${esc(p.name)}">${ico('close')}</button></li>`).join('')}</ol>`
    : '<p class="note" style="margin:0">Touchez les joueurs de la soirée.</p>';
  return `<div class="screen has-dock">${topBar('Soirée', '#/')}
    <div class="pad">
      <p class="note" style="margin-top:0">Une soirée regroupe plusieurs parties : ses joueurs sont repris à chaque nouvelle partie, et leurs verres continuent d'une partie à l'autre. D'autres joueurs peuvent la rejoindre en cours de route.</p>
      <div class="sec">Joueurs de la soirée <span class="n">${chosen.length}</span></div>
      ${list}
      <div class="sec">${chosen.length ? 'Ajouter' : 'Joueurs'}</div>
      ${poolHtml(d.players, 'soiree-pick')}
    </div>
    <div class="dock" data-layer><button type="button" class="btn primary big" data-act="soiree-start" ${chosen.length ? '' : 'disabled'}>${chosen.length ? `DÉBUTER LA SOIRÉE <small>${plural(chosen.length, 'JOUEUR', 'JOUEURS')}</small>` : 'CHOISIR LES JOUEURS'}</button></div>
  </div>`;
}

const DAYS = ['DIM.', 'LUN.', 'MAR.', 'MER.', 'JEU.', 'VEN.', 'SAM.'];
const MONTHS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
const hm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** Écran d'où l'on vient si c'est une partie en cours (le bouton verre des jeux), sinon l'accueil. */
const backHref = () => { const from = previousHash(); return from && /^#\/(jeu|cricket|killer|cible)$/.test(from) ? from : '#/'; };
/** Parties de la soirée (jouées, dans l'ordre) : le numéro « P1 » est le même que celui du tableau de bord. */
const soireeGameIds = sid => [...store.games, ...store.ckGames, ...store.ptGames, ...[store.current, store.ck, store.pt].filter(Boolean)]
  .filter(g => g.soiree === sid && !g.owner && g.darts && g.darts.length).sort((a, b) => a.startedAt - b.startedAt).map(g => g.id);

/** Pendant (maquette C, 0.35.0) : verres de chacun depuis le début de la soirée (− / compte / +1), derniers verres, ajout de joueurs, fin. */
function running() {
  const sv = store.soiree;
  const gids = soireeGameIds(sv.id);
  const entries = soireeDrinkEntries(sv.id);
  const total = soireeTotal();
  const at = d => new Date(d);
  const head = `${DAYS[at(sv.startedAt).getDay()]} ${at(sv.startedAt).getDate()} ${MONTHS[at(sv.startedAt).getMonth()]}`;
  const lastOf = id => entries.filter(e => e.p === id).sort((a, b) => a.t - b.t).pop();
  const rows = sv.players.map(id => {
    const p = playerById(id);
    const n = soireeDrinks(id);
    const last = lastOf(id);
    const gi = last && last.g ? gids.indexOf(last.g) : -1;
    const sub = last ? `dernier ${last.found ? 'retrouvé' : hm(last.t)}${gi >= 0 ? ` · P${gi + 1}` : ''}` : 'aucun verre';
    return `<li>${avatarHtml(p, 40)}<div class="col"><span class="nm ell">${esc(p.name)}</span>${n ? drinkCount(soireeDrinkTally(id)) : ''}<span class="last">${esc(sub)}</span></div>
      <button type="button" class="mv" data-act="soiree-minus" data-arg="${esc(id)}" ${n ? '' : 'disabled'} aria-label="Retirer le dernier verre de ${esc(p.name)}">${ico('minus')}</button>
      <span class="num"><b>${n}</b><small>VERRES</small></span>
      <button type="button" class="mv add" data-act="soiree-plus" data-arg="${esc(id)}" aria-label="${esc(plusLabel(p.name))}">+1</button>
      <button type="button" class="mv out" data-act="soiree-leave" data-arg="${esc(id)}" aria-label="${esc(p.name)} quitte la soirée">${ico('close')}</button></li>`;
  }).join('');
  // Derniers verres : les verres retrouvés à la mise à jour sont groupés (« Guillaume +2, Jérémy +2 »).
  const lines = [];
  const found = new Map();
  for (const e of entries) {
    if (e.found) { const k = e.t; if (!found.has(k)) found.set(k, []); found.get(k).push(e); continue; }
    lines.push({ t: e.t, text: `${esc(playerById(e.p).name)} +${e.v ? '1 pinte' : '1'}`, game: e.g ? gids.indexOf(e.g) : -1 });
  }
  for (const [t, list] of found) {
    const by = new Map(); for (const e of list) by.set(e.p, (by.get(e.p) || 0) + (e.v ? 2 : 1));
    const gi = gids.findIndex(id => id && [...store.games, ...store.ckGames, ...store.ptGames].some(g => g.id === id && Math.abs(g.startedAt - t) <= 1500));
    lines.push({ t, text: `${[...by].map(([p, n]) => `${esc(playerById(p).name)} +${n}`).join(', ')} <em>(retrouvés à la mise à jour)</em>`, game: gi });
  }
  lines.sort((a, b) => b.t - a.t);
  const lastList = lines.length ? `<ul class="vlast">${lines.slice(0, 8).map(l => `<li><span class="t">${hm(l.t)}</span><span>${l.text}</span><span class="t">${l.game >= 0 ? `P${l.game + 1}` : ''}</span></li>`).join('')}</ul>`
    : '<p class="note">Aucun verre pour l\'instant.</p>';
  if (blockedMsg && !soireeEndBlocked()) blockedMsg = null; // le refus ne reste pas affiché une fois la cause levée
  const end = ending
    ? `<div class="confirm" role="alertdialog" aria-label="Terminer la soirée ?"><p class="alert-h">TERMINER LA SOIRÉE ?</p>
        <p class="small">Les parties restent dans l'historique avec leurs verres. La prochaine partie repartira de zéro verre.</p>
        <div class="btns two"><button type="button" class="btn" data-act="soiree-end-no">NON</button><button type="button" class="btn alert" data-act="soiree-end-yes">TERMINER</button></div></div>`
    : `${blockedMsg ? `<p class="small" role="alert">${esc(blockedMsg)}</p>` : ''}<button type="button" class="btn danger" data-act="soiree-end">TERMINER LA SOIRÉE</button>`;
  const main = store.current || store.ck || store.pt
    ? `<a class="btn primary big" href="${resumeRoute()}">REPRENDRE LA PARTIE</a>`
    : '<a class="btn primary big" href="#/nouvelle">NOUVELLE PARTIE</a>';
  const pool = adding ? `<div class="sec">Ajouter à la soirée</div>${poolHtml(sv.players, 'soiree-join')}<p class="note">Un joueur ajouté à une nouvelle partie rejoint aussi la soirée. ✕ : le joueur quitte la soirée (ses verres restent comptés s'il revient).</p>` : '';
  return `<div class="screen has-dock">${topBar('Verres', backHref())}
    <div class="soiree-head inv"><b>SOIRÉE DU ${head}</b><span>${plural(total.units, 'verre servi', 'verres servis')} · ${litersText(total.liters)} · ${plural(gids.length, 'partie', 'parties')}</span></div>
    <div class="pad">
      ${drinkSizeSeg()}
      <div class="sec">Joueurs de la soirée <span class="n">${sv.players.length}</span></div>
      ${sv.players.length ? `<ul class="vrows">${rows}</ul>` : '<p class="note">Plus personne dans la soirée : ajoutez des joueurs.</p>'}
      <div class="sec">Derniers verres</div>${lastList}
      <p class="note">Un seul compteur par joueur pour toute la soirée, d'où qu'on vienne : +1 dès qu'un verre est servi, − retire le dernier. Les verres de 25 cl et les pintes sont comptés à part. Qui a bu ne conduit pas.</p>
      ${pool}
      <button type="button" class="btn ghost" data-act="soiree-adding" style="margin-top:12px">${ico(adding ? 'close' : 'plus')} ${adding ? 'FERMER' : 'AJOUTER UN JOUEUR'}</button>
      ${gids.length ? `<a class="btn" href="#/soiree/${esc(sv.id)}" style="margin-top:12px">${ico('stats')} TABLEAU DE BORD DE LA SOIRÉE</a>` : ''}
      <div class="sec">Fin de soirée</div>
      ${end}
    </div>
    <div class="dock" data-layer>${main}</div>
  </div>`;
}

export const actions = {
  'soiree-pick'(id) { const d = draft(); if (!d.players.includes(id)) d.players.push(id); refresh(); },
  'soiree-unpick'(i) { draft().players.splice(Number(i), 1); refresh(); },
  'soiree-start'() { const d = draft(); if (!d.players.length) return; startSoiree(d.players); store.soireeDraft = null; buzz(BUZZ.dart); refresh(); },
  'soiree-join'(id) { joinSoiree([id]); store.setupDraft = null; adding = false; refresh(); },
  'soiree-adding'() { adding = !adding; refresh(); },
  'soiree-leave'(id) { leaveSoiree(id); store.setupDraft = null; refresh(); },
  'soiree-plus'(id) { soireeAddDrink(id, Date.now(), pintMode()); buzz(BUZZ.dart); refresh(); },
  'soiree-minus'(id) { soireeRemoveDrink(id); buzz(BUZZ.undo); refresh(); },
  'soiree-end'() { ending = true; blockedMsg = null; refresh(); },
  'soiree-end-no'() { ending = false; refresh(); },
  // Lot 9 : la fin de soirée écrit une sauvegarde automatique (appli Android, réglage OUI).
  'soiree-end-yes'() {
    ending = false;
    const r = endSoiree();
    if (r && r.blocked) { blockedMsg = r.message; refresh(); return; } // rien n'est fait : aucun verre perdu
    blockedMsg = null; autoBackup(); go('#/');
  },
};
