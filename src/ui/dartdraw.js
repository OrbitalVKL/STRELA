// Strela — dessin d'une fléchette à l'échelle (armurerie v2, docs/armurerie-v2.md) : pointe, fût, tige, empennage, cotes,
// centrage ; tuiles des choix (formes, grips, empennages, pointes, surfaces) ; règle graduée. Sans état, sans DOM :
// des chaînes SVG. Couleurs : jetons CSS seulement (--dart-<clé> pour les pièces, --fg / --bg / --dim / --faint).
// Base : le dessin paramétrique de la maquette validée le 09/12 (source-maquettes/dart.js), adapté aux champs de
// engine/dartsets.js. Accepte un jeu v2 (`parts`), un ancien jeu à champs plats ou un jeu reçu d'un ami (traduit par
// dartSetRecord). Les positions viennent de assembled().
import { assembled, dartSetRecord, displayLength, fmtMm, FLIGHT_SHAPES, SHAFT_SIZES, DART_COLOR_NAMES, OVERLAP_MM } from '../engine/dartsets.js';

/** Rayon relatif (0 à 1 du diamètre maximum) du fût selon la forme, t = 0 (pointe) à 1 (tige). */
const BARREL_PROFILES = {
  droit: t => (t < 0.04 ? 0.72 + 7 * t : t > 0.96 ? 0.72 + 7 * (1 - t) : 1),
  torpedo: t => (t < 0.3 ? 0.62 + 0.38 * Math.sin(t / 0.3 * Math.PI / 2) : 1 - 0.45 * ((t - 0.3) / 0.7) ** 1.3),
  bombe: t => 0.6 + 0.4 * Math.sin(Math.PI * t),
  goutte: t => (t < 0.22 ? 0.55 + 0.45 * Math.sin(t / 0.22 * Math.PI / 2) : 1 - 0.5 * ((t - 0.22) / 0.78) ** 0.8),
  conique: t => (t < 0.05 ? 0.8 + 4 * t : 1 - 0.38 * (t - 0.05) / 0.95),
  scallop: t => (t < 0.04 ? 0.75 + 6 * t : t > 0.96 ? 0.75 + 6 * (1 - t) : t > 0.3 && t < 0.7 ? 1 - 0.2 * Math.sin(Math.PI * (t - 0.3) / 0.4) : 1),
};
/** Position du triangle de centrage le long du fût (0 = pointe, 1 = tige). */
const BALANCE_AT = { avant: 0.3, milieu: 0.5, arriere: 0.7 };
/** Contour du haut de chaque empennage (fractions de L et de H, de l'avant à l'arrière). */
const FLIGHT_PTS = {
  standard: [[0, 0.07], [0.42, 1], [1, 1]],
  no6: [[0, 0.07], [0.5, 0.86], [1, 1], [0.93, 0]],
  slim: [[0, 0.07], [0.42, 1], [1, 1]],
  kite: [[0, 0.07], [0.55, 1], [1, 0.34]],
  pear: [[0, 0.07], [0.2, 0.5], [0.45, 0.85], [0.7, 1], [0.88, 0.92], [1, 0.55]],
  petit: [[0, 0.07], [0.42, 1], [1, 1]],
  fantail: [[0, 0.07], [0.32, 0.5], [1, 1], [0.88, 0]],
  losange: [[0, 0.07], [0.6, 1], [1, 0.07]],
};
const SHAFT_DIA = 5.2; // mm : pas dans le format (le dessin prend une valeur courante)
const MINI_DEFAULT = 110;
let uid = 0;
const nid = p => `${p}${++uid}`;
const pt = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/**
 * Jeu v2 lisible par le dessin : toujours nettoyé par dartSetRecord (traduit un ancien jeu, retire tout champ inconnu ou hors
 * bornes), même s'il a déjà des `parts` : un jeu d'ami reçu du réseau ne doit jamais mettre du texte brut dans le SVG.
 * Un jeu sans identifiant reçoit un identifiant de service.
 */
function recOf(set) {
  const s = set && typeof set === 'object' ? set : {};
  const v2 = s.parts && typeof s.parts === 'object' && !Array.isArray(s.parts);
  return dartSetRecord({ ...s, ...(v2 ? { v: 2 } : {}), id: typeof s.id === 'string' && s.id ? s.id : '_', name: typeof s.name === 'string' && s.name.trim() ? s.name : '_' }) || { parts: {} };
}

