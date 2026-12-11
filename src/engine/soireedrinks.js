// Strela — registre des verres d'une soirée (0.35.0, docs/kpi-soiree.md §2 et §3). JS pur, sans DOM.
//
// Réglage `soirees` : { [idSoirée]: { drinks: [{ p, t, v?, g?, at?, found? }] } }
//   p = joueur, t = instant (ms), v = 0.5 pour une pinte (absent : verre de 25 cl), g = partie en cours quand le verre est
//   pris en jeu, at = place dans cette partie (nombre de fléchettes), found = verre retrouvé par la migration.
// C'est la seule source des comptes d'une soirée. Un verre pris en jeu est AUSSI écrit dans `g.drinks` (historique de la
// partie, fiche de score, alcoolémie) : le registre ne remplace pas cette liste, il la complète (verres hors partie).
// Toutes les fonctions rendent de nouveaux objets : jamais d'effet de bord sur ce qu'on leur passe.

import { unitsOf, drinkTally, drinkTime, drinkAt, isPint, PINT_L } from './alcohol.js';

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);

/** Un verre du registre nettoyé, ou null s'il est illisible. */
export function cleanEntry(x) {
  if (!isObj(x) || typeof x.p !== 'string' || !x.p || !Number.isFinite(x.t)) return null;
  const e = { p: x.p, t: x.t };
  if (x.v === PINT_L) e.v = PINT_L;
  if (typeof x.g === 'string' && x.g) {
    e.g = x.g;
    if (Number.isInteger(x.at) && x.at >= 0) e.at = x.at;
  }
  if (x.found === true) e.found = true;
  return e;
}

/** Le registre relu (réglage `soirees`) : seulement ce qui est lisible ; absent ou abîmé : {}. */
export function cleanSoirees(raw) {
  const out = {};
  if (!isObj(raw)) return out;
  for (const [sid, v] of Object.entries(raw)) {
    if (!sid || !isObj(v) || !Array.isArray(v.drinks)) continue;
    out[sid] = { drinks: v.drinks.map(cleanEntry).filter(Boolean) };
  }
  return out;
}

export const hasSoiree = (reg, sid) => !!sid && !!reg && Object.prototype.hasOwnProperty.call(reg, sid);
/** Les verres d'une soirée, dans l'ordre d'enregistrement ([] si elle n'a pas de registre). */
export const entriesOf = (reg, sid) => (hasSoiree(reg, sid) ? reg[sid].drinks : []);
/** Nombre de verres notés pour une soirée (sert à repérer un changement). */
export const countEntries = (reg, sid) => entriesOf(reg, sid).length;
/** Nombre de verres de tout le registre. */
export const countAll = reg => Object.values(reg || {}).reduce((n, s) => n + s.drinks.length, 0);

const withList = (reg, sid, list) => ({ ...(reg || {}), [sid]: { drinks: list } });

/** Le registre avec ce verre en plus (la soirée est créée si besoin). */
export function addEntry(reg, sid, entry) {
  const e = cleanEntry(entry);
  if (!e) return reg || {};
  return withList(reg, sid, [...entriesOf(reg, sid), e]);
}

/** Retire un verre précis : le dernier de `p` à l'instant `t` (de la partie `g` si donnée). { registry, removed } (removed null si rien). */
export function removeMatching(reg, sid, { p, t, g }) {
  const list = entriesOf(reg, sid);
  let i = -1;
  for (let k = list.length - 1; k >= 0; k--) if (list[k].p === p && list[k].t === t && (g === undefined || list[k].g === g)) { i = k; break; }
  if (i < 0 && g !== undefined) for (let k = list.length - 1; k >= 0; k--) if (list[k].p === p && list[k].t === t) { i = k; break; }
  if (i < 0) return { registry: reg || {}, removed: null };
  return { registry: withList(reg, sid, list.filter((_, k) => k !== i)), removed: list[i] };
}

