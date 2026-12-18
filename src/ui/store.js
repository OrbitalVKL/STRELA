// Strela — état de l'appli : joueurs, historique, partie en cours, réglages (lot 2).
// L'écran se dessine toujours depuis cet état en mémoire ; chaque changement est aussi écrit dans la base du
// téléphone (src/data/db.js, IndexedDB), dans l'ordre :
//   joueur { id, name, avatar, archived }
//   partie { id, startedAt, endedAt, config, darts[], validated, abandoned } ; fléchette { segment, multiplier, pos? }
//   partie en cours = la même, endedAt null, écrite à chaque fléchette, à chaque ANNULER et à chaque VALIDER ;
//     `ui` (état d'affichage : multiplicateur armé, panneaux, vue de la cible…) n'est pas enregistré.
// Sommaire de maquette (?maquette) : aucune base, données fictives en mémoire (src/ui/maquette.js), rien n'est écrit.

import { log, journalText } from './journal.js';
import { shuffled } from '../engine/shuffle.js';
import { soireeOrder } from '../engine/order.js';
import { rankPlayers, rankAll } from '../engine/ranking.js';
import { DEFI_SET } from '../engine/defis.js';
import { computeState, STATUS, EVENTS } from '../engine/x01.js';
import { deletePlayer as removePlayer, deletionImpact, isDeletedId, deletedId } from '../engine/players.js';
import { openDb, currentRecord, closedRecord, playerRecord, deletionOps, gameDeletionOps, soireeRecord, trainingRecord, DB_VERSION } from '../data/db.js';
import { trainingState, cleanTrainingDart, cleanTarget, setRuns, setAt, setsUsed, cleanSetChanges, RULES_VERSION, trainingDartLabel } from '../engine/training.js';
import { dartSetRecord, armoryRecord } from '../engine/dartsets.js';
import { makeBackup, importPlan } from '../data/backup.js';
import { bac, drinkTimes, drinkTime, drinkAt, isPint, unitsOf, drinkTally, PINT_L } from '../engine/alcohol.js';
import { computeCricket, isCricket } from '../engine/cricket.js';
import { isParty, partyState } from '../engine/party.js';
import { rewireGame, rewireTraining } from '../engine/merge.js';
import { shouldClose, closeAt } from '../engine/autoclose.js';
import { cricketBySoiree, cricketSoireeMap } from '../engine/soiree.js';
import * as SD from '../engine/soireedrinks.js';
import { isShell } from '../engine/stats.js';

export const store = {
  players: [],
  games: [],
  current: null,     // { id, config, darts, startedAt, validated, ui: voir freshUi() }
  // Lot 10 : le Cricket est rangé à part (le code X01 — stats, records, badges, soirée — ne voit jamais une partie de
  // Cricket). Une seule partie en cours en tout : lancer l'un range l'autre (abandonnée si pas finie).
  ckGames: [],       // parties de Cricket closes
  ck: null,          // partie de Cricket en cours { id, config, darts, startedAt, validated, ui }
  // 0.34.0 : Killer et jeux de cible à plusieurs, rangés à part de la même façon (jamais dans games, ckGames, friendGames ni les stats).
  ptGames: [],       // parties de Killer et de cible closes
  pt: null,          // partie de Killer ou de cible en cours { id, config, darts, startedAt, validated, ui }
  lastSetup: null,   // derniers réglages de « Nouvelle partie »
  // Lot 8 : entraînement solo (à part des parties : rien du code X01 ni du Cricket ne le voit).
  trainings: [],     // séances closes, la plus récente d'abord
  tr: null,          // séance en cours { …enregistrement, ui } (une à la fois, indépendante de la partie en cours)
  dartSets: [],      // jeux de fléchettes (armurerie)
  armory: { parts: [] }, // pièces de rechange (armurerie, AR5 ; réglage `armory`)
  trSetup: null,     // derniers choix de l'écran Entraînement (réglage « training »)
  trDraft: null,     // jeu de fléchettes en cours de modification
  soiree: null,      // soirée en cours (lot 7.6) : { id, startedAt, players, drinks } (db.js › soireeRecord)
  soireeDraft: null, // écran « Soirée » avant de la débuter : { players }
  soirees: {},       // 0.35.0 : registre des verres de chaque soirée (réglage `soirees`, engine/soireedrinks.js) : { [idSoirée]: { drinks: [...] } }
  draft: null,       // fiche joueur en cours de modification
  setupDraft: null,  // écran « Nouvelle partie » en cours
  crop: null,        // photo en cours de recadrage (screens/photo.js)
  // autoUpdate (lot 6) : recherche automatique de mise à jour (APK « github » seulement), OUI par défaut
  settings: { theme: 'auto', night: false, vibrate: true, anim: true, sound: true, voice: true, autoUpdate: true, autoBackup: true, heatScale: 'clair', padRing: false, zonePad: 'rangees', voiceInput: true, voiceAsked: false, voiceKey: false, autoscore: { host: '', on: false }, autoscoreLog: [], journal: true, journalInBackup: true }, // journal, journalInBackup : lot 9.5 (journal de débogage) ; autoBackup : lot 9 ; heatScale, padRing, zonePad : lot 8 du 23/11 ; voiceInput, voiceAsked : lot 9.3 (saisie à la voix)
  maquette: false,
  // Lot 10 : compte en ligne. Le compte lui-même (identifiant, secret) est dans settings.cloudAccount (donc dans la
  // sauvegarde) ; la connexion (jetons) et l'état de la synchronisation sont propres au téléphone, jamais exportés.
  cloudAuth: null,   // réglage « cloudAuth » : { profileId, userId, access, refresh, expiresAt, attached }
  cloudSync: {},     // réglage « cloudSync » : { lastSync, friendCode, profileSent, … }
  // Étape 4 : parties et séances reçues où mon profil n'a pas joué (celles de mes amis entre eux, leurs séances) :
  // gardées à part (stats des amis, étape 5), jamais mêlées à mon historique ni à mes stats.
  friendGames: [],
  friendTrainings: [],
  // 0.27.4 : avis de clôture automatique à montrer (réglage « autoclose »), voir « clôture automatique » plus bas.
  autoNotices: [],
  // Base du téléphone : version, erreur éventuelle, stockage persistant (affichés dans le diagnostic des Réglages)
  db: { version: null, error: null, persisted: null, unreadable: 0, openCode: null, writeFail: null },
};

// ------------------------------------------------------------------ base du téléphone
let db = null; // null : rien n'est écrit (maquette, ou base indisponible)

/** Écritures en cours (les tests attendent qu'elles soient finies). */
export const saving = { pending: 0, done: 0 };

/** Lot 10 : une partie ou une séance vient d'être rangée (la synchronisation part en arrière-plan). */
let onClosed = () => {};
export const setClosedListener = fn => { onClosed = fn; };
const closed = () => { try { onClosed(); } catch (e) { /* */ } };
/** 0.26.0 : la dernière fléchette vient de finir la partie en cours (elle compte et part sans attendre ACCUEIL). */
export const gameFinished = () => closed();

/** Appelé quand une écriture échoue ou réussit de nouveau (l'appli redessine l'écran : alerte d'enregistrement). */
let onStorageChange = () => {};
export const setStorageListener = fn => { onStorageChange = fn; };

function write(ops) {
  if (!db || !ops.length) return Promise.resolve();
  saving.pending++;
  return db.write(ops).then(
    () => { const was = store.db.writeFail; store.db.error = null; store.db.writeFail = null; if (was) onStorageChange(); },
    e => {
      // Stockage plein (QuotaExceededError) ou écriture refusée : l'état en mémoire est gardé, l'écran le dit.
      const name = (e && e.name) || String(e);
      store.db.error = `écriture refusée (${name})`;
      store.db.writeFail = { full: /Quota/i.test(name) || /quota|space|full/i.test((e && e.message) || ''), name, at: Date.now() };
      store.db.unsaved = true; // 0.27.4 : la mémoire est plus récente que la base ; seul resaveAll (RÉESSAYER) l'efface, pas une écriture réussie quelconque
      onStorageChange();
    },
  ).finally(() => { saving.pending--; saving.done++; });
}

/**
 * Problème d'enregistrement à montrer (lot 4), ou null : 'newer' (base d'une version plus récente), 'open' (base
 * inaccessible : rien ne sera gardé), 'full' (stockage plein), 'write' (écriture refusée).
 */
export function storageIssue() {
  if (store.maquette && !store.mockIssue) return null;
  if (store.db.openCode === 'NEWER') return { kind: 'newer' };
  if (store.db.openCode) return { kind: 'open', detail: store.db.error };
  if (store.db.writeFail) return { kind: store.db.writeFail.full ? 'full' : 'write', detail: store.db.writeFail.name };
  // 0.27.5 : une petite écriture réussie efface writeFail, mais la mémoire reste plus récente que la base : RÉESSAYER reste proposé.
  if (store.db.unsaved) return { kind: 'write' };
  return null;
}

/** RÉESSAYER après un stockage plein : tout ce qui est en mémoire est réécrit, en une seule transaction. */
export function resaveAll() {
  const ops = [
    ...store.players.map(p => ({ store: 'players', put: playerRecord(p) })),
    ...store.games.map(g => ({ store: 'games', put: g })),
    ...(store.current ? [{ store: 'games', put: currentRecord(store.current) }] : []),
    ...store.ckGames.map(g => ({ store: 'games', put: g })),
    ...(store.ck ? [{ store: 'games', put: currentRecord(store.ck) }] : []),
    ...store.ptGames.map(g => ({ store: 'games', put: g })),
    ...(store.pt ? [{ store: 'games', put: currentRecord(store.pt) }] : []),
    { store: 'settings', key: 'display', put: { ...store.settings } },
    ...(store.lastSetup ? [{ store: 'settings', key: 'lastSetup', put: store.lastSetup }] : []),
    // 0.27.4 : une clé « soiree » ou « autoclose » devenue vide est retirée (sinon la copie de la base garderait des verres déjà rangés dans les parties).
    store.soiree ? { store: 'settings', key: 'soiree', put: store.soiree } : { store: 'settings', del: 'soiree' },
    noticeOp(),
    soireesOp(),
    ...store.trainings.map(r => ({ store: 'trainings', put: trainingRecord(r) })),
    ...store.friendGames.map(g => ({ store: 'games', put: g })),
    ...store.friendTrainings.map(r => ({ store: 'trainings', put: trainingRecord(r) })),
    ...(store.tr ? [{ store: 'trainings', put: trainingRecord(store.tr) }] : []),
    ...store.dartSets.map(x => ({ store: 'dartsets', put: dartSetRecord(x) })),
    store.armory.parts.length ? { store: 'settings', key: 'armory', put: store.armory } : { store: 'settings', del: 'armory' },
    ...(store.trSetup ? [{ store: 'settings', key: 'training', put: store.trSetup }] : []),
  ];
  return write(ops).then(() => { if (!store.db.writeFail) store.db.unsaved = false; });
}

/** La base peut-elle relire cette partie ? (une partie illisible est gardée dans la base, pas affichée) */
const readable = g => { try { if (isParty(g)) partyState(g.config, g.darts); else if (isCricket(g)) computeCricket(g.config, g.darts); else computeState(g.config, g.darts); return true; } catch (e) { return false; } };

/** Une séance d'entraînement lisible, ou null (une séance illisible est gardée dans la base, pas affichée). */
const trOk = r => { const x = trainingRecord(r); if (!x) return null; try { trainingState(x, x.darts); return x; } catch (e) { return null; } };

/**
 * Parties, partie en cours, soirée, avis de clôture, séances : l'état en mémoire d'après ce que la base contient
 * (démarrage ; 0.27.4 : aussi quand un autre onglet a écrit entre-temps, voir autoCloseSweep). Aucune écriture.
 */
function adoptSessions(data) {
  const games = data.games.filter(readable);
  store.db.unreadable = data.games.length - games.length;
  store.games = games.filter(g => !isCricket(g) && !isParty(g));
  store.ckGames = games.filter(isCricket);
  store.ptGames = games.filter(isParty);
  const cur = data.current && readable(data.current) ? data.current : null;
  const keep = (old, id) => (old && old.id === id ? old.ui : null);
  store.current = cur && !isCricket(cur) && !isParty(cur) ? { ...cur, ui: keep(store.current, cur.id) || freshUi() } : null;
  store.ck = cur && isCricket(cur) ? { ...cur, ui: keep(store.ck, cur.id) || freshCkUi() } : null;
  store.pt = cur && isParty(cur) ? { ...cur, ui: keep(store.pt, cur.id) || freshPtUi() } : null;
  store.soiree = soireeRecord(data.settings.soiree);
  store.soirees = SD.cleanSoirees(data.settings.soirees); // 0.35.0 : registre des verres des soirées
  store.autoNotices = cleanNotices(data.settings.autoclose); // 0.27.4 : avis de clôture automatique
  store.trainings = (data.trainings || []).map(trOk).filter(Boolean).sort((a, b) => b.startedAt - a.startedAt);
  const tr = data.training && trOk(data.training);
  store.tr = tr ? { ...tr, ui: keep(store.tr, tr.id) || freshTrUi() } : null;
}

/**
 * Ouvre la base et charge tout (démarrage de l'appli). Réglages : la base fait foi ; au tout premier lancement, ceux
 * de la maquette (localStorage) y sont recopiés. `onVersionChange` : une version plus récente de l'appli ouvre la base.
 */
export async function openStorage({ onVersionChange } = {}) {
  db = await openDb({ onVersionChange: () => { db = null; if (onVersionChange) onVersionChange(); },
    onUpgrade: (from, to) => log('base', `migration de la base : version ${from} → ${to}`) });
  store.db.version = db.version;
  const data = await db.loadAll();
  store.players = data.players;
  adoptSessions(data);
  if (data.stale.length) write(data.stale.map(g => ({ store: 'games', put: g })));
  if (data.trainingStale && data.trainingStale.length) write(data.trainingStale.map(r => ({ store: 'trainings', put: r })));
  store.lastSetup = data.settings.lastSetup || null;
  const trBad = (data.trainings || []).length - store.trainings.length;
  if (trBad) log('base', `${trBad} séance(s) d'entraînement illisible(s) : gardée(s) dans la base, non affichée(s)`);
  if (store.db.unreadable) log('base', `${store.db.unreadable} partie(s) illisible(s) : gardée(s) dans la base, non affichée(s)`);
  store.dartSets = (data.dartSets || []).map(dartSetRecord).filter(Boolean).sort((a, b) => a.createdAt - b.createdAt);
  store.armory = armoryRecord(data.settings.armory);
  store.trSetup = cleanTrSetup(data.settings.training);
  // 0.26.1 : un joueur mémorisé par une ancienne version est purgé du réglage (sans migration de la base).
  if (store.trSetup && data.settings.training && 'player' in data.settings.training) write([{ store: 'settings', key: 'training', put: store.trSetup }]);
  if (data.settings.display) {
    Object.assign(store.settings, data.settings.display);
    mirrorSettings();
  } else {
    write([{ store: 'settings', key: 'display', put: { ...store.settings } }]);
  }
  store.db.storage = data.settings.storage || null;
  partitionReceived();
  repairOrphans();
  reconcileSoirees();
  store.cloudAuth = data.settings.cloudAuth && typeof data.settings.cloudAuth === 'object' ? data.settings.cloudAuth : null;
  store.cloudSync = data.settings.cloudSync && typeof data.settings.cloudSync === 'object' ? data.settings.cloudSync : {};
  return data;
}

/**
 * Stockage persistant : sans lui, Chrome peut effacer les données d'un site quand la place manque. Demandé au
 * premier lancement (et tant qu'il n'est pas accordé ; Chrome répond sans rien demander à l'utilisateur).
 */
export async function requestPersistence() {
  const st = navigator.storage;
  if (!st || !st.persist) { store.db.persisted = 'absent'; return; }
  try {
    let ok = st.persisted ? await st.persisted() : false;
    if (!ok) ok = await st.persist();
    store.db.persisted = ok ? 'yes' : 'no';
    // Gardé dans la base (première demande, puis seulement si la réponse change).
    if (!store.db.storage || store.db.storage.persisted !== ok) {
      store.db.storage = { asked: true, persisted: ok, at: Date.now() };
      write([{ store: 'settings', key: 'storage', put: store.db.storage }]);
    }
  } catch (e) { store.db.persisted = 'error'; }
}

export const dbVersion = DB_VERSION;

// ------------------------------------------------------------------ joueurs
/** Joueur supprimé (identifiant anonyme « ~<rang> » dans une partie) : nom et avatar neutres. */
export const DELETED_PLAYER = Object.freeze({ name: 'Joueur supprimé', avatar: Object.freeze({ kind: 'deleted' }), deleted: true });

export const playerById = id => (isDeletedId(id) ? { id, ...DELETED_PLAYER }
  : store.players.find(p => p.id === id) || { id, name: '?', avatar: { kind: 'initials', color: 7 } });
export const activePlayers = () => store.players.filter(p => !p.archived && !p.remote);
/** Lot 9.2 : adversaires des parties en ligne, rangés à part (jamais proposés aux choix de joueurs). */
export const remotePlayers = () => store.players.filter(p => p.remote);

