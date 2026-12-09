// Strela — Stats › Comparer (0.31.0, docs/comparer.md) : deux joueurs, critère par critère.
//   #/stats/comparer              les deux joueurs mémorisés (réglage `compare` : { a, b, together })
//   #/stats/comparer/<a>/<b>      lien direct : mémorise les deux joueurs, puis ouvre #/stats/comparer (redirects.js : #/face/<a>/<b>)
// De haut en bas : deux cases joueur et ⇄, filtres communs des Stats (statsui.js), bascule TOUTES / ENSEMBLE, verdict,
// DUEL DIRECT (ex-écran Face-à-face), familles de critères en miroir (blocs repliés, l'écart sous chaque ligne), courbe.
// Tous les chiffres viennent de engine/compare.js › comparePlayers ; ce fichier ne calcule rien d'autre que des longueurs de barre.
import { store, playerById, allGames, allCkGames, profilePlayer, saveSetting } from '../store.js';
import { esc, ico, topBar, avg, pct, int, plural, when, OUT_SHORT } from '../dom.js';
import { avatarHtml, colorIndex } from '../avatars.js';
import { go, backFrom, refresh } from '../nav.js';
import { comparePlayers, gapText, duelOf, COMPARE_FAMILIES } from '../../engine/compare.js';
import { applyFilters, activeCount } from '../../engine/statsfilter.js';
import { faceToFace, isShell } from '../../engine/stats.js';
import { isDeletedId } from '../../engine/players.js';
import { shortLabel, defOf } from '../../engine/glossary.js';
import { statsFilterBar, filtersSheet, detailFold, currentFilters, pickerPlayers, openFold } from '../statsui.js';
import { statsPlayers } from './statsblocks.js';
import { infoToggle, ago, dm } from './statsparties.js';

// ------------------------------------------------------------------ état : joueurs mémorisés
const ui = { sheet: null, seeded: false }; // sheet : 'a' | 'b' | null (feuille de choix) ; seeded : le bloc Score a été ouvert d'office

/** Parties (X01 et Cricket) de la période et de la source choisies, sans filtre de départ ni de joueur. */
function baseGames() {
  const f = currentFilters();
  const r = applyFilters(allGames(), allCkGames(), { ...f, start: 'tous' });
  return { games: r.games.filter(g => !isShell(g)), ckGames: r.ckGames.filter(g => !isShell(g)) };
}
const countOf = (base, id) => [...base.games, ...base.ckGames].filter(g => g.config.players.includes(id)).length;
const together = (base, a, b) => [...base.games, ...base.ckGames].filter(g => g.config.players.includes(a) && g.config.players.includes(b)).length;
/** Parties terminées ensemble, comme le duel direct (X01, même départ filtré pour chacun). */
const duelCount = (base, a, b) => { const d = duelOf(base.games, a, b, currentFilters().start); return d ? d.games.length : 0; };

/** Le joueur avec qui `a` a le plus de parties communes (toutes parties, toute période), sinon le premier autre. */
function bestPartner(a, ids) {
  const all = { games: allGames(), ckGames: allCkGames() };
  let best = null, bestN = -1;
  for (const id of ids) {
    if (id === a) continue;
    const n = together(all, a, id);
    if (n > bestN) { best = id; bestN = n; }
  }
  return best;
}

/** Réglage `compare` complet et valide : joueur inconnu ou identique à l'autre → valeur par défaut. */
export function resolveCompare() {
  const ids = statsPlayers().map(p => p.id);
  const raw = store.settings.compare && typeof store.settings.compare === 'object' ? store.settings.compare : {};
  const me = profilePlayer();
  let a = ids.includes(raw.a) ? raw.a : (me && ids.includes(me.id) ? me.id : ids[0] || null);
  let b = ids.includes(raw.b) && raw.b !== a ? raw.b : null;
  if (!b && a) b = bestPartner(a, ids);
  if (!b || b === a) b = null;
  return { a, b, together: raw.together === true };
}
/** Une comparaison a-t-elle déjà été enregistrée (et ses deux joueurs existent-ils encore) ? Pour la carte de l'entrée des Stats. */
export function lastComparison() {
  const raw = store.settings.compare;
  if (!raw || typeof raw !== 'object') return null;
  const ids = statsPlayers().map(p => p.id);
  if (!ids.includes(raw.a) || !ids.includes(raw.b) || raw.a === raw.b) return null;
  return { a: playerById(raw.a), b: playerById(raw.b) };
}
const save = s => saveSetting('compare', { a: s.a, b: s.b, together: !!s.together });

