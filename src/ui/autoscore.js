// Strela — comptage automatique (Autodarts), côté écran (0.37.0) : transport, touche AUTO, branchement sur la saisie.
//
// Principe : aucun écran de jeu ne change. Les fléchettes lues par les caméras entrent par la MÊME porte que la saisie à la
// voix (adaptateurs de voiceinput.js : play(dart, pos), undo, validate, ready, snap) ; VALIDER et ANNULER restent ceux de la
// saisie à la main. Le point donné par Autodarts est enregistré comme un doigt posé sur la cible (`pos`, repère de Strela).
// Moteur pur : src/engine/autoscore.js (lecture des instantanés, suivi sans doublon, journal des corrections).
//
// TRANSPORT (le Board Manager d'Autodarts répond en HTTP sur le port 3180, sans authentification) :
//   - navigateur, page servie en http : `fetch(<hôte>/api/state)` toutes les 250 ms (2 s une fois la liaison perdue) ;
//   - APK (variante github) : la coquille interroge elle-même (pas de blocage « contenu mixte » ni de CORS). Passerelle :
//       strelaNative.autoscoreStart(url)  → 'started' ; la coquille lit GET <url>/api/state toutes les 250 ms (2 s après un échec),
//                                           et GET <url>/api/version une fois (réessayée tant qu'elle échoue)
//       strelaNative.autoscoreStop()      → arrête l'interrogation
//       strelaNative.autoscoreProbe(url)  → 'started' ; un seul essai (version + état), résultat par l'événement
//     Événement « strela-native » (detail.autoscore) :
//       { type: 'state', body: '<texte JSON de /api/state>', version: '2.1.0' }   à chaque lecture réussie (version si connue)
//       { type: 'error', error: 'message' }                                       à chaque lecture ratée
//       { type: 'probe', ok: true|false, version: '2.1.0', body: '<texte JSON>', error: 'message' }
//   La variante play n'a ni ces méthodes ni la touche : `autoscoreAvailable()` y est faux.

import { store, saveSetting } from './store.js';
import { refresh } from './nav.js';
import { isApk, bridge, call, onNative, variant } from './native.js';
import { ico } from './dom.js';
import { adapterFor, VOICE_ROUTES } from './voiceinput.js';
import { readState, createTracker, logCorrection, logCamDart } from '../engine/autoscore.js';
import { formatDart } from '../engine/darts.js';

export const SETTINGS_ROUTE = '#/reglages/comptage-auto';
const FAILS_MAX = 3;      // échecs de suite avant « perdue »
const POLL_MS = 250;
const RETRY_MS = 2000;

/** État affiché (touche, écran Réglages). `forced` : sommaire de maquette et tests. */
const st = { link: 'idle', fails: 0, version: '', shape: '', last: '', forced: false, test: null };
export const autoscoreState = () => st;
/** Sommaire de maquette : état imposé (disponible d'office, sans interrogation) ; sans argument, tout est effacé. */
export function presetAutoscore(p = null) {
  stopRun();
  Object.assign(st, { link: 'idle', fails: 0, version: '', shape: '', last: '', forced: !!p, test: null });
  tracker = createTracker();
  if (p) {
    const { hold, ...rest } = p;
    Object.assign(st, rest);
    if (hold) { tracker.hold(); }
  }
}

// ------------------------------------------------------------------ réglage et disponibilité
/** `autoscore` : { host, on } ; l'hôte est une IP ou un nom, port 3180 implicite sauf « hôte:port ». */
export const autoscoreSetting = () => ({ host: '', on: false, ...(store.settings.autoscore || {}) });

/** « 192.168.1.42 » → « http://192.168.1.42:3180 » ; « boitier:3181 » garde son port ; vide si pas d'hôte. */
export function hostUrl(host) {
  const h = String(host || '').trim().replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '');
  if (!h) return '';
  // IPv6 : « [fe80::1]:3180 » garde son port, « [fe80::1] » reçoit 3180, « fe80::1 » (sans crochets) est un hôte sans port.
  if (h.startsWith('[')) {
    if (/\]:\d+$/.test(h)) return `http://${h}`;
    return /\]$/.test(h) ? `http://${h}:3180` : '';
  }
  if ((h.match(/:/g) || []).length > 1) return `http://[${h}]:3180`;
  return `http://${/:\d+$/.test(h) ? h : `${h}:3180`}`;
}

const nativeReady = () => { const b = bridge(); return !!b && typeof b.autoscoreStart === 'function'; };

