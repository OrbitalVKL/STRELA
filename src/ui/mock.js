// Strela — données fictives (sommaire ?maquette et tests seulement) : joueurs, parties simulées avec le vrai moteur.
// Rien n'est enregistré : tout est recréé à chaque chargement (la vraie appli lit la base du téléphone).
// Les parties sont jouées par un lanceur simulé (adresse propre à chaque joueur) et un tirage reproductible :
// historique, détail fléchette par fléchette et statistiques sont donc cohérents entre eux.

import { computeState } from '../engine/x01.js';
import { suggestCheckout } from '../engine/checkout.js';
import { makeDart } from '../engine/darts.js';
import { computeCricket } from '../engine/cricket.js';
import { SECTORS, segmentAt } from '../engine/board.js';

// Ordre des secteurs sur la cible (voisins pour les fléchettes ratées).
export const BOARD = SECTORS;

export const MOCK_PLAYERS = Object.freeze([
  { id: 'p1', name: 'Guillaume', avatar: { kind: 'icon', icon: 'flechette', color: 0 }, skill: 0.42 },
  { id: 'p2', name: 'Mathilde', avatar: { kind: 'icon', icon: 'renard', color: 3 }, skill: 0.48 },
  { id: 'p3', name: 'Karim', avatar: { kind: 'initials', color: 6 }, skill: 0.33 },
  { id: 'p4', name: 'Sacha', avatar: { kind: 'icon', icon: 'hibou', color: 5 }, skill: 0.26 },
  { id: 'p5', name: 'Le Grand Jacques', avatar: { kind: 'icon', icon: 'ours', color: 1 }, skill: 0.2 },
  { id: 'p6', name: 'Bertrand', avatar: { kind: 'initials', color: 4 }, skill: 0.22, archived: true },
]);

// Joueurs d'appoint pour l'état « 8 joueurs » et « pseudo très long » du sommaire.
export const EXTRA_PLAYERS = Object.freeze([
  { id: 'p7', name: 'Inès', avatar: { kind: 'icon', icon: 'etoile', color: 2 }, skill: 0.3 },
  { id: 'p8', name: 'Paulo', avatar: { kind: 'icon', icon: 'chope', color: 7 }, skill: 0.25 },
  { id: 'p9', name: 'Nadia', avatar: { kind: 'icon', icon: 'rocket', color: 4 }, skill: 0.35 },
  { id: 'p10', name: 'Jean-Christophe de La Tour-Maubourg', avatar: { kind: 'icon', icon: 'couronne', color: 6 }, skill: 0.3 },
  { id: 'p11', name: 'Tsia', avatar: { kind: 'icon', icon: 'etoile', color: 5 }, skill: 0.3 }, // lot 7 : voyelles qui tombent
  { id: 'p12', name: 'Angelina', avatar: { kind: 'icon', icon: 'planete', color: 8 }, skill: 0.3 }, // lot 7.8 : la moto dans le fossé
]);

/** Tirage reproductible (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const neighbour = (seg, r) => {
  const i = BOARD.indexOf(seg);
  return BOARD[(i + (r() < 0.5 ? 1 : BOARD.length - 1)) % BOARD.length];
};

/** Ce que vise le lanceur : la finition proposée, sinon T20 (ou un simple qui laisse un double). */
function aim(remaining, outMode, dartsLeft) {
  const route = suggestCheckout(remaining, outMode, dartsLeft);
  if (route) return route[0];
  if (remaining > 60) return makeDart(20, 3);
  if (outMode === 'double') {
    const leave = remaining > 40 ? remaining - 32 : remaining % 2 ? 1 : 2;
    return makeDart(Math.min(20, Math.max(1, leave)), 1);
  }
  return makeDart(Math.min(20, remaining), 1);
}

