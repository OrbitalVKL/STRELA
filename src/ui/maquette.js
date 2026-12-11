// Strela — données fictives du sommaire de maquette (?maquette) et des tests : chargé seulement dans ce cas
// (import dynamique dans app.js). Tout reste en mémoire : la vraie base du téléphone n'est jamais ouverte.
import { store } from './store.js';
import { pres } from './presence.js';
import { MOCK_PLAYERS, EXTRA_PLAYERS, mockGames, mockSeason, mockCricket, mockTrainings } from './mock.js';
import { SEED_SETS, armoryRecord } from '../engine/dartsets.js';
import { migrateSoirees } from '../engine/soireedrinks.js';
import { presetVoice } from './voiceinput.js';
import { presetAutoscore } from './autoscore.js';
import { presetOnline } from './online.js';

const clone = o => JSON.parse(JSON.stringify(o));

// Photo d'exemple (avatar photo du sommaire, écran de recadrage) : un paysage dessiné, en SVG, 640 × 480.
const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(70,110,160)"/><stop offset="1" stop-color="rgb(225,170,120)"/></linearGradient></defs>
<rect width="640" height="480" fill="url(#c)"/><circle cx="430" cy="170" r="62" fill="rgb(250,225,150)"/>
<path d="M0 360L140 210L250 330L360 180L520 350L640 260V480H0Z" fill="rgb(60,80,70)"/>
<path d="M0 420L180 330L330 400L470 320L640 410V480H0Z" fill="rgb(35,45,40)"/>
<rect x="286" y="232" width="68" height="68" fill="none" stroke="rgb(255,255,255)" stroke-width="6"/></svg>`;
export const SAMPLE_PHOTO = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SAMPLE_SVG)}`;
export const SAMPLE_SIZE = Object.freeze({ w: 640, h: 480 });

/** Données fictives remises à neuf : 5 joueurs (+1 archivé), 15 parties, aucune partie en cours. */
export function resetMock() {
  const players = MOCK_PLAYERS.map(clone);
  store.players = players;
  store.games = mockGames(players);
  store.current = null;
  store.ckGames = mockCricket(players); // lot 10
  store.ck = null;
  store.ptGames = []; // 0.34.0
  store.pt = null;
  store.draft = null;
  store.setupDraft = null;
  store.soiree = null; // lot 7.6
  store.soirees = {}; // 0.35.0 : registre des verres
  store.soireeDraft = null;
  store.crop = null;
  // Lot 8 : entraînement (séances de Guillaume, ses deux jeux de fléchettes)
  store.trainings = mockTrainings();
  store.tr = null;
  // Couleurs (0.13.0) : la torpedo en noir et or, la fût droit en acier et rouge ; un troisième jeu archivé.
  store.dartSets = SEED_SETS.map(clone).map(x => ({ ...x, colors: x.id === 'ds-torpedo-22' ? { point: 'argent', barrel: 'noir', shaft: 'or', flight: 'noir' } : { point: 'argent', barrel: 'acier', shaft: 'noir', flight: 'rouge' } }));
  // Armurerie v2 (AR5) : quelques pièces de rechange fictives
  store.armory = armoryRecord({ parts: [
    { id: 'sp-1', kind: 'flight', qty: 4, createdAt: 1, data: { shape: 'standard', microns: 100, material: 'polyester', color: 'bleu' } },
    { id: 'sp-2', kind: 'flight', qty: 3, createdAt: 2, data: { shape: 'slim', microns: 150, material: 'polyester', color: 'noir' } },
    { id: 'sp-3', kind: 'shaft', qty: 6, createdAt: 3, data: { system: 'separe', size: 'c', len: 34, material: 'nylon', type: 'fixe', ring: 'bleu' } },
    { id: 'sp-4', kind: 'shaft', qty: 1, createdAt: 4, data: { system: 'separe', size: 'i', len: 41, material: 'carbone', type: 'rotative' } },
    { id: 'sp-5', kind: 'mono', qty: 2, createdAt: 5, data: { shaft: { system: 'monobloc', size: 'c', len: 30, material: 'poly', type: 'fixe', color: 'noir' }, flight: { shape: 'no6', microns: 150, material: 'moule' } } },
    { id: 'sp-6', kind: 'point', qty: 1, createdAt: 6, data: { type: 'acier', mount: 'fixe', profile: 'effilee', len: 28, dia: 2.4, texture: 'rainuree', grip: 'deux' } },
  ] });
  store.trSetup = null;
  store.trDraft = null;
  // Lot 4 : problème d'enregistrement simulé remis à zéro
  store.mockSessions = false; // 0.27.4 : bandeau « séance en cours » et avis de clôture automatique montrés
  store.autoNotices = [];
  store.mockIssue = false;
  store.mockApk = false; // true : APK « github » simulé ; 'play' : variante Google Play (lot 6)
  store.mockUpdate = null; // état de mise à jour simulé (lot 6)
  store.mockCloud = false; // lot 10 : compte en ligne fictif (scènes l10-…)
  for (const k of ['cloud', 'cloudAccount', 'presence']) delete store.settings[k];
  store.cloudSync = {};
  pres.map = {}; // lot 10 : présence fictive des scènes l10-…
  // Lot 8 du 23/11 : modes, mise en place, profil, mise à jour masquée, échelle de chaleur remis à leur défaut.
  for (const k of ['modes', 'setup', 'profile', 'updSnooze']) delete store.settings[k];
  store.settings.heatScale = 'clair';
  store.settings.padRing = false;
  store.settings.zonePad = 'rangees';
  store.settings.voiceInput = true; // lot 9.3
  store.settings.voiceKey = true; // 0.37.0 : la touche VOIX est masquée d'office dans l'appli ; les scènes la gardent
  store.settings.autoscore = { host: '', on: false }; // 0.37.0 : comptage automatique
  store.settings.autoscoreLog = [];
  presetAutoscore();
  store.settings.voiceAsked = false;
  presetVoice();
  presetOnline(); // lot 9.2
  Object.assign(store.db, { openCode: null, writeFail: null, error: null });
  // Derniers réglages : ceux de la partie la plus récente.
  const last = store.games[0];
  store.lastSetup = { players: [...last.config.players], startScore: last.config.startScore, outMode: last.config.outMode, legsToWin: last.config.legsToWin };
}

