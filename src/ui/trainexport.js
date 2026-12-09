// Strela — exports de l'entraînement (lot 8 du 23/11, 8.2 et 8.3 ; déplacés dans Stats › Entraînement › Exercices au lot D3, 0.29.0).
// Deux boutons aux noms bien différents : FEUILLE À PARTAGER (feuille KPI en image ou PDF : trainreport.js) et EXPORT POUR UNE IA
// (fichier texte avec un prompt de coaching : engine/aiexport.js). Les deux suivent les filtres de l'écran (période, exercice, jeu de
// fléchettes, départ pour les parties de soirée) et contiennent ce qu'ils contenaient avant : séances d'exercice et parties solo du joueur
// choisi, précision, groupement, tendances, badges, carte de chaleur, et, avec la source PARTIES ou LES DEUX, ses parties X01 de soirée
// (section « Soirée : parties X01 » du fichier, fléchettes de la carte de chaleur). Source SOLO = exercices et parties solo, comme avant.
// Le bloc replié « Exporter » est dessiné par Exercices et par Parties solo (`exportBlock(c, 'exercices' | 'solo')`, c = contexte de l'écran) ;
// les actions `tx-…` reprennent le contexte du dernier dessin.
import { anySetById, allGames } from './store.js';
import { esc, ico, plural } from './dom.js';
import { refresh } from './nav.js';
import { infoBtn, infoBox } from './info.js';
import { detailFold } from './statsui.js';
import { EXERCISES, ALL_EXERCISES, sessionValue, isGameSession, setsUsed, levelOf, LEVELS, goalOf, trainingDartLabel, heatCounts } from '../engine/training.js';
import { exerciseSessions, soloSessions, analysisOf, setPart, dartsOfSet, distOf, dayGroups, exportGames, gameDartsOf, partiesExport } from '../engine/statsentrainement.js';
import { periodText } from '../engine/statsfilter.js';
import { label } from '../engine/glossary.js';
import { trend } from '../engine/trends.js';
import { dartSetSummary } from '../engine/dartsets.js';
import { TRAIN_BADGES, TIER_NAMES } from '../engine/trainbadges.js';
import { buildAiExport, aiFileName } from '../engine/aiexport.js';
import { honoursOf } from './trainhonours.js';
import { drawTrainReport, trainReportBase } from './trainreport.js';
import { heatScale } from './heat.js';
import { HEAT_LABELS } from './theme.js';
import { fmtValue, goalText } from './screens/training.js';
import { deliverFile } from './screens/printsheet.js';
import { pdfFromJpegs, sheetFonts } from './sheet.js';

const dec1 = v => (v === null || v === undefined || Number.isNaN(v) ? '—' : (Math.round(v * 10) / 10).toFixed(1).replace('.', ','));
const pctOf = v => (v === null || v === undefined ? '—' : `${Math.round(v * 100)} %`);
const cm = mm => (mm === null || mm === undefined ? '—' : `${dec1(mm / 10)} cm`);

const ex = { open: null, busy: false, msg: '', c: null, mode: 'exercices', src: 'solo' };
/** Sommaire de maquette et tests : état préparé (src : 'solo', 'parties' ou 'deux'). */
export function presetExports(state = {}) { Object.assign(ex, { open: null, busy: false, msg: '', src: 'solo' }, state); }

/** Séances des filtres de l'écran : exercices, plus les parties solo quand aucun exercice n'est choisi (comme l'ancien écran). */
function sessionsOf(c) {
  const list = exerciseSessions(c.all, c.pid, c.f);
  if (c.f.exercise === 'tous') list.push(...soloSessions(c.all, c.pid, c.f));
  return list.sort((a, b) => a.startedAt - b.startedAt);
}
/** Parties X01 de soirée du joueur sur les filtres de l'écran (période, départ ; aucune avec un jeu ou un exercice choisi). */
const gamesOf = c => exportGames(allGames(), c.pid, c.f);
/** Source effectivement exportée : SOLO sans partie de soirée à ajouter. */
const srcOf = (c, src = ex.src) => (src !== 'solo' && gamesOf(c).length ? src : 'solo');
const SRC_LABEL = { solo: 'entraînement', parties: 'parties de soirée', deux: 'entraînement et soirée' };