/** Retire la dernière entrée de `p` (dans l'ordre d'enregistrement). { registry, removed } (removed null si `p` n'a aucun verre). */
export function removeLast(reg, sid, p) {
  const list = entriesOf(reg, sid);
  let i = -1;
  for (let k = list.length - 1; k >= 0; k--) if (list[k].p === p) { i = k; break; }
  if (i < 0) return { registry: reg || {}, removed: null };
  return { registry: withList(reg, sid, list.filter((_, k) => k !== i)), removed: list[i] };
}

/** Les verres de la partie `gameId` perdent leur lien avec elle (partie supprimée ou vidée) : ils restent à la soirée. */
export function detachGame(reg, sid, gameId) {
  if (!hasSoiree(reg, sid) || !entriesOf(reg, sid).some(e => e.g === gameId)) return reg || {};
  return withList(reg, sid, entriesOf(reg, sid).map(e => { if (e.g !== gameId) return e; const { g, at, ...rest } = e; return rest; })); // eslint-disable-line no-unused-vars
}

/** Un verre précis (joueur, instant, partie) perd son lien avec la partie (il redevient hors partie). */
export function detachDrink(reg, sid, { p, t, g }) {
  let done = false;
  const list = entriesOf(reg, sid).map(e => {
    if (done || e.p !== p || e.t !== t || e.g !== g) return e;
    done = true;
    const { g: _g, at: _at, ...rest } = e; // eslint-disable-line no-unused-vars
    return rest;
  });
  return done ? withList(reg, sid, list) : (reg || {});
}

/** Les verres de ces parties quittent la soirée (partie rangée dans une autre soirée, ou sortie de soirée). Rend aussi ces verres. */
export function takeGames(reg, sid, gameIds) {
  const set = new Set(gameIds);
  const list = entriesOf(reg, sid);
  if (!hasSoiree(reg, sid)) return { registry: reg || {}, taken: [] };
  return { registry: withList(reg, sid, list.filter(e => !(e.g && set.has(e.g)))), taken: list.filter(e => e.g && set.has(e.g)) };
}

const triKey = e => `${e.p}|${e.t}`;
const byTime = list => list.map((e, i) => [e, i]).sort((a, b) => (a[0].t - b[0].t) || (a[1] - b[1])).map(x => x[0]);

/** Ajoute à une soirée des verres absents (clé joueur + instant, doublons comptés) ; l'ordre reste celui du temps. */
export function addMissing(reg, sid, entries) {
  const have = new Map();
  for (const e of entriesOf(reg, sid)) have.set(triKey(e), (have.get(triKey(e)) || 0) + 1);
  const add = [];
  for (const raw of entries) {
    const e = cleanEntry(raw);
    if (!e) continue;
    const n = have.get(triKey(e)) || 0;
    if (n > 0) { have.set(triKey(e), n - 1); continue; }
    add.push(e);
  }
  if (!add.length && hasSoiree(reg, sid)) return reg;
  return withList(reg, sid, byTime([...entriesOf(reg, sid), ...add]));
}

/** Fusion de deux registres (FUSIONNER) : seules les soirées absentes du registre local sont reprises ; une soirée déjà
 *  présente garde son registre local (sinon un verre retiré ici après l'export reviendrait). */
export function mergeSoirees(a, b) {
  const out = { ...(a || {}) };
  for (const [sid, v] of Object.entries(b || {})) if (!hasSoiree(out, sid)) out[sid] = { drinks: v.drinks.map(cleanEntry).filter(Boolean) };
  return out;
}

/** Un joueur en remplace un autre dans tous les verres (rattachement d'un ami). */
export function rewireDrinks(reg, from, to) {
  let any = false;
  const out = {};
  for (const [sid, v] of Object.entries(reg || {})) {
    out[sid] = v.drinks.some(e => e.p === from) ? (any = true, { drinks: v.drinks.map(e => (e.p === from ? { ...e, p: to } : e)) }) : v;
  }
  return any ? out : (reg || {});
}

