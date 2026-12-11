// Strela — rapport d'une soirée en 4 feuilles A4 (lot 7.8, version 0.8.0 ; 0.35.0 : export tous jeux, maquettes export-1 et export-2).
//   1 · BILAN : podium, la soirée en chiffres (parties par jeu, fléchettes, verres, moqueries), classement tous jeux, trophées
//       dont ceux de la honte (motarde du fossé, roi des uns, roi du bust).
//   2 · PAR JEU : un tableau par jeu joué (X01, Cricket, Killer, exercices) avec tous les chiffres de l'appli, le meilleur du
//       soir en vidéo inverse ; les verres, les défis.
//   3 · LES MOMENTS : la soirée racontée partie par partie (moqueries, 100+, volées de Cricket, défis réussis, verres), puis le
//       palmarès des loosers (0.36.0 : grand looser, une carte avec visuel par catégorie). Les moments viennent de engine/moments.js (recalculés depuis les fléchettes).
//   4 · DUELS ET CIBLES : qui bat qui (Cricket compris), barres comparées, une grande cible chiffrée par joueur.
// Trop de parties ou de moments : la frise de la feuille 3 se resserre (les lignes d'un même genre se regroupent, puis une seule
// ligne par partie), jamais de page de plus. Beaucoup de joueurs : les lignes des tableaux se resserrent.
// Dessin sur canvas, papier blanc, encre et rouge de la DA (thème clair), couleurs d'avatar pour reconnaître les joueurs.
// On dessine dans une page logique de 794 × 1123 (A4 à 96 ppp) agrandie à PAGE_W × PAGE_H (150 ppp).
// Les données viennent de soireeModel() (engine/soiree.js) et de soireeMoments() (engine/moments.js) ; `who(id)` donne
// { name, color, initials, img }.
import { PAGE_W, PAGE_H } from './sheet.js';
import { mix } from './theme.js';
import { litersText, drinksText, atLevelText, formText, formReadable, DRINK_LEVELS } from '../engine/alcohol.js';
import { drawLoserArt } from './loserart.js';
import { label } from '../engine/glossary.js';
import { soireeMoments } from '../engine/moments.js';

const LW = 794, LH = 1123, MX = 34;
const K = PAGE_W / LW;
const PAPER = '#FFFFFF', INK = '#14171A', RED = '#9E4A4A', ON_RED = '#F2F0EA', AV_INK = '#ECEDEE';
const MUT = mix(INK, 0.62, PAPER), RULE = mix(INK, 0.3, PAPER), F08 = mix(INK, 0.08, PAPER);
const FONT = '"Martian Mono", ui-monospace, monospace';
const SECT = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const DAYS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];
const pad2 = n => String(n).padStart(2, '0');
const hhmm = ms => { const d = new Date(ms); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const dec = (v, n = 1) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(n).replace('.', ','));
const pct = v => (v === null || v === undefined ? '—' : `${dec(v * 100)} %`);
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

// ------------------------------------------------------------------ outils de dessin
function sheet(mk) {
  const c = mk(PAGE_W, PAGE_H);
  const x = c.getContext('2d');
  x.fillStyle = PAPER; x.fillRect(0, 0, PAGE_W, PAGE_H);
  x.scale(K, K);
  x.lineJoin = 'miter'; x.lineCap = 'butt';
  return { c, x };
}
/** Texte ; renvoie sa largeur. max : coupé avec « … » au-delà. */
function T(x, s, X, Y, { px = 11, w = 400, color = INK, align = 'left', ls = 0, max = 0, halo = false } = {}) {
  x.font = `${w} ${px}px ${FONT}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'alphabetic';
  if ('letterSpacing' in x) x.letterSpacing = `${ls}px`;
  let str = String(s);
  if (max > 0 && x.measureText(str).width > max) {
    while (str.length > 1 && x.measureText(`${str}…`).width > max) str = str.slice(0, -1);
    str += '…';
  }
  // halo : liseré blanc autour des lettres, pour lire une valeur posée sur une courbe.
  if (halo) { x.strokeStyle = PAPER; x.lineWidth = 3; x.lineJoin = 'round'; x.strokeText(str, X, Y); x.lineJoin = 'miter'; }
  x.fillText(str, X, Y);
  const wd = x.measureText(str).width;
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  return wd;
}
const rect = (x, X, Y, w, h, fill) => { x.fillStyle = fill; x.fillRect(X, Y, w, h); };
const frame = (x, X, Y, w, h, color = RULE, lw = 1) => { x.strokeStyle = color; x.lineWidth = lw; x.strokeRect(X + lw / 2, Y + lw / 2, w - lw, h - lw); };
const hline = (x, X0, X1, Y, color = RULE, lw = 1, dash = null) => { x.strokeStyle = color; x.lineWidth = lw; x.setLineDash(dash || []); x.beginPath(); x.moveTo(X0, Y); x.lineTo(X1, Y); x.stroke(); x.setLineDash([]); };
const vline = (x, X, Y0, Y1, color = RULE, lw = 1, dash = null) => { x.strokeStyle = color; x.lineWidth = lw; x.setLineDash(dash || []); x.beginPath(); x.moveTo(X, Y0); x.lineTo(X, Y1); x.stroke(); x.setLineDash([]); };

/** Verre (le pictogramme de l'appli, simplifié) : s = largeur. */
function glass(x, X, Y, s = 8, color = INK) {
  const k = s / 8;
  x.strokeStyle = color; x.lineWidth = 0.9 * k; x.fillStyle = color;
  x.beginPath(); x.moveTo(X + k, Y); x.lineTo(X + 7 * k, Y); x.lineTo(X + 6 * k, Y + 9 * k); x.lineTo(X + 2 * k, Y + 9 * k); x.closePath(); x.stroke();
  x.beginPath(); x.moveTo(X + 1.5 * k, Y + 3.5 * k); x.lineTo(X + 6.5 * k, Y + 3.5 * k); x.lineTo(X + 5.9 * k, Y + 8.5 * k); x.lineTo(X + 2.1 * k, Y + 8.5 * k); x.closePath(); x.fill();
}
/** Avatar carré : photo ou pictogramme (image préparée), sinon initiales, sur la couleur du joueur. */
function face(x, p, X, Y, s) {
  rect(x, X, Y, s, s, p.color);
  if (p.img && p.photo) x.drawImage(p.img, X, Y, s, s);
  else if (p.img) { const m = s * 0.16; x.drawImage(p.img, X + m, Y + m, s - 2 * m, s - 2 * m); }
  else T(x, p.initials, X + s / 2, Y + s * 0.64, { px: s * 0.38, w: 700, color: AV_INK, align: 'center' });
}
/** Cible colorée selon le nombre de fléchettes par secteur (rouge = souvent ; racine carrée, pour voir aussi les secteurs
 * peu touchés) ; nums : nombres dans les secteurs. */
function board(x, sec, cx, cy, r, { nums = false } = {}) {
  const vals = SECT.map(n => sec[n] || 0);
  const max = Math.max(1, ...vals, sec.bull || 0);
  const r0 = r * 0.16;
  SECT.forEach((n, k) => {
    const a0 = (k * 18 - 99) * Math.PI / 180, a1 = a0 + Math.PI / 10;
    const v = Math.sqrt((sec[n] || 0) / max);
    x.beginPath(); x.arc(cx, cy, r, a0, a1); x.arc(cx, cy, r0, a1, a0, true); x.closePath();
    x.fillStyle = mix(RED, v, PAPER); x.fill();
    x.strokeStyle = RULE; x.lineWidth = 0.5; x.stroke();
    if (nums) {
      const a = (k * 18 - 90) * Math.PI / 180, rr = r * 0.72;
      T(x, sec[n] || 0, cx + rr * Math.cos(a), cy + rr * Math.sin(a) + r / 30, { px: Math.max(7, r / 11), color: v > 0.55 ? ON_RED : INK, align: 'center' });
    }
  });
  x.beginPath(); x.arc(cx, cy, r0, 0, Math.PI * 2);
  const vb = Math.sqrt((sec.bull || 0) / max);
  x.fillStyle = mix(RED, vb, PAPER); x.fill(); x.strokeStyle = RULE; x.lineWidth = 0.5; x.stroke();
  if (nums && sec.bull) T(x, sec.bull, cx, cy + r0 * 0.35, { px: Math.max(7, r / 12), color: vb > 0.55 ? ON_RED : INK, align: 'center' });
}

/** Titre de section : petites capitales espacées et filet. */
function h2(x, label, X, Y, w = LW - 2 * MX) {
  T(x, label, X, Y, { px: 10, w: 700, color: MUT, ls: 1.4 });
  hline(x, X, X + w, Y + 5);
}


// ------------------------------------------------------------------ en-tête, pied, aides communes
const DAYS_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/** « Jeudi 10 décembre 2026 » (une soirée sur plusieurs jours : « Du 10/12 au 14/12/2026 »). */
function dateText(m) {
  const d = new Date(m.start), e = new Date(m.endAt);
  if (m.oneDay) return `${cap(DAYS_LONG[d.getDay()])} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const dm = t => `${pad2(t.getDate())}/${pad2(t.getMonth() + 1)}`;
  return `Du ${dm(d)} au ${dm(e)}/${e.getFullYear()}`;
}
/** « SOIRÉE DU JEUDI 10 DÉC. » (en-tête de la feuille 1). */
function titleDate(m) {
  const d = new Date(m.start), e = new Date(m.endAt);
  if (m.oneDay) return `SOIRÉE DU ${DAYS_LONG[d.getDay()].toUpperCase()} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toUpperCase()}.`;
  return `SOIRÉE DU ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toUpperCase()}. AU ${e.getDate()} ${MONTHS[e.getMonth()].slice(0, 3).toUpperCase()}.`;
}
const footText = m => `STRELA · SOIRÉE ${m.oneDay ? 'DU ' : ''}${dateText(m)}`.toUpperCase();

