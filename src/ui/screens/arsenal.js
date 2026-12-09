// Strela — armurerie v2 (lot 8, refonte AR2 de décembre 2026 ; docs/armurerie-v2.md) : les jeux de fléchettes, choisis
// avant chaque entraînement (stats comparables par jeu). Une fléchette = pointe, fût, tige, empennage.
//   #/armurerie                       liste : râtelier à l'échelle des jeux actifs, une carte par jeu
//   #/armurerie/nouveau[/<modèle>]    création : nom + point de départ (vierge ou un modèle)
//   #/armurerie/<id>                  fiche « plan technique » : cotes, mesures, pièces, journal, ce jeu
//   #/armurerie/<id>/pointe|fut|tige|empennage|identite   un écran par pièce (brouillon dans store.trDraft)
// Les écrans écrivent dans `parts` (et brand / ref / measured*) ; les anciens champs plats sont recalculés par
// dartSetRecord à l'enregistrement, jamais renvoyés modifiés à côté. VALIDER note les changements au journal du jeu.
// Un jeu utilisé par une séance ne se supprime pas (ses séances le gardent) : il s'archive.
// Pour ajouter un onglet (COMPARER, PIÈCES : AR4, AR5) : une entrée de TABS.
import { store, newId, saveDartSet, deleteDartSet, setUses, dartSetById } from '../store.js';
import { esc, ico, topBar, plural, shortDate } from '../dom.js';
import {
  CHOICES, MODELS, DART_COLOR_NAMES, POINT_TYPES, POINT_MOUNTS, POINT_SYSTEMS, POINT_PROFILES, POINT_GRIPS, POINT_TEXTURES,
  BARREL_SHAPES, BALANCE, GRIPS, GRIP_ZONES, COATINGS, THREADS, SHAFT_SYSTEMS, SHAFT_SIZES, SHAFT_MATERIALS, SHAFT_TYPES,
  SHAFT_GRAMS_PER_MM, FLIGHT_SHAPES, FLIGHT_MICRONS, FLIGHT_MATERIALS, FLIGHT_FITS, BOUNDS, TYPICAL,
  assembled, dartSetRecord, dartSetSummary, logChanges,
} from '../../engine/dartsets.js';
import { go, refresh, backFrom } from '../nav.js';
import { dartSvg, dartLayout, ruler, barrelTile, balanceTile, gripTile, flightTile, pointTile, textureTile, shaftBar } from '../dartdraw.js';
import { infoBtn, infoBox } from '../info.js';

/** Onglets de l'armurerie : un onglet de plus = une entrée (clé, libellé, adresse). Un seul onglet : la barre n'est pas montrée. */
const TABS = Object.freeze([{ key: 'jeux', label: 'JEUX', href: '#/armurerie' }]);

const KIND = Object.freeze({ pointe: 'point', fut: 'barrel', tige: 'shaft', empennage: 'flight' });
const PIECE_TITLE = Object.freeze({ pointe: 'Pointe', fut: 'Fût', tige: 'Tige', empennage: 'Empennage', identite: 'Identité et mesures' });
/** Champs que les écrans peuvent poser (le reste est refusé) ; dartSetRecord revérifie les valeurs à l'enregistrement. */
const ALLOWED = Object.freeze({
  point: ['type', 'mount', 'system', 'profile', 'grip', 'texture', 'color'],
  barrel: ['shape', 'balance', 'material', 'tungsten', 'coating', 'thread', 'color'],
  shaft: ['system', 'type', 'material', 'color', 'ring', 'size'],
  flight: ['shape', 'microns', 'material', 'fit', 'color', 'ref'],
});
/** Champs numériques à − / + : [pas, [min, max], valeur de départ]. */
const STEPS = Object.freeze({
  'point.len': [0.5, BOUNDS.pointLen, TYPICAL.pointLen], 'point.dia': [0.1, BOUNDS.pointDia, TYPICAL.pointDia],
  'barrel.weight': [0.5, BOUNDS.barrelWeight, 22], 'barrel.len': [0.5, BOUNDS.barrelLen, TYPICAL.barrelLen],
  'barrel.dia': [0.1, BOUNDS.barrelDia, TYPICAL.barrelDia], 'barrel.gripLevel': [0.5, BOUNDS.gripLevel, 3],
  'shaft.len': [0.5, BOUNDS.shaftLen, null], 'set.measuredLength': [0.5, BOUNDS.measuredLength, null], 'set.measuredWeight': [0.5, BOUNDS.measuredWeight, null],
});

/** Champs dont une valeur type remplace le vide (dessin et calculs : marquée « estimée »). */
const TYPICAL_PATHS = new Set(['point.len', 'point.dia', 'barrel.len', 'barrel.dia', 'shaft.len']);

let archOpen = false;
let modelsOpen = false;
let delAsk = false;
let curId = null; // jeu de la fiche ouverte (actions archiver / supprimer)

// ------------------------------------------------------------------ petites aides
const fr = n => String(Math.round(n * 100) / 100).replace('.', ',');
const lc = s => String(s).toLowerCase();
const rec = s => dartSetRecord(s) || s;
const inHand = x => !!(store.trSetup && store.trSetup.setId === x.id);
const sec = (t, extra = '') => `<div class="sec">${t}${extra ? `<span class="r">${extra}</span>` : ''}</div>`;
const colorName = c => (c ? DART_COLOR_NAMES[c] : null);

/** Texte du grip : « nano avant, fraisé milieu, nano arrière », ou « fraisé » si les trois zones sont pareilles. */
function gripText(b) {
  const g = (b && b.grip) || {};
  const z = Object.keys(GRIP_ZONES).map(k => [k, g[k] || 'lisse']);
  if (z.every(([, v]) => v === z[0][1])) return `grip ${lc(GRIPS[z[0][1]])}`;
  return `grip ${z.filter(([, v]) => v !== 'lisse').map(([k, v]) => `${lc(GRIPS[v])} ${lc(GRIP_ZONES[k])}`).join(', ')}`;
}
const matText = b => (b && b.material ? `${lc(CHOICES.material[b.material])}${b.material === 'tungstene' && b.tungsten ? ` ${fr(b.tungsten)} %` : ''}` : null);
const shaftWord = sh => (sh.system === 'monobloc' ? 'monobloc' : sh.size ? lc(SHAFT_SIZES[sh.size].label) : null);

// ------------------------------------------------------------------ liste
function mini(x, w = 96) { return dartSvg(x, { mini: w }); }