/** Où tombe la fléchette, selon l'adresse du joueur. */
function land(target, skill, r) {
  const x = r();
  const { segment: s, multiplier: m } = target;
  if (s === 25) {
    if (x < skill * (m === 2 ? 0.5 : 0.9)) return target;
    if (x < 0.6) return makeDart(25, 1);
    return makeDart(BOARD[Math.floor(r() * 20)], 1);
  }
  if (m === 3) {
    if (x < skill * 0.32) return target;
    if (x < 0.62) return makeDart(s, 1);
    if (x < 0.9) return makeDart(neighbour(s, r), 1);
    if (x < 0.95) return makeDart(BOARD[Math.floor(r() * 20)], 1);
    return makeDart(neighbour(s, r), r() < 0.5 ? 3 : 1);
  }
  if (m === 2) {
    if (x < skill * 0.5) return target;
    if (x < 0.55) return makeDart(0, 1);
    if (x < 0.85) return makeDart(s, 1);
    return makeDart(neighbour(s, r), 2);
  }
  if (x < 0.6 + skill * 0.4) return target;
  if (x < 0.92) return makeDart(neighbour(s, r), 1);
  return makeDart(s, r() < 0.5 ? 3 : 2);
}

/** Simule une partie entière ; `stopAt` (fraction) l'interrompt pour une partie abandonnée. */
export function simulateGame(config, skills, seed, stopAt = null) {
  const r = rng(seed);
  const darts = [];
  let s = computeState(config, darts);
  const limit = stopAt === null ? Infinity : Math.floor(stopAt);
  for (let guard = 0; s.status === 'playing' && guard < 4000 && darts.length < limit; guard++) {
    const p = s.currentPlayer;
    const target = aim(s.remaining[p], config.outMode, 4 - s.dartNumber);
    darts.push(land(target, skills[p], r));
    s = computeState(config, darts);
  }
  return darts;
}

/** Une quinzaine de parties réparties sur les 6 dernières semaines (la plus récente il y a quelques heures). */
export function mockGames(players, now = Date.now()) {
  const skill = Object.fromEntries(players.map(p => [p.id, p.skill ?? 0.3]));
  const plan = [
    // [jours, heure, départ, sortie, manches, joueurs, abandon]
    [0, 21.3, 501, 'double', 2, ['p1', 'p2'], null],
    [1, 20.7, 301, 'double', 1, ['p3', 'p1', 'p4'], null],
    [2, 22.1, 501, 'double', 1, ['p2', 'p5'], null],
    [3, 19.8, 301, 'single', 2, ['p4', 'p5', 'p3', 'p1'], null],
    [5, 21.0, 701, 'double', 1, ['p1', 'p2', 'p3'], 70],
    [6, 20.2, 501, 'double', 3, ['p1', 'p3'], null],
    [9, 21.6, 301, 'double', 1, ['p2', 'p4'], null],
    [12, 18.9, 501, 'double', 1, ['p5', 'p1', 'p2', 'p6'], null],
    [15, 20.4, 301, 'single', 1, ['p3', 'p4'], null],
    [18, 21.8, 501, 'double', 2, ['p2', 'p1'], null],
    [22, 20.0, 701, 'double', 1, ['p1', 'p5'], null],
    [26, 19.5, 301, 'double', 2, ['p4', 'p2', 'p6'], null],
    [31, 21.2, 501, 'double', 1, ['p1', 'p3', 'p5'], null],
    [36, 20.6, 301, 'double', 1, ['p6', 'p1'], null],
    [42, 22.4, 501, 'double', 1, ['p2', 'p3'], null],
  ];
  return plan.map(([days, hour, startScore, outMode, legsToWin, ids, stop], i) => {
    const d = new Date(now - days * 86400000);
    d.setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0);
    if (d.getTime() > now) d.setTime(now - 3 * 3600000);
    const config = { startScore, outMode, legsToWin, players: ids };
    const darts = simulateGame(config, ids.map(id => skill[id]), 1000 + i * 37, stop);
    return { id: `g${i + 1}`, startedAt: d.getTime(), config, darts, abandoned: stop !== null };
  });
}