/** Bande rouge : titre, ligne de chiffres, étiquette de la feuille à droite. */
function header(x, m, title, tag, page) {
  rect(x, MX, 30, LW - 2 * MX, 62, RED);
  rect(x, LW - MX - 92, 30, 1, 62, mix(ON_RED, 0.5, RED));
  T(x, title, MX + 16, 58, { px: 21, w: 700, color: ON_RED, ls: 2.4, max: LW - 2 * MX - 120 });
  const parts = [dateText(m)];
  if (m.oneDay) parts.push(`${hhmm(m.start)} – ${hhmm(m.endAt)}`);
  parts.push(plural(m.games, 'partie', 'parties'), plural(m.rows.length, 'joueur', 'joueurs'));
  parts.push(drinksText(m.tally).replace(/^0 verre$/, '0 verre'));
  T(x, parts.join(' · '), MX + 16, 80, { px: 9.5, color: ON_RED, ls: 0.4, max: LW - 2 * MX - 120 });
  T(x, tag, LW - MX - 46, 57, { px: 8.5, w: 700, color: ON_RED, ls: 1.2, align: 'center' });
  T(x, `${page}/${PAGES}`, LW - MX - 46, 71, { px: 8.5, w: 700, color: ON_RED, ls: 1.2, align: 'center' });
}
const PAGES = 4;
function footer(x, m, page) {
  hline(x, MX, LW - MX, LH - 30, RULE, 0.6);
  T(x, footText(m), MX, LH - 16, { px: 7.5, color: MUT, ls: 0.6, max: LW - 2 * MX - 90 });
  T(x, `FEUILLE ${page} / ${PAGES}`, LW - MX, LH - 16, { px: 7.5, color: MUT, ls: 0.6, align: 'right' });
}
/** Titre de section avec une précision en gris à côté. */
function h2n(x, text, note, X, Y, w = LW - 2 * MX) {
  const tw = T(x, text, X, Y, { px: 10, w: 700, ls: 1.4 });
  const nw = note ? T(x, note, X + tw + 8, Y, { px: 8.5, color: MUT, max: w - tw - 30 }) + 8 : 0;
  hline(x, X + tw + nw + 8, X + w, Y - 3);
}
const kindNames = m => [['x01', 'X01'], ['cricket', 'Cricket'], ['killer', 'Killer'], ['cible', 'Exercices']].filter(([k]) => m.counts[k]);
/** Rangée de tableau : avatar carré + pseudo. */
function who2(x, p, X, Y, s, max) {
  face(x, p, X, Y, s);
  T(x, p.name.toUpperCase(), X + s + 6, Y + s * 0.7, { px: Math.min(10, s * 0.55), w: 700, max });
}
const vw = (won, played) => (played ? `${won}/${played}` : '–');