/**
 * Le comptage auto est-il possible ici ? Dans l'APK github avec la passerelle (autoscoreStart), ou dans un navigateur dont la
 * page est servie en http (une page https ne peut pas joindre un boîtier en http). Jamais dans la variante play.
 */
export function autoscoreAvailable() {
  if (st.forced) return true;
  if (isApk()) return variant() !== 'play' && nativeReady();
  return typeof location !== 'undefined' && location.protocol === 'http:';
}
/** Pourquoi pas ? (texte d'aide de l'écran Réglages) ; '' si c'est possible. */
export function autoscoreWhyNot() {
  if (autoscoreAvailable()) return '';
  if (isApk()) return variant() === 'play' ? 'Absent de la version Google Play : cette version n\'a pas accès au réseau local.' : 'Cette version de l\'appli ne sait pas encore joindre le boîtier : mets l\'appli à jour.';
  return 'Cette page est servie en https (GitHub Pages) : le navigateur refuse de joindre un boîtier en http sur ton réseau. Le comptage auto marche dans l\'appli Android ou avec Strela servi en http.';
}
/** La touche AUTO apparaît : possible et un hôte réglé. */
export const autoscoreConfigured = () => autoscoreAvailable() && !!autoscoreSetting().host.trim();
/** Les caméras comptent : touche allumée. */
export const autoscoreOn = () => autoscoreConfigured() && autoscoreSetting().on === true;

// ------------------------------------------------------------------ transport
let gen = 0;          // course : une lecture arrivée après stop() est jetée
let timer = 0;
let nativeCb = null;  // { onState, onError } côté APK
let probeCb = null;

onNative(d => {
  const a = d && d.autoscore;
  if (!a) return;
  if (a.type === 'state' && nativeCb) {
    if (a.version) st.version = String(a.version);
    let json = null;
    try { json = JSON.parse(a.body); } catch (e) { /* illisible : forme inconnue */ }
    nativeCb.onState(json);
  } else if (a.type === 'error' && nativeCb) nativeCb.onError(a.error || 'erreur');
  else if (a.type === 'resumed') restart(); // la coquille revient au premier plan : l'interrogation avait été coupée
  else if (a.type === 'probe' && probeCb) { const cb = probeCb; probeCb = null; cb(a); }
});

async function getText(url, ms = 1500) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { cache: 'no-store', signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(t); }
}

/** Interface de transport : start(url, onState(json|null), onError(message)), stop(). */
export const transport = {
  start(url, onState, onError) {
    transport.stop();
    const my = ++gen;
    if (nativeReady()) { nativeCb = { onState, onError }; call('autoscoreStart', url); return; }
    const tick = async () => {
      if (my !== gen) return;
      let body = null, failed = null;
      try { body = await getText(`${url}/api/state`); } catch (e) { failed = (e && e.message) || 'injoignable'; }
      if (my !== gen) return;
      if (failed !== null) onError(failed);
      else {
        let json = null;
        try { json = JSON.parse(body); } catch (e) { /* illisible : forme inconnue */ }
        onState(json);
        if (!st.version) getText(`${url}/api/version`).then(v => { if (my === gen) st.version = v.trim(); }, () => {});
      }
      if (my === gen) timer = setTimeout(tick, st.link === 'lost' ? RETRY_MS : POLL_MS);
    };
    tick();
  },
  stop() {
    gen++;
    clearTimeout(timer);
    if (nativeCb) call('autoscoreStop');
    nativeCb = null;
  },
};

/** Un seul essai pour TESTER : { ok, version, shape, error }. */
export async function probe(url) {
  if (nativeReady()) {
    const r = await new Promise(res => { probeCb = res; call('autoscoreProbe', url); setTimeout(() => { if (probeCb === res) { probeCb = null; res({ ok: false, error: 'pas de réponse' }); } }, 6000); });
    if (!r.ok) return { ok: false, error: r.error || 'injoignable' };
    let json = null;
    try { json = JSON.parse(r.body); } catch (e) { /* */ }
    return { ok: true, version: r.version || '', shape: readState(json).shape };
  }
  try {
    const body = await getText(`${url}/api/state`, 3000);
    let version = '';
    try { version = (await getText(`${url}/api/version`, 3000)).trim(); } catch (e) { /* version facultative */ }
    let json = null;
    try { json = JSON.parse(body); } catch (e) { /* */ }
    return { ok: true, version, shape: readState(json).shape };
  } catch (e) { return { ok: false, error: (e && e.message) || 'injoignable' }; }
}

