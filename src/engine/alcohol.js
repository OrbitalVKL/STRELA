// Strela — compteur de verres et alcoolémie estimée (lot 7), JS pur sans dépendance ni DOM.
//
// Estimation volontairement simple (formule de Widmark), pour le jeu : chaque verre est un verre standard (10 g
// d'alcool pur : un demi de bière, un verre de vin, un shot), absorbé d'un coup ; le corps en élimine 0,15 g/L par
// heure. Faute de poids et de sexe, on prend 70 kg et un coefficient de diffusion de 0,65 : un verre ≈ 0,22 g/L.
// Les verres comptent sur 24 heures, toutes parties confondues (une soirée de plusieurs parties s'additionne).
// Ce n'est pas une mesure : l'écran le dit, et rappelle les limites pour conduire.

export const GRAMS_PER_DRINK = 10;
export const WEIGHT_KG = 70;
export const DIFFUSION = 0.65;
export const ELIMINATION = 0.15; // g/L par heure
export const WINDOW_MS = 24 * 3600e3;
export const DRIVE_LIMIT = 0.5;   // g/L (France)
export const YOUNG_LIMIT = 0.2;   // g/L (permis probatoire)

const HOUR = 3600e3;
const PER_DRINK = GRAMS_PER_DRINK / (WEIGHT_KG * DIFFUSION);

/** Alcoolémie estimée (g/L) à `now` pour des verres pris aux instants `times` (ms). Les verres futurs sont ignorés. */
export function bac(times, now) {
  const list = (times || []).filter(t => Number.isFinite(t) && t <= now).sort((a, b) => a - b);
  let level = 0;
  let at = null;
  for (const t of list) {
    if (at !== null) level = Math.max(0, level - ELIMINATION * ((t - at) / HOUR));
    level += PER_DRINK;
    at = t;
  }
  if (at !== null) level = Math.max(0, level - ELIMINATION * ((now - at) / HOUR));
  return level;
}

// Version 0.8.2 : un verre (25 cl) ou une pinte (50 cl). La pinte porte `v: 0.5` ; sans `v`, c'est un verre de 25 cl
// (tous les verres d'avant). Tous les comptes sont en verres de 25 cl : une pinte compte pour 2 (drinkUnits). Le détail
// (« 1 verre + 2 pintes ») se lit avec drinkTally.
export const GLASS_L = 0.25;
export const PINT_L = 0.5;
export const isPint = d => !!d && typeof d === 'object' && d.v === PINT_L;
/** Ce que compte un verre enregistré : 1 (verre de 25 cl) ou 2 (pinte). */
export const drinkUnits = d => (isPint(d) ? 2 : 1);
/** Compte d'une liste de verres enregistrés, en verres de 25 cl. */
export const unitsOf = list => (Array.isArray(list) ? list.reduce((n, d) => n + drinkUnits(d), 0) : 0);
/** Détail d'une ou plusieurs listes : { units (verres de 25 cl), glasses, pints, liters }. */
export function drinkTally(...lists) {
  let glasses = 0, pints = 0;
  for (const list of lists) for (const d of (Array.isArray(list) ? list : [])) { if (isPint(d)) pints += 1; else glasses += 1; }
  return { units: glasses + 2 * pints, glasses, pints, liters: glasses * GLASS_L + pints * PINT_L };
}
/** « 1 verre + 2 pintes » ('' s'il n'y a rien). */
export function tallyText(t) {
  const parts = [];
  if (t.glasses) parts.push(`${t.glasses} verre${t.glasses > 1 ? 's' : ''}`);
  if (t.pints) parts.push(`${t.pints} pinte${t.pints > 1 ? 's' : ''}`);
  return parts.join(' + ');
}
/** 0.11.2 (demande de Guillaume : compter les verres de 25 cl et les pintes à part) : « 3 verres · 1 pinte »,
 *  « 2 pintes », « 1 verre », « aucun verre ». */