function card(x) {
  const r = rec(x);
  const p = r.parts || {};
  const a = assembled(r);
  const b = p.barrel || {};
  const sh = p.shaft || {};
  const n = setUses(x.id);
  const hand = inHand(x);
  const line = [matText(b), b.shape && lc(BARREL_SHAPES[b.shape]), b.grip ? gripText(b) : null,
    sh.system === 'monobloc' ? 'tige et empennage monobloc' : sh.size ? `tige ${lc(SHAFT_SIZES[sh.size].label)}` : null,
    p.flight && p.flight.shape ? lc(FLIGHT_SHAPES[p.flight.shape].label) : null].filter(Boolean).join(' · ');
  const brand = [r.brand, r.ref].filter(Boolean).join(' · ');
  return `<a class="card dscard${hand ? ' hand' : ''}" href="#/armurerie/${esc(x.id)}">
    ${hand ? '<span class="dstag abs">EN MAIN</span>' : ''}
    <span class="ctitle"><b class="ell">${esc(x.name)}</b>${brand ? `<span class="dim">${esc(brand)}</span>` : ''}</span>
    <span class="dskpis">
      <span><b>${b.weight !== undefined ? fr(b.weight) : '—'}<small> g</small></b><i>FÛT</i></span>
      <span><b>${a.totalEstimated ? '≈ ' : ''}${Math.round(a.total)}<small> mm</small></b><i>LONGUEUR</i></span>
      <span><b>${b.dia !== undefined ? fr(b.dia) : '—'}<small> mm</small></b><i>Ø FÛT</i></span>
      <span><b>${b.balance ? esc(BALANCE[b.balance].toUpperCase()) : '—'}</b><i>CENTRAGE</i></span>
    </span>
    <span class="line">${esc(line) || 'caractéristiques à compléter'}</span>
    <span class="line dim">${n ? plural(n, 'séance', 'séances') : 'jamais utilisé'}</span></a>`;
}

function miniRow(x, href, right) {
  return `<li><a class="item dsrow${x.archived ? ' archived' : ''}" href="${href}"><span class="dsmini" aria-hidden="true">${mini(x)}</span>
    <span class="main"><span class="name ell">${esc(x.name)}</span><span class="sub">${esc(dartSetSummary(x)) || 'caractéristiques à compléter'}</span></span>
    <span class="chev">${right}</span></a></li>`;
}

