// Strela — écran du Killer « tableau à la craie » (0.38.0, docs/killer-craie.md) : dessins (cœur, tête de mort, armes) et
// animations (arme qui tire dans les cœurs, cœurs brisés, gain, revolver du passage killer, alerte d'élimination).
// Mécanique : Web Animations API (element.animate) sur des éléments posés dans la ligne du joueur (`.kfx`) ou dans un
// calque plein écran ; couleurs par jetons CSS seulement. Aucune fonction ne lève : si la ligne a été redessinée entre
// temps, l'animation s'arrête (promesse résolue). Les sons passent par feedback.js (`sound`), choisis ici par arme.
import { sound } from './feedback.js';
import { buzz, BUZZ } from './nav.js';

const NS = 'http://www.w3.org/2000/svg';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ------------------------------------------------------------------ dessins
export const HEART = 'M50 88 L14 52 L14 30 L28 16 L42 16 L50 26 L58 16 L72 16 L86 30 L86 52 Z';
export const SKULL = 'M20 10 H80 L90 24 V58 L78 66 V88 H22 V66 L10 58 V24 Z M28 32 H44 V50 H28 Z M56 32 H72 V50 H56 Z M44 62 L50 52 L56 62 Z M34 74 H40 V88 H34 Z M47 74 H53 V88 H47 Z M60 74 H66 V88 H60 Z';
const BURST = 'M50 0 L58 34 L92 18 L66 44 L100 52 L64 60 L84 92 L52 68 L42 100 L38 66 L6 84 L30 56 L0 44 L34 38 L14 8 L44 30 Z';
const DART = 'M0 8 L9 6.6 V9.4 Z M9 6 H15 V10 H9 Z M15 5 H33 V11 H15 Z M33 6.6 H43 V9.4 H33 Z M43 8 L52 1 H64 L57 8 L64 15 H52 Z';

/** Les dix armes : v = nombre de vies qu'elles retirent (1, 2 ou 3). */
export const WEAPONS = Object.freeze([
  { k: 'revolver', n: 'REVOLVER', v: 1, d: 'M16 9 L22 9 L24 13 L112 13 L112 20 L66 20 L64 30 L52 30 L48 27 L42 27 L32 47 L13 47 L21 27 L15 21 Z M42 10 H66 V30 H42 Z M48 27 L48 36 L38 36 L38 33 L44 33 L44 27 Z' },
  { k: 'pistolet', n: 'PISTOLET', v: 1, d: 'M14 11 H104 V22 H14 Z M18 22 H40 L35 47 H13 Z M42 22 L50 22 L50 32 L40 32 L40 29 L46 29 L46 25 L42 25 Z M98 9 H102 V11 H98 Z' },
  { k: 'derringer', n: 'DERRINGER', v: 1, d: 'M34 15 H92 V21 H34 Z M34 22 H92 V28 H34 Z M34 28 H48 L44 44 H30 Z M30 13 L36 9 L38 15 Z M50 28 L54 28 L54 35 L48 35 Z' },
  { k: 'magnum', n: 'MAGNUM', v: 1, d: 'M10 11 L16 11 L18 14 L118 14 L118 22 L60 22 L58 31 L46 31 L42 28 L36 28 L26 47 L8 47 L15 28 L9 22 Z M36 10 H60 V31 H36 Z M66 10 H116 V14 H66 Z' },
  { k: 'pompe', n: 'FUSIL À POMPE', v: 2, d: 'M2 22 L24 15 L42 15 L42 26 L24 28 L4 36 Z M42 13 H72 V27 H42 Z M72 14 H118 V19 H72 Z M72 21 H112 V25 H72 Z M80 19 H100 V29 H80 Z M50 27 L56 27 L56 33 L48 33 Z' },
  { k: 'doublecanon', n: 'DOUBLE CANON', v: 2, d: 'M2 24 L26 16 L46 16 L46 28 L28 30 L4 38 Z M46 14 H118 V19 H46 Z M46 20 H118 V25 H46 Z M52 25 L58 25 L58 32 L50 32 Z M40 12 L46 8 L48 14 Z' },
  { k: 'winchester', n: 'WINCHESTER', v: 2, d: 'M2 22 L22 16 L40 16 L40 25 L24 27 L4 35 Z M40 14 H62 V26 H40 Z M62 15 H118 V19 H62 Z M62 20 H104 V24 H62 Z M42 26 L60 26 L60 38 L40 38 L40 34 L56 34 L56 30 L42 30 Z' },
  { k: 'gatling', n: 'GATLING', v: 3, d: 'M30 12 H112 V16 H30 Z M30 17 H112 V21 H30 Z M30 22 H112 V26 H30 Z M24 9 H34 V29 H24 Z M10 15 H24 V23 H10 Z M4 17 L10 17 L10 21 L4 27 Z M40 29 L28 48 H34 L44 31 Z M52 29 L64 48 H58 L48 31 Z M26 4 H40 V9 H26 Z' },
  { k: 'thompson', n: 'MITRAILLETTE', v: 3, d: 'M2 18 L20 14 L38 14 L38 24 L20 24 L4 30 Z M38 12 H76 V24 H38 Z M76 15 H112 V20 H76 Z M80 12 H100 V15 H80 Z M48 24 L56 24 L56 28 L60 26 L68 30 L68 38 L60 42 L52 42 L44 38 L44 30 Z M70 24 H80 L78 36 H68 Z' },
  { k: 'bazooka', n: 'BAZOOKA', v: 3, d: 'M8 14 H112 V28 H8 Z M2 11 H10 V31 H2 Z M110 12 H118 V30 H110 Z M40 28 H50 L46 44 H36 Z M64 28 H72 L70 40 H62 Z M52 8 H62 V14 H52 Z' },
]);