// ------------------------------------------------------------------ suivi de la volée
let tracker = createTracker();
const accepted = new Set();    // rangs de la volée caméra déjà traités (une reprise après coupure ne les rejoue pas)
const pend = new Map();        // rang → événement : fléchette vue pendant une pause / un panneau, à rejouer quand la saisie est prête
const marks = new Map();       // rang dans la partie → { det, pos, cam } : fléchettes venues des caméras, gardées en mémoire
const annulled = new Map();    // rang → { det, pos, cam } : fléchette caméra annulée, en attente d'être remplacée
let curId = null;              // partie à laquelle se rapportent marks / annulled

const same = (a, b) => !!a && !!b && a.segment === b.segment && a.multiplier === b.multiplier;
const onGameRoute = () => VOICE_ROUTES.includes(location.hash);
/** Fléchettes de la volée de Strela en cours (adaptateurs sans `visit` : reste de la division par 3). */
const visitOf = sn => (typeof sn.visit === 'number' ? sn.visit : sn.darts.length % 3);

function saveLog(entries) {
  if (!entries.length) return;
  saveSetting('autoscoreLog', entries.reduce((log, f) => f(log), store.settings.autoscoreLog || []));
}

/**
 * Rapproche la partie de ce que les caméras ont donné : une fléchette caméra annulée puis remplacée à la main, ou corrigée
 * dans le panneau, est une correction (journal `fix`). La saisie manuelle n'est jamais écrasée.
 */
function sync(a = adapterFor(location.hash)) {
  const sn = a && a.snap && a.snap();
  if (!sn) return;
  if (sn.id !== curId) { curId = sn.id; marks.clear(); annulled.clear(); accepted.clear(); pend.clear(); }
  const out = [];
  const fix = (m, now) => log => logCorrection(log, { detected: m.det, corrected: { segment: now.segment, multiplier: now.multiplier }, pos: m.pos, at: Date.now() });
  for (const [i, m] of [...marks]) {
    if (!sn.darts[i]) { annulled.set(i, m); marks.delete(i); }
    else if (!same(sn.darts[i], m.det)) { out.push(fix(m, sn.darts[i])); marks.delete(i); }
  }
  for (const [i, m] of [...annulled]) if (sn.darts[i] && !marks.has(i)) { out.push(fix(m, sn.darts[i])); annulled.delete(i); }
  saveLog(out);
}

/** Les fléchettes caméra gardées sans correction entrent au journal (volée validée, manche ou partie finie, retrait). */
function flushMarks(a = adapterFor(location.hash)) {
  const sn = a && a.snap && a.snap();
  const out = [];
  if (sn) for (const [i, m] of marks) if (same(sn.darts[i], m.det)) out.push(log => logCamDart(log, { detected: m.det, pos: m.pos, at: Date.now() }));
  marks.clear(); annulled.clear();
  saveLog(out);
}

/** La volée en cours est close (VALIDER, manche ou partie gagnée) : journal, puis attente du retrait des fléchettes. */
function closeVisit(a = adapterFor(location.hash)) {
  // `a` : l'écran de saisie qui vient de finir la manche ou la partie (l'adresse a déjà changé quand on arrive ici).
  sync(a);
  flushMarks(a);
  accepted.clear();
  pend.clear();
  tracker.hold();
  notify();
}

/** Le joueur a VALIDÉ la volée (X01, Cricket) : on garde ses fléchettes caméra au journal, puis on attend le retrait. */
export function autoscoreValidated() {
  if (!autoscoreOn()) return;
  closeVisit();
}

/**
 * Une fléchette lue par les caméras entre par la porte de la saisie. Règle : la fléchette de rang i de la volée caméra n'est jouée
 * que si la volée de Strela compte exactement i fléchettes ; si Strela en a déjà plus (saisie à la main), elle est ignorée.
 */
function playDart(ev, a) {
  if (accepted.has(ev.index)) return; // reprise après coupure : déjà comptée
  accepted.add(ev.index);
  sync(); // d'abord ce que la main a changé
  const sn = a.snap && a.snap();
  if (!sn) return; // partie en ligne : pas de comptage auto
  if (visitOf(sn) !== ev.index) return; // déjà tapée à la main (ou fléchette précédente refusée) : jamais deux fois
  const n0 = sn.darts.length;
  if (!a.play(ev.dart, ev.pos)) return; // bust, finition, volée pleine : ignorée
  annulled.delete(n0);
  marks.set(n0, { det: { segment: ev.dart.segment, multiplier: ev.dart.multiplier }, pos: ev.pos, cam: ev.index });
  const after = a.snap && a.snap();
  if (after && after.end) closeVisit(a); // manche ou partie gagnée aux caméras : volée au journal, retrait attendu
}

