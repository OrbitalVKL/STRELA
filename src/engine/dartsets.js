// Strela — jeux de fléchettes (« armurerie », lot 8, version 2 : AR1, décembre 2026) : listes de choix, forme d'un jeu
// enregistré, traduction ancien ↔ nouveau format, calculs de montage, journal, résumé. JS pur, sans dépendance ni
// affichage (testé dans node). Spécification : docs/armurerie-v2.md.
//
// Un jeu v2 = { id, name, archived, createdAt, model?, v: 2, brand?, ref?, measuredLength?, measuredWeight?, weightGuess?,
//   parts: { point?, barrel?, shaft?, flight? }, log?, ...anciens champs plats (double écriture) }. Les anciens champs
// (weight, barrelWeight, shape, material, tungsten, grip, length, shaft, shaftMat, flight, flightMm, point, colors) sont
// recalculés depuis les pièces à chaque dartSetRecord : un ancien lecteur lit toujours le jeu. Tout est facultatif sauf
// id, name et createdAt ; un champ inconnu ou hors bornes est retiré.
//
// Exports :
//  - anciens (inchangés) : CHOICES, PARTS, DART_COLOR_NAMES, NUMBERS, MODELS (maintenant en v2), SEED_SETS, dartSetRecord,
//    dartSetSummary
//  - listes v2 (clé → libellé, ordre de l'écran) : POINT_TYPES, POINT_MOUNTS, POINT_SYSTEMS, POINT_PROFILES, POINT_GRIPS,
//    POINT_TEXTURES, BARREL_SHAPES, BALANCE, GRIPS (motifs du fût), GRIP_ZONES (avant, milieu, arrière), COATINGS, THREADS,
//    SHAFT_MATERIALS, SHAFT_TYPES, SHAFT_SYSTEMS, FLIGHT_MATERIALS, FLIGHT_FITS, FLIGHT_MICRONS (tableau) ;
//    avec données : SHAFT_SIZES (clé → { label, mm }), FLIGHT_SHAPES (clé → { label, code, L, H } en mm), SHAFT_GRAMS_PER_MM
//  - BOUNDS : bornes numériques v2 ([min, max]) ; TYPICAL : valeurs types (mm) ; OVERLAP_MM (emboîtement 10 mm)
//  - fromLegacy, toLegacy, assembled, logChanges, partsEqual
//  - pièces de rechange (AR5) : ARMORY_KINDS, armoryRecord, armoryMerge, pieceOfSet, mountPiece, mountOnSet, SPARE_DEFAULTS
//  - displayLength, fmtMm (longueur affichée : mesurée sinon montée), sharedSet (jeu envoyé à un ami, sans journal)
// Le dessin et les écrans lisent les pièces sous `parts` (jamais sous point / shaft / flight : déjà pris par les anciens
// champs texte).

/** Listes de choix d'origine (clé enregistrée → libellé affiché). L'ordre est celui de l'écran. */
export const CHOICES = Object.freeze({
  shape: Object.freeze({ droit: 'Droit', torpedo: 'Torpedo', bombe: 'Bombé', fusele: 'Fuselé' }),
  material: Object.freeze({ laiton: 'Laiton', nickel: 'Nickel-argent', tungstene: 'Tungstène' }),
  grip: Object.freeze({ lisse: 'Lisse', anneaux: 'Anneaux', molete: 'Moleté', rainures: 'Rainures' }),
  shaft: Object.freeze({ courte: 'Courte', intermediaire: 'Intermédiaire', moyenne: 'Moyenne', longue: 'Longue' }),
  shaftMat: Object.freeze({ nylon: 'Nylon', alu: 'Aluminium', carbone: 'Carbone', rotative: 'Rotative' }),
  flight: Object.freeze({ standard: 'Standard', slim: 'Slim', kite: 'Kite', pear: 'Pear', petit: 'Petit standard' }),
  point: Object.freeze({ acier: 'Acier', souple: 'Souple' }),
});

/** Pièces d'une fléchette qui prennent une couleur (ordre de l'écran : de la pointe à l'empennage). */
export const PARTS = Object.freeze({ point: 'Pointe', barrel: 'Fût', shaft: 'Tige', flight: 'Empennage' });
/** Couleurs proposées (clé → nom). Les teintes sont dans ui/theme.js › DART_COLORS (jetons --dart-<clé>). */
export const DART_COLOR_NAMES = Object.freeze({
  noir: 'Noir', argent: 'Argent', acier: 'Acier', or: 'Doré', cuivre: 'Cuivre', blanc: 'Blanc', rouge: 'Rouge',
  orange: 'Orange', jaune: 'Jaune', vert: 'Vert', bleu: 'Bleu', violet: 'Violet', rose: 'Rose',
});

/** Champs numériques d'origine : bornes acceptées (au-delà : retiré). */
export const NUMBERS = Object.freeze({
  weight: [5, 60], barrelWeight: [1, 60], tungsten: [1, 100], length: [40, 250], flightMm: [0.01, 5],
});

const L = o => Object.freeze(o);