/** Cœur : plein (noir, rouge chez un killer) ou vide (pointillés). Couleurs dans app.css (.hp). */
export const heartSvg = (full, red) => `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="hp${full ? ' full' : ''}${red ? ' red' : ''}" d="${HEART}"/></svg>`;
export const skullSvg = sz => `<svg viewBox="0 0 100 100" width="${sz}" height="${sz}" aria-hidden="true"><path d="${SKULL}" fill="currentColor" fill-rule="evenodd"/></svg>`;
/** Revolver (étiquette KILLER / TIRE), tourné vers la gauche comme sur la maquette. */
export const gunTag = sz => `<svg viewBox="0 0 120 50" width="${Math.round(sz * 2.4)}" height="${sz}" style="transform:scaleX(-1)" aria-hidden="true"><path d="${WEAPONS[0].d}" fill="currentColor"/></svg>`;
/** Cœur et flèche (étiquette DONNE). */
export const giveTag = sz => `<svg viewBox="0 0 130 100" width="${Math.round(sz * 1.3)}" height="${sz}" aria-hidden="true"><path d="${HEART}" fill="currentColor"/><path d="M84 44 H108 V32 L128 50 L108 68 V56 H84 Z" fill="currentColor"/></svg>`;
export const dartSvg = '<svg viewBox="0 0 64 16" width="46" height="12" aria-hidden="true"><path d="' + DART + '" fill="currentColor"/></svg>';
const gunSvg = (w, h) => `<svg viewBox="0 0 120 50" style="height:${h}px;width:${h * 2.4}px;transform:scaleX(-1);overflow:visible" aria-hidden="true"><path d="${w.d}" fill="currentColor"/></svg>`;
const burst = sz => `<svg viewBox="0 0 100 100" width="${sz}" height="${sz}" style="overflow:visible" aria-hidden="true"><path d="${BURST}" fill="var(--red)"/><path d="${BURST}" fill="var(--red-ink)" transform="translate(30 30) scale(.4)"/></svg>`;

/** Arme tirée au hasard pour k vies perdues (1 à 3), jamais deux fois la même d'affilée (`last` : mémoire par palier). */
export function pickWeapon(k, last = {}, rnd = Math.random) {
  const v = Math.max(1, Math.min(3, k));
  const list = WEAPONS.filter(w => w.v === v);
  let w;
  do { w = list[Math.floor(rnd() * list.length)]; } while (list.length > 1 && w.k === last[v]);
  last[v] = w.k;
  return w;
}

/** Son de chaque arme (feedback.js › SOUNDS, familles et réglage Sons respectés). */
const WEAPON_SOUND = { pompe: 'kc-pompe', doublecanon: 'kc-fusil', winchester: 'kc-fusil', gatling: 'kc-rafale', thompson: 'kc-rafale', bazooka: 'kc-bazooka' };
export const weaponSound = w => WEAPON_SOUND[w.k] || 'kc-pistolet';