/** Identifiant unique (l'heure en base 36 et un tirage) : jamais deux fois le même, même d'une session à l'autre. */
export function newId(prefix) {
  let r = '';
  try { r = [...crypto.getRandomValues(new Uint8Array(4))].map(b => b.toString(36).padStart(2, '0')).join(''); }
  catch (e) { r = Math.random().toString(36).slice(2, 10); }
  return `${prefix}${Date.now().toString(36)}${r}`;
}

/** Crée ou met à jour un joueur (fiche enregistrée). */
export function savePlayer(p) {
  const i = store.players.findIndex(q => q.id === p.id);
  if (i < 0) store.players.push(p); else store.players[i] = p;
  write([{ store: 'players', put: playerRecord(p) }]);
  return p;
}

export function setArchived(id, archived) {
  const p = store.players.find(q => q.id === id);
  if (!p) return;
  p.archived = archived;
  write([{ store: 'players', put: playerRecord(p) }]);
}

// ------------------------------------------------------------------ lot 9.2 : adversaires en ligne
/**
 * Joueur d'un autre téléphone (fiche reçue en ligne) : gardé à part (`remote`), mis à jour s'il change de pseudo ou
 * d'avatar. Un joueur de ce téléphone au même identifiant (sauvegarde importée…) reste tel quel.
 */
export function keepRemotePlayer(card) {
  if (!card || !card.id) return null;
  const old = store.players.find(q => q.id === card.id);
  if (old && !old.remote) return old;
  const p = { id: card.id, name: String(card.name || '?'), avatar: card.avatar || { kind: 'initials', color: 7 }, archived: false, remote: true,
    checkout: card.checkout, ...(card.turnAnim ? { turnAnim: card.turnAnim } : {}) };
  if (old) Object.assign(old, p); else store.players.push(p);
  write([{ store: 'players', put: playerRecord(old || p) }]);
  return old || p;
}

/**
 * Partie reçue de l'hôte (lot 9.2) : devient la partie en cours de ce téléphone (même identifiant, mêmes fléchettes),
 * X01 ou Cricket. Une autre partie en cours est d'abord rangée ; les verres et l'affichage de ce téléphone sont gardés
 * si c'est la même partie.
 */
export function adoptOnlineGame(rec, online) {
  const ck = rec.config && rec.config.game === 'cricket';
  const old = ck ? store.ck : store.current;
  const same = old && old.id === rec.id;
  if (!same) {
    if (store.current) archiveCurrent(currentState().status !== STATUS.FINISHED);
    if (store.ck) archiveCk(ckState().status !== 'finished');
    if (store.pt) archivePt(ptState().status !== 'finished');
  }
  const g = { id: rec.id, config: rec.config, darts: rec.darts.map(d => ({ segment: d.segment, multiplier: d.multiplier })), startedAt: rec.startedAt,
    validated: rec.validated, online, ui: same ? old.ui : (ck ? freshCkUi() : freshUi()) };
  for (const k of ['shuffled', 'defis', 'defiSet']) if (rec[k] !== undefined) g[k] = rec[k];
  if (same && old.drinks) g.drinks = old.drinks;
  if (ck) { store.ck = g; store.current = null; } else { store.current = g; store.ck = null; }
  write([{ store: 'games', put: currentRecord(g) }]);
  return g;
}

/** AJOUTER : un adversaire en ligne devient un joueur de ce téléphone. */
// ------------------------------------------------------------------ amis (lot 10, étape 2)
/** Amis : joueurs liés à un profil en ligne (lecture seule : pseudo, avatar, animation viennent de leur téléphone). */
export const friendPlayers = () => store.players.filter(p => p.friend);

/**
 * Applique la liste des amis acceptés (friendFromServer) : ami nouveau → joueur « u:<uuid> » ; ami connu → pseudo,
 * avatar, animation, jeux et dernière activité mis à jour ; ami qui n'est plus dans la liste (retiré) → redevient un
 * joueur local ordinaire (ses parties restent). Une seule transaction. Renvoie { added, updated, removed }.
 */
export function applyFriends(list) {
  const ops = [];
  const keep = new Set();
  const counts = { added: 0, updated: 0, removed: 0 };
  const put = (p, i) => { if (i < 0) store.players.push(p); else store.players[i] = p; ops.push({ store: 'players', put: playerRecord(p) }); };
  for (const f of list) {
    if (!f || f.state !== 'acceptee') continue;
    keep.add(f.id);
    const i = store.players.findIndex(p => p.friend === f.id);
    const cur = i >= 0 ? store.players[i] : null;
    const next = { ...(cur || { id: `u:${f.id}`, archived: false }), name: f.name, avatar: f.avatar, friend: f.id, seen: f.seen, sets: f.sets };
    if (f.anim) next.turnAnim = f.anim; else delete next.turnAnim;
    const rec = playerRecord(next);
    if (cur && JSON.stringify(playerRecord(cur)) === JSON.stringify(rec)) continue;
    put({ ...next, ...rec }, i);
    counts[cur ? 'updated' : 'added']++;
  }
  store.players.forEach((p, i) => {
    if (!p.friend || keep.has(p.friend)) return;
    const { friend, seen, sets, ...rest } = p;
    put(rest, i);
    counts.removed++;
  });
  write(ops);
  return counts;
}

// ------------------------------------------------------------------ parties partagées (lot 10, étape 4)
/** Suppressions à faire suivre en ligne : seulement ce qui y est déjà parti (`cloudSync.sent`). */
function noteDeleted(ids, { always = false } = {}) {
  const sent = (store.cloudSync && store.cloudSync.sent) || {};
  const todo = ids.filter(id => always || sent[id]);
  if (!todo.length) return;
  const deleted = [...new Set([...((store.cloudSync && store.cloudSync.deleted) || []), ...todo])];
  saveCloudKey('cloudSync', { ...(store.cloudSync || {}), deleted });
}

/** Une partie ou séance reçue concerne-t-elle mon profil ? (sinon elle est rangée à part : celles de mes amis) */
const withMe = (rec, kind) => {
  const me = profilePlayer();
  if (!me) return false;
  return kind === 'training' ? rec.player === me.id : rec.config.players.includes(me.id);
};

/** Au chargement : les parties et séances reçues où je n'ai pas joué vont à part (store.friendGames, friendTrainings). */
function partitionReceived() {
  const isFriendOnly = (r, kind) => r.owner && !withMe(r, kind);
  store.friendGames = [...store.games, ...store.ckGames].filter(g => isFriendOnly(g, 'game'));
  store.games = store.games.filter(g => !isFriendOnly(g, 'game'));
  store.ckGames = store.ckGames.filter(g => !isFriendOnly(g, 'game'));
  store.friendTrainings = store.trainings.filter(r => isFriendOnly(r, 'training'));
  store.trainings = store.trainings.filter(r => !isFriendOnly(r, 'training'));
}

/**
 * 0.24.1 (lot 9.6 A) : parties et séances reçues restées sur « u:<uuid> » alors que cet ami a été rattaché à un joueur
 * local (fusion faite en 0.23.3 ou avant, qui ne reprenait pas ce qui était déjà reçu sans moi) : elles repassent au
 * joueur local. Sans ça, elles n'étaient plus à personne (la fiche « u:… » a disparu à la fusion). Renvoie le nombre.
 */
export function repairOrphans() {
  let n = 0;
  const ops = [];
  for (const p of [...store.players]) {
    if (!p.friend || p.id === `u:${p.friend}`) continue;
    const from = `u:${p.friend}`;
    const ghost = store.players.find(q => q.id === from);
    if (ghost && !ghost.remote) continue;
    const used = [...store.games, ...store.ckGames, ...store.friendGames].some(g => g.config.players.includes(from))
      || [...store.trainings, ...store.friendTrainings].some(r => r.player === from);
    if (!used && !ghost) continue;
    const rw = rewirePlayer(from, p.id);
    ops.push(...rw.ops);
    if (ghost) { store.players = store.players.filter(q => q.id !== from); ops.push({ store: 'players', del: from }); }
    n += rw.games.length + rw.trainings.length;
    log('cloud', `réparation : ${rw.games.length} partie(s) et ${rw.trainings.length} séance(s) reçues de « ${p.name} » rendues à son joueur (restées sur l'ancienne fiche d'ami)`);
  }
  if (ops.length) write(ops);
  return n;
}

/** Lot 10, étape 5 : toutes les parties connues (les miennes et celles de mes amis entre eux) pour les stats, badges,
 *  records et classements — chaque calcul filtre par joueur. X01 seulement / Cricket seulement / séances. */
// 0.26.0 : la partie (ou la séance) finie restée sur l'écran de fin compte déjà, dès la dernière fléchette.
const withOpen = (list, open) => (open ? [...list, open] : list);
export const allGames = () => withOpen(store.friendGames.length ? [...store.games, ...store.friendGames.filter(g => !isCricket(g))] : store.games, finishedOpenGame());
export const allCkGames = () => withOpen(store.friendGames.length ? [...store.ckGames, ...store.friendGames.filter(isCricket)] : store.ckGames, finishedOpenCk());
export const allTrainings = () => withOpen(store.friendTrainings.length ? [...store.trainings, ...store.friendTrainings] : store.trainings, finishedOpenTraining());

/** 0.26.0 : la partie (ou séance) en cours `id` est-elle finie mais pas encore rangée (écran de fin) ? */
export const isOpenFinished = id => !!id && [finishedOpenGame(), finishedOpenCk(), finishedOpenTraining()].some(r => r && r.id === id);

/** Est-ce une partie (ou séance) reçue d'un ami, en lecture seule ? */
export const isReceived = rec => !!(rec && rec.owner);

/** Qui a créé une partie reçue (pseudo de l'ami), pour le dire à l'écran. */
export function ownerName(rec) {
  if (!rec || !rec.owner) return '';
  const p = store.players.find(q => q.friend === rec.owner) || store.players.find(q => q.id === `u:${rec.owner}`);
  return p ? p.name : 'un ami';
}

/** Mention « lecture seule » d'une partie ou séance reçue (détail). */
export const receivedNote = (rec, what = 'partie') => `Cette ${what} vient du téléphone de ${ownerName(rec)} : lui seul peut la corriger ou la supprimer.`;

/**
 * Range ce que la synchronisation a reçu, en une transaction : items = résultats de fromCloud (engine/sync.js).
 * put : la partie ou séance (remplace la copie d'ici si elle vient d'un ami ou si elle est à moi mais absente) ;
 * delete : retirée d'ici si c'est une partie reçue (ou à moi, supprimée depuis mon autre téléphone) ; joueurs distants
 * créés ou renommés (jamais un joueur du téléphone). Renvoie { put, deleted }.
 */
export function applyReceived(items) {
  const ops = [];
  const counts = { put: 0, deleted: 0, games: 0, trainings: 0, skipped: [] };
  const skip = (it, why) => counts.skipped.push({ id: it.id, kind: it.kind || '?', why });
  const byId = new Map(store.players.map(p => [p.id, p]));
  for (const it of items) {
    if (it.action === 'delete') {
      const g = [...store.games, ...store.ckGames, ...store.friendGames].find(x => x.id === it.id);
      const r = [...store.trainings, ...store.friendTrainings].find(x => x.id === it.id);
      const rec = g || r;
      if (!rec || (!rec.owner && !it.mine)) continue; // une partie d'ici ne disparaît que si c'est moi qui l'ai supprimée
      if (g) { for (const k of ['games', 'ckGames', 'friendGames']) store[k] = store[k].filter(x => x.id !== it.id); ops.push({ store: 'games', del: it.id }); }
      if (r) { for (const k of ['trainings', 'friendTrainings']) store[k] = store[k].filter(x => x.id !== it.id); ops.push({ store: 'trainings', del: it.id }); }
      counts.deleted++;
      continue;
    }
    if (it.action === 'skip') { skip(it, it.why); continue; }
    if (it.action !== 'put') continue;
    for (const rp of it.remotes || []) {
      const cur = byId.get(rp.id);
      if (cur && !cur.remote) continue;
      const next = playerRecord({ ...(cur || { archived: false }), id: rp.id, name: String(rp.name || 'Joueur').slice(0, 40), avatar: rp.avatar && typeof rp.avatar === 'object' ? rp.avatar : { kind: 'initials', color: 7 }, remote: true });
      if (cur && JSON.stringify(playerRecord(cur)) === JSON.stringify(next)) continue;
      byId.set(rp.id, next);
      if (cur) store.players = store.players.map(p => (p.id === rp.id ? next : p)); else store.players.push(next);
      ops.push({ store: 'players', put: next });
    }
    if (it.kind === 'training') {
      const rec = trainingRecord(it.rec);
      if (!rec) { skip(it, 'illisible'); continue; }
      if (rec.endedAt === null) { skip(it, 'pas finie'); continue; }
      if (store.tr && store.tr.id === rec.id) continue; // la mienne, encore en cours ici (finie mais pas rangée)
      const local = store.trainings.find(x => x.id === rec.id);
      if (local && !local.owner && it.mine) continue; // la mienne, déjà ici : ce téléphone fait foi
      try { trainingState(rec, rec.darts); } catch (e) { skip(it, `fléchettes illisibles (${e.message})`); continue; }
      counts.trainings++;
      store.trainings = store.trainings.filter(x => x.id !== rec.id);
      store.friendTrainings = store.friendTrainings.filter(x => x.id !== rec.id);
      if (!rec.owner || withMe(rec, 'training')) store.trainings.push(rec); else store.friendTrainings.push(rec);
      ops.push({ store: 'trainings', put: rec });
    } else {
      const rec = closedRecord(it.rec, it.rec.abandoned, it.rec.endedAt ?? it.rec.startedAt);
      if (isParty(rec)) { skip(it, 'jeu non partagé'); continue; }
      if (!readable(rec)) { skip(it, 'illisible'); continue; }
      const list = isCricket(rec) ? 'ckGames' : 'games';
      const local = [...store.games, ...store.ckGames, ...store.friendGames].find(x => x.id === rec.id);
      if (local && !local.owner && it.mine) continue;
      if ((store.current && store.current.id === rec.id) || (store.ck && store.ck.id === rec.id)) continue; // partie en ligne encore en cours ici
      store.games = store.games.filter(x => x.id !== rec.id);
      store.ckGames = store.ckGames.filter(x => x.id !== rec.id);
      store.friendGames = store.friendGames.filter(x => x.id !== rec.id);
      if (!rec.owner || withMe(rec, 'game')) store[list].unshift(rec); else store.friendGames.unshift(rec);
      ops.push({ store: 'games', put: rec });
      counts.games++;
    }
    counts.put++;
  }
  if (counts.put) {
    store.trainings.sort((a, b) => b.startedAt - a.startedAt);
    store.friendTrainings.sort((a, b) => b.startedAt - a.startedAt);
  }
  write(ops);
  return counts;
}

// ------------------------------------------------------------------ rattachement d'un joueur local à un ami (lot 10, étape 3)
/** Remplace `from` par `to` partout où un joueur est noté : parties (closes, en cours), séances, soirée, derniers réglages.
 *  Renvoie { ops, games: [ids], trainings: [ids] } ; l'état en mémoire suit. */
function rewirePlayer(from, to) {
  const ops = [];
  const out = { games: [], trainings: [] };
  const fixList = list => list.map(g => { const n = rewireGame(g, from, to); if (n && n !== g) { out.games.push(g.id); ops.push({ store: 'games', put: n.ui ? currentRecord(n) : n }); return n; } return g; });
  store.games = fixList(store.games);
  store.ckGames = fixList(store.ckGames);
  store.ptGames = fixList(store.ptGames);
  for (const k of ['current', 'ck', 'pt']) {
    const g = store[k];
    const n = g && rewireGame(g, from, to);
    if (n && n !== g) { store[k] = n; out.games.push(g.id); ops.push({ store: 'games', put: currentRecord(n) }); }
  }
  // 0.23.4 : aussi ce qui est déjà reçu de lui et joué sans moi (fusion faite après une synchronisation) ; sinon ses
  // parties et séances de chez lui restaient sur l'ancien identifiant et sortaient de ses stats.
  store.friendGames = fixList(store.friendGames);
  const fixTr = list => list.map(r => { const n = rewireTraining(r, from, to); if (n !== r) { out.trainings.push(r.id); ops.push({ store: 'trainings', put: trainingRecord(n) }); } return n; });
  store.trainings = fixTr(store.trainings);
  store.friendTrainings = fixTr(store.friendTrainings);
  if (store.tr && store.tr.player === from) { store.tr = { ...store.tr, player: to }; out.trainings.push(store.tr.id); ops.push({ store: 'trainings', put: trainingRecord(store.tr) }); }
  if (store.soiree && store.soiree.players.includes(from)) {
    const d = { ...store.soiree.drinks };
    if (d[from]) { d[to] = [...(d[to] || []), ...d[from]]; delete d[from]; }
    store.soiree = { ...store.soiree, players: [...new Set(store.soiree.players.map(id => (id === from ? to : id)))], drinks: d };
    ops.push({ store: 'settings', key: 'soiree', put: store.soiree });
  }
  // 0.35.0 : et dans le registre des verres de toutes les soirées.
  const drinkKeys = SD.drinkKeys(store.soirees, from);
  const rewired = SD.rewireDrinks(store.soirees, from, to);
  if (rewired !== store.soirees) { store.soirees = rewired; ops.push(soireesOp()); }
  if (store.lastSetup && Array.isArray(store.lastSetup.players) && store.lastSetup.players.includes(from)) {
    store.lastSetup = { ...store.lastSetup, players: [...new Set(store.lastSetup.players.map(id => (id === from ? to : id)))] };
    ops.push({ store: 'settings', key: 'lastSetup', put: store.lastSetup });
  }
  if (store.settings.profile === from) { store.settings.profile = to; ops.push({ store: 'settings', key: 'display', put: { ...store.settings } }); }
  return { ops, ...out, drinkKeys };
}