// ---- listes v2 ----
export const POINT_TYPES = L({ acier: 'Acier', souple: 'Souple' });
export const POINT_MOUNTS = L({ fixe: 'Fixe', interchangeable: 'Démontable' });
export const POINT_SYSTEMS = L({ swiss: 'Swiss Point', turbo: 'Turbo Point', quick: 'Quick Point', autre: 'Autre système' });
export const POINT_PROFILES = L({ effilee: 'Effilée', droite: 'Droite' });
export const POINT_GRIPS = L({ aucune: 'Sans accroche', doigts: 'Côté doigts', cible: 'Côté cible', deux: 'Des deux côtés' });
export const POINT_TEXTURES = L({ lisse: 'Lisse', rainuree: 'Rainurée', nano: 'Nano', diamant: 'Diamant', revetue: 'Revêtue' });
export const BARREL_SHAPES = L({ droit: 'Droit', torpedo: 'Torpedo', bombe: 'Bombé', goutte: 'Goutte', conique: 'Conique', scallop: 'Scallop' });
export const BALANCE = L({ avant: 'Avant', milieu: 'Milieu', arriere: 'Arrière' });
export const GRIPS = L({ lisse: 'Lisse', anneaux: 'Anneaux', fraise: 'Fraisé', molete: 'Moleté', nano: 'Nano', pixel: 'Pixel', percages: 'Percé', ailettes: 'Ailettes' });
export const GRIP_ZONES = L({ avant: 'Avant', milieu: 'Milieu', arriere: 'Arrière' });
export const COATINGS = L({ aucun: 'Aucun', titane: 'Titane', pvd: 'PVD', peint: 'Peint' });
export const THREADS = L({ '2ba': '2BA', '4ba': '4BA' });
export const SHAFT_SYSTEMS = L({ separe: 'Séparés', monobloc: 'Monobloc' });
export const SHAFT_SIZES = L({
  xs: L({ label: 'Extra courte', mm: 28 }), c: L({ label: 'Courte', mm: 34 }), i: L({ label: 'Intermédiaire', mm: 41 }),
  m: L({ label: 'Moyenne', mm: 48 }), l: L({ label: 'Longue', mm: 53 }),
});
export const SHAFT_MATERIALS = L({ nylon: 'Nylon', alu: 'Aluminium', carbone: 'Carbone', titane: 'Titane', poly: 'Polycarbonate', composite: 'Composite' });
export const SHAFT_TYPES = L({ fixe: 'Fixe', rotative: 'Rotative', verrou: 'À verrou' });
/** Poids de la tige en g par mm, selon la matière. */
export const SHAFT_GRAMS_PER_MM = L({ nylon: 0.012, alu: 0.028, carbone: 0.018, titane: 0.04, poly: 0.014, composite: 0.016 });
/** Formes d'empennage : code Dartshopper (No.x, ou null), longueur L et demi-envergure H en mm. */
export const FLIGHT_SHAPES = L({
  standard: L({ label: 'Standard', code: 'No.2', L: 38, H: 25 }), no6: L({ label: 'Petit standard', code: 'No.6', L: 36, H: 22 }),
  slim: L({ label: 'Slim', code: 'No.7', L: 38, H: 16 }), kite: L({ label: 'Kite', code: 'No.5', L: 38, H: 24 }),
  pear: L({ label: 'Pear', code: null, L: 34, H: 21 }), petit: L({ label: 'Petit', code: null, L: 31, H: 20 }),
  fantail: L({ label: 'Fantail', code: null, L: 36, H: 26 }), losange: L({ label: 'Losange', code: null, L: 40, H: 22 }),
});
export const FLIGHT_MICRONS = Object.freeze([75, 100, 150, 180]);
export const FLIGHT_MATERIALS = L({ polyester: 'Polyester', nylon: 'Nylon', moule: 'Moulé' });
export const FLIGHT_FITS = L({ classique: 'Classique', bloque: 'Bloqué' });

/** Bornes numériques v2 : [min, max] (au-delà : retiré). */
export const BOUNDS = L({
  pointLen: [15, 50], pointDia: [1.8, 3.2], barrelWeight: [1, 60], microns: [10, 500], barrelLen: [20, 80], barrelDia: [4, 12],
  tungsten: [1, 100], gripLevel: [1, 5], shaftLen: [10, 70], measuredLength: [40, 250], measuredWeight: [5, 60],
});
/** Valeurs types (mm) quand une longueur manque : le calcul les marque « estimées ». */
export const TYPICAL = L({ pointLen: 32, pointDia: 2.4, barrelLen: 50, barrelDia: 7, shaftSize: 'i' });
export const OVERLAP_MM = 10;
const FLIGHT_GRAMS = L({ 75: 0.25, 100: 0.33, 150: 0.5, 180: 0.6 });
const STEEL_G_PER_CM3 = 7.85;
const LOG_MAX = 200;

const num = (v, [lo, hi], dec = 2) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  const k = 10 ** dec;
  return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n * k) / k : null;
};
const pick = (v, list) => (typeof v === 'string' && Object.hasOwn(list, v) ? v : null);
const text = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const round2 = n => Math.round(n * 100) / 100;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