/** Valeurs résolues (avec valeurs types) pour le dessin. */
function resolve(set) {
  const rec = recOf(set);
  const p = rec.parts || {};
  const a = assembled(rec);
  const sh = p.shaft || {};
  const mono = sh.system === 'monobloc';
  const point = { type: 'acier', mount: 'fixe', profile: 'effilee', grip: 'aucune', texture: 'lisse', ...(p.point || {}) };
  const barrel = { shape: 'droit', balance: 'milieu', dia: 7, ...(p.barrel || {}) };
  const flight = { shape: 'standard', ...(p.flight || {}) };
  if (!FLIGHT_SHAPES[flight.shape]) flight.shape = 'standard';
  return { rec, a, mono, point: { ...point, len: a.lengths.point.len, dia: point.dia || 2.4 }, barrel: { ...barrel, len: a.lengths.barrel.len }, shaft: { ...sh, len: a.lengths.shaft.len }, flight };
}

/** Taille du dessin : { s, W, H, X (mm → px), cy, ... }. opts : { s, mini, span (mm à réserver, pour aligner plusieurs jeux), dims, balance }. */
export function dartLayout(set, opts = {}) {
  const r = resolve(set);
  const total = r.a.total;
  const span = Math.max(opts.span || 0, total);
  let s = opts.s || 2.4;
  const miniW = opts.mini ? (opts.mini === true ? MINI_DEFAULT : opts.mini) : 0;
  if (miniW) s = (miniW - 12) / span;
  const H = FLIGHT_SHAPES[r.flight.shape].H;
  const dims = !!opts.dims && !miniW;
  const pad = dims ? 44 : 6;
  const top = dims ? 34 : 4;
  const W = Math.ceil(span * s + 12);
  const cy = top + H * s;
  const R = r.barrel.dia / 2 * s;
  const Hh = Math.ceil(Math.max(2 * H * s + top + pad, opts.balance ? cy + R + 20 : 0));
  return { r, s, W, H: Hh, top, cy, R, dims, miniW, X: mm => 6 + mm * s };
}

/**
 * SVG de la fléchette, pointe à gauche. opts : { links ({ point, barrel, shaft, flight } : adresses des zones cliquables), s (px par mm), mini (largeur en px, ou true), span (mm), focus ('point' |
 * 'barrel' | 'shaft' | 'flight' | 'mono' : les autres pièces s'estompent), dims (cote de la longueur montée), balance
 * (triangle du centrage), outline (au trait, pour superposer) }.
 */
