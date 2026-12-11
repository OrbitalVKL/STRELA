// Strela — comptage automatique (Autodarts), moteur pur : lecture de l'instantané du Board Manager, suivi de la volée
// sans double compte, journal des corrections et fiabilité. Aucune dépendance, aucun DOM, aucun réseau.
// Spécification : lot 0.37.0 (Autodarts répond en HTTP sur le port 3180, /api/state interrogé ~4 fois par seconde).

import { makeDart, BULL, SINGLE, DOUBLE, TRIPLE, MISS } from './darts.js';
import { SECTORS, RINGS, OFF_R, segmentAt } from './board.js';

/** Rayon Autodarts du bord extérieur du double (à confirmer sur le vrai matériel). */
export const AD_RADIUS = 1;

/** Taille maximale du journal des corrections. */
export const LOG_MAX = 500;

const round3 = v => Math.round(v * 1000) / 1000;

/**
 * Coordonnées Autodarts (y vers le 20) → repère de Strela (y vers le bas), arrondies à 3 décimales.
 * `dart` (facultatif) : la position n'est gardée que si elle retombe sur la même case (raté : dans OFF_R), sinon null.
 */
export function toStrelaPos(x, y, dart = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const pos = [round3(x / AD_RADIUS), round3(-y / AD_RADIUS)];
  if (pos[0] === 0) pos[0] = 0; // pas de -0
  if (pos[1] === 0) pos[1] = 0;
  if (!dart) return pos;
  const hit = segmentAt(pos[0], pos[1]);
  if (hit) return hit.segment === dart.segment && hit.multiplier === dart.multiplier ? pos : null;
  return dart.segment === MISS && Math.hypot(pos[0], pos[1]) <= OFF_R ? pos : null;
}

// Lit une fléchette d'un instantané (formes 2.0 et 2.1) ; null si elle n'est pas reconnaissable.
function readThrow(t) {
  if (!t || typeof t !== 'object') return null;
  const nested = t.segment && typeof t.segment === 'object';
  const seg = nested ? t.segment : t;
  const name = String(nested ? seg.name ?? '' : t.segmentName ?? '').trim();
  const number = nested ? seg.number : t.segmentNumber;
  const bed = String((nested ? seg.bed : t.bed) ?? '');
  const mult = nested ? seg.multiplier : t.multiplier;
  const up = name.toUpperCase();
  let dart = null;
  if (bed === 'Outside' || up === 'OUTSIDE' || up === 'MISS' || number === 0) dart = makeDart(MISS, SINGLE);
  else if (up === 'BULL' || up === 'D25' || up === '50' || (number === 25 && (mult === 2 || bed === 'Double'))) dart = makeDart(BULL, DOUBLE);
  else if (up === '25' || up === 'S25' || (number === 25 && (mult === 1 || mult === undefined))) dart = makeDart(BULL, SINGLE);
  else if (Number.isInteger(number) && number >= 1 && number <= 20) {
    const m = mult === 2 || mult === 3 ? mult : bed === 'Double' ? DOUBLE : bed === 'Triple' ? TRIPLE : SINGLE;
    if (mult !== undefined && ![1, 2, 3].includes(mult)) return null;
    dart = makeDart(number, m);
  }
  if (!dart) return null;
  const failed = t.failed === true;
  const cx = nested ? t.coords?.x : t.coordsX;
  const cy = nested ? t.coords?.y : t.coordsY;
  const pos = failed || dart.segment === MISS && bed === 'Outside' && !(Number.isFinite(cx) && Number.isFinite(cy)) ? null : toStrelaPos(cx, cy, dart);
  return { dart, pos, bouncer: t.bouncer === true };
}

const isTakeoutStarted = s => /^takeout\s*started$/i.test(s) || /^takeout\s*in\s*progress$/i.test(s);
const isTakeoutFinished = s => /^takeout\s*finished$/i.test(s);

/**
 * Instantané Autodarts → { shape, darts: [{ dart, pos, bouncer }], takeout, empty }.
 * shape 'unknown' : forme non reconnue (rien ne doit être compté).
 */