// ---- nettoyage d'une pièce (schéma : champ → règle) ----
const E = list => ({ t: 'e', list });
const N = range => ({ t: 'n', range });
const COLOR = { t: 'c' };
const TXT = n => ({ t: 't', n });
const SCHEMA = {
  point: { type: E(POINT_TYPES), mount: E(POINT_MOUNTS), system: E(POINT_SYSTEMS), profile: E(POINT_PROFILES), len: N(BOUNDS.pointLen),
    dia: N(BOUNDS.pointDia), grip: E(POINT_GRIPS), texture: E(POINT_TEXTURES), color: COLOR },
  barrel: { shape: E(BARREL_SHAPES), balance: E(BALANCE), weight: N(BOUNDS.barrelWeight), len: N(BOUNDS.barrelLen), dia: N(BOUNDS.barrelDia),
    material: E(CHOICES.material), tungsten: N(BOUNDS.tungsten), coating: E(COATINGS), thread: E(THREADS), gripLevel: { t: 'half', range: BOUNDS.gripLevel }, color: COLOR },
  shaft: { system: E(SHAFT_SYSTEMS), size: E(SHAFT_SIZES), len: N(BOUNDS.shaftLen), material: E(SHAFT_MATERIALS), type: E(SHAFT_TYPES), color: COLOR, ring: COLOR },
  flight: { shape: E(FLIGHT_SHAPES), microns: { t: 'm' }, material: E(FLIGHT_MATERIALS), fit: E(FLIGHT_FITS), color: COLOR, ref: TXT(40) },
};
const KINDS = Object.keys(SCHEMA);

function cleanPiece(kind, raw) {
  if (!isObj(raw)) return null;
  const out = {};
  for (const [k, r] of Object.entries(SCHEMA[kind])) {
    const v = raw[k];
    let c = null;
    if (r.t === 'e') c = pick(v, r.list);
    else if (r.t === 'n') c = num(v, r.range);
    else if (r.t === 'c') c = pick(v, DART_COLOR_NAMES);
    else if (r.t === 't') c = text(v, r.n);
    else if (r.t === 'm') { const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v; c = Number.isFinite(n) && n >= BOUNDS.microns[0] && n <= BOUNDS.microns[1] ? Math.round(n * 10) / 10 : null; } // les 4 épaisseurs types ou une valeur libre
    else if (r.t === 'half') { const n = num(v, r.range); c = n === null ? null : Math.round(n * 2) / 2; }
    if (c !== null) out[k] = c;
  }
  if (kind === 'barrel') {
    if (out.material !== 'tungstene') delete out.tungsten;
    if (isObj(raw.grip)) {
      const g = {};
      for (const z of Object.keys(GRIP_ZONES)) { const v = pick(raw.grip[z], GRIPS); if (v) g[z] = v; }
      if (Object.keys(g).length) out.grip = g;
    }
  }
  if (kind === 'point' && out.mount !== 'interchangeable') delete out.system;
  if (kind === 'shaft' && out.system === 'monobloc') { out.type = 'fixe'; delete out.ring; }
  return Object.keys(out).length ? out : null;
}

function cleanParts(raw) {
  const parts = {};
  if (!isObj(raw)) return parts;
  for (const k of KINDS) { const p = cleanPiece(k, raw[k]); if (p) parts[k] = p; }
  return parts;
}

/** Deux pièces de même nature sont-elles identiques (champs nettoyés) ? kind : point | barrel | shaft | flight | mono
 *  (mono : { shaft, flight }). */
export function partsEqual(kind, a, b) {
  const clean = d => (kind === 'mono'
    ? { shaft: cleanPiece('shaft', d && d.shaft), flight: cleanPiece('flight', d && d.flight) }
    : cleanPiece(kind, d));
  return JSON.stringify(sortKeys(clean(a))) === JSON.stringify(sortKeys(clean(b)));
}
function sortKeys(v) {
  if (!isObj(v)) return v;
  return Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])]));
}

// ---- traduction ancien → nouveau ----
const SHAFT_LEGACY_TO_SIZE = { courte: 'c', intermediaire: 'i', moyenne: 'm', longue: 'l' };
const SIZE_TO_SHAFT_LEGACY = { xs: 'courte', c: 'courte', i: 'intermediaire', m: 'moyenne', l: 'longue' };

