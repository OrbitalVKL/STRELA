// Strela — sauvegarde : export / import JSON (lot 3, avancé du lot 4), JS pur sans DOM (testé dans node).
//
// Fichier « strela-AAAAMMJJ-HHMM.json » :
//   { format: 'strela-sauvegarde', version: 1, app (version de l'appli), exportedAt (ISO), dbVersion,
//     players: [joueur (photo comprise, data: URL)], games: [partie (la partie en cours a endedAt null)],
//     settings: { display, lastSetup },
//     trainings?: [séance d'entraînement (la séance en cours a endedAt null)], dartSets?: [jeu de fléchettes] (lot 8) }
// Les enregistrements ont exactement la forme de la base (src/data/db.js) : ce format sert aussi au passage de la
// page web à l'APK (lot 5). `storage` (réponse du navigateur au stockage persistant) est propre à l'appareil : il
// n'est pas exporté.
//
// Import : le fichier est entièrement vérifié avant toute écriture ; invalide ou d'une version future, il est
// refusé avec un message clair et rien n'est touché. Deux façons :
//   REMPLACER TOUT : la base devient exactement la sauvegarde (joueurs, parties, réglages) ;
//   FUSIONNER      : on ajoute les joueurs et les parties absents (par identifiant, sans doublon) ; ce qui existe
//                    déjà sur le téléphone est gardé tel quel, réglages compris.
// Les écritures d'un import tiennent dans une seule transaction (tout ou rien).
// Lot 8 : séances d'entraînement et jeux de fléchettes, champs facultatifs (le format reste en version 1) ; une sauvegarde
// d'avant le lot 8 n'en a pas : REMPLACER TOUT garde alors ceux du téléphone (rien n'est perdu), FUSIONNER n'ajoute rien.

import { computeState } from '../engine/x01.js';
import { computeCricket } from '../engine/cricket.js';
import { computeKiller } from '../engine/killer.js';
import { computeCible } from '../engine/cible.js';
import { playerRecord, withDrinks, trainingRecord, soireeRecord } from './db.js';
import { trainingState } from '../engine/training.js';
import { dartSetRecord, armoryRecord, armoryMerge } from '../engine/dartsets.js';
import { cleanSoirees, mergeSoirees } from '../engine/soireedrinks.js';

export const BACKUP_FORMAT = 'strela-sauvegarde';
export const BACKUP_VERSION = 1;

