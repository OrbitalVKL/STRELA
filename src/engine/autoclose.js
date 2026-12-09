// Strela — clôture automatique des soirées et des séances d'entraînement (lot C3, 0.27.4). Moteur pur, sans DOM.
//
// Règle : une soirée ou une séance d'entraînement restée ouverte sans activité pendant 6 h est close. Le constat se
// fait à l'ouverture de l'appli (et au retour au premier plan), jamais par minuterie. La fin enregistrée est l'heure
// de la DERNIÈRE ACTIVITÉ, pas celle du constat.
//
// Activité = le plus récent instant connu : début, dernier verre, fin ou dernière fléchette (`finishedAt`) d'une
// partie, instant de la dernière écriture d'un enregistrement ouvert (`activeAt`, champ facultatif), et ceux des
// parties de la soirée (`games`). Aucun champ n'est obligatoire : un enregistrement sans `activeAt` se lit comme avant.
//
// Entrée commune : { startedAt, endedAt?, activeAt?, finishedAt?, drinks?: { [joueur]: [{ t } | nombre] },
//                    games?: [même forme] } — une soirée passe ses parties dans `games`, une séance n'en a pas.

export const IDLE_MS = 6 * 3600000;

const isNum = v => typeof v === 'number' && Number.isFinite(v);

/** Instants d'un verre ou d'une liste de verres (un verre : { t } ou, avant la 0.7.1, l'instant seul). */
function drinkTimes(drinks) {
  const out = [];
  if (!drinks || typeof drinks !== 'object') return out;
  for (const list of Object.values(drinks)) {
    if (!Array.isArray(list)) continue;
    for (const d of list) { const t = typeof d === 'number' ? d : d && d.t; if (isNum(t)) out.push(t); }
  }
  return out;
}

/** Dernière activité de l'enregistrement (millisecondes), ou null si rien n'est lisible. */
export function lastActivity(record) {
  if (!record || typeof record !== 'object') return null;
  const all = [record.startedAt, record.endedAt, record.activeAt, record.finishedAt, ...drinkTimes(record.drinks)];
  if (Array.isArray(record.games)) for (const g of record.games) all.push(lastActivity(g));
  const ok = all.filter(isNum);
  return ok.length ? Math.max(...ok) : null;
}

/** Cet enregistrement est-il déjà clos (fin ou clôture notée) ? */
export const isClosed = record => !!record && (isNum(record.endedAt) || isNum(record.closedAt));

/**
 * Faut-il le clore ? Oui s'il est ouvert et inactif depuis `idleMs` ou plus (6 h pile compte). Une horloge qui recule
 * (dernière activité dans le futur) ne clôt rien.
 */
export function shouldClose(record, now, idleMs = IDLE_MS) {
  if (!record || isClosed(record) || !isNum(now)) return false;
  const last = lastActivity(record);
  return last !== null && now - last >= idleMs;
}

/** Instant de fin à enregistrer : la dernière activité (jamais après `now` s'il est donné). */
export function closeAt(record, now = null) {
  const last = lastActivity(record);
  if (last === null) return null;
  return isNum(now) ? Math.min(last, now) : last;
}