/** Jeu ancien (champs plats) → jeu v2 (pièces sous `parts`). Rien de ce qui se traduit n'est perdu. */
export function fromLegacy(x) {
  const o = isObj(x) ? x : {};
  const out = { id: o.id, name: o.name, archived: !!o.archived, createdAt: o.createdAt, v: 2 };
  if (typeof o.model === 'string') out.model = o.model;
  const n = {};
  for (const [k, range] of Object.entries(NUMBERS)) { const v = num(o[k], range, k === 'flightMm' ? 4 : 2); if (v !== null) n[k] = v; } // flightMm : 0,075 mm reste 0,075
  const c = {};
  for (const [k, list] of Object.entries(CHOICES)) { const v = pick(o[k], list); if (v) c[k] = v; }
  const col = {};
  if (isObj(o.colors)) for (const k of Object.keys(PARTS)) { const v = pick(o.colors[k], DART_COLOR_NAMES); if (v) col[k] = v; }
  const parts = {};
  if (c.point || col.point) { parts.point = { mount: 'fixe' }; if (c.point) parts.point.type = c.point; if (col.point) parts.point.color = col.point; }
  const barrel = {};
  if (c.shape) barrel.shape = c.shape === 'fusele' ? 'conique' : c.shape;
  if (c.shape) barrel.balance = c.shape === 'bombe' || c.shape === 'torpedo' ? 'avant' : 'milieu';
  if (c.material) barrel.material = c.material;
  if (c.material === 'tungstene' && n.tungsten) barrel.tungsten = n.tungsten;
  if (c.grip) { const g = c.grip === 'rainures' ? 'fraise' : c.grip; barrel.grip = { avant: g, milieu: g, arriere: g }; }
  if (n.barrelWeight) barrel.weight = n.barrelWeight;
  else if (n.weight) { barrel.weight = n.weight; out.weightGuess = true; }
  if (n.barrelWeight && n.weight && n.weight !== n.barrelWeight) out.measuredWeight = n.weight;
  if (col.barrel) barrel.color = col.barrel;
  if (Object.keys(barrel).length) parts.barrel = barrel;
  const shaft = {};
  if (c.shaft) { shaft.size = SHAFT_LEGACY_TO_SIZE[c.shaft]; shaft.len = SHAFT_SIZES[shaft.size].mm; }
  if (c.shaftMat) { if (c.shaftMat === 'rotative') { shaft.material = 'nylon'; shaft.type = 'rotative'; } else shaft.material = c.shaftMat; }
  if (col.shaft) shaft.color = col.shaft;
  if (Object.keys(shaft).length) { shaft.system = 'separe'; parts.shaft = shaft; }
  const flight = {};
  if (c.flight) flight.shape = c.flight;
  if (n.flightMm) {
    const um = Math.round(n.flightMm * 10000) / 10; // microns, sans arrondir à l'une des quatre épaisseurs types
    flight.microns = um >= BOUNDS.microns[0] && um <= BOUNDS.microns[1] ? um
      : FLIGHT_MICRONS.reduce((best, m) => (Math.abs(m - um) < Math.abs(best - um) ? m : best));
  }
  if (col.flight) flight.color = col.flight;
  if (Object.keys(flight).length) parts.flight = flight;
  if (n.length) out.measuredLength = n.length;
  out.parts = parts;
  return out;
}

// ---- calculs ----
const partsOf = s => (isObj(s) && isObj(s.parts) ? cleanParts(s.parts) : cleanParts(fromLegacy(s).parts));

/** Longueurs et positions d'un jeu (v2 ou ancien) : { lengths: { point, barrel, shaft, flight } (chacun { len, estimated }),
 *  total (mm, empennage emboîté), totalEstimated, weight (g, null sans poids de fût), x (début de chaque pièce depuis la pointe) }. */
export function assembled(set) {
  const p = partsOf(set);
  const len = (v, typ) => (Number.isFinite(v) ? { len: v, estimated: false } : { len: typ, estimated: true });
  const shaftTyp = p.shaft && p.shaft.size ? SHAFT_SIZES[p.shaft.size].mm : SHAFT_SIZES[TYPICAL.shaftSize].mm;
  const lengths = {
    point: len(p.point && p.point.len, TYPICAL.pointLen),
    barrel: len(p.barrel && p.barrel.len, TYPICAL.barrelLen),
    shaft: len(p.shaft && p.shaft.len, shaftTyp),
    flight: { len: FLIGHT_SHAPES[(p.flight && p.flight.shape) || 'standard'].L, estimated: true },
  };
  const xBarrel = lengths.point.len;
  const xShaft = xBarrel + lengths.barrel.len;
  const xFlight = xShaft + lengths.shaft.len - OVERLAP_MM;
  const total = round2(xFlight + lengths.flight.len);
  const totalEstimated = Object.values(lengths).some(l => l.estimated);
  let weight = null;
  if (p.barrel && Number.isFinite(p.barrel.weight)) {
    const r = ((p.point && p.point.dia) || TYPICAL.pointDia) / 20; // rayon en cm
    const h = lengths.point.len / 10;
    const pointG = p.point && p.point.type === 'souple' ? 0 : (Math.PI * r * r * h / 3) * STEEL_G_PER_CM3;
    const shaftG = lengths.shaft.len * (SHAFT_GRAMS_PER_MM[(p.shaft && p.shaft.material) || 'nylon']);
    const fl = FLIGHT_SHAPES[(p.flight && p.flight.shape) || 'standard'];
    const area = (fl.L * fl.H) / (FLIGHT_SHAPES.standard.L * FLIGHT_SHAPES.standard.H);
    const mic = (p.flight && p.flight.microns) || 100;
    const flightG = (FLIGHT_GRAMS[mic] ?? mic * 0.0033) * area; // épaisseur libre : même masse par micron que les types
    weight = round2(p.barrel.weight + pointG + shaftG + flightG);
  }
  return { lengths, total, totalEstimated, weight, x: { point: 0, barrel: xBarrel, shaft: xShaft, flight: xFlight } };
}

/** Nombre de millimètres affiché (une seule règle d'arrondi, une décimale au plus : « 161 », « 140,5 »). */
export const fmtMm = n => String(Math.round(n * 10) / 10).replace('.', ',');

/**
 * Longueur à afficher d'un jeu, partout : la longueur mesurée si elle existe, sinon la longueur montée (pièces).
 * { mm, estimated (≈ : calculée avec des valeurs types), measured, built (longueur montée), builtEstimated }.
 */