// ------------------------------------------------------------------ feuille 1 : le bilan
function pageBilan(x, m, who, ex) {
  header(x, m, titleDate(m), 'BILAN', 1);
  const rows = m.rows;
  // Podium : 2e, 1er, 3e (victoires sur toutes les parties).
  const pod = [[rows[1], 2], [rows[0], 1], [rows[2], 3]];
  const pw = (LW - 2 * MX - 2 * 10) / 3, Y0 = 110;
  pod.forEach(([r, place], k) => {
    if (!r) return;
    const X = MX + k * (pw + 10), first = place === 1, h = first ? 150 : 128, Y = Y0 + (first ? 0 : 22), p = who(r.id);
    if (first) rect(x, X, Y, pw, h, INK); else frame(x, X, Y, pw, h);
    const fg = first ? PAPER : INK, dim = first ? mix(PAPER, 0.7, INK) : MUT;
    face(x, p, X + pw / 2 - 22, Y + 14, 44);
    T(x, place === 1 ? '1ER' : `${place}E`, X + pw / 2, Y + 82, { px: first ? 24 : 22, w: 800, color: fg, align: 'center' });
    T(x, p.name.toUpperCase(), X + pw / 2, Y + 100, { px: 11.5, w: 700, color: fg, ls: 1, align: 'center', max: pw - 12 });
    T(x, `${plural(r.won, 'victoire', 'victoires')} · ${plural(r.played, 'partie', 'parties')}`, X + pw / 2, Y + 117, { px: 8.5, color: dim, align: 'center', max: pw - 10 });
  });
  // La soirée en chiffres
  let y = 288;
  h2n(x, 'LA SOIRÉE EN CHIFFRES', '', MX, y);
  const gl = ex.games;
  const dartsBy = k => gl.filter(g => g.kind === k).reduce((n, g) => n + (g.darts || 0), 0);
  const darts = gl.reduce((n, g) => n + (g.darts || 0), 0) || m.totals.darts;
  const names = kindNames(m);
  const mo = ex.palmares.moto ? ex.palmares.moto.count : 0;
  const tiles = [
    ['PARTIES', String(m.games), names.map(([k, n]) => `${m.counts[k]} ${n}`).join(' · ')],
    ['FLÉCHETTES', String(darts), names.map(([k, n]) => `${dartsBy(k)} ${n}`).join(' · ')],
    ['VERRES', String(m.drinks), m.drinks ? litersText(m.liters) : 'rien bu'],
    ['MOQUERIES', String(ex.mockeries.total), mo ? `dont ${plural(mo, 'moto', 'motos')} au fossé` : 'zéro, bravo'],
  ];
  const tw = (LW - 2 * MX) / 4;
  tiles.forEach(([t, v, sub], k) => {
    const X = MX + k * tw;
    frame(x, X, y + 12, tw + (k < 3 ? 1 : 0), 72);
    T(x, t, X + 10, y + 28, { px: 8, color: MUT, ls: 1.2 });
    T(x, v, X + 10, y + 54, { px: 22, w: 800 });
    const items = sub.split(' · ');
    const two = items.length > 2 ? [items.slice(0, 2).join(' · '), items.slice(2).join(' · ')] : [sub];
    two.forEach((line, q) => T(x, line, X + 10, y + 66 + q * 10, { px: 7.5, color: MUT, max: tw - 16 }));
  });
  // Classement tous les jeux
  y += 114;
  h2n(x, 'CLASSEMENT', '· tous les jeux', MX, y);
  const cols = [['VICTOIRES', 'won'], ['PARTIES', 'played'], ...kindNames(m).map(([k, n]) => [n.toUpperCase(), k]), ['VERRES', 'drinks'], ['MOQUERIES', 'mock']];
  const nameW = 150, x0 = MX + 8 + nameW, cw = (LW - MX - x0) / cols.length;
  const room = 770 - y; // jusqu'aux trophées
  const rh = Math.max(14, Math.min(26, (room - 40) / Math.max(1, rows.length)));
  cols.forEach(([t], k) => T(x, t, x0 + (k + 1) * cw - 4, y + 22, { px: 7.5, color: MUT, ls: 0.8, align: 'right' }));
  T(x, 'JOUEUR', MX + 8, y + 22, { px: 7.5, color: MUT, ls: 0.8 });
  hline(x, MX, LW - MX, y + 28, INK, 1);
  const shown = rows.slice(0, Math.floor((room - 34) / rh));
  shown.forEach((r, i) => {
    const Y = y + 28 + i * rh, p = who(r.id), s = Math.min(18, rh - 6);
    T(x, i + 1, MX + 4, Y + rh / 2 + 3.5, { px: 9, w: 700 });
    face(x, p, MX + 18, Y + (rh - s) / 2, s);
    T(x, p.name.toUpperCase(), MX + 18 + s + 6, Y + rh / 2 + 3.5, { px: 9.5, w: 700, max: nameW - s - 14 });
    cols.forEach(([, key], k) => {
      const R = x0 + (k + 1) * cw - 4, by = r.by || {};
      let v;
      if (key === 'won') { T(x, r.won, R, Y + rh / 2 + 4.5, { px: 12, w: 800, align: 'right' }); return; }
      if (key === 'played') v = r.played;
      else if (key === 'drinks') v = r.drinks;
      else if (key === 'mock') v = ex.mockeries.byPlayer[r.id] || 0;
      else v = by[key] ? vw(by[key].won, by[key].played) : '–';
      T(x, v, R, Y + rh / 2 + 3.5, { px: 9.5, color: v === '–' ? MUT : INK, align: 'right' });
    });
    hline(x, MX, LW - MX, Y + rh, RULE, 0.4);
  });
  if (shown.length < rows.length) T(x, `… et ${rows.length - shown.length} autres joueurs (voir le tableau de bord)`, MX + 8, y + 28 + shown.length * rh + 12, { px: 8, color: MUT });
  // Trophées
  y += 28 + shown.length * rh + 34;
  h2n(x, 'TROPHÉES', '', MX, y);
  const tr = trophyList(m, who, ex);
  const cwt = (LW - 2 * MX - 16) / 3, nrows = Math.max(1, Math.ceil(tr.length / 3)), th = Math.min(54, (LH - 40 - (y + 12) - (nrows - 1) * 6) / nrows);
  tr.forEach((t, k) => {
    const X = MX + (k % 3) * (cwt + 8), Y = y + 12 + Math.floor(k / 3) * (th + 6);
    const shame = !!t.shame;
    frame(x, X, Y, cwt, th, shame ? RED : RULE);
    T(x, t.label.toUpperCase(), X + 10, Y + 14, { px: 7.5, color: shame ? RED : MUT, ls: 0.9, max: cwt - 16 });
    T(x, `${t.name.toUpperCase()}${t.value ? ` · ${t.value}` : ''}`, X + 10, Y + 29, { px: 10.5, w: 700, color: shame ? RED : INK, max: cwt - 16 });
    if (th > 40) T(x, t.detail || '', X + 10, Y + 43, { px: 8, color: MUT, max: cwt - 16 });
  });
  footer(x, m, 1);
}

/** Trophées de la feuille 1 : d'abord les honneurs, puis ceux de la honte (cadre rouge). [{ label, name, value, detail, shame? }] */
function trophyList(m, who, ex) {
  const out = [];
  const T0 = key => m.trophies.find(t => t.key === key);
  const add = (label, id, value, detail, shame = false) => { if (id !== undefined && id !== null) out.push({ label, name: who(id).name, value, detail, shame }); };
  const king = T0('king'); if (king) add('Roi de la soirée', king.id, '', king.value);
  const best = T0('best'); if (best) add(best.label, best.id, best.value, best.detail);
  const avgH = m.highlights.find(h => h.key === 'average'); if (avgH) add(avgH.label, avgH.id, avgH.value, 'une partie de X01');
  const ck = m.rows.filter(r => r.by.cricket && r.by.cricket.mpr).sort((a, b) => b.by.cricket.mpr - a.by.cricket.mpr)[0];
  if (ck) add('Roi du Cricket', ck.id, dec(ck.by.cricket.mpr, 2), 'marques par volée');
  const df = T0('defis'); if (df) add(df.label, df.id, '', `${df.value}${df.detail ? `, ${df.detail}` : ''}`);
  const rg = T0('regular'); if (rg) add(rg.label, rg.id, '', rg.value);
  const th = T0('drinks'); if (th) add(th.label, th.id, '', `${th.value} · ${th.detail}`);
  // La honte
  const top = kind => { const p = ex.palmares[kind]; if (!p) return null; const e = Object.entries(p.byPlayer).sort((a, b) => b[1] - a[1])[0]; return e ? { id: e[0], n: e[1] } : null; };
  const firstOf = kind => ex.games.flatMap(g => g.moments.filter(mo => mo.kind === kind).map(mo => ({ ...mo, n: g.n })))[0];
  const moto = top('moto');
  if (moto) { const f = firstOf('moto'); add('Motarde du fossé', moto.id, `${moto.n} fois`, f ? `partie ${f.n}, à la suite` : '', true); }
  const uns = top('uns');
  const onesH = m.highlights.find(h => h.key === 'ones');
  if (uns || onesH) {
    const id = uns ? uns.id : onesH.id, row = m.rows.find(r => r.id === id), f = ex.games.flatMap(g => g.moments).find(mo => mo.kind === 'uns' && mo.player === id);
    add('Roi des uns', id, row ? `${row.ones} uns` : '', f ? `une volée ${f.darts.map(d => d.replace(/^S/, '')).join(' · ')}` : 'fléchettes dans le 1', true);
  }
  const bu = T0('busts');
  if (bu) { const bs = ex.games.flatMap(g => g.moments).filter(mo => mo.kind === 'bust' && mo.player === bu.id).sort((a, b) => b.remaining - a.remaining)[0];
    add('Le plus de busts', bu.id, bu.value.replace(' bust', ''), bs ? `dont ${bs.darts.map(oneDart).join(' puis ')} sur ${bs.remaining}` : '', true); }
  return out;
}

