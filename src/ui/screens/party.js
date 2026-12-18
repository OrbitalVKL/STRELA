// Strela — Killer et jeux de cible à plusieurs (0.34.0, docs/killer-et-cible.md). Même fonctionnement que le Cricket
// (lot 10) : la partie en cours est `store.pt`, les parties closes `store.ptGames`.
// Écrans : Killer (#/killer : tirage des numéros puis jeu ; #/killer/fin), jeu de cible (#/cible ; #/cible/fin), détail
// d'une partie close (#/partie-jeu/<id>). Moteurs : engine/killer.js, engine/cible.js.
// Saisie des jeux de cible : une fléchette à la fois ; la main passe toute seule après 3 fléchettes (pas de VALIDER) ; ANNULER
// retire la dernière fléchette, même d'une volée précédente. SIMPLE / DOUBLE / TRIPLE armé, retombe sur SIMPLE après chaque fléchette.
// Killer (0.38.0, docs/killer-craie.md) : tirage au pavé, puis écran « tableau à la craie » (toucher la ligne d'un joueur),
// dessins et animations dans src/ui/killerfx.js.
import { store, playerById, ptState, savePt, archivePt, deletePt, startKiller, startCible, deleteGames, animationsOn } from '../store.js';
import { esc, ico, topBar, plural, maquetteButtons } from '../dom.js';
import { soireeGlass } from '../drinks.js';
import { boardSvg } from '../board.js';
import { avatarHtml, colorIndex } from '../avatars.js';
import { computeKiller, killerRanking, previewKiller, undoKillerDarts } from '../../engine/killer.js';
import { heartSvg, skullSvg, gunTag, giveTag, dartSvg, pickWeapon, shotFx, gainFx, showAlert, outFx } from '../killerfx.js';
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
  'Chacun tire son numéro de la main gauche. Tout le monde part de 0 vie.',
  'Sous 3 vies, on ne peut que donner : une touche sur son numéro ou sur celui d\'un autre en jeu lui donne des vies, personne n\'en perd.',
  'À 3 vies ou plus, on est KILLER : seul un killer retire des vies, à l\'autre ou à lui-même sur son propre numéro.',
  'Toucher la ligne d\'un joueur = avoir touché son numéro. Deux ou trois appuis rapprochés (moins d\'une seconde) = double ou triple.',
  'SUIVANT passe les fléchettes restantes (ratées) ; après 3 fléchettes, la main passe toute seule. ANNULER retire le dernier geste.',
  'Éliminé à −1 vie. Le dernier en vie gagne.',
]);

/** Règles 1 (parties d'avant la 0.38.0, sans `config.rules`) : texte court du menu pause. */
export const KILLER_RULES_V1 = Object.freeze([
  'Chacun tire son numéro de la main gauche. Tout le monde part de 0 vie.',
  'Sous 3 vies : son numéro donne des vies ; le numéro d\'un autre en jeu lui donne des vies, mais on perd autant (on les lui VOLE).',
  'À 3 vies ou plus, on est KILLER : sur son numéro on perd des vies, sur celui d\'un autre c\'est lui qui en perd.',
  'Éliminé à −1 vie. Le dernier en vie gagne.',
]);
const rulesOf = g => (g.config.rules === 2 ? KILLER_RULES : KILLER_RULES_V1);