export function displayLength(set) {
  const s = isObj(set) ? set : {};
  const src = isObj(s.parts) ? s : fromLegacy(s);
  const ml = num(src.measuredLength, BOUNDS.measuredLength);
  const a = assembled(s);
  return { mm: ml !== null ? ml : a.total, estimated: ml !== null ? false : a.totalEstimated, measured: ml !== null, built: a.total, builtEstimated: a.totalEstimated };
}

// ---- traduction nouveau → ancien ----
const GRIP_TO_LEGACY = { lisse: 'lisse', anneaux: 'anneaux', molete: 'molete', fraise: 'rainures', nano: 'molete', pixel: 'molete', percages: 'lisse', ailettes: 'lisse' };
const FLIGHT_TO_LEGACY = { standard: 'standard', no6: 'standard', slim: 'slim', kite: 'kite', pear: 'pear', petit: 'petit', fantail: 'standard', losange: 'kite' };
const SHAFT_MAT_TO_LEGACY = { nylon: 'nylon', alu: 'alu', carbone: 'carbone', titane: 'alu', poly: 'nylon', composite: 'carbone' };

/** Anciens champs plats recalculés depuis les pièces (jeu v2 ; un jeu ancien est d'abord traduit). */
export function toLegacy(set) {
  const s = isObj(set) ? set : {};
  const p = partsOf(s);
  const mw = num(s.measuredWeight, BOUNDS.measuredWeight);
  const ml = num(s.measuredLength, BOUNDS.measuredLength);
  const out = {};
  const b = p.barrel || {};
  const w = mw ?? b.weight;
  if (w !== undefined && w !== null) out.weight = w;
  if (b.weight !== undefined) out.barrelWeight = b.weight;
  if (b.shape) out.shape = b.shape === 'conique' ? 'fusele' : (b.shape === 'goutte' || b.shape === 'scallop' ? 'droit' : b.shape);
  if (b.material) out.material = b.material;
  if (b.tungsten !== undefined) out.tungsten = b.tungsten;
  if (b.grip && b.grip.milieu) out.grip = GRIP_TO_LEGACY[b.grip.milieu];
  const a = assembled({ parts: p });
  if (ml !== null) out.length = ml;
  else if (!a.totalEstimated) out.length = Math.round(a.total);
  const sh = p.shaft || {};
  if (sh.size) out.shaft = SIZE_TO_SHAFT_LEGACY[sh.size];
  if (sh.type === 'rotative') out.shaftMat = 'rotative';
  else if (sh.material) out.shaftMat = SHAFT_MAT_TO_LEGACY[sh.material];
  const f = p.flight || {};
  if (f.shape) out.flight = FLIGHT_TO_LEGACY[f.shape];
  if (f.microns) out.flightMm = Math.round(f.microns * 10) / 10000; // valeur exacte (0,12 mm reste 0,12)
  if (p.point && p.point.type) out.point = p.point.type;
  const colors = {};
  for (const k of Object.keys(PARTS)) if (p[k] && p[k].color) colors[k] = p[k].color;
  // monobloc : l'empennage prend la couleur de la tige (comme le dessin)
  if (sh.system === 'monobloc') { if (sh.color) colors.flight = sh.color; else delete colors.flight; }
  if (Object.keys(colors).length) out.colors = colors;
  return out;
}

// ---- journal ----
const PART_LABEL = { ...PARTS, set: 'Jeu' };
const fr = n => String(n).replace('.', ',');
const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
const labelOf = (list, k) => { const v = list[k]; return v && typeof v === 'object' ? v.label : v; };
const enumFmt = list => v => lc(labelOf(list, v) ?? String(v));
const mm = v => `${fr(v)} mm`;
const FIELD_LABELS = {
  point: { type: ['type', enumFmt(POINT_TYPES)], mount: ['montage', enumFmt(POINT_MOUNTS)], system: ['système', v => labelOf(POINT_SYSTEMS, v)], profile: ['profil', enumFmt(POINT_PROFILES)], len: ['longueur', mm], dia: ['diamètre', mm], grip: ['accroche', enumFmt(POINT_GRIPS)], texture: ['surface', enumFmt(POINT_TEXTURES)], color: ['couleur', enumFmt(DART_COLOR_NAMES)] },
  barrel: { shape: ['forme', enumFmt(BARREL_SHAPES)], balance: ['centrage', enumFmt(BALANCE)], weight: ['poids', v => `${fr(v)} g`], len: ['longueur', mm], dia: ['diamètre', mm], material: ['matière', enumFmt(CHOICES.material)], tungsten: ['tungstène', v => `${fr(v)} %`], coating: ['revêtement', enumFmt(COATINGS)], thread: ['filetage', v => labelOf(THREADS, v)], gripLevel: ['agressivité du grip', v => fr(v)], color: ['couleur', enumFmt(DART_COLOR_NAMES)] },
  shaft: { system: ['système', enumFmt(SHAFT_SYSTEMS)], len: ['longueur', mm], material: ['matière', enumFmt(SHAFT_MATERIALS)], type: ['type', enumFmt(SHAFT_TYPES)], color: ['couleur', enumFmt(DART_COLOR_NAMES)], ring: ['bague', enumFmt(DART_COLOR_NAMES)] },
  flight: { shape: ['forme', enumFmt(FLIGHT_SHAPES)], microns: ['épaisseur', v => `${v} µm`], material: ['matière', enumFmt(FLIGHT_MATERIALS)], fit: ['fixation', enumFmt(FLIGHT_FITS)], color: ['couleur', enumFmt(DART_COLOR_NAMES)], ref: ['référence', v => v] },
};