// ------------------------------------------------------------------ présentation
const colorsOf = (pa, pb) => {
  const ca = colorIndex(pa.avatar && pa.avatar.color), cb = colorIndex(pb.avatar && pb.avatar.color);
  return { a: `var(--av-${ca})`, b: ca === cb ? 'var(--dim)' : `var(--av-${cb})` };
};
const FMT = { dec1: avg, pct, int };
const show = (row, v) => (v === null || v === undefined ? '—' : FMT[row.fmt](v));
/** Longueur d'une barre (0 à 1) : plus haut = mieux → valeur ÷ plus grande ; moins = mieux → plus petite ÷ valeur. */
function barLen(row, side) {
  const v = row[side];
  if (v === null || v === undefined) return 0;
  const both = [row.a, row.b].filter(x => x !== null && x !== undefined);
  if (row.dir < 0) return v <= 0 ? 1 : Math.min(...both) / v;
  const max = Math.max(...both);
  return max > 0 ? v / max : 0;
}

function caseHtml(side, p, n) {
  return `<button type="button" class="cmp-case" data-act="cmp-open" data-arg="${side}" data-side="${side}" aria-label="${esc(p.name)}, ${plural(n, 'partie', 'parties')}. Changer de joueur">
    <span class="cmp-chg">CHANGER</span>${avatarHtml(p, 44)}<b class="cmp-nm">${esc(p.name)}</b><small>${plural(n, 'partie', 'parties')}</small></button>`;
}

/** Une ligne en miroir : libellé, valeur de a, barres, valeur de b, écart. */
function rowHtml(r, names, colors, startLabel) {
  const lab = esc(r.key === 'dartsToFinish' && startLabel ? `${r.label} (${startLabel})` : r.label);
  const side = s => {
    const win = r.winner === s, lose = r.winner && r.winner !== s;
    const w = Math.round(barLen(r, s) * 100);
    const val = `<span class="cmp-v ${s}${win ? ' win' : ''}${lose ? ' lose' : ''}">${win && s === 'a' ? '<i class="cmp-tri r" aria-hidden="true"></i>' : ''}${show(r, r[s])}${win && s === 'b' ? '<i class="cmp-tri l" aria-hidden="true"></i>' : ''}</span>`;
    const bar = `<span class="cmp-bar ${s}${lose ? ' lose' : ''}" style="--c:${colors[s]};--w:${w}%">${r[s] === null || r[s] === undefined ? '' : '<i></i>'}</span>`;
    return { val, bar };
  };
  const A = side('a'), B = side('b');
  const gap = gapText(r, names.a, names.b);
  return `<div class="cmp-row" data-k="${r.key}"><div class="cmp-lab">${lab}${r.dir < 0 ? ' <small>moins = mieux</small>' : ''}</div>
    <div class="cmp-line">${A.val}${A.bar}<span class="cmp-mid" aria-hidden="true"></span>${B.bar}${B.val}</div>
    ${gap ? `<div class="cmp-gap">${esc(gap)}</div>` : ''}</div>`;
}

function familyHtml(fam, names, colors, startLabel, pa, pb) {
  const key = `cmp-${fam.key}`;
  const defs = fam.rows.map(r => `<b>${esc(r.label)}</b> : ${esc(defOf(r.key))}`).join(' ');
  const info = infoToggle(`cmp-i-${fam.key}`, `${defs} L'écart sous chaque ligne est celui du meilleur (« M. +6,1 »). Une égalité, ou un chiffre qui ne dit ni mieux ni moins bien, ne compte pas dans le verdict.`, { title: fam.title });
  const head = info.wrap(`<div class="cmp-fhead"><span>Critères gagnés <b class="cmp-sq" style="--c:${colors.a}"></b> <b>${fam.score[0]}</b> – <b>${fam.score[1]}</b> <b class="cmp-sq cmp-sqb" style="--c:${colors.b}"></b></span>${info.btn}</div>`);
  const rows = fam.rows.map(r => rowHtml(r, names, colors, startLabel)).join('');
  return detailFold(key, fam.title, `${fam.score[0]} – ${fam.score[1]}`, `${head}${rows}`);
}

