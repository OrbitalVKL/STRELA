// Strela — « Séances à trier » (0.26.1) : #/entrainement/tri.
// L'entraînement est toujours au nom du profil principal. Les séances déjà enregistrées au nom d'un autre profil local
// (avant cette règle) sont listées ici ; rien n'est modifié tout seul : Guillaume les rattache à son profil ou les
// supprime, une par une ou en bloc (sauvegarde automatique juste avant une suppression).
import { store, playerById, profilePlayer, trainingsToSort, attachTrainingsToMe, deleteTrainings } from '../store.js';
import { esc, ico, topBar, plural, when } from '../dom.js';
import { avatarHtml } from '../avatars.js';
import { go, refresh, backFrom } from '../nav.js';
import { infoBtn, infoBox } from '../info.js';
import { sessionValue } from '../../engine/training.js';
import { fmtValue, sessionTitle } from './training.js';
import { backupBeforeDelete } from '../autobackup.js';

const sel = new Set();   // séances cochées
let failed = false;      // la sauvegarde d'avant suppression a échoué : rien n'a été supprimé
let pend = null;         // suppression en attente de confirmation : liste d'identifiants

/** Sommaire et tests : séances cochées (les `pick` premières) et suppression à confirmer. */
export function presetTrainSort({ pick = 0, confirm = false } = {}) {
  sel.clear();
  trainingsToSort().slice(0, pick).forEach(r => sel.add(r.id));
  pend = confirm ? [...sel] : null;
}

/** Résultat clé d'une séance (« 42 % », « 38,5 »…), vide si illisible. */
function keyResult(r) {
  try { const sv = sessionValue(r); return sv ? `${sv.label ? `${sv.label} ` : ''}${fmtValue(sv)}` : ''; } catch (e) { return ''; }
}

const card = r => {
  const p = playerById(r.player);
  const on = sel.has(r.id);
  const res = keyResult(r);
  return `<li class="card2 tsrow">
    <label class="tscheck"><input type="checkbox" data-act="tri-toggle" data-arg="${esc(r.id)}" ${on ? 'checked' : ''} aria-label="Cocher cette séance"><span class="tsbox" aria-hidden="true">${on ? ico('check') : ''}</span></label>
    <div class="tsbody"><div class="l1"><b class="ell">${esc(sessionTitle(r))}</b>${res ? `<span class="res">${esc(res)}</span>` : ''}</div>
      <div class="l2"><span>${esc(when(r.startedAt))}</span><span class="who">${avatarHtml(p, 20)}<b class="ell">${esc(p ? p.name : '?')}</b></span></div>
      <div class="btns two tsbtns"><button type="button" class="btn small-btn" data-act="tri-attach" data-arg="${esc(r.id)}">RATTACHER À MOI</button>
        <button type="button" class="btn small-btn danger" data-act="tri-del" data-arg="${esc(r.id)}">SUPPRIMER</button></div></div></li>`;
};

export function trainSortScreen() {
  const list = trainingsToSort();
  for (const id of [...sel]) if (!list.some(r => r.id === id)) sel.delete(id);
  const me = profilePlayer();
  const back = backFrom('#/');
  if (!list.length) {
    pend = null;
    return `<div class="screen trsort">${topBar('Séances à trier', back)}<div class="empty"><div class="big">TOUT EST TRIÉ</div><p>Aucune séance d'entraînement n'est au nom d'un autre profil.</p><a class="btn primary" href="#/">${ico('chev')} ACCUEIL</a></div></div>`;
  }
  const n = sel.size;
  const all = n === list.length;
  const alert = failed ? '<p class="note" role="alert">La sauvegarde n\'a pas pu être écrite : rien n\'a été supprimé.</p>' : '';
  failed = false;
  const confirm = pend && pend.length
    ? `<div class="confirm" role="alert" data-reveal><p class="alert-h">SUPPRIMER ${plural(pend.length, 'SÉANCE', 'SÉANCES')} ?</p><p class="small">Elles disparaissent des stats, avec leurs fléchettes. Dans l'appli Android, une sauvegarde est faite juste avant.</p>
      <div class="btns two"><button type="button" class="btn" data-act="tri-del-no">NON</button><button type="button" class="btn alert" data-act="tri-del-yes">SUPPRIMER</button></div></div>`
    : '';
  return `<div class="screen trsort">${topBar('Séances à trier', back, `<span class="act dim" style="font-weight:600">${list.length}</span>`)}
    <div class="pad">
      <div class="sec">${plural(list.length, 'séance', 'séances')} au nom d'un autre profil${infoBtn('tri-info')}</div>
      ${infoBox('tri-info', 'L\'entraînement se joue toujours à ton nom' + (me ? ` (<b>${esc(me.name)}</b>)` : '') + '. Ces séances ont été enregistrées avant, au nom d\'un autre profil de ce téléphone. <b>Rattacher à moi</b> les met à ton nom (stats, niveau, envoi aux amis). <b>Supprimer</b> les efface. Rien n\'est fait sans ton choix.')}
      <div class="tsbulk"><button type="button" class="chip2" data-act="tri-all" aria-pressed="${all}">${ico('check')} ${all ? 'TOUT DÉCOCHER' : 'TOUT COCHER'}</button>
        <button type="button" class="btn small-btn" data-act="tri-attach-sel" ${n ? '' : 'disabled'}>RATTACHER À MOI${n ? ` (${n})` : ''}</button>
        <button type="button" class="btn small-btn danger" data-act="tri-del-sel" ${n ? '' : 'disabled'}>SUPPRIMER${n ? ` (${n})` : ''}</button></div>
      ${alert}${confirm}
      <ul class="tslist">${list.map(card).join('')}</ul>
    </div></div>`;
}

/** Garde seulement les séances encore à trier (rien d'autre ne peut être supprimé d'ici). */
const sortable = ids => { const ok = new Set(trainingsToSort().map(r => r.id)); return ids.filter(id => ok.has(id)); };

export const actions = {
  'tri-toggle'(id) { if (sel.has(id)) sel.delete(id); else sel.add(id); refresh(); },
  'tri-all'() { const list = trainingsToSort(); if (sel.size === list.length) sel.clear(); else for (const r of list) sel.add(r.id); refresh(); },
  'tri-attach'(id) { attachTrainingsToMe([id]); sel.delete(id); refresh(); },
  'tri-attach-sel'() { attachTrainingsToMe([...sel]); sel.clear(); refresh(); },
  'tri-del'(id) { pend = [id]; refresh(); },
  'tri-del-sel'() { pend = sortable([...sel]); refresh(); },
  'tri-del-no'() { pend = null; refresh(); },
  'tri-del-yes'() {
    const ids = sortable(pend || []);
    pend = null;
    if (ids.length) {
      // Pas de suppression si la sauvegarde d'avant n'a pas pu être écrite (appli Android).
      if (!backupBeforeDelete()) { failed = true; refresh(); return; }
      deleteTrainings(ids, { online: true }); for (const id of ids) sel.delete(id);
    }
    if (!trainingsToSort().length) go(backFrom('#/'), { replace: true }); else refresh();
  },
};