// ------------------------------------------------------------------ feuille 2 : par jeu
/** Tableau : cols [{ t, k (clé), w (poids), fmt?, dir? (1 : le plus haut est le meilleur, -1 : le plus bas), left? }] ; rows [{ id, ...valeurs }]. */
function table(x, who, Y, cols, rows, rh) {
  const W = LW - 2 * MX, nameW = 138, rest = W - nameW - 8, tot = cols.reduce((n, c) => n + (c.w || 1), 0);
  // Poids → largeur ; un petit tableau (2 colonnes) ne s'étire pas : le bloc de colonnes reste collé à droite.
  const unit = Math.min(rest / tot, 100);
  let cx = LW - MX - unit * tot;
  const pos = cols.map(c => { const w = unit * (c.w || 1), o = { c, X: cx, w }; cx += w; return o; });
  T(x, 'JOUEUR', MX + 6, Y + 8, { px: 7, color: MUT, ls: 0.8 });
  pos.forEach(({ c, X, w }) => T(x, c.t, c.left ? X + 6 : X + w - 6, Y + 8, { px: 7, color: MUT, ls: 0.4, align: c.left ? 'left' : 'right', max: w - 4 }));
  hline(x, MX, LW - MX, Y + 13, INK, 1);
  let y = Y + 13;
  const best = {};
  for (const c of cols) {
    if (!c.dir) continue;
    const vals = rows.map(r => r[c.k]).filter(v => typeof v === 'number' && Number.isFinite(v));
    if (vals.length > 1 && new Set(vals).size > 1) best[c.k] = c.dir > 0 ? Math.max(...vals) : Math.min(...vals);
  }
  rows.forEach(r => {
    const p = who(r.id), s = Math.min(16, rh - 5);
    face(x, p, MX + 4, y + (rh - s) / 2, s);
    T(x, p.name.toUpperCase(), MX + 4 + s + 6, y + rh / 2 + 3.5, { px: 9, w: 700, max: nameW - s - 10 });
    pos.forEach(({ c, X, w }) => {
      const v = r[c.k], top = best[c.k] !== undefined && v === best[c.k];
      if (top) rect(x, X, y + 1, w, rh - 2, INK);
      const str = c.fmt ? c.fmt(v, r) : (v === null || v === undefined ? '—' : String(v));
      T(x, str, c.left ? X + 6 : X + w - 6, y + rh / 2 + 3.5, { px: 9, w: top ? 800 : 400, color: top ? PAPER : INK, align: c.left ? 'left' : 'right', max: w - 8 });
    });
    y += rh;
    hline(x, MX, LW - MX, y, RULE, 0.4);
  });
  return y;
}
const sub = (rows, key) => rows.filter(r => r.by[key]);

