// Strela — bandeau « SÉANCE EN COURS » et avis de clôture automatique (lot C3, 0.27.4, maquette 07 de
// docs/maquettes-refonte-stats/). Composant partagé : accueil et Stats (entrée, Stats › Parties).
//   - un bandeau par soirée ou séance d'entraînement ouverte : durée depuis le début, nombre de parties (ou d'exercices),
//     TERMINER (44 px au moins, confirmation sur une ligne), même fin que celle des écrans de la soirée / de l'entraînement ;
//   - un avis par clôture automatique (6 h d'inactivité) : « … terminée automatiquement », ROUVRIR, fermer.
// Aucune minuterie : le bandeau se met à jour quand l'écran est redessiné.
import { openSessions, endSession, autoNoticeKey, canReopenAuto, reopenAuto, dismissAutoNotice, soireeEndBlocked, store } from './store.js';
import { esc, ico, plural } from './dom.js';
import { refresh } from './nav.js';
import { autoBackup } from './autobackup.js';

const p2 = n => String(n).padStart(2, '0');
const hhmm = ms => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const dm = ms => { const d = new Date(ms); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; };

/** « 2 h 10 », « 45 min », « moins d'une minute » (jamais négatif : horloge qui recule). */
export function durationText(ms) {
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min < 1) return 'moins d\'une minute';
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${p2(min % 60)}`;
}

const ui = { asking: null, blocked: null }; // blocked : fin refusée (verres sans partie où se ranger), message d'une ligne // type de séance dont TERMINER attend sa confirmation
const WHAT = { soiree: 'Soirée', training: 'Entraînement' };

function bannerHtml(s, now, count) {
  if (ui.blocked && ui.blocked.kind === 'soiree' && !soireeEndBlocked()) ui.blocked = null; // refus périmé : la cause est levée
  const asking = ui.asking === s.kind;
  const confirm = asking
    ? `<div class="sess-ask" role="alertdialog" aria-label="Terminer ?"><span>Terminer ${s.kind === 'soiree' ? 'la soirée' : 'la séance'} ?</span>
        <button type="button" class="btn" data-act="sess-end-no">NON</button><button type="button" class="btn alert" data-act="sess-end-yes" data-arg="${s.kind}">OUI</button></div>`
    : '';
  return `<div class="sess" data-sess="${s.kind}">
    <a class="sess-go" href="${s.href}"><small><i class="live"></i>SÉANCE EN COURS</small><b>${esc(durationText(now - s.startedAt))}${count ? ` · ${esc(plural(s.count, s.unit[0], s.unit[1]))}` : ''}</b>
      <span class="d">${WHAT[s.kind]} · depuis ${hhmm(s.startedAt)}</span></a>
    ${ui.blocked && ui.blocked.kind === s.kind ? `<p class="sess-block" role="alert">${esc(ui.blocked.message)}</p>` : ''}
    ${asking ? '' : `<span class="sess-btns"><a class="btn" href="${s.href}">OUVRIR</a><button type="button" class="btn alert" data-act="sess-end" data-arg="${s.kind}">TERMINER</button></span>`}${confirm}</div>`;
}

function noticeHtml(n) {
  const what = n.kind === 'soiree' ? 'Soirée' : 'Séance d\'entraînement';
  const key = autoNoticeKey(n);
  return `<div class="sess-note" role="status" data-notice="${esc(n.kind)}"><span>${what} du ${dm(n.closedAt)} terminée automatiquement (6 h d'inactivité)</span>
    ${canReopenAuto(n) ? `<button type="button" class="reopen" data-act="auto-reopen" data-arg="${esc(key)}">ROUVRIR</button>` : ''}
    <button type="button" class="x" data-act="auto-dismiss" data-arg="${esc(key)}" aria-label="Fermer">${ico('close')}</button></div>`;
}

/** Le bandeau s'affiche-t-il ? (pas dans la maquette sans séance fictive : l'accueil garde alors ses boutons « en cours ») */
export const bannerOn = () => !(store.maquette && !store.mockSessions);

/**
 * Avis de clôture puis bandeaux des séances ouvertes ; vide s'il n'y a rien. `count: false` (Stats) : durée et heure de début
 * seulement, sans nombre de parties (il contredirait le « Dernier événement » / la carte Dernière séance de l'écran).
 */
export function sessionBannerHtml(now = Date.now(), { count = true } = {}) {
  if (!bannerOn()) return '';
  const sessions = openSessions();
  const notices = store.autoNotices || [];
  if (!sessions.length && !notices.length) return '';
  return `<div class="sessions">${notices.map(noticeHtml).join('')}${sessions.map(s => bannerHtml(s, now, count)).join('')}</div>`;
}

export const actions = {
  'sess-end'(kind) { ui.asking = kind; ui.blocked = null; refresh(); },
  'sess-end-no'() { ui.asking = null; refresh(); },
  'sess-end-yes'(kind) {
    ui.asking = null;
    const r = endSession(kind);
    if (r && r.blocked) ui.blocked = { kind, message: r.message }; // rien n'a été fait : les verres sont intacts
    else { ui.blocked = null; if (kind === 'soiree') autoBackup(); }
    refresh();
  },
  'auto-reopen'(key) { reopenAuto(key); refresh(); },
  'auto-dismiss'(key) { dismissAutoNotice(key); refresh(); },
};

/** Sommaire de maquette et tests : confirmation ouverte. */
export function presetSessionUi({ asking = null } = {}) { ui.asking = asking; }
