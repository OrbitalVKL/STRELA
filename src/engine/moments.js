// Strela — les moments d'une soirée (0.35.0, export : feuille 3 du rapport et résumé à partager). JS pur, sans DOM.
// Rien n'est enregistré : tout est recalculé depuis les fléchettes. Pour chaque partie X01, on rejoue les fléchettes une à une
// (stateOf) et, après chaque volée close, on applique `flop` (ranking.js : roi des uns, série, bust, zéro, volée sous 20) avec
// la règle de la moto d'Angelina (ranking.js › motoFlop, la même que l'écran de jeu). Une volée ne donne qu'une moquerie.
// En plus : les volées à 100+, la meilleure volée (marques) de chaque partie de Cricket, les défis réussis, les verres du registre
// rangés dans la partie en cours au moment du verre (`g` du verre, sinon l'heure).
import { stateOf } from './index.js';
import { flop, motoFlop } from './ranking.js';
import { isCricket } from './cricket.js';
import { gameDefis, DEFIS } from './defis.js';
import { formatDart, dartValue } from './darts.js';
import { drinkTime, drinkUnits } from './alcohol.js';

/** Les moqueries (volée « nulle ») : celles qui comptent dans le total des moqueries. */
export const MOCK_KINDS = Object.freeze(['moto', 'uns', 'serie', 'bust', 'zero', 'low']);
/** Moqueries dont on cite une réplique (la première de la liste, donc la même à chaque dessin). */
export const QUOTED_KINDS = Object.freeze(['moto', 'uns', 'bust']);

const dartsText = ds => ds.map(d => formatDart(d));

/**
 * soireeMoments(games, m, { name, drinks, quote }) :
 *  - games : toutes les parties de la soirée (X01, Cricket, Killer, cible) ; m : soireeModel(…) de la même soirée (numéros,
 *    jeu, vainqueur de chaque partie viennent de `m.gameList`) ;
 *  - name(id) → pseudo (la règle de la moto reconnaît Angelina à son pseudo) ;
 *  - drinks : verres du registre de la soirée ([{ p, t, v?, g?, at? }]) ou null ;
 *  - quote(kind, name, value) → phrase : appelée pour moto, roi des uns et bust seulement (null / absent : pas de phrase).
 * Renvoie { games: [{ n, id, at, end, kind, label, detail, winner, winners, players, abandoned, darts (nombre de fléchettes), moments }], palmares, mockeries }.
 *  - un moment : { kind, player (identifiant), name, ...}
 *      moqueries (moto, uns, serie, bust, zero, low) : { value (points ; longueur de la série ; reste de départ pour un bust),
 *        remaining (reste au début de la volée), darts ['S1', 'T5'…], values [1, 15…], total, quote? }
 *      'ton' (volée à 100 points ou plus) : { value, darts, values } ; 'volee' (Cricket, la meilleure volée de la partie en
 *        marques) : { value (marques), darts } ; 'defi' (défi réussi) : { key, short, text } ;
 *      'verres' (pas de joueur) : { byPlayer: { id: verres de 25 cl }, total }
 *  - palmares : { [kind]: { count, byPlayer: { id: n } } } (seulement les sortes qui ont eu lieu) ;
 *  - mockeries : { total, byPlayer: { id: n } } (moto + roi des uns + série + bust + zéro + volée sous 20).
 */