const pad = n => String(n).padStart(2, '0');
/** Nom du fichier : strela-AAAAMMJJ-HHMM.json (heure du téléphone). */
export function backupFileName(date = new Date()) {
  return `strela-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

/** Enregistrement d'une partie tel qu'exporté (sans état d'affichage). */
const gameOut = g => {
  const rec = withDrinks(g, {
    id: g.id, startedAt: g.startedAt, endedAt: g.endedAt ?? null, config: g.config,
    darts: g.darts.map(d => (Array.isArray(d.pos) ? { segment: d.segment, multiplier: d.multiplier, pos: d.pos } : { segment: d.segment, multiplier: d.multiplier })),
    validated: g.validated ?? g.darts.length, abandoned: !!g.abandoned,
  });
  // 0.27.4 (champ facultatif) : dernière écriture d'une partie ouverte (clôture automatique des soirées).
  if (rec.endedAt === null && Number.isFinite(g.activeAt)) rec.activeAt = g.activeAt;
  return rec;
};

/** Sauvegarde complète : { players, games (closes), current (ou null), settings: { display, lastSetup } }. */
export function makeBackup({ players, games, current, display, lastSetup, trainings = null, training = null, dartSets = null, soiree = null, trSetup = null, armory = null, soirees = null }, { app = 'dev', dbVersion = null, now = new Date() } = {}) {
  const tr = trainings || training ? { trainings: [...(trainings || []).map(r => trainingRecord({ ...r, endedAt: r.endedAt ?? r.startedAt })), ...(training ? [trainingRecord({ ...training, endedAt: null })] : [])].filter(Boolean) } : {};
  const sets = dartSets ? { dartSets: dartSets.map(dartSetRecord).filter(Boolean) } : {};
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app,
    exportedAt: now.toISOString(),
    dbVersion,
    players: players.map(playerRecord),
    games: [...games.map(g => gameOut({ ...g, endedAt: g.endedAt ?? g.startedAt })), ...(current ? [gameOut({ ...current, endedAt: null })] : [])],
    // Lot 8 du 23/11 (8.1) : aussi la soirée en cours et les derniers choix de l'entraînement (facultatifs).
    settings: { display: display ? { ...display } : null, lastSetup: lastSetup ? { ...lastSetup } : null,
      ...(soiree ? { soiree: { ...soiree } } : {}), ...(soirees && Object.keys(soirees).length ? { soirees: cleanSoirees(soirees) } : {}), ...(armory ? { armory: armoryRecord(armory) } : {}), ...(trSetup ? { training: (({ player, ...rest }) => rest)(trSetup) } : {}) },
    ...tr,
    ...sets,
  };
}

export class BackupError extends Error {
  constructor(message) { super(message); this.name = 'BackupError'; }
}

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const isId = x => typeof x === 'string' && x.length > 0 && x.length <= 200;

/**
 * Lit et vérifie un fichier de sauvegarde (texte). Renvoie { players, games, current, settings, summary } ou lève
 * une BackupError au message clair (rien n'est touché).
 *   summary : { players, games (closes), current (vrai si une partie en cours), exportedAt, app }
 */
export function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { throw new BackupError('Ce fichier n\'est pas une sauvegarde Strela : son contenu est illisible.'); }
  if (!isObj(data) || data.format !== BACKUP_FORMAT) throw new BackupError('Ce fichier n\'est pas une sauvegarde Strela.');
  if (!Number.isInteger(data.version) || data.version < 1) throw new BackupError('Sauvegarde abîmée : version du format inconnue.');
  if (data.version > BACKUP_VERSION) {
    throw new BackupError(`Sauvegarde faite par une version plus récente de Strela${data.app ? ` (${data.app})` : ''} : mets l'appli à jour avant de l'importer.`);
  }
  if (!Array.isArray(data.players) || !Array.isArray(data.games)) throw new BackupError('Sauvegarde abîmée : joueurs ou parties manquants.');
  const ids = new Set();
  const players = data.players.map((p, i) => {
    if (!isObj(p) || !isId(p.id) || typeof p.name !== 'string' || !isObj(p.avatar)) throw new BackupError(`Sauvegarde abîmée : joueur n° ${i + 1} illisible.`);
    if (ids.has(p.id)) throw new BackupError(`Sauvegarde abîmée : joueur « ${p.name} » en double.`);
    if (p.avatar.kind === 'photo' && !(typeof p.avatar.photo === 'string' && p.avatar.photo.startsWith('data:image/'))) {
      throw new BackupError(`Sauvegarde abîmée : photo de « ${p.name} » illisible.`);
    }
    ids.add(p.id);
    return playerRecord(p);
  });
  const gameIds = new Set();
  const all = data.games.map((g, i) => {
    const bad = () => new BackupError(`Sauvegarde abîmée : partie n° ${i + 1} illisible.`);
    if (!isObj(g) || !isId(g.id) || !Number.isFinite(g.startedAt) || !isObj(g.config) || !Array.isArray(g.darts)) throw bad();
    if (!(g.endedAt === null || Number.isFinite(g.endedAt))) throw bad();
    if (gameIds.has(g.id)) throw new BackupError(`Sauvegarde abîmée : partie n° ${i + 1} en double.`);
    try { if (g.config.game === 'cricket') computeCricket(g.config, g.darts); else if (g.config.game === 'killer') computeKiller(g.config, g.darts); else if (g.config.game === 'cible') computeCible(g.config, g.darts); else computeState(g.config, g.darts); } catch (e) { throw bad(); }
    gameIds.add(g.id);
    return gameOut(g);
  });
  const open = all.filter(g => g.endedAt === null);
  if (open.length > 1) throw new BackupError('Sauvegarde abîmée : plusieurs parties en cours.');
  const settings = isObj(data.settings) ? data.settings : {};
  const out = {
    players,
    games: all.filter(g => g.endedAt !== null),
    current: open[0] || null,
    settings: { display: isObj(settings.display) ? settings.display : null, lastSetup: isObj(settings.lastSetup) ? settings.lastSetup : null,
      soiree: isObj(settings.soiree) ? soireeRecord(settings.soiree) : null,
      // 0.35.0 : registre des verres des soirées (absent d'une sauvegarde plus ancienne : null, la migration le reconstruit).
      soirees: isObj(settings.soirees) ? cleanSoirees(settings.soirees) : null, armory: isObj(settings.armory) ? armoryRecord(settings.armory) : null, training: isObj(settings.training) ? (({ player, ...rest }) => rest)(settings.training) : null },
  };
  // Lot 8 : séances d'entraînement et jeux de fléchettes (absents d'une sauvegarde plus ancienne : null).
  out.trainings = null;
  out.training = null;
  out.dartSets = null;
  if (data.trainings !== undefined) {
    if (!Array.isArray(data.trainings)) throw new BackupError('Sauvegarde abîmée : séances d\'entraînement illisibles.');
    const seen = new Set();
    const list = data.trainings.map((r, i) => {
      const bad = () => new BackupError(`Sauvegarde abîmée : séance d'entraînement n° ${i + 1} illisible.`);
      const rec = trainingRecord(r);
      if (!rec || seen.has(rec.id)) throw bad();
      try { trainingState(rec, rec.darts); } catch (e) { throw bad(); }
      seen.add(rec.id);
      return rec;
    });
    const openTr = list.filter(r => r.endedAt === null);
    if (openTr.length > 1) throw new BackupError('Sauvegarde abîmée : plusieurs séances d\'entraînement en cours.');
    out.trainings = list.filter(r => r.endedAt !== null);
    out.training = openTr[0] || null;
  }
  if (data.dartSets !== undefined) {
    if (!Array.isArray(data.dartSets)) throw new BackupError('Sauvegarde abîmée : jeux de fléchettes illisibles.');
    const seen = new Set();
    out.dartSets = data.dartSets.map((x, i) => {
      const rec = dartSetRecord(x);
      if (!rec || seen.has(rec.id)) throw new BackupError(`Sauvegarde abîmée : jeu de fléchettes n° ${i + 1} illisible.`);
      seen.add(rec.id);
      return rec;
    });
  }
  out.summary = { players: players.length, games: out.games.length, current: !!out.current, exportedAt: data.exportedAt || null, app: data.app || null,
    trainings: out.trainings ? out.trainings.length + (out.training ? 1 : 0) : 0 };
  return out;
}