export function drinksText(t) {
  if (!t || (!t.glasses && !t.pints)) return 'aucun verre';
  const parts = [];
  if (t.glasses) parts.push(`${t.glasses} verre${t.glasses > 1 ? 's' : ''}`);
  if (t.pints) parts.push(`${t.pints} pinte${t.pints > 1 ? 's' : ''}`);
  return parts.join(' · ');
}
/** Somme de détails de verres (drinkTally). */
export const addTally = (...ts) => {
  const o = { units: 0, glasses: 0, pints: 0, liters: 0 };
  for (const t of ts) if (t) { o.units += t.units; o.glasses += t.glasses; o.pints += t.pints; o.liters += t.liters; }
  return o;
};
/** « 1,25 L » (ou « 75 cl » sous le litre). */
export const litersText = l => (l < 1 ? `${Math.round(l * 100)} cl` : `${(Math.round(l * 100) / 100).toString().replace('.', ',')} L`);

// Un verre enregistré (lot 7.1) : { t: instant (ms), at: nombre de fléchettes jouées dans la partie à ce moment }. `at`
// le place dans l'historique de la partie, comme une fléchette. Les verres de la v0.7.0 sont de simples instants (pas
// de `at`) : ils restent lus, rangés à la dernière volée du joueur.
export const drinkTime = d => (typeof d === 'number' ? d : d && d.t);
export const drinkAt = d => (d && typeof d === 'object' && Number.isInteger(d.at) && d.at >= 0 ? d.at : null);

/** Instants des verres d'un joueur dans une liste de parties ({ drinks: { [id]: [verre] } }), sur les 24 dernières heures. */
export function drinkTimes(games, playerId, now) {
  const out = [];
  for (const g of games) {
    const list = g && g.drinks && g.drinks[playerId];
    if (!Array.isArray(list)) continue;
    for (const d of list) {
      const t = drinkTime(d);
      if (Number.isFinite(t) && t <= now && now - t <= WINDOW_MS) for (let k = drinkUnits(d); k > 0; k--) out.push(t); // pinte : 2 verres
    }
  }
  return out.sort((a, b) => a - b);
}

/**
 * Verres d'une partie rangés dans son historique (lot 7.1) : pour chaque volée (rang dans state.visits) et pour la
 * volée en cours ('open'), { here: verres pris pendant cette volée ou juste avant (depuis la volée précédente du même
 * joueur), total: verres du joueur jusque-là dans la partie }. Un verre pris après la dernière volée du joueur (ou un
 * verre de la v0.7.0, sans place) va à sa volée en cours, sinon à sa dernière volée.
 *   drinks : g.drinks ; ids : config.players ; renvoie Map(clé → { here, total }) et totals[rang du joueur].
 *   before (lot 7.6) : g.drinksBefore, verres de la soirée avant la partie ({ [joueur]: n }) : le cumul part de là.
 *   beforeTally (0.11.2) : { [joueur]: drinkTally } des parties d'avant de la soirée ; chaque case porte alors aussi
 *   glasses et pints (cumuls des verres de 25 cl et des pintes ; sans beforeTally, ceux d'avant comptent en verres).
 */
export function drinksTimeline(state, drinks, ids, before = null, beforeTally = null) {
  const byVisit = new Map();
  const start = id => (before && Number.isInteger(before[id]) && before[id] > 0 ? before[id] : 0);
  const totals = ids.map(id => start(id));
  if (!drinks && !ids.some(id => start(id))) return { byVisit, totals };
  drinks = drinks || {};
  // Bornes de chaque volée dans la liste des fléchettes (les volées sont dans l'ordre du jeu).
  const mine = ids.map(() => []); // [{ key, end }] par joueur
  let pos = 0;
  state.visits.forEach((v, i) => { pos += v.darts.length; mine[v.player].push({ key: i, end: pos }); });
  if (state.visit && state.status === 'playing') mine[state.visit.player].push({ key: 'open', end: Infinity });
  ids.forEach((id, p) => {
    const list = Array.isArray(drinks[id]) ? drinks[id] : [];
    const slots = mine[p];
    if (!slots.length || (!list.length && !start(id))) { totals[p] = start(id) + unitsOf(list); return; }
    const here = new Array(slots.length).fill(0);
    const hg = new Array(slots.length).fill(0), hp = new Array(slots.length).fill(0); // 0.11.2 : verres, pintes
    for (const d of list) {
      const at = drinkAt(d);
      let k = at === null ? -1 : slots.findIndex(s => s.end >= at);
      if (k < 0) k = slots.length - 1;
      here[k] += drinkUnits(d); // 0.8.2 : en verres de 25 cl (une pinte : 2)
      if (isPint(d)) hp[k] += 1; else hg[k] += 1;
    }
    let total = start(id);
    const b = beforeTally && beforeTally[id];
    let glasses = b ? b.glasses : start(id), pints = b ? b.pints : 0;
    slots.forEach((s, k) => { total += here[k]; glasses += hg[k]; pints += hp[k]; byVisit.set(s.key, { here: here[k], total, player: p, glasses, pints }); });
    totals[p] = start(id) + unitsOf(list);
  });
  return { byVisit, totals };
}