/** Verdict : qui est devant, les deux totaux, une bande aux deux couleurs, et la liste des critères du devant. */
function verdictHtml(res, pa, pb, colors) {
  const [na, nb] = res.score;
  const lead = na > nb ? 'a' : nb > na ? 'b' : null;
  const head = lead ? `${esc((lead === 'a' ? pa : pb).name.toUpperCase())} DEVANT` : 'ÉGALITÉ';
  const won = res.families.flatMap(f => f.rows.filter(r => r.winner === lead).map(r => shortLabel(r.key).toLowerCase()));
  const shown = won.slice(0, 6).join(', ') + (won.length > 6 ? ` et ${won.length - 6} autre${won.length - 6 > 1 ? 's' : ''}` : '');
  const text = res.decided
    ? `Sur ${res.decided} critères où l'un fait mieux que l'autre.${lead ? ` ${esc((lead === 'a' ? pa : pb).name)} devant : ${esc(shown)}.` : ' Autant de chaque côté.'}`
    : 'Aucun critère où l\'un fait mieux que l\'autre.';
  const band = `<div class="cmp-band" aria-hidden="true"><i style="--c:${colors.a};flex-grow:${na}"></i><i style="--c:${colors.b};flex-grow:${nb}"></i></div>`;
  return `<section class="cmp-verdict" data-block="verdict" role="status"><h2>${head}</h2>
    <div class="cmp-score"><b>${na}</b><span>CRITÈRES GAGNÉS</span><b>${nb}</b></div>${band}<p>${text}</p></section>`;
}

// ------------------------------------------------------------------ duel direct (ex-écran Face-à-face)
const words = (n, one, many) => `${n} ${n > 1 ? many : one}`;
/** Une partie commune : date, GAGNÉ / PERDU / GAGNÉE PAR …, score en manches, moyenne de chacun. */
function faceRow(r, me, op) {
  const verdict = r.result === 'won' ? '<b class="verdict won">GAGNÉ</b>'
    : r.result === 'lost' ? '<b class="verdict lost">PERDU</b>'
      : r.result === 'other' ? `<b class="verdict other">GAGNÉE PAR <span class="nm">${esc(playerById(r.winner).name)}</span></b>`
        : '<b class="verdict other">ABANDONNÉE</b>';
  return `<li><a class="frow" href="#/partie/${esc(r.id)}">
    <span class="l1"><span>${when(r.at)}</span><span>${r.config.startScore} · ${OUT_SHORT[r.config.outMode]}${r.config.players.length > 2 ? ` · ${r.config.players.length} J.` : ''}</span></span>
    <span class="l2">${verdict}<span class="legs" aria-label="Manches : ${r.legs[0]} à ${r.legs[1]}">MANCHES <b>${r.legs[0]} – ${r.legs[1]}</b></span></span>
    <span class="l3"><span class="ell">MOY. <span class="nm">${esc(me.name)}</span> <b>${avg(r.average[0])}</b></span><span class="ell"><span class="nm">${esc(op.name)}</span> <b>${avg(r.average[1])}</b></span></span>
  </a></li>`;
}

/** Sans partie terminée ensemble sur ces filtres : élargir les filtres, ou lancer une partie entre eux. */
function faceEmpty(pid, oid, f) {
  const ever = faceToFace(allGames(), pid, oid).games.length;
  const filtered = f.period !== 'tout' || f.source !== 'toutes';
  const can = !isDeletedId(oid) && !isDeletedId(pid) && [pid, oid].every(id => !playerById(id).archived);
  const action = ever && filtered
    ? '<button type="button" class="btn primary" data-act="sf-reset">RÉINITIALISER LES FILTRES</button>'
    : can ? `<button type="button" class="btn primary" data-act="face-play" data-arg="${esc(pid)}|${esc(oid)}">JOUER UNE PARTIE ENTRE EUX</button>` : '';
  const why = ever ? 'Pas de partie terminée entre eux avec ces filtres.'
    : `Ils n'ont encore terminé aucune partie ensemble${f.abandoned.length ? ' (les abandonnées ne comptent pas)' : ''}.`;
  return `<div class="empty cmp-empty" data-block="duel-vide"><div class="big">AUCUNE PARTIE ENSEMBLE</div><p>${why}</p>${action}</div>`;
}