function pageParJeu(x, m, who, ex) {
  header(x, m, 'PAR JEU', 'JEUX', 2);
  const detailsOf = k => [...new Set(ex.games.filter(g => g.kind === k && g.detail).map(g => g.detail))];
  const blocks = [];
  if (m.counts.x01) blocks.push({ title: 'X01', note: `${plural(m.counts.x01, 'partie', 'parties')} · ${detailsOf('x01').join(', ')}`, rows: sub(m.rows, 'x01').map(r => ({ id: r.id, vp: r.by.x01, avg: r.average, f9: r.first9, best: r.best || null, worst: r.worst, tons: r.tons, tr: r.tripleRate, co: r.checkoutRate, bu: r.busts })),
    cols: [{ t: 'V / P', k: 'vp', fmt: v => vw(v.won, v.played), w: 0.9 }, { t: 'MOY. / 3 FL.', k: 'avg', dir: 1, fmt: v => dec(v), w: 1.3 }, { t: '9 PREM.', k: 'f9', dir: 1, fmt: v => dec(v), w: 1 },
      { t: 'MEILL. VOLÉE', k: 'best', dir: 1, w: 1.3 }, { t: 'PIRE', k: 'worst', dir: 1, w: 0.8 }, { t: '100+', k: 'tons', dir: 1, w: 0.8 },
      { t: 'TRIPLES', k: 'tr', dir: 1, fmt: v => pct(v), w: 1 }, { t: 'DOUBLE FIN', k: 'co', dir: 1, fmt: v => pct(v), w: 1.1 }, { t: 'BUSTS', k: 'bu', w: 0.8 }] });
  if (m.counts.cricket) blocks.push({ title: 'CRICKET', note: `${plural(m.counts.cricket, 'partie', 'parties')} · ${detailsOf('cricket').join(', ').toLowerCase()}`, rows: sub(m.rows, 'cricket').map(r => ({ id: r.id, vp: r.by.cricket, mpr: r.by.cricket.mpr, marks: r.by.cricket.marks, bv: r.by.cricket.bestVisit, darts: r.by.cricket.darts })),
    cols: [{ t: 'V / P', k: 'vp', fmt: v => vw(v.won, v.played), w: 0.9 }, { t: 'MARQUES / VOLÉE', k: 'mpr', dir: 1, fmt: v => dec(v, 2), w: 1.5 }, { t: 'MARQUES', k: 'marks', dir: 1, w: 1 },
      { t: 'MEILL. VOLÉE', k: 'bv', dir: 1, fmt: v => (v === null ? '—' : `${v} m.`), w: 1.2 }, { t: 'FLÉCHETTES', k: 'darts', w: 1 }] });
  if (m.counts.killer) blocks.push({ title: 'KILLER', note: plural(m.counts.killer, 'partie', 'parties'), rows: sub(m.rows, 'killer').map(r => ({ id: r.id, vp: r.by.killer, kills: r.by.killer.kills, kv: r.by.killer.killerVisits, taken: r.by.killer.taken })),
    cols: [{ t: 'V / P', k: 'vp', fmt: v => vw(v.won, v.played), w: 0.9 }, { t: 'ÉLIMINATIONS', k: 'kills', dir: 1, w: 1.2 }, { t: 'VOLÉES KILLER', k: 'kv', dir: 1, w: 1.2 }, { t: 'VIES PERDUES', k: 'taken', w: 1.1 }] });
  const exo = new Map(ex.games.filter(g => g.kind === 'cible').map(g => [g.id, g]));
  if (m.counts.cible) blocks.push({ title: 'EXERCICES À PLUSIEURS', note: plural(m.counts.cible, 'partie', 'parties'), rows: sub(m.rows, 'cible').map(r => ({ id: r.id, won: r.by.cible,
    list: r.by.cible.list.map(l => `${(exo.get(l.id) || {}).detail || l.exercise} ${l.place}${l.place === 1 ? 'er' : 'e'}${l.score === null || l.score === undefined ? '' : ` (${l.score})`}`).join(' · ') })),
    cols: [{ t: 'V / P', k: 'won', fmt: v => vw(v.won, v.played), w: 0.9 }, { t: 'EXERCICE · PLACE (SCORE)', k: 'list', left: true, w: 4 }] });
  const drinkRows = m.drinkRows.filter(r => r.units > 0);
  const defis = m.rows.filter(r => r.defisOk + r.defisKo);
  // 0.36.0 : « la forme selon les verres » sous les verres (seulement si on a bu et si quelqu'un est classable). Hauteurs exactes :
  // chaque tableau = 49 + lignes, verres = 16 (+ 13 + lignes), défis = 16 (+ 13 + lignes) ; le bas de la feuille est à LH - 40.
  const withForm = m.drinks > 0 && m.rows.some(r => formReadable(m.levels[r.id]));
  const zeroLine = m.drinkRows.length > drinkRows.length ? 1 : 0;
  const lineN = blocks.reduce((n, b) => n + b.rows.length, 0) + drinkRows.length + zeroLine + defis.length;
  const fixedH = blocks.length * 49 + 16 + (drinkRows.length ? 13 : 0) + 20 + 16 + (defis.length ? 13 : 0);
  const avail = LH - 40 - 112 - fixedH;
  const rhOf = formH => (avail - formH) / Math.max(1, lineN);
  // Le bloc forme, du plus complet au plus court : barres, lignes compactes, verdict seul (cadre), verdict seul (une ligne).
  const modes = [{ mode: 'full', fh: 40 }, { mode: 'compact', fh: 13 }, { mode: 'verdict', fh: 0 }, { mode: 'line', fh: 0 }];
  const heightOf = md => formHeight(m, md.mode, md.fh);
  let form = null, rh = 22;
  if (withForm) {
    form = modes.find(md => rhOf(heightOf(md)) >= 13 && (md.mode === 'full' || md.mode === 'compact' || m.formVerdict)) || modes[modes.length - 1];
    if (!m.formVerdict && form.mode === 'line') form = { mode: 'none', fh: 0 };
    rh = Math.max(13, Math.min(22, rhOf(form.mode === 'none' ? 0 : heightOf(form))));
  } else rh = Math.max(13, Math.min(22, rhOf(0)));
  let y = 112;
  for (const b of blocks) {
    h2n(x, b.title, `· ${b.note}`, MX, y + 8);
    y = table(x, who, y + 16, b.cols, b.rows, rh) + 20;
  }
  // Verres
  const where = Object.fromEntries(drinkRows.map(r => [r.id, ex.games.filter(g => g.moments.some(mo => mo.kind === 'verres' && mo.byPlayer[r.id])).map(g => g.n)]));
  h2n(x, 'VERRES', m.drinks ? `· ${m.drinks} en tout, ${litersText(m.liters)}` : '· rien bu ce soir', MX, y + 8);
  y += 16;
  if (drinkRows.length) {
    y = table(x, who, y, [{ t: 'VERRES 25 CL', k: 'g', w: 1.1 }, { t: 'PINTES', k: 'p', w: 0.8 }, { t: 'EN TOUT', k: 'l', fmt: v => litersText(v), w: 1 },
      { t: 'QUAND', k: 'w', left: true, w: 2.4 }], drinkRows.map(r => ({ id: r.id, g: r.tally.glasses, p: r.tally.pints, l: r.tally.liters, w: where[r.id].length ? `pendant ${where[r.id].length > 1 ? 'les parties' : 'la partie'} ${where[r.id].join(', ')}` : 'entre deux parties' })), rh);
    const zero = m.drinkRows.filter(r => !r.units).map(r => who(r.id).name);
    if (zero.length) { T(x, `${zero.join(', ')} : 0`, MX + 6, y + rh / 2 + 3.5, { px: 8.5, color: MUT, max: LW - 2 * MX - 12 }); y += rh; }
  }
  y += 20;
  if (withForm && form.mode !== 'none') y = formBlock(x, m, who, y, form);
  // Défis
  h2n(x, 'DÉFIS', m.totals.defis ? `· ${m.totals.defisOk} réussis sur ${m.totals.defis}` : '· aucun défi ce soir', MX, y + 8);
  if (defis.length) table(x, who, y + 16, [{ t: 'RÉUSSIS', k: 'ok', dir: 1, w: 1 }, { t: 'RATÉS', k: 'ko', w: 1 }], defis.map(r => ({ id: r.id, ok: r.defisOk, ko: r.defisKo })).sort((a, b) => b.ok - a.ok || a.ko - b.ko), rh);
  footer(x, m, 2);
}

/** Hauteur d'une rangée de la forme : les barres seulement pour qui a un niveau au top en X01 ; sinon une ligne de texte. */
const formRowH = (f, mode, fh) => (mode === 'compact' ? fh : (f && f.best !== null ? fh : Math.min(fh, 22)));
/** Hauteur exacte du bloc forme selon son mode (full, compact, verdict, line). */
function formHeight(m, mode, fh) {
  const v = m.formVerdict ? 56 : 0;
  if (mode === 'verdict') return 18 + 56 + 8;
  if (mode === 'line') return 18 + 12 + 8;
  return 18 + v + m.rows.reduce((n, r) => n + formRowH(m.levels[r.id], mode, fh), 0) + 8;
}

/**
 * 0.36.0 : la forme selon les verres (feuille 2) : le verre de la forme, puis par joueur les barres de moyenne X01 par niveau de verres.
 *   form : { mode, fh } choisi par pageParJeu d'après la place (formHeight) : jamais d'avatars minuscules, au pire le verdict seul.
 */