export function soireeMoments(games, m, { name = id => id, drinks = null, quote = null } = {}) {
  const byId = new Map(games.map(g => [g.id, g]));
  const list = m && Array.isArray(m.gameList) ? m.gameList : [];
  const out = list.map(info => ({ ...info, darts: (byId.get(info.id) || { darts: [] }).darts.length, moments: [] }));
  const palmares = {};
  const mockeries = { total: 0, byPlayer: {} };
  const count = (kind, id) => {
    const p = palmares[kind] || (palmares[kind] = { count: 0, byPlayer: {} });
    p.count += 1; p.byPlayer[id] = (p.byPlayer[id] || 0) + 1;
    if (MOCK_KINDS.includes(kind)) { mockeries.total += 1; mockeries.byPlayer[id] = (mockeries.byPlayer[id] || 0) + 1; }
  };

  out.forEach(entry => {
    const g = byId.get(entry.id);
    if (!g) return;
    const ids = g.config.players;
    const nameOf = i => name(ids[i]);
    if (entry.kind === 'x01') {
      for (let i = 1; i <= g.darts.length; i++) {
        let st;
        try { st = stateOf(g.config, g.darts.slice(0, i)); } catch (e) { break; }
        const v = st.lastVisit;
        if ((st.lastEvent !== 'visit_end' && st.lastEvent !== 'bust' && st.lastEvent !== 'leg_won' && st.lastEvent !== 'match_won' && st.lastEvent !== 'placed') || !v) continue;
        const f = motoFlop(flop(st), v, nameOf);
        const base = { player: ids[v.player], name: nameOf(v.player), remaining: v.startRemaining, darts: dartsText(v.darts), values: v.darts.map(dartValue), total: v.total };
        if (f) {
          const mo = { kind: f.kind, value: f.value, ...base };
          if (quote && QUOTED_KINDS.includes(f.kind)) mo.quote = quote(f.kind, mo.name, f.value);
          entry.moments.push(mo);
          count(f.kind, mo.player);
        } else if (!v.bust && v.total >= 100) {
          entry.moments.push({ kind: 'ton', value: v.total, ...base });
          count('ton', base.player);
        }
      }
      let defis = [];
      try { defis = gameDefis(g, stateOf(g.config, g.darts)).filter(d => d.ok); } catch (e) { defis = []; }
      for (const d of defis) {
        const id = ids[d.player];
        entry.moments.push({ kind: 'defi', player: id, name: name(id), key: d.key, short: DEFIS[d.key] ? DEFIS[d.key].short : d.key, text: DEFIS[d.key] ? DEFIS[d.key].text : d.key });
        count('defi', id);
      }
    } else if (entry.kind === 'cricket' && isCricket(g)) {
      let st;
      try { st = stateOf(g.config, g.darts); } catch (e) { st = null; }
      let best = null;
      if (st) for (const v of st.visits) if ((v.marks || 0) > 0 && (!best || v.marks > best.marks)) best = v;
      if (best) {
        entry.moments.push({ kind: 'volee', player: ids[best.player], name: nameOf(best.player), value: best.marks, darts: dartsText(best.darts) });
        count('volee', ids[best.player]);
      }
    }
  });

  // Verres : dans la partie où ils ont été pris (`g`), sinon dans la dernière partie commencée à l'heure du verre.
  if (Array.isArray(drinks) && out.length) {
    const per = out.map(() => ({}));
    for (const e of drinks) {
      let k = e.g ? out.findIndex(x => x.id === e.g) : -1;
      if (k < 0) {
        const t = drinkTime(e);
        if (!Number.isFinite(t)) continue;
        k = 0;
        out.forEach((x, i) => { if (x.at <= t) k = i; });
      }
      per[k][e.p] = (per[k][e.p] || 0) + drinkUnits(e);
    }
    per.forEach((byPlayer, k) => {
      const total = Object.values(byPlayer).reduce((n, u) => n + u, 0);
      if (total) out[k].moments.push({ kind: 'verres', byPlayer, total });
    });
  }
  return { games: out, palmares, mockeries, loosers: loosersOf(out, palmares, mockeries, m, name) };
}

// ------------------------------------------------------------------ 0.36.0 : le palmarès des loosers
/** Les catégories du palmarès des loosers, dans l'ordre, avec leur titre. */
export const LOOSER_KINDS = Object.freeze([['moto', 'MOTO DANS LE FOSSÉ'], ['uns', 'ROI DES UNS'], ['bust', 'ROI DU BUST'], ['serie', 'SÉRIE NOIRE'], ['low', 'CHAMPION DU SOUS-20'], ['zero', 'VOLÉE À ZÉRO']]);
const KIND_WORDS = { moto: ['moto', 'motos'], uns: ['roi des uns', 'rois des uns'], serie: ['série', 'séries'], bust: ['bust', 'busts'], zero: ['zéro', 'zéros'], low: ['sous 20', 'sous 20'] };

