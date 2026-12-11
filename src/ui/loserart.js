// Strela — les visuels du palmarès des loosers et de la forme selon les verres (0.36.0, docs/loosers-et-forme.md).
// Un seul jeu de dessins, deux sorties : `loserSvg(kind)` (écran : SVG, trait en `currentColor`, donc un jeton CSS) et
// `drawLoserArt(x, kind, X, Y, w, h, color)` (rapport : tracé canvas, `Path2D` sur les mêmes chaînes de tracé).
// Trait fin, angles droits. La moto renversée au fossé et la couronne sur le 1 reprennent les tracés des bandeaux du jeu
// (MOTO_SCENE / CROWN_SCENE de screens/game.js, dernière image) ; les autres sont nouveaux. Sans DOM ni dépendance.
//
// Un élément : { d } tracé ; f: remplissage plein ; dash: pointillé ; tf: { t: [x, y], r: degrés } ; ou { text, x, y }.
const circle = (cx, cy, r) => `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}`;

export const LOSER_ART = Object.freeze({
  // la moto renversée dans le fossé
  moto: { vb: [142, 20, 128, 56], items: [
    { d: 'M150 40H168L184 66H226L240 40H262' }, { d: 'M176 54L180 50M232 52L236 48M214 66V60M196 66V61' },
    { d: 'M-14 0A7 7 0 1 0 -13.99 0M16 0A7 7 0 1 0 16.01 0', tf: { t: [204, 40], r: 165 } },
    { d: 'M-14 0L-4 -9H10L16 0M-4 -9L2 0H10M10 -9L13 -16H17', tf: { t: [204, 40], r: 165 } },
    { d: 'M-2 -10L2 -22L9 -18L6 -10', tf: { t: [204, 40], r: 165 } },
    { d: 'M0 -28H7V-22H0Z', f: true, tf: { t: [204, 40], r: 165 } },
    { d: 'M190 56H194V60H190ZM204 50H207V53H204ZM218 56H222V60H218Z', f: true },
  ] },
  // la couronne posée sur le 1
  uns: { vb: [22, 2, 76, 72], items: [{ d: 'M38 30L40 10L52 22L60 6L68 22L80 10L82 30Z' }, { d: 'M38 35H82' }, { d: 'M52 46L62 40V72M52 72H72', w: 3 }] },
  // la fléchette qui passe au-dessus : la jauge éclate
  bust: { vb: [0, 0, 64, 44], items: [{ d: 'M4 40H22V22H4Z' }, { text: '4', x: 8, y: 36 }, { d: 'M26 36L52 10' }, { d: 'M52 10L46 11M52 10L51 16' }, { d: 'M26 36L24 30M26 36L32 38' }, { d: 'M56 6L62 2M57 12L63 13M50 4L49 0' }] },
  // trois volées qui descendent
  serie: { vb: [0, 0, 64, 44], items: [{ d: 'M4 10H16V40H4Z', f: true }, { d: 'M20 20H32V40H20Z', f: true }, { d: 'M36 30H48V40H36Z', f: true }, { d: 'M2 42H62' }, { d: 'M50 8L60 18M60 18V11M60 18H53' }] },
  // la jauge restée sous la barre des 20
  low: { vb: [0, 0, 64, 44], items: [{ d: 'M10 2H24V42H10Z' }, { d: 'M10 34H24V42H10Z', f: true }, { d: 'M6 28H28', dash: [3, 2] }, { text: '20', x: 32, y: 33 }] },
  // la fléchette plantée à côté de la cible
  zero: { vb: [0, 0, 64, 44], items: [{ d: circle(22, 22, 18) }, { d: circle(22, 22, 10) }, { d: circle(22, 22, 2.5), f: true }, { d: 'M48 30L60 18M60 18L54 18M60 18V24' }, { d: 'M46 32L44 38' }] },
  // la coupe à l'envers
  grand: { vb: [0, 0, 70, 50], items: [{ d: 'M25 3H45V8H25Z' }, { d: 'M35 8V16' }, { d: 'M27 16H43L50 44H20Z' }, { d: 'M23 26H13V36H21M47 26H57V36H49' }, { d: 'M8 47H62' }] },
  // le verre et le pic de forme
  verre: { vb: [0, 0, 64, 44], items: [{ d: 'M6 6H26L23 40H9Z' }, { d: 'M8 16H24' }, { d: 'M34 38L42 26L50 32L60 8' }, { d: 'M57 4H63V10H57Z', f: true }] },
});

/** Les catégories qui ont un dessin, dans l'ordre du palmarès (puis `grand` et `verre`). */
export const LOSER_ART_KEYS = Object.freeze(Object.keys(LOSER_ART));


/** Le dessin en SVG (écran) : classe `lo-ico` (styles dans assets/app.css : trait en currentColor, pas de couleur en dur). */
export function loserSvg(kind, cls = '') {
  const a = LOSER_ART[kind];
  if (!a) return '';
  const body = a.items.map(it => {
    if (it.text !== undefined) return `<text x="${it.x}" y="${it.y}">${it.text}</text>`;
    const at = [it.f ? 'class="f"' : '', it.dash ? `stroke-dasharray="${it.dash.join(' ')}"` : '', it.w ? `stroke-width="${it.w}"` : '',
      it.tf ? `transform="translate(${it.tf.t.join(' ')}) rotate(${it.tf.r})"` : ''].filter(Boolean).join(' ');
    return `<path ${at} d="${it.d}"/>`;
  }).join('');
  return `<svg class="lo-ico${cls ? ` ${cls}` : ''}" viewBox="${a.vb.join(' ')}" aria-hidden="true" focusable="false">${body}</svg>`;
}

/**
 * Le dessin sur un canvas, centré et à l'échelle dans la boîte (X, Y, w, h). `color` : trait et remplissages (le rouge du papier,
 * ou l'encre) ; `font` : famille de la police des petits chiffres. Rend le contexte comme il l'a reçu.
 */
export function drawLoserArt(x, kind, X, Y, w, h, color, font = '"Martian Mono", monospace') {
  const a = LOSER_ART[kind];
  if (!a) return;
  const [vx, vy, vw, vh] = a.vb;
  const s = Math.min(w / vw, h / vh);
  x.save();
  x.translate(X + (w - vw * s) / 2 - vx * s, Y + (h - vh * s) / 2 - vy * s);
  x.scale(s, s);
  x.strokeStyle = color; x.fillStyle = color; x.lineWidth = 2.2; x.lineCap = 'butt'; x.lineJoin = 'miter';
  for (const it of a.items) {
    if (it.text !== undefined) { x.font = `800 13px ${font}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(it.text, it.x, it.y); continue; }
    x.save();
    if (it.tf) { x.translate(it.tf.t[0], it.tf.t[1]); x.rotate((it.tf.r * Math.PI) / 180); }
    x.setLineDash(it.dash || []);
    x.lineWidth = it.w || 2.2;
    const p = new Path2D(it.d);
    if (it.f) x.fill(p);
    x.stroke(p); // comme le SVG : un tracé plein garde aussi son trait
    x.restore();
  }
  x.restore();
}
