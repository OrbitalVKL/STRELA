// Lot 7.8 (dans l'appli depuis la 0.8.0) : tableau de bord d'une soirée (#/soiree/<id>) — ce qui s'est passé ce
// soir-là, joueur par joueur, à regarder et à imprimer (IMAGE · PDF, même livraison que la fiche de score).
// - soireeModel() est pur (testé) ; le rapport à imprimer fait 4 feuilles A4 (soireereport.js).
// Pire volée : sans les bust ni les volées de finition (comme les Stats).
// 0.28.0 (lot C4a de la refonte des stats) : la soirée parle comme les Stats. Libellés et définitions : engine/glossary.js ;
// valeurs : indicators.js (via soireeModel), jamais un calcul à part ; le Cricket de la soirée compte comme les autres
// parties (classement, parties listées, bloc Cricket) ; forme du soir = formOfEvening contre l'habitude unique (habit.js).
// Mise en page : blocs repliés (detailFold, statsui.js) avec une ligne de résumé quand ils sont fermés ; au premier niveau,
// six chiffres par joueur au plus, les autres dans « Tous les chiffres » replié. Un chiffre n'apparaît qu'une fois
// (attributs data-ind / data-who, tests/soiree-glossaire.test.js).
import { allGames } from '../../store.js';
import { label, shortLabel, defOf } from '../../../engine/glossary.js';
import { formOfEvening } from '../../../engine/evolution.js';
import { store, playerById, soireeDrinkEntries, cumulativeDrinksFix, applyCumulativeFix, undoCumulativeFix, cumulativeFixed, tourneeDrinks, applyTourneeFix, undoTourneeFix, tourneeFixed } from '../../store.js';
import { detailFold, openFold, closeFolds } from '../../statsui.js';
import { statsHref } from '../statsblocks.js';
import { litersText, drinksText, atLevelText, DRINK_LEVELS } from '../../../engine/alcohol.js';
import { loserSvg } from '../../loserart.js';
import { FUN } from '../../../engine/fun.js';
import { drinkPair } from '../../drinks.js';
import { esc, ico, topBar, avg, pct, plural } from '../../dom.js';
import { avatarHtml, ICONS, iconSvg, initials, colorIndex } from '../../avatars.js';
import { AVATAR_COLORS, AVATAR_INK } from '../../theme.js';
import { drawSoireeReport, faceImage, reportFileBase } from '../../soireereport.js';
import { soireeModel } from '../../../engine/soiree.js';
import { soireeMoments } from '../../../engine/moments.js';
import { SPEECH } from '../../feedback.js';
import { EXERCISES } from '../../../engine/training.js';
import { pdfFromJpegs, sheetFonts, PAGE_W, PAGE_H } from '../../sheet.js';
import { deliverFile } from '../printsheet.js';
import { drawSoireeSummary, summaryFileName } from '../../soireesummary.js';
import { allHonours, badgeOpen, tierHtml } from '../../honours.js';
import { badgesOfGame, badgeByKey } from '../../../engine/badges.js';
import { DEFIS } from '../../../engine/defis.js';
import { refresh, go, backFrom } from '../../nav.js';

// ------------------------------------------------------------------ blocs repliés (0.28.0)
// Fermés d'office, sauf « Joueurs ». L'état est celui de statsui.js (clés « dash-… ») : il dure le temps de la session.
const DASH_KEYS = ['dash-players', 'dash-hl', 'dash-loosers', 'dash-totals', 'dash-defis', 'dash-badges', 'dash-drinks', 'dash-levels', 'dash-games', 'dash-summary', 'dash-report'];
let foldsReady = false;
/** Sommaire de maquette, tests : blocs ouverts d'avance (tous si `all`, sinon « Joueurs » et `open`). */
export function presetDashFolds({ all = false, open = [] } = {}) {
  closeFolds('dash-');
  foldsReady = true;
  if (all) for (const k of DASH_KEYS) openFold(k);
  else openFold('dash-players');
  for (const k of open) openFold(k);
}
/** Bloc replié : titre, ligne de résumé quand il est fermé, explication en pied du corps. */
const block = (key, title, summary, info, body) => detailFold(key, title, summary, `${body}${info ? `<p class="note dinfo">${info}</p>` : ''}`);