/**
 * Fusionne le joueur local `localId` dans l'ami `uuid` : le joueur local garde son identifiant (et son historique),
 * prend pseudo, avatar, animation et jeux de l'ami ; la fiche « u:<uuid> » disparaît, ses parties passent au joueur
 * local. Une seule transaction. Renvoie l'entrée du journal des fusions (pour annuler), ou null.
 */
export function mergeFriend(localId, uuid) {
  const L = store.players.find(p => p.id === localId);
  const F = store.players.find(p => p.friend === uuid);
  if (!L || !F || L.friend || L.remote || L.id === F.id) return null;
  const rw = rewirePlayer(F.id, L.id);
  const prev = { name: L.name, avatar: { ...L.avatar }, turnAnim: L.turnAnim ?? null, archived: !!L.archived };
  const merged = { ...L, name: F.name, avatar: { ...F.avatar }, friend: uuid, seen: F.seen, sets: F.sets, archived: false };
  if (F.turnAnim) merged.turnAnim = F.turnAnim; else delete merged.turnAnim;
  store.players = store.players.filter(p => p.id !== F.id).map(p => (p.id === L.id ? merged : p));
  rw.ops.push({ store: 'players', del: F.id }, { store: 'players', put: playerRecord(merged) });
  write(rw.ops);
  return { uuid, localId, friendId: F.id, prev, games: rw.games, trainings: rw.trainings, ...(rw.drinkKeys.length ? { drinks: rw.drinkKeys } : {}), at: Date.now() };
}

/** Annule une fusion (entrée rendue par mergeFriend) : le joueur local redevient lui-même, la fiche de l'ami revient. */
export function undoMergeFriend(m) {
  const L = store.players.find(p => p.id === m.localId && p.friend === m.uuid);
  if (!L) return false;
  const friend = { id: m.friendId, name: L.name, avatar: { ...L.avatar }, archived: false, friend: m.uuid, seen: L.seen, sets: L.sets };
  if (L.turnAnim) friend.turnAnim = L.turnAnim;
  const back = { ...L, name: m.prev.name, avatar: { ...m.prev.avatar }, archived: !!m.prev.archived };
  delete back.friend; delete back.seen; delete back.sets;
  if (m.prev.turnAnim) back.turnAnim = m.prev.turnAnim; else delete back.turnAnim;
  store.players = store.players.map(p => (p.id === L.id ? back : p));
  store.players.push(friend);
  // Parties de la fiche de l'ami remises à son identifiant (seulement celles qui étaient à lui avant la fusion).
  const ops = [{ store: 'players', put: playerRecord(back) }, { store: 'players', put: playerRecord(friend) }];
  const games = new Set(m.games || []), trs = new Set(m.trainings || []);
  const fix = list => list.map(g => { if (!games.has(g.id)) return g; const n = rewireGame(g, L.id, friend.id); if (n && n !== g) { ops.push({ store: 'games', put: n }); return n; } return g; });
  store.games = fix(store.games);
  store.ckGames = fix(store.ckGames);
  store.ptGames = fix(store.ptGames);
  store.friendGames = fix(store.friendGames);
  const fixTr = list => list.map(r => { if (!trs.has(r.id)) return r; const n = rewireTraining(r, L.id, friend.id); ops.push({ store: 'trainings', put: trainingRecord(n) }); return n; });
  store.trainings = fixTr(store.trainings);
  store.friendTrainings = fixTr(store.friendTrainings);
  // 0.35.0 : et les verres du registre qu'il avait rattachés repassent à la fiche de l'ami.
  const back2 = SD.unrewireDrinks(store.soirees, L.id, friend.id, m.drinks);
  if (back2 !== store.soirees) { store.soirees = back2; ops.push(soireesOp()); }
  write(ops);
  return true;
}

export function adoptRemote(id) {
  const p = store.players.find(q => q.id === id && q.remote);
  if (!p) return;
  delete p.remote;
  write([{ store: 'players', put: playerRecord(p) }]);
}

// ------------------------------------------------------------------ partie en cours
/** Enregistre la partie en cours telle quelle (à chaque fléchette, ANNULER, VALIDER, fin de manche validée). */
export function saveCurrent(extraOps = []) {
  if (!store.current) return;
  let done = false;
  try { done = currentState().status === STATUS.FINISHED; } catch (e) { /* */ }
  stampFinish(store.current, done);
  write([{ store: 'games', put: currentRecord(store.current) }, ...extraOps]);
}

/**
 * 0.26.0 : instant de la dernière fléchette d'une partie (ou séance) finie, gardé dans la base tant qu'elle reste ouverte
 * sur l'écran de fin ; effacé si ANNULER (ou ENCORE UNE SÉRIE) la rouvre. Il sert de fin à la copie comptée et envoyée
 * avant TERMINER / ACCUEIL, puis à l'enregistrement rangé (même empreinte : rien n'est renvoyé pour rien).
 */
function stampFinish(rec, done, now = Date.now()) {
  openRev += 1;
  rec.activeAt = now; // 0.27.4 : dernière écriture, pour la clôture automatique (champ facultatif)
  if (done && !Number.isFinite(rec.finishedAt)) rec.finishedAt = now;
  else if (!done && rec.finishedAt !== undefined) delete rec.finishedAt;
}
const endOf = g => (Number.isFinite(g.finishedAt) ? g.finishedAt : Date.now());
/** Fin d'un enregistrement ouvert et fini qui n'a pas encore son instant (fini avant la 0.26.0) : noté une fois pour toutes. */
function ensureFinish(g, put) {
  if (Number.isFinite(g.finishedAt)) return g.finishedAt;
  g.finishedAt = Date.now();
  if (!store.maquette) write([put()]);
  return g.finishedAt;
}
// Copies closes des enregistrements ouverts, gardées tant que rien n'a changé (allGames() est appelé souvent par rendu,
// et une copie stable garde valables les caches des stats) : chaque enregistrement (save*) change la révision.
let openRev = 0;
const openCache = new Map();
function cachedOpen(kind, src, make) {
  if (!src) return null;
  const c = openCache.get(kind);
  if (c && c.src === src && c.rev === openRev && c.n === src.darts.length) return c.rec;
  const rec = make();
  openCache.set(kind, { src, rev: openRev, n: src.darts.length, rec });
  return rec;
}

/** 0.26.0 : la partie X01 en cours si elle est finie mais pas rangée (écran de fin), telle qu'elle sera rangée ; sinon null. */
export function finishedOpenGame() {
  const g = store.current;
  if (!g || !g.darts.length) return null;
  return cachedOpen('x01', g, () => {
    try { if (computeState(g.config, g.darts).status !== STATUS.FINISHED) return null; } catch (e) { return null; }
    return closedRecord(g, false, ensureFinish(g, () => ({ store: 'games', put: currentRecord(g) })));
  });
}

/** 0.26.0 : la partie de Cricket en cours si elle est finie mais pas rangée ; sinon null. */
export function finishedOpenCk() {
  const g = store.ck;
  if (!g || !g.darts.length) return null;
  return cachedOpen('ck', g, () => {
    try { if (computeCricket(g.config, g.darts).status !== 'finished') return null; } catch (e) { return null; }
    return closedRecord(g, false, ensureFinish(g, () => ({ store: 'games', put: currentRecord(g) })));
  });
}

// ------------------------------------------------------------------ verres (lot 7)
// 0.35.0 : le registre des verres d'une soirée (`store.soirees`, réglage `soirees`) est la seule source des comptes de la
// soirée ; un verre pris en jeu est aussi dans `g.drinks` (historique de la partie), les autres vivent dans le registre seul.
/** Le registre écrit en base (une clé vide est retirée). */
const soireesOp = () => (Object.keys(store.soirees).length ? { store: 'settings', key: 'soirees', put: store.soirees } : { store: 'settings', del: 'soirees' });
const saveSoirees = () => write([soireesOp()]);
/** Une ligne au journal pour chaque verre ajouté ou retiré (cause du verre disparu du 10/12 : rien n'était noté). */
const logDrink = (what, p, sid, d, gid) => log('verres', `${what} ${p}${isPint(d) ? ' pinte' : ''} soirée ${sid || '—'}${gid ? ` partie ${gid}` : ' hors partie'}`);

/** Un verre enregistré maintenant : `pint` vrai pour une pinte (50 cl), sinon un verre de 25 cl (0.8.2). */
const drinkRec = (t, at, pint) => { const d = at === null ? { t } : { t, at }; if (pint) d.v = PINT_L; return d; };

/** Ajoute un verre (maintenant) au joueur `id` dans la partie en cours ; `pint` : une pinte (compte pour 2). */
export function addDrink(id, now = Date.now(), pint = false) {
  const g = store.current;
  if (!g) return;
  // Lot 7.6 : un joueur de la partie qui n'est pas (ou plus) dans la soirée de la partie la rejoint.
  if (g.soiree && store.soiree && store.soiree.id === g.soiree && !store.soiree.players.includes(id)) joinSoiree([id]);
  g.drinks = { ...(g.drinks || {}) };
  // Lot 7.1 : le verre prend sa place dans l'historique de la partie (nombre de fléchettes jouées à ce moment).
  const rec = drinkRec(now, g.darts.length, pint);
  g.drinks[id] = [...(g.drinks[id] || []), rec];
  // 0.35.0 : un verre d'une partie de soirée est aussi noté au registre de la soirée (avec la partie et sa place).
  if (g.soiree) store.soirees = SD.addEntry(store.soirees, g.soiree, { p: id, ...rec, g: g.id });
  logDrink('+1', id, g.soiree, rec, g.id);
  saveCurrent(g.soiree ? [soireesOp()] : []); // la partie et le registre dans la même transaction
}

/** Retire le dernier verre du joueur `id` dans la partie en cours (ceux des parties d'avant ne bougent pas). */
export function removeDrink(id) {
  const g = store.current;
  const list = g && g.drinks && g.drinks[id];
  if (!list || !list.length) return;
  const gone = list[list.length - 1];
  g.drinks = { ...g.drinks, [id]: list.slice(0, -1) };
  const inReg = !!(g.soiree && SD.hasSoiree(store.soirees, g.soiree));
  if (inReg) store.soirees = SD.removeMatching(store.soirees, g.soiree, { p: id, t: drinkTime(gone), g: g.id }).registry;
  logDrink('-1', id, g.soiree, gone, g.id);
  saveCurrent(inReg ? [soireesOp()] : []);
}

/** Verres enregistrés du joueur dans la partie en cours (nombre de saisies : une pinte compte pour une). */
export const drinksHere = id => (store.current && store.current.drinks && store.current.drinks[id] ? store.current.drinks[id].length : 0);

/** Lot 7.6 : verres à afficher pour le joueur `id` dans la partie `g` : ceux de la soirée avant la partie (s'il y en a
 *  une) plus ceux de la partie. Sans soirée : ceux de la partie seulement (comme avant). */
export const gameDrinks = (g, id) => ((g && g.drinksBefore && g.drinksBefore[id]) || 0) + unitsOf(g && g.drinks && g.drinks[id]);

/** Parties d'une soirée (à soi : closes, en cours, tous jeux) : sert à placer les verres par rapport à chaque partie. */
const soireeAllGames = sid => [...store.games, ...store.ckGames, ...store.ptGames, ...[store.current, store.ck, store.pt].filter(Boolean)].filter(g => g.soiree === sid && !g.owner);

/** 0.8.2 : détail des verres du joueur `id` à montrer avec la partie `g` ({ units, glasses, pints, liters }) : ceux de
 *  la partie et, si elle est d'une soirée, ceux des parties d'avant de la même soirée et pris hors partie avant elle
 *  (0.35.0 : lus au registre de la soirée). */
export function gameDrinkTally(g, id) {
  if (!g) return drinkTally();
  if (g.soiree && SD.hasSoiree(store.soirees, g.soiree)) return drinkTally(SD.entriesUpTo(SD.entriesOf(store.soirees, g.soiree), g, soireeAllGames(g.soiree), id));
  // Soirée sans registre (jamais en usage normal : la migration en crée un) : les verres des parties X01 d'avant, comme avant la 0.35.0.
  const lists = [g.drinks && g.drinks[id]];
  if (g.soiree) for (const x of store.games) if (x !== g && x.soiree === g.soiree && x.startedAt < g.startedAt) lists.push(x.drinks && x.drinks[id]);
  return drinkTally(...lists);
}

/** 0.11.2 : détail des verres de chaque joueur de la partie `g` pris avant elle dans sa soirée (parties d'avant, et
 *  verres pris hors partie avant son début) : { [joueur]: drinkTally } ou null sans soirée. 0.35.0 : lu au registre. */
export function beforeTallies(g) {
  if (!g || !g.soiree) return null;
  const out = {};
  if (SD.hasSoiree(store.soirees, g.soiree)) {
    const entries = SD.entriesBefore(SD.entriesOf(store.soirees, g.soiree), g, soireeAllGames(g.soiree));
    for (const id of g.config.players) out[id] = drinkTally(SD.ofPlayer(entries, id));
    return out;
  }
  for (const id of g.config.players) out[id] = drinkTally(...store.games.filter(x => x !== g && x.soiree === g.soiree && x.startedAt < g.startedAt).map(x => x.drinks && x.drinks[id]));
  return out;
}

/** Un verre au moins à montrer dans la partie `g` (de la partie ou de la soirée avant elle). */
export const gameDrinking = g => !!(g && ((g.drinks && Object.values(g.drinks).some(l => l.length)) || (g.drinksBefore && Object.values(g.drinksBefore).some(n => n > 0))));

// ------------------------------------------------------------------ soirée (lot 7.6)
// Une soirée regroupe des parties : ses joueurs (on en ajoute en cours de route), et leurs verres, qui continuent
// d'une partie à l'autre. Enregistrée dans les réglages (clé « soiree ») tant qu'elle dure ; chaque partie lancée
// pendant la soirée garde l'identifiant de la soirée (`soiree`) et les verres d'avant (`drinksBefore`), pour que son
// historique et sa fiche de score montrent le cumul même une fois la soirée terminée. Aucune migration.
/**
 * 0.35.0 (au chargement et après un import ; idempotent, écrit en base) :
 * 1. les anciennes parties de Cricket que la règle « à l'heure » rattache à une soirée reçoivent `soiree` en clair (jamais une
 *    partie reçue d'un ami) ;
 * 2. toute soirée connue sans registre de verres en reçoit un, reconstruit depuis les parties (engine/soireedrinks.js › migrateSoirees) ;
 *    les verres hors partie de la soirée en cours (`store.soiree.drinks`) passent dans le registre et ne sont plus alimentés.
 * Renvoie { attached, created, folded } (nombres, pour les tests).
 */
export function reconcileSoirees() {
  const out = { attached: 0, created: 0, folded: 0 };
  if (store.maquette) return out;
  const ops = [];
  // Seuls les Cricket commencés avant la première ouverture en 0.35 sont rattachés « à l'heure » : un Cricket joué hors soirée
  // après la mise à jour ne l'est jamais (l'instant est noté une fois, dans le réglage `soireeAttachUntil`, qui voyage avec la sauvegarde).
  if (!(store.settings.soireeAttachUntil > 0)) { store.settings.soireeAttachUntil = Date.now(); ops.push({ store: 'settings', key: 'display', put: { ...store.settings } }); }
  const until = store.settings.soireeAttachUntil;
  const loose = store.ckGames.filter(g => !g.owner && !g.soiree && g.startedAt < until);
  if (loose.length) {
    const map = cricketSoireeMap(store.games.filter(g => !g.owner), loose);
    for (const g of loose) {
      const sid = map.get(g.id);
      if (!sid) continue;
      g.soiree = sid;
      ops.push({ store: 'games', put: closedRecord(g, g.abandoned, g.endedAt) });
      out.attached++;
    }
  }
  const own = [...store.games, ...store.ckGames, ...store.ptGames, ...[store.current, store.ck, store.pt].filter(Boolean)].filter(g => !g.owner);
  const r = SD.migrateSoirees(store.soirees, { games: own, live: store.soiree });
  if (r.changed) {
    out.created = Object.keys(r.registry).length - Object.keys(store.soirees).length;
    store.soirees = r.registry;
    ops.push(soireesOp());
  }
  if (r.foldedLive) {
    out.folded = Object.values(store.soiree.drinks).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0);
    store.soiree = { ...store.soiree, drinks: {} };
    ops.push({ store: 'settings', key: 'soiree', put: store.soiree });
    if (!r.changed) ops.push(soireesOp());
  }
  if (ops.length) {
    write(ops);
    log('verres', `rangement des soirées : ${out.attached} partie(s) de Cricket rattachée(s), ${out.created} registre(s) créé(s), ${out.folded} verre(s) hors partie repris`);
  }
  return out;
}

