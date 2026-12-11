// Strela — Réglages › Comptage auto (0.37.0) : l'adresse du boîtier Autodarts, un essai, l'état de la liaison et la fiabilité
// des caméras d'après les corrections faites à la main. Le seul écran nouveau du comptage automatique.

import { store } from '../store.js';
import { esc, topBar } from '../dom.js';
import { reliability } from '../../engine/autoscore.js';
import { autoscoreAvailable, autoscoreWhyNot, autoscoreSetting, autoscoreState, autoscoreConfigured, hostUrl, actions as camActions, inputs as camInputs } from '../autoscore.js';

export const autoscoreActions = camActions;
export const autoscoreInputs = camInputs;

const pctText = v => (v === null || v === undefined ? '–' : String(v));
const LEAN = {
  left: ['À GAUCHE', 'Les caméras lisent trop souvent le secteur voisin, côté gauche'],
  right: ['À DROITE', 'Les caméras lisent trop souvent le secteur voisin, côté droit'],
  in: ['VERS LE CENTRE', 'Les caméras lisent trop souvent la zone du dessous, vers le centre'],
  out: ['VERS LE BORD', 'Les caméras lisent trop souvent la zone du dessus, vers le bord'],
};
const LINK = { idle: 'PAS ENCORE LU', wait: 'EN ATTENTE', ok: 'CONNECTÉ', lost: 'PERDUE', unknown: 'FORME INCONNUE' };

export function autoscoreScreen() {
  const s = autoscoreSetting();
  const st = autoscoreState();
  const why = autoscoreWhyNot();
  const rel = reliability(store.settings.autoscoreLog);
  const can = autoscoreAvailable();
  const known = st.shape === '2.0' || st.shape === '2.1';
  const hasHost = !!hostUrl(s.host);
  const link = !hasHost ? 'AUCUNE ADRESSE' : LINK[st.link] || LINK.idle;
  const ver = st.version ? `${esc(st.version)} · ${known ? 'RECONNUE' : st.shape === 'unknown' ? 'FORME INCONNUE' : '…'}` : '–';
  const lean = rel.lean ? LEAN[rel.lean] : null;
  return `<div class="screen settings2 cam-screen">${topBar('Comptage auto', '#/reglages')}
    <div class="pad">
      <p class="note">Strela lit les fléchettes vues par les caméras d'Autodarts (sur ton ordinateur ou ton Raspberry, même Wi-Fi). Tu saisis l'adresse une fois ; en jeu, une touche AUTO allume ou éteint le comptage. VALIDER et ANNULER restent comme à la main.</p>
      ${why ? `<div class="vibe bad" role="status"><b>INDISPONIBLE ICI</b><span>${esc(why)}</span></div>` : ''}
      <div class="sec"><span>Boîtier de détection</span></div>
      <label class="field"><input class="input" data-input="cam-host" id="camhost" value="${esc(s.host)}" maxlength="80" placeholder="192.168.1.42" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" inputmode="url" enterkeyhint="done" aria-label="Adresse du boîtier Autodarts (adresse IP ou nom, port 3180 sous-entendu)" ${can ? '' : 'disabled'}></label>
      <div class="btns" style="margin-top:10px"><button type="button" class="btn" data-act="cam-test" ${can && hasHost && !(st.test && st.test.busy) ? '' : 'disabled'}>TESTER</button></div>
      ${st.test ? `<div class="vibe${st.test.alert ? ' bad' : ''}" role="status"><b>TEST</b><span>${esc(st.test.msg)}</span></div>` : ''}
      <div class="sec"><span>État</span></div>
      <div class="kv"><span>Liaison</span><b>${link}</b></div>
      <div class="kv"><span>Autodarts</span><b>${ver}</b></div>
      <div class="kv"><span>Dernière fléchette</span><b>${st.last ? esc(st.last) : '–'}</b></div>
      <div class="kv"><span>Comptage</span><b>${autoscoreConfigured() ? (s.on ? 'ALLUMÉ' : 'ÉTEINT') : 'ÉTEINT'}</b></div>
      <div class="sec"><span>Fiabilité · ${rel.total} fléchette${rel.total > 1 ? 's' : ''} vue${rel.total > 1 ? 's' : ''}</span></div>
      ${rel.total ? `<div class="kv"><span>Justes sans correction</span><b>${pctText(rel.rightPct)} %</b></div>
      <div class="kv"><span>Triples · doubles · bull</span><b>${pctText(rel.byZone.triple)} · ${pctText(rel.byZone.double)} · ${pctText(rel.byZone.bull)} %</b></div>
      <div class="kv"><span>Erreurs qui penchent</span><b>${lean ? lean[0] : 'AUCUNE'}</b></div>
      <p class="note">${lean ? `${lean[1]} : il est temps de refaire la calibration dans Autodarts.` : 'Si les erreurs penchent toutes du même côté, Strela te le dit ici : il est temps de refaire la calibration dans Autodarts.'}</p>`
    : '<p class="note">Rien à montrer pour l\'instant : la fiabilité se calcule d\'après les fléchettes des caméras que tu gardes ou que tu corriges à la main.</p>'}
    </div></div>`;
}