/**
 * Ce que l'import change (pur) : nouvel état { players, games, current, display, lastSetup }, opérations de base
 * (une seule transaction) et chiffres { playersAdded, gamesAdded, currentSkipped }.
 *   local : { players, games, current, display, lastSetup } (état du téléphone)
 *   mode  : 'replace' | 'merge'
 * Fusion : une partie en cours de la sauvegarde n'est reprise que si aucune partie n'est en cours sur le téléphone ;
 * sinon elle est rangée dans l'historique, abandonnée (comme deux parties ouvertes au démarrage, db.js).
 */
export function importPlan(local, backup, mode) {
  const plan = gamesPlan(local, backup, mode);
  const tr = trainingPlan(local, backup, mode);
  plan.ops.push(...tr.ops);
  Object.assign(plan.state, tr.state);
  Object.assign(plan.counts, tr.counts);
  return plan;
}

/**
 * Lot 8 : séances d'entraînement et jeux de fléchettes. REMPLACER TOUT : ceux de la sauvegarde remplacent ceux du
 * téléphone, si la sauvegarde en a (sinon on garde ceux d'ici). FUSIONNER : ceux qui manquent sont ajoutés ; une séance
 * en cours de la sauvegarde est reprise seulement si aucune n'est en cours ici (sinon elle est rangée, arrêtée).
 */
function trainingPlan(local, backup, mode) {
  const lt = local.trainings || [], lc = local.training || null, ls = local.dartSets || [];
  const ops = [];
  let trainings = lt, training = lc, dartSets = ls, added = 0, setsAdded = 0;
  let armory = armoryRecord(local.armory); // AR5 : pièces de rechange (réglage `armory`)
  if (mode === 'replace') {
    if (backup.trainings) {
      ops.push({ store: 'trainings', clear: true });
      trainings = backup.trainings; training = backup.training;
      for (const r of trainings) ops.push({ store: 'trainings', put: r });
      if (training) ops.push({ store: 'trainings', put: training });
      added = trainings.length + (training ? 1 : 0);
    }
    if (backup.dartSets) {
      ops.push({ store: 'dartsets', clear: true });
      dartSets = backup.dartSets;
      for (const x of dartSets) ops.push({ store: 'dartsets', put: x });
      setsAdded = dartSets.length;
    }
    // la clé est présente (même vide) : l'armurerie de la sauvegarde remplace celle d'ici ; une sauvegarde sans la clé (ancienne) la laisse
    if (backup.settings.armory) { armory = backup.settings.armory; ops.push(armory.parts.length ? { store: 'settings', key: 'armory', put: armory } : { store: 'settings', del: 'armory' }); }
  } else {
    const have = new Set([...lt.map(r => r.id), ...(lc ? [lc.id] : [])]);
    const fresh = (backup.trainings || []).filter(r => !have.has(r.id));
    if (backup.training && !have.has(backup.training.id)) {
      if (lc) fresh.push({ ...backup.training, endedAt: backup.training.startedAt, stopped: true });
      else { training = backup.training; ops.push({ store: 'trainings', put: training }); added++; }
    }
    for (const r of fresh) ops.push({ store: 'trainings', put: r });
    trainings = [...lt, ...fresh];
    added += fresh.length;
    const haveSets = new Set(ls.map(x => x.id));
    const newSets = (backup.dartSets || []).filter(x => !haveSets.has(x.id));
    for (const x of newSets) ops.push({ store: 'dartsets', put: x });
    dartSets = [...ls, ...newSets];
    setsAdded = newSets.length;
    if (backup.settings.armory) {
      const merged = armoryMerge(armory, backup.settings.armory);
      if (merged.parts.length !== armory.parts.length) { armory = merged; ops.push({ store: 'settings', key: 'armory', put: armory }); }
    }
  }
  return { ops, state: { trainings, training, dartSets, armory }, counts: { trainingsAdded: added, dartSetsAdded: setsAdded } };
}