const saveSoiree = () => {
  if (store.soiree && !store.maquette) store.soiree.activeAt = Date.now(); // 0.27.4 : dernière modification (clôture automatique)
  return write([store.soiree ? { store: 'settings', key: 'soiree', put: store.soiree } : { store: 'settings', del: 'soiree' }]);
};

/** Parties de la soirée en cours (historique et partie en cours). */
const soireeGames = () => {
  if (!store.soiree) return [];
  const id = store.soiree.id;
  return [...store.games, ...(store.current ? [store.current] : [])].filter(g => g.soiree === id);
};

/**
 * Lot 7.8 (dans l'appli depuis la 0.8.0) : range des parties de l'historique dans une soirée (`soireeId`), ou les en sort (null). Le
 * cumul des verres (`drinksBefore`) est recalculé dans l'ordre des parties pour chaque soirée touchée.
 * Renvoie l'identifiant de la soirée.
 */
export function setGamesSoiree(ids, soireeId) {
  // 0.35.0 : X01, Cricket, Killer et jeux de cible (toutes les parties à soi) ; lot 10 : parties reçues en lecture seule.
  const mine = [...store.games, ...store.ckGames, ...store.ptGames];
  const set = new Set(ids.filter(id => !mine.some(g => g.id === id && g.owner)));
  const touched = new Set(soireeId ? [soireeId] : []);
  for (const g of mine) {
    if (!set.has(g.id)) continue;
    if (g.soiree && g.soiree !== soireeId) {
      // 0.35.0 : les verres pris en jeu quittent le registre de l'ancienne soirée (ils restent dans la partie).
      touched.add(g.soiree);
      store.soirees = SD.takeGames(store.soirees, g.soiree, [g.id]).registry;
    }
    if (soireeId) g.soiree = soireeId; else delete g.soiree;
  }
  // 0.35.0 : et entrent dans celui de la nouvelle (sans doublon).
  if (soireeId) {
    const add = [];
    for (const g of mine) if (set.has(g.id)) for (const [p, ds] of Object.entries(g.drinks || {})) for (const d of ds) add.push({ p, t: drinkTime(d), g: g.id, ...(drinkAt(d) !== null ? { at: drinkAt(d) } : {}), ...(isPint(d) ? { v: PINT_L } : {}) });
    store.soirees = SD.addMissing(store.soirees, soireeId, add);
  }
  const changed = new Set(ids);
  for (const sid of touched) for (const g of recomputeSoiree(sid)) changed.add(g.id);
  write([...mine.filter(g => changed.has(g.id) && !g.owner).map(g => ({ store: 'games', put: closedRecord(g, g.abandoned, g.endedAt) })), soireesOp()]);
  return soireeId;
}

/** Nouvelle soirée pour des parties de l'historique (lot 7.8). */
export const newSoireeId = () => newId('s');

/** Verres d'avant chaque partie X01 d'une soirée, recalculés ; renvoie ses parties X01 (la partie en cours comprise). 0.35.0 : d'après le registre. */
function recomputeSoiree(sid) {
  const all = soireeAllGames(sid).sort((a, b) => a.startedAt - b.startedAt);
  const x01 = all.filter(g => store.games.includes(g) || g === store.current);
  if (SD.hasSoiree(store.soirees, sid)) {
    const entries = SD.entriesOf(store.soirees, sid);
    for (const g of x01) {
      const before = SD.drinksBeforeOf(entries, g, all);
      if (Object.keys(before).length) g.drinksBefore = before; else delete g.drinksBefore;
    }
    return x01;
  }
  const run = {};
  for (const g of x01) {
    const before = {};
    for (const id of g.config.players) if (run[id]) before[id] = run[id];
    if (Object.keys(before).length) g.drinksBefore = before; else delete g.drinksBefore;
    for (const [id, l] of Object.entries(g.drinks || {})) run[id] = (run[id] || 0) + unitsOf(l);
  }
  return x01;
}

const putGames = games => write([...games.map(g => (g === store.current ? { store: 'games', put: currentRecord(g) } : { store: 'games', put: closedRecord(g, g.abandoned, g.endedAt) })), soireesOp()]);

/** Met le registre en accord avec ce qui a changé dans `g.drinks` (`old` : la liste d'avant) : verres disparus retirés, nouveaux ajoutés. */
function syncGameDrinks(g, old) {
  if (!g.soiree || !SD.hasSoiree(store.soirees, g.soiree)) return;
  const key = (p, d) => `${p}|${drinkTime(d)}`;
  const now = new Map();
  for (const [p, l] of Object.entries(g.drinks || {})) for (const d of l) now.set(key(p, d), (now.get(key(p, d)) || 0) + 1);
  for (const [p, l] of Object.entries(old || {})) {
    for (const d of l) {
      const k = key(p, d);
      const n = now.get(k) || 0;
      if (n > 0) { now.set(k, n - 1); continue; }
      store.soirees = SD.removeMatching(store.soirees, g.soiree, { p, t: drinkTime(d), g: g.id }).registry;
    }
  }
  const have = new Map();
  for (const [p, l] of Object.entries(old || {})) for (const d of l) have.set(key(p, d), (have.get(key(p, d)) || 0) + 1);
  for (const [p, l] of Object.entries(g.drinks || {})) {
    for (const d of l) {
      const k = key(p, d);
      const n = have.get(k) || 0;
      if (n > 0) { have.set(k, n - 1); continue; }
      store.soirees = SD.addEntry(store.soirees, g.soiree, { p, t: drinkTime(d), g: g.id, ...(drinkAt(d) !== null ? { at: drinkAt(d) } : {}), ...(isPint(d) ? { v: PINT_L } : {}) });
    }
  }
}

/**
 * Version 0.8.1 : corrige les verres d'une partie de l'historique (détail de la partie) : `delta` +1 ajoute un verre au
 * joueur `id` (à la fin de la partie), -1 retire son dernier verre. Les cumuls de sa soirée sont recalculés.
 */
export function editGameDrinks(gameId, id, delta, pint = false) {
  const g = store.games.find(x => x.id === gameId);
  if (!g || g.owner || !g.config.players.includes(id)) return; // lot 10 : partie reçue, en lecture seule
  const list = (g.drinks && g.drinks[id]) || [];
  if (delta < 0 && !list.length) return;
  const t = list.length ? drinkTime(list[list.length - 1]) : (g.endedAt || g.startedAt);
  const rec = drinkRec(t, g.darts.length, pint);
  g.drinks = { ...(g.drinks || {}), [id]: delta > 0 ? [...list, rec] : list.slice(0, -1) };
  if (!g.drinks[id].length) delete g.drinks[id];
  // 0.35.0 : le registre suit (ajout avec la partie, ou retrait du verre de même instant).
  if (g.soiree && SD.hasSoiree(store.soirees, g.soiree)) {
    store.soirees = delta > 0 ? SD.addEntry(store.soirees, g.soiree, { p: id, ...rec, g: g.id }) : SD.removeMatching(store.soirees, g.soiree, { p: id, t: drinkTime(list[list.length - 1]), g: g.id }).registry;
  }
  logDrink(delta > 0 ? '+1 (détail de la partie)' : '-1 (détail de la partie)', id, g.soiree, delta > 0 ? rec : list[list.length - 1], g.id);
  putGames(g.soiree ? recomputeSoiree(g.soiree) : [g]);
}

/**
 * Version 0.8.1 : verres « resaisis à chaque partie » (avant le mode soirée, il fallait reprendre dans chaque partie les
 * verres des parties d'avant). Pour chaque joueur, dans l'ordre des parties de la soirée : verres de la partie = verres
 * saisis − verres saisis dans sa partie précédente (on garde les derniers saisis) ; s'il en a saisi moins que la fois
 * d'avant, ils comptent tous (il a repris de zéro). Rien n'est enregistré : { id: { before, after } } par joueur et les
 * nouvelles listes par partie.
 */
export function cumulativeDrinksFix(sid) {
  const games = store.games.filter(g => g.soiree === sid).sort((a, b) => a.startedAt - b.startedAt);
  const prev = {};
  const lists = new Map();
  const totals = {};
  for (const g of games) {
    const out = {};
    for (const id of g.config.players) {
      const list = (g.drinks && g.drinks[id]) || [];
      const p = prev[id] || 0;
      const keep = list.length >= p ? list.slice(p) : list;
      if (keep.length) out[id] = keep;
      totals[id] = totals[id] || { before: 0, after: 0 };
      totals[id].before += unitsOf(list);
      totals[id].after += unitsOf(keep);
      prev[id] = list.length;
    }
    lists.set(g.id, out);
  }
  return { totals, lists };
}

/** Applique la correction « resaisis à chaque partie » (annulable : les verres d'avant restent dans `drinksRaw`). */
export function applyCumulativeFix(sid) {
  const { lists } = cumulativeDrinksFix(sid);
  for (const g of store.games) {
    if (!lists.has(g.id) || g.drinksRaw) continue;
    g.drinksRaw = g.drinks || {};
    const d = lists.get(g.id);
    if (Object.keys(d).length) g.drinks = d; else delete g.drinks;
    syncGameDrinks(g, g.drinksRaw);
  }
  putGames(recomputeSoiree(sid));
}

/** Annule la correction « resaisis à chaque partie » d'une soirée. */
export function undoCumulativeFix(sid) {
  for (const g of store.games) {
    if (g.soiree !== sid || !g.drinksRaw) continue;
    const old = g.drinks;
    if (Object.keys(g.drinksRaw).length) g.drinks = g.drinksRaw; else delete g.drinks;
    delete g.drinksRaw;
    syncGameDrinks(g, old);
  }
  putGames(recomputeSoiree(sid));
}

/** La correction « resaisis à chaque partie » a été faite sur cette soirée. */
export const cumulativeFixed = sid => store.games.some(g => g.soiree === sid && g.drinksRaw);

/**
 * 0.11.2 (Guillaume : « personne ne paie sa tournée ») : verres notés à plusieurs joueurs d'une partie au même instant,
 * à la milliseconde près — TOURNÉE SERVIE, gage d'un défi « tournée » ou « les autres boivent », et « UN VERRE POUR
 * TOUS » des versions d'avant (depuis la 0.11.2, chacun a son instant). Rien n'est enregistré : { groups, totals } —
 * groups = [{ game, n (rang de la partie dans la soirée), t, ids, pint }], totals = { [joueur]: { before, after } }
 * (drinkTally).
 */
export function tourneeDrinks(sid) {
  const games = store.games.filter(g => g.soiree === sid).sort((a, b) => a.startedAt - b.startedAt);
  // 0.28.1 : le numéro d'une partie est celui du tableau de bord : X01 et Cricket de la soirée ensemble, sans les coquilles.
  const chrono = [...games, ...(cricketBySoiree(store.games, store.ckGames).get(sid) || [])].filter(g => !isShell(g)).sort((a, b) => a.startedAt - b.startedAt);
  const groups = [];
  const all = {}, removed = {};
  games.forEach((g, i) => {
    const byT = new Map();
    for (const [id, list] of Object.entries(g.drinks || {})) {
      (all[id] = all[id] || []).push(...list);
      for (const d of list) { const t = drinkTime(d); if (!byT.has(t)) byT.set(t, new Map()); byT.get(t).set(id, d); }
    }
    if (g.drinksTournee) return; // déjà corrigée
    for (const [t, m] of byT) {
      if (m.size < 2) continue;
      groups.push({ game: g.id, n: chrono.indexOf(g) + 1 || i + 1, t, ids: [...m.keys()], pint: [...m.values()].some(isPint) });
      for (const [id, d] of m) (removed[id] = removed[id] || []).push(d);
    }
  });
  const totals = {};
  for (const id of Object.keys(removed)) {
    const gone = new Set(removed[id]);
    totals[id] = { before: drinkTally(all[id]), after: drinkTally(all[id].filter(d => !gone.has(d))) };
  }
  return { groups, totals };
}

/** Retire les tournées notées d'une soirée (annulable : les verres retirés restent dans `drinksTournee`). */
export function applyTourneeFix(sid) {
  const { groups } = tourneeDrinks(sid);
  for (const grp of groups) {
    const g = store.games.find(x => x.id === grp.game);
    g.drinksTournee = { ...(g.drinksTournee || {}) };
    const oldDrinks = g.drinks;
    g.drinks = { ...(g.drinks || {}) };
    for (const id of grp.ids) {
      const list = g.drinks[id] || [];
      const out = list.filter(d => drinkTime(d) === grp.t);
      g.drinksTournee[id] = [...(g.drinksTournee[id] || []), ...out];
      const keep = list.filter(d => drinkTime(d) !== grp.t);
      if (keep.length) g.drinks[id] = keep; else delete g.drinks[id];
    }
    if (!Object.keys(g.drinks).length) delete g.drinks;
    syncGameDrinks(g, oldDrinks);
  }
  if (groups.length) putGames(recomputeSoiree(sid));
}

/** Remet les tournées retirées d'une soirée. */
export function undoTourneeFix(sid) {
  let any = false;
  for (const g of store.games) {
    if (g.soiree !== sid || !g.drinksTournee) continue;
    const oldDrinks = g.drinks;
    g.drinks = { ...(g.drinks || {}) };
    for (const [id, list] of Object.entries(g.drinksTournee)) {
      g.drinks[id] = [...(g.drinks[id] || []), ...list].sort((a, b) => ((drinkAt(a) ?? 0) - (drinkAt(b) ?? 0)) || (drinkTime(a) - drinkTime(b)));
    }
    if (!Object.keys(g.drinks).length) delete g.drinks;
    delete g.drinksTournee;
    syncGameDrinks(g, oldDrinks);
    any = true;
  }
  if (any) putGames(recomputeSoiree(sid));
}

/** Des tournées notées ont été retirées de cette soirée. */
export const tourneeFixed = sid => store.games.some(g => g.soiree === sid && g.drinksTournee);

/** Débute une soirée avec ces joueurs (une soirée précédente est terminée). */
export function startSoiree(players, now = Date.now()) {
  store.soiree = { id: newId('s'), startedAt: now, players: [...new Set(players)], drinks: {} };
  store.setupDraft = null; // « Nouvelle partie » reprendra les joueurs de la soirée
  saveSoiree();
  return store.soiree;
}

const hasDrinks = d => !!d && typeof d === 'object' && Object.values(d).some(l => Array.isArray(l) && l.length);
const sortAt = list => list.sort((a, b) => (a.at ?? 0) - (b.at ?? 0));

/**
 * Parties closes pouvant accueillir les verres d'une soirée, la plus récente d'abord : les parties X01 de la soirée (le tableau
 * de bord et l'alcoolémie les lisent) ; à défaut, les parties de Cricket de la soirée (0.27.5 : elles gardent les verres
 * comme avant la 0.27.4, rien ne se perd même si le tableau de bord ne les montre pas). `since` : début de la soirée (ou
 * une borne approchée quand la soirée n'existe plus).
 */
function hostsFor(sid, since) {
  const byRecent = (a, b) => b.startedAt - a.startedAt;
  const x01 = sid ? store.games.filter(g => !g.owner && g.soiree === sid && !isCricket(g)).sort(byRecent) : [];
  if (x01.length) return x01;
  return store.ckGames.filter(g => !g.owner && g.startedAt >= since).sort(byRecent);
}
/** Hôte des verres d'un joueur : sa dernière partie X01 de la soirée, sinon la dernière partie X01 de la soirée (spectateur). */
const hostFor = (hosts, id) => hosts.find(g => g.config.players.includes(id)) || hosts[0] || null;

/** Verres de `list` rangés dans la partie close `g` (à la place `at` = sa fin, pintes gardées). */
function putDrinksInto(g, id, list) {
  const at = g.darts.length;
  const moved = list.map(d => (typeof d === 'number' ? { t: d, at } : { ...d, at }));
  g.drinks = { ...(g.drinks || {}), [id]: sortAt([...moved, ...((g.drinks && g.drinks[id]) || [])]) };
}

/**
 * Fin de soirée sans écrire (0.27.4) : met l'état en mémoire à jour et renvoie { ops, report } ; `report` = ce qu'il faut
 * pour rouvrir : { soiree (copie d'avant), claims }. 0.35.0 : plus aucun verre n'est déplacé (le registre garde tout, la
 * fin n'est jamais refusée) ; `claims` reste là pour les avis d'avant (toujours vide aujourd'hui).
 */
function endSoireeCore() {
  const s = store.soiree;
  const ops = [];
  let report = null;
  if (s) {
    const before = soireeRecord(JSON.parse(JSON.stringify(s)));
    report = { soiree: before, claims: [] };
  }
  store.soiree = null;
  store.setupDraft = null;
  ops.push({ store: 'settings', del: 'soiree' });
  return { ops, report };
}

/** Termine la soirée : les parties gardent leurs verres et le registre de la soirée reste ; rien n'est effacé, rien n'est
 *  refusé. Une seule transaction ; renvoie de quoi la rouvrir. */
export function endSoiree() {
  const core = endSoireeCore();
  write(core.ops);
  return core.report;
}

/** Ajoute des joueurs à la soirée en cours (ceux qui y sont déjà ne bougent pas). */
export function joinSoiree(ids) {
  const s = store.soiree;
  if (!s) return;
  const add = ids.filter(id => !s.players.includes(id));
  if (!add.length) return;
  s.players = [...s.players, ...add];
  saveSoiree();
}