function duelHtml(res, pa, pb, colors, filters) {
  const f = res.duel || { games: [], abandoned: [], won: 0, lost: 0, other: 0, legsWon: 0, legsLost: 0 };
  const sec = n => `<div class="sec"><span>Duel direct</span><span class="n">${n}</span></div>`;
  if (!f.games.length) return `${sec('')}${faceEmpty(pa.id, pb.id, { ...f, ...filters })}${abandonedFold(f, pa, pb)}`;
  const last = f.games[0];
  const lastWho = last.result === 'won' ? `${esc(pa.name)} gagne ${last.legs[0]} – ${last.legs[1]}` : last.result === 'lost' ? `${esc(pb.name)} gagne ${last.legs[1]} – ${last.legs[0]}` : `gagnée par ${esc(playerById(last.winner).name)}`;
  const extra = [f.abandoned.length ? `${plural(f.abandoned.length, 'partie abandonnée', 'parties abandonnées')} à part` : '', f.other ? `${plural(f.other, 'gagnée', 'gagnées')} par un autre joueur` : ''].filter(Boolean).join(' · ');
  const box = `<div class="cmp-duelbox" data-block="duel"><div class="cmp-big"><span class="cmp-sqav">${avatarHtml(pa, 32)}</span><b>${f.won}</b><span>VICTOIRES</span><b>${f.lost}</b><span class="cmp-sqav">${avatarHtml(pb, 32)}</span></div>
    <p>Manches <b>${f.legsWon} – ${f.legsLost}</b> · dernière : <b>${esc(ago(last.at))}</b>, ${lastWho}</p>${extra ? `<p>${esc(extra)}</p>` : ''}</div>`;
  const list = `<ul class="flist">${f.games.map(r => faceRow(r, pa, pb)).join('')}</ul>${abandonedList(f, pa, pb)}`;
  return `${sec(words(f.games.length, 'partie ensemble', 'parties ensemble'))}${box}${detailFold('cmp-parties', 'Les parties ensemble', '', list)}`;
}
const abandonedList = (f, pa, pb) => (f.abandoned.length
  ? `<div class="sec"><span>Abandonnées</span><span class="n">${f.abandoned.length}</span></div><p class="note">Elles ne comptent pas dans le bilan.</p><ul class="flist">${f.abandoned.map(r => faceRow(r, pa, pb)).join('')}</ul>` : '');
const abandonedFold = (f, pa, pb) => (f.abandoned.length ? detailFold('cmp-abandonnees', 'Parties abandonnées', String(f.abandoned.length), abandonedList(f, pa, pb)) : '');

// ------------------------------------------------------------------ courbe à deux lignes
function curveHtml(res, pa, pb, colors) {
  const pts = { a: res.curve.a.slice(-7), b: res.curve.b.slice(-7) };
  if (pts.a.length + pts.b.length < 2) return '<p class="note spx-leg">Il faut au moins deux séances au total avec du X01 pour tracer la courbe.</p>';
  const info = infoToggle('cmp-i-courbe', 'Chaque point est une séance (une soirée, ou les parties d\'un même jour) : la moyenne / 3 fl. de ses parties de X01. Les 7 dernières séances de chacun, sur le même axe du temps. Carrés pour le premier joueur, ronds pour le second. Un appui ouvre la soirée, ou la première partie de la séance.', { title: 'Courbe' });
  const W = 326, H = 200, L = 20, R = 20, top = 30, bot = 160;
  const all = [...pts.a, ...pts.b];
  const t0 = Math.min(...all.map(p => p.at)), t1 = Math.max(...all.map(p => p.at));
  let lo = Math.min(...all.map(p => p.avg)), hi = Math.max(...all.map(p => p.avg));
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.15; lo -= pad; hi += pad;
  const x = t => (t1 === t0 ? W / 2 : L + ((t - t0) / (t1 - t0)) * (W - L - R));
  const y = v => bot - ((v - lo) / (hi - lo)) * (bot - top);
  const series = (s, p) => {
    if (!pts[s].length) return '';
    const line = pts[s].length > 1 ? `<polyline class="cmp-ln" points="${pts[s].map(q => `${x(q.at).toFixed(1)},${y(q.avg).toFixed(1)}`).join(' ')}"/>` : '';
    const dots = pts[s].map(q => (s === 'a'
      ? `<rect class="cmp-dot" x="${(x(q.at) - 5.5).toFixed(1)}" y="${(y(q.avg) - 5.5).toFixed(1)}" width="11" height="11"/>`
      : `<circle class="cmp-dot" cx="${x(q.at).toFixed(1)}" cy="${y(q.avg).toFixed(1)}" r="6"/>`)).join('');
    return `<g style="--c:${colors[s]}">${line}${dots}</g>`;
  };
  const n = t1 === t0 ? 1 : 6;
  const ticks = Array.from({ length: n }, (_, i) => (n === 1 ? t0 : t0 + ((t1 - t0) * i) / (n - 1)))
    .map(t => `<text x="${x(t).toFixed(1)}" y="190" text-anchor="middle" class="spx-d">${dm(t)}</text>`).join('');
  const hits = ['a', 'b'].flatMap(s => pts[s].map(q => `<a class="cmp-hit" style="left:calc(${((x(q.at) / W) * 100).toFixed(2)}% - 22px);top:calc(${((y(q.avg) / H) * 100).toFixed(2)}% - 22px)" href="${esc(q.href)}" aria-label="Ouvrir la séance du ${dm(q.at)} de ${esc((s === 'a' ? pa : pb).name)} : moyenne ${avg(q.avg)}"></a>`)).join('');
  const legend = `<div class="cmp-legend"><span><i class="cmp-key sq" style="--c:${colors.a}"></i>${esc(pa.name)}</span><span><i class="cmp-key rd" style="--c:${colors.b}"></i>${esc(pb.name)}</span><span class="cmp-unit">moy. / séance</span></div>`;
  return `${info.wrap(`<section class="card2 spx-curve cmp-curve" data-block="courbe"><h2><span>Moyenne / 3 fl. par séance</span>${info.btn}</h2>${info.body}${legend}
    <div class="spx-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Moyenne par séance, ${esc(pa.name)} et ${esc(pb.name)}"><line class="spx-ax" x1="8" x2="318" y1="${bot + 8}" y2="${bot + 8}"/>${series('a')}${series('b')}${ticks}</svg>${hits}</div>
    <p class="note spx-leg">Un point = une séance. Pas de point : pas joué ce jour-là. Un appui ouvre la séance.</p></section>`)}`;
}