export function dartSvg(set, opts = {}) {
  const lay = dartLayout(set, opts);
  const { r, s, W, H, cy, R, X, top, dims } = lay;
  const { a, mono } = r;
  const x = a.x;
  const g = [];
  const fade = part => (opts.focus && opts.focus !== part && !(opts.focus === 'mono' && (part === 'shaft' || part === 'flight')) ? ' opacity=".28"' : '');
  const col = (c, fb) => (opts.outline ? 'none' : c ? `var(--dart-${c})` : fb);
  const ol = !!opts.outline;
  // une pièce noire sur le fond sombre disparaît : son contour passe à pleine opacité (lisible dans les deux thèmes)
  const so = (c, base) => (ol || c === 'noir' ? 1 : base);
  // empennage (derrière, dessiné en premier) ; monobloc : à la couleur de la tige
  const fl = FLIGHT_SHAPES[r.flight.shape];
  const pts = FLIGHT_PTS[r.flight.shape];
  const hi = pts.map(([u, v]) => [X(x.flight + u * fl.L), cy - v * fl.H * s]);
  const lo = pts.slice().reverse().map(([u, v]) => [X(x.flight + u * fl.L), cy + v * fl.H * s]);
  const flightColor = mono ? r.shaft.color : r.flight.color;
  g.push(`<g${fade('flight')}><path d="M${[...hi, ...lo].map(p => pt(p[0], p[1])).join('L')}Z" fill="${col(flightColor, 'var(--dim)')}" stroke="var(--fg)" stroke-width="${ol || flightColor === 'noir' ? 1.2 : 0.8}" stroke-opacity="${so(flightColor, 0.55)}"/>`
    + `<path d="M${X(x.flight).toFixed(1)} ${cy}H${X(x.flight + fl.L).toFixed(1)}" stroke="var(--fg)" stroke-opacity=".5" stroke-width=".8"/></g>`);
  // tige : bague (séparés) ou raccord moulé (monobloc) ; rotative : bague d'argent à l'emboîtement
  const sr = SHAFT_DIA / 2 * s;
  const shaftFill = col(r.shaft.color, 'var(--faint)');
  const ring = mono ? `<path d="M${X(x.shaft).toFixed(1)} ${(cy - sr).toFixed(1)}L${X(x.shaft + 4).toFixed(1)} ${(cy - sr - 0.5 * s).toFixed(1)}V${(cy + sr + 0.5 * s).toFixed(1)}L${X(x.shaft).toFixed(1)} ${(cy + sr).toFixed(1)}Z" fill="${shaftFill}"/>`
    : `<rect x="${X(x.shaft + 1).toFixed(1)}" y="${(cy - sr - 0.6 * s).toFixed(1)}" width="${(2.2 * s).toFixed(1)}" height="${(2 * sr + 1.2 * s).toFixed(1)}" fill="${col(r.shaft.ring || r.shaft.color, 'var(--dim)')}" stroke="${ol ? 'var(--fg)' : 'none'}"/>`;
  const rot = r.shaft.type === 'rotative'
    ? `<rect x="${X(x.shaft + r.shaft.len - OVERLAP_MM - 3.2).toFixed(1)}" y="${(cy - sr - 0.4 * s).toFixed(1)}" width="${(2.4 * s).toFixed(1)}" height="${(2 * sr + 0.8 * s).toFixed(1)}" fill="${col('argent', 'var(--dim)')}" stroke="${ol ? 'var(--fg)' : 'none'}"/>` : '';
  g.push(`<g${fade('shaft')}><rect x="${X(x.shaft).toFixed(1)}" y="${(cy - sr).toFixed(1)}" width="${(r.shaft.len * s).toFixed(1)}" height="${(2 * sr).toFixed(1)}" fill="${shaftFill}" stroke="var(--fg)" stroke-width="${ol || r.shaft.color === 'noir' ? 1 : 0.6}" stroke-opacity="${so(r.shaft.color, 0.4)}"/>${ring}${rot}</g>`);
  // fût : profil, grip par zone, reflet
  const prof = BARREL_PROFILES[r.barrel.shape] || BARREL_PROFILES.droit;
  const up = []; const dn = [];
  for (let i = 0; i <= 80; i++) { const t = i / 80; const px = X(x.barrel + t * r.barrel.len); const rr = prof(t) * R; up.push([px, cy - rr]); dn.unshift([px, cy + rr]); }
  const bPath = `M${[...up, ...dn].map(p => pt(p[0], p[1])).join('L')}Z`;
  const clip = nid('cb');
  const gl = [];
  const gs = ol || r.barrel.color === 'noir' ? 'var(--fg)' : 'var(--bg)';
  const gop = r.barrel.gripLevel ? 0.3 + 0.1 * r.barrel.gripLevel : 0.55;
  const zb = { avant: [0.06, 0.36], milieu: [0.36, 0.66], arriere: [0.66, 0.94] };
  for (const [z, [za, ze]] of Object.entries(zb)) {
    const k = (r.barrel.grip && r.barrel.grip[z]) || 'lisse';
    const g0 = x.barrel + r.barrel.len * za; const g1 = x.barrel + r.barrel.len * ze;
    const step = { anneaux: 3.2, fraise: 2.4, molete: 1.6, nano: 0.6, pixel: 1.3, percages: 2.6, ailettes: 4 }[k];
    if (!step) continue;
    for (let mm = g0 + 0.4; mm < g1 - 0.3; mm += step) {
      const px = X(mm).toFixed(1);
      if (k === 'anneaux') gl.push(`<rect x="${px}" y="${(cy - R - 2).toFixed(1)}" width="${(1.3 * s).toFixed(1)}" height="${(2 * R + 4).toFixed(1)}" fill="${gs}" opacity="${gop}"/>`);
      else if (k === 'molete') gl.push(`<path d="M${px} ${(cy - R).toFixed(1)}l${(2 * R).toFixed(1)} ${(2 * R).toFixed(1)}M${px} ${(cy + R).toFixed(1)}l${(2 * R).toFixed(1)} ${(-2 * R).toFixed(1)}" stroke="${gs}" stroke-width=".7" opacity="${gop}"/>`);
      else if (k === 'fraise') gl.push(`<path d="M${px} ${(cy - R).toFixed(1)}l${(1.2 * s).toFixed(1)} ${R.toFixed(1)}l${(-1.2 * s).toFixed(1)} ${R.toFixed(1)}" fill="none" stroke="${gs}" stroke-width="1" opacity="${gop + 0.05}"/>`);
      else if (k === 'ailettes') gl.push(`<path d="M${px} ${(cy - R - 1).toFixed(1)}l${(2.6 * s).toFixed(1)} 0l${(-2.6 * s).toFixed(1)} ${(R * 0.5).toFixed(1)}ZM${px} ${(cy + R + 1).toFixed(1)}l${(2.6 * s).toFixed(1)} 0l${(-2.6 * s).toFixed(1)} ${(-R * 0.5).toFixed(1)}Z" fill="${gs}" opacity=".7"/>`);
      else if (k === 'pixel') for (let y = -R + 2; y < R - 1; y += step * s) gl.push(`<rect x="${px}" y="${(cy + y).toFixed(1)}" width="${(0.6 * s).toFixed(1)}" height="${(0.6 * s).toFixed(1)}" fill="${gs}" opacity="${gop + 0.05}"/>`);
      else if (k === 'percages') for (let y = -R * 0.5; y <= R * 0.5; y += R * 0.5) gl.push(`<circle cx="${X(mm + 0.6).toFixed(1)}" cy="${(cy + y).toFixed(1)}" r="${(0.45 * s).toFixed(1)}" fill="${gs}" opacity=".7"/>`);
      else gl.push(`<path d="M${px} ${(cy - R).toFixed(1)}V${(cy + R).toFixed(1)}" stroke="${gs}" stroke-width=".5" opacity="${gop + 0.05}"/>`);
    }
  }
  g.push(`<g${fade('barrel')}><clipPath id="${clip}"><path d="${bPath}"/></clipPath><path d="${bPath}" fill="${col(r.barrel.color, 'var(--fg)')}" stroke="var(--fg)" stroke-width="${ol || r.barrel.color === 'noir' ? 1.2 : 0.6}" stroke-opacity="${so(r.barrel.color, 0.4)}"/>`
    + `<g clip-path="url(#${clip})">${gl.join('')}${ol ? '' : `<rect x="${X(x.barrel).toFixed(1)}" y="${(cy - R).toFixed(1)}" width="${(r.barrel.len * s).toFixed(1)}" height="${(R * 0.5).toFixed(1)}" fill="var(--av-ink)" opacity=".16"/>`}</g></g>`);
  // pointe : effilée (cône sur toute la longueur) ou droite (cylindre puis cône court), souple (plastique) ; surface côté doigts / cible
  const P = r.point; const pr = P.dia / 2 * s; const pl = P.len;
  const tip = P.type === 'souple'
    ? `M${X(1.5).toFixed(1)} ${(cy - pr).toFixed(1)}H${X(pl).toFixed(1)}V${(cy + pr).toFixed(1)}H${X(1.5).toFixed(1)}Q${X(0).toFixed(1)} ${cy.toFixed(1)} ${X(1.5).toFixed(1)} ${(cy - pr).toFixed(1)}Z`
    : P.profile === 'droite'
      ? `M${X(0).toFixed(1)} ${cy.toFixed(1)}L${X(pl * 0.16).toFixed(1)} ${(cy - pr * 0.85).toFixed(1)}H${X(pl).toFixed(1)}V${(cy + pr).toFixed(1)}H${X(pl * 0.16).toFixed(1)}Z`
      : `M${X(0).toFixed(1)} ${cy.toFixed(1)}L${X(pl * 0.55).toFixed(1)} ${(cy - pr * 0.85).toFixed(1)}L${X(pl).toFixed(1)} ${(cy - pr).toFixed(1)}V${(cy + pr).toFixed(1)}L${X(pl * 0.55).toFixed(1)} ${(cy + pr * 0.85).toFixed(1)}Z`;
  const tz = { aucune: [], doigts: [[0.58, 0.95]], cible: [[0.18, 0.5]], deux: [[0.18, 0.45], [0.62, 0.95]] }[P.grip] || [];
  let tex = '';
  if (P.texture !== 'lisse' && !ol) {
    for (const [za, ze] of tz) {
      if (P.texture === 'revetue') { tex += `<rect x="${X(pl * za).toFixed(1)}" y="${(cy - pr).toFixed(1)}" width="${(pl * (ze - za) * s).toFixed(1)}" height="${(2 * pr).toFixed(1)}" fill="var(--bg)" opacity=".35"/>`; continue; }
      const n = P.texture === 'nano' ? 14 : 7;
      for (let i = 0; i < n; i++) {
        const px = X(pl * (za + (ze - za) * i / (n - 1))).toFixed(1);
        if (P.texture === 'diamant') tex += `<path d="M${px} ${(cy - pr * 0.45).toFixed(1)}l${(pr * 0.45).toFixed(1)} ${(pr * 0.45).toFixed(1)}l${(-pr * 0.45).toFixed(1)} ${(pr * 0.45).toFixed(1)}l${(-pr * 0.45).toFixed(1)} ${(-pr * 0.45).toFixed(1)}z" fill="var(--bg)" opacity=".75"/>`;
        else tex += `<path d="M${px} ${(cy - pr).toFixed(1)}V${(cy + pr).toFixed(1)}" stroke="var(--bg)" stroke-width="${P.texture === 'nano' ? 0.4 : 0.6}" opacity=".75"/>`;
      }
    }
  }
  const sep = P.mount === 'interchangeable' ? `<path d="M${X(pl - 1.5).toFixed(1)} ${(cy - pr - 1).toFixed(1)}V${(cy + pr + 1).toFixed(1)}" stroke="var(--fg)" stroke-width="1"/>` : '';
  g.push(`<g${fade('point')}><path d="${tip}" fill="${col(P.color, 'var(--dim)')}" stroke="${ol || P.color === 'noir' ? 'var(--fg)' : 'none'}"/>${tex}${sep}</g>`);
  // cote de la longueur montée
  if (dims) {
    const yb = cy + FLIGHT_SHAPES[r.flight.shape].H * s + 16;
    const dl = displayLength(r.rec); // la même longueur que « Mesures » : mesurée si elle existe, sinon montée
    const ticks = mono ? [0, x.barrel, x.shaft, r.a.total] : [0, x.barrel, x.shaft, x.flight + OVERLAP_MM, r.a.total];
    g.push(`<g stroke="var(--dim)" stroke-width=".8">${ticks.map(t => `<path d="M${X(t).toFixed(1)} ${top - 8}V${(yb + 6).toFixed(1)}" stroke-dasharray="${t === 0 || t === r.a.total ? '0' : '2 3'}" opacity="${t === 0 || t === r.a.total ? 0.9 : 0.6}"/>`).join('')}`
      + `<path d="M${X(0).toFixed(1)} ${yb.toFixed(1)}H${X(r.a.total).toFixed(1)}"/><path d="M${X(0).toFixed(1)} ${yb.toFixed(1)}l6 -3v6zM${X(r.a.total).toFixed(1)} ${yb.toFixed(1)}l-6 -3v6z" fill="var(--dim)"/></g>`
      + `<text x="${X(r.a.total / 2).toFixed(1)}" y="${(yb + 18).toFixed(1)}" text-anchor="middle" class="svgt b">${dl.estimated ? '≈ ' : ''}${fmtMm(dl.mm)} MM</text>`);
  }
  if (opts.balance) {
    const bx = X(x.barrel + r.barrel.len * (BALANCE_AT[r.barrel.balance] || 0.5));
    const by = cy + R + 6;
    g.push(`<path d="M${bx.toFixed(1)} ${by.toFixed(1)}l-6 10h12z" fill="var(--fg)"/>`);
  }
  // zones cliquables (fiche d'un jeu) : une par pièce, au moins 48 px de haut (hors mise à l'échelle de l'écran)
  if (opts.links && !lay.miniW) {
    const zone = (key, x0, x1, hh, label) => (opts.links[key]
      ? `<a href="${opts.links[key]}" class="dshit" aria-label="${label}"><rect x="${X(x0).toFixed(1)}" y="${(cy - hh).toFixed(1)}" width="${((x1 - x0) * s).toFixed(1)}" height="${(2 * hh).toFixed(1)}" fill="transparent"/></a>` : '');
    const fh = Math.max(26, FLIGHT_SHAPES[r.flight.shape].H * s);
    g.push(zone('point', 0, x.barrel, 26, 'Modifier la pointe'), zone('barrel', x.barrel, x.shaft, 26, 'Modifier le fût'));
    if (mono) g.push(zone('shaft', x.shaft, a.total, fh, 'Modifier la tige et l\'empennage'));
    else g.push(zone('shaft', x.shaft, x.flight + 6, 26, 'Modifier la tige'), zone('flight', x.flight + 6, a.total, fh, 'Modifier l\'empennage'));
  }
  const size = lay.miniW ? ` width="${lay.miniW}" height="${Math.round(H * lay.miniW / W)}"` : ` width="${W}" height="${H}"`;
  return `<svg class="dartv${lay.miniW ? ' mini' : ''}" viewBox="0 0 ${W} ${H}"${size}${opts.links ? '' : ' aria-hidden="true"'}>${g.join('')}</svg>`;
}