/**
 * Lot 7.8 (dans l'appli depuis la 0.8.0) : une saison de soirées sur ~9 semaines — 14 soirées de 3 à 6 parties le même soir (20 h – 1 h),
 * plus quelques parties isolées ; joueurs tirés parmi `players`, verres pendant les parties (cumul de la soirée dans
 * `drinksBefore`), quelques abandons. Reproductible.
 */
export function mockSeason(players, now = Date.now()) {
  const r = rng(78);
  const skill = Object.fromEntries(players.map(p => [p.id, p.skill ?? 0.3]));
  const ids = players.map(p => p.id);
  const games = [];
  const pickPlayers = (n) => { const pool = [...ids]; const out = []; while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); return out; };
  const evenings = [1, 2, 5, 7, 9, 13, 16, 20, 23, 28, 34, 41, 49, 58];
  let n = 0;
  for (const [k, days] of evenings.entries()) {
    const soiree = `s${k + 1}`;
    const crew = pickPlayers(3 + Math.floor(r() * 3));
    const count = k === 0 ? 4 : 3 + Math.floor(r() * 4);
    let t = new Date(now - days * 86400000);
    t.setHours(20, 30 + Math.floor(r() * 20), 0, 0);
    if (t.getTime() > now) t = new Date(now - 4 * 3600000);
    const before = {};
    for (let i = 0; i < count; i++) {
      const who = crew.filter(() => r() < 0.85);
      const playing = who.length >= 2 ? who : crew.slice(0, 2);
      const order = [...playing].sort(() => r() - 0.5);
      const startScore = r() < 0.7 ? 501 : 301;
      const config = { startScore, outMode: r() < 0.85 ? 'double' : 'single', legsToWin: 1, players: order };
      const stop = r() < 0.08 ? 40 : null;
      const darts = simulateGame(config, order.map(id => skill[id]), 5000 + n * 13, stop);
      const startedAt = t.getTime();
      const drinks = {};
      for (const id of order) {
        const c = Math.floor(r() * 2.4);
        if (c) drinks[id] = Array.from({ length: c }, (_, j) => ({ t: startedAt + (j + 1) * 600000 + order.indexOf(id) * 41000, at: Math.min(darts.length, Math.floor(darts.length * (j + 1) / (c + 1))),
          ...((n + j + id.length) % 4 === 0 ? { v: 0.5 } : {}) })); // 0.8.2 : une pinte de temps en temps
      }
      const g = { id: `s${k + 1}g${i + 1}`, startedAt, config, darts, abandoned: stop !== null, soiree };
      if (k < 2) { g.defis = 'souvent'; g.defiSet = 2; } // 0.11.1 : défis dans les deux dernières soirées
      const b = {}; for (const id of order) if (before[id]) b[id] = before[id];
      if (Object.keys(b).length) g.drinksBefore = b;
      if (Object.keys(drinks).length) g.drinks = drinks;
      for (const [id, l] of Object.entries(drinks)) before[id] = (before[id] || 0) + l.length;
      games.push(g);
      n += 1;
      t = new Date(startedAt + (25 + Math.floor(r() * 25)) * 60000);
    }
  }
  // Quelques parties isolées (sans soirée), en semaine.
  for (const days of [11, 26, 38, 45]) {
    const order = pickPlayers(2);
    const t = new Date(now - days * 86400000); t.setHours(18, 40, 0, 0);
    const config = { startScore: 501, outMode: 'double', legsToWin: 2, players: order };
    games.push({ id: `iso${days}`, startedAt: t.getTime(), config, darts: simulateGame(config, order.map(id => skill[id]), 9000 + days), abandoned: false });
  }
  return games.sort((a, b) => b.startedAt - a.startedAt);
}

/**
 * Lot 10 : un Cricket simulé (reproductible) — chacun vise sa première cible pas encore fermée (20 → 15, puis le bull),
 * ou une cible fermée encore ouverte chez un adversaire ; `stopAt` : fléchettes jouées avant d'arrêter (partie en cours).
 */