// ------------------------------------------------------------------ feuille de choix du joueur
function sheetHtml(cur) {
  if (!ui.sheet) return '';
  const side = ui.sheet;
  const other = playerById(side === 'a' ? cur.b : cur.a);
  const base = baseGames();
  const { me, friends, locals } = pickerPlayers();
  const row = p => {
    const n = countOf(base, p.id);
    const withOther = duelCount(base, p.id, other.id);
    const on = p.id === cur[side];
    return `<button type="button" class="sx-prow cmp-prow" data-act="cmp-choose" data-arg="${esc(p.id)}" aria-pressed="${on}"${n ? '' : ' disabled'}>${avatarHtml(p, 34)}<span class="sx-nm">${esc(p.name)}</span>
      <span class="cmp-cnt">${n ? `${plural(n, 'partie', 'parties')} · ${withOther} ensemble` : 'aucune partie'}</span></button>`;
  };
  const group = (title, list) => { const l = list.filter(p => p.id !== other.id); return l.length ? `<div class="sx-sec">${title}</div>${l.map(row).join('')}` : ''; };
  return `<div class="sx-scrim" data-act="cmp-close" data-layer></div>
    <div class="sx-sheet" role="dialog" aria-label="Choisir le joueur à comparer" data-layer><div class="sx-grip"></div>
      <div class="sx-hd"><span>COMPARER ${esc(other.name.toUpperCase())} AVEC…</span><button type="button" class="sx-x" data-act="cmp-close" aria-label="Fermer">${ico('close')}</button></div>
      ${side === 'a' || (me && me.id !== cur.a) ? group('Moi', me ? [me] : []) : ''}${group('Amis', friends)}${group('Joueurs du téléphone', locals)}</div>`;
}

// ------------------------------------------------------------------ l'écran
function emptyPlayers() {
  return `<div class="screen cmps">${topBar('Comparer', backFrom('#/stats'))}<div class="empty"><div class="big">IL FAUT DEUX JOUEURS</div><p>Pour comparer, il faut au moins deux joueurs qui ont joué.</p>
    <a class="btn primary" href="#/joueur/nouveau">CRÉER UN JOUEUR</a></div></div>`;
}