/** Retire un joueur de la soirée (ses verres restent comptés s'il revient). */
export function leaveSoiree(id) {
  const s = store.soiree;
  if (!s || !s.players.includes(id)) return;
  s.players = s.players.filter(x => x !== id);
  saveSoiree();
}

/** 0.35.0 : les verres d'une soirée (en cours ou close) par son identifiant, lus au registre : { [joueur]: [{ p, t, v?, g?, at?, found? }] }. */
export const soireeDrinkLists = sid => SD.byPlayer(SD.entriesOf(store.soirees, sid));

/** 0.35.0 : tous les verres d'une soirée par son identifiant (ordre du registre). */
export const soireeDrinkEntries = sid => [...SD.entriesOf(store.soirees, sid)];

/** 0.35.0 : comptes d'une soirée par identifiant (soirée close comprise) : { [joueur]: { units, glasses, pints, liters } }. */
export const soireeDrinkTallies = sid => SD.tallyByPlayer(SD.entriesOf(store.soirees, sid));

/** 0.35.0 : total des verres d'une soirée par identifiant, en détail ({ units, glasses, pints, liters }). */
export const soireeDrinkTotal = sid => drinkTally(SD.entriesOf(store.soirees, sid));

/** Verres du joueur depuis le début de la soirée en cours (hors partie, et dans chaque partie de la soirée), en verres de 25 cl. */
export function soireeDrinks(id) {
  const s = store.soiree;
  if (!s) return 0;
  return unitsOf(SD.ofPlayer(SD.entriesOf(store.soirees, s.id), id));
}

/** 0.8.2 : détail des verres du joueur dans la soirée en cours ({ units, glasses, pints, liters }). */
export function soireeDrinkTally(id) {
  const s = store.soiree;
  return s ? SD.tallyOf(SD.entriesOf(store.soirees, s.id), id) : drinkTally();
}

/** Total des verres de la soirée (les joueurs de la soirée), en détail (0.11.2 : verres de 25 cl et pintes à part). */
export const soireeTotal = () => (store.soiree ? drinkTally(SD.entriesOf(store.soirees, store.soiree.id)) : drinkTally());

/** La partie en cours appartient à la soirée en cours et `id` y joue : les verres vont aussi dans la partie. */
const inSoireeGame = id => !!(store.soiree && store.current && store.current.soiree === store.soiree.id && store.current.config.players.includes(id));

/** Un verre de plus pour `id` depuis l'écran Soirée ou le bouton verre : dans la partie X01 en cours s'il y joue (registre et
 *  partie), sinon au registre seul (hors partie). */
export function soireeAddDrink(id, now = Date.now(), pint = false) {
  const s = store.soiree;
  if (!s) return;
  if (inSoireeGame(id)) { addDrink(id, now, pint); saveSoiree(); return; }
  const rec = drinkRec(now, null, pint);
  store.soirees = SD.addEntry(store.soirees, s.id, { p: id, ...rec });
  logDrink('+1', id, s.id, rec, null);
  write([soireesOp()]);
  saveSoiree();
}

/** Retire le dernier verre de `id` dans la soirée en cours : la dernière entrée de son registre ; si elle est dans une partie,
 *  elle en est aussi retirée (en cours ou close) et les verres d'avant des parties suivantes sont recalculés. */
export function soireeRemoveDrink(id) {
  const s = store.soiree;
  if (!s) return;
  const { registry, removed } = SD.removeLast(store.soirees, s.id, id);
  if (!removed) return;
  store.soirees = registry;
  logDrink('-1', id, s.id, removed, removed.g || null);
  const g = removed.g ? soireeAllGames(s.id).find(x => x.id === removed.g) : null;
  if (g) {
    const list = (g.drinks && g.drinks[id]) || [];
    let i = -1;
    for (let k = list.length - 1; k >= 0; k--) if (drinkTime(list[k]) === removed.t) { i = k; break; }
    if (i >= 0) {
      const rest = list.filter((_, k) => k !== i);
      g.drinks = { ...g.drinks, [id]: rest };
      if (!rest.length) delete g.drinks[id];
    }
  }
  // Même sans partie (verre hors partie ou retrouvé) : les verres d'avant des parties suivantes dépendent du registre.
  const touched = recomputeSoiree(s.id);
  write([
    ...[...new Set([...touched, ...(g ? [g] : [])])].map(x => (x === store.current || x === store.ck || x === store.pt ? { store: 'games', put: currentRecord(x) } : { store: 'games', put: closedRecord(x, x.abandoned, x.endedAt) })),
    soireesOp(),
  ]);
  saveSoiree();
}

/** Alcoolémie estimée (g/L) du joueur maintenant : ses verres des 24 dernières heures, toutes parties confondues. */
export function playerBac(id, now = Date.now()) {
  return bac(drinkTimes([...(store.current ? [store.current] : []), ...store.games], id, now), now);
}

/** Ordre « tiré au sort » : en soirée il suit le classement de la soirée (engine/order.js), sinon vrai tirage. */
// En ligne (un joueur d'un autre téléphone) : vrai tirage, la soirée de l'hôte ne vaut pas pour les invités.
// Cricket de la soirée en cours : rattaché par le temps (lancé depuis le début de la soirée), même sans X01 rangé.
// 0.35.0 : classement tous jeux de la soirée (X01, Cricket, Killer, jeux de cible), lu par `g.soiree` comme le tableau de bord.
function soireeRanking() {
  const sid = store.soiree.id;
  const of = list => list.filter(g => !g.owner && g.soiree === sid);
  const pt = of(store.ptGames);
  return rankAll(of(store.games), of(store.ckGames), pt.filter(g => g.config.game === 'killer'), pt.filter(g => g.config.game === 'cible'));
}
function orderFor(players) {
  if (!store.soiree || players.some(id => playerById(id).remote)) return shuffled(players);
  return soireeOrder(players, soireeRanking());
}
/** Vrai si l'ordre « tiré au sort » suivra le classement de la soirée (au moins un joueur classé). */
export const soireeOrderActive = () => !!store.soiree && soireeRanking().length > 0;

/** Démarre une partie (la précédente, s'il y en a une, est d'abord rangée : abandonnée si elle n'était pas finie). */
export function startGame(setup) {
  if (store.current) archiveCurrent(currentState().status !== STATUS.FINISHED);
  if (store.ck) archiveCk(ckState().status !== 'finished'); // lot 10 : une seule partie en cours
  if (store.pt) archivePt(ptState().status !== 'finished');
  // Lot 7 : ordre tiré au sort au lancement (`shuffle`) et jouer jusqu'au bout (`playOn`, 3 joueurs ou plus). Les derniers
  // réglages gardent l'ordre choisi ; seule la partie prend l'ordre tiré. Rien à migrer : réglages absents = valeurs par
  // défaut (tirage OUI, jusqu'au bout NON).
  const players = setup.shuffle ? orderFor(setup.players) : [...setup.players];
  const config = { startScore: setup.startScore, outMode: setup.outMode, legsToWin: setup.legsToWin, players };
  if (setup.playOn && players.length > 2) config.playOn = true;
  // Lot 9 : handicap (un score de départ par joueur, dans l'ordre de la partie).
  if (setup.handicap && setup.starts) {
    const starts = players.map(id => setup.starts[id] || setup.startScore);
    if (starts.some(v => v !== setup.startScore)) config.starts = starts;
  }
  store.lastSetup = { players: [...setup.players], startScore: setup.startScore, outMode: setup.outMode, legsToWin: setup.legsToWin,
    // REVANCHE (ni l'un ni l'autre donné) garde les préférences d'avant
    shuffle: setup.shuffle ?? store.lastSetup?.shuffle ?? true, playOn: setup.playOn ?? store.lastSetup?.playOn ?? false,
    handicap: setup.handicap ?? store.lastSetup?.handicap ?? false, starts: { ...(setup.starts ?? store.lastSetup?.starts ?? {}) },
    defis: setup.defis ?? store.lastSetup?.defis ?? 'non', game: 'x01', ckMode: store.lastSetup?.ckMode ?? 'points', ...(store.lastSetup?.cibleExercise ? { cibleExercise: store.lastSetup.cibleExercise } : {}) };
  store.current = { id: newId('g'), config, darts: [], startedAt: Date.now(), validated: 0, ui: freshUi() };
  // Lot 7.6 : l'ordre tiré est noté dans la partie, pour que la REVANCHE tire de nouveau au sort.
  if (setup.shuffle && players.length > 1) store.current.shuffled = true;
  // Lot 7.6 : soirée en cours. Les joueurs de la partie la rejoignent ; la partie garde leurs verres d'avant.
  if (store.soiree) {
    joinSoiree(players);
    store.current.soiree = store.soiree.id;
    // 0.35.0 : les verres hors partie restent au registre de la soirée (plus de déplacement dans la partie) ; la partie
    // garde seulement le cumul d'avant (`drinksBefore`), calculé depuis le registre.
    const before = SD.drinksBeforeOf(SD.entriesOf(store.soirees, store.soiree.id), store.current, soireeAllGames(store.soiree.id));
    if (Object.keys(before).length) store.current.drinksBefore = before;
  }
  // Lot 9 : défis de soirée (tirés au sort pendant la partie, voir engine/defis.js).
  if (setup.defis === 'parfois' || setup.defis === 'souvent') { store.current.defis = setup.defis; store.current.defiSet = DEFI_SET; } // lot 7.8 : 14 défis
  // Ordre tiré : « À TOI, PSEUDO » annonce le premier à lancer.
  if (setup.shuffle && players.length > 1) store.current.ui.announce = 0;
  write([{ store: 'games', put: currentRecord(store.current) }, { store: 'settings', key: 'lastSetup', put: store.lastSetup }]);
  return store.current;
}

/**
 * État d'affichage de la partie en cours (non enregistré) : multiplicateur armé, menu pause et confirmation,
 * panneau cible + historique ouvert ('board' | null), correction d'une fléchette en cours (`fix`), vue de la cible agrandie ('visit' | 'leg'), annonce du joueur suivant (rang), glissement du bandeau,
 * loupe figée du sommaire ({ x, y }), `frozen` : annonce figée (sommaire de maquette).
 */
/** Copie mélangée (Fisher-Yates sans biais, hasard du téléphone : engine/shuffle.js, vérifié au lot 7.8). */
export { shuffled };

export const freshUi = () => ({ mult: 1, pause: false, confirm: false, panel: null, boardView: 'visit', announce: null, slide: false, loupe: null, frozen: false, fix: null, cele: null, drinks: false });

export const currentState = () => (store.current ? computeState(store.current.config, store.current.darts) : null);

/** Fin de manche pas encore validée (MANCHE SUIVANTE) : l'écran de fin de manche sert de validation. */
export function legEndPending() {
  const s = currentState();
  return !!(s && s.status === STATUS.PLAYING && s.lastEvent === EVENTS.LEG_WON && store.current.validated !== s.dartCount);
}

/** Où reprendre la partie en cours : jeu, fin de manche (pas encore validée) ou fin de partie. */
export function resumeRoute() {
  if (store.ck) return ckState().status === 'finished' ? '#/cricket/fin' : '#/cricket';
  if (store.pt) return `#/${store.pt.config.game}${ptState().status === 'finished' ? '/fin' : ''}`;
  const s = currentState();
  if (!s) return '#/';
  if (s.status === STATUS.FINISHED) return '#/fin';
  return legEndPending() ? '#/manche' : '#/jeu';
}

/** Range la partie en cours dans l'historique (finie ou abandonnée) et la retire. Sans fléchette, elle est oubliée. */
export function archiveCurrent(abandoned) {
  const g = store.current;
  if (!g) return;
  store.current = null;
  const s = computeState(g.config, g.darts);
  if (g.darts.length && (abandoned || s.status === STATUS.FINISHED)) {
    const rec = closedRecord(g, abandoned && s.status !== STATUS.FINISHED, s.status === STATUS.FINISHED ? endOf(g) : Date.now());
    store.games.unshift(rec);
    write([{ store: 'games', put: rec }]);
    closed();
  } else {
    // Lot 7.6 : partie sans fléchette effacée ; ses verres restent à la soirée (0.35.0 : au registre, sans la partie).
    if (g.soiree && SD.hasSoiree(store.soirees, g.soiree)) {
      store.soirees = SD.detachGame(store.soirees, g.soiree, g.id);
      write([{ store: 'games', del: g.id }, soireesOp()]);
      return;
    } else if (hasDrinks(g.drinks)) {
      // 0.27.4 : la soirée est close (fin manuelle ou clôture automatique) ou il n'y en a pas : les verres de la partie vide
      // vont dans la dernière partie X01 de la soirée ; sans hôte, la partie vide est rangée abandonnée AVEC ses verres
      // (jamais supprimée : aucun verre n'est perdu).
      const hosts = g.soiree ? hostsFor(g.soiree, g.startedAt - 6 * 3600e3) : []; // soirée déjà close : borne approchée pour le repli Cricket
      const ops = [];
      const touched = [];
      const left = {};
      for (const [id, list] of Object.entries(g.drinks)) {
        if (!Array.isArray(list) || !list.length) continue;
        const host = hostFor(hosts, id);
        if (!host) { left[id] = list; continue; }
        putDrinksInto(host, id, list);
        if (!touched.includes(host)) touched.push(host);
      }
      for (const h of touched) ops.push({ store: 'games', put: closedRecord(h, h.abandoned, h.endedAt) });
      if (Object.keys(left).length) {
        const rec = closedRecord({ ...g, drinks: left }, true, Date.now());
        store.games.unshift(rec);
        ops.push({ store: 'games', put: rec });
      } else ops.push({ store: 'games', del: g.id });
      write(ops);
      return;
    }
    write([{ store: 'games', del: g.id }]);
  }
}

// ------------------------------------------------------------------ suppression de parties (lot 3)
/**
 * Supprime des parties de l'historique, en une seule transaction. Les stats se recalculent d'elles-mêmes (elles ne
 * sont jamais stockées) ; les joueurs, et leurs photos d'avatar, ne sont jamais touchés. Renvoie le nombre supprimé.
 */
export function deleteGames(ids) {
  // Lot 10 : une partie reçue d'un ami (owner) ne se supprime pas ici ; les miennes, déjà parties en ligne, sont
  // notées pour disparaître aussi chez les amis (étape 4).
  const owned = new Set([...store.games, ...store.ckGames].filter(g => g.owner).map(g => g.id));
  const ptBefore = store.ptGames.length;
  const gone = new Set(ids.filter(id => !owned.has(id)));
  noteDeleted([...gone]);
  const before = store.games.length;
  const ckBefore = store.ckGames.length;
  store.games = store.games.filter(g => !gone.has(g.id));
  store.ckGames = store.ckGames.filter(g => !gone.has(g.id));
  store.ptGames = store.ptGames.filter(g => !gone.has(g.id));
  // 0.35.0 : les verres pris dans ces parties restent à leur soirée (sans la partie).
  let regChanged = false;
  for (const sid of Object.keys(store.soirees)) for (const gid of gone) { const n = SD.detachGame(store.soirees, sid, gid); if (n !== store.soirees) { store.soirees = n; regChanged = true; } }
  write([...gameDeletionOps([...gone]), ...(regChanged ? [soireesOp()] : [])]);
  return before - store.games.length + ckBefore - store.ckGames.length + ptBefore - store.ptGames.length;
}

/** Supprime la partie en cours (partie d'essai) : elle n'entre pas dans l'historique. */
export function deleteCurrent() {
  const g = store.current;
  if (!g) return;
  store.current = null;
  noteDeleted([g.id]); // 0.26.0 : déjà envoyée si elle a été finie (puis rouverte par ANNULER)
  const reg = g.soiree ? SD.detachGame(store.soirees, g.soiree, g.id) : store.soirees; // 0.35.0 : ses verres restent à la soirée
  const regChanged = reg !== store.soirees;
  store.soirees = reg;
  write([...gameDeletionOps([g.id]), ...(regChanged ? [soireesOp()] : [])]);
}

// ------------------------------------------------------------------ sauvegarde : export / import (lot 3)
/** Sauvegarde complète de ce qui est sur le téléphone (src/data/backup.js). */
export function exportBackup(app) {
  const display = { ...store.settings };
  const b = makeBackup({ players: store.players, games: [...store.games, ...store.ckGames, ...store.ptGames], current: store.current || store.ck || store.pt, display, lastSetup: store.lastSetup,
    trainings: store.trainings, training: store.tr, dartSets: store.dartSets, soiree: store.soiree, trSetup: store.trSetup, armory: store.armory, soirees: store.soirees },
  { app, dbVersion: store.db.version });
  // Lot 9.5 (B) : journal de débogage joint si la case est cochée (texte ; ignoré à l'import).
  if (store.settings.journalInBackup !== false && store.settings.journal !== false) b.journal = journalText(`Strela v${app}`);
  return b;
}

/**
 * Importe une sauvegarde vérifiée (parseBackup) : 'replace' (tout remplacer) ou 'merge' (ajouter ce qui manque).
 * Une seule transaction ; l'état en mémoire suit. Renvoie les chiffres de l'import.
 */
const localData = () => ({ players: store.players, games: [...store.games, ...store.ckGames, ...store.ptGames], current: store.current || store.ck || store.pt, display: { ...store.settings }, lastSetup: store.lastSetup,
  trainings: store.trainings, training: store.tr, dartSets: store.dartSets, armory: store.armory, soirees: store.soirees });