/** « 0,45 » (deux décimales, virgule). */
export const formatBac = x => (Math.round(x * 100) / 100).toFixed(2).replace('.', ',');

/** Niveau pour l'affichage : 'zero' (rien), 'ok' (sous 0,2), 'young' (0,2 à 0,5), 'over' (0,5 et plus). */
export const bacLevel = x => (x < 0.005 ? 'zero' : x < YOUNG_LIMIT ? 'ok' : x < DRIVE_LIMIT ? 'young' : 'over');

/** Champ `drinks` d'une partie nettoyé (identifiant → liste d'instants), ou null s'il est vide ou illisible. */
export function cleanDrinks(drinks) {
  if (!drinks || typeof drinks !== 'object' || Array.isArray(drinks)) return null;
  const out = {};
  for (const [id, list] of Object.entries(drinks)) {
    if (!Array.isArray(list)) continue;
    const ok = list.filter(d => Number.isFinite(drinkTime(d)))
      .map(d => {
        if (typeof d === 'number') return d;
        const out = drinkAt(d) === null ? { t: d.t } : { t: d.t, at: d.at };
        if (isPint(d)) out.v = PINT_L; // 0.8.2 : pinte
        return out;
      });
    if (ok.length) out[id] = ok;
  }
  return Object.keys(out).length ? out : null;
}

// ------------------------------------------------------------------ lot 9 : la moyenne au fil des verres
/** Niveaux retenus : 0, 1, 2, 3, 4 verres, puis « 5 et plus » (en verres de 25 cl, une pinte compte pour 2). */
export const DRINK_LEVELS = 6;
const levelOf = n => Math.min(DRINK_LEVELS - 1, Math.max(0, n));
export const levelLabel = k => (k === DRINK_LEVELS - 1 ? `${k} verres et +` : k === 0 ? 'aucun verre' : `${k} verre${k > 1 ? 's' : ''}`);

/**
 * Moyenne d'un joueur selon le nombre de verres déjà bus quand il lance : pour chaque volée close, le cumul de ses
 * verres à ce moment (ceux de la soirée avant la partie compris, `drinksBefore`) — drinksTimeline. Les volées d'une
 * partie sans aucun verre comptent à « aucun verre ».
 *   states : [{ state (computeState), game }] ; renvoie { levels: [{ level, label, darts, points, visits, average }],
 *   best (niveau de la meilleure moyenne, 9 fléchettes au moins), sober (moyenne à jeun), delta(level) }.
 */
export function averageByDrinks(states, playerId) {
  const levels = Array.from({ length: DRINK_LEVELS }, (_, level) => ({ level, label: levelLabel(level), darts: 0, points: 0, visits: 0, average: null }));
  for (const { state, game } of states) {
    const p = game.config.players.indexOf(playerId);
    if (p < 0) continue;
    const tl = drinksTimeline(state, game.drinks, game.config.players, game.drinksBefore);
    const start = (game.drinksBefore && game.drinksBefore[playerId]) || 0;
    state.visits.forEach((v, i) => {
      if (v.player !== p) return;
      const at = tl.byVisit.get(i);
      const L = levels[levelOf(at ? at.total : start)];
      L.darts += v.darts.length; L.points += v.scored; L.visits += 1;
    });
  }
  for (const L of levels) L.average = L.darts ? (L.points / L.darts) * 3 : null;
  const ok = levels.filter(L => L.darts >= 9);
  const best = ok.length > 1 ? ok.reduce((a, L) => (L.average > a.average ? L : a)).level : null;
  const sober = levels[0].darts >= 9 ? levels[0].average : null;
  return { levels, best, sober };
}