/** #/stats/comparer. */
export function compareScreen() {
  const cur = resolveCompare();
  if (!cur.a || !cur.b) return emptyPlayers();
  const pa = playerById(cur.a), pb = playerById(cur.b);
  if (!ui.seeded) { ui.seeded = true; openFold('cmp-score'); }
  const f = currentFilters();
  const base = baseGames();
  const res = comparePlayers({ games: base.games, ckGames: base.ckGames, a: cur.a, b: cur.b, together: cur.together, start: f.start, friendA: !!pa.friend, friendB: !!pb.friend });
  const colors = colorsOf(pa, pb);
  const names = { a: pa.name, b: pb.name };
  const startLabel = Number.isFinite(Number(f.start)) && f.start !== 'tous' ? String(f.start) : '';
  const nA = res.a.played, nB = res.b.played;
  const toggle = `<div class="seg sm cmp-seg" role="group" aria-label="Quelles parties">
      <button type="button" data-act="cmp-together" data-arg="0" aria-pressed="${!cur.together}">TOUTES LEURS PARTIES</button>
      <button type="button" data-act="cmp-together" data-arg="1" aria-pressed="${cur.together}">ENSEMBLE SEULEMENT</button></div>`;
  const head = `<div class="cmp-cases">${caseHtml('a', pa, nA)}<button type="button" class="cmp-swap" data-act="cmp-swap" aria-label="Inverser les deux joueurs">${ico('swap')}</button>${caseHtml('b', pb, nB)}</div>`;
  let body;
  if (!res.families.length) {
    body = `<div class="empty cmp-empty" data-empty="filtres"><div class="big">RIEN À COMPARER</div><p>${cur.together ? 'Aucune partie jouée ensemble avec ces filtres.' : 'Aucune partie de ces deux joueurs avec ces filtres.'}</p>
      ${activeCount(f) > 0 ? '<button type="button" class="btn primary" data-act="sf-reset">RÉINITIALISER LES FILTRES</button>' : ''}</div>${duelHtml(res, pa, pb, colors, f)}`;
  } else {
    body = `${verdictHtml(res, pa, pb, colors)}${duelHtml(res, pa, pb, colors, f)}
      <div class="sec"><span>Critère par critère</span></div>
      <div class="cmp-fams">${res.families.map(fam => familyHtml(fam, names, colors, startLabel, pa, pb)).join('')}</div>
      <div class="sec"><span>Courbe</span></div>${curveHtml(res, pa, pb, colors)}`;
  }
  return `<div class="screen cmps" data-a="${esc(cur.a)}" data-b="${esc(cur.b)}">${topBar('Comparer', backFrom('#/stats'))}
    <div class="pad">${head}${statsFilterBar()}${toggle}${body}<div class="spx-foot"></div></div>${filtersSheet()}${sheetHtml(cur)}</div>`;
}

/** Route #/stats/comparer[/<a>/<b>] (appelée par statsentry.js › statsRoute avec ce qui suit « comparer »). */
export function compareRoute(sub) {
  if (!sub) return compareScreen();
  const [a, b] = sub.split('/').map(x => decodeURIComponent(x));
  const ids = statsPlayers().map(p => p.id);
  if (a && b && a !== b && ids.includes(a) && ids.includes(b)) {
    save({ ...resolveCompare(), a, b });
  }
  go('#/stats/comparer', { replace: true }); // joueur inconnu : la comparaison mémorisée
  return '';
}

/** Ferme la feuille de choix en changeant d'écran (appelée par app.js). */
export function closeCompare(path) { if (path !== '/stats/comparer') ui.sheet = null; }
/** Sommaire de maquette et tests : feuille de choix ouverte pour a ou b, blocs dans leur état de départ. */
export function presetCompare({ sheet = null, seeded = false, open = false } = {}) {
  ui.sheet = sheet; ui.seeded = seeded;
  if (open) for (const fam of COMPARE_FAMILIES) openFold(`cmp-${fam.key}`);
}

export const actions = {
  'cmp-open'(side) { ui.sheet = side === 'b' ? 'b' : 'a'; refresh(); },
  'cmp-close'() { ui.sheet = null; refresh(); },
  'cmp-choose'(id) {
    const cur = resolveCompare();
    if (ui.sheet && id !== (ui.sheet === 'a' ? cur.b : cur.a)) save({ ...cur, [ui.sheet]: id });
    ui.sheet = null;
    refresh();
  },
  'cmp-swap'() { const c = resolveCompare(); save({ ...c, a: c.b, b: c.a }); refresh(); },
  'cmp-together'(v) { save({ ...resolveCompare(), together: v === '1' }); refresh(); },
  // Nouvelle partie préparée avec les deux joueurs (derniers réglages de départ et de sortie).
  'face-play'(arg) {
    const players = String(arg).split('|');
    const last = store.lastSetup || {};
    store.setupDraft = { startScore: last.startScore || 501, outMode: last.outMode || 'double', legsToWin: last.legsToWin || 1, players, confirm: false };
    go('#/nouvelle');
  },
};