/** Chiffres d'un import avant de le faire (texte des confirmations). */
export const importCounts = (backup, mode) => importPlan(localData(), backup, mode).counts;

export function applyImport(backup, mode) {
  const local = localData();
  const plan = importPlan(local, backup, mode);
  store.players = plan.state.players.map(p => ({ ...p }));
  store.games = plan.state.games.filter(g => !isCricket(g) && !isParty(g));
  store.ckGames = plan.state.games.filter(isCricket);
  store.ptGames = plan.state.games.filter(isParty);
  const cur = plan.state.current
    ? (plan.state.current === local.current ? local.current : { ...plan.state.current, ui: isCricket(plan.state.current) ? freshCkUi() : isParty(plan.state.current) ? freshPtUi() : freshUi() })
    : null;
  store.current = cur && !isCricket(cur) && !isParty(cur) ? cur : null;
  store.ck = cur && isCricket(cur) ? cur : null;
  store.pt = cur && isParty(cur) ? cur : null;
  store.lastSetup = plan.state.lastSetup || null;
  store.setupDraft = null;
  store.draft = null;
  // Lot 8 : entraînement
  store.trainings = [...plan.state.trainings].sort((a, b) => b.startedAt - a.startedAt);
  store.tr = plan.state.training ? (plan.state.training === local.training ? local.training : { ...plan.state.training, ui: freshTrUi() }) : null;
  store.dartSets = [...plan.state.dartSets];
  store.armory = armoryRecord(plan.state.armory);
  store.trDraft = null;
  if (plan.state.soiree) store.soiree = plan.state.soiree; // lot 8 du 23/11 : soirée en cours de la sauvegarde
  store.soirees = plan.state.soirees || {}; // 0.35.0 : registre des verres (remplacé, ou fusionné)
  if (mode === 'replace') store.autoNotices = []; // 0.27.4 : les avis de clôture (et leur copie de soirée) ne valent plus pour les données remplacées
  if (plan.state.trSetup) store.trSetup = cleanTrSetup(plan.state.trSetup);
  Object.assign(store.settings, plan.state.display);
  if (mode === 'replace' && !('profile' in plan.state.display)) delete store.settings.profile;
  if (!store.maquette) mirrorSettings();
  write(plan.ops);
  // Lot 10 : parties reçues de la sauvegarde rangées comme au chargement ; celles des amis seront reçues de nouveau
  // (REMPLACER TOUT a vidé la base : tout est redemandé à la synchronisation suivante).
  if (mode === 'replace') { store.friendGames = []; store.friendTrainings = []; saveCloudKey('cloudSync', { ...(store.cloudSync || {}), friendsKey: '' }); }
  partitionReceived();
  reconcileSoirees(); // 0.35.0 : Cricket des anciennes soirées rattaché, verres des soirées sans registre retrouvés
  return plan.counts;
}

// ------------------------------------------------------------------ suppression d'un joueur
/** Le joueur est-il dans la partie en cours ? (il ne peut alors pas être supprimé) */
export const inCurrentGame = id => !!((store.current && store.current.config.players.includes(id)) || (store.ck && store.ck.config.players.includes(id)) || (store.pt && store.pt.config.players.includes(id)));

/** Parties gardées (anonymisées) et effacées si l'on supprime ce joueur. */
export const deletionPreview = id => deletionImpact([...store.games, ...store.ckGames, ...store.ptGames], id);

/** Supprime un joueur (fiche, stats) ; ses parties avec d'autres restent, anonymisées. Une seule transaction. */
export function deletePlayer(id) {
  if (inCurrentGame(id)) return false;
  const before = [...store.games, ...store.ckGames, ...store.ptGames];
  const r = removePlayer(store.players, before, id);
  // 0.35.0 : ses verres du registre prennent le même nom anonyme que dans ses parties (rang dans la première partie de la soirée) ; sans partie, ils sont retirés.
  let regChanged = false;
  for (const sid of Object.keys(store.soirees)) {
    if (!SD.entriesOf(store.soirees, sid).some(e => e.p === id)) continue;
    const first = before.filter(g => g.soiree === sid && g.config.players.includes(id)).sort((a, b) => a.startedAt - b.startedAt)[0];
    const only = { [sid]: store.soirees[sid] };
    const next = first ? SD.rewireDrinks(only, id, deletedId(first.config.players.indexOf(id))) : SD.dropPlayer(only, id);
    store.soirees = { ...store.soirees, ...next };
    regChanged = true;
  }
  store.players = r.players;
  store.games = r.games.filter(g => !isCricket(g) && !isParty(g));
  store.ckGames = r.games.filter(isCricket);
  store.ptGames = r.games.filter(isParty);
  if (store.lastSetup) store.lastSetup = { ...store.lastSetup, players: store.lastSetup.players.filter(p => p !== id) };
  if (store.setupDraft) store.setupDraft.players = store.setupDraft.players.filter(p => p !== id);
  write([...deletionOps(id, r, store.lastSetup), ...(regChanged ? [soireesOp()] : [])]);
  return true;
}

// ------------------------------------------------------------------ réglages
// La base fait foi ; une copie de thème et mode nuit reste dans localStorage, lue par index.html avant l'affichage
// (pas d'éclair de la mauvaise couleur au lancement). Sommaire de maquette : lus là, jamais écrits.
const KEYS = { theme: 'strela.theme', night: 'strela.night', vibrate: 'strela.vibrate', anim: 'strela.anim', sound: 'strela.sound', voice: 'strela.voice', autoUpdate: 'strela.autoUpdate', autoBackup: 'strela.autoBackupOn' };

export function loadSettings() {
  try {
    const t = localStorage.getItem(KEYS.theme);
    if (t === 'dark' || t === 'light' || t === 'auto') store.settings.theme = t;
    store.settings.night = localStorage.getItem(KEYS.night) === '1';
    store.settings.vibrate = localStorage.getItem(KEYS.vibrate) !== '0';
    store.settings.anim = localStorage.getItem(KEYS.anim) !== '0';
    store.settings.sound = localStorage.getItem(KEYS.sound) !== '0';
    store.settings.voice = localStorage.getItem(KEYS.voice) !== '0';
    store.settings.autoUpdate = localStorage.getItem(KEYS.autoUpdate) !== '0';
    store.settings.autoBackup = localStorage.getItem(KEYS.autoBackup) !== '0';
  } catch (e) { /* stockage indisponible : réglages par défaut */ }
}

function mirrorSettings() {
  try {
    for (const [k, v] of Object.entries(store.settings)) if (KEYS[k]) localStorage.setItem(KEYS[k], typeof v === 'boolean' ? (v ? '1' : '0') : v);
  } catch (e) { /* tant pis : seul l'éclair au lancement en dépend */ }
}

export function saveSetting(key, value) {
  store.settings[key] = value;
  if (store.maquette) return;
  mirrorSettings();
  write([{ store: 'settings', key: 'display', put: { ...store.settings } }]);
}

/** Lot 10 : connexion et état de la synchronisation (réglages « cloudAuth », « cloudSync », jamais exportés). */
export function saveCloudKey(key, value) {
  if (key !== 'cloudAuth' && key !== 'cloudSync') return Promise.resolve();
  store[key] = value;
  if (store.maquette) return Promise.resolve();
  return write([value === null ? { store: 'settings', del: key } : { store: 'settings', key, put: value }]);
}

/** Le téléphone demande moins d'animations (réglage d'accessibilité) : les animations sont coupées d'office. */
export const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
export const animationsOn = () => store.settings.anim && !reducedMotion();

// ------------------------------------------------------------------ Cricket (lot 10)
/** État d'affichage d'une partie de Cricket (non enregistré) : multiplicateur armé, menu pause, présentation. */
export const freshCkUi = () => ({ mult: 1, pause: false, confirm: false, layout: null });

export const ckState = () => (store.ck ? computeCricket(store.ck.config, store.ck.darts) : null);

/** Enregistre la partie de Cricket en cours (à chaque fléchette, ANNULER, VALIDER). */
export function saveCk() {
  if (!store.ck) return;
  let done = false;
  try { done = ckState().status === 'finished'; } catch (e) { /* */ }
  stampFinish(store.ck, done);
  write([{ store: 'games', put: currentRecord(store.ck) }]);
}

/** Démarre un Cricket ({ players, ckMode, legsToWin, shuffle }) ; la partie en cours (X01 ou Cricket) est d'abord rangée. */
export function startCricket(setup) {
  if (store.current) archiveCurrent(currentState().status !== STATUS.FINISHED);
  if (store.ck) archiveCk(ckState().status !== 'finished');
  if (store.pt) archivePt(ptState().status !== 'finished');
  const players = setup.shuffle ? orderFor(setup.players) : [...setup.players];
  const mode = ['points', 'sans', 'cutthroat'].includes(setup.ckMode) ? setup.ckMode : 'points';
  const config = { game: 'cricket', players, mode, legsToWin: setup.legsToWin || 1 };
  store.lastSetup = { ...(store.lastSetup || { startScore: 501, outMode: 'double' }), players: [...setup.players], legsToWin: setup.legsToWin || 1,
    shuffle: setup.shuffle ?? store.lastSetup?.shuffle ?? true, game: 'cricket', ckMode: mode };
  store.ck = { id: newId('g'), config, darts: [], startedAt: Date.now(), validated: 0, ui: freshCkUi() };
  if (setup.shuffle && players.length > 1) store.ck.shuffled = true;
  // 0.35.0 : une partie lancée pendant une soirée en fait partie (ses joueurs rejoignent la soirée).
  if (store.soiree) { joinSoiree(players); store.ck.soiree = store.soiree.id; }
  write([{ store: 'games', put: currentRecord(store.ck) }, { store: 'settings', key: 'lastSetup', put: store.lastSetup }]);
  return store.ck;
}

/** Range la partie de Cricket en cours (finie ou abandonnée) ; sans fléchette, elle est oubliée. */
export function archiveCk(abandoned) {
  const g = store.ck;
  if (!g) return;
  store.ck = null;
  const s = computeCricket(g.config, g.darts);
  if (g.darts.length && (abandoned || s.status === 'finished')) {
    const rec = closedRecord(g, abandoned && s.status !== 'finished', s.status === 'finished' ? endOf(g) : Date.now());
    store.ckGames.unshift(rec);
    write([{ store: 'games', put: rec }]);
    closed();
  } else {
    write([{ store: 'games', del: g.id }]);
  }
}

/** Supprime la partie de Cricket en cours (partie d'essai). */
export function deleteCk() {
  const g = store.ck;
  if (!g) return;
  store.ck = null;
  noteDeleted([g.id]); // 0.26.0 : déjà envoyée si elle a été finie (puis rouverte par ANNULER)
  write(gameDeletionOps([g.id]));
}

// ------------------------------------------------------------------ Killer et jeux de cible à plusieurs (0.34.0)
// Même fonctionnement que le Cricket, rangés dans store.pt / store.ptGames. Pas de synchronisation avec les amis, pas de
// soirée, pas de stats : rien d'autre du code ne lit ces deux listes. Jamais clos automatiquement (reste reprenable).
/** État d'affichage d'une partie de Killer ou de cible (non enregistré) : multiplicateur armé, menu pause. */
export const freshPtUi = () => ({ mult: 1, pause: false, confirm: false });

export const ptState = () => (store.pt ? partyState(store.pt.config, store.pt.darts) : null);

/** Enregistre la partie de Killer / cible en cours (à chaque fléchette et à chaque ANNULER). */
export function savePt() {
  if (!store.pt) return;
  let done = false;
  try { done = ptState().status === 'finished'; } catch (e) { /* */ }
  stampFinish(store.pt, done);
  write([{ store: 'games', put: currentRecord(store.pt) }]);
}

/** Range ce qui est en cours (X01, Cricket, Killer / cible) avant de lancer une autre partie. */
function archiveOthers(except) {
  if (except !== 'x01' && store.current) archiveCurrent(currentState().status !== STATUS.FINISHED);
  if (except !== 'ck' && store.ck) archiveCk(ckState().status !== 'finished');
  if (store.pt) archivePt(ptState().status !== 'finished');
}

function startParty(config, setup, extra) {
  archiveOthers('pt');
  store.lastSetup = { ...(store.lastSetup || { startScore: 501, outMode: 'double' }), players: [...setup.players],
    legsToWin: store.lastSetup?.legsToWin ?? 1,
    shuffle: setup.shuffle ?? store.lastSetup?.shuffle ?? true, ...extra };
  const id = newId('g');
  store.pt = { id, config: typeof config === 'function' ? config(id) : config, darts: [], startedAt: Date.now(), validated: 0, ui: freshPtUi() };
  if (setup.shuffle && setup.players.length > 1) store.pt.shuffled = true;
  // 0.35.0 : une partie lancée pendant une soirée en fait partie (ses joueurs rejoignent la soirée).
  if (store.soiree) { joinSoiree(store.pt.config.players); store.pt.soiree = store.soiree.id; }
  write([{ store: 'games', put: currentRecord(store.pt) }, { store: 'settings', key: 'lastSetup', put: store.lastSetup }]);
  return store.pt;
}

/** Démarre un Killer ({ players, shuffle }) ; la partie en cours (quel que soit le jeu) est d'abord rangée. */
export function startKiller(setup) {
  archiveOthers('pt'); // le classement de la soirée doit compter la partie qu'on vient de ranger
  const players = setup.shuffle ? orderFor(setup.players) : [...setup.players];
  return startParty({ game: 'killer', players, rules: 2 }, setup, { game: 'killer' });
}

/** Démarre un jeu de cible ({ players, exercise, shuffle }) ; la graine du jeu (roulette) est l'identifiant de la partie. */
export function startCible(setup) {
  archiveOthers('pt');
  const players = setup.shuffle ? orderFor(setup.players) : [...setup.players];
  return startParty(id => ({ game: 'cible', exercise: setup.exercise, players, seed: id }), setup, { game: 'cible', cibleExercise: setup.exercise });
}

/** Range la partie de Killer / cible en cours (finie ou abandonnée) ; sans fléchette, elle est oubliée. */
export function archivePt(abandoned) {
  const g = store.pt;
  if (!g) return;
  store.pt = null;
  const s = partyState(g.config, g.darts);
  if (g.darts.length && (abandoned || s.status === 'finished')) {
    const rec = closedRecord(g, abandoned && s.status !== 'finished', s.status === 'finished' ? endOf(g) : Date.now());
    store.ptGames.unshift(rec);
    write([{ store: 'games', put: rec }]);
  } else {
    write([{ store: 'games', del: g.id }]);
  }
}

/** Supprime la partie de Killer / cible en cours (partie d'essai). */
export function deletePt() {
  const g = store.pt;
  if (!g) return;
  store.pt = null;
  write(gameDeletionOps([g.id]));
}

// ------------------------------------------------------------------ entraînement solo (lot 8)
// Séances dans le magasin « trainings » (v3), jeux de fléchettes dans « dartsets » ; derniers choix dans le réglage
// « training ». La séance en cours est écrite à chaque fléchette et à chaque ANNULER, comme une partie.
/** État d'affichage d'une séance (non enregistré) : nombre choisi au pavé en attente de sa zone (23/11), règles ouvertes, menu, loupe figée. */
export const freshTrUi = () => ({ pick: null, zone: null, rules: false, pause: false, confirm: false, loupe: null, add: null, cele: null });

export const trState = () => (store.tr ? trainingState(store.tr, store.tr.darts) : null);

export function saveTr() {
  if (!store.tr) return;
  let done = false;
  try { done = trainingState(store.tr, store.tr.darts).done; } catch (e) { /* */ }
  stampFinish(store.tr, done && store.tr.darts.length > 0);
  write([{ store: 'trainings', put: trainingRecord(store.tr) }]);
}

/** Derniers choix de l'écran Entraînement (joueur, jeu, mode, exercice, cible libre). */
/** 0.26.1 : derniers choix de l'entraînement sans `player` (l'entraînement est toujours au nom du profil principal). */
function cleanTrSetup(t) {
  if (!t || typeof t !== 'object') return null;
  const { player, ...rest } = t; // eslint-disable-line no-unused-vars
  return rest;
}
export function saveTrSetup(patch) {
  store.trSetup = cleanTrSetup({ ...(store.trSetup || {}), ...patch }) || {};
  if (!store.maquette) write([{ store: 'settings', key: 'training', put: store.trSetup }]);
}

/** Démarre une séance ({ player, setId, mode, exercise, blocks? }) ; une séance en cours est d'abord rangée (arrêtée). */
export function startTraining(setup, now = Date.now()) {
  if (store.tr) closeTraining({ stopped: true });
  // 0.26.1 : toujours au nom du profil principal, quoi qu'on demande (repli : le joueur demandé s'il n'y a pas de profil).
  const me = profilePlayer();
  const rec = trainingRecord({ id: newId('t'), startedAt: now, activeAt: now, endedAt: null, darts: [], rules: RULES_VERSION, ...setup, ...(me ? { player: me.id } : {}) });
  store.tr = { ...rec, ui: freshTrUi() };
  write([{ store: 'trainings', put: trainingRecord(store.tr) }]);
  return store.tr;
}