/** Tendances par exercice et au global : moyenne et flèche sur les dix dernières séances (il en faut quatre pour une flèche). */
function trendRows(sessions, setId) {
  const aimed = sessions.filter(r => !isGameSession(r));
  const one = (name, key, list) => {
    const parts = list.map(r => setPart(r, setId));
    return { name, key, n: list.length, prec: trend(parts.map(x => x.dist), -1), spread: trend(parts.map(x => (x.points >= 3 ? x.spread : null)), -1) };
  };
  const rows = [one('Toutes', '', aimed)];
  for (const k of ALL_EXERCISES) {
    const list = aimed.filter(r => r.exercise === k);
    if (list.length) rows.push(one(EXERCISES[k].name, k, list));
  }
  return aimed.length ? rows : [];
}

/** Données des deux exports, sur les filtres de l'écran (`c` : contexte de Stats › Entraînement › Exercices). */
export function exportData(c, wanted = ex.src) {
  const pid = c.pid, setId = c.setId;
  const src = srcOf(c, wanted);
  const sessions = src === 'parties' ? [] : sessionsOf(c);
  const games = src === 'solo' ? [] : gamesOf(c);
  const aimed = sessions.filter(r => !isGameSession(r));
  const parts = aimed.map(r => setPart(r, setId));
  const hits = parts.reduce((n, a) => n + a.hits, 0), tN = parts.reduce((n, a) => n + a.darts, 0);
  const spreads = parts.filter(a => a.points >= 3 && a.spread !== null).map(a => a.spread);
  const spread = spreads.length ? spreads.reduce((a, b) => a + b, 0) / spreads.length : null;
  const lv = levelOf(c.all, pid).level;
  const h = honoursOf(pid);
  const free = [...sessions.filter(isGameSession).flatMap(r => dartsOfSet(r, setId)), ...games.flatMap(g => gameDartsOf(g, pid))];
  const approx = parts.reduce((n, x) => n + (x.approx || 0), 0), noPos = parts.reduce((n, x) => n + (x.offNoPos || 0), 0);
  const entryOf = r => { const withPos = r.darts.filter(d => Array.isArray(d.pos)).length; return withPos === r.darts.length ? 'cible' : withPos ? 'mixte' : 'pavé'; };
  const setsIds = [...new Set(sessions.flatMap(r => setsUsed(r)))].filter(Boolean);
  const days = dayGroups(aimed).length; // « Séances » = les journées d'exercices, comme la tuile de l'écran (glossaire)
  const precCurve = aimed.map(r => ({ at: r.startedAt, v: setPart(r, setId).dist })).filter(x => x.v !== null && x.v !== undefined);
  return {
    now: Date.now(), player: c.p.name, level: LEVELS[lv], period: c.f.period === 'tout' ? 'toute la période' : periodText(c.f.period), source: src === 'solo' ? 'entrainements' : src,
    sourceLabel: SRC_LABEL[src],
    sets: setsIds.map(id => anySetById(id)).filter(Boolean).map(x => ({ name: x.name, summary: dartSetSummary(x) })),
    summary: { sessions: days, records: sessions.length, darts: sessions.reduce((n, r) => n + dartsOfSet(r, setId).length, 0), dist: distOf(parts), spread, rate: tN ? hits / tN : null, approx, noPos },
    trends: trendRows(sessions, setId),
    exercises: ALL_EXERCISES.map(k => { const list = sessions.filter(r => r.exercise === k); if (!list.length) return null; const vals = list.map(r => sessionValue(r, analysisOf(r))).filter(Boolean); const best = vals.length ? vals.reduce((m, v) => ((v.dir > 0 ? v.v > m.v : v.v < m.v) ? v : m)) : null; return { name: EXERCISES[k].name, n: list.length, last: fmtValue(vals[vals.length - 1]), best: fmtValue(best), goal: goalOf(k, lv) ? goalText(k, lv) : '' }; }).filter(Boolean),
    sessions: sessions.map(r => { const a = analysisOf(r), x = setPart(r, setId, a), bias = a.messages.find(m => m.kind === 'bias'); const sv = sessionValue(r, a);
      return { at: r.startedAt, title: (EXERCISES[r.exercise] || EXERCISES.libre).name, sets: setsUsed(r).map(id => (id ? (anySetById(id) || { name: 'Jeu inconnu' }).name : 'sans jeu noté')).join(' puis '), darts: r.darts.length,
        result: sv ? `${fmtValue(sv)} (${sv.label.toLowerCase()})` : '—', dist: x.dist, spread: x.points >= 3 ? x.spread : null, rate: x.rate, bias: bias ? bias.text.replace(/^Tes fléchettes partent /, '').replace(/\.$/, '') : '', entry: entryOf(r), notes: r.note || '',
        dartsText: r.darts.map(trainingDartLabel).join(' ') }; }),
    games: partiesExport(games, pid),
    badges: h.badges.map(x => ({ name: TRAIN_BADGES[x.key].name, tier: x.tier, tierName: TIER_NAMES[x.tier], value: x.value === null ? '—' : String(Math.round(x.value * 100) / 100) })),
    kpis: [{ label: label('precision'), value: cm(distOf(parts)) }, { label: label('spread'), value: cm(spread) }, { label: label('hitRate'), value: pctOf(tN ? hits / tN : null) }, { label: label('sessions'), value: String(days) }, { label: label('darts'), value: String(sessions.reduce((n, r) => n + r.darts.length, 0)) }],
    curve: precCurve,
    heatFree: free,
    approx: approx || noPos ? `≈ ${approx} fléchette(s) au pavé placée(s) au centre de leur case ; ${noPos} hors cible sans position.` : '',
  };
}