export function simulateCricket(config, skills, seed, stopAt = null) {
  const r = rng(seed);
  const targets = [20, 19, 18, 17, 16, 15, 25];
  const darts = [];
  for (let k = 0; k < 900; k++) {
    if (stopAt !== null && darts.length >= stopAt) break;
    const s = computeCricket(config, darts);
    if (s.status === 'finished') break;
    const p = s.currentPlayer;
    const mine = s.marks[p];
    let aim = targets.find(t => mine[t] < 3);
    if (aim === undefined || (config.mode !== 'sans' && r() < 0.3)) aim = targets.find(t => s.marks.some((m, q) => q !== p && m[t] < 3)) ?? aim ?? 20;
    const skill = skills[p];
    const x = r();
    let dart;
    if (x < skill * 0.35) dart = makeDart(aim, aim === 25 ? 2 : 3);
    else if (x < skill * 0.55) dart = makeDart(aim, 2);
    else if (x < skill + 0.25) dart = makeDart(aim, 1);
    else dart = r() < 0.4 ? makeDart(0, 1) : makeDart(1 + Math.floor(r() * 14), 1);
    darts.push(dart);
  }
  return darts;
}

/** Lot 10 : quelques parties de Cricket closes (historique, stats). */
export function mockCricket(players, now = Date.now()) {
  const skill = Object.fromEntries(players.map(p => [p.id, p.skill ?? 0.3]));
  const plan = [[0, 22.4, 'points', ['p1', 'p2']], [2, 21.0, 'points', ['p1', 'p3', 'p4']], [8, 20.5, 'cutthroat', ['p2', 'p1', 'p5']], [14, 21.4, 'sans', ['p3', 'p1']]];
  return plan.map(([days, hour, mode, ids], i) => {
    const d = new Date(now - days * 86400000);
    d.setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0);
    if (d.getTime() > now) d.setTime(now - 2 * 3600000);
    const config = { game: 'cricket', players: ids, mode, legsToWin: 1 };
    const darts = simulateCricket(config, ids.map(id => skill[id]), 500 + i * 53);
    return { id: `c${i + 1}`, startedAt: d.getTime(), endedAt: d.getTime() + 20 * 60e3, config, darts, validated: darts.length, abandoned: false };
  });
}

// ------------------------------------------------------------------ lot 8 : entraînement fictif
/**
 * Une fléchette d'entraînement tirée autour de la cible visée `t` (repère de board.js) : un lancer de débutant qui part
 * un peu à gauche et un peu bas (`bias`), dispersé de `spread`. Position gardée une fois sur deux (saisie sur la cible).
 */