// ------------------------------------------------------------------ 0.36.0 : la forme selon les verres (registre de la soirée)
/** Une pinte compte pour 2 : unités d'une liste d'entrées du registre ({ p, t, v?, g?, at? }). */
const entryUnits = list => list.reduce((n, e) => n + (e.v === PINT_L ? 2 : 1), 0);

/**
 * Verres (en verres de 25 cl) d'un joueur au moment d'une volée : ceux pris avant le début de la partie (parties d'avant ou
 * hors partie datés avant son début), plus ceux de cette partie placés (`at`) avant la volée. Un verre de cette partie sans
 * place n'est pas compté pendant la partie : il l'est à partir de la suivante.
 *   entries : verres de ce joueur ; starts : Map(id de partie → début) ; dartsBefore : fléchettes jouées avant la volée.
 */
export function drinksAtVisit(entries, game, starts, dartsBefore) {
  const mine = [];
  for (const e of entries) {
    if (e.g === game.id) { if (Number.isInteger(e.at) && e.at <= dartsBefore) mine.push(e); continue; }
    const before = e.g !== undefined && starts.has(e.g) ? starts.get(e.g) < game.startedAt : e.t <= game.startedAt;
    if (before) mine.push(e);
  }
  return entryUnits(mine);
}

const emptyLevels = () => Array.from({ length: DRINK_LEVELS }, (_, level) => ({ level, label: levelLabel(level), darts: 0, points: 0, marks: 0, visits: 0, average: null, mpr: null }));
const MIN_DARTS = 9;

/**
 * La forme d'un joueur selon les verres, lue dans le registre de la soirée.
 *   entries : tout le registre ({ p, t, v?, g?, at? }) ; games : [{ game, state }] (X01 : state.visits[].scored ; Cricket :
 *   state.visits[].marks, `game.config.game === 'cricket'`) ; playerId.
 * Renvoie { levels (X01 : darts, points, visits, average), best (niveau au top, X01 : au moins 9 fléchettes sur 2 niveaux au
 *   moins, sinon null), sober (moyenne à jeun si elle compte), gain (meilleure moyenne − à jeun), cricket: { levels (marks, mpr),
 *   best } }.
 */
export function formByDrinks(entries, games, playerId, only = null) {
  const mine = entries.filter(e => e.p === playerId);
  const starts = new Map(games.map(({ game }) => [game.id, game.startedAt]));
  const x = emptyLevels(), c = emptyLevels();
  for (const { state, game } of games) {
    const p = game.config.players.indexOf(playerId);
    if (p < 0 || !state || (only && !only.has(game.id))) continue; // `only` : les parties à compter (les autres ne servent qu'à dater les verres)
    const cricket = game.config.game === 'cricket';
    let pos = 0;
    for (const v of state.visits) {
      const before = pos;
      pos += v.darts.length;
      if (v.player !== p) continue;
      const L = (cricket ? c : x)[levelOf(drinksAtVisit(mine, game, starts, before))];
      L.darts += v.darts.length; L.visits += 1;
      if (cricket) L.marks += v.marks || 0; else L.points += v.scored || 0;
    }
  }
  for (const L of x) L.average = L.darts ? (L.points / L.darts) * 3 : null;
  for (const L of c) L.mpr = L.darts ? (L.marks / L.darts) * 3 : null;
  const topOf = (levels, key) => {
    const ok = levels.filter(L => L.darts >= MIN_DARTS);
    return ok.length > 1 ? ok.reduce((a, L) => (L[key] > a[key] ? L : a)).level : null;
  };
  const best = topOf(x, 'average'), cBest = topOf(c, 'mpr');
  const sober = x[0].darts >= MIN_DARTS ? x[0].average : null;
  return { levels: x, best, sober, gain: best !== null && sober !== null ? x[best].average - sober : null, cricket: { levels: c, best: cBest } };
}