/** Lignes du journal pour passer de prev à next (jeux v2 ou anciens) : [{ at, part, text }], une par champ modifié. */
export function logChanges(prev, next, at) {
  const a = partsOf(prev); const b = partsOf(next);
  const lines = [];
  const add = (part, t) => lines.push({ at, part, text: t });
  const setFields = [['name', 'Nom', v => v], ['brand', 'Marque', v => v], ['ref', 'Référence', v => v], ['measuredLength', 'Longueur mesurée', mm], ['measuredWeight', 'Poids mesuré', v => `${fr(v)} g`]];
  const pv = isObj(prev) ? prev : {}; const nx = isObj(next) ? next : {};
  for (const [k, label, f] of setFields) {
    const x = pv[k] ?? null; const y = nx[k] ?? null;
    if (x === y) continue;
    add('set', y === null ? `${label} : retiré` : x === null ? `${label} : ${f(y)}` : `${label} : ${f(x)} → ${f(y)}`);
  }
  for (const kind of KINDS) {
    const x = a[kind] || {}; const y = b[kind] || {};
    const piece = PART_LABEL[kind];
    if (!a[kind] && b[kind]) { /* pièce ajoutée : une ligne par champ ci-dessous */ }
    for (const [f, [label, fmt]] of Object.entries(FIELD_LABELS[kind])) {
      if (JSON.stringify(x[f] ?? null) === JSON.stringify(y[f] ?? null)) continue;
      const vx = x[f]; const vy = y[f];
      if (kind === 'shaft' && f === 'len' && (x.size !== y.size)) continue; // dit par la taille
      if (kind === 'point' && f === 'system') { if (vy !== undefined) add(kind, `${piece} : ${fmt(vy)}`); continue; }
      add(kind, vy === undefined ? `${piece} ${label} : retiré` : vx === undefined ? `${piece} ${label} : ${fmt(vy)}` : `${piece} ${label} : ${fmt(vx)} → ${fmt(vy)}`);
    }
    if (kind === 'shaft' && x.size !== y.size) {
      const lx = x.size ? lc(SHAFT_SIZES[x.size].label) : null; const ly = y.size ? lc(SHAFT_SIZES[y.size].label) : null;
      add(kind, ly === null ? `${piece} : taille retirée` : lx === null ? `${piece} ${ly}` : `${piece} ${lx} → ${ly}`);
    }
    if (kind === 'barrel') {
      for (const z of Object.keys(GRIP_ZONES)) {
        const gx = x.grip && x.grip[z]; const gy = y.grip && y.grip[z];
        if (gx === gy) continue;
        const where = { avant: 'à l’avant', milieu: 'au milieu', arriere: 'à l’arrière' }[z];
        add(kind, gy ? `Grip du fût : ${lc(GRIPS[gy])} ${where}` : `Grip du fût : retiré ${where}`);
      }
    }
  }
  return lines;
}

// ---- jeu enregistré ----
function cleanLog(raw) {
  if (!Array.isArray(raw)) return null;
  const parts = { ...PARTS, set: 'Jeu' };
  const out = [];
  for (const e of raw) {
    if (!isObj(e) || !Number.isFinite(e.at) || typeof e.part !== 'string' || !Object.hasOwn(parts, e.part)) continue;
    const t = text(e.text, 160);
    if (t) out.push({ at: e.at, part: e.part, text: t });
  }
  return out.length ? out.slice(-LOG_MAX) : null;
}

/** Jeu tel qu'enregistré (v2, champs nettoyés + anciens champs recalculés), ou null s'il est illisible (ni identifiant, ni nom). */
export function dartSetRecord(x) {
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) return null;
  const src = x.v === 2 && isObj(x.parts) ? x : { ...fromLegacy(x), log: x.log, brand: x.brand, ref: x.ref };
  const name = typeof src.name === 'string' ? src.name.trim().slice(0, 40) : '';
  if (!name) return null;
  const rec = { id: x.id, name, archived: !!src.archived, createdAt: Number.isFinite(src.createdAt) ? src.createdAt : 0 };
  if (typeof src.model === 'string' && Object.hasOwn(MODELS, src.model)) rec.model = src.model;
  rec.v = 2;
  const brand = text(src.brand, 40); if (brand) rec.brand = brand;
  const ref = text(src.ref, 40); if (ref) rec.ref = ref;
  const ml = num(src.measuredLength, BOUNDS.measuredLength); if (ml !== null) rec.measuredLength = ml;
  const mw = num(src.measuredWeight, BOUNDS.measuredWeight); if (mw !== null) rec.measuredWeight = mw;
  rec.parts = cleanParts(src.parts);
  if (src.weightGuess === true && rec.parts.barrel && rec.parts.barrel.weight !== undefined) rec.weightGuess = true;
  const log = cleanLog(src.log); if (log) rec.log = log;
  return { ...rec, ...toLegacy(rec) };
}

const fix = (name, v2) => {
  const r = dartSetRecord({ id: 'm', name, v: 2, ...v2 });
  const { id, archived, createdAt, v, ...rest } = r; // eslint-disable-line no-unused-vars
  return { ...rest, v: 2 };
};
const grip3 = g => ({ avant: g, milieu: g, arriere: g });
const pt = { type: 'acier', mount: 'fixe' };