/** Ajoute une fléchette à la séance en cours ; false si la séance n'en attend plus. */
export function trThrow(dart) {
  const r = store.tr;
  if (!r) return false;
  const darts = [...r.darts, cleanTrainingDart(dart)];
  try { if (trainingState(r, r.darts).done) return false; trainingState(r, darts); } catch (e) { return false; }
  r.darts = darts;
  saveTr();
  logTrDart(r, darts);
  // 0.24.1 : séance finie (dernière fléchette) mais pas encore rangée (TERMINER) : elle part déjà chez les amis.
  try { if (trainingState(r, darts).done) closed(); } catch (e) { /* */ }
  return true;
}

/** 0.24.1 : la séance en cours si elle est finie (toutes ses fléchettes jouées) mais pas rangée, telle qu'envoyée. */
export function finishedOpenTraining() {
  const r = store.tr;
  if (!r || r.owner || !r.darts.length) return null;
  return cachedOpen('tr', r, () => {
    try { if (!trainingState(r, r.darts).done) return null; } catch (e) { return null; }
    return trainingRecord({ ...r, ...cleanSetChanges(r, r.darts.length), endedAt: ensureFinish(r, () => ({ store: 'trainings', put: trainingRecord(r) })) });
  });
}

/** Journal (lot 9.5) : fléchette d'entraînement ajoutée, et en X01 / Cricket solo la volée close (total, bust, reste). */
function logTrDart(r, darts) {
  const d = darts[darts.length - 1];
  let extra = '';
  try {
    const st = trainingState(r, darts);
    const gs = st.gs;
    const v = gs && !st.visitDarts && gs.visits.length ? gs.visits[gs.visits.length - 1] : null;
    if (v && r.exercise === 'x01') extra = ` · volée ${v.bust ? 'BUST' : v.scored}${v.finish ? ' · gagnée' : ` · reste ${v.remainingAfter}`}`;
    else if (v) extra = ` · volée ${v.marks} marque(s)`;
  } catch (e) { extra = ' · état illisible'; }
  log('saisie', `entraînement ${r.exercise} : fléchette ${darts.length} ${trainingDartLabel(d)}${extra}`);
}

export function trUndo() {
  const r = store.tr;
  if (!r) return false;
  // Libre : une série ajoutée et pas encore commencée est d'abord retirée (ANNULER défait le dernier geste).
  if (r.exercise === 'libre' && r.blocks && r.blocks.length > 1) {
    const st = trainingState(r, r.darts);
    if (!st.blocks[st.blocks.length - 1].darts.length) { r.blocks = r.blocks.slice(0, -1); saveTr(); return true; }
  }
  if (!r.darts.length) return false;
  log('saisie', `entraînement ${r.exercise} : ANNULER (fléchette ${r.darts.length} ${trainingDartLabel(r.darts[r.darts.length - 1])} retirée)`);
  r.darts = r.darts.slice(0, -1);
  saveTr();
  return true;
}

/** Libre : une série de plus dans la séance en cours (même écran). */
export function trAddBlock(target, n) {
  const r = store.tr;
  const t = cleanTarget(target);
  if (!r || r.exercise !== 'libre' || !t) return false;
  r.blocks = [...(r.blocks || []), { ...t, n: Math.max(1, Math.min(99, Math.round(n) || 9)) }];
  saveTr();
  return true;
}

/** Range la séance en cours ; sans fléchette, elle est oubliée. `stopped` : arrêtée avant la fin. Renvoie la séance rangée. */
export function closeTraining({ stopped = false, auto = false, extraOps = [] } = {}, now = Date.now()) {
  const r = store.tr;
  if (!r) return null;
  store.tr = null;
  if (!r.darts.length) { write([{ store: 'trainings', del: r.id }, ...extraOps]); return null; }
  const done = trainingState(r, r.darts).done;
  // 0.27.4 : `auto` = clôture automatique (6 h d'inactivité) : `now` est alors la dernière activité, notée `autoClosed`.
  const rec = trainingRecord({ ...r, ...cleanSetChanges(r, r.darts.length), endedAt: done && Number.isFinite(r.finishedAt) ? r.finishedAt : now, stopped: stopped || !done, ...(auto ? { autoClosed: true } : {}) });
  store.trainings.unshift(rec);
  write([{ store: 'trainings', put: rec }, ...extraOps]);
  closed();
  return rec;
}

/** Supprime des séances (closes ou en cours). */
export function deleteTrainings(ids, { online = false } = {}) {
  const owned = new Set(store.trainings.filter(r => r.owner).map(r => r.id));
  const gone = new Set(ids.filter(id => !owned.has(id)));
  noteDeleted([...gone], { always: online }); // `online` : séance peut-être en ligne sans être dans `sent` (remise à zéro)
  const before = store.trainings.length + (store.tr ? 1 : 0);
  store.trainings = store.trainings.filter(r => !gone.has(r.id));
  if (store.tr && gone.has(store.tr.id)) store.tr = null;
  write([...gone].map(id => ({ store: 'trainings', del: id })));
  return before - store.trainings.length - (store.tr ? 1 : 0);
}

/**
 * Change de jeu de fléchettes pendant la séance en cours (0.13.0) : les fléchettes suivantes sont notées avec `setId`
 * (null : sans jeu). Avant la première fléchette, c'est le jeu de la séance qui change. Le jeu choisi devient aussi celui
 * proposé à la prochaine séance. false si rien ne change.
 */
export function trChangeSet(setId) {
  const r = store.tr;
  if (!r) return false;
  const id = setId || null;
  const at = r.darts.length;
  if (setAt(r, at) === id) return false;
  const ch = (r.setChanges || []).filter(c => c.at < at);
  const next = at === 0 ? { ...r, setId: id, setChanges: [] } : { ...r, setChanges: [...ch, { at, setId: id }] };
  const clean = cleanSetChanges(next);
  r.setId = clean.setId;
  if (clean.setChanges.length) r.setChanges = clean.setChanges; else delete r.setChanges;
  saveTr();
  saveTrSetup({ setId: id });
  return true;
}

/**
 * 0.26.1 : séances à trier — enregistrées (ici, non reçues) au nom d'un autre profil local que le profil principal.
 * Un joueur d'ami ou distant n'en fait pas partie ; une séance en cours non plus.
 */
export function trainingsToSort() {
  const me = profilePlayer();
  if (!me) return [];
  // Profil choisi mais archivé ou disparu : on ne sait plus qui est « moi », rien n'est proposé à trier.
  const chosen = store.settings.profile;
  if (chosen && chosen !== me.id) return [];
  const local = new Set(store.players.filter(p => !p.friend && !p.remote).map(p => p.id));
  return store.trainings.filter(r => !r.owner && r.player !== me.id && local.has(r.player))
    .sort((a, b) => b.startedAt - a.startedAt);
}
/** Rattache des séances au profil principal (rien d'autre ne change) ; renvoie le nombre de séances rattachées. */
export function attachTrainingsToMe(ids) {
  const me = profilePlayer();
  if (!me) return 0;
  const ok = new Set(trainingsToSort().map(r => r.id));
  let n = 0;
  for (const id of ids) if (ok.has(id) && updateTraining(id, { player: me.id })) n++;
  return n;
}

/**
 * Gestion d'une séance close (0.13.0) : note, mise de côté (hors stats et niveau), joueur, jeu d'une partie de la séance
 * (`run` : rang dans setRuns, `setId`). Renvoie la séance modifiée, ou null.
 */
export function updateTraining(id, patch) {
  const i = store.trainings.findIndex(r => r.id === id);
  if (i < 0 || store.trainings[i].owner) return null; // lot 10 : séance reçue, en lecture seule
  let r = { ...store.trainings[i] };
  if ('note' in patch) r.note = String(patch.note || '');
  if ('excluded' in patch) { if (patch.excluded) r.excluded = true; else delete r.excluded; }
  if ('player' in patch && store.players.some(p => p.id === patch.player)) {
    // 0.26.1 : une séance déjà en ligne qui quitte mon profil est retirée de chez les amis (suppression par le propriétaire).
    const me = profilePlayer();
    if (me && r.player === me.id && patch.player !== me.id) noteDeleted([r.id], { always: true });
    r.player = patch.player;
  }
  if ('run' in patch) {
    const runs = setRuns(r);
    const k = Number(patch.run);
    if (runs[k]) {
      runs[k].setId = patch.setId || null;
      r = { ...r, setId: runs[0].setId, setChanges: runs.slice(1).map(x => ({ at: x.from, setId: x.setId })) };
      const clean = cleanSetChanges(r, r.darts.length);
      r.setId = clean.setId;
      r.setChanges = clean.setChanges;
    }
  }
  const rec = trainingRecord(r);
  if (!rec) return null;
  store.trainings[i] = rec;
  write([{ store: 'trainings', put: rec }]);
  return rec;
}

/** Reprend une séance arrêtée avant la fin (0.13.0) : elle redevient la séance en cours (une autre en cours est d'abord rangée). */
export function resumeTraining(id) {
  const r = store.trainings.find(x => x.id === id);
  if (!r || !r.stopped) return null;
  try { if (trainingState(r, r.darts).done) return null; } catch (e) { return null; }
  if (store.tr) closeTraining({ stopped: true });
  store.trainings = store.trainings.filter(x => x.id !== id);
  const { stopped, ...rest } = r;
  store.tr = { ...trainingRecord({ ...rest, endedAt: null }), ui: freshTrUi() };
  saveTr();
  return store.tr;
}

/** Séance par identifiant (lot 10 : aussi celles reçues d'un ami sans moi, en lecture seule : updateTraining et
 * deleteTrainings n'écrivent que dans store.trainings). */
export const trainingById = id => (store.tr && store.tr.id === id ? store.tr : store.trainings.find(r => r.id === id) || store.friendTrainings.find(r => r.id === id) || null);
export const dartSetById = id => store.dartSets.find(x => x.id === id) || null;
/** Lot 10 : jeu de fléchettes du téléphone, sinon celui d'un ami (`sets` de son profil, lecture seule) ; pour les noms et dessins. */
export const anySetById = id => dartSetById(id) || store.players.reduce((f, p) => f || (Array.isArray(p.sets) ? p.sets.find(x => x && x.id === id) : null), null) || null;
/** Jeux de fléchettes proposés au filtre des stats d'un joueur : ceux de son profil pour un ami, ceux du téléphone
 * sinon (sans les jeux mis de côté), plus tout jeu noté dans ses séances. */
export function setsOfPlayer(pid) {
  const p = playerById(pid);
  const own = p && p.friend ? (Array.isArray(p.sets) ? p.sets : []) : store.dartSets;
  const used = new Set(allTrainings().filter(r => r.player === pid).flatMap(setsUsed).filter(Boolean));
  const out = own.filter(x => x && x.id && (!x.archived || used.has(x.id)));
  for (const id of used) if (!out.some(x => x.id === id)) { const x = anySetById(id); if (x) out.push(x); }
  return out;
}
/** Séances (closes et en cours) qui utilisent un jeu. */
export const setUses = id => store.trainings.filter(r => setsUsed(r).includes(id) || r.setId === id).length + (store.tr && (setsUsed(store.tr).includes(id) || setAt(store.tr, store.tr.darts.length) === id) ? 1 : 0);

export function saveDartSet(x) {
  const rec = dartSetRecord(x);
  if (!rec) return null;
  const i = store.dartSets.findIndex(y => y.id === rec.id);
  if (i < 0) store.dartSets.push(rec); else store.dartSets[i] = rec;
  write([{ store: 'dartsets', put: rec }]);
  return rec;
}

// ------------------------------------------------------------------ pièces de rechange (armurerie, AR5)
function writeArmory() {
  write([store.armory.parts.length ? { store: 'settings', key: 'armory', put: store.armory } : { store: 'settings', del: 'armory' }]);
}
/** Pièce de rechange par identifiant. */
export const sparePieceById = id => store.armory.parts.find(x => x.id === id) || null;
/** Enregistre (ajoute ou remplace) une pièce de rechange ; renvoie la pièce nettoyée, ou null si elle est illisible. */
export function saveSparePiece(piece) {
  const next = armoryRecord({ parts: [...store.armory.parts.filter(x => x.id !== piece.id), piece] });
  const rec = next.parts.find(x => x.id === piece.id);
  if (!rec) return null;
  const old = store.armory.parts.findIndex(x => x.id === piece.id);
  // l'ordre d'origine est gardé : une pièce modifiée reste à sa place
  store.armory = old < 0 ? next : { parts: store.armory.parts.map(x => (x.id === piece.id ? rec : x)) };
  writeArmory();
  return rec;
}
/** Change la quantité (0 à 99) d'une pièce de rechange. */
export function setSpareQty(id, qty) {
  const x = sparePieceById(id);
  if (x) saveSparePiece({ ...x, qty });
}
export function deleteSparePiece(id) {
  store.armory = { parts: store.armory.parts.filter(x => x.id !== id) };
  writeArmory();
}

/** Supprime un jeu jamais utilisé (sinon : l'archiver, ses séances le gardent). */
export function deleteDartSet(id) {
  if (setUses(id)) return false;
  store.dartSets = store.dartSets.filter(x => x.id !== id);
  if (store.trSetup && store.trSetup.setId === id) saveTrSetup({ setId: null });
  write([{ store: 'dartsets', del: id }]);
  return true;
}

// ------------------------------------------------------------------ modes de l'application, mise en place (lot 8 du 23/11)
/**
 * Modes de l'application (6.1) : { train, soiree }. Réglage `modes` ; sans réglage enregistré : l'entraînement, et la
 * soirée si le téléphone sert déjà aux soirées (parties, plusieurs joueurs, soirée en cours) — une installation d'avant
 * garde donc tout. Jamais les deux éteints. Les données restent toutes, quel que soit l'état des interrupteurs.
 */
export function appModes() {
  const m = store.settings.modes;
  // Lot 9.2 : « en ligne », activé par défaut (sauf réglage), indépendant des deux autres.
  const online = !(m && typeof m === 'object' && m.online === false);
  if (m && typeof m === 'object' && (m.train || m.soiree)) return { train: !!m.train, soiree: !!m.soiree, online };
  const used = store.games.length || store.ckGames.length || store.players.length > 1 || store.current || store.ck || store.pt || store.soiree;
  return { train: true, soiree: !!used, online };
}
export function setMode(kind, on) {
  if (kind === 'online') { const m = { ...appModes(), online: !!on }; saveSetting('modes', m); return m; }
  const m = { ...appModes(), [kind === 'soiree' ? 'soiree' : 'train']: !!on };
  if (!m.train && !m.soiree) m[kind === 'soiree' ? 'train' : 'soiree'] = true; // jamais les deux éteints
  saveSetting('modes', m);
  return m;
}
/** Mise en place terminée (6.2) ? Réglage `setup` ; sans réglage : terminée si le téléphone a déjà des données. */
export function setupDone() {
  const s = store.settings.setup;
  if (s && typeof s === 'object') return !!s.done;
  return store.players.length > 0 || store.games.length > 0 || store.trainings.length > 0;
}
/** Premier lancement : rien sur le téléphone et mise en place jamais commencée. */
export const firstRun = () => !setupDone() && !(store.settings.setup && store.settings.setup.started);
export function saveSetup(patch) { saveSetting('setup', { ...(store.settings.setup || {}), ...patch }); }
/** Joueur du profil (Réglages › Profil, entraînement sans mode soirée) : réglage `profile`, sinon le premier joueur actif. */
export function profilePlayer() {
  const id = store.settings.profile;
  // 0.26.1 : le repli ne prend jamais un ami (`u:<uuid>`) ni un joueur distant : seulement un joueur local de ce téléphone.
  return store.players.find(p => p.id === id && !p.archived) || activePlayers().find(p => !p.friend && !p.remote) || null;
}
/** Crée ou renomme le joueur du profil ; renvoie le joueur. */
export function saveProfile({ name, avatar } = {}) {
  const cur = profilePlayer();
  const p = cur ? { ...cur } : { id: newId('p'), name: 'Moi', avatar: { kind: 'initials', color: 0 }, archived: false };
  if (typeof name === 'string' && name.trim()) p.name = name.trim().slice(0, 24);
  if (avatar && typeof avatar === 'object') p.avatar = { ...p.avatar, ...avatar };
  const rec = playerRecord(p);
  savePlayer({ ...p, ...rec });
  saveSetting('profile', rec.id);
  return playerById(rec.id);
}

// ------------------------------------------------------------------ clôture automatique (0.27.4, lot C3)
// Une soirée ou une séance d'entraînement ouverte sans activité depuis 6 h est close à l'ouverture de l'appli et au retour
// au premier plan (jamais par minuterie). La fin est la dernière activité (engine/autoclose.js). Rien n'est détruit :
//  - une partie à moitié jouée d'une soirée close reste « en cours » et se reprend par REPRENDRE comme avant ;
//  - un avis (réglage « autoclose ») garde de quoi rouvrir : la séance rangée porte `autoClosed`, la soirée garde une copie
//    d'elle-même et la liste des verres déplacés dans ses parties (ROUVRIR les remet). Tous les champs sont facultatifs.
const NOTICE_KEEP_MS = 3 * 86400000;
const noticeKey = n => `${n.kind}:${n.id}`;
const noticeOp = () => (store.autoNotices.length ? { store: 'settings', key: 'autoclose', put: store.autoNotices } : { store: 'settings', del: 'autoclose' });
const pruneNotices = (list, now) => list.filter(n => Number.isFinite(n.at)).map(n => (n.at > now ? { ...n, at: now } : n)).filter(n => now - n.at < NOTICE_KEEP_MS).slice(-6);

