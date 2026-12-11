// Strela — résumé de soirée à partager (lot 9, choix de Guillaume : variante A « affiche sombre » ; 0.35.0 : maquette export-2).
// Une image verticale 1080 × 1920 à envoyer dans la conversation des joueurs : bande rouge (date, parties, verres), le roi de la
// soirée, le classement tous jeux, quatre moments forts (engine/moments.js) et les verres. Couleurs du thème sombre de la DA
// (fond #0A0C0E, texte #CFD2D4, rouge #9E4A4A, texte rouge #C26A6A).
// On dessine dans une page logique de 540 × 960 agrandie deux fois. Données : soireeModel() (engine/soiree.js) ;
// `who(id)` → { name, color, initials, img?, photo? } comme pour le rapport (soireereport.js).
import { mix } from './theme.js';
import { litersText } from '../engine/alcohol.js';
import { soireeMoments } from '../engine/moments.js';

export const SUM_W = 1080, SUM_H = 1920;
const LW = 540, LH = 960, K = SUM_W / LW, MX = 24;
const BG = '#0A0C0E', FG = '#CFD2D4', RED = '#9E4A4A', ON_RED = '#F2F0EA', AV_INK = '#ECEDEE';
const DIM = mix(FG, 0.62, BG), RULE = mix(FG, 0.3, BG), STEP = mix(FG, 0.16, BG);
const FONT = '"Martian Mono", ui-monospace, monospace';
const DAYS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];
const MONTHS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
const RED_TEXT = '#C26A6A';
const pad2 = n => String(n).padStart(2, '0');
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function T(x, s, X, Y, { px = 11, w = 400, color = FG, align = 'left', ls = 0, max = 0 } = {}) {
  x.font = `${w} ${px}px ${FONT}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'alphabetic';
  if ('letterSpacing' in x) x.letterSpacing = `${ls}px`;
  let str = String(s);
  if (max > 0 && x.measureText(str).width > max) {
    while (str.length > 1 && x.measureText(`${str}…`).width > max) str = str.slice(0, -1);
    str += '…';
  }
  x.fillText(str, X, Y);
  const wd = x.measureText(str).width;
  if ('letterSpacing' in x) x.letterSpacing = '0px';
  return wd;
}
const rect = (x, X, Y, w, h, fill) => { x.fillStyle = fill; x.fillRect(X, Y, w, h); };
const frame = (x, X, Y, w, h, color = RULE) => { x.strokeStyle = color; x.lineWidth = 1; x.strokeRect(X + 0.5, Y + 0.5, w - 1, h - 1); };
function face(x, p, X, Y, s) {
  rect(x, X, Y, s, s, p.color);
  if (p.img && p.photo) x.drawImage(p.img, X, Y, s, s);
  else if (p.img) { const m = s * 0.16; x.drawImage(p.img, X + m, Y + m, s - 2 * m, s - 2 * m); }
  else T(x, p.initials, X + s / 2, Y + s * 0.64, { px: s * 0.38, w: 700, color: AV_INK, align: 'center' });
}

/**
 * Les quatre moments forts du résumé : [{ label, id, value, detail, red }]. Dans l'ordre : la plus grosse catégorie de moqueries
 * (moto, série, zéro ; sinon les volées sous 20), le roi des uns s'il y en a un, la meilleure volée, le roi du bust ; s'il en
 * manque, on complète (volées sous 20, roi des défis, le plus régulier, roi du Cricket). `ex` = soireeMoments(…).
 */
export function summaryMoments(m, ex) {
  const out = [];
  const add = t => { if (t && t.id !== undefined && t.id !== null && out.length < 4 && !out.some(o => o.label === t.label)) out.push(t); };
  const moments = (ex.games || []).flatMap(g => g.moments.map(mo => ({ ...mo, n: g.n })));
  const top = kind => {
    const p = ex.palmares[kind];
    if (!p) return null;
    const [id, n] = Object.entries(p.byPlayer).sort((a, b) => b[1] - a[1])[0];
    return { id, n, count: p.count };
  };
  const parts = kind => [...new Set(moments.filter(mo => mo.kind === kind).map(mo => mo.n))];
  const partText = kind => { const p = parts(kind); return `${p.length > 1 ? 'parties' : 'partie'} ${p.join(', ')}`; };
  // 1. La plus grosse catégorie (à égalité : moto, série, zéro).
  const pick = ['moto', 'serie', 'zero'].map(k => [k, ex.palmares[k] ? ex.palmares[k].count : 0]).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1])[0];
  const NAMES = { moto: 'MOTO DANS LE FOSSÉ', serie: 'SÉRIE NOIRE', zero: 'VOLÉE À ZÉRO', low: 'VOLÉES SOUS 20' };
  const big = kind => { const t = top(kind); if (!t) return null; return { label: `${NAMES[kind]}${ex.palmares[kind].count > 1 ? ` ×${ex.palmares[kind].count}` : ''}`, id: t.id, value: '', detail: partText(kind), red: true }; };
  if (pick) add(big(pick[0]));
  // 2. Le roi des uns
  const uns = top('uns');
  if (uns) {
    const f = moments.find(mo => mo.kind === 'uns' && mo.player === uns.id);
    add({ label: 'ROI DES UNS', id: uns.id, value: '', detail: f ? f.darts.map(d => d.replace(/^S/, '')).join(' · ') : '', red: true });
  }
  // 3. La meilleure volée (X01), sinon la meilleure volée de Cricket
  const best = m.trophies.find(t => t.key === 'best');
  if (best) add({ label: 'MEILLEURE VOLÉE', id: best.id, value: '', detail: best.value, red: false });
  else {
    const v = moments.filter(mo => mo.kind === 'volee').sort((a, b) => b.value - a.value)[0];
    if (v) add({ label: 'MEILLEURE VOLÉE', id: v.player, value: '', detail: `${v.value} marques`, red: false });
  }
  // 4. Le roi du bust
  const bu = m.trophies.find(t => t.key === 'busts');
  if (bu) add({ label: 'ROI DU BUST', id: bu.id, value: '', detail: `×${parseInt(bu.value, 10)}`, red: true });
  // Compléments
  add(big('low'));
  const df = m.trophies.find(t => t.key === 'defis');
  if (df) add({ label: 'ROI DES DÉFIS', id: df.id, value: '', detail: `×${parseInt(df.value, 10)}`, red: false });
  const rg = m.trophies.find(t => t.key === 'regular');
  if (rg) add({ label: 'LE PLUS RÉGULIER', id: rg.id, value: '', detail: rg.value, red: false });
  const ck = m.rows.filter(r => r.by.cricket && r.by.cricket.mpr).sort((a, b) => b.by.cricket.mpr - a.by.cricket.mpr)[0];
  if (ck) add({ label: 'ROI DU CRICKET', id: ck.id, value: '', detail: `${ck.by.cricket.mpr.toFixed(2).replace('.', ',')} marques / volée`, red: false });
  return out;
}

/** L'affiche (canvas SUM_W × SUM_H). extra = { moments: soireeMoments(…) } ; mk(w, h) → canvas. */
export function drawSoireeSummary(m, who, extra = {}, mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }) {
  const ex = extra.moments || soireeMoments([], m);
  const c = mk(SUM_W, SUM_H);
  const x = c.getContext('2d');
  rect(x, 0, 0, SUM_W, SUM_H, BG);
  x.scale(K, K);
  // Bande rouge : STRELA, la date, parties et verres.
  rect(x, 0, 0, LW, 100, RED);
  const d = new Date(m.start);
  T(x, 'STRELA', MX, 50, { px: 28, w: 800, color: ON_RED, ls: 6 });
  T(x, `SOIRÉE DU ${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} · ${plural(m.games, 'PARTIE', 'PARTIES')}${m.drinks ? ` · ${plural(m.drinks, 'VERRE', 'VERRES')}` : ''}`,
    MX, 78, { px: 10, color: ON_RED, ls: 1, max: LW - 2 * MX });
  // Le roi de la soirée
  const king = m.rows[0];
  let y = 100;
  rect(x, 0, y, LW, 118, mix(FG, 0.05, BG));
  if (king) {
    const p = who(king.id);
    face(x, p, MX, y + 22, 74);
    T(x, 'ROI DE LA SOIRÉE', MX + 94, y + 40, { px: 10, color: DIM, ls: 2 });
    T(x, p.name.toUpperCase(), MX + 94, y + 78, { px: 30, w: 800, ls: 2, max: LW - MX - 94 - MX });
    T(x, `${plural(king.won, 'VICTOIRE', 'VICTOIRES')} SUR ${king.played}`, MX + 94, y + 100, { px: 10.5, color: DIM, ls: 1.5 });
  }
  y += 118;
  // Moments (en bas) : on réserve leur place, le classement prend le reste.
  const moments = summaryMoments(m, ex);
  const mrows = Math.ceil(moments.length / 2), mh = 74, momentsH = moments.length ? 26 + mrows * (mh + 8) : 0;
  const drinkers = m.drinkRows.filter(r => r.units > 0);
  const drinksH = 66;
  const rankTop = y + 26, rankBottom = LH - 40 - drinksH - momentsH - 18;
  T(x, 'CLASSEMENT · TOUS LES JEUX', MX, y + 26, { px: 10, color: DIM, ls: 2 });
  rect(x, MX + 250, y + 22, LW - 2 * MX - 250, 1, RULE);
  const rh = Math.max(22, Math.min(40, (rankBottom - rankTop - 6) / Math.max(1, m.rows.length)));
  const nShow = Math.max(1, Math.floor((rankBottom - rankTop - 6) / rh));
  m.rows.slice(0, nShow).forEach((r, i) => {
    const Y = rankTop + 8 + i * rh, p = who(r.id), s = Math.min(24, rh - 8);
    T(x, i + 1, MX + 2, Y + rh / 2 + 4, { px: 12, w: 700, color: i ? DIM : FG });
    face(x, p, MX + 28, Y + (rh - s) / 2, s);
    T(x, p.name.toUpperCase(), MX + 28 + s + 10, Y + rh / 2 + 5, { px: 13, w: 700, ls: 1, max: 250 });
    const R = LW - MX;
    const w1 = T(x, ` / ${r.played}`, R, Y + rh / 2 + 4, { px: 10.5, color: DIM, align: 'right' });
    T(x, r.won, R - w1 - 2, Y + rh / 2 + 5, { px: 15, w: 800, align: 'right' });
    rect(x, MX, Y + rh - 1, LW - 2 * MX, 1, STEP);
  });
  if (nShow < m.rows.length) T(x, `+ ${m.rows.length - nShow} autres joueurs`, MX + 28, rankBottom + 8, { px: 9.5, color: DIM });
  // Moments de la soirée
  y = LH - 40 - drinksH - momentsH;
  if (moments.length) {
    T(x, 'MOMENTS DE LA SOIRÉE', MX, y + 14, { px: 10, color: DIM, ls: 2 });
    rect(x, MX + 210, y + 10, LW - 2 * MX - 210, 1, RULE);
    const tw = (LW - 2 * MX - 10) / 2;
    moments.forEach((t, i) => {
      const X = MX + (i % 2) * (tw + 10), Y = y + 26 + Math.floor(i / 2) * (mh + 8), p = who(t.id), col = t.red ? RED_TEXT : FG;
      frame(x, X, Y, tw, mh, t.red ? RED : RULE);
      T(x, t.label, X + 12, Y + 19, { px: 8.5, w: 700, color: col, ls: 1, max: tw - 20 });
      T(x, p.name, X + 12, Y + 42, { px: 14, w: 800, max: tw - 22 });
      if (t.detail) T(x, t.detail, X + 12, Y + 62, { px: 11, color: t.red ? FG : DIM, max: tw - 22 });
    });
  }
  // Verres
  y = LH - 40 - drinksH;
  T(x, 'VERRES', MX, y + 14, { px: 10, color: DIM, ls: 2 });
  rect(x, MX + 70, y + 10, LW - 2 * MX - 70, 1, RULE);
  if (drinkers.length) {
    T(x, drinkers.map(r => `${who(r.id).name} ${r.units}`).join(' · '), MX, y + 42, { px: 11.5, w: 700, max: LW - 2 * MX - 80 });
    T(x, litersText(m.liters).toUpperCase(), LW - MX, y + 42, { px: 15, w: 800, align: 'right' });
  } else T(x, 'RIEN BU CE SOIR', MX, y + 42, { px: 12, color: DIM, ls: 1 });
  const kinds = [['x01', 'X01'], ['cricket', 'CRICKET'], ['killer', 'KILLER'], ['cible', 'EXERCICES']].filter(([k]) => m.counts[k]).map(([k, n]) => `${n} ×${m.counts[k]}`).join(' · ');
  const hm = ms => `${pad2(new Date(ms).getHours())}:${pad2(new Date(ms).getMinutes())}`;
  const endAt = Math.max(m.end || m.start, ...(m.gameList || []).map(g => g.end));
  rect(x, MX, LH - 34, LW - 2 * MX, 1, STEP);
  T(x, kinds, MX, LH - 16, { px: 9, color: DIM, ls: 1, max: LW - 2 * MX - 110 });
  T(x, `${hm(m.start)} – ${hm(endAt)}`, LW - MX, LH - 16, { px: 9, color: DIM, ls: 1, align: 'right' });
  return c;
}

/** Nom du fichier (accepté par l'APK : Bridge.saveFile, strela-resume-AAAAMMJJ-HHMM.png). */
export const summaryFileName = ms => { const d = new Date(ms); return `strela-resume-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}.png`; };