function formBlock(x, m, who, y0, { mode, fh }) {
  const W = LW - 2 * MX, nm = DRINK_LEVELS;
  h2n(x, 'LA FORME SELON LES VERRES', '· moyenne X01 selon les verres déjà bus', MX, y0 + 8);
  let y = y0 + 18;
  const v = m.formVerdict;
  if (mode === 'line') {
    T(x, `LE VERRE DE LA FORME : ${atLevelText(v.level).replace(/^au /, 'LE ').replace(/^à jeun$/, 'À JEUN').toUpperCase()} · ${v.text}`, MX, y + 8, { px: 7.5, w: 700, max: W });
    return y + 12 + 8;
  }
  if (v) {
    frame(x, MX, y, W, 46, INK);
    drawLoserArt(x, 'verre', MX + 12, y + 7, 50, 26, INK, FONT);
    T(x, 'LE VERRE DE LA FORME', MX + 76, y + 13, { px: 7, w: 700, color: MUT, ls: 1.1 });
    T(x, atLevelText(v.level).replace(/^au /, 'LE ').replace(/^à jeun$/, 'À JEUN').toUpperCase(), MX + 76, y + 29, { px: 13, w: 800, ls: 1.2 });
    T(x, v.text, MX + 76, y + 40, { px: 7.5, color: MUT, max: W - 90 });
    y += 56;
  }
  if (mode === 'verdict') return y + 8;
  const NW = 132, BW = 160, TX = MX + NW + BW + 18, TW = LW - MX - TX;
  const none = 'Pas assez de fléchettes pour le dire (9 au moins par niveau)';
  const fmt2 = n => dec(n, 2);
  m.rows.forEach(r => {
    const f = m.levels[r.id], p = who(r.id), rowH = formRowH(f, mode, fh), line = f ? formText(f, dec, fmt2) : null;
    if (mode === 'compact') { // ligne compacte : joueur, niveau au top, phrase
      face(x, p, MX, y + 1, 11);
      T(x, p.name.toUpperCase(), MX + 16, y + 9.5, { px: 8, w: 700, max: NW - 18 });
      if (line) {
        const w1 = f.best !== null ? T(x, `AU TOP ${atLevelText(f.best).toUpperCase()}`, MX + NW, y + 9.5, { px: 7.5, w: 800, max: 130 }) : -8;
        T(x, line, MX + NW + w1 + 8, y + 9.5, { px: 7, color: MUT, max: W - NW - w1 - 10 });
      } else T(x, none, MX + NW, y + 9.5, { px: 7, color: MUT, max: W - NW });
      y += rowH;
      hline(x, MX, LW - MX, y - 2, RULE, 0.4);
      return;
    }
    face(x, p, MX, y + 4, 14);
    T(x, p.name.toUpperCase(), MX + 20, y + 14, { px: 8.5, w: 700, max: NW - 22 });
    if (f && f.best !== null) {
      const vals = f.levels.map(L => (L.darts >= 9 ? L.average : null)), mx = Math.max(...vals.filter(a => a !== null)), mn = Math.min(...vals.filter(a => a !== null));
      const bw = (BW - 4 * (nm - 1)) / nm, base = y + fh - 11, maxH = Math.max(6, fh - 24);
      vals.forEach((a, k) => {
        const X = MX + NW + k * (bw + 4);
        if (a === null) { T(x, '—', X + bw / 2, base - 2, { px: 7, color: MUT, align: 'center' }); }
        else {
          const hgt = Math.max(2, mx === mn ? maxH : 2 + ((a - mn) / (mx - mn)) * (maxH - 2));
          rect(x, X, base - hgt, bw, hgt, k === f.best ? INK : RULE);
          T(x, dec(a), X + bw / 2, base - hgt - 2, { px: 6.5, w: k === f.best ? 800 : 400, align: 'center' });
        }
        T(x, k === nm - 1 ? `${k}+` : String(k), X + bw / 2, base + 8, { px: 6.5, w: k === f.best ? 800 : 400, color: k === f.best ? INK : MUT, align: 'center' });
      });
      T(x, `AU TOP ${atLevelText(f.best).toUpperCase()}`, TX, y + 12, { px: 8, w: 800, ls: 0.4, max: TW });
      wrap(x, line, TW, 7, Math.max(1, Math.floor((fh - 16) / 8.5))).forEach((ln, i) => T(x, ln, TX, y + 22 + i * 8.5, { px: 7, color: MUT }));
    } else {
      T(x, line || none, MX + NW, y + rowH / 2 + 3, { px: 7.5, color: MUT, max: W - NW });
    }
    y += rowH;
    hline(x, MX, LW - MX, y - 2, RULE, 0.4);
  });
  return y + 8;
}

// ------------------------------------------------------------------ feuille 3 : les moments
const TAGS = { moto: ['MOTO', 'red'], uns: ['ROI DES UNS', 'red'], serie: ['SÉRIE', 'red'], bust: ['BUST', 'red'], zero: ['ZÉRO', 'red'], low: ['SOUS 20', 'red'],
  ton: ['100', 'ink'], volee: ['VOLÉE', 'ink'], defi: ['DÉFI', 'line'], verres: ['VERRES', 'ink'] };
const KIND_ORDER = ['moto', 'uns', 'serie', 'bust', 'zero', 'low', 'ton', 'volee', 'defi', 'verres'];
const PLUS = (n) => `+${n}`;
const oneDart = d => d.replace(/^S/, '');

/** Une ligne de moment : { kind, text, quote? }. */
function momentLine(mo, who) {
  const dd = mo.darts ? mo.darts.map(oneDart).join(' · ') : '';
  switch (mo.kind) {
    case 'moto': return { kind: 'moto', text: `${mo.name}, ${plural(mo.value, 'point', 'points')} (${(mo.values || []).join(' · ')})`, quote: mo.quote };
    case 'uns': return { kind: 'uns', text: `${mo.name}, ${dd} = ${plural(mo.value, 'point', 'points')}`, quote: mo.quote };
    case 'serie': return { kind: 'serie', text: `${mo.name}, ${mo.value} volées de suite sous 20` };
    case 'bust': return { kind: 'bust', text: `${mo.name}, ${mo.total} sur un reste de ${mo.remaining}`, quote: mo.quote };
    case 'zero': return { kind: 'zero', text: `${mo.name}, volée à zéro` };
    case 'low': return { kind: 'low', text: `${mo.name}, ${plural(mo.value, 'point', 'points')} (${dd})` };
    case 'ton': return { kind: 'ton', text: `${mo.name} marque ${mo.value} (${dd})` };
    case 'volee': return { kind: 'volee', text: `${mo.name}, ${mo.value} marques en une volée : ${mo.darts.filter(d => d !== '0').map(oneDart).join(' · ')}` };
    case 'defi': return { kind: 'defi', text: `${mo.name} réussit « ${mo.short} »` };
    case 'verres': return { kind: 'verres', text: Object.entries(mo.byPlayer).map(([id, u]) => `${who(id).name} ${PLUS(u)}`).join(', ') };
    default: return { kind: mo.kind, text: mo.name || '' };
  }
}
/** Regroupe les moments d'une même sorte (niveau 1) : une ligne par sorte et par partie, « Guillaume ×4, Tsia ». */
function groupLines(game, who) {
  const by = new Map();
  for (const mo of game.moments) { if (!by.has(mo.kind)) by.set(mo.kind, []); by.get(mo.kind).push(mo); }
  return [...by].sort((a, b) => KIND_ORDER.indexOf(a[0]) - KIND_ORDER.indexOf(b[0])).map(([kind, list]) => {
    if (kind === 'verres') return momentLine(list[0], who);
    if (list.length === 1) return momentLine(list[0], who);
    const cnt = new Map();
    for (const mo of list) cnt.set(mo.name, (cnt.get(mo.name) || 0) + 1);
    return { kind, text: `${list.length} : ${[...cnt].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ')}` };
  });
}
const KIND_COUNT = { moto: ['moto', 'motos'], uns: ['roi des uns', 'rois des uns'], serie: ['série', 'séries'], bust: ['bust', 'busts'], zero: ['zéro', 'zéros'], low: ['sous 20', 'sous 20'], ton: ['100+', '100+'], volee: ['volée', 'volées'], defi: ['défi', 'défis'] };
const summaryLine = game => {
  const cnt = {};
  for (const mo of game.moments) cnt[mo.kind] = (cnt[mo.kind] || 0) + 1;
  const t = KIND_ORDER.filter(k => cnt[k] && k !== 'verres').map(k => `${cnt[k]} ${KIND_COUNT[k][cnt[k] > 1 ? 1 : 0]}`).join(' · ');
  return t ? [{ kind: 'sum', text: t }] : [];
};
const gameTitle = g => `P${g.n} · ${g.label}${g.detail ? ` ${g.detail}` : ''}`;
const gameWho = (g, who) => {
  if (g.abandoned) return '· abandonnée';
  const names = (g.winners || []).map(id => who(id).name);
  if (!names.length) return '';
  if (g.kind === 'x01' && g.players.length === 2 && names.length === 1) return `· ${names[0]} bat ${who(g.players.find(id => id !== g.winners[0])).name}`;
  return `· ${names.join(' et ')} ${names.length > 1 ? 'gagnent' : 'gagne'}, ${plural(g.players.length, 'joueur', 'joueurs')}`;
};