/**
 * Le palmarès des loosers : { total, grand, cards }.
 *  - grand : null (aucune moquerie) ou { ids, names, count, detail, king } : le ou les joueurs qui ont le plus de moqueries (toutes
 *    sortes), ex æquo dans l'ordre du classement ; detail = leurs moqueries par sorte (un seul joueur), king = il est aussi 1er du
 *    classement de la soirée ;
 *  - cards : une par catégorie { kind, title, count, ids (les plus touchés), top (leur nombre), who (« GUILLAUME ×2 »,
 *    « TSIA, JÉRÉMY », « PERSONNE »), detail (les suivants puis le fait marquant, « bravo à tous » si vide) }.
 */
function loosersOf(games, palmares, mockeries, m, name) {
  const rankIds = m && Array.isArray(m.ranking) ? m.ranking.map(r => r.id) : [];
  const rk = id => { const i = rankIds.indexOf(id); return i < 0 ? 1e6 : i; };
  const sorted = byPlayer => Object.entries(byPlayer).sort((a, b) => b[1] - a[1] || rk(a[0]) - rk(b[0]));
  const all = games.flatMap(g => g.moments.map(mo => ({ ...mo, n: g.n })));
  const cards = LOOSER_KINDS.map(([kind, title]) => {
    const p = palmares[kind];
    if (!p) return { kind, title, count: 0, ids: [], top: 0, who: 'PERSONNE', detail: 'bravo à tous' };
    const list = sorted(p.byPlayer);
    const top = list[0][1];
    const ids = list.filter(([, n]) => n === top).map(([id]) => id);
    const who = ids.map(id => name(id).toUpperCase()).join(', ') + (ids.length === 1 && top > 1 ? ` ×${top}` : '');
    const rest = list.filter(([, n]) => n < top);
    const puis = rest.length ? `puis ${rest.map(([id, n]) => (rest.every(r => r[1] === 1) ? name(id) : `${name(id)} ${n}`)).join(', ')}` : '';
    const moms = all.filter(mo => mo.kind === kind);
    let fact = '';
    if (kind === 'moto') { const ns = [...new Set(moms.map(mo => mo.n))]; fact = `${ns.length > 1 ? 'parties' : 'partie'} ${ns.join(', ')}`; }
    else if (kind === 'uns') { const u = moms.filter(mo => ids.includes(mo.player)).sort((a, c) => a.total - c.total)[0]; fact = `${u.name} : ${u.values.join(' · ')} = ${u.total} points`; }
    else if (kind === 'bust') { const b = [...moms].sort((a, c) => c.remaining - a.remaining)[0]; fact = `le plus beau : ${b.darts.map(d => d.replace(/^S/, '')).join(' puis ')} sur un reste de ${b.remaining}`; }
    else if (kind === 'serie') fact = `${Math.max(...moms.map(mo => mo.value))} volées de suite sous 20`;
    else if (kind === 'low') fact = 'hors fin de manche';
    else if (kind === 'zero') fact = moms.length > 1 ? `${moms.length} fois` : 'une fois';
    return { kind, title, count: p.count, ids, top, who, detail: [puis, fact].filter(Boolean).join(' ; ') };
  });
  const entries = sorted(mockeries.byPlayer);
  let grand = null;
  if (entries.length) {
    const count = entries[0][1];
    const ids = entries.filter(([, n]) => n === count).map(([id]) => id);
    let detail = '';
    if (ids.length === 1) {
      detail = Object.entries(palmares).map(([kind, p]) => [kind, p.byPlayer[ids[0]] || 0]).filter(([kind, n]) => n && KIND_WORDS[kind])
        .sort((a, b) => b[1] - a[1] || LOOSER_KINDS.findIndex(k => k[0] === a[0]) - LOOSER_KINDS.findIndex(k => k[0] === b[0]))
        .map(([kind, n]) => `${n} ${KIND_WORDS[kind][n > 1 ? 1 : 0]}`).join(', ');
    } else detail = `ex æquo à ${count} ${count > 1 ? 'moqueries' : 'moquerie'}`;
    const king = ids.length === 1 && rankIds[0] === ids[0] && !!(m.ranking[0] && m.ranking[0].won);
    if (king) detail += ' · et pourtant roi de la soirée';
    grand = { ids, names: ids.map(id => name(id)), count, detail, king };
  }
  return { total: mockeries.total, grand, cards };
}