export function readState(json) {
  const unknown = { shape: 'unknown', darts: [], takeout: 'none', empty: true };
  if (!json || typeof json !== 'object' || Array.isArray(json)) return unknown;
  const hasList = Array.isArray(json.throws);
  const looksKnown = 'connected' in json || 'status' in json || 'event' in json || 'running' in json;
  if (!hasList && !looksKnown) return unknown;
  if (!hasList && json.throws !== undefined && json.throws !== null) return unknown;
  const list = hasList ? json.throws : [];
  const darts = [];
  let flat = false, nested = false;
  for (const t of list) {
    const r = readThrow(t);
    if (!r) return unknown;
    if (t.segment && typeof t.segment === 'object') nested = true; else flat = true;
    darts.push(r);
  }
  if (nested && flat) return unknown;
  let shape;
  if (nested) shape = '2.0';
  else if (flat) shape = '2.1';
  else if ('numThrows' in json || (typeof json.event === 'string' && /\s/.test(json.event))) shape = '2.0';
  else if ('takeoutInProgress' in json || (typeof json.event === 'string' && /^[a-z]+[A-Z]/.test(json.event))) shape = '2.1';
  else shape = '2.0';
  const ev = String(json.event ?? ''), st = String(json.status ?? '');
  let takeout = 'none';
  if (isTakeoutFinished(ev) || isTakeoutFinished(st) || /^takeoutFinished$/i.test(ev)) takeout = 'finished';
  else if (json.takeoutInProgress === true || isTakeoutStarted(ev) || isTakeoutStarted(st) || /^takeoutStarted$/i.test(ev) || /^takeoutInProgress$/i.test(st)) takeout = 'started';
  return { shape, darts, takeout, empty: darts.length === 0 };
}

const keyOf = r => `${r.dart.segment}/${r.dart.multiplier}/${r.pos ? r.pos.join(',') : '-'}`;

/**
 * Suit les instantanés successifs d'une volée et renvoie des événements, sans jamais compter deux fois :
 * { type: 'dart' | 'revise', index, dart, pos, bouncer }, { type: 'takeout' }, { type: 'unknown' }.
 * `state` : 'ready' | 'hold' (après VALIDER, on attend le retrait) | 'unknown' (forme inconnue en cours).
 */
export function createTracker() {
  let seen = [];        // clés des fléchettes déjà vues dans la volée, par rang
  let mode = 'ready';   // 'ready' | 'hold'
  let unk = false;
  let started = false;  // un retrait a commencé
  let needRef = false;  // après reset : le prochain instantané sert de référence
  let prior = false;    // des fléchettes étaient suivies avant reset() : une cible vide ensuite vaut retrait
  return {
    get state() { return unk ? 'unknown' : mode; },
    /** Après VALIDER côté Strela : ignorer tout jusqu'au prochain retrait fini ou cible vide. */
    hold() { mode = 'hold'; seen = []; },
    /** À la reconnexion : le prochain instantané sert de référence. */
    reset() { if (seen.length > 0 || started) prior = true; seen = []; needRef = true; unk = false; started = false; },
    update(raw) {
      const s = raw && raw.shape && Array.isArray(raw.darts) ? raw : readState(raw);
      if (s.shape === 'unknown') {
        if (unk) return [];
        unk = true;
        return [{ type: 'unknown' }];
      }
      unk = false;
      const out = [];
      if (s.takeout === 'started') { started = true; needRef = false; return out; }
      if (s.empty || s.takeout === 'finished') {
        const had = seen.length > 0 || mode === 'hold' || started || prior;
        seen = []; mode = 'ready'; started = false; needRef = false; prior = false;
        if (had) out.push({ type: 'takeout' });
        return out;
      }
      if (started) { started = false; } // des fléchettes réapparaissent : nouvelle volée sans retrait annoncé
      if (mode === 'hold') { needRef = false; return out; }
      if (needRef) {
        needRef = false; prior = false;
        s.darts.forEach((r, i) => {
          seen[i] = keyOf(r);
          if (i < 3) out.push({ type: 'dart', index: i, dart: r.dart, pos: r.pos, bouncer: r.bouncer });
        });
        return out;
      }
      s.darts.forEach((r, i) => {
        if (i > 2) return;
        const k = keyOf(r);
        if (i >= seen.length) {
          seen[i] = k;
          out.push({ type: 'dart', index: i, dart: r.dart, pos: r.pos, bouncer: r.bouncer });
        } else if (seen[i] !== k) {
          seen[i] = k;
          out.push({ type: 'revise', index: i, dart: r.dart, pos: r.pos, bouncer: r.bouncer });
        }
      });
      return out;
    },
  };
}