export function aimedDart(r, t, { bias = [-0.05, 0.04], spread = 0.2, pos = true } = {}) {
  const a = t.s === 25 ? 0 : SECTORS.indexOf(t.s) * 18;
  const rad = t.s === 25 ? 0 : t.z === 't' ? 0.575 : t.z === 'd' ? 0.925 : t.z === 'si' ? 0.33 : t.z === 'se' ? 0.75 : 0.56;
  const ax = rad * Math.sin((a * Math.PI) / 180), ay = -rad * Math.cos((a * Math.PI) / 180);
  const g = () => (r() + r() + r() - 1.5) * spread * 1.4;
  const x = ax + bias[0] + g(), y = ay + bias[1] + g();
  const hit = segmentAt(x, y);
  const p = [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  if (!hit) return pos && Math.hypot(x, y) <= 1.18 ? { segment: 0, multiplier: 1, pos: p } : { segment: 0, multiplier: 1 };
  const ring = hit.multiplier === 1 && hit.segment !== 25 ? (Math.hypot(x, y) < 0.5 ? 'in' : 'out') : undefined;
  const d = { segment: hit.segment, multiplier: hit.multiplier };
  if (ring) d.ring = ring;
  if (pos) d.pos = p;
  return d;
}

/** 0.14.0 : cible visée {s, z} pour une fléchette de finition proposée. */
const aimOf = d => (d.segment === 25 ? { s: 25, z: d.multiplier === 2 ? 'd' : 's' } : { s: d.segment, z: d.multiplier === 3 ? 't' : d.multiplier === 2 ? 'd' : 's' });
const plain = d => ({ segment: d.segment, multiplier: d.multiplier });
/** 0.14.0 : un X01 joué seul ({ startScore, outMode, legs }) : T20 pour marquer, puis la finition proposée. */
export function simulateSoloX01(game, r, opt = {}) {
  const cfg = { startScore: game.startScore, outMode: game.outMode, legsToWin: game.legs, players: ['solo'] };
  const darts = [];
  while (darts.length < 400) {
    const st = computeState(cfg, darts.map(plain));
    if (st.status === 'finished') break;
    const rem = st.remaining[0];
    const route = suggestCheckout(rem, cfg.outMode, 3 - st.visit.darts.length);
    const t = route ? aimOf(route[0]) : rem >= 62 ? { s: 20, z: 't' } : { s: 19, z: 's' };
    darts.push(aimedDart(r, t, opt));
  }
  return darts;
}
/** 0.14.0 : un Cricket joué seul : on vise le triple de la première cible pas encore fermée (le bull en dernier). */
export function simulateSoloCricket(game, r, opt = {}) {
  const cfg = { game: 'cricket', players: ['solo'], mode: 'sans', legsToWin: game.legs };
  const darts = [];
  while (darts.length < 400) {
    const st = computeCricket(cfg, darts.map(plain));
    if (st.status === 'finished') break;
    const t = [20, 19, 18, 17, 16, 15, 25].find(x => st.marks[0][x] < 3);
    darts.push(aimedDart(r, t === 25 ? { s: 25, z: 'any' } : { s: t, z: 't' }, opt));
  }
  return darts;
}

/** Séances fictives de Guillaume (p1) sur trois semaines : tous les exercices, deux jeux de fléchettes, un peu de progrès. */
export function mockTrainings(now = Date.now()) {
  const r = rng(808);
  const day = 86400e3;
  const plan = ['groupement', 'horloge', 'hautbas', 'groupement', 'gauchedroite', 'scorelibre', 'groupement', 'bull', 'vingt', 'libre', 'groupement', 'hautbas'];
  const blocksOf = {
    groupement: [{ s: 20, z: 'any', n: 9 }], hautbas: [20, 3, 20, 3, 20, 3].map(s => ({ s, z: 'any', n: 3 })), gauchedroite: [11, 6, 11, 6, 11, 6].map(s => ({ s, z: 'any', n: 3 })),
    scorelibre: [{ s: 20, z: 'any', n: 30 }], bull: [{ s: 25, z: 'any', n: 9 }], vingt: [20, 19, 18].map(s => ({ s, z: 'any', n: 20 })), libre: [{ s: 20, z: 't', n: 9 }, { s: 19, z: 't', n: 9 }],
  };
  return plan.map((ex, i) => {
    const startedAt = now - (plan.length - i) * 1.7 * day - 20 * 3600e3 + i * 600e3;
    const k = i / plan.length; // progrès : moins dispersé, moins à gauche
    const opt = { bias: [-0.07 * (1 - k), 0.05 * (1 - k)], spread: 0.24 - 0.1 * k, pos: i % 2 === 0 };
    const darts = [];
    if (ex === 'horloge') {
      let num = 1;
      while (num <= 20 && darts.length < 90) { const d = aimedDart(r, { s: num, z: 'any' }, opt); darts.push(d); if (d.segment === num) num++; }
    } else for (const b of blocksOf[ex]) for (let j = 0; j < b.n; j++) darts.push(aimedDart(r, b, opt));
    const rec = { id: `t${i + 1}`, startedAt, endedAt: startedAt + 900e3, player: 'p1', setId: i % 3 === 2 ? 'ds-droit-22' : 'ds-torpedo-22', mode: ex === 'libre' ? 'libre' : 'coach', exercise: ex, darts };
    if (ex === 'libre') rec.blocks = blocksOf.libre;
    // 0.13.0 : jeu changé en pleine séance (20-19-18 : l'autre jeu à partir de la 31e fléchette), une note, une séance mise de côté.
    if (ex === 'vingt') rec.setChanges = [{ at: 30, setId: rec.setId === 'ds-droit-22' ? 'ds-torpedo-22' : 'ds-droit-22' }];
    if (i === 6) rec.note = 'Nouvelle prise : trois doigts, plus près de la pointe.';
    if (i === 4) { rec.excluded = true; rec.note = 'Lancé par un ami, pour essayer.'; }
    return rec;
  }).reverse().concat(mockGameSessions(now)).sort((a, b) => b.startedAt - a.startedAt);
}

/** 0.32.0 : séances fictives d'un second joueur (Mathilde, p2), pour comparer deux joueurs à l'entraînement : mêmes exercices que p1, un peu moins précise. */
export function mockTrainingsP2(now = Date.now()) {
  const r = rng(3232);
  const day = 86400e3;
  const plan = [[9.5, 'groupement'], [7.2, 'hautbas'], [5.1, 'groupement'], [3.3, 'bull'], [1.4, 'groupement']];
  const blocks = { groupement: [{ s: 20, z: 'any', n: 9 }], hautbas: [20, 3, 20, 3, 20, 3].map(s => ({ s, z: 'any', n: 3 })), bull: [{ s: 25, z: 'any', n: 9 }] };
  const out = plan.map(([days, ex], i) => {
    const startedAt = now - days * day - 18 * 3600e3;
    const opt = { bias: [0.04, 0.03], spread: 0.3 - 0.03 * i, pos: true };
    const darts = [];
    for (const b of blocks[ex]) for (let j = 0; j < b.n; j++) darts.push(aimedDart(r, b, opt));
    return { id: `tm${i + 1}`, startedAt, endedAt: startedAt + 800e3, player: 'p2', setId: 'ds-torpedo-22', mode: 'coach', exercise: ex, darts };
  });
  const startedAt = now - 2.2 * day;
  out.push({ id: 'tmg1', startedAt, endedAt: startedAt + 1200e3, player: 'p2', setId: 'ds-torpedo-22', mode: 'jeu', exercise: 'x01', game: { startScore: 501, outMode: 'double', legs: 1 },
    darts: simulateSoloX01({ startScore: 501, outMode: 'double', legs: 1 }, r, { bias: [0.03, 0.03], spread: 0.5, pos: false }) });
  return out;
}

/** 0.14.0 : jeux en solo fictifs de p1 (deux 501, un Cricket), entre les séances d'exercices. */
function mockGameSessions(now) {
  const r = rng(1414);
  const day = 86400e3;
  const plan = [
    [9.2, 'x01', { startScore: 501, outMode: 'double', legs: 1 }, 'ds-torpedo-22'],
    [5.3, 'cricket', { legs: 1 }, 'ds-torpedo-22'],
    [3.4, 'x01', { startScore: 501, outMode: 'double', legs: 1 }, 'ds-droit-22'],
  ];
  return plan.map(([days, exercise, game, setId], i) => {
    const opt = { bias: [-0.03, 0.03], spread: 0.45 - 0.02 * i, pos: i % 2 === 1 };
    const darts = exercise === 'x01' ? simulateSoloX01(game, r, opt) : simulateSoloCricket(game, r, opt);
    const startedAt = now - days * day;
    return { id: `tg${i + 1}`, startedAt, endedAt: startedAt + 1200e3, player: 'p1', setId, mode: 'jeu', exercise, game, darts };
  });
}