/** Étiquette d'un genre de moment : carré plein rouge / encre, ou cadre. Renvoie la largeur. */
function tag(x, kind, X, Y, w, h) {
  const [t, st] = TAGS[kind] || [String(kind).toUpperCase(), 'line'];
  if (st === 'red') rect(x, X, Y, w, h, RED); else if (st === 'ink') rect(x, X, Y, w, h, INK); else frame(x, X, Y, w, h, INK);
  T(x, t, X + w / 2, Y + h / 2 + 3, { px: 7, w: 700, color: st === 'line' ? INK : ON_RED, ls: 0.6, align: 'center', max: w - 4 });
}

function frise(x, W, games, who, level, y0, show) {
  const LH_ = 15.5, GH = 22, TIMEW = 36, LINE = TIMEW + 12, TX = LINE + 16, TAGW = 76;
  let y = y0;
  const rowsOf = g => (level === 0 ? g.moments.map(mo => momentLine(mo, who)) : level === 1 ? groupLines(g, who) : summaryLine(g));
  const plan = games.map(g => ({ g, rows: rowsOf(g) }));
  const need = plan.reduce((n, p) => n + GH + p.rows.length * LH_ + 4, 0);
  if (!show) return need;
  vline(x, LINE + 2.5, y0, y0 + need - 4, INK, 2);
  for (const { g, rows } of plan) {
    T(x, hhmm(g.at), 0, y + 12, { px: 8.5, color: MUT });
    rect(x, LINE - 2, y + 4, 9, 9, INK);
    const tw = T(x, gameTitle(g), TX, y + 12, { px: 10, w: 700 });
    T(x, gameWho(g, who), TX + tw + 6, y + 12, { px: 8, color: MUT, max: W - TX - tw - 10 });
    y += GH;
    for (const r of rows) {
      if (r.kind !== 'sum') tag(x, r.kind, TX, y, TAGW, LH_ - 3);
      const X = r.kind === 'sum' ? TX : TX + TAGW + 8;
      const w1 = T(x, r.text, X, y + 9.5, { px: 8.5, max: W - X });
      if (r.quote && W - X - w1 > 120) T(x, `« ${r.quote} »`, X + w1 + 6, y + 9.5, { px: 7.5, color: MUT, max: W - X - w1 - 8 });
      y += LH_;
    }
    y += 4;
  }
  return need;
}


/** Lignes d'un texte coupé à la largeur `w` (mots entiers), au plus `max` lignes (la dernière coupée avec « … »). */
function wrap(x, text, w, px, max) {
  x.font = `400 ${px}px ${FONT}`;
  const words = String(text).split(' '), lines = [];
  let cur = '';
  for (const word of words) {
    const t = cur ? `${cur} ${word}` : word;
    if (cur && x.measureText(t).width > w) { lines.push(cur); cur = word; } else cur = t;
  }
  if (cur) lines.push(cur);
  if (lines.length > max) { const rest = lines.slice(max - 1).join(' '); lines.length = max - 1; lines.push(rest); }
  return lines;
}

/** 0.36.0 : le palmarès des loosers (bandeau du grand looser, une carte avec visuel par catégorie). */
function loosersBlock(x, lo, who, pTop, gh, bh) {
  const total = lo ? lo.total : 0;
  h2n(x, 'PALMARÈS DES LOOSERS', `· ${plural(total, 'moquerie', 'moqueries')} en tout`, MX, pTop);
  const W = LW - 2 * MX;
  let y = pTop + 10;
  if (lo && lo.grand) {
    const g = lo.grand;
    rect(x, MX, y, W, gh, RED);
    drawLoserArt(x, 'grand', MX + 12, y + 6, 58, gh - 12, ON_RED, FONT);
    T(x, 'LE GRAND LOOSER DE LA SOIRÉE', MX + 84, y + 13, { px: 7, w: 700, color: ON_RED, ls: 1 });
    T(x, g.names.join(', ').toUpperCase(), MX + 84, y + 28, { px: 14, w: 800, color: ON_RED, ls: 1.2, max: W - 84 - 60 });
    T(x, g.ids.length > 1 ? g.detail : `${plural(g.count, 'moquerie', 'moqueries')}${g.detail ? ` : ${g.detail}` : ''}`, MX + 84, y + 39, { px: 7.5, color: ON_RED, max: W - 84 - 60 });
    T(x, g.count, MX + W - 16, y + 31, { px: 26, w: 800, color: ON_RED, align: 'right' });
  } else {
    frame(x, MX, y, W, gh, RULE);
    T(x, 'PAS DE GRAND LOOSER : AUCUNE MOQUERIE CE SOIR', MX + 16, y + gh / 2 + 3, { px: 9, w: 700, color: MUT, ls: 0.8 });
  }
  y += gh + 6;
  const cw = (W - 8) / 2;
  const cards = lo ? lo.cards : [];
  cards.forEach((c, k) => {
    const X = MX + (k % 2) * (cw + 8), Y = y + Math.floor(k / 2) * (bh + 6), off = !c.count, col = off ? MUT : RED;
    frame(x, X, Y, cw, bh, off ? RULE : RED);
    drawLoserArt(x, c.kind, X + 6, Y + 8, 56, bh - 16, col, FONT);
    T(x, c.title, X + 70, Y + 12, { px: 7, w: 700, color: col, ls: 0.9 });
    T(x, c.who, X + 70, Y + 25, { px: 9.5, w: 700, max: cw - 70 - 40 });
    wrap(x, c.detail, cw - 70 - 40, 7.5, 2).forEach((ln, i) => T(x, ln, X + 70, Y + 36 + i * 9, { px: 7.5, color: MUT }));
    T(x, c.count, X + cw - 10, Y + 33, { px: 24, w: 800, color: col, align: 'right' });
  });
}

function pageMoments(x, m, who, ex) {
  header(x, m, 'LES MOMENTS', 'MOMENTS', 3);
  const games = ex.games;
  // Palmarès des loosers (en bas) : bandeau du grand looser, puis 3 rangées de 2 cartes
  const gh = 46, bh = 52, pTop = LH - 40 - (gh + 6 + 3 * bh + 2 * 6) - 22;
  const frTop = 106, avail = pTop - 14 - frTop;
  const W = LW - 2 * MX - 0;
  // Niveau de détail : le plus complet dont la hauteur tient (réduction jusqu'à 78 %), sinon une ligne par partie.
  let level = 0;
  for (; level < 2; level++) if (frise(x, W, games, who, level, 0, false) * 0.78 <= avail) break;
  const need = frise(x, W, games, who, level, 0, false);
  let shownGames = games, room = avail;
  if (need * 0.6 > avail) { // même une ligne par partie ne tient pas : on coupe la fin (et on garde une ligne pour le dire)
    room = avail - 16;
    const per = need / Math.max(1, games.length);
    shownGames = games.slice(0, Math.max(1, Math.floor(room / per / 0.6)));
  }
  const need2 = frise(x, W, shownGames, who, level, 0, false);
  const s = Math.min(1, room / need2);
  x.save();
  x.translate(MX, frTop); x.scale(s, s);
  frise(x, (LW - 2 * MX) / s, shownGames, who, level, 0, true);
  x.restore();
  if (shownGames.length < games.length) T(x, `… et ${games.length - shownGames.length} parties de plus (tableau de bord de l'appli)`, MX, frTop + need2 * s + 10, { px: 8, color: MUT });
  loosersBlock(x, ex.loosers, who, pTop, gh, bh);
  footer(x, m, 3);
}