// ——— Journal des corrections ———

const plain = d => (d ? { segment: d.segment, multiplier: d.multiplier } : null);

function push(log, entry) {
  const next = [...(Array.isArray(log) ? log : []), entry];
  return next.length > LOG_MAX ? next.slice(next.length - LOG_MAX) : next;
}

/** Ajoute une correction (la caméra a lu `detected`, le joueur a mis `corrected`) ; renvoie un nouveau tableau. */
export function logCorrection(log, { detected, corrected, pos = null, at = 0 }) {
  return push(log, { kind: 'fix', detected: plain(detected), corrected: plain(corrected), pos: pos ? [pos[0], pos[1]] : null, at });
}

/** Ajoute une fléchette de la caméra gardée telle quelle. */
export function logCamDart(log, { detected, dart, pos = null, at = 0 }) {
  const d = detected || dart;
  return push(log, { kind: 'ok', detected: plain(d), corrected: plain(d), pos: pos ? [pos[0], pos[1]] : null, at });
}

// Rang d'anneau de l'intérieur vers l'extérieur ; null si indéterminable (simple sans position).
function ringRank(d, pos) {
  if (!d) return null;
  if (d.segment === BULL) return d.multiplier === DOUBLE ? 0 : 1;
  if (d.segment === MISS) return 6;
  if (d.multiplier === TRIPLE) return 3;
  if (d.multiplier === DOUBLE) return 5;
  if (!pos) return null;
  const r = Math.hypot(pos[0], pos[1]);
  return r < (RINGS.tripleIn + RINGS.doubleIn) / 2 ? 2 : 4;
}

const pct = (n, d) => (d > 0 ? Math.round((n / d) * 100) : null);

/**
 * Fiabilité de la caméra : { total, rightPct, byZone: { triple, double, bull }, lean }.
 * lean : tendance de la caméra, d'après les corrections (au moins 20) — 'left' / 'right' = elle lit trop à gauche /
 * à droite (sens horaire : « left » = secteur voisin dans le sens inverse), 'in' / 'out' = trop vers le centre / le bord.
 */
export function reliability(log) {
  const l = Array.isArray(log) ? log : [];
  const total = l.length;
  const fixes = l.filter(e => e.kind === 'fix');
  const zone = pred => {
    const of = l.filter(e => e.detected && pred(e.detected));
    return pct(of.filter(e => e.kind === 'ok').length, of.length);
  };
  const byZone = {
    triple: zone(d => d.multiplier === TRIPLE),
    double: zone(d => d.multiplier === DOUBLE && d.segment !== BULL),
    bull: zone(d => d.segment === BULL),
  };
  let lean = null;
  if (fixes.length >= 20) {
    let cw = 0, ccw = 0, inn = 0, out = 0;
    for (const e of fixes) {
      const a = e.detected, b = e.corrected;
      if (!a || !b) continue;
      const ia = SECTORS.indexOf(a.segment), ib = SECTORS.indexOf(b.segment);
      if (ia >= 0 && ib >= 0 && ia !== ib) {
        const delta = (((ib - ia) % 20) + 20) % 20; // > 0 : le vrai secteur est dans le sens horaire
        if (delta <= 10) cw++; else ccw++;
      } else if (ia === ib || a.segment === b.segment) {
        const ra = ringRank(a, e.pos), rb = ringRank(b, e.pos);
        if (ra !== null && rb !== null && ra !== rb) { if (rb < ra) out++; else inn++; }
      }
    }
    const secT = cw + ccw, ringT = inn + out;
    const cands = [];
    if (secT && Math.max(cw, ccw) / secT >= 0.7) cands.push(cw >= ccw ? ['left', cw] : ['right', ccw]);
    if (ringT && Math.max(inn, out) / ringT >= 0.7) cands.push(out >= inn ? ['out', out] : ['in', inn]);
    if (cands.length) lean = cands.sort((x, y) => y[1] - x[1])[0][0];
  }
  return { total, rightPct: pct(l.filter(e => e.kind === 'ok').length, total), byZone, lean };
}