function onDart(ev) {
  const a = adapterFor(location.hash);
  if (!a) return;
  if (!a.ready()) { pend.set(ev.index, ev); return; } // pause, panneau, verres : ni perdue ni marquée traitée, rejouée plus tard
  playDart(ev, a);
}

/** La saisie est de nouveau prête : on rejoue, dans l'ordre, ce qui a été vu pendant l'attente. */
function replayPending() {
  if (!pend.size) return;
  const a = adapterFor(location.hash);
  if (!a || !a.ready()) return;
  const evs = [...pend.values()].sort((x, y) => x.index - y.index);
  pend.clear();
  for (const ev of evs) playDart(ev, a);
}

/**
 * Autodarts a changé la fléchette de rang i déjà vue : appliquée seulement si elle vient des caméras, n'a pas été touchée à la
 * main et est la DERNIÈRE de la volée de Strela (ANNULER puis rejouer) ; sinon ignorée (la main reste prioritaire).
 */
function onRevise(ev) {
  const a = adapterFor(location.hash);
  if (!a || !a.ready()) return;
  sync();
  const sn = a.snap && a.snap();
  if (!sn) return;
  const last = sn.darts.length - 1;
  const m = marks.get(last);
  if (!m || m.cam !== ev.index || visitOf(sn) !== ev.index + 1 || !same(sn.darts[last], m.det)) return;
  if (!a.undo()) return;
  marks.delete(last);
  if (a.play(ev.dart, ev.pos)) marks.set(last, { det: { segment: ev.dart.segment, multiplier: ev.dart.multiplier }, pos: ev.pos, cam: ev.index });
  else if (a.play(m.det, m.pos)) marks.set(last, m); // refusée : on remet ce qu'on avait
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'dart') onDart(ev);
    else if (ev.type === 'revise') onRevise(ev);
    else if (ev.type === 'takeout') {
      const a = adapterFor(location.hash);
      if (a && a.noValidate) { sync(); flushMarks(); } // entraînement : pas de VALIDER, le retrait clôt la volée
      accepted.clear();
      pend.clear();
    }
  }
}

/** Un instantané arrive (lu ou venu de l'APK). */
function onState(json) {
  const was = keyState() + st.link + st.version + st.last;
  if (st.link === 'lost') { tracker.reset(); }
  st.fails = 0;
  const s = readState(json);
  st.shape = s.shape;
  st.link = s.shape === 'unknown' ? 'unknown' : 'ok';
  const lastRead = s.darts.length ? s.darts[s.darts.length - 1].dart : null;
  st.last = lastRead ? formatDart(lastRead) : st.last;
  if (autoscoreOn() && onGameRoute()) {
    if (a_ready()) { sync(); replayPending(); }
    const evs = tracker.update(s);
    if (evs.some(e => e.type === 'unknown')) st.link = 'unknown';
    handleEvents(evs);
  } else if (!autoscoreOn()) tracker.update(s);
  if (was !== keyState() + st.link + st.version + st.last) notify();
}
const a_ready = () => !!adapterFor(location.hash);

function onError() {
  const was = keyState() + st.link;
  st.fails++;
  if (st.fails >= FAILS_MAX) st.link = 'lost';
  if (was !== keyState() + st.link) notify();
}

/** Redessine si l'écran affiché montre l'état (jeu, ou Réglages › Comptage auto hors saisie au clavier). */
function notify() {
  if (onGameRoute()) refresh();
  else if (location.hash === SETTINGS_ROUTE && !(document.activeElement && document.activeElement.tagName === 'INPUT')) refresh();
}

// ------------------------------------------------------------------ marche / arrêt
let running = '';
/**
 * Retour au premier plan (la coquille a coupé l'interrogation à `onPause` : événement `resumed`, ou la page redevient visible) :
 * on repart de zéro. `running` revient à vide pour que `autoscoreRoute` relance ; en attendant un instantané, la touche est en « attente ».
 */