/** Modèles fournis dans l'appli (cahier des charges du lot 8), en v2 : point de départ d'un nouveau jeu. */
export const MODELS = Object.freeze({
  'torpedo-22': fix('22 g torpedo', { parts: { point: { ...pt, len: 38 }, barrel: { shape: 'torpedo', balance: 'avant', weight: 22, len: 54, material: 'tungstene', tungsten: 90, grip: grip3('anneaux') }, shaft: { system: 'separe', size: 'i', len: 41, material: 'nylon', type: 'fixe' }, flight: { shape: 'standard', microns: 100 } } }),
  'droit-22': fix('22 g fût droit', { parts: { point: { ...pt, len: 30 }, barrel: { shape: 'droit', balance: 'milieu', weight: 22, len: 43, material: 'tungstene', tungsten: 90, grip: grip3('molete') }, shaft: { system: 'separe', size: 'c', len: 34, material: 'nylon', type: 'fixe' }, flight: { shape: 'standard', microns: 100 } } }),
  'droit-18': fix('18 g fût droit léger', { parts: { point: pt, barrel: { shape: 'droit', balance: 'milieu', weight: 18, material: 'tungstene', tungsten: 80, grip: grip3('lisse') }, shaft: { system: 'separe', size: 'm', len: 48, material: 'nylon', type: 'fixe' }, flight: { shape: 'standard', microns: 100 } } }),
  'droit-24': fix('24 g fût droit', { parts: { point: pt, barrel: { shape: 'droit', balance: 'milieu', weight: 24, material: 'tungstene', tungsten: 90, grip: grip3('molete') }, shaft: { system: 'separe', size: 'c', len: 34, material: 'alu', type: 'fixe' }, flight: { shape: 'standard', microns: 100 } } }),
  'bombe-26': fix('26 g bombé (avant lourd)', { parts: { point: pt, barrel: { shape: 'bombe', balance: 'avant', weight: 26, material: 'laiton', grip: grip3('anneaux') }, shaft: { system: 'separe', size: 'c', len: 34, material: 'nylon', type: 'fixe' }, flight: { shape: 'standard', microns: 100 } } }),
  'fusele-20': fix('20 g fuselé tungstène 90 %', { parts: { point: pt, barrel: { shape: 'conique', balance: 'milieu', weight: 20, material: 'tungstene', tungsten: 90, grip: grip3('fraise') }, shaft: { system: 'separe', size: 'i', len: 41, material: 'carbone', type: 'fixe' }, flight: { shape: 'slim', microns: 100 } } }),
});

/** Jeux de Guillaume, créés une fois par la migration de la base vers la version 3 (lot 8). Anciens jeux : traduits à la lecture. */
export const SEED_SETS = Object.freeze([
  Object.freeze({ id: 'ds-torpedo-22', name: '22 g torpedo', weight: 22, shape: 'torpedo', length: 161, flight: 'standard', flightMm: 0.1, point: 'acier', archived: false, createdAt: 1795305600000, model: 'torpedo-22' }),
  Object.freeze({ id: 'ds-droit-22', name: '22 g fût droit', weight: 22, shape: 'droit', length: 135, flight: 'standard', flightMm: 0.1, point: 'acier', archived: false, createdAt: 1795305600001, model: 'droit-22' }),
]);

/** Résumé court d'un jeu (v2, ancien ou reçu d'un ami) : « 23 g · droit · 134 mm · tungstène 90 % · tige courte · Standard ». */
export function dartSetSummary(s) {
  if (!s) return '';
  const r = dartSetRecord({ ...s, id: s.id || '_', name: s.name || '_' });
  if (!r) return '';
  const parts = [];
  const b = r.parts.barrel || {};
  if (r.weight) parts.push(`${fr(r.weight)} g`);
  if (b.shape) parts.push(lc(BARREL_SHAPES[b.shape]));
  if (Object.keys(r.parts).length) { const dl = displayLength(r); parts.push(`${dl.estimated ? '≈ ' : ''}${fmtMm(dl.mm)} mm`); }
  if (b.material) parts.push(`${lc(CHOICES.material[b.material])}${b.material === 'tungstene' && b.tungsten ? ` ${fr(b.tungsten)} %` : ''}`);
  const sh = r.parts.shaft || {};
  if (sh.system === 'monobloc') parts.push('tige monobloc');
  else if (sh.size) parts.push(`tige ${lc(SHAFT_SIZES[sh.size].label)}`);
  const f = r.parts.flight || {};
  if (sh.system !== 'monobloc' && (f.shape || f.microns)) parts.push(`empennage ${f.shape ? lc(FLIGHT_SHAPES[f.shape].label) : ''}${f.shape && f.microns ? ' ' : ''}${f.microns ? `${fr(f.microns)} µm` : ''}`);
  else if (f.shape) parts.push(`empennage ${lc(FLIGHT_SHAPES[f.shape].label)}`);
  return parts.join(' · ');
}