/** Règle graduée en mm (un trait tous les 10 mm, un chiffre tous les 50) ; même largeur que dartSvg avec span = maxmm. */
export function ruler(maxmm, s) {
  const t = [];
  for (let m = 0; m <= maxmm; m += 10) t.push(`<path d="M${6 + m * s} 2V${m % 50 ? 8 : 13}"/>${m % 50 ? '' : `<text x="${6 + m * s}" y="24" text-anchor="middle" class="svgt">${m}</text>`}`);
  const W = Math.ceil(maxmm * s + 12);
  return `<svg class="ruler" viewBox="0 0 ${W} 28" width="${W}" height="28" aria-hidden="true"><g stroke="var(--dim)" stroke-width=".8"><path d="M6 2H${6 + maxmm * s}"/>${t.join('')}</g></svg>`;
}

// ------------------------------------------------------------------ tuiles de choix (traits en currentColor)
const svgTile = (w, h, body) => `<svg class="tilesvg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${body}</svg>`;

/** Silhouette d'un empennage. */
export function flightTile(key, w = 70, h = 64) {
  const fl = FLIGHT_SHAPES[key] || FLIGHT_SHAPES.standard;
  const pts = FLIGHT_PTS[key] || FLIGHT_PTS.standard;
  const s = Math.min((w - 10) / 40, (h - 6) / 52); const cx = 5; const cy = h / 2;
  const t = pts.map(([u, v]) => [cx + u * fl.L * s, cy - v * fl.H * s]);
  const b = pts.slice().reverse().map(([u, v]) => [cx + u * fl.L * s, cy + v * fl.H * s]);
  return svgTile(w, h, `<path d="M${[...t, ...b].map(p => pt(p[0], p[1])).join('L')}Z" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M${cx} ${cy}H${(cx + fl.L * s).toFixed(1)}" stroke="currentColor" stroke-width=".7" opacity=".5"/>`);
}
/** Silhouette d'une forme de fût. */
export function barrelTile(key, w = 92, h = 34) {
  const prof = BARREL_PROFILES[key] || BARREL_PROFILES.droit; const R = 11;
  const up = []; const dn = [];
  for (let i = 0; i <= 50; i++) { const t = i / 50; const px = 6 + t * (w - 12); up.push([px, h / 2 - prof(t) * R]); dn.unshift([px, h / 2 + prof(t) * R]); }
  return svgTile(w, h, `<path d="M${[...up, ...dn].map(p => pt(p[0], p[1])).join('L')}Z" fill="none" stroke="currentColor" stroke-width="1.3"/>`);
}
/** Triangle du centrage sous un fût droit. */
export function balanceTile(key, w = 90, h = 24) {
  const bx = 6 + (w - 12) * (BALANCE_AT[key] || 0.5);
  return svgTile(w, h, `<path d="M6 8H${w - 6}V16H6Z" fill="none" stroke="currentColor"/><path d="M${bx - 5} 22l5 -6l5 6z" fill="currentColor"/>`);
}
/** Motif de grip. */
export function gripTile(key, w = 92, h = 34) {
  const x0 = 8; const x1 = w - 8; const y0 = 8; const y1 = h - 8; const L = [];
  const st = { anneaux: 9, fraise: 7, nano: 1.6, molete: 6, pixel: 4, percages: 8, ailettes: 12 }[key];
  if (key === 'molete') for (let x = x0 - 20; x < x1; x += st) L.push(`<path d="M${x} ${y0}l${y1 - y0} ${y1 - y0}M${x} ${y1}l${y1 - y0} ${y0 - y1}"/>`);
  else if (key === 'anneaux') for (let x = x0 + 4; x < x1 - 2; x += st) L.push(`<rect x="${x}" y="${y0}" width="4" height="${y1 - y0}" fill="currentColor" stroke="none" opacity=".7"/>`);
  else if (key === 'ailettes') for (let x = x0 + 4; x < x1 - 8; x += st) L.push(`<path d="M${x} ${y0}h8l-8 6zM${x} ${y1}h8l-8 -6z" fill="currentColor" stroke="none"/>`);
  else if (key === 'fraise') for (let x = x0 + 3; x < x1 - 4; x += st) L.push(`<path d="M${x} ${y0}l4 ${(y1 - y0) / 2}l-4 ${(y1 - y0) / 2}" fill="none"/>`);
  else if (key === 'pixel') for (let x = x0 + 2; x < x1 - 1; x += st) for (let y = y0 + 2; y < y1 - 1; y += st) L.push(`<rect x="${x}" y="${y}" width="2" height="2" fill="currentColor" stroke="none"/>`);
  else if (key === 'percages') for (let x = x0 + 5; x < x1 - 2; x += st) L.push(`<circle cx="${x}" cy="${h / 2}" r="2.2" fill="currentColor" stroke="none"/>`);
  else if (st) for (let x = x0 + 2; x < x1; x += st) L.push(`<path d="M${x} ${y0}V${y1}"/>`);
  const id = nid('gt');
  return svgTile(w, h, `<clipPath id="${id}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"/></clipPath><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="currentColor" stroke-width="1.3"/><g clip-path="url(#${id})" stroke="currentColor" stroke-width="${key === 'nano' ? 0.5 : 1}">${L.join('')}</g>`);
}
/** Pointe seule (profil effilé ou droit) et sa surface côté doigts / cible ; pointillé = le fût. */
export function pointTile(profile, grip, w = 120) {
  const y = 15; const pr = 3.2; const L = 78;
  const path = profile === 'droite' ? `M6 ${y}L18 ${y - pr}H${6 + L}V${y + pr}H18Z` : `M6 ${y}L${6 + L * 0.55} ${y - pr * 0.8}L${6 + L} ${y - pr}V${y + pr}L${6 + L * 0.55} ${y + pr * 0.8}Z`;
  const zz = { aucune: [], doigts: [[0.6, 0.95]], cible: [[0.15, 0.45]], deux: [[0.15, 0.42], [0.62, 0.95]] }[grip] || [];
  const tx = zz.map(([a, e]) => Array.from({ length: 6 }, (_, i) => `<path d="M${(6 + L * (a + (e - a) * i / 5)).toFixed(1)} ${y - 5}V${y + 5}"/>`).join('')).join('');
  return svgTile(w, 30, `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.2"/><g stroke="currentColor" stroke-width=".9">${tx}</g><path d="M${6 + L} 9H${w - 4}V21H${6 + L}" fill="none" stroke="currentColor" stroke-dasharray="3 3"/>`);
}
/** Surface de la pointe (lisse, rainurée, nano, diamant, revêtue). */
export function textureTile(key) {
  const body = key === 'lisse' ? '' : key === 'rainuree' ? [24, 30, 36, 42, 48].map(x => `<path d="M${x} 7V17" stroke="currentColor"/>`).join('')
    : key === 'nano' ? Array.from({ length: 16 }, (_, i) => `<path d="M${(24 + i * 1.6).toFixed(1)} 8V16" stroke="currentColor" stroke-width=".4"/>`).join('')
      : key === 'diamant' ? [24, 31, 38, 45].map(x => `<path d="M${x} 9l3 3l-3 3l-3 -3z" fill="currentColor"/>`).join('')
        : '<path d="M22 9.5H62V14.5H22Z" fill="currentColor"/>';
  return svgTile(68, 24, `<path d="M4 12L64 9V15Z" fill="none" stroke="currentColor"/>${body}`);
}
/** Barre d'une longueur de tige à l'échelle (échelle des longueurs). */
export function shaftBar(key, s = 1.6) {
  const mm = (SHAFT_SIZES[key] || SHAFT_SIZES.i).mm;
  return svgTile(Math.ceil(mm * s + 4), 16, `<rect x="2" y="4" width="${(mm * s).toFixed(1)}" height="8" fill="none" stroke="currentColor"/>`);
}