/** Les verres de `p` : leur place dans le registre ({ sid, t, g? }), pour pouvoir défaire un rattachement. */
export function drinkKeys(reg, p) {
  const out = [];
  for (const [sid, v] of Object.entries(reg || {})) for (const e of v.drinks) if (e.p === p) out.push({ sid, t: e.t, ...(e.g ? { g: e.g } : {}) });
  return out;
}

/** Défait `rewireDrinks` : les verres désignés par `keys` (drinkKeys d'avant) et portés par `to` repassent à `from`. */
export function unrewireDrinks(reg, to, from, keys) {
  if (!keys || !keys.length) return reg || {};
  const left = keys.map(k => ({ ...k }));
  let any = false;
  const out = {};
  for (const [sid, v] of Object.entries(reg || {})) {
    out[sid] = { drinks: v.drinks.map(e => {
      if (e.p !== to) return e;
      const i = left.findIndex(k => k.sid === sid && k.t === e.t && (k.g || null) === (e.g || null));
      if (i < 0) return e;
      left.splice(i, 1); any = true;
      return { ...e, p: from };
    }) };
  }
  return any ? out : (reg || {});
}

/** Les verres d'un joueur supprimé sont retirés de tout le registre (cas où aucune partie ne permet de les anonymiser). */
export function dropPlayer(reg, p) {
  const out = {};
  for (const [sid, v] of Object.entries(reg || {})) out[sid] = v.drinks.some(e => e.p === p) ? { drinks: v.drinks.filter(e => e.p !== p) } : v;
  return out;
}

// ------------------------------------------------------------------ comptes
/** Verres de `p` dans une liste d'entrées. */
export const ofPlayer = (entries, p) => entries.filter(e => e.p === p);
/** Verres par joueur : { [joueur]: [entrées] }. */
export function byPlayer(entries) {
  const out = {};
  for (const e of entries) (out[e.p] = out[e.p] || []).push(e);
  return out;
}
/** Comptes en verres de 25 cl (une pinte : 2) par joueur : { [joueur]: unités }. */
export function unitsByPlayer(entries) {
  const out = {};
  for (const [p, l] of Object.entries(byPlayer(entries))) out[p] = unitsOf(l);
  return out;
}
/** Détail { units, glasses, pints, liters } par joueur. */
export function tallyByPlayer(entries) {
  const out = {};
  for (const [p, l] of Object.entries(byPlayer(entries))) out[p] = drinkTally(l);
  return out;
}
/** Détail d'un joueur (ou de tous si `p` est omis). */
export const tallyOf = (entries, p) => drinkTally(p === undefined ? entries : ofPlayer(entries, p));

// ------------------------------------------------------------------ place des verres par rapport aux parties
const startsOf = games => new Map(games.map(g => [g.id, g.startedAt]));

/** Ce verre a-t-il été pris avant le début de la partie `game` ? (`starts` : début des parties de la soirée) */
function before(e, game, starts) {
  if (e.g === game.id) return false;
  if (e.g !== undefined && starts.has(e.g)) return starts.get(e.g) < game.startedAt;
  return e.t <= game.startedAt;
}

/** Verres pris avant la partie `game` (parties d'avant, verres hors partie d'avant son début). `games` : parties de la soirée. */
export function entriesBefore(entries, game, games) {
  const starts = startsOf([...games, game]);
  return entries.filter(e => before(e, game, starts));
}

/** `drinksBefore` d'une partie : { [joueur de la partie]: verres de 25 cl pris avant elle }, sans les joueurs à zéro. */
export function drinksBeforeOf(entries, game, games) {
  const prior = entriesBefore(entries, game, games);
  const out = {};
  for (const p of game.config.players) {
    const n = unitsOf(ofPlayer(prior, p));
    if (n > 0) out[p] = n;
  }
  return out;
}

/** Les verres d'un joueur jusqu'à la fin de la partie `game` : ceux d'avant et ceux de la partie. */
export function entriesUpTo(entries, game, games, p) {
  const prior = entriesBefore(entries, game, games);
  return ofPlayer([...prior, ...entries.filter(e => e.g === game.id)], p);
}