const bytesOf = url => { const s = atob(url.slice(url.indexOf(',') + 1)); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function exportSheet(c, kind) {
  const d = exportData(c);
  const hc = heatCounts(d.heatFree);
  let max = 0;
  for (let s2 = 1; s2 <= 20; s2++) for (const [k, r] of [[`${s2}`, 'i'], [`${s2}`, 'o'], [`T${s2}`, ''], [`D${s2}`, '']]) max = Math.max(max, hc.get(k, r));
  max = Math.max(max, hc.get('25'), hc.get('50'));
  const scale = heatScale();
  await sheetFonts();
  const pages = drawTrainReport({ ...d, heat: (k, r) => { const n = hc.get(k, r); return max && n ? Math.pow(n / max, 0.6) : 0; }, heatTotal: hc.total - hc.off, scale,
    heatLegend: `Échelle : ${HEAT_LABELS[scale].toLowerCase()} ; gris tramé : jamais touché.`, badges: d.badges, trends: d.trends });
  const base = trainReportBase(d.now);
  const f = kind === 'pdf'
    ? { name: `${base}.pdf`, mime: 'application/pdf', bytes: pdfFromJpegs(pages.map(p => ({ jpeg: bytesOf(p.toDataURL('image/jpeg', 0.9)), w: p.width, h: p.height })), { title: 'Entraînement Strela' }) }
    : { name: `${base}.png`, mime: 'image/png', bytes: bytesOf(pages[0].toDataURL('image/png')) };
  return deliverFile(f);
}

/**
 * Bloc replié « Exporter » (`c` : contexte de l'écran ; `mode` : 'exercices' ou 'solo', pour la clé du bloc). Vide quand il n'y a rien à exporter
 * avec les filtres de l'écran (ni séance, ni partie solo, ni partie de soirée).
 */
export function exportBlock(c, mode = 'exercices') {
  ex.c = c; ex.mode = mode;
  const games = gamesOf(c);
  if (!sessionsOf(c).length && !games.length) return '';
  const src = srcOf(c);
  const sw = games.length
    ? `<div class="seg sxs-src" role="group" aria-label="Données exportées">${[['solo', 'SOLO'], ['parties', 'PARTIES'], ['deux', 'LES DEUX']].map(([k, l]) => `<button type="button" data-act="tx-src" data-arg="${k}" aria-pressed="${src === k}">${l}</button>`).join('')}</div>
      <p class="note">${plural(games.length, 'partie X01 de soirée', 'parties X01 de soirée')} sur la période. <b>Solo</b> : exercices et parties solo ; <b>Parties</b> : tes parties de soirée seules ; <b>Les deux</b> : les deux ensemble (carte de chaleur comprise).</p>` : '';
  const panel = ex.open === 'sheet'
    ? `<div class="btns two"><button type="button" class="btn" data-act="tx-sheet" data-arg="png" ${ex.busy ? 'disabled' : ''}>${ico('image')} IMAGE</button><button type="button" class="btn" data-act="tx-sheet" data-arg="pdf" ${ex.busy ? 'disabled' : ''}>${ico('download')} PDF</button></div>`
    : ex.open === 'ai'
      ? `<p class="note">Un fichier texte : en tête, la consigne pour l'IA (coach de fléchettes), puis tes chiffres sur la période choisie. Partage-le ou colle-le dans ChatGPT, Claude, Gemini…</p>
        <div class="btns two"><button type="button" class="btn" data-act="tx-ai" data-arg="share" ${ex.busy ? 'disabled' : ''}>${ico('download')} PARTAGER LE FICHIER</button><button type="button" class="btn ghost" data-act="tx-ai" data-arg="copy" ${ex.busy ? 'disabled' : ''}>COPIER LE TEXTE</button></div>` : '';
  const body = `${infoBtn('tx-export')}${infoBox('tx-export', '<b>Feuille à partager</b> : une page A4 (image ou PDF) avec la précision, le groupement, la courbe, les tendances, les badges et la carte de chaleur. <b>Export pour une IA</b> : un fichier texte à donner à une IA pour qu\'elle t\'analyse et te propose un plan d\'entraînement. Les deux suivent les filtres de l\'écran (période, exercice, jeu de fléchettes) et, avec la source PARTIES ou LES DEUX, ajoutent tes parties X01 de soirée. « Séances » compte les journées d\'exercices, comme l\'écran.')}
    ${sw}
    <div class="btns two xbtns"><button type="button" class="btn" data-act="tx-export" data-arg="sheet" aria-pressed="${ex.open === 'sheet'}">${ico('image')} FEUILLE À PARTAGER</button><button type="button" class="btn" data-act="tx-export" data-arg="ai" aria-pressed="${ex.open === 'ai'}">${ico('data')} EXPORT POUR UNE IA</button></div>
    ${panel}${ex.msg ? `<p class="note" role="status">${esc(ex.msg)}</p>` : ''}`;
  return detailFold(mode === 'solo' ? 'ss-export' : 'se-export', 'Exporter', 'feuille à partager · export pour une IA', body);
}

export const actions = {
  'tx-src'(k) { ex.src = ['solo', 'parties', 'deux'].includes(k) ? k : 'solo'; ex.msg = ''; refresh(); },
  'tx-export'(k) { ex.open = ex.open === k ? null : k; ex.msg = ''; refresh(); },
  async 'tx-sheet'(kind) {
    if (!ex.c) return;
    ex.busy = true; ex.msg = ''; refresh();
    try { const m = await exportSheet(ex.c, kind === 'pdf' ? 'pdf' : 'png'); ex.msg = m || ''; } catch (e) { ex.msg = `Export impossible : ${(e && e.message) || e}.`; }
    ex.busy = false; refresh();
  },
  async 'tx-ai'(how) {
    if (!ex.c) return;
    const d = exportData(ex.c);
    const text = buildAiExport({ ...d, player: { name: d.player, level: d.level } });
    ex.busy = true; ex.msg = ''; refresh();
    try {
      if (how === 'copy') { await navigator.clipboard.writeText(text); ex.msg = 'Texte copié : colle-le dans une IA.'; }
      else { const m = await deliverFile({ name: aiFileName(Date.now()), mime: 'text/plain', bytes: new TextEncoder().encode(text) }); ex.msg = m ? m.replace(/^Image enregistrée/, 'Fichier enregistré').replace(/^Image partagée/, 'Fichier partagé').replace(/^Image/, 'Fichier') : ''; }
    } catch (e) { ex.msg = `Export impossible : ${(e && e.message) || e}.`; }
    ex.busy = false; refresh();
  },
};
