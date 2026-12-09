// Strela — écran d'entrée des Stats (refonte des stats, lot C1a, maquette 01) : #/stats.
// Deux grandes entrées, PARTIES (X01 et Cricket) et ENTRAÎNEMENT, avec le dernier événement du profil principal en
// quelques mots. Les chiffres viennent des parties et séances du profil principal (séances mises de côté exclues).
//   #/stats                 l'entrée
//   #/stats/parties         Stats › Parties › joueur (lot C1b, statsparties.js)
//   #/stats/parties/<id>    lien vers un joueur : le choisit, puis ouvre #/stats/parties
//   #/stats/entrainement    Stats › Entraînement (lot D1, statsentrainement.js) : entrée, /exercices, /parties (Parties solo, D2)
//   #/stats/entrainement/<id>  lien vers un joueur : le choisit, puis ouvre #/stats/entrainement
//   #/stats/comparer[/<a>/<b>]  Stats › Comparer (0.31.0, compare.js) : deux joueurs critère par critère
//   #/stats/essai           banc d'essai du socle : filtres, feuille, sélecteur de joueur, bloc replié (sommaire et tests)
//   #/stats/<joueur>        ancien lien : renvoyé vers #/stats/parties, ce joueur choisi (redirects.js)
import { store, allGames, allCkGames, allTrainings, profilePlayer, appModes } from '../store.js';
import { esc, ico, topBar, plural } from '../dom.js';
import { go, statsBack } from '../nav.js';
import { stateOf } from '../../engine/index.js';
import { countedTrainings } from '../../engine/training.js';
import { sessionTitle } from './training.js';
import { statsPartiesScreen } from './statsparties.js';
import { statsEntrainementRoute } from './statsentrainement.js';
import { compareRoute, lastComparison } from './compare.js';
import { groupSessions } from '../../engine/statsparties.js';
import { cricketSoireeMap } from '../../engine/soiree.js';
import { sessionBannerHtml } from '../session-banner.js';
import { statsFilterBar, filtersSheet, playerPicker, playerSheet, detailFold, pickedPlayer, setPickedPlayer } from '../statsui.js';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const day0 = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** « Aujourd'hui », « Hier », « Lun. 7 déc. ». */
export function dayWord(ms, now = Date.now()) {
  const diff = Math.round((day0(now) - day0(ms)) / 86400000);
  if (diff === 0) return 'Aujourd\'hui';
  if (diff === 1) return 'Hier';
  const d = new Date(ms);
  const w = DAYS[d.getDay()];
  return `${w[0].toUpperCase()}${w.slice(1)} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Texte de la dernière séance de parties (une soirée, ou les parties d'un même jour décalé de 6 h : le regroupement de Stats › Parties) : « Hier · 4 parties de 301 » et « 3 victoires pour toi ». */
export function partiesSummary(pid, games, ckGames, now = Date.now()) {
  const d = groupSessions([...games, ...ckGames], pid, cricketSoireeMap(store.games, store.ckGames))[0];
  if (!d) return null;
  const kinds = [...new Set(d.games.map(g => (g.config.game === 'cricket' ? 'Cricket' : String(g.config.startScore))))];
  const n = d.games.length;
  const what = kinds.length === 1 ? `${plural(n, 'partie', 'parties')} de ${kinds[0]}` : `${plural(n, 'partie', 'parties')} · ${kinds.join(', ')}`;
  let finished = 0, won = 0;
  for (const g of d.games) {
    let st = null;
    try { st = stateOf(g.config, g.darts); } catch (e) { st = null; }
    if (!st || st.status !== 'finished' || g.abandoned) continue;
    finished += 1;
    if (st.winner !== null && st.winner !== undefined && g.config.players[st.winner] === pid) won += 1; // `winner` est le rang du joueur
  }
  const score = !finished ? 'aucune partie terminée' : `${plural(won, 'victoire', 'victoires')} pour toi`;
  return { line: `${dayWord(d.at, now)} · ${what}`, sub: score, at: d.at };
}
/** Texte d'une journée de séances : « Hier · Triple 20 et Tour de l'horloge » et « 3 exercices · 22 min ». */
export function trainingSummary(pid, trainings, now = Date.now()) {
  const mine = countedTrainings(trainings).filter(r => r.player === pid && r.darts && r.darts.length);
  if (!mine.length) return null;
  const at = Math.max(...mine.map(r => r.startedAt));
  const dayList = mine.filter(r => day0(r.startedAt) === day0(at)).sort((a, b) => a.startedAt - b.startedAt);
  const names = [...new Set(dayList.map(r => { try { return sessionTitle(r); } catch (e) { return 'Séance'; } }))];
  const shown = names.length <= 2 ? names.join(' et ') : `${names.slice(0, 2).join(', ')} et ${names.length - 2} autre${names.length - 2 > 1 ? 's' : ''}`;
  const mins = Math.round(dayList.reduce((a, r) => a + (r.endedAt > r.startedAt ? r.endedAt - r.startedAt : 0), 0) / 60000);
  return { line: `${dayWord(at, now)} · ${shown}`, sub: `${plural(dayList.length, 'séance', 'séances')}${mins ? ` · ${mins} min` : ''}`, at };
}

// ------------------------------------------------------------------ écran d'entrée
function entry(kind, href, icon, title, sub, sum, emptyText, foot = 'Dernier événement') {
  return `<a class="sx-entry ${kind}" href="${href}" data-entry="${kind}">${ico(icon)}<div><b>${title}</b><span class="n">${sub}</span></div>${ico('chev')}
    <div class="last"><small>${foot}</small>${sum ? `${esc(sum.line)}${sum.sub ? `<br><span class="dim">${esc(sum.sub)}</span>` : ''}` : `<span class="dim">${emptyText}</span>`}</div></a>`;
}

/** #/stats : Parties, Entraînement, Comparer (dans cet ordre, une couleur chacune, 0.33.0). Un mode éteint : sa carte disparaît, Comparer reste. */
export function statsEntryScreen() {
  const me = profilePlayer();
  const m = appModes();
  const p = me ? partiesSummary(me.id, allGames(), allCkGames()) : null;
  const t = me ? trainingSummary(me.id, allTrainings()) : null;
  const both = m.soiree || !m.train;
  const cmp = lastComparison();
  const cards = [
    both ? entry('soiree', '#/stats/parties', 'target', 'Parties', 'X01 et Cricket', p, 'Aucune partie pour l\'instant') : '',
    m.train ? entry('train', '#/stats/entrainement', 'sniper', 'Entraînement', 'Exercices, cibles', t, 'Aucune séance pour l\'instant') : '',
    entry('compare', '#/stats/comparer', 'compare', 'Comparer', 'Deux joueurs, chiffre par chiffre', cmp ? { line: `${cmp.a.name} ⇄ ${cmp.b.name}`, sub: '' } : null, 'Pas encore de comparaison', 'Dernière comparaison'),
  ].join('');
  return `<div class="screen sx-entries">${topBar('Stats', statsBack())}<div class="pad sx-cards">${sessionBannerHtml(Date.now(), { count: false })}${cards}</div></div>`;
}

// ------------------------------------------------------------------ banc d'essai du socle
function sandboxScreen() {
  const p = pickedPlayer();
  const body = `<p class="note">Résumé d'exemple : ${p ? esc(p.name) : 'aucun joueur'}.</p>`;
  return `<div class="screen sx-sandbox">${topBar('Stats', statsBack(), playerPicker())}
    <div class="pad">${statsFilterBar()}
      ${detailFold('essai-score', 'Score', '9 prem. 31,2 · 100+ ×6', body)}
      ${detailFold('essai-finition', 'Finition', 'meilleure 80 · plus courte 15 fl.', body)}
    </div>${filtersSheet()}${playerSheet()}</div>`;
}

/** Route #/stats[/…] : entrée, redirections vers l'existant, banc d'essai, ou ancien lien vers un joueur. */
export function statsRoute(arg) {
  if (!arg) return statsEntryScreen();
  if (arg === 'parties') return statsPartiesScreen(); // lot C1b
  if (arg.startsWith('parties/')) { setPickedPlayer(decodeURIComponent(arg.slice(8))); go('#/stats/parties', { replace: true }); return ''; } // lien vers un joueur
  if (arg === 'entrainement' || arg.startsWith('entrainement/')) {
    const sub = arg.slice(13);
    const html = statsEntrainementRoute(sub);
    if (html !== null) return html;
    setPickedPlayer(decodeURIComponent(sub)); go('#/stats/entrainement', { replace: true }); return ''; // lien vers un joueur
  }
  if (arg === 'comparer' || arg.startsWith('comparer/')) return compareRoute(arg.slice(9)); // 0.31.0
  if (arg === 'essai') return sandboxScreen();
  go('#/stats', { replace: true }); // adresse inconnue (les anciens #/stats/<joueur> sont renvoyés avant, par redirects.js)
  return '';
}