// ------------------------------------------------------------------ migration
/** Verre d'une liste `g.drinks` (forme d'origine : { t, at?, v? } ou instant seul) → entrée du registre. */
function fromGameDrink(d, p, game) {
  const t = drinkTime(d);
  if (!Number.isFinite(t)) return null;
  const e = { p, t, g: game.id };
  const at = drinkAt(d);
  if (at !== null) e.at = at;
  if (isPint(d)) e.v = PINT_L;
  return e;
}

/**
 * Registre reconstruit d'une soirée à partir de ses parties (règle 3 du cahier) :
 * 1. chaque verre de `g.drinks` → { p, t, v?, g, at } ;
 * 2. (les verres hors partie de la soirée en cours sont ajoutés à part, voir migrateSoirees) ;
 * 3. verres retrouvés : les parties dans l'ordre ; si `drinksBefore[p]` dépasse ce qui est déjà compté avant la partie
 *    (en unités, pinte = 2), la différence est recréée en verres de 25 cl, t = début de la partie − 1 s, found: true ;
 * 4. rien n'est retiré des parties.
 */
export function rebuildSoiree(games) {
  const ordered = [...games].sort((a, b) => a.startedAt - b.startedAt);
  const list = [];
  for (const g of ordered) {
    for (const [p, ds] of Object.entries(g.drinks || {})) {
      if (!Array.isArray(ds)) continue;
      for (const d of ds) { const e = fromGameDrink(d, p, g); if (e) list.push(e); }
    }
  }
  // Verres retrouvés : on avance partie par partie ; `counted[p]` = ce qui est compté avant la partie courante.
  const counted = {};
  const found = [];
  for (const g of ordered) {
    const bef = g.drinksBefore && typeof g.drinksBefore === 'object' ? g.drinksBefore : {};
    for (const [p, n] of Object.entries(bef)) {
      if (!Number.isInteger(n) || n <= 0) continue;
      const have = counted[p] || 0;
      for (let k = have; k < n; k++) found.push({ p, t: g.startedAt - 1000, found: true });
      if (n > have) counted[p] = n;
    }
    // Les verres de cette partie comptent pour les parties suivantes.
    for (const [p, ds] of Object.entries(g.drinks || {})) if (Array.isArray(ds)) counted[p] = (counted[p] || 0) + unitsOf(ds);
  }
  return byTime([...list, ...found].map(cleanEntry).filter(Boolean));
}

/**
 * Migration au chargement (idempotente). `games` : les parties à soi (ni reçues d'un ami, avec `soiree` posé) ; `live` : la
 * soirée en cours ({ id, drinks: verres hors partie }) ou null. Pour chaque soirée connue sans entrée dans le registre, il est
 * reconstruit. Les verres hors partie de la soirée en cours (`live.drinks`) sont rangés dans son registre sans doublon.
 * Rend { registry, changed, foldedLive } : `foldedLive` = `live.drinks` a été repris dans le registre (à vider).
 */
export function migrateSoirees(reg, { games = [], live = null } = {}) {
  let out = reg || {};
  let changed = false;
  const ids = new Set(games.map(g => g.soiree).filter(Boolean));
  if (live && live.id) ids.add(live.id);
  for (const sid of ids) {
    if (hasSoiree(out, sid)) continue;
    out = withList(out, sid, rebuildSoiree(games.filter(g => g.soiree === sid)));
    changed = true;
  }
  let foldedLive = false;
  if (live && live.id && isObj(live.drinks)) {
    const hors = [];
    for (const [p, ds] of Object.entries(live.drinks)) {
      if (!Array.isArray(ds)) continue;
      for (const d of ds) {
        const t = drinkTime(d);
        if (!Number.isFinite(t)) continue;
        hors.push(isPint(d) ? { p, t, v: PINT_L } : { p, t });
      }
    }
    if (Object.values(live.drinks).some(l => Array.isArray(l) && l.length)) foldedLive = true;
    if (hors.length) {
      const next = addMissing(out, live.id, hors);
      if (next !== out) { out = next; changed = true; }
    }
  }
  return { registry: out, changed, foldedLive };
}