/** « à jeun », « au 1er verre », « au 2e verre », « au 5e verre et + ». */
export const atLevelText = k => (k === 0 ? 'à jeun' : `au ${k === 1 ? '1er' : `${k}e`} verre${k === DRINK_LEVELS - 1 ? ' et +' : ''}`);
/** « l'à-jeun », « le 1er verre », « le 3e verre ». */
const theLevel = k => (k === 0 ? 'l\'à-jeun' : `le ${k === 1 ? '1er' : `${k}e`} verre${k === DRINK_LEVELS - 1 ? ' et +' : ''}`);

/**
 * Le verre de la forme de la soirée : le niveau où le plus de joueurs sont au top (X01) ; ex æquo : le plus entouré (tops à un verre près), puis le plus haut.
 *   forms : { [joueur]: formByDrinks(…) } ; ids : joueurs, dans l'ordre. Renvoie null si personne n'est classable, sinon
 *   { level, count, total, near (au top à un niveau près), from, to, text, apart: [joueurs mieux à jeun] }.
 */
export function formVerdict(forms, ids, names = {}) {
  const tops = ids.filter(id => forms[id] && forms[id].best !== null).map(id => ({ id, k: forms[id].best }));
  if (!tops.length) return null;
  const count = k => tops.filter(t => t.k === k).length;
  // Le niveau où le plus de joueurs sont au top ; à égalité, celui qui a le plus de joueurs au top à un verre près ;
  // encore à égalité, le plus haut (le groupe tient jusque-là). Ex. tops 0, 1, 2, 3 → le 2e verre (1, 2, 3 autour).
  const around = k => tops.filter(t => Math.abs(t.k - k) <= 1).length;
  let level = 0;
  for (let k = 1; k < DRINK_LEVELS; k++) {
    const c = count(k), b = count(level);
    if (c > b || (c === b && c > 0 && around(k) >= around(level))) level = k;
  }
  const total = tops.length;
  const near = tops.filter(t => Math.abs(t.k - level) <= 1);
  const exact = count(level);
  const from = Math.min(...near.map(t => t.k)), to = Math.max(...near.map(t => t.k));
  const nj = n => `${n} joueur${n > 1 ? 's' : ''}`;
  let text = near.length > exact && from !== to
    ? `${nj(near.length)} sur ${total} au top entre ${from === 0 ? 'l\'à-jeun' : `le ${from === 1 ? '1er' : `${from}e`}`} et ${theLevel(to)}`
    : `${nj(exact)} sur ${total} au top ${atLevelText(level)}`;
  const apart = level > 0 ? tops.filter(t => t.k === 0 && !near.includes(t)).map(t => t.id) : [];
  if (apart.length) text += ` ; ${apart.map(id => names[id] || id).join(', ')} ${apart.length > 1 ? 'jouent' : 'joue'} mieux à jeun`;
  return { level, count: exact, total, near: near.length, from, to, text, apart };
}

/** La forme d'un joueur est-elle lisible (X01 ou Cricket au top) ? */
export const formReadable = f => !!f && (f.best !== null || !!(f.cricket && f.cricket.best !== null));

/**
 * 0.36.0 : la phrase de la forme d'un joueur, la même au tableau de bord et dans le rapport.
 *   « 62,4 de moyenne, +8,1 sur l'à-jeun · Cricket : au top au 2e verre (1,42 marque / volée) » ; au top à jeun : « … ; −3,2 au 3e verre ».
 *   fmt1 : moyenne X01 (1 décimale), fmt2 : marques par volée du Cricket (2 décimales). Renvoie null si rien n'est lisible.
 */
export function formText(f, fmt1, fmt2) {
  const parts = [];
  if (f.best !== null) {
    let t = `${fmt1(f.levels[f.best].average)} de moyenne${f.gain !== null && f.best > 0 ? `, +${fmt1(f.gain)} sur l'à-jeun` : ''}`;
    if (f.best === 0) {
      const last = [...f.levels].reverse().find(L => L.level > 0 && L.darts >= MIN_DARTS);
      if (last) t += ` ; −${fmt1(f.levels[0].average - last.average)} ${atLevelText(last.level)}`;
    }
    parts.push(t);
  }
  const c = f.cricket && f.cricket.best !== null ? f.cricket : null;
  if (c) parts.push(`Cricket : au top ${atLevelText(c.best)} (${fmt2(c.levels[c.best].mpr)} marque / volée)`);
  return parts.length ? parts.join(' · ') : null;
}