function gamesPlan(local, backup, mode) {
  if (mode === 'replace') {
    const ops = [{ store: 'players', clear: true }, { store: 'games', clear: true }];
    for (const p of backup.players) ops.push({ store: 'players', put: p });
    for (const g of backup.games) ops.push({ store: 'games', put: g });
    if (backup.current) ops.push({ store: 'games', put: backup.current });
    let display = backup.settings.display ? { ...local.display, ...backup.settings.display } : local.display;
    // 0.26.1 : le profil principal (`display.profile`) voyage avec la sauvegarde ; s'il ne désigne aucun joueur de la sauvegarde, il est retiré.
    if (display && display.profile !== undefined && !backup.players.some(p => p.id === display.profile)) { display = { ...display }; delete display.profile; }
    ops.push({ store: 'settings', key: 'display', put: display });
    if (backup.settings.lastSetup) ops.push({ store: 'settings', key: 'lastSetup', put: backup.settings.lastSetup });
    else ops.push({ store: 'settings', del: 'lastSetup' });
    ops.push({ store: 'settings', del: 'autoclose' }); // 0.27.4 : avis de clôture automatique d'avant (m8)
    // Lot 8 du 23/11 : soirée en cours et derniers choix de l'entraînement, s'ils sont dans la sauvegarde.
    if (backup.settings.soiree) ops.push({ store: 'settings', key: 'soiree', put: backup.settings.soiree });
    // 0.35.0 : registre des verres remplacé par celui de la sauvegarde ; sans lui (ancienne sauvegarde), il est retiré puis reconstruit par la migration.
    const soirees = backup.settings.soirees && Object.keys(backup.settings.soirees).length ? backup.settings.soirees : {};
    ops.push(Object.keys(soirees).length ? { store: 'settings', key: 'soirees', put: soirees } : { store: 'settings', del: 'soirees' });
    if (backup.settings.training) ops.push({ store: 'settings', key: 'training', put: backup.settings.training });
    return {
      ops,
      state: { players: backup.players, games: backup.games, current: backup.current, display, lastSetup: backup.settings.lastSetup, soiree: backup.settings.soiree || undefined, soirees, trSetup: backup.settings.training || undefined },
      counts: { playersAdded: backup.players.length, gamesAdded: backup.games.length + (backup.current ? 1 : 0), currentSkipped: false },
    };
  }
  const havePlayers = new Set(local.players.map(p => p.id));
  const haveGames = new Set([...local.games.map(g => g.id), ...(local.current ? [local.current.id] : [])]);
  const newPlayers = backup.players.filter(p => !havePlayers.has(p.id));
  const newGames = backup.games.filter(g => !haveGames.has(g.id));
  let current = local.current;
  let currentSkipped = false;
  if (backup.current && !haveGames.has(backup.current.id)) {
    if (current) { newGames.push({ ...backup.current, endedAt: backup.current.startedAt, abandoned: true }); currentSkipped = true; } else current = backup.current;
  }
  // 0.26.1 : fusion — le profil principal du téléphone reste ; sans profil ici, celui de la sauvegarde est adopté s'il existe.
  const allPlayers = [...local.players, ...newPlayers];
  const bp = backup.settings.display && backup.settings.display.profile;
  const adopt = !(local.display && local.display.profile) && local.players.length === 0 && typeof bp === 'string' && allPlayers.some(p => p.id === bp);
  const display = adopt ? { ...local.display, profile: bp } : local.display;
  const ops = [
    ...newPlayers.map(p => ({ store: 'players', put: p })),
    ...newGames.map(g => ({ store: 'games', put: g })),
    ...(current && current !== local.current ? [{ store: 'games', put: current }] : []),
    ...(adopt ? [{ store: 'settings', key: 'display', put: display }] : []),
  ];
  // 0.35.0 : fusion du registre des verres (union par soirée, sans doublon joueur + instant).
  let soirees = local.soirees || {};
  if (backup.settings.soirees && Object.keys(backup.settings.soirees).length) {
    soirees = mergeSoirees(soirees, backup.settings.soirees);
    if (Object.keys(soirees).length !== Object.keys(local.soirees || {}).length) ops.push({ store: 'settings', key: 'soirees', put: soirees });
  }
  return {
    ops,
    state: { players: allPlayers, games: [...local.games, ...newGames], current, display, lastSetup: local.lastSetup, soirees },
    counts: { playersAdded: newPlayers.length, gamesAdded: newGames.length + (current && current !== local.current ? 1 : 0), currentSkipped },
  };
}