// ------------------------------------------------------------------ feuille 4 : duels et cibles (le Cricket compte dans « qui bat qui »)
function pageDuels(x, m, who) {
  header(x, m, 'DUELS ET CIBLES', 'DUELS', 4);
  const ids = m.rows.map(r => r.id), n = ids.length;
  // Qui bat qui
  h2(x, 'QUI BAT QUI', MX, 112, 300);
  const cell = Math.min(42, 296 / (n + 1)), av = Math.min(26, cell - 8), mx0 = MX + cell, my0 = 122 + cell;
  ids.forEach((id, k) => {
    face(x, who(id), mx0 + k * cell + (cell - av) / 2, 122 + (cell - av) / 2, av);
    face(x, who(id), MX + (cell - av) / 2, my0 + k * cell + (cell - av) / 2, av);
  });
  ids.forEach((a, i) => ids.forEach((b, j) => {
    const X = mx0 + j * cell, Y = my0 + i * cell;
    if (a === b) {
      x.save(); x.beginPath(); x.rect(X, Y, cell, cell); x.clip();
      x.strokeStyle = RULE; x.lineWidth = 0.8;
      for (let d = -cell; d < cell; d += 6) { x.beginPath(); x.moveTo(X + d, Y + cell); x.lineTo(X + d + cell, Y); x.stroke(); }
      x.restore(); return;
    }
    const tog = m.together[a][b], v = m.versus[a][b];
    if (!tog) { T(x, '—', X + cell / 2, Y + cell / 2 + 4, { px: 10, color: MUT, align: 'center' }); return; }
    const k = v / tog;
    rect(x, X + 0.5, Y + 0.5, cell - 1, cell - 1, mix(INK, k, PAPER));
    T(x, v, X + cell / 2, Y + cell / 2 + cell * 0.12, { px: Math.min(13, cell * 0.34), w: 700, color: k > 0.5 ? PAPER : INK, align: 'center' });
  }));
  const capY = my0 + n * cell + 14;
  T(x, 'Case : parties où la ligne a fini', MX, capY, { px: 9, color: MUT });
  T(x, 'devant la colonne (jouées ensemble).', MX, capY + 12, { px: 9, color: MUT });
  // En chiffres
  const RX = MX + 336, RW = LW - MX - RX;
  h2(x, 'EN CHIFFRES', RX, 112, RW);
  const metrics = [
    ['MOYENNE', r => r.average, v => dec(v)],
    ['VOLÉES 100+', r => r.tons, v => String(v)],
    ['TAUX DE TRIPLES', r => r.tripleRate, v => pct(v)],
    [label('busts').toUpperCase(), r => r.busts, v => String(v)],
    ['VOLUME BU', r => r.tally.liters, v => (v ? litersText(v) : '0')], // 0.11.2 : verres et pintes à part, ici le volume
  ];
  const rh = Math.max(7, Math.min(11, (470 - metrics.length * 18) / (metrics.length * n)));
  let y = 128;
  for (const [label, get, fmt] of metrics) {
    T(x, label, RX, y + 8, { px: 9, color: MUT, ls: 0.9 });
    y += 13;
    const vals = m.rows.map(r => get(r) ?? 0), mxv = Math.max(...vals);
    m.rows.forEach((r, j) => {
      const p = who(r.id), Y = y + j * rh;
      rect(x, RX, Y + 1, rh - 2, rh - 2, p.color);
      T(x, p.name.toUpperCase(), RX + rh + 4, Y + rh - 2.5, { px: Math.min(9, rh - 1.5), max: 78 });
      const bx = RX + rh + 86, bw = RW - rh - 86 - 50;
      rect(x, bx, Y + 1.5, bw, rh - 3, F08);
      if (mxv > 0) rect(x, bx, Y + 1.5, bw * vals[j] / mxv, rh - 3, vals[j] === mxv ? INK : MUT);
      T(x, fmt(get(r)), LW - MX, Y + rh - 2.5, { px: Math.min(9, rh - 1.5), w: 700, align: 'right' });
    });
    y += n * rh + 6;
  }
  // Cibles
  const top = Math.max(capY + 30, y + 14);
  h2(x, 'OÙ CHACUN A LANCÉ', MX, top);
  const rows = Math.ceil(n / 3), colW = (LW - 2 * MX) / 3;
  const rowH = (LH - 40 - top - 14) / rows;
  const r = Math.min(100, (rowH - 42) / 2, colW / 2 - 8);
  m.rows.forEach((row, k) => {
    const cx = MX + (k % 3) * colW + colW / 2, Y = top + 14 + Math.floor(k / 3) * rowH;
    const sec = m.sectors[row.id] || {};
    board(x, sec, cx, Y + r, r, { nums: r >= 50 });
    const p = who(row.id);
    x.font = `700 11px ${FONT}`;
    const nw = Math.min(colW - 40, x.measureText(p.name.toUpperCase()).width);
    face(x, p, cx - (nw + 24) / 2, Y + 2 * r + 7, 18);
    T(x, p.name.toUpperCase(), cx - (nw + 24) / 2 + 24, Y + 2 * r + 21, { px: 11, w: 700, max: colW - 40 });
    const fav = SECT.filter(s => sec[s]).sort((a, b) => sec[b] - sec[a]).slice(0, 3);
    T(x, fav.length ? `SECTEURS FÉTICHES ${fav.join(' · ')}` : 'AUCUNE FLÉCHETTE', cx, Y + 2 * r + 35, { px: 8.5, color: MUT, align: 'center', max: colW - 6 });
  });
  footer(x, m, 4);
}

/**
 * Les 4 feuilles du rapport (canvas PAGE_W × PAGE_H) : [1 bilan, 2 par jeu, 3 les moments, 4 duels et cibles].
 * m = soireeModel(…) ; who(id) → { name, initials, color, img?, photo? } ; extra = { moments: soireeMoments(…) } (sans lui, la frise
 * ne montre que les parties) ; mk(w, h) → canvas.
 */
export function drawSoireeReport(m, who, mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, extra = {}) {
  const ex = extra.moments || soireeMoments([], m);
  const endAt = Math.max(m.end || m.start, ...(m.gameList || []).map(g => g.end), ...m.timeline.map(g => g.end));
  const mm = { ...m, endAt, oneDay: endAt - m.start <= 14 * 3600e3 };
  return [pageBilan, pageParJeu, pageMoments, pageDuels].map(fn => { const { c, x } = sheet(mk); fn(x, mm, who, ex); return c; });
}


/** Nom du fichier du rapport, sans extension (accepté par l'APK : Bridge.saveFile, strela-soiree-AAAAMMJJ-HHMM). */
export const reportFileBase = ms => { const d = new Date(ms); return `strela-soiree-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}`; };

/** Image du pictogramme d'un avatar (SVG en blanc cassé), à dessiner sur le canvas ; null si rien à charger. */
export function faceImage(svgOrPhoto, isPhoto) {
  if (!svgOrPhoto || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise(res => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = isPhoto ? svgOrPhoto : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgOrPhoto)}`;
  });
}