const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const pad2 = n => String(n).padStart(2, '0');
const hhmm = ms => { const d = new Date(ms); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
export { soireeModel };
const dayFull = ms => { const d = new Date(ms); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

/** Ce qu'a fait un joueur pour un badge (rang `tier` d'un badge à rangs), en une ligne. */
export const badgeShort = (b, tier = 0) => (b.tiers && tier ? `${b.tiers[tier - 1]} ${b.what[b.tiers[tier - 1] > 1 ? 1 : 0]}` : b.desc);

/** Badges gagnés pendant une soirée : [{ id, key, name, tier?, visit, at }], joueur par joueur (ordre du podium), puis dans
 *  l'ordre du soir (0.11.1 : aussi pour la feuille D du rapport et le résumé). */
export function soireeBadges(games, m) {
  const h = allHonours();
  const order = new Map(m.rows.map((r, i) => [r.id, i]));
  return games.slice().sort((a, b) => a.startedAt - b.startedAt).flatMap(g => badgesOfGame(h, g.id).map(x => ({ ...x, at: g.startedAt })))
    .filter(x => order.has(x.id)).sort((a, b) => order.get(a.id) - order.get(b.id) || a.at - b.at);
}

/** 0.35.0 : toutes les parties d'une soirée, par leur identifiant de soirée : X01 (`games`), Cricket (`ck`), Killer et jeux de cible (`party`). */
export function soireeGamesOf(sid) {
  const own = g => g.soiree === sid && !g.owner;
  return { games: store.games.filter(g => g.soiree === sid), ck: store.ckGames.filter(own), party: store.ptGames.filter(own) };
}
const modelOf = sid => {
  const { games, ck, party } = soireeGamesOf(sid);
  // Verres : lus dans le registre de la soirée (source unique) ; sans registre (soirée jamais migrée), ceux des parties.
  const drinks = store.soirees && store.soirees[sid] ? soireeDrinkEntries(sid) : null;
  return { games, ck, party, drinks, m: soireeModel(games, id => playerById(id).name, ck, { party, drinks }) };
};

// ------------------------------------------------------------------ écran
const status = new Map(); // id de soirée → { busy, msg }
/** Sommaire (0.11.2) : ouvre la confirmation « retirer les tournées notées » de la soirée `sid`. */
export function presetDashTourAsk(sid) { status.set(sid, { tourAsk: true }); }

export function soireeDashScreen(sid) {
  const { games, ck, party, drinks: regDrinks, m } = modelOf(sid);
  if (!m.games) { go('#/historique', { replace: true }); return ''; }
  if (!foldsReady) presetDashFolds();
  // 0.35.0 (maquette A) : jeux de la soirée, puis le classement tous jeux (victoires sur toutes les parties).
  const gameTiles = `<ul class="dgames">${[['x01', 'X01'], ['cricket', 'Cricket'], ['killer', 'Killer'], ['cible', 'Exercices']].map(([k, t]) => `<li${m.counts[k] ? '' : ' class="zero"'}><b>${m.counts[k]}</b><small>${t}</small></li>`).join('')}</ul>`;
  const GAME_NAMES = [['x01', 'X01'], ['cricket', 'Cricket'], ['killer', 'Killer'], ['cible', 'Exercices']];
  const ranking = `<ol class="drank">${m.ranking.map((r, i) => {
    const sq = r.played <= 12 ? `<span class="sq" aria-hidden="true">${Array.from({ length: r.played }, (_, k) => `<i${k < r.won ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
    const detail = GAME_NAMES.filter(([k]) => r[k].played).map(([k, t]) => `${t} ${r[k].won}/${r[k].played}`).join(' · ');
    return `<li><a ${statsHref(r.id)}><b class="rk">${i + 1}</b>${avatarHtml(playerById(r.id), 40)}<span class="col"><span class="nm ell">${esc(playerById(r.id).name)}${sq}</span><small class="ell">${esc(detail)}</small></span>
      <span class="sc" data-ind="won" data-who="${esc(r.id)}"><b>${r.won}</b><small>/ ${plural(r.played, 'partie', 'parties')}</small></span></a></li>`;
  }).join('')}</ol>`;
  const dec1 = v => (v === null || v === undefined ? '—' : avg(v));
  const won = soireeBadges(games, m);
  // Une case de chiffre : libellé du glossaire (clé), qui (`who`) ; data-ind / data-who servent au test « une seule fois ».
  const kp = (key, who, value, cls = '') => `<div class="pk${cls ? ` ${cls}` : ''}" data-ind="${key}" data-who="${esc(who)}"><small>${esc(label(key))}</small><b>${value}</b></div>`;
  const kpAs = (key, who, text, value) => `<div class="pk" data-ind="${key}" data-who="${esc(who)}"><small>${esc(text)}</small><b>${value}</b></div>`;
  // Forme du soir : formOfEvening (moyenne de la soirée contre l'habitude, hors soirée), comme dans les Stats.
  const everyGame = allGames();
  const form = r => {
    const f = formOfEvening(games, everyGame, r.id);
    if (!f) return '';
    const d = `${f.diff >= 0 ? '+' : '−'}${avg(Math.abs(f.diff))}`;
    return `<small><span class="evd ${f.state}" data-ind="form" data-who="${esc(r.id)}">${esc(label('form').toLowerCase())} ${f.state === 'better' ? '▲' : f.state === 'worse' ? '▼' : '='} ${d}</span>
      · <span data-ind="habit" data-who="${esc(r.id)}">${esc(label('habit').toLowerCase())} ${avg(f.usual)}</span></small>`;
  };
  const pcards = `<ul class="pcards">${m.rows.map((r, i) => {
    const by = r.by;
    const rankOf = m.ranking.findIndex(x => x.id === r.id) + 1;
    const block = (title, pks, extra = '') => `<div class="gblk"><div class="gh"><b>${title}</b></div>${pks ? `<div class="pks">${pks}</div>` : ''}${extra}</div>`;
    const head = (t, b) => `${t} · ${plural(b.played, 'partie', 'parties')} · ${plural(b.won, 'victoire', 'victoires')}`;
    // X01 : trois chiffres au premier niveau, le reste dans « Tous les chiffres » (replié).
    const x01 = by.x01 ? block(head('X01', by.x01), [kp('average', r.id, dec1(r.average), 'big'), kp('bestVisit', r.id, r.best || '—'), kp('busts', r.id, r.busts)].join('')) : '';
    const more = by.x01 ? [
      kp('tons', r.id, r.tons), kp('tripleRate', r.id, pct(r.tripleRate)), kp('checkoutRate', r.id, pct(r.checkoutRate)),
      kp('first9', r.id, dec1(r.first9)), kp('worstVisit', r.id, r.worst ?? '—'), kp('ton40', r.id, r.ton40), kp('max', r.id, r.max),
      kp('doubleHitRate', r.id, pct(r.doubleHitRate)), kp('bestFinish', r.id, r.bestFinish || '—'), kp('shortestLeg', r.id, r.shortestLeg ? `${r.shortestLeg} fl.` : '—'),
      kpAs('ones', r.id, shortLabel('ones'), r.ones), kp('bulls', r.id, r.bulls), kp('misses', r.id, r.misses),
    ].join('') : '';
    const sum = `${label('first9')} ${dec1(r.first9)} · ${label('worstVisit')} ${r.worst ?? '—'} · 11 autres chiffres`;
    const cricket = by.cricket ? block(head('Cricket', by.cricket), [kp('mpr', `ck:${r.id}`, by.cricket.mpr === null ? '—' : avg(by.cricket.mpr), 'big'),
      kp('marks', `ck:${r.id}`, by.cricket.marks), kp('ckBestVisit', `ck:${r.id}`, by.cricket.bestVisit === null ? '—' : `${by.cricket.bestVisit} m.`)].join('')) : '';
    const kl = by.killer ? block(head('Killer', by.killer), [kpAs('killer-won', r.id, 'Victoires', by.killer.won), kpAs('kills', r.id, 'Éliminations', by.killer.kills),
      kpAs('killer-visits', r.id, 'Volées killer', by.killer.killerVisits)].join('')) : '';
    const ci = by.cible ? block(head('Exercices', by.cible), '', `<ul class="cl">${by.cible.list.map(x => `<li><span class="ell">${esc((EXERCISES[x.exercise] || { name: x.exercise }).name)}</span><b>${x.place === 1 ? '1ER' : `${x.place}E`}</b><span>${x.score === null ? '—' : `${x.score} ${esc((FUN[x.exercise] || { unit: '' }).unit)}`}</span></li>`).join('')}</ul>`) : '';
    return `<li><a class="pch" ${statsHref(r.id)}>${avatarHtml(playerById(r.id), 32)}<span class="col"><span class="nm ell">${esc(r.name)}</span>
      <small>${rankOf === 1 ? '1ER' : `${rankOf}E`} · ${plural(r.won, 'victoire', 'victoires')} en ${plural(r.played, 'partie', 'parties')}${r.abandoned ? ` · ${plural(r.abandoned, 'abandon', 'abandons')}` : ''}</small>${form(r)}</span>${ico('chev')}</a>
      ${x01}${by.x01 ? detailFold(`dash-p-${r.id}`, 'Tous les chiffres', sum, `<div class="pks">${more}</div>`) : ''}${cricket}${kl}${ci}</li>`;
  }).join('')}</ul>`;
  const hlSum = m.highlights.slice(0, 2).map(h => `${h.label} ${h.value} (${h.name})`).join(' · ');
  const cards = m.highlights.map(h => `<li data-ind="hl-${esc(h.key)}" data-who="soirée"><small>${esc(h.label)}</small><span class="who">${avatarHtml(playerById(h.id), 24)}<span class="nm ell">${esc(h.name)}</span></span><b>${esc(h.value)}</b>${h.detail ? `<span class="dt">${h.detail}</span>` : ''}</li>`).join('');
  const tot = (key, value) => `<li data-ind="${key}" data-who="soirée"><b>${value}</b><small>${esc(label(key))}</small></li>`;
  const totals = `<ul class="dtot">${tot('darts', m.totals.darts)}${tot('tons', m.totals.tons)}${tot('max', m.totals.max)}${tot('busts', m.totals.busts)}
    <li><b>${m.totals.defis ? `${m.totals.defisOk}<small>/${m.totals.defis}</small>` : '—'}</b><small>défis réussis</small></li><li><b>${won.length}</b><small>badges</small></li></ul>`;
  // 0.11.1 : les défis de la soirée, dans l'ordre (étoile rouge pleine : réussi ; grise vide : raté).
  const defiRows = m.defiList.map(d => `<li class="${d.ok ? 'ok' : 'ko'}"><a href="#/partie/${esc(d.gameId)}">${ico(d.ok ? 'starf' : 'star', 'ico ds')}
      <span class="t">P${d.game}</span>${avatarHtml(playerById(d.id), 22)}<span class="col"><b class="ell">${esc(DEFIS[d.key].short)}</b><small class="ell">${esc(playerById(d.id).name)} · ${d.ok ? 'réussi' : 'raté'}</small></span></a></li>`).join('');
  const defisBody = m.defiList.length
    ? `<ul class="dfl2">${m.rows.filter(r => r.defisOk + r.defisKo).map(r => `<li>${avatarHtml(playerById(r.id), 22)}<span class="nm ell">${esc(r.name)}</span>
        <span class="st">${ico('starf', 'ico ok')}${r.defisOk}</span><span class="st">${ico('star', 'ico ko')}${r.defisKo}</span></li>`).join('')}</ul>
      <ul class="dfrows">${defiRows}</ul>`
    : '<p class="note">Aucun défi ce soir (option « Défis » au lancement d\'une partie).</p>';
  const GAME_HREF = { x01: '#/partie/', cricket: '#/cricket/partie/', killer: '#/partie-jeu/', cible: '#/partie-jeu/' };
  const glist = m.gameList.map(x => {
    const others = x.players.filter(id => id !== x.winner);
    const who = x.abandoned ? '<span class="tag red">ABANDON</span>' : x.winner
      ? `<span class="win"><span class="nm ell">${esc(playerById(x.winner).name)}</span>${x.winners.length > 1 ? ` <small>+${x.winners.length - 1}</small>` : ''}</span><small class="vs ell">${others.length === 1 ? `vs ${esc(playerById(others[0]).name)}` : plural(x.players.length, 'joueur', 'joueurs')}</small>` : '';
    return `<li><a class="hrow gl" href="${GAME_HREF[x.kind]}${esc(x.id)}"><span class="t"><b>P${x.n}</b> ${hhmm(x.at)}</span><span class="g"><b>${esc(x.label)}</b>${x.detail ? ` · ${esc(x.detail)}` : ''}</span><span class="r">${who}</span></a></li>`;
  }).join('');
  const st = status.get(sid) || {};
  // Version 0.8.1 : verres de la soirée, et correction des verres « resaisis à chaque partie » (avant le mode soirée).
  const fixed = cumulativeFixed(sid);
  const withDrinks = games.filter(g => g.drinks && Object.values(g.drinks).some(l => l.length)).length;
  let fix = '';
  if (fixed) {
    fix = `<p class="note">Verres corrigés : seuls les verres nouveaux de chaque partie sont comptés.</p>
      <button type="button" class="btn ghost" data-act="dash-unfix" data-arg="${esc(sid)}">ANNULER LA CORRECTION DES VERRES</button>`;
  } else if (withDrinks >= 2 && st.fixAsk) {
    const { totals: tt } = cumulativeDrinksFix(sid);
    const lines = m.rows.filter(r => tt[r.id] && tt[r.id].before !== tt[r.id].after)
      .map(r => `<li><span class="nm ell">${esc(r.name)}</span><b>${tt[r.id].before} → ${tt[r.id].after}</b></li>`).join('');
    fix = `<div class="confirm" role="alertdialog" aria-label="Corriger les verres ?"><p class="alert-h">CORRIGER LES VERRES ?</p>
      ${lines ? `<ul class="fixlist">${lines}</ul><p class="small">Dans chaque partie, les verres déjà comptés dans la partie d'avant sont retirés. La correction peut être annulée.</p>`
        : '<p class="small">Rien à corriger : aucun joueur n\'a repris les verres des parties d\'avant.</p>'}
      <div class="btns two"><button type="button" class="btn" data-act="dash-fix-no" data-arg="${esc(sid)}">NON</button>${lines ? `<button type="button" class="btn alert" data-act="dash-fix" data-arg="${esc(sid)}">CORRIGER</button>` : ''}</div></div>`;
  } else if (withDrinks >= 2) {
    fix = `<button type="button" class="btn ghost" data-act="dash-fix-ask" data-arg="${esc(sid)}">${ico('glass')} VERRES RESAISIS À CHAQUE PARTIE ?</button>`;
  }
  // 0.11.2 : tournées notées (TOURNÉE SERVIE, gages « tournée » ou « les autres boivent », un verre pour tous) : personne
  // ne les a bues. Bouton à confirmer, liste avant → après, annulable.
  const tfixed = tourneeFixed(sid);
  let tfix = '';
  const tour = tourneeDrinks(sid);
  if (st.tourAsk && tour.groups.length) {
    const lines = m.rows.filter(r => tour.totals[r.id])
      .map(r => `<li><span class="nm ell">${esc(r.name)}</span><b>${esc(drinksText(tour.totals[r.id].before))} → ${esc(drinksText(tour.totals[r.id].after))}</b></li>`).join('');
    const whenL = tour.groups.map(x => `<li><span class="nm ell">PARTIE ${x.n} · ${hhmm(x.t)}</span><b>${x.pint ? 'UNE PINTE' : 'UN VERRE'} × ${x.ids.length}</b></li>`).join('');
    tfix = `<div class="confirm" role="alertdialog" aria-label="Retirer les tournées notées ?"><p class="alert-h">RETIRER LES TOURNÉES NOTÉES ?</p>
      <p class="small">Verres notés à plusieurs joueurs au même instant (TOURNÉE SERVIE, gage d'un défi, un verre pour tous) :</p>
      <ul class="fixlist">${whenL}</ul><ul class="fixlist stack">${lines}</ul>
      <p class="small">Ces verres sont retirés de la soirée. Le retrait peut être annulé.</p>
      <div class="btns two"><button type="button" class="btn" data-act="dash-tour-no" data-arg="${esc(sid)}">NON</button><button type="button" class="btn alert" data-act="dash-tour" data-arg="${esc(sid)}">RETIRER</button></div></div>`;
  } else if (tour.groups.length) {
    tfix = `<button type="button" class="btn ghost" data-act="dash-tour-ask" data-arg="${esc(sid)}">${ico('glass')} RETIRER LES TOURNÉES NOTÉES</button>`;
  } else if (tfixed) {
    tfix = `<p class="note">Tournées notées retirées : ces verres ne comptent plus.</p>
      <button type="button" class="btn ghost" data-act="dash-tour-undo" data-arg="${esc(sid)}">REMETTRE LES TOURNÉES</button>`;
  }
  const drinkRows = m.drinkRows.map(r => `<li><a ${statsHref(r.id)}>${avatarHtml(playerById(r.id), 28)}<span class="col"><span class="nm ell">${esc(playerById(r.id).name)}</span>
      ${r.units ? `<small>${drinksText(r.tally)} · ${litersText(r.tally.liters)}</small>` : ''}</span>${drinkPair(r.tally, 'dpair big')}</a></li>`).join('');
  // 0.35.0 (maquette D) : total, volume, buveurs ; puis les verres au fil de la soirée, heure par heure.
  const tallyTiles = `<ul class="dtot three"><li><b>${m.drinks}</b><small>verres</small></li><li><b>${esc(litersText(m.liters))}</b><small>en tout</small></li><li><b>${m.drinkers}</b><small>${m.drinkers > 1 ? 'buveurs' : 'buveur'}</small></li></ul>`;
  const maxH = Math.max(1, ...m.drinkByHour.map(x => x.units));
  const byHour = m.drinkByHour.length ? `<div class="sec">Au fil de la soirée</div><ol class="hbars" aria-label="Verres par heure">${m.drinkByHour.map(x => `<li><span class="bw"><i style="height:${Math.round(100 * x.units / maxH)}%"></i></span><b>${x.units}</b><small>${x.h} H</small></li>`).join('')}</ol>` : '';
  // 0.36.0 : la forme selon les verres (registre de la soirée) : le verre de la forme, puis par joueur le niveau au top et ses barres.
  const anyDrinks = m.drinks > 0;
  const bars = f => {
    const vals = f.levels.map(L => (L.darts >= 9 ? L.average : null)), ok = vals.filter(a => a !== null);
    const mx = Math.max(...ok), mn = Math.min(...ok);
    return `<div class="lo-bars" role="img" aria-label="Moyenne selon les verres déjà bus">${vals.map((a, k) => `<div${k === f.best ? ' class="lo-top"' : ''}>${a === null
      ? '<u>—</u><span class="bw"></span>' : `<u>${avg(a)}</u><span class="bw"><i style="height:${mx === mn ? 100 : Math.round(10 + 90 * (a - mn) / (mx - mn))}%"></i></span>`}<em>${k === DRINK_LEVELS - 1 ? `${k}+` : k}</em></div>`).join('')}</div>`;
  };
  const formLine = f => {
    let t = `${avg(f.levels[f.best].average)} de moyenne${f.gain !== null && f.best > 0 ? `, +${avg(f.gain)} sur l'à-jeun` : ''}`;
    if (f.best === 0) {
      const last = [...f.levels].reverse().find(L => L.level > 0 && L.darts >= 9);
      if (last) t += ` ; −${avg(f.levels[0].average - last.average)} ${atLevelText(last.level)}`;
    }
    const c = f.cricket && f.cricket.best !== null ? f.cricket : null;
    if (c) t += ` · Cricket : au top ${atLevelText(c.best)} (${avg(c.levels[c.best].mpr)} marque / volée)`;
    return t;
  };
  const fv = m.formVerdict;
  const lvBody = anyDrinks ? `${fv ? `<div class="lo-verdict">${loserSvg('verre')}<div><small>LE VERRE DE LA FORME</small><b>${esc(atLevelText(fv.level).replace(/^au /, 'LE ').toUpperCase())}</b><span>${esc(fv.text)}</span></div></div>` : ''}
    ${m.rows.map(r => { const f = m.levels[r.id]; return `<div class="lo-fm"><a class="l1" ${statsHref(r.id)}>${avatarHtml(playerById(r.id), 24)}<span class="nm ell">${esc(r.name)}</span>${f.best !== null ? `<span class="tg">AU TOP ${esc(atLevelText(f.best).toUpperCase())}</span>` : ''}</a>
      ${f.best !== null ? `${bars(f)}<p class="l2">${esc(formLine(f))}</p>` : '<p class="l2">Pas assez de fléchettes pour le dire (9 au moins par niveau).</p>'}</div>`; }).join('')}` : '';
  const lvSum = fv ? `au top : ${atLevelText(fv.level).replace(/^au /, 'le ')}` : 'moyenne selon les verres déjà bus';
  // 0.36.0 : le palmarès des loosers (grand looser, une carte avec visuel par catégorie).
  const lo = soireeMoments([...games, ...ck, ...party], m, { name: id => playerById(id).name, drinks: regDrinks }).loosers;
  const loBody = `${lo.grand ? `<div class="lo-card big">${loserSvg('grand')}<div class="x"><small>LE GRAND LOOSER</small><span>${esc(lo.grand.names.join(', ').toUpperCase())}</span><i>${esc(lo.grand.detail)}</i></div><b>${lo.grand.count}</b></div>`
    : '<p class="note">Aucune moquerie ce soir : pas de grand looser.</p>'}
    <ul class="lo-list">${lo.cards.map(c => `<li class="lo-card${c.count ? '' : ' off'}">${loserSvg(c.kind)}<div class="x"><small>${esc(c.title)}</small><span>${esc(c.who)}</span><i>${esc(c.detail)}</i></div><b>${c.count}</b></li>`).join('')}</ul>`;
  // Lot 7.8 (retours du 20/11) : badges gagnés pendant la soirée, joueur par joueur ; 0.11.1 : en liste, un bloc par joueur.
  const byWho = new Map();
  for (const x of won) { if (!byWho.has(x.id)) byWho.set(x.id, []); byWho.get(x.id).push(x); }
  const badgesBody = won.length ? `<div class="bgroups">${[...byWho.entries()].map(([id, list]) => `<div class="bgroup">
      <a class="bgh" ${statsHref(id)}>${avatarHtml(playerById(id), 24)}<span class="nm ell">${esc(playerById(id).name)}</span><span class="n">${list.length}</span></a>
      <ul>${list.map(x => { const b = badgeByKey(x.key); return `<li><button type="button" ${badgeOpen(id, x.key, x.tier)}>${ico(b.icon)}<span class="col"><b>${esc(b.name)}</b>${x.tier ? tierHtml(x.tier) : ''}
        <small>${esc(badgeShort(b, x.tier))}</small></span>${ico('chev')}</button></li>`; }).join('')}</ul></div>`).join('')}</div>`
    : '<p class="note">Aucun badge gagné ce soir.</p>';
  const btn = (kind, lab) => `<button type="button" class="btn" data-act="dash-export" data-arg="${esc(`${kind}|${sid}`)}"${st.busy ? ' disabled' : ''}>${ico('download')} ${lab}</button>`;
  return `<div class="screen dash2">${topBar('Soirée', backFrom('#/historique'))}
    <div class="dhead inv"><b>${ico('glass')} SOIRÉE DU ${dayFull(m.start).toUpperCase()}</b>
      <span>${hhmm(m.start)} – ${hhmm(m.end)} · ${plural(m.games, 'partie', 'parties')} · ${plural(m.rows.length, 'joueur', 'joueurs')} · ${drinksText(m.tally)}${m.drinks ? ` (${litersText(m.liters)})` : ''}</span></div>
    <div class="pad">
      <div class="sec">Jeux de la soirée</div>${gameTiles}
      <div class="sec">Classement · tous les jeux</div>${ranking}
      <div class="sec">Les ${m.games} parties</div><ul class="hrows dlist dgl">${glist}</ul>
      ${block('dash-players', 'Joueurs', `${m.rows.length} · un bloc par jeu joué`, `Une carte par joueur, dans l'ordre du classement, avec un bloc par jeu joué ce soir (rien pour les autres). <b>${esc(label('form'))}</b> : ${esc(defOf('form'))} <b>${esc(label('habit'))}</b> : ${esc(defOf('habit'))} ${esc(label('average'))} : ${esc(defOf('average'))} ${esc(label('tripleRate'))} : ${esc(defOf('tripleRate'))} ${esc(label('checkoutRate'))} : ${esc(defOf('checkoutRate'))} Les autres chiffres sont dans « Tous les chiffres » de chaque carte ; les défis, badges et verres ont leur bloc plus bas.`, pcards)}
      ${block('dash-hl', 'Faits marquants', hlSum, `Le meilleur et le pire de la soirée. ${esc(label('worstVisit'))} : ${esc(defOf('worstVisit'))} ${esc(label('bestAverage'))} : la meilleure moyenne d'une partie terminée de la soirée. ${esc(label('ones'))} : ${esc(defOf('ones'))} ${esc(label('misses'))} : ${esc(defOf('misses'))} Taux de triples : 30 fléchettes au moins. Touchez un joueur pour ouvrir ses stats ; le retour revient ici.`, `<ul class="hls">${cards}</ul>`)}
      ${block('dash-loosers', 'Palmarès des loosers', `${plural(lo.total, 'moquerie', 'moqueries')}`, 'Le grand looser est le joueur qui a le plus de moqueries, toutes sortes confondues ; en dessous, une carte par catégorie avec le ou les plus touchés. Les moqueries sont celles du jeu : moto dans le fossé (volée sous 20 d\'Angélina), roi des uns, bust, série de volées sous 20, volée à zéro, volée sous 20.', loBody)}
      ${block('dash-totals', 'Chiffres de la soirée', `${m.totals.darts} ${label('darts').toLowerCase()} · ${m.totals.tons} ${label('tons').toLowerCase()}`, 'Les totaux de tous les joueurs sur la soirée.', totals)}
      ${block('dash-defis', 'Défis de la soirée', m.totals.defis ? `${m.totals.defisOk} réussis sur ${m.totals.defis}` : 'aucun défi', 'Les défis tirés au sort pendant les parties de la soirée, dans l\'ordre (P2 : 2e partie de la soirée), avec leur résultat : étoile rouge pleine si réussi, grise et vide si raté. En haut, les réussis et les ratés de chacun. Touchez un défi pour ouvrir sa partie.', defisBody)}
      ${block('dash-badges', 'Badges de la soirée', `${won.length} gagné${won.length > 1 ? 's' : ''}`, 'Les badges gagnés pendant les parties de la soirée, joueur par joueur : un badge n\'est gagné qu\'une fois (le premier 180…), sauf les badges à rangs (bronze, argent, or), cumulés sur toutes les parties. Touchez un badge pour sa signification, et la partie et la volée où il a été gagné.', badgesBody)}
      ${block('dash-drinks', 'Verres', `${drinksText(m.tally)}${m.drinks ? ` · ${litersText(m.liters)}` : ''}`, 'Les verres de chacun sur toute la soirée : verres de 25 cl et pintes de 50 cl comptés à part, et le volume bu ; les verres pris entre deux parties (écran Soirée) comptent aussi. Un oubli ou une erreur dans une partie : ouvrez la partie (bloc Parties), section Verres, et corrigez avec − et +. Si les verres ont été resaisis dans chaque nouvelle partie (avant le mode soirée), le bouton ci-dessous ne garde que les verres nouveaux de chaque partie. Les tournées notées par l\'ancienne version peuvent être retirées d\'un appui, et remises.', `${tallyTiles}<div class="sec">Par joueur</div><ul class="dlist2">${drinkRows}</ul>${byHour}<p class="note"><a href="#/soiree">Ajouter ou retirer un verre : écran Verres</a>.</p>${tfix}${fix}`)}
      ${anyDrinks ? block('dash-levels', 'Au fil des verres', lvSum, `La forme de chacun selon le nombre de verres déjà bus quand il lance (0, 1, 2… ; une pinte compte pour 2 ; les verres pris entre deux parties comptent aussi). Barres : ${esc(label('average'))} par niveau, le niveau où il a le mieux joué en plein (9 fléchettes au moins par niveau, deux niveaux au moins) ; le Cricket est mesuré à part (marques par volée). Le verre de la forme est celui où le plus de joueurs sont au top. Touchez un joueur pour ses stats.`, lvBody) : ''}
      ${block('dash-summary', 'Résumé à partager', 'image pour la conversation des joueurs', 'Une image verticale (format téléphone) à envoyer dans la conversation des joueurs : le roi de la soirée, le classement tous jeux, quatre moments forts (moto dans le fossé, roi des uns, meilleure volée, roi du bust…) et les verres. Elle est enregistrée dans Téléchargements/Strela puis le menu de partage s\'ouvre.', `${st.summary ? `<div class="dsum"><img src="${st.summary}" alt="Résumé de la soirée"></div>` : ''}
      <div class="btns two"><button type="button" class="btn" data-act="dash-summary-see" data-arg="${esc(sid)}"${st.busy ? ' disabled' : ''}>${ico('image')} ${st.summary ? 'MASQUER' : 'APERÇU'}</button>
        <button type="button" class="btn primary" data-act="dash-summary" data-arg="${esc(sid)}"${st.busy ? ' disabled' : ''}>${ico('download')} PARTAGER</button></div>`)}
      ${block('dash-report', 'Rapport à imprimer', '4 feuilles A4 · image ou PDF', '1 · le bilan : podium, la soirée en chiffres, classement tous jeux, trophées · 2 · par jeu : un tableau par jeu joué (X01, Cricket, Killer, exercices), les verres, les défis · 3 · les moments : la soirée partie par partie (moqueries, 100+, belles volées, défis, verres) et le palmarès des loosers · 4 · qui bat qui (Cricket compris), chiffres comparés, cibles. IMAGE : les 4 feuilles l\'une sous l\'autre ; PDF : 4 pages A4, enregistrées dans Téléchargements/Strela puis le menu de partage s\'ouvre (Imprimer, Drive, mail…).', `${st.preview ? `<div class="dpages">${st.preview.map((u, k) => `<img src="${u}" alt="Feuille ${k + 1}">`).join('')}</div>`
        : `<button type="button" class="btn" data-act="dash-preview" data-arg="${esc(sid)}"${st.busy ? ' disabled' : ''}>${ico('image')} VOIR LES 4 FEUILLES</button>`}
      <div class="btns two">${btn('png', 'IMAGE')}${btn('pdf', 'PDF')}</div>`)}
      ${st.busy || st.msg ? `<p class="note" role="status">${st.busy ? 'Préparation…' : esc(st.msg)}</p>` : ''}
    </div></div>`;
}

// ------------------------------------------------------------------ rapport à imprimer (4 feuilles, soireereport.js)
/** Ce qu'il faut au rapport pour dessiner un joueur : pseudo, initiales, couleur, pictogramme ou photo chargés. */
async function faces(ids) {
  const out = {};
  await Promise.all(ids.map(async id => {
    const p = playerById(id) || { name: id };
    const av = p.avatar || {};
    const color = av.kind === 'deleted' ? AVATAR_COLORS[7] : AVATAR_COLORS[colorIndex(av.color)];
    const photo = av.kind === 'photo' && av.photo ? av.photo : null;
    const svg = !photo && av.kind === 'icon' && ICONS[av.icon]
      ? iconSvg(av.icon).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" color="${AVATAR_INK}" style="color:${AVATAR_INK}" `) : null;
    const img = await faceImage(photo || svg, !!photo);
    out[id] = { name: p.name || '?', initials: initials(p.name), color, img, photo: !!(img && photo) };
  }));
  return id => out[id] || { name: '?', initials: '?', color: AVATAR_COLORS[7], img: null };
}

export async function reportPages(sid) {
  const { m, moments } = modelWithMoments(sid);
  if (!m.games) return null;
  await sheetFonts();
  const who = await faces(m.rows.map(r => r.id));
  return { m, pages: drawSoireeReport(m, who, undefined, { moments }) };
}

/** 0.35.0 : le modèle de la soirée et ses moments (recalculés depuis les fléchettes ; réplique citée : la première de la liste). */
function modelWithMoments(sid) {
  const { games, ck, party, drinks, m } = modelOf(sid);
  const name = id => playerById(id).name;
  const moments = soireeMoments([...games, ...ck, ...party], m, { name, drinks, quote: (kind, n, v) => SPEECH.flop(kind, n, v, 0) });
  return { m, moments };
}

const dataUrlBytes = url => { const b = atob(url.slice(url.indexOf(',') + 1)); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

async function exportDash(kind, sid) {
  status.set(sid, { ...(status.get(sid) || {}), busy: true, msg: '' }); refresh();
  let msg;
  try {
    const r = await reportPages(sid);
    if (!r) return;
    const d = new Date(r.m.start);
    const base = reportFileBase(r.m.start);
    let f;
    if (kind === 'png') {
      // Une image : les feuilles l'une sous l'autre, séparées d'un filet.
      const gap = 24, all = document.createElement('canvas');
      all.width = PAGE_W; all.height = PAGE_H * r.pages.length + gap * (r.pages.length - 1);
      const x = all.getContext('2d'); x.fillStyle = '#B8BBBE'; x.fillRect(0, 0, all.width, all.height);
      r.pages.forEach((c, k) => x.drawImage(c, 0, k * (PAGE_H + gap)));
      f = { name: `${base}.png`, mime: 'image/png', bytes: dataUrlBytes(all.toDataURL('image/png')) };
    } else {
      f = { name: `${base}.pdf`, mime: 'application/pdf',
        bytes: pdfFromJpegs(r.pages.map(c => ({ jpeg: dataUrlBytes(c.toDataURL('image/jpeg', 0.9)), w: c.width, h: c.height })), { title: 'Soirée Strela' }) };
    }
    msg = await deliverFile(f);
    if (msg === null) { status.set(sid, { ...(status.get(sid) || {}), busy: false, msg: '' }); refresh(); return; }
  } catch (e) {
    msg = `Export impossible : ${(e && e.message) || e}.`;
  }
  status.set(sid, { ...(status.get(sid) || {}), busy: false, msg }); refresh();
}

export async function summaryCanvas(sid) {
  const { m, moments } = modelWithMoments(sid);
  if (!m.games) return null;
  await sheetFonts();
  const who = await faces(m.rows.map(r => r.id));
  return { m, c: drawSoireeSummary(m, who, { moments }) };
}

async function summaryDash(sid, share) {
  const cur = status.get(sid) || {};
  if (!share && cur.summary) { status.set(sid, { ...cur, summary: null }); refresh(); return; }
  status.set(sid, { ...cur, busy: true, msg: '' }); refresh();
  let patch;
  try {
    const r = await summaryCanvas(sid);
    if (!r) return;
    if (share) {
      const msg = await deliverFile({ name: summaryFileName(r.m.start), mime: 'image/png', bytes: dataUrlBytes(r.c.toDataURL('image/png')) });
      patch = { busy: false, msg: msg || '' };
    } else {
      const t = document.createElement('canvas'); t.width = 540; t.height = 960;
      t.getContext('2d').drawImage(r.c, 0, 0, t.width, t.height);
      patch = { busy: false, summary: t.toDataURL('image/jpeg', 0.85) };
    }
  } catch (e) {
    patch = { busy: false, msg: `Résumé impossible : ${(e && e.message) || e}.` };
  }
  status.set(sid, { ...(status.get(sid) || {}), ...patch }); refresh();
}

/** Aperçu des 4 feuilles à l'écran (images réduites). */
async function previewDash(sid) {
  status.set(sid, { ...(status.get(sid) || {}), busy: true }); refresh();
  try {
    const r = await reportPages(sid);
    const small = r ? r.pages.map(c => {
      const t = document.createElement('canvas'); t.width = 620; t.height = Math.round(620 * PAGE_H / PAGE_W);
      t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
      return t.toDataURL('image/jpeg', 0.85);
    }) : [];
    status.set(sid, { ...(status.get(sid) || {}), busy: false, preview: small });
  } catch (e) {
    status.set(sid, { ...(status.get(sid) || {}), busy: false, msg: `Aperçu impossible : ${(e && e.message) || e}.` });
  }
  refresh();
}

export const actions = {
  'dash-export'(arg) { const [kind, sid] = String(arg).split('|'); exportDash(kind, sid); },
  'dash-preview'(sid) { previewDash(String(sid)); },
  'dash-summary'(sid) { summaryDash(String(sid), true); },
  'dash-summary-see'(sid) { summaryDash(String(sid), false); },
  'dash-fix-ask'(sid) { status.set(sid, { ...(status.get(sid) || {}), fixAsk: true }); refresh(); },
  'dash-fix-no'(sid) { status.set(sid, { ...(status.get(sid) || {}), fixAsk: false }); refresh(); },
  'dash-fix'(sid) { applyCumulativeFix(sid); status.set(sid, { ...(status.get(sid) || {}), fixAsk: false, preview: null }); refresh(); },
  'dash-tour-ask'(sid) { status.set(sid, { ...(status.get(sid) || {}), tourAsk: true }); refresh(); },
  'dash-tour-no'(sid) { status.set(sid, { ...(status.get(sid) || {}), tourAsk: false }); refresh(); },
  'dash-tour'(sid) { applyTourneeFix(sid); status.set(sid, { ...(status.get(sid) || {}), tourAsk: false, preview: null }); refresh(); },
  'dash-tour-undo'(sid) { undoTourneeFix(sid); status.set(sid, { ...(status.get(sid) || {}), preview: null }); refresh(); },
  'dash-unfix'(sid) { undoCumulativeFix(sid); status.set(sid, { ...(status.get(sid) || {}), preview: null }); refresh(); },
};