function tabsBar(active) {
  if (TABS.length < 2) return '';
  return `<nav class="dstabs" aria-label="Armurerie">${TABS.map(t => `<a href="${t.href}"${t.key === active ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`).join('')}</nav>`;
}

export function arsenalList() {
  store.trDraft = null;
  delAsk = false;
  const active = store.dartSets.filter(x => !x.archived);
  const arch = store.dartSets.filter(x => x.archived);
  const models = Object.entries(MODELS);
  let rack = '';
  if (active.length) {
    const s = 2.12;
    const span = Math.ceil(Math.max(...active.map(x => assembled(rec(x)).total)) / 10) * 10;
    rack = `${sec('Râtelier', 'à l\'échelle')}<div class="rack">
      ${active.map(x => `<div class="rk"><span class="rkn ell">${esc(x.name)}</span>${dartSvg(x, { s, span, balance: true })}</div>`).join('')}
      ${ruler(span, s)}
      <p class="legend"><i class="tri"></i> centrage · règle en mm, pointes alignées</p></div>`;
  }
  return `<div class="screen arsenal dsform">${topBar('Armurerie', backFrom('#/entrainement'), `<a class="act" href="#/armurerie/nouveau" aria-label="Nouveau jeu">${ico('plus')}</a>`)}
    ${tabsBar('jeux')}
    <div class="pad">
      ${active.length ? `${rack}${sec('Mes jeux')}` : `<div class="empty" style="padding-top:20px"><div class="big">AUCUN JEU</div><p>Crée ton premier jeu à partir d'un modèle, ou vierge.</p></div>`}
    </div>
    ${active.map(card).join('')}
    <div class="pad">
      <a class="btn" href="#/armurerie/nouveau" style="margin-top:6px">${ico('plus')} NOUVEAU JEU</a>
      <button type="button" class="fold" data-act="ds-models-fold" aria-expanded="${modelsOpen}"><span>Partir d'un modèle</span><span class="n">${models.length}</span>${ico(modelsOpen ? 'up' : 'down')}</button>
    </div>
    ${modelsOpen ? `<ul class="list">${models.map(([k, m]) => miniRow(m, `#/armurerie/nouveau/${k}`, ico('plus'))).join('')}</ul>` : ''}
    ${arch.length ? `<div class="pad"><button type="button" class="fold" data-act="ds-arch-fold" aria-expanded="${archOpen}"><span>Jeux archivés</span><span class="n">${arch.length}</span>${ico(archOpen ? 'up' : 'down')}</button></div>` : ''}
    ${arch.length && archOpen ? `<ul class="list">${arch.map(x => miniRow(x, `#/armurerie/${esc(x.id)}`, ico('chev'))).join('')}</ul>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ création
function newDraft(entry) {
  const model = entry && MODELS[entry] ? entry : '';
  const d = store.trDraft;
  if (d && d.kind === 'new' && d.entry === (entry || '')) return d;
  store.trDraft = { key: 'nouveau', kind: 'new', entry: entry || '', model, name: model ? MODELS[model].name : '', error: '' };
  return store.trDraft;
}

export function arsenalNew(entry) {
  const d = newDraft(entry);
  const start = (key, name, sub, x) => `<button type="button" class="dsstart" data-act="ds-start" data-arg="${key}" aria-pressed="${d.model === key}"><span class="dsmini" aria-hidden="true">${x ? mini(x) : ''}</span><span class="t"><b class="ell">${esc(name)}</b><small>${esc(sub)}</small></span></button>`;
  return `<div class="screen has-dock dsform">${topBar('Nouveau jeu', '#/armurerie')}
    <div class="pad">
      ${sec('Nom')}
      <label class="field"><input class="input" id="dsname" data-input="ds-name" value="${esc(d.name)}" maxlength="40" placeholder="NOM DU JEU" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
      ${d.error ? `<p class="note red">${esc(d.error)}</p>` : ''}
      ${sec('Point de départ')}
      <div class="dsstarts">${start('', 'Vierge', 'tu renseignes chaque pièce', null)}
        ${Object.entries(MODELS).map(([k, m]) => start(k, m.name, dartSetSummary(m), m)).join('')}</div>
      <p class="note">Tu pourras tout modifier ensuite, pièce par pièce.</p>
    </div>
    <div class="dock btns two" data-layer><a class="btn ghost" href="#/armurerie">ANNULER</a><button type="button" class="btn primary" data-act="ds-create">CRÉER</button></div>
  </div>`;
}

// ------------------------------------------------------------------ fiche
function pieceRows(set) {
  const r = rec(set);
  const p = r.parts || {};
  const a = assembled(r);
  const L = a.lengths;
  const mm = l => `${l.estimated ? '≈ ' : ''}${fr(l.len)} mm`;
  const pt = p.point; const b = p.barrel; const sh = p.shaft; const fl = p.flight;
  const mono = !!(sh && sh.system === 'monobloc');
  const row = (href, name, main, sub, color) => `<a class="prow" href="${href}"><span class="pico${color ? '' : ' nocol'}"${color ? ` style="background:var(--dart-${color})"` : ''}></span><span class="pm"><span class="pn">${name}</span><b>${esc(main)}</b><span class="dim">${esc(sub)}</span></span>${ico('chev')}</a>`;
  const base = `#/armurerie/${esc(set.id)}`;
  const rows = [];
  rows.push(row(`${base}/pointe`, 'POINTE', pt ? `${pt.type ? POINT_TYPES[pt.type] : 'Pointe'} ${pt.profile ? lc(POINT_PROFILES[pt.profile]) : ''} · ${mm(L.point)} · ${pt.mount === 'interchangeable' ? (pt.system ? POINT_SYSTEMS[pt.system] : 'démontable') : 'fixe'}`.replace(/\s+/g, ' ')
    : `à compléter · ${mm(L.point)}`, pt ? [pt.texture ? lc(POINT_TEXTURES[pt.texture]) : 'lisse', pt.grip && pt.grip !== 'aucune' ? lc(POINT_GRIPS[pt.grip]) : null].filter(Boolean).join(', ') + ` · Ø ${fr(pt.dia || TYPICAL.pointDia)}` : 'pointe type', pt && pt.color));
  rows.push(row(`${base}/fut`, 'FÛT', b ? [b.shape ? BARREL_SHAPES[b.shape] : 'Fût', b.weight !== undefined ? `${fr(b.weight)} g` : 'poids à compléter', matText(b)].filter(Boolean).join(' · ') : 'à compléter',
    `${mm(L.barrel)} × Ø ${fr((b && b.dia) || TYPICAL.barrelDia)} mm${b && b.balance ? ` · centrage ${lc(BALANCE[b.balance])}` : ''}${b && b.grip ? ` · ${gripText(b)}${b.gripLevel ? `, ${fr(b.gripLevel)}/5` : ''}` : ''}`, b && b.color));
  if (mono) {
    rows.push(row(`${base}/tige`, 'TIGE ET EMPENNAGE', `Monobloc · ${mm(L.shaft)}${sh.material ? ` · ${lc(SHAFT_MATERIALS[sh.material])}` : ''}`,
      `${fl && fl.shape ? FLIGHT_SHAPES[fl.shape].label : 'Standard'}${fl && fl.ref ? ` · ${fl.ref}` : ''} · fixe`, sh.color));
  } else {
    rows.push(row(`${base}/tige`, 'TIGE', `${sh && sh.size ? SHAFT_SIZES[sh.size].label : 'Tige'} · ${mm(L.shaft)}${sh && sh.material ? ` · ${lc(SHAFT_MATERIALS[sh.material])}` : ''}`,
      [sh && sh.type ? lc(SHAFT_TYPES[sh.type]) : 'fixe', sh && sh.ring ? `bague ${lc(colorName(sh.ring))}` : null, `${fr(Math.round(L.shaft.len * SHAFT_GRAMS_PER_MM[(sh && sh.material) || 'nylon'] * 10) / 10)} g`].filter(Boolean).join(' · '), sh && sh.color));
    const f = FLIGHT_SHAPES[(fl && fl.shape) || 'standard'];
    rows.push(row(`${base}/empennage`, 'EMPENNAGE', `${f.label}${f.code ? ` (${f.code})` : ''} · ${(fl && fl.microns) || 100} µm`,
      [fl && fl.material ? lc(FLIGHT_MATERIALS[fl.material]) : null, fl && fl.fit ? lc(FLIGHT_FITS[fl.fit]) : null, fl && fl.ref].filter(Boolean).join(' · ') || 'à compléter', fl && fl.color));
  }
  return `<div class="plist">${rows.join('')}</div>`;
}

function badges(r) {
  const p = r.parts || {};
  const b = p.barrel || {};
  const out = [];
  if (b.material) out.push(`${CHOICES.material[b.material].toUpperCase()}${b.material === 'tungstene' && b.tungsten ? ` ${fr(b.tungsten)} %` : ''}`);
  if (b.thread) out.push(`${THREADS[b.thread]} · FILETAGE`);
  if (b.balance) out.push(`CENTRAGE ${BALANCE[b.balance].toUpperCase()}`);
  if (b.gripLevel) out.push(`GRIP ${fr(b.gripLevel)} / 5`);
  if (p.point) out.push(`POINTE ${p.point.mount === 'interchangeable' ? (p.point.system ? POINT_SYSTEMS[p.point.system].toUpperCase() : 'DÉMONTABLE') : 'FIXE'}`);
  if (p.shaft && p.shaft.system === 'monobloc') out.push('MONOBLOC');
  else if (p.flight && p.flight.microns) out.push(`${p.flight.microns} MICRONS`);
  return out.length ? `<div class="dsbadges">${out.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : '';
}

function journal(r) {
  const log = (r.log || []).slice(-5).reverse();
  const rows = log.map(e => `<div><span class="dim">${esc(shortDate(e.at))}</span><span>${esc(e.text)}</span></div>`);
  if (log.length < 5 && r.createdAt > 0) rows.push(`<div><span class="dim">${esc(shortDate(r.createdAt))}</span><span>Jeu créé</span></div>`);
  return rows.length ? `<div class="journal">${rows.join('')}</div>` : '<p class="note">Rien noté pour l\'instant : chaque changement de pièce s\'écrira ici.</p>';
}

export function arsenalSheet(id) {
  const set = dartSetById(id);
  if (!set) { go('#/armurerie', { replace: true }); return ''; }
  if (curId !== id) delAsk = false;
  curId = id;
  store.trDraft = null;
  const r = rec(set);
  const p = r.parts || {};
  const a = assembled(r);
  const mono = !!(p.shaft && p.shaft.system === 'monobloc');
  const uses = setUses(id);
  const lay = dartLayout(r, { s: 2.62, dims: true, balance: true });
  const base = `#/armurerie/${esc(id)}`;
  const pc = (x0, x1, h, v, sub, to) => `<a class="pc" href="${base}/${to}" style="left:${(lay.X(x0) / lay.W * 100).toFixed(2)}%;width:${((x1 - x0) * lay.s / lay.W * 100).toFixed(2)}%"><span class="h">${h}</span><b>${esc(v)}</b><span class="sub">${esc(sub)}</span></a>`;
  const L = a.lengths; const x = a.x;
  const pt = p.point || {}; const b = p.barrel || {}; const sh = p.shaft || {}; const fl = p.flight || {};
  const flS = FLIGHT_SHAPES[fl.shape || 'standard'];
  const cols = [
    pc(0, x.barrel, 'POINTE', `${fr(L.point.len)} mm`, pt.type ? lc(POINT_TYPES[pt.type]) : 'à compléter', 'pointe'),
    pc(x.barrel, x.shaft, 'FÛT', `${fr(L.barrel.len)} mm`, `Ø ${fr(b.dia || TYPICAL.barrelDia)}`, 'fut'),
    ...(mono ? [pc(x.shaft, a.total, 'TIGE ET EMPEN.', `${fr(L.shaft.len)} mm`, `monobloc · ${flS.code || flS.label}`, 'tige')]
      : [pc(x.shaft, x.flight + 6, 'TIGE', `${fr(L.shaft.len)} mm`, sh.size ? lc(SHAFT_SIZES[sh.size].label) : '—', 'tige'),
        pc(x.flight + 6, a.total, 'EMPEN.', flS.code || flS.label, `${fl.microns || 100} µm`, 'empennage')]),
  ].join('');
  const guess = r.weightGuess === true;
  const todo = [];
  if (guess) todo.push('le poids du fût reprend l\'ancien poids total du jeu : à vérifier');
  if (a.totalEstimated) todo.push('certaines longueurs sont des valeurs types (marquées ≈) : à mesurer');
  const wDetail = a.weight !== null && b.weight !== undefined ? `fût ${fr(b.weight)} g + pièces ≈ ${fr(Math.round((a.weight - b.weight) * 10) / 10)} g` : 'poids du fût à renseigner';
  const del = uses
    ? `<button type="button" class="btn danger" data-act="ds-archive">${r.archived ? 'RÉACTIVER CE JEU' : 'ARCHIVER CE JEU'}</button><p class="note">Utilisé par ${plural(uses, 'séance', 'séances')} : il ne se supprime pas, il s'archive (il n'est plus proposé, ses séances le gardent).</p>`
    : delAsk ? `<div class="confirm" role="alert" data-reveal><p class="alert-h">SUPPRIMER CE JEU ?</p><div class="btns two"><button type="button" class="btn" data-act="ds-del-no">NON</button><button type="button" class="btn alert" data-act="ds-del-yes">SUPPRIMER</button></div></div>`
      : `<button type="button" class="btn danger" data-act="ds-del">SUPPRIMER CE JEU</button>`;
  return `<div class="screen dsform dsfiche">${topBar('Jeu de fléchettes', '#/armurerie')}
    <div class="hero">
      <div class="htitle"><b class="ell">${esc(set.name)}</b>${inHand(set) ? '<span class="dstag">EN MAIN</span>' : ''}</div>
      ${[r.brand, r.ref].filter(Boolean).length ? `<p class="small dim">${esc([r.brand, r.ref].filter(Boolean).join(' · '))}</p>` : ''}
      <div class="plan">
        <div class="cols">${cols}</div>
        <div id="dsfig">${dartSvg(r, { s: 2.62, dims: true, balance: true })}</div>
      </div>
      <p class="hint">Touche une pièce du dessin pour la modifier.</p>
      ${badges(r)}
    </div>
    <div class="pad">
      ${sec('Mesures')}
      <div class="dskpis k3">
        <span><b>${a.weight !== null ? fr(a.weight) : '—'}<small> g</small></b><i>POIDS MONTÉ</i><em>${esc(r.measuredWeight ? `pesé ${fr(r.measuredWeight)} g · ${wDetail}` : wDetail)}</em></span>
        <span><b>${a.totalEstimated ? '≈ ' : ''}${fr(Math.round(a.total))}<small> mm</small></b><i>LONGUEUR</i><em>${r.measuredLength ? `mesurée ${fr(r.measuredLength)} mm` : 'non mesurée'}</em></span>
        <span><b>${b.balance ? esc(BALANCE[b.balance].toUpperCase()) : '—'}</b><i>CENTRAGE</i><em>choisi par toi</em></span>
      </div>
      ${todo.length ? `<p class="note todo"><b>À COMPLÉTER</b> : ${esc(todo.join(' ; '))}.</p>` : ''}
      ${sec('Pièces')}
    </div>
    <div class="pad">${pieceRows(set)}</div>
    <div class="pad">
      ${sec('Journal du jeu')}${journal(r)}
      ${sec('Avec ce jeu')}
      <div class="dskpis k3"><span><b>${uses}</b><i>${uses > 1 ? 'SÉANCES' : 'SÉANCE'}</i></span></div>
      ${sec('Ce jeu')}
      <a class="btn ghost" href="${base}/identite">IDENTITÉ ET MESURES</a>
      <div style="margin-top:10px">${del}</div>
    </div>
  </div>`;
}

// ------------------------------------------------------------------ écrans de pièce
function openDraft(set, piece) {
  const key = `${set.id}|${piece}`;
  if (store.trDraft && store.trDraft.key === key) return store.trDraft;
  const r = rec(set);
  store.trDraft = {
    key, kind: 'piece', id: set.id, piece, zone: 'milieu', editing: null, error: '', weightTouched: false,
    x: { parts: JSON.parse(JSON.stringify(r.parts || {})), name: r.name, brand: r.brand, ref: r.ref, measuredLength: r.measuredLength, measuredWeight: r.measuredWeight },
  };
  return store.trDraft;
}
const part = (d, kind) => d.x.parts[kind] || {};
const preview = (d, set) => ({ ...rec(set), parts: d.x.parts, measuredLength: d.x.measuredLength, measuredWeight: d.x.measuredWeight });

const swatches = (piece, cur) => `<div class="dsws" role="group" aria-label="Couleur">
  <button type="button" class="dsw none" data-act="ds-color" data-arg="${piece}|" aria-pressed="${!cur}" aria-label="Aucune couleur" title="Aucune"></button>
  ${Object.entries(DART_COLOR_NAMES).map(([k, name]) => `<button type="button" class="dsw" data-act="ds-color" data-arg="${piece}|${k}" aria-pressed="${cur === k}" aria-label="${esc(name)}" title="${esc(name)}" style="background:var(--dart-${k})"></button>`).join('')}</div>`;
const chips = (list, cur, path, label = {}) => `<div class="chips2">${Object.entries(list).map(([k, v]) => `<button type="button" class="chip2" data-act="ds-set" data-arg="${path}|${k}" aria-pressed="${cur === k}">${esc(label[k] || (typeof v === 'object' ? v.label : v)).toUpperCase()}</button>`).join('')}</div>`;
const seg = (items, cur, act, prefix) => `<div class="seg">${items.map(([k, t]) => `<button type="button" class="segb" data-act="${act}" data-arg="${prefix}${k}" aria-pressed="${String(cur) === String(k)}">${esc(t)}</button>`).join('')}</div>`;
const tiles = (cols, items, cur, path, extra = '') => `<div class="tiles t${cols}${extra}">${items.map(([k, inner]) => `<button type="button" class="tile" data-act="ds-set" data-arg="${path}|${k}" aria-pressed="${cur === k}">${inner}</button>`).join('')}</div>`;
const cote = (...t) => `<div class="cote">${t.map(s => `<span>${s}</span>`).join('')}</div>`;
const heroBox = (d, set, focus, cts, balance) => `<div class="hero" id="dsfig">${dartSvg(preview(d, set), { s: 2.62, focus, balance })}${cote(...cts)}</div>`;

const read = (d, path) => { const [k, f] = path.split('.'); return k === 'set' ? d.x[f] : part(d, k)[f]; };
function write(d, path, v) {
  const [k, f] = path.split('.');
  if (k === 'set') { if (v === null || v === undefined) delete d.x[f]; else d.x[f] = v; return; }
  const o = d.x.parts[k] || (d.x.parts[k] = {});
  if (v === null || v === undefined || v === '') delete o[f]; else o[f] = v;
  if (!Object.keys(o).length) delete d.x.parts[k];
}
/** Valeur de départ d'un champ à − / + quand il n'est pas encore renseigné. */
function startValue(d, set, path) {
  const dflt = STEPS[path][2];
  if (dflt !== null) return dflt;
  if (path === 'shaft.len') { const sz = part(d, 'shaft').size; return SHAFT_SIZES[sz || TYPICAL.shaftSize].mm; }
  const a = assembled(preview(d, set));
  if (path === 'set.measuredLength') return Math.round(a.total);
  return a.weight !== null ? Math.round(a.weight * 2) / 2 : 22;
}

/** Ligne « libellé − valeur + » : la valeur est tapable (appui → champ). */
function stepRow(d, set, label, note, path, unit, opts = {}) {
  const cur = read(d, path);
  const val = cur !== undefined && cur !== null ? cur : null;
  const typ = val === null && TYPICAL_PATHS.has(path) ? startValue(d, set, path) : null;
  const shown = val !== null ? fr(val) : typ !== null ? fr(typ) : '—';
  const mid = d.editing === path
    ? `<input class="input stin" id="dsedit" type="text" inputmode="decimal" data-input="ds-val" data-path="${path}" value="${val !== null ? esc(fr(val)) : ''}" placeholder="${STEPS[path][1][0]} à ${STEPS[path][1][1]}" autocomplete="off" aria-label="${esc(label)}">`
    : opts.display || `<button type="button" class="svb${val === null ? ' est' : ''}" data-act="ds-edit" data-arg="${path}" aria-label="${esc(label)} : saisir la valeur"><b>${shown}</b> ${unit}</button>`;
  const hint = val === null && typ !== null ? 'valeur type, estimée' : note;
  return `<div class="step"><span class="sl">${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span>
    <button type="button" class="sb" data-act="ds-step" data-arg="${path}|-1" aria-label="Moins">${ico('minus')}</button><span class="sv">${mid}</span>
    <button type="button" class="sb" data-act="ds-step" data-arg="${path}|1" aria-label="Plus">${ico('plus')}</button></div>`;
}
const dots = v => `<span class="dots">${[1, 2, 3, 4, 5].map(i => `<i class="${v >= i ? 'f' : v >= i - 0.5 ? 'h' : ''}"></i>`).join('')}<b>${v ? fr(v) : '—'}</b></span>`;

const dock = id => `<div class="dock btns two" data-layer><button type="button" class="btn ghost" data-act="ds-cancel" data-arg="${esc(id)}">ANNULER</button><button type="button" class="btn primary" data-act="ds-valid">VALIDER</button></div>`;

function barrelScreen(d, set) {
  const b = part(d, 'barrel');
  const zone = d.zone;
  const g = b.grip || {};
  const zones = Object.entries(GRIP_ZONES).map(([k, n]) => `<button type="button" class="zc" data-act="ds-zone" data-arg="${k}" aria-pressed="${zone === k}"><small>${esc(n.toUpperCase())}</small>${gripTile(g[k] || 'lisse', 104, 30)}<b>${esc(GRIPS[g[k] || 'lisse'].toUpperCase())}</b></button>`).join('');
  const a = assembled(preview(d, set));
  return `${heroBox(d, set, 'barrel', [`◂ ${fr(a.lengths.barrel.len)} mm ▸`, `Ø ${fr(b.dia || TYPICAL.barrelDia)} mm`, b.weight !== undefined ? `${fr(b.weight)} g` : '— g'], true)}
    <div class="pad">
    ${sec('Forme')}${tiles(3, Object.entries(BARREL_SHAPES).map(([k, n]) => [k, `${barrelTile(k)}<span>${esc(n.toUpperCase())}</span>`]), b.shape, 'barrel.shape')}
    ${sec('Centrage', infoBtn('ds-balance'))}
    ${infoBox('ds-balance', 'Où se trouve le poids du fût : vers la pointe (avant), au milieu ou vers la tige (arrière). Tu le choisis, il n\'est pas calculé : repère-le en posant la fléchette en équilibre sur un doigt.')}
    <div class="seg bal">${Object.entries(BALANCE).map(([k, n]) => `<button type="button" class="segb" data-act="ds-set" data-arg="barrel.balance|${k}" aria-pressed="${b.balance === k}">${balanceTile(k)}${esc(n.toUpperCase())}</button>`).join('')}</div>
    ${sec('Grip', 'par zone')}
    <div class="zones">${zones}</div>
    <p class="note">Touche une zone, puis son motif :</p>
    ${(() => { const t = Object.entries(GRIPS).map(([k, n]) => `<button type="button" class="tile" data-act="ds-grip" data-arg="${k}" aria-pressed="${(g[zone] || 'lisse') === k}">${gripTile(k, 68, 30)}<span>${esc(n.toUpperCase())}</span></button>`); return `<div class="tiles t4">${t.join('')}</div>`; })()}
    <div class="steps" style="margin-top:8px">${stepRow(d, set, 'Intensité du grip', 'de 1 (doux) à 5 (très accrocheur)', 'barrel.gripLevel', '', { display: dots(b.gripLevel || 0) })}</div>
    ${sec('Mesures')}
    <div class="steps">${stepRow(d, set, 'Poids', 'annoncé par le fabricant', 'barrel.weight', 'g')}${stepRow(d, set, 'Longueur', '', 'barrel.len', 'mm')}${stepRow(d, set, 'Ø maximum', '', 'barrel.dia', 'mm')}</div>
    ${sec('Matière et finition')}
    ${chips(CHOICES.material, b.material, 'barrel.material')}
    ${b.material === 'tungstene' ? seg([80, 85, 90, 95, 97].map(n => [n, `${n} %`]), b.tungsten, 'ds-set', 'barrel.tungsten|') : ''}
    ${chips(COATINGS, b.coating, 'barrel.coating', { aucun: 'Sans revêtement' })}
    ${sec('Filetage')}${chips(THREADS, b.thread, 'barrel.thread')}
    ${sec('Couleur')}${swatches('barrel', b.color)}
    </div>`;
}

function pointScreen(d, set) {
  const pt = part(d, 'point');
  const a = assembled(preview(d, set));
  const mount = pt.mount || 'fixe';
  const prof = pt.profile || 'effilee';
  const sub = { aucune: 'pointe nue', doigts: 'côté fût, sous les doigts', cible: 'côté pointe, tient dans la cible', deux: 'les deux zones' };
  return `${heroBox(d, set, 'point', [`◂ ${fr(a.lengths.point.len)} mm ▸`, `Ø ${fr(pt.dia || TYPICAL.pointDia)} mm`, mount === 'fixe' ? 'FIXE' : (pt.system ? POINT_SYSTEMS[pt.system].toUpperCase() : 'DÉMONTABLE')], false)}
    <div class="pad">
    ${sec('Type')}${chips({ acier: 'Acier (sisal)', souple: 'Souple (électronique)' }, pt.type || 'acier', 'point.type')}
    ${sec('Montage')}
    <div class="tiles t2">${Object.entries(POINT_MOUNTS).map(([k, n]) => `<button type="button" class="tile" data-act="ds-set" data-arg="point.mount|${k}" aria-pressed="${mount === k}"><span>${esc(n.toUpperCase())}</span><small>${k === 'fixe' ? 'sertie dans le fût' : 'se visse, sans outil'}</small></button>`).join('')}</div>
    <span class="lab">SYSTÈME <span class="dim">(si démontable)</span></span>
    <div class="chips2${mount === 'interchangeable' ? '' : ' off'}">${Object.entries(POINT_SYSTEMS).map(([k, n]) => `<button type="button" class="chip2" data-act="ds-set" data-arg="point.system|${k}" aria-pressed="${pt.system === k}"${mount === 'interchangeable' ? '' : ' disabled'}>${esc(n.toUpperCase())}</button>`).join('')}</div>
    ${sec('Profil')}${tiles(2, Object.entries(POINT_PROFILES).map(([k, n]) => [k, `${pointTile(k, 'aucune')}<span>${esc(n.toUpperCase())}</span>`]), prof, 'point.profile')}
    ${sec('Prise')}${tiles(2, Object.entries(POINT_GRIPS).map(([k, n]) => [k, `${pointTile(prof, k)}<span>${esc(n.toUpperCase())}</span><small>${sub[k]}</small>`]), pt.grip || 'aucune', 'point.grip')}
    ${sec('Texture')}${tiles(5, Object.entries(POINT_TEXTURES).map(([k, n]) => [k, `${textureTile(k)}<span>${esc(n.toUpperCase())}</span>`]), pt.texture || 'lisse', 'point.texture')}
    ${sec('Longueur')}${seg([26, 28, 30, 32, 35, 38, 41].map(n => [n, n]), pt.len, 'ds-put', 'point.len|')}
    <div class="steps" style="margin-top:6px">${stepRow(d, set, 'Longueur exacte', '', 'point.len', 'mm')}${stepRow(d, set, 'Ø pointe', '', 'point.dia', 'mm')}</div>
    ${sec('Couleur')}${swatches('point', pt.color)}
    </div>`;
}

function shaftScreen(d, set) {
  const sh = part(d, 'shaft');
  const fl = part(d, 'flight');
  const mono = sh.system === 'monobloc';
  const a = assembled(preview(d, set));
  const th = part(d, 'barrel').thread;
  const flS = FLIGHT_SHAPES[fl.shape || 'standard'];
  const ladder = Object.entries(SHAFT_SIZES).map(([k, v]) => `<button type="button" class="lad" data-act="ds-set" data-arg="shaft.size|${k}" aria-pressed="${sh.size === k}">${shaftBar(k)}<b>${esc(v.label.toUpperCase())}</b><span>${v.mm} mm</span></button>`).join('');
  const mats = mono ? { poly: SHAFT_MATERIALS.poly, nylon: SHAFT_MATERIALS.nylon, composite: SHAFT_MATERIALS.composite } : SHAFT_MATERIALS;
  return `${heroBox(d, set, mono ? 'mono' : 'shaft', mono ? ['MONOBLOC', `tige ${fr(a.lengths.shaft.len)} mm`, esc(`${flS.label.toUpperCase()}${flS.code ? ` ${flS.code}` : ''}`)]
    : [`◂ ${fr(a.lengths.shaft.len)} mm ▸`, esc((sh.material ? SHAFT_MATERIALS[sh.material] : '—').toUpperCase()), th ? THREADS[th] : ''], false)}
    <div class="pad">
    ${sec('Tige et empennage', infoBtn('ds-mono'))}
    ${infoBox('ds-mono', 'Séparés : la tige et l\'empennage se changent chacun de leur côté. Monobloc : moulés d\'une seule pièce, fixes ; la tige ne tourne pas et les deux se remplacent ensemble.')}
    ${seg(Object.entries(SHAFT_SYSTEMS), sh.system || 'separe', 'ds-set', 'shaft.system|')}
    ${mono ? '<p class="note">Moulés d\'une seule pièce, fixes : la tige ne tourne pas et l\'empennage ne se change pas seul. Les deux se remplacent ensemble.</p>' : ''}
    ${sec(mono ? 'Longueur de tige' : 'Longueur')}
    ${mono ? seg([['c', 'COURTE'], ['m', 'MOYENNE'], ['l', 'LONGUE']], sh.size, 'ds-set', 'shaft.size|') : `<div class="ladder">${ladder}</div>`}
    <div class="steps" style="margin-top:6px">${stepRow(d, set, 'Longueur exacte', mono ? 'de la base du filetage à l\'empennage' : 'sans le filetage', 'shaft.len', 'mm')}</div>
    ${mono ? `${sec('Forme d\'empennage')}${tiles(4, Object.entries(FLIGHT_SHAPES).map(([k, v]) => [k, `${flightTile(k)}<span>${esc(v.label.toUpperCase())}</span><small>${v.code || '&nbsp;'}</small>`]), fl.shape || 'standard', 'flight.shape', ' ft')}` : ''}
    ${sec('Matière')}${chips(mats, sh.material, 'shaft.material')}
    ${mono ? `${sec('Filetage')}${chips(THREADS, th, 'barrel.thread')}` : `${sec('Type')}${chips(SHAFT_TYPES, sh.type || 'fixe', 'shaft.type')}`}
    ${sec(mono ? 'Couleur' : 'Couleurs')}
    ${mono ? `${swatches('shaft', sh.color)}
      <label class="field" style="margin-top:14px"><span>Marque et référence</span><input class="input" data-input="ds-text" data-path="flight.ref" value="${esc(fl.ref || '')}" maxlength="40" placeholder="à compléter" autocomplete="off" spellcheck="false"></label>`
    : `<span class="lab">TIGE</span>${swatches('shaft', sh.color)}<span class="lab">BAGUE</span>${swatches('ring', sh.ring)}`}
    </div>`;
}

function flightScreen(d, set) {
  const fl = part(d, 'flight');
  const f = FLIGHT_SHAPES[fl.shape || 'standard'];
  const m = fl.microns || 100;
  const feel = { 75: 'souple', 100: 'standard', 150: 'renforcé', 180: 'rigide' };
  return `${heroBox(d, set, 'flight', [esc(`${f.label.toUpperCase()}${f.code ? ` ${f.code}` : ''}`), `${f.L} × ${2 * f.H} mm`, `${m} µm`], false)}
    <div class="pad">
    ${sec('Forme')}${tiles(4, Object.entries(FLIGHT_SHAPES).map(([k, v]) => [k, `${flightTile(k)}<span>${esc(v.label.toUpperCase())}</span><small>${v.code || '&nbsp;'}</small>`]), fl.shape || 'standard', 'flight.shape', ' ft')}
    ${sec('Épaisseur')}
    <div class="thick">${FLIGHT_MICRONS.map(n => `<button type="button" data-act="ds-set" data-arg="flight.microns|${n}" aria-pressed="${m === n}"><i style="height:${4 + n / 12}px"></i><b>${n}</b> µm<small>${feel[n]}</small></button>`).join('')}</div>
    ${sec('Matière et montage')}
    ${chips(FLIGHT_MATERIALS, fl.material, 'flight.material')}
    ${chips({ classique: 'Classique', bloque: 'Bloqué (anneau)' }, fl.fit, 'flight.fit')}
    <p class="note">Tige et empennage d'un seul tenant : choisis MONOBLOC dans l'écran Tige.</p>
    ${sec('Couleur')}${swatches('flight', fl.color)}
    <label class="field" style="margin-top:14px"><span>Référence ou motif</span><input class="input" data-input="ds-text" data-path="flight.ref" value="${esc(fl.ref || '')}" maxlength="40" placeholder="à compléter" autocomplete="off" spellcheck="false"></label>
    </div>`;
}

function identityScreen(d, set) {
  return `<div class="pad">
    ${sec('Nom')}
    <label class="field"><input class="input" id="dsname" data-input="ds-name" value="${esc(d.x.name || '')}" maxlength="40" placeholder="NOM DU JEU" autocomplete="off" spellcheck="false" enterkeyhint="done"></label>
    ${d.error ? `<p class="note red">${esc(d.error)}</p>` : ''}
    ${sec('Marque et référence')}
    <label class="field"><span>Marque</span><input class="input" data-input="ds-text" data-path="brand" value="${esc(d.x.brand || '')}" maxlength="40" placeholder="à compléter" autocomplete="off" spellcheck="false"></label>
    <label class="field"><span>Modèle ou référence</span><input class="input" data-input="ds-text" data-path="ref" value="${esc(d.x.ref || '')}" maxlength="40" placeholder="à compléter" autocomplete="off" spellcheck="false"></label>
    ${sec('Mesures prises sur ta fléchette', infoBtn('ds-measures'))}
    ${infoBox('ds-measures', 'Pèse et mesure une fléchette montée : ces valeurs sont gardées telles quelles et passent avant le calcul (poids et longueur calculés d\'après les pièces). Vide : le calcul reste affiché.')}
    <div class="steps">${stepRow(d, set, 'Poids monté', 'pesé, vide = calculé', 'set.measuredWeight', 'g')}${stepRow(d, set, 'Longueur montée', 'mesurée, vide = calculée', 'set.measuredLength', 'mm')}</div>
    <div class="btns two" style="margin-top:10px"><button type="button" class="btn ghost small-btn" data-act="ds-clear" data-arg="set.measuredWeight">EFFACER LE POIDS</button><button type="button" class="btn ghost small-btn" data-act="ds-clear" data-arg="set.measuredLength">EFFACER LA LONGUEUR</button></div>
  </div>`;
}

export function arsenalPiece(id, piece) {
  const set = dartSetById(id);
  if (!set) { go('#/armurerie', { replace: true }); return ''; }
  const r = rec(set);
  const monoSaved = !!(r.parts && r.parts.shaft && r.parts.shaft.system === 'monobloc');
  if (piece === 'empennage' && monoSaved) { go(`#/armurerie/${id}/tige`, { replace: true }); return ''; }
  const d = openDraft(set, piece);
  const mono = part(d, 'shaft').system === 'monobloc';
  const title = piece === 'tige' && mono ? 'Tige et empennage' : PIECE_TITLE[piece];
  const body = piece === 'fut' ? barrelScreen(d, set) : piece === 'pointe' ? pointScreen(d, set) : piece === 'tige' ? shaftScreen(d, set)
    : piece === 'empennage' ? flightScreen(d, set) : identityScreen(d, set);
  return `<div class="screen has-dock dsform dspiece">${topBar(title, `#/armurerie/${esc(id)}`)}${body}${dock(id)}</div>`;
}

// ------------------------------------------------------------------ saisie
const draftOf = () => (store.trDraft && store.trDraft.kind === 'piece' ? store.trDraft : null);
const parseNum = v => { const n = Number(String(v).trim().replace(',', '.')); return String(v).trim() !== '' && Number.isFinite(n) ? n : null; };

export const inputs = {
  'ds-name'(value) {
    const d = store.trDraft;
    if (!d) return;
    if (d.kind === 'new') { d.name = value; d.error = ''; } else { d.x.name = value; d.error = ''; }
  },
  'ds-text'(value, el) {
    const d = draftOf();
    if (!d) return;
    const path = el.dataset.path;
    if (path === 'brand' || path === 'ref') { if (value.trim()) d.x[path] = value; else delete d.x[path]; return; }
    if (path === 'flight.ref') write(d, 'flight.ref', value.trim() ? value : null);
  },
  'ds-val'(value, el) {
    const d = draftOf();
    if (!d || !STEPS[el.dataset.path]) return;
    const path = el.dataset.path;
    if (!value.trim() && path.startsWith('set.')) { write(d, path, null); return; }
    const n = parseNum(value);
    const [, [lo, hi]] = STEPS[path];
    if (n === null || n < lo || n > hi) return;
    write(d, path, Math.round(n * 100) / 100);
    if (path === 'barrel.weight') d.weightTouched = true;
  },
};

function setField(d, path, raw) {
  const [kind, field] = path.split('.');
  if (!ALLOWED[kind] || !ALLOWED[kind].includes(field)) return;
  const val = field === 'tungsten' || field === 'microns' ? Number(raw) : raw;
  write(d, path, val);
  const o = d.x.parts[kind] || (d.x.parts[kind] = {});
  if (kind === 'shaft' && field === 'size' && SHAFT_SIZES[val]) o.len = SHAFT_SIZES[val].mm;
  if (kind === 'shaft' && field === 'system' && val === 'monobloc') {
    o.type = 'fixe'; delete o.ring;
    if (!['poly', 'nylon', 'composite'].includes(o.material)) o.material = 'poly';
  }
  if (kind === 'point' && field === 'mount' && val === 'fixe') delete o.system;
  if (kind === 'barrel' && field === 'material') { if (val !== 'tungstene') delete o.tungsten; else if (!o.tungsten) o.tungsten = 90; }
}

function leaveDraft(id) { store.trDraft = null; go(`#/armurerie/${id}`); }

export const actions = {
  'ds-arch-fold'() { archOpen = !archOpen; refresh(); },
  'ds-models-fold'() { modelsOpen = !modelsOpen; refresh(); },
  'ds-start'(arg) {
    const d = store.trDraft;
    if (!d || d.kind !== 'new') return;
    const prevName = d.model ? MODELS[d.model].name : '';
    d.model = arg && MODELS[arg] ? arg : '';
    if (!d.name.trim() || d.name === prevName) d.name = d.model ? MODELS[d.model].name : '';
    refresh();
  },
  'ds-create'() {
    const d = store.trDraft;
    if (!d || d.kind !== 'new') return;
    if (!d.name.trim()) { d.error = 'Donne un nom à ce jeu.'; refresh(); return; }
    const base = d.model && MODELS[d.model] ? { ...MODELS[d.model], model: d.model } : { v: 2, parts: {} };
    const saved = saveDartSet({ ...base, id: newId('ds'), name: d.name, archived: false, createdAt: Date.now() });
    if (!saved) { d.error = 'Ce jeu ne peut pas être enregistré.'; refresh(); return; }
    store.trDraft = null;
    go(`#/armurerie/${saved.id}`);
  },
  'ds-set'(arg) {
    const d = draftOf();
    if (!d) return;
    const i = String(arg).indexOf('|');
    d.editing = null;
    setField(d, String(arg).slice(0, i), String(arg).slice(i + 1));
    refresh();
  },
  'ds-color'(arg) {
    const d = draftOf();
    if (!d) return;
    const [piece, val] = String(arg).split('|');
    d.editing = null;
    if (val && !Object.hasOwn(DART_COLOR_NAMES, val)) return;
    if (piece === 'ring') write(d, 'shaft.ring', val || null);
    else if (ALLOWED[piece]) write(d, `${piece}.color`, val || null);
    refresh();
  },
  'ds-zone'(arg) { const d = draftOf(); if (d && Object.hasOwn(GRIP_ZONES, arg)) { d.zone = arg; d.editing = null; refresh(); } },
  'ds-grip'(arg) {
    const d = draftOf();
    if (!d || !Object.hasOwn(GRIPS, arg)) return;
    const b = d.x.parts.barrel || (d.x.parts.barrel = {});
    b.grip = { avant: 'lisse', milieu: 'lisse', arriere: 'lisse', ...(b.grip || {}), [d.zone]: arg };
    d.editing = null;
    refresh();
  },
  'ds-step'(arg) {
    const d = draftOf();
    if (!d) return;
    const [path, dir] = String(arg).split('|');
    if (!STEPS[path]) return;
    const set = dartSetById(d.id);
    const [step, [lo, hi]] = STEPS[path];
    const cur = read(d, path);
    const from = cur !== undefined && cur !== null ? cur : startValue(d, set, path);
    const next = Math.min(hi, Math.max(lo, Math.round((from + (Number(dir) < 0 ? -step : step)) * 100) / 100));
    write(d, path, next);
    if (path === 'barrel.weight') d.weightTouched = true;
    d.editing = null;
    refresh();
  },
  'ds-put'(arg) {
    const d = draftOf();
    if (!d) return;
    const [path, v] = String(arg).split('|');
    if (!STEPS[path]) return;
    write(d, path, Number(v));
    d.editing = null;
    refresh();
  },
  'ds-edit'(arg) {
    const d = draftOf();
    if (!d || !STEPS[arg]) return;
    d.editing = arg;
    refresh();
    const el = document.getElementById('dsedit');
    if (el) { el.focus(); el.select(); }
  },
  'ds-clear'(arg) {
    const d = draftOf();
    if (!d || !String(arg).startsWith('set.')) return;
    write(d, arg, null);
    d.editing = null;
    refresh();
  },
  'ds-cancel'(arg) { leaveDraft(arg); },
  'ds-valid'() {
    const d = draftOf();
    if (!d) return;
    const set = dartSetById(d.id);
    if (!set) { store.trDraft = null; go('#/armurerie'); return; }
    if (d.piece === 'identite' && !String(d.x.name || '').trim()) { d.error = 'Donne un nom à ce jeu.'; refresh(); return; }
    const prev = rec(set);
    const next = { ...prev, name: String(d.x.name || prev.name).trim(), brand: d.x.brand, ref: d.x.ref, measuredLength: d.x.measuredLength, measuredWeight: d.x.measuredWeight, parts: d.x.parts, v: 2 };
    if (d.weightTouched) next.weightGuess = false;
    const lines = logChanges(prev, next, Date.now());
    saveDartSet({ ...next, log: [...(prev.log || []), ...lines] });
    leaveDraft(d.id);
  },
  'ds-archive'() {
    const s = curId && dartSetById(curId);
    if (s) saveDartSet({ ...s, archived: !s.archived });
    store.trDraft = null;
    go('#/armurerie');
  },
  'ds-del'() { delAsk = true; refresh(); },
  'ds-del-no'() { delAsk = false; refresh(); },
  'ds-del-yes'() { if (curId) deleteDartSet(curId); store.trDraft = null; delAsk = false; go('#/armurerie'); },
};