/** Avis relus de la base : { kind: 'soiree' | 'training', id, closedAt, at (constat), soiree?, claims? }, sans rien de douteux. */
export function cleanNotices(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(n => n && typeof n === 'object' && (n.kind === 'soiree' || n.kind === 'training') && typeof n.id === 'string' && n.id
    && Number.isFinite(n.closedAt) && Number.isFinite(n.at))
    .map(n => ({ kind: n.kind, id: n.id, closedAt: n.closedAt, at: n.at,
      ...(n.kind === 'soiree' ? { soiree: soireeRecord(n.soiree), claims: Array.isArray(n.claims) ? n.claims.filter(c => c && typeof c.game === 'string' && typeof c.player === 'string' && Array.isArray(c.t)) : [] } : {}),
      // Séance : jeu et changements de jeu d'avant le rangement (m5), pour que ROUVRIR les restitue.
      ...(n.kind === 'training' && n.setId !== undefined ? { setId: typeof n.setId === 'string' && n.setId ? n.setId : null } : {}),
      ...(n.kind === 'training' && Array.isArray(n.setChanges) ? { setChanges: n.setChanges.filter(c => c && Number.isInteger(c.at) && (c.setId === null || typeof c.setId === 'string')).map(c => ({ at: c.at, setId: c.setId })) } : {}) }));
}

/** Activité de la soirée en cours : elle-même, ses parties (aussi celle en cours), les parties de Cricket jouées depuis son début (hors parties reçues d'un ami). */
function soireeActivityRecord() {
  const s = store.soiree;
  const cricket = [...store.ckGames, ...(store.ck ? [store.ck] : [])].filter(g => !g.owner && ((g.endedAt ?? g.activeAt ?? g.startedAt) >= s.startedAt || g.startedAt >= s.startedAt));
  return { startedAt: s.startedAt, activeAt: s.activeAt, drinks: { ...s.drinks, ...SD.byPlayer(SD.entriesOf(store.soirees, s.id)) }, games: [...soireeGames().filter(g => !g.owner), ...cricket] };
}

// Contrôle avant de clore : l'état en mémoire peut dater (un autre onglet a continué la séance, la soirée) ; on relit la
// base et on ne clôt rien si elle a changé depuis (activeAt, fléchettes, verres, parties de la soirée).
const countDrinks = d => (d && typeof d === 'object' ? Object.values(d).reduce((n, l) => n + (Array.isArray(l) ? l.length : 0), 0) : 0);
const openSig = g => (g ? `${g.id}|${Number.isFinite(g.activeAt) ? g.activeAt : ''}|${g.darts.length}|${countDrinks(g.drinks)}` : null);
const closedSig = g => `${g.id}|${g.darts.length}|${countDrinks(g.drinks)}`;
// Parties de la soirée : X01 rangées dans la soirée, Cricket (sans identifiant de soirée) joué depuis son début, hors parties d'amis.
const inSoiree = (g, soiree) => !!soiree && (g.soiree === soiree.id || (isCricket(g) && !g.owner && g.startedAt >= soiree.startedAt));
const sessionSig = (soiree, open, tr, closedGames, registry = {}) => JSON.stringify([
  soiree ? [soiree.id, soiree.activeAt ?? null, countDrinks(soiree.drinks), SD.countEntries(registry, soiree.id)] : null, openSig(open), openSig(tr),
  closedGames.filter(g => inSoiree(g, soiree)).map(closedSig).sort(),
]);

/** 'same' : la base est comme la mémoire ; 'differs' ou 'blocked' : on ne clôt rien (rien n'est écrit, rien n'est rechargé). */
async function verifyAgainstDb() {
  for (let i = 0; i < 40 && saving.pending > 1; i++) await new Promise(r => setTimeout(r, 50)); // nos propres écritures d'abord
  if (store.db.writeFail || store.db.unsaved) return 'blocked'; // la mémoire est plus récente que la base : on n'y touche pas (RÉESSAYER la réécrit)
  let data;
  try { data = await db.loadAll(); } catch (e) { log('erreur', `clôture automatique : base illisible (${(e && e.message) || e})`); return 'blocked'; }
  const games = data.games.filter(readable);
  const cur = data.current && readable(data.current) ? data.current : null;
  const tr = data.training && trOk(data.training);
  const mine = sessionSig(store.soiree, store.current || store.ck || store.pt, store.tr, [...store.games, ...store.ckGames, ...store.friendGames], store.soirees);
  const theirs = sessionSig(soireeRecord(data.settings.soiree), cur, tr, games, SD.cleanSoirees(data.settings.soirees));
  if (mine === theirs) return 'same';
  // La mémoire reste la référence : on ne clôt rien cette fois-ci et on n'adopte JAMAIS la base (elle pourrait être en retard).
  log('appli', 'clôture automatique : la base diffère de la mémoire (autre onglet ?) : rien n\'est clos ni écrit');
  return 'differs';
}

/**
 * Clôture ce qui est éligible (soirée, séance d'entraînement) ; renvoie { notices: avis créés, changed: l'écran doit être redessiné }.
 * À appeler à l'ouverture de l'appli et quand elle revient au premier plan. Une seule écriture par clôture (la clôture et
 * son avis vont ensemble). Avant d'écrire, la base est relue : si un autre onglet a continué, rien n'est clos.
 */
let sweeping = null; // une seule vérification à la fois (deux retours au premier plan de suite partagent la même)
export function autoCloseSweep(now = Date.now()) {
  if (store.maquette || !db || store.db.openCode) return Promise.resolve({ notices: [], changed: false });
  if (sweeping) return sweeping;
  saving.pending++; // les tests attendent la fin du contrôle comme celle d'une écriture
  sweeping = sweep(now).catch(e => { log('erreur', `clôture automatique : ${(e && e.message) || e}`); return { notices: [], changed: false }; })
    .finally(() => { sweeping = null; saving.pending--; saving.done++; });
  return sweeping;
}

async function sweep(now) {
  const made = [];
  let changed = false;
  // Un enregistrement ouvert d'avant la 0.27.4 n'a pas d'instant d'activité : on part de maintenant (jamais de clôture à l'aveugle).
  const stamp = [];
  for (const g of [store.current, store.ck]) if (g && !g.owner && !Number.isFinite(g.activeAt)) { g.activeAt = now; stamp.push({ store: 'games', put: currentRecord(g) }); }
  if (store.tr && !store.tr.owner && !Number.isFinite(store.tr.activeAt)) { store.tr.activeAt = now; stamp.push({ store: 'trainings', put: trainingRecord(store.tr) }); }
  if (store.soiree && !Number.isFinite(store.soiree.activeAt)) { store.soiree.activeAt = now; stamp.push({ store: 'settings', key: 'soiree', put: store.soiree }); }
  // Une activité notée dans le futur (horloge qui a reculé) est ramenée à maintenant : jamais de clôture ni d'avis datés d'après maintenant.
  // 0.27.5 : la base est relue AVANT (un autre onglet a pu continuer : on n'écrase pas son activité par une remise à maintenant).
  const future = [store.current, store.ck].some(g => g && !g.owner && g.activeAt > now) || (store.tr && !store.tr.owner && store.tr.activeAt > now) || (store.soiree && store.soiree.activeAt > now);
  if (future && !stamp.length && (await verifyAgainstDb()) === 'same') {
    for (const g of [store.current, store.ck]) if (g && !g.owner && g.activeAt > now) { g.activeAt = now; stamp.push({ store: 'games', put: currentRecord(g) }); }
    if (store.tr && !store.tr.owner && store.tr.activeAt > now) { store.tr.activeAt = now; stamp.push({ store: 'trainings', put: trainingRecord(store.tr) }); }
    if (store.soiree && store.soiree.activeAt > now) { store.soiree.activeAt = now; stamp.push({ store: 'settings', key: 'soiree', put: store.soiree }); }
  }
  if (stamp.length) await write(stamp);
  const kept = pruneNotices(store.autoNotices, now);
  if (kept.length !== store.autoNotices.length) { store.autoNotices = kept; await write([noticeOp()]); }

  const trDue = () => store.tr && !store.tr.owner && shouldClose(store.tr, now);
  const soireeDue = () => store.soiree && shouldClose(soireeActivityRecord(), now);
  if (trDue() || soireeDue()) {
    const v = await verifyAgainstDb();
    if (v !== 'same') return { notices: made, changed: false };
  }
  if (trDue()) {
    try {
      const r = store.tr;
      const at = closeAt(r, now);
      const empty = !r.darts.length;
      // setId / setChanges d'avant le rangement : ROUVRIR les restitue (le rangement retire les changements de jeu sans fléchette).
      const n = { kind: 'training', id: r.id, closedAt: at, at: now, setId: r.setId ?? null, ...(r.setChanges && r.setChanges.length ? { setChanges: r.setChanges.map(c => ({ at: c.at, setId: c.setId })) } : {}) };
      if (!empty) store.autoNotices = pruneNotices([...store.autoNotices, n], now);
      closeTraining({ auto: true, extraOps: empty ? [] : [noticeOp()] }, at);
      log('appli', empty ? `clôture automatique : séance vide ${r.id} supprimée (inactive depuis ${new Date(at).toISOString()})` : `clôture automatique : séance ${r.id}, fin ${new Date(at).toISOString()} (dernière activité)`);
      changed = true; // aussi une séance vide supprimée : l'écran de saisie ne doit plus s'afficher
      if (!empty) made.push(n);
    } catch (e) { log('erreur', `clôture automatique de la séance : ${(e && e.message) || e}`); }
  }
  if (soireeDue()) {
    try {
      const at = closeAt(soireeActivityRecord(), now);
      const core = endSoireeCore(); // 0.35.0 : plus de refus, les verres restent au registre
      {
        const { ops, report } = core;
        const n = { kind: 'soiree', id: report.soiree.id, closedAt: at, at: now, soiree: report.soiree, claims: report.claims };
        store.autoNotices = pruneNotices([...store.autoNotices, n], now);
        write([...ops, noticeOp()]);
        log('appli', `clôture automatique : soirée ${n.id}, fin ${new Date(at).toISOString()} (dernière activité)${store.current && store.current.soiree === n.id ? ', partie en cours gardée (reprenable)' : ''}`);
        made.push(n);
        changed = true;
      }
    } catch (e) { log('erreur', `clôture automatique de la soirée : ${(e && e.message) || e}`); }
  }
  return { notices: made, changed };
}

/** Le retour au premier plan et l'ouverture déclenchent la même vérification (jamais de minuterie). */
export function watchAutoClose(onChange) {
  const run = () => autoCloseSweep().then(r => { if (r.changed || r.notices.length) onChange(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(); });
  return run;
}

/** L'avis peut-il être rouvert ? (pas si une autre soirée ou séance est ouverte depuis, ou si la séance a disparu) */
export function canReopenAuto(n) {
  if (n.kind === 'soiree') return !store.soiree && !!n.soiree;
  return !store.tr && store.trainings.some(r => r.id === n.id && r.autoClosed);
}

/** ROUVRIR : annule la clôture sans perte ; renvoie vrai si c'est fait. L'avis disparaît. */
export function reopenAuto(key, now = Date.now()) {
  const n = store.autoNotices.find(x => noticeKey(x) === key);
  if (!n || !canReopenAuto(n)) return false;
  store.autoNotices = store.autoNotices.filter(x => x !== n);
  if (n.kind === 'training') {
    const r = store.trainings.find(x => x.id === n.id);
    const { stopped, autoClosed, ...rest } = r; // eslint-disable-line no-unused-vars
    let done = false;
    try { done = trainingState(r, r.darts).done; } catch (e) { /* */ }
    store.trainings = store.trainings.filter(x => x.id !== n.id);
    const back = n.setId !== undefined ? { setId: n.setId, setChanges: n.setChanges || [] } : {}; // m5 : changements de jeu retirés au rangement
    store.tr = { ...trainingRecord({ ...rest, ...back, endedAt: null, activeAt: now, ...(done ? { finishedAt: r.endedAt } : {}) }), ui: freshTrUi() };
    if (back.setChanges && !back.setChanges.length) delete store.tr.setChanges;
    write([{ store: 'trainings', put: trainingRecord(store.tr) }, noticeOp()]);
  } else {
    // Les verres déplacés dans les parties à la clôture y sont repris (un pour un, par instant) et rendus à la soirée.
    const ops = [];
    const back = []; // verres venus d'une partie en cours vide : rendus à cette partie si elle est toujours là, sinon à la soirée
    const reopened = soireeRecord(n.soiree);
    for (const c of n.claims || []) {
      const g = [...store.games, ...store.ckGames, ...(store.current ? [store.current] : []), ...(store.ck ? [store.ck] : [])].find(x => x.id === c.game);
      const list = g && g.drinks && g.drinks[c.player];
      if (!list) continue;
      const rest = [...list];
      for (const t of c.t) {
        const i = rest.findIndex(d => drinkTime(d) === t);
        if (i >= 0) rest.splice(i, 1);
        store.soirees = SD.detachDrink(store.soirees, n.soiree.id, { p: c.player, t, g: c.game }); // 0.35.0 : avis d'avant la 0.35.0 : le verre redevient hors partie au registre
      }
      g.drinks = { ...g.drinks, [c.player]: rest };
      if (!rest.length) delete g.drinks[c.player];
      ops.push(g === store.current || g === store.ck ? { store: 'games', put: currentRecord(g) } : { store: 'games', put: closedRecord(g, g.abandoned, g.endedAt) });
      if (c.cur && Array.isArray(c.d)) back.push(c);
    }
    for (const c of back) {
      const cur = store.current && store.current.id === c.cur && !store.current.darts.length ? store.current : null;
      if (cur) {
        cur.drinks = { ...(cur.drinks || {}), [c.player]: sortAt([...(cur.drinks && cur.drinks[c.player] || []), ...c.d.map(d => ({ ...d, at: d.at ?? 0 }))]) };
        ops.push({ store: 'games', put: currentRecord(cur) });
      } else reopened.drinks = { ...reopened.drinks, [c.player]: [...(reopened.drinks[c.player] || []), ...c.d] };
    }
    // 0.35.0 : des verres hors partie d'un avis ancien passent au registre (rien n'est plus rangé dans `soiree.drinks`).
    if (Object.values(reopened.drinks).some(l => Array.isArray(l) && l.length)) {
      const hors = Object.entries(reopened.drinks).flatMap(([p, l]) => (Array.isArray(l) ? l : []).map(d => ({ p, t: drinkTime(d), ...(isPint(d) ? { v: PINT_L } : {}) })));
      store.soirees = SD.addMissing(store.soirees, reopened.id, hors);
      reopened.drinks = {};
    }
    store.soiree = { ...reopened, activeAt: now };
    store.setupDraft = null;
    ops.push({ store: 'settings', key: 'soiree', put: store.soiree }, soireesOp(), noticeOp());
    write(ops);
  }
  log('appli', `clôture automatique annulée (${n.kind} ${n.id}) : rouverte`);
  return true;
}

/** Ferme un avis sans rien rouvrir. */
export function dismissAutoNotice(key) {
  const before = store.autoNotices.length;
  store.autoNotices = store.autoNotices.filter(x => noticeKey(x) !== key);
  if (store.autoNotices.length !== before) write([noticeOp()]);
}
export const autoNoticeKey = noticeKey;

/** Soirée et séance d'entraînement ouvertes, pour le bandeau « SÉANCE EN COURS » : [{ kind, startedAt, count, unit, href, key }]. */
export function openSessions() {
  const out = [];
  if (store.soiree) {
    const sv = store.soiree;
    // X01 de la soirée (aussi celui en cours) et Cricket joué depuis son début, hors parties reçues d'un ami.
    const x01 = [...store.games, ...(store.current ? [store.current] : [])].filter(g => g.soiree === sv.id && g.darts && g.darts.length).length;
    const ck = [...store.ckGames, ...(store.ck ? [store.ck] : [])].filter(g => !g.owner && g.darts && g.darts.length && g.startedAt >= sv.startedAt).length;
    out.push({ kind: 'soiree', startedAt: sv.startedAt, count: x01 + ck, unit: ['partie', 'parties'], href: '#/soiree' });
  }
  if (store.tr && !store.tr.owner && appModes().train) {
    const r = store.tr;
    // Séance de jeu (X01, Cricket en solo) : « 1 partie solo » ; exercices : le nombre de séries commencées.
    let series = 1;
    if (r.mode !== 'jeu') { try { series = trainingState(r, r.darts).blocks.length; } catch (e) { series = Array.isArray(r.blocks) ? r.blocks.length : 0; } }
    out.push(r.mode === 'jeu'
      ? { kind: 'training', startedAt: r.startedAt, count: 1, unit: ['partie solo', 'parties solo'], href: '#/entrainement' }
      : { kind: 'training', startedAt: r.startedAt, count: series, unit: ['série', 'séries'], href: '#/entrainement' });
  }
  return out;
}

/** TERMINER du bandeau : la même fin que celle des écrans (soirée : endSoiree ; séance : closeTraining), fin = maintenant. */
export function endSession(kind) {
  if (kind === 'soiree') return endSoiree();
  if (kind === 'training') return closeTraining();
  return null;
}