// ------------------------------------------------------------------ aides
const rowOf = rank => document.querySelector(`[data-krow="${rank}"]`);
const heartsOf = r => [...r.querySelectorAll('.lives .c')];

/** Texte flottant (« −2 », « +1 ») au-dessus d'une case de la ligne. */
function floatTxt(r, el, txt, red) {
  if (!r || !el) return;
  const R = r.getBoundingClientRect(), C = el.getBoundingClientRect();
  const s = document.createElement('span');
  s.className = `kfl${red ? ' r' : ''}`;
  s.textContent = txt;
  s.style.left = `${C.left - R.left + C.width / 2 - 16}px`;
  s.style.top = `${C.top - R.top - 8}px`;
  r.append(s);
  setTimeout(() => s.remove(), 1000);
}

/** Cœurs touchés : deux moitiés qui tombent et une étincelle. */
function hitHearts(targets, red, w) {
  targets.forEach(c => {
    c.classList.add('kshot');
    const half = (cls, dx, dy, rot) => {
      const s = document.createElement('span');
      s.className = `khv ${cls}`;
      s.innerHTML = heartSvg(true, red);
      c.append(s);
      s.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx / 3}px,${dy / 4}px) rotate(${rot / 3}deg)`, opacity: 1, offset: 0.25 },
        { transform: `translate(${dx}px,${dy}px) rotate(${rot}deg)`, opacity: 0 }], { duration: 650, easing: 'ease-in', fill: 'both' });
    };
    half('l', -16, 46, -50);
    half('r', 18, 50, 55);
    const b = document.createElement('span');
    b.className = 'khv';
    b.innerHTML = burst(w.k === 'bazooka' ? 50 : 34);
    c.append(b);
    b.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.2)', opacity: 0 }], { duration: 420, fill: 'both' });
  });
}

/**
 * Une arme tire dans les cœurs de la ligne `rank` : k vies perdues sur n (avant la perte), `red` = killer avant le coup.
 * `animate` faux : pas d'animation, seulement le son et la vibration (l'effet s'applique tout de suite côté appelant).
 */
export async function shotFx(rank, { n, k, red, w, animate }) {
  sound(weaponSound(w), { step: k });
  buzz(w.v === 3 ? [40, 30, 40, 30, 120] : 60);
  if (!animate) return;
  const r = rowOf(rank);
  const fx = r && r.querySelector('.kfx');
  if (!fx) return;
  const cs = heartsOf(r);
  const live = Math.max(0, n);
  const targets = live > 0 ? cs.slice(Math.max(0, live - k), live) : cs.slice(0, 1);
  if (!targets.length) return;
  const R = r.getBoundingClientRect();
  const g = document.createElement('div');
  g.className = 'kgn';
  g.innerHTML = gunSvg(w, w.v === 1 ? 26 : 36);
  g.style.right = '70px';
  g.style.top = '2px';
  fx.append(g);
  g.animate([{ transform: 'translateX(90px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out', fill: 'both' });
  await sleep(w.k === 'bazooka' ? 260 : 240);
  const G = g.getBoundingClientRect();
  const mx = G.left - R.left + 2, my = G.top - R.top + G.height * 0.34;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'tr');
  fx.append(svg);
  const flash = () => {
    const f = document.createElement('div');
    f.className = 'kgn';
    f.innerHTML = burst(34);
    f.style.left = `${mx - 30}px`;
    f.style.top = `${my - 17}px`;
    fx.append(f);
    f.animate([{ transform: 'scale(.4)', opacity: 1 }, { transform: 'scale(1.2)', opacity: 0 }], { duration: 180, fill: 'both' });
    setTimeout(() => f.remove(), 200);
  };
  const recoil = () => g.animate([{ transform: 'none' }, { transform: 'translateX(10px) rotate(-6deg)' }, { transform: 'none' }], { duration: 160 });
  const centers = targets.map(c => { const C = c.getBoundingClientRect(); return [C.left - R.left + C.width / 2, C.top - R.top + C.height / 2]; });
  const line = (x, y, dash, wdt) => {
    const l = document.createElementNS(NS, 'line');
    Object.entries({ x1: mx, y1: my, x2: x, y2: y, 'stroke-width': wdt, 'stroke-dasharray': dash }).forEach(([a, b]) => l.setAttribute(a, b));
    l.style.stroke = 'var(--red)';
    svg.append(l);
    l.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'both' });
    setTimeout(() => l.remove(), 280);
  };
  if (w.k === 'bazooka') {
    flash(); recoil();
    const [tx, ty] = centers[Math.floor(centers.length / 2)];
    const rk = document.createElement('div');
    rk.className = 'kgn';
    rk.innerHTML = '<svg width="40" height="12" viewBox="0 0 40 12" aria-hidden="true"><rect x="10" y="3" width="30" height="6" fill="var(--fg)"/><path d="M10 0 L0 6 L10 12 Z" fill="var(--fg)"/><rect x="36" y="1" width="4" height="10" fill="var(--red)"/></svg>';
    rk.style.left = `${mx - 40}px`;
    rk.style.top = `${my - 6}px`;
    fx.append(rk);
    await rk.animate([{ transform: 'none' }, { transform: `translate(${tx - mx + 20}px,${ty - my}px)` }], { duration: 320, easing: 'ease-in', fill: 'both' }).finished;
    rk.remove();
    const ex = document.createElement('div');
    ex.className = 'kgn';
    ex.innerHTML = burst(130);
    ex.style.left = `${tx - 65}px`;
    ex.style.top = `${ty - 65}px`;
    fx.append(ex);
    ex.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0.9, offset: 0.5 }, { transform: 'scale(1.6)', opacity: 0 }], { duration: 600, fill: 'both' });
    r.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 220, iterations: 2 });
    hitHearts(targets, red, w);
  } else if (w.v === 3) {
    const shots = Math.max(6, k * 3);
    for (let i = 0; i < shots; i++) {
      flash(); recoil();
      const [x, y] = centers[i % centers.length];
      line(x, y + (Math.random() * 10 - 5), '10 6', 2.5);
      if (i === shots - 1) hitHearts(targets, red, w);
      await sleep(70);
    }
  } else if (w.v === 2) {
    flash(); recoil();
    centers.forEach(([x, y]) => { for (let j = -2; j <= 2; j++) line(x, y + j * 7, '4 5', 1.5); });
    hitHearts(targets, red, w);
  } else {
    flash(); recoil();
    centers.forEach(([x, y]) => line(x, y, '', 2.5));
    hitHearts(targets, red, w);
  }
  floatTxt(r, targets[0], `−${k}`, true);
  await sleep(520);
  await g.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(90px)', opacity: 0 }], { duration: 220, fill: 'both' }).finished;
}

/** Gain : les cœurs gagnés jaillissent, « +k » ; si le joueur devient killer, son revolver glisse. À appeler après le rendu du nouvel état. */
export function gainFx(rank, { before, k, becameKiller, animate }) {
  sound('kc-gain', { step: k });
  buzz(30);
  if (!animate) return;
  const r = rowOf(rank);
  if (!r) return;
  const cs = heartsOf(r);
  const from = Math.max(0, before);
  cs.slice(from, from + k).forEach((c, i) => {
    c.classList.add('kpop');
    c.style.animationDelay = `${i * 110}ms`;
    const s = c.querySelector('svg');
    if (s) s.style.animationDelay = `${i * 110}ms`;
  });
  const last = cs[Math.min(cs.length - 1, from + k - 1)];
  if (last) floatTxt(r, last, `+${k}`, false);
  if (becameKiller) r.classList.add('newkill');
}

/** Alerte d'élimination plein écran : se ferme à l'appui ou après 2,2 s (statique sans animations). */
export function showAlert({ name, num, weapon, animate, ms = 2200 }) {
  return new Promise(res => {
    const d = document.createElement('div');
    d.className = `kalert${animate ? '' : ' still'}`;
    d.setAttribute('role', 'alert');
    const box = document.createElement('div');
    box.innerHTML = `${skullSvg(84)}<div class="t">ÉLIMINÉ</div><div class="nm"></div><div class="by"></div>`;
    box.querySelector('.nm').textContent = String(name).toUpperCase();
    box.querySelector('.by').textContent = `N° ${num}${weapon ? ` · ${weapon}` : ''} · TOUCHE POUR CONTINUER`;
    d.append(box);
    let done = false;
    const close = () => { if (done) return; done = true; d.remove(); res(); };
    d.addEventListener('click', e => { e.stopPropagation(); close(); });
    document.body.append(d);
    setTimeout(close, ms);
  });
}

/** Son et vibration d'une élimination. */
export function outFx() {
  sound('kc-out');
  buzz(BUZZ.bust);
}