function restart() {
  if (!running) return;
  stopRun();
  st.link = 'wait'; st.fails = 0;
  autoscoreRoute();
  notify();
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') restart(); });
function stopRun() { if (running) transport.stop(); running = ''; }
/** À chaque changement d'écran ou de réglage : interroger seulement quand c'est utile (en jeu touche allumée, ou écran Réglages). */
export function autoscoreRoute(hash = location.hash) {
  if (st.forced) return;
  const url = autoscoreConfigured() ? hostUrl(autoscoreSetting().host) : '';
  const wants = url && ((autoscoreSetting().on && VOICE_ROUTES.includes(hash)) || hash === SETTINGS_ROUTE);
  if (!wants) { if (running) { stopRun(); if (st.link !== 'idle') { st.link = 'idle'; st.fails = 0; } } return; }
  if (running === url) return;
  stopRun();
  running = url;
  st.version = '';
  st.fails = 0;
  st.link = 'wait'; // allumée, mais rien n'est encore lu : la touche ne se présente pas comme prête
  tracker.reset();
  accepted.clear(); // (re)départ : les rangs de l'ancienne volée (manche, partie, séance finie, coupure) ne comptent plus
  pend.clear();
  transport.start(url, onState, onError);
}

// ------------------------------------------------------------------ touche AUTO
/** 'off' | 'wait' (aucun instantané reçu) | 'on' | 'hold' (attente du retrait) | 'lost' (liaison perdue ou forme inconnue). */
export function keyState() {
  if (!autoscoreOn()) return 'off';
  if (st.link === 'lost' || st.link === 'unknown') return 'lost';
  if (st.link === 'wait') return 'wait'; // allumée mais rien encore lu : on ne fait pas croire qu'elle lit
  return tracker.state === 'hold' ? 'hold' : 'on';
}
const LABEL = { off: 'AUTO', wait: 'ATTENTE', on: 'AUTO', hold: 'RETRAIT', lost: 'PERDUE' };
const ARIA = { off: 'Comptage automatique éteint', wait: 'Comptage automatique allumé : en attente du boîtier', on: 'Comptage automatique allumé', hold: 'Comptage automatique : attente du retrait des fléchettes', lost: 'Comptage automatique : liaison perdue, saisie à la main' };

/** Touche du pavé (X01) ; vide si le comptage auto n'est pas disponible ou sans hôte. */
export function autoKey() {
  if (!autoscoreConfigured()) return '';
  const k = keyState();
  return `<button type="button" class="key cam ${k}" data-act="cam-toggle" data-press aria-pressed="${autoscoreSetting().on}" aria-label="${ARIA[k]}"><span class="kl">${ico('camera')}<small>${LABEL[k]}</small></span></button>`;
}
/** Bouton du bandeau (Cricket, entraînement), à côté du micro ; `cls` : classe du bandeau (pause, act). */
export function autoButton(cls = 'pause') {
  if (!autoscoreConfigured()) return '';
  const k = keyState();
  return `<button type="button" class="${cls} cam ${k}" data-act="cam-toggle" data-press aria-pressed="${autoscoreSetting().on}" aria-label="${ARIA[k]}">${ico('camera')}</button>`;
}

// ------------------------------------------------------------------ actions
const TESTS = { busy: false, msg: '', alert: false };
export const actions = {
  'cam-toggle'() {
    const s = autoscoreSetting();
    saveSetting('autoscore', { ...s, on: !s.on });
    if (!s.on) {
      // Allumée avec des fléchettes déjà plantées : elles sont « vues », jamais injectées (comme après VALIDER, on attend le retrait).
      tracker.hold(); accepted.clear(); pend.clear(); st.link = 'wait';
      stopRun();
    }
    autoscoreRoute();
    refresh();
  },
  async 'cam-test'() {
    const url = hostUrl(autoscoreSetting().host);
    if (!url || st.test?.busy) return;
    st.test = { ...TESTS, busy: true, msg: 'Je cherche le boîtier…' };
    refresh();
    const r = await probe(url);
    st.test = r.ok
      ? { busy: false, alert: r.shape === 'unknown', msg: `Autodarts ${r.version || '(version inconnue)'} · ${r.shape === 'unknown' ? 'forme inconnue : Strela ne compte rien' : `forme ${r.shape} reconnue`}` }
      : { busy: false, alert: true, msg: `Boîtier injoignable (${r.error}). Vérifie l'adresse et que l'ordinateur est sur le même Wi-Fi.` };
    refresh();
  },
};
let hostTimer = 0;
export const inputs = {
  'cam-host'(v) {
    saveSetting('autoscore', { ...autoscoreSetting(), host: v.trim() });
    st.test = null;
    const btn = typeof document !== 'undefined' && document.querySelector('[data-act="cam-test"]'); // pas de redessin : le champ garde le focus
    if (btn) btn.disabled = !hostUrl(v) || !autoscoreAvailable();
    clearTimeout(hostTimer);
    hostTimer = setTimeout(() => { stopRun(); st.link = 'idle'; st.version = ''; st.last = ''; autoscoreRoute(); }, 700);
  },
};