/**
 * Dessin d'une pièce de rechange (liste des pièces) : empennage et fût en silhouette remplie, tige en barre à l'échelle,
 * pointe en cône, monobloc = barre + empennage. kind : flight | shaft | mono | point | barrel ; data : champs de la pièce
 * (mono : { shaft, flight }). Une pièce sans couleur est remplie en --dim (--faint pour une tige), contour --fg : lisible dans les deux thèmes.
 */
export function spareSvg(kind, data) {
  const d = data || {};
  const fill = (c, fb) => (typeof c === 'string' && Object.hasOwn(DART_COLOR_NAMES, c) ? `var(--dart-${c})` : fb);
  const nn = (v, fb) => (Number.isFinite(v) ? v : fb);
  const W = 92; const Hh = 56;
  const wrap = body => `<svg class="sparev" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" aria-hidden="true">${body}</svg>`;
  const sw = (c, strong) => `stroke="var(--fg)" stroke-width="${c === 'noir' || strong ? 1.1 : 0.7}" stroke-opacity="${c === 'noir' || strong ? 1 : 0.6}"`;
  if (kind === 'flight' || kind === 'mono') {
    const shape = (kind === 'mono' ? (d.flight && d.flight.shape) : d.shape) || 'standard';
    const c = kind === 'mono' ? d.shaft && d.shaft.color : d.color;
    const fl = FLIGHT_SHAPES[shape] || FLIGHT_SHAPES.standard;
    const pts = FLIGHT_PTS[shape] || FLIGHT_PTS.standard;
    const s = Math.min((W - (kind === 'mono' ? 36 : 14)) / fl.L, (Hh - 6) / (2 * fl.H)); const x0 = kind === 'mono' ? 30 : 7; const cy = Hh / 2;
    const top = pts.map(([u, v]) => [x0 + u * fl.L * s, cy - v * fl.H * s]);
    const low = pts.slice().reverse().map(([u, v]) => [x0 + u * fl.L * s, cy + v * fl.H * s]);
    const bar = kind === 'mono' ? `<rect x="2" y="${cy - 3}" width="${x0 + 6}" height="6" fill="${fill(c, 'var(--faint)')}" ${sw(c)}/>` : '';
    return wrap(`${bar}<path d="M${[...top, ...low].map(p => pt(p[0], p[1])).join('L')}Z" fill="${fill(c, 'var(--dim)')}" ${sw(c, true)}/><path d="M${x0} ${cy}H${(x0 + fl.L * s).toFixed(1)}" stroke="var(--fg)" stroke-opacity=".5" stroke-width=".7"/>`);
  }
  if (kind === 'shaft') {
    const mm = nn(d.len, 0) || (SHAFT_SIZES[d.size] || SHAFT_SIZES.i).mm;
    const w = Math.min(80, mm * 1.5);
    return wrap(`<rect x="4" y="${Hh / 2 - 4}" width="${w}" height="8" fill="${fill(d.color, 'var(--faint)')}" ${sw(d.color)}/><rect x="6" y="${Hh / 2 - 6}" width="4" height="12" fill="${fill(d.ring, 'var(--dim)')}" ${sw(d.ring)}/>`);
  }
  if (kind === 'point') {
    const pr = 3; const cy = Hh / 2; const L = Math.min(80, Math.max(10, nn(d.len, 32)) * 2.2);
    const path = d.profile === 'droite' ? `M4 ${cy}L${4 + L * 0.16} ${cy - pr}H${4 + L}V${cy + pr}H${4 + L * 0.16}Z` : `M4 ${cy}L${4 + L} ${cy - pr}V${cy + pr}Z`;
    return wrap(`<path d="${path}" fill="${fill(d.color, 'var(--dim)')}" ${sw(d.color, true)}/>`);
  }
  const prof = BARREL_PROFILES[d.shape] || BARREL_PROFILES.droit; const R = 10; const up = []; const dn = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; const px = 6 + t * (W - 12); up.push([px, Hh / 2 - prof(t) * R]); dn.unshift([px, Hh / 2 + prof(t) * R]); }
  return wrap(`<path d="M${[...up, ...dn].map(p => pt(p[0], p[1])).join('L')}Z" fill="${fill(d.color, 'var(--dim)')}" ${sw(d.color, true)}/>`);
}