// ---- pièces de rechange (AR5) : réglage `armory` { parts: [{ id, kind, data, qty, createdAt }] } ----
/** Natures d'une pièce de rechange (mono = tige et empennage moulés d'une seule pièce : data = { shaft, flight }). */
export const ARMORY_KINDS = L({ flight: 'Empennage', shaft: 'Tige', mono: 'Monobloc', point: 'Pointe', barrel: 'Fût' });
const ARMORY_MAX = 200;

/** Contenu d'une pièce de rechange nettoyé (champs inconnus ou hors bornes retirés), ou null s'il est vide. */
function cleanSpareData(kind, raw) {
  if (kind === 'mono') {
    const shaft = cleanPiece('shaft', raw && raw.shaft);
    const flight = cleanPiece('flight', raw && raw.flight);
    if (!shaft || !flight) return null;
    return { shaft: { ...shaft, system: 'monobloc', type: 'fixe' }, flight };
  }
  return cleanPiece(kind, raw);
}

/** Réglage `armory` tel qu'enregistré (pur) : { parts } toujours, sans doublon d'identifiant, quantité entière de 0 à 99. */
export function armoryRecord(raw) {
  const list = isObj(raw) && Array.isArray(raw.parts) ? raw.parts : [];
  const seen = new Set();
  const parts = [];
  for (const x of list) {
    if (!isObj(x) || typeof x.id !== 'string' || !x.id || x.id.length > 200 || seen.has(x.id) || !Object.hasOwn(ARMORY_KINDS, x.kind)) continue;
    const data = cleanSpareData(x.kind, x.data);
    if (!data) continue;
    const q = Number(x.qty);
    seen.add(x.id);
    parts.push({ id: x.id, kind: x.kind, data, qty: Number.isFinite(q) ? Math.min(99, Math.max(0, Math.round(q))) : 1, createdAt: Number.isFinite(x.createdAt) ? x.createdAt : 0 });
    if (parts.length >= ARMORY_MAX) break;
  }
  return { parts };
}

/** Union par identifiant de deux réglages `armory` : celle d'ici (`local`) garde ses pièces telles quelles. */
export function armoryMerge(local, other) {
  const a = armoryRecord(local).parts;
  const have = new Set(a.map(x => x.id));
  return armoryRecord({ parts: [...a, ...armoryRecord(other).parts.filter(x => !have.has(x.id))] });
}

/** Valeurs de départ d'une pièce de rechange neuve (l'écran d'édition la complète). */
export const SPARE_DEFAULTS = L({
  flight: { shape: 'standard', microns: 100, material: 'polyester' },
  shaft: { system: 'separe', size: 'i', len: 41, material: 'nylon', type: 'fixe' },
  mono: { shaft: { system: 'monobloc', size: 'm', len: 48, material: 'poly', type: 'fixe' }, flight: { shape: 'standard' } },
  point: { type: 'acier', mount: 'fixe', profile: 'effilee', len: 32 },
  barrel: { shape: 'droit', balance: 'milieu', weight: 22, material: 'tungstene', tungsten: 90 },
});

/** Pièce d'un jeu, au format `data` d'une pièce de rechange (copie), ou null si le jeu n'a pas cette pièce. */
export function pieceOfSet(set, kind) {
  const p = partsOf(set);
  const copy = v => (v ? JSON.parse(JSON.stringify(v)) : null);
  if (kind === 'mono') return p.shaft && p.shaft.system === 'monobloc' && p.flight ? cleanSpareData('mono', { shaft: copy(p.shaft), flight: copy(p.flight) }) : null;
  if (kind === 'flight' && p.shaft && p.shaft.system === 'monobloc') return null;
  if (kind === 'shaft' && p.shaft && p.shaft.system === 'monobloc') return null;
  return copy(p[kind]);
}

/** Pièces (`parts`) d'un jeu une fois la pièce de rechange montée (le jeu n'est pas modifié). */
export function mountPiece(set, kind, data) {
  const parts = JSON.parse(JSON.stringify(partsOf(set)));
  const d = cleanSpareData(kind, data);
  if (!d) return parts;
  if (kind === 'mono') { parts.shaft = d.shaft; parts.flight = d.flight; } else parts[kind] = d;
  return cleanParts(parts);
}

/** Jeu tel qu'envoyé à un ami : jeu nettoyé sans journal ni indicateur interne (il garde nom, marque, pièces et anciens champs), ou null. */
export function sharedSet(x) {
  const r = dartSetRecord(x);
  if (!r) return null;
  const { log, weightGuess, ...rest } = r; // eslint-disable-line no-unused-vars
  return rest;
}

/**
 * Jeu à enregistrer une fois la pièce de rechange (`kind`, `data`) montée, avec ses lignes de journal ; null si la pièce est déjà
 * montée (rien à écrire). Monter un fût remet le poids du fût à « vérifié » (weightGuess retiré).
 */
export function mountOnSet(set, kind, data, at) {
  const prev = dartSetRecord(set);
  if (!prev) return null;
  const cur = pieceOfSet(prev, kind);
  if (cur && partsEqual(kind, cur, data)) return null;
  const next = { ...prev, parts: mountPiece(prev, kind, data), v: 2 };
  if (kind === 'barrel') next.weightGuess = false;
  const first = { at, part: kind === 'mono' ? 'shaft' : kind, text: `${ARMORY_KINDS[kind]} : pièce de rechange montée` };
  return { ...next, log: [...(prev.log || []), first, ...logChanges(prev, next, at)] };
}