/** Joueurs d'appoint (8 joueurs, pseudo très long) ajoutés à la demande. */
export function ensureExtraPlayers(ids) {
  for (const p of EXTRA_PLAYERS) if (ids.includes(p.id) && !store.players.some(q => q.id === p.id)) store.players.push(clone(p));
}

/** Donne à un joueur fictif la photo d'exemple. */
export function givePhoto(id) {
  const p = store.players.find(q => q.id === id);
  if (p) p.avatar = { kind: 'photo', photo: SAMPLE_PHOTO, color: p.avatar.color };
}

/** 0.35.0 : le registre des verres des soirées fictives (comme la migration au chargement), à refaire quand les parties changent. */
export function rebuildMockSoirees() {
  store.soirees = migrateSoirees({}, { games: [...store.games, ...store.ckGames, ...store.ptGames], live: store.soiree }).registry;
}

/** Lot 7.8 (maquette de la refonte) : une saison de soirées (plusieurs parties le même soir), pour la courbe zoomable,
 *  le classement et la navigation dans l'historique. Remplace les parties fictives. */
export function seasonMock() {
  store.players = MOCK_PLAYERS.map(clone); // toujours les mêmes joueurs (une scène précédente a pu en ajouter)
  ensureExtraPlayers(['p11']);
  store.current = null;
  store.soiree = null;
  store.games = mockSeason(store.players.filter(p => !p.archived));
  rebuildMockSoirees();
}

/**
 * 0.36.0 (sommaire) : verres à plusieurs niveaux dans le registre de la soirée `sid`, pour voir « Au fil des verres » : les 4 premiers joueurs
 * des parties de la soirée ont chacun un rythme à lui (le 1er un verre de plus à chaque partie, le 2e une pinte, le 3e déjà chaud, le 4e à jeun puis un seul verre), un verre pris hors
 * partie entre deux parties, et un verre en pleine partie de Cricket (placé par `at`). Remplace le registre de cette soirée.
 */
export function mockFormDrinks(sid) {
  const gs = [...store.games, ...store.ckGames].filter(g => g.soiree === sid).sort((a, b) => a.startedAt - b.startedAt);
  const ids = [...new Set(gs.flatMap(g => g.config.players))]; // les vrais joueurs des parties de la soirée (jamais d'identifiant en dur)
  const rhythms = [[0, 1, 1, 1], [0, 0, 2, 0], [1, 1, 1, 0], [0, 0, 1, 0]];
  const plan = Object.fromEntries(ids.slice(0, rhythms.length).map((id, i) => [id, rhythms[i]])); // verres (25 cl ; 2 = une pinte) avant chaque partie
  const drinks = [];
  gs.forEach((g, k) => {
    for (const [p, n] of Object.entries(plan)) {
      if (!n[k]) continue;
      if (n[k] === 2) drinks.push({ p, t: g.startedAt - 60e3, v: 0.5 });
      else drinks.push({ p, t: g.startedAt - 60e3 });
    }
  });
  const ck = gs.find(g => g.config.game === 'cricket');
  if (ck) drinks.push({ p: ck.config.players[0], t: ck.startedAt + 5 * 60e3, g: ck.id, at: 12 });
  store.soirees = { ...store.soirees, [sid]: { drinks } };
}