const colorOf = p => `var(--av-${colorIndex(p.avatar?.color)})`;
const nameOf = (g, rank) => playerById(g.config.players[rank]).name;
const caps = t => String(t).toUpperCase();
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
    ${g.ui.pause ? pauseSheet(g, `<ol class="rules">${rulesOf(g).map(r => `<li>${esc(r)}</li>`).join('')}</ol>`) : ''}
  </div>`;
}

// ------------------------------------------------------------------ Killer : jeu (tableau à la craie, 0.38.0)
// Une ligne par joueur ; toucher la ligne (numéro ou cœurs) = le lanceur a touché ce numéro. Des appuis rapprochés sur la
// même ligne (moins d'une seconde) font un double ou un triple. L'appui en attente (`kc.pend`) ne vit qu'en mémoire : il
// est enregistré à la fin du délai, à l'appui sur une autre ligne ou à SUIVANT, par le chemin habituel (g.darts, savePt).
const KWAIT = 1000;
// `vshown` : nombre de volées closes de l'état affiché (un SUIVANT appuyé pendant une animation vise la volée qu'on voit) ;
// `wake` : fin anticipée du maintien d'affichage (SUIVANT appuyé alors que la volée close est encore montrée).
const kc = { gid: null, epoch: 0, pend: null, timer: null, busy: false, hold: null, finishing: null, queue: [], lastWeapon: {}, vshown: 0, wake: null };

/** Remise à zéro quand on change de partie (l'appui en attente, la file et le maintien d'affichage sont oubliés). */
function kcReset(gid) {
  clearTimeout(kc.timer);
  Object.assign(kc, { gid, epoch: kc.epoch + 1, pend: null, timer: null, busy: false, hold: null, finishing: null, queue: [], vshown: 0 });
  if (kc.wake) kc.wake();
  document.querySelectorAll('.kalert').forEach(e => e.remove()); // alerte d'une autre partie ou d'une scène de maquette
}

/** Attente du maintien d'affichage de la volée close, que SUIVANT peut écourter. */
function holdSleep(ms) {
  return new Promise(res => {
    const done = () => { clearTimeout(t); if (kc.wake === done) kc.wake = null; res(); };
    const t = setTimeout(done, ms);
    kc.wake = done;
  });
}

/** Sommaire de maquette : un appui en attente figé (barre de temps pleine) sur la ligne `rank`, m fois. */
export function killerScenePend(rank, m) {
  kcReset(store.pt.id);
  kc.pend = { rank, m, t0: Date.now(), still: true };
}
/** Sommaire de maquette : l'alerte d'élimination de la ligne `rank`, sans délai de fermeture. */
export function killerSceneAlert(rank) {
  kcReset(store.pt.id);
  const g = store.pt;
  setTimeout(() => {
    if (store.pt !== g || !location.hash.startsWith('#/killer')) return;
    showAlert({ name: playerById(g.config.players[rank]).name, num: ptState().numbers[rank], weapon: 'PISTOLET', animate: false, ms: 600000 });
    // La scène est figée : l'alerte part dès qu'on change d'écran (elle ne reste jamais sur la page suivante).
    window.addEventListener('hashchange', () => document.querySelectorAll('.kalert').forEach(e => e.remove()), { once: true });
  }, 80);
}

const dartText = d => (d.segment === 0 ? '–' : `${d.multiplier === 3 ? 'T' : d.multiplier === 2 ? 'D' : ''}${d.segment}`);
const isPlus = e => e.kind === 'gain' || e.kind === 'give';

/** Les trois fléchettes de la volée dans le bandeau : à lancer (encadrée), en saisie (pleine, « ×2 »), lancée (grisée, « D14 −2 »). */
function volHtml(vol, pend) {
  const ds = vol.darts;
  let h = '<span class="kvol" role="group" aria-label="Fléchettes de la volée">';
  for (let i = 0; i < 3; i++) {
    const d = ds[i];
    const now = !d && i === ds.length;
    let cls = 'kidle', lab = '';
    if (d) {
      const e = vol.effects[i];
      cls = `done${isPlus(e) ? ' g' : ''}`;
      lab = `${dartText(d)}${e.kind === 'none' ? '' : `<em>${isPlus(e) ? '+' : MINUS}${e.amount}</em>`}`;
    } else if (now) {
      cls = pend ? 'now aim' : 'now';
      lab = pend ? `×${pend.m}` : '';
    }
    h += `<span class="kdt ${cls}">${dartSvg}<small>${lab}</small></span>`;
  }
  return `${h}</span>`;
}

/** Cases marquées par l'appui en attente : [{ rank, plus, k, from, to }] d'après `previewKiller` (rien n'est enregistré). */
function pendMarks(g, s) {
  const p = kc.pend;
  if (!p) return [];
  const dart = makeDart(s.numbers[p.rank], p.m);
  const e = dart && previewKiller(g.config, g.darts, dart);
  if (!e || e.kind === 'none') return [];
  const cur = s.currentPlayer;
  const mk = (rank, plus) => {
    const n = Math.max(0, s.lives[rank]);
    return plus ? { rank, plus, k: e.amount, from: n, to: n + e.amount } : { rank, plus, k: e.amount, from: Math.max(0, n - e.amount), to: Math.max(n, 1) };
  };
  if (e.kind === 'gain') return [mk(cur, true)];
  if (e.kind === 'give') return [mk(e.target, true)];
  if (e.kind === 'hit') return [mk(e.target, false)];
  if (e.kind === 'self') return [mk(cur, false)];
  return [mk(cur, false), mk(e.target, true)]; // règles 1 (parties d'avant la 0.38) : le lanceur perd, l'autre gagne
}

function killerRow(g, s, i, pl, ctx) {
  const out = s.out[i];
  const lives = s.lives[i];
  const k = !out && s.killer[i];
  const isCur = !out && i === ctx.cur;
  const n = Math.max(0, lives);
  const mark = ctx.marks.find(m => m.rank === i);
  const total = Math.min(24, Math.max(3, n, mark && mark.plus ? mark.to : 0));
  const num = s.numbers[i];
  const label = `Touche sur le ${num} de ${pl.name}`;
  let cells = '';
  for (let c = 0; c < total; c++) {
    const full = c < n;
    let cls = 'c';
    if (mark && c >= mark.from && c < mark.to) cls += mark.plus ? ' kmkp' : ' kmk';
    const inner = heartSvg(full, k);
    cells += out ? `<span class="${cls}">${heartSvg(false)}</span>`
      : `<button type="button" class="${cls}" data-act="pt-krow" data-arg="${i}" data-press aria-label="${esc(label)}">${inner}</button>`;
    if (c === 2) cells += `<span class="sep${k ? ' k' : ''}"></span>`;
  }
  let tag = '';
  if (!out) {
    if (isCur) tag = k ? `<i class="jtag k">▶ ${gunTag(11)} TIRE</i>` : `<i class="jtag">▶ ${giveTag(12)} ${g.config.rules === 2 ? 'DONNE' : 'VOLE'}</i>`;
    else if (k) tag = `<i class="ktag">${gunTag(11)}KILLER</i>`;
    else if (n === 0) tag = '<i class="tag">ENCORE EN JEU</i>';
  }
  const cnt = out ? `<span class="outtxt">${skullSvg(22)}ÉLIMINÉ</span>` : `<span class="cnt">${n}<small>${n > 1 ? 'VIES' : 'VIE'}</small></span>`;
  const pnInner = `<b data-shrink>${num}</b><small>N°</small>`;
  const pn = out ? `<div class="pn">${pnInner}</div>`
    : `<button type="button" class="pn" data-act="pt-krow" data-arg="${i}" data-press aria-label="${esc(label)}">${pnInner}</button>`;
  // Barre de temps : durée totale KWAIT, délai négatif = temps déjà écoulé (un redessin reprend où elle en était).
  const here = kc.pend && kc.pend.rank === i;
  const spent = here ? (kc.pend.still ? 0 : Math.max(0, Math.min(KWAIT - 50, Date.now() - kc.pend.t0))) : 0;
  const bar = here ? `<span data-layer class="ktbar${mark && mark.plus ? ' g' : ''}${kc.pend.still ? ' kfrozen' : ''}" style="--wait:${KWAIT}ms;--ktd:-${Math.round(spent)}ms"><i></i></span>` : '';
  const pend = ctx.marks.filter(m => m.rank === i).map(m => `<span data-layer class="kpend${m.plus ? ' g' : ''}">${m.plus ? '+' : MINUS}${m.k}</span>`).join('');
  return `<li class="kline${k ? ' kill' : ''}${out ? ' out' : ''}${isCur ? ' cur' : ''}" data-krow="${i}" style="--pc:${colorOf(pl)}">
    ${pn}
    <div class="kbody"><div class="l1">${avatarHtml(pl, 26)}<span class="nm ell">${esc(pl.name)}</span>${tag}<span class="sp"></span>${cnt}</div><div class="lives">${cells}</div></div>
    <div class="kfx"></div>${bar}${pend}</li>`;
}

function killerPlay(g, s) {
  const ids = g.config.players;
  const players = ids.map(playerById);
  const hold = kc.hold && kc.hold.gid === g.id ? kc.hold : null;
  const cur = hold ? hold.player : s.currentPlayer;
  const vol = hold || s.visit;
  const ctx = { cur, marks: pendMarks(g, s) };
  const rows = players.map((pl, i) => killerRow(g, s, i, pl, ctx)).join('');
  const n = ids.length;
  const dense = n >= 8 ? ' d8' : n >= 6 ? ' d6' : '';
  const canUndo = !!(g.darts.length || kc.pend);
  return `<div class="game kgame ptplay" data-kgame>
    <header class="kband inv" data-layer><span class="cn ell">${esc(players[cur].name)}</span>${volHtml(vol, kc.pend)}${soireeGlass()}
      <button type="button" class="act" data-act="pt-pause" aria-label="Pause">${ico('pause')}</button></header>
    <ul class="klines${dense}${n >= 5 ? ' two' : ''}" style="--n:${n}">${rows}</ul>
    <div class="kfoot" data-layer>
      <button type="button" class="undo" data-act="pt-kundo" data-press ${canUndo ? '' : 'disabled'}>ANNULER</button>
      <button type="button" class="nx${vol.darts.length >= 3 ? ' go' : ''}" data-act="pt-knext" data-press>SUIVANT</button>
    </div>
    ${g.ui.pause ? pauseSheet(g, `<ol class="rules">${rulesOf(g).map(r => `<li>${esc(r)}</li>`).join('')}</ol>`) : ''}
  </div>`;
}

export function killerScreen() {
  const g = store.pt;
  if (!g || g.config.game !== 'killer') { go('#/', { replace: true }); return ''; }
  if (kc.gid !== g.id) kcReset(g.id);
  const s = ptState();
  if (s.status === 'finished' && kc.finishing !== g.id) { go('#/killer/fin', { replace: true }); return ''; }
  return s.phase === 'draw' ? killerDraw(g, s) : killerPlay(g, s);
}

// ------------------------------------------------------------------ Killer : saisie (appuis, SUIVANT, ANNULER)
/** Partie de Killer en cours, en phase de jeu, ou null. */
function kGame() {
  const g = store.pt;
  if (!g || g.config.game !== 'killer' || g.ui.pause || kc.gid !== g.id) return null;
  const s = ptState();
  return s.phase === 'play' && s.status === 'playing' ? g : null;
}

/** Appui sur la ligne `rank` : il rejoint l'appui en attente de cette ligne (double, triple) ou en commence un. */
function kTap(rank) {
  const g = kGame();
  if (!g) return;
  const s = ptState();
  if (!(rank >= 0 && rank < s.out.length) || s.out[rank]) return;
  if (kc.busy) { if (kc.queue.length < 8) kc.queue.push({ t: 'tap', rank }); return; }
  // Autre ligne, ou 4e appui sur la même : l'appui en attente est enregistré, puis celui-ci en commence un nouveau.
  if (kc.pend && (kc.pend.rank !== rank || kc.pend.m >= 3)) { kc.queue.unshift({ t: 'tap', rank }); kCommit(); return; }
  if (kc.pend) kc.pend.m++; else kc.pend = { rank, m: 1, t0: 0 };
  kc.pend.t0 = Date.now();
  clearTimeout(kc.timer);
  kc.timer = setTimeout(kCommit, KWAIT);
  sound('kc-tap');
  buzz(12);
  refresh();
}

/** Rejoue ce qui a été tapé pendant une animation. */
function kDrain() {
  while (!kc.busy && kc.queue.length) {
    const q = kc.queue.shift();
    if (q.t === 'tap') kTap(q.rank);
    else if (q.t === 'undo') kUndo();
    else kFill(q.vlen);
  }
}

/** Après une fléchette qui ferme la volée : on laisse voir les trois fléchettes lancées un instant (animations seulement). */
function kHold(g, before, anim) {
  const s = ptState();
  if (s.visits.length <= before) return false;
  const closed = s.visits[s.visits.length - 1];
  if (anim || s.status === 'finished') kc.hold = { gid: g.id, player: closed.player, darts: closed.darts, effects: closed.effects };
  return true;
}

/**
 * Enregistre l'appui en attente : animation de l'effet puis nouvel état ; fin de partie après l'alerte d'élimination.
 * `quiet` (ouverture de la pause) ou écran quitté / pause ouverte pendant l'attente : enregistré tout de suite, sans animation.
 */
async function kCommit({ quiet = false } = {}) {
  clearTimeout(kc.timer);
  kc.timer = null;
  const p = kc.pend;
  if (!p) return;
  kc.pend = null;
  const g = store.pt;
  if (!g || g.id !== kc.gid || g.config.game !== 'killer') { kDrain(); return; }
  quiet = quiet || !location.hash.startsWith('#/killer') || !!g.ui.pause;
  const epoch = kc.epoch;
  kc.busy = true;
  try {
    const anim = !quiet && !!animationsOn();
    const s0 = ptState();
    if (s0.phase !== 'play' || s0.status !== 'playing') return;
    const dart = makeDart(s0.numbers[p.rank], p.m);
    const e = dart && previewKiller(g.config, g.darts, dart);
    if (!e) return;
    const shooter = s0.currentPlayer;
    kc.vshown = s0.visits.length;
    refresh(); // l'état d'avant, sans marques ni barre de temps
    g.darts = [...g.darts, dart];
    savePt();
    log('saisie', `Killer : fléchette ${g.darts.length} ${formatDart(dart)}`);
    const s1 = ptState();
    const finished = s1.status === 'finished';
    if (finished) kc.finishing = g.id;
    // Perte : une arme tire dans les cœurs (celui qui perd : la cible touchée, ou le lanceur sur son propre numéro).
    let weapon = null;
    if (!quiet && (e.kind === 'hit' || e.kind === 'self' || e.kind === 'steal')) {
      const victim = e.kind === 'hit' ? e.target : shooter;
      weapon = pickWeapon(e.amount, kc.lastWeapon);
      await shotFx(victim, { n: s0.lives[victim], k: e.amount, red: s0.killer[victim], w: weapon, animate: anim });
      if (epoch !== kc.epoch) return;
    }
    const closes = kHold(g, s0.visits.length, anim);
    refresh(); // l'état d'après
    const gain = e.kind === 'gain' ? shooter : e.kind === 'give' || e.kind === 'steal' ? e.target : null;
    if (!quiet && gain !== null) gainFx(gain, { before: s0.lives[gain], k: e.amount, becameKiller: !s0.killer[gain] && s1.killer[gain], animate: anim });
    if (!quiet) {
      for (const q of e.eliminated) {
        const row = document.querySelector(`[data-krow="${q}"]`);
        if (row) row.classList.add('justout');
        outFx();
        await showAlert({ name: playerById(g.config.players[q]).name, num: s1.numbers[q], weapon: weapon && weapon.n, animate: anim });
        if (epoch !== kc.epoch) return;
      }
    }
    if (finished) {
      if (!quiet) { sound('finish'); say(`Partie, ${nameOf(g, s1.winner)} !`); }
      kc.hold = null;
      kc.finishing = null;
      // L'écran de fin seulement si on est encore sur le jeu (pas parti ailleurs pendant l'animation).
      if (location.hash === '#/killer') go('#/killer/fin');
      return;
    }
    if (closes && anim) { await holdSleep(e.kind === 'none' || !gain ? 700 : 900); if (epoch !== kc.epoch) return; }
    if (kc.hold) { kc.hold = null; refresh(); }
  } finally {
    if (epoch === kc.epoch) { kc.busy = false; kc.hold = null; kDrain(); }
  }
}

/** Les fléchettes restantes de la volée sont ratées (SUIVANT) ; `vlen` : nombre de volées closes de la volée visée. */
async function kFill(vlen) {
  const g = kGame();
  if (!g) return;
  if (kc.pend) { kc.queue.unshift({ t: 'fill', vlen }); kCommit(); return; }
  const s0 = ptState();
  if (s0.visits.length > vlen) return; // la main est déjà passée (3e fléchette, ou autre) : jamais de ratés pour un autre joueur
  const epoch = kc.epoch;
  kc.busy = true;
  kc.vshown = s0.visits.length;
  try {
    const anim = !!animationsOn();
    let s = s0;
    do {
      g.darts = [...g.darts, makeDart(0, 1)];
      s = ptState();
    } while (s.status === 'playing' && s.visits.length === s0.visits.length);
    savePt();
    log('saisie', `Killer : SUIVANT, fléchettes ${g.darts.length} ratées`);
    sound('miss');
    buzz(BUZZ.dart);
    kHold(g, s0.visits.length, anim);
    refresh();
    if (anim) { await holdSleep(700); if (epoch !== kc.epoch) return; }
  } finally {
    if (epoch === kc.epoch) { kc.busy = false; kc.hold = null; refresh(); kDrain(); }
  }
}

/**
 * SUIVANT : ne vaut que pour la volée en cours au moment de l'appui. Si la volée close est encore montrée (maintien après
 * la 3e fléchette), il ne fait que terminer l'affichage ; pendant une animation, il vise la volée qu'on voit (sans effet
 * si la main passe pendant l'animation).
 */
function kNext() {
  const g = kGame();
  if (!g) return;
  const s = ptState();
  if (kc.hold) { if (kc.wake) kc.wake(); return; }
  if (kc.pend) { kc.queue.unshift({ t: 'fill', vlen: s.visits.length }); kCommit(); return; }
  kc.queue.push({ t: 'fill', vlen: kc.busy ? kc.vshown : s.visits.length });
  kDrain();
}

/** ANNULER : l'appui en attente, sinon la dernière fléchette (ou tout un SUIVANT de ratés) ; mis en file pendant une animation. */
function kUndo() {
  const g = store.pt;
  if (!g || g.config.game !== 'killer') return;
  if (kc.busy) { if (kc.queue.length < 8) kc.queue.push({ t: 'undo' }); return; }
  if (kc.pend) { kc.pend = null; clearTimeout(kc.timer); kc.timer = null; refresh(); return; }
  if (!g.darts.length) return;
  g.darts = undoKillerDarts(g.config, g.darts);
  g.ui.mult = 1;
  savePt();
  buzz(BUZZ.undo);
  sound('undo');
  refresh();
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
  log('saisie', `${g.config.game === 'killer' ? 'Killer (tirage)' : cibleName(g.config.exercise)} : fléchette ${g.darts.length} ${formatDart(dart)}`);
  const after = ptState();
  buzz(BUZZ.dart);
  sound(dartSound(dart));
  if (after.status === 'finished') {
    sound('finish');
    if (after.winner !== null) say(`Partie, ${nameOf(g, after.winner)} !`);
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
  'pt-krow'(arg) { kTap(Number(arg)); },
  'pt-knext'() { kNext(); },
  'pt-kundo'() { kUndo(); },
  async 'pt-pause'() {
    const g = store.pt;
    if (!g) return;
    // Killer : l'appui en attente est enregistré tout de suite, jamais jeté par l'ouverture de la pause (ni par le retour).
    if (g.config.game === 'killer' && kc.pend && kc.gid === g.id) {
      await kCommit({ quiet: true });
      if (store.pt !== g || location.hash !== '#/killer') return;
    }
    g.ui.pause = true; g.ui.confirm = false; refresh();
  },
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
