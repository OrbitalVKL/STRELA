#!/usr/bin/env node
// Simulateur du boîtier de comptage : un faux Board Manager d'Autodarts sur le port 3180 du réseau local, pour essayer
// la touche AUTO de Strela sans caméras. Se lance sur n'importe quel ordinateur du même Wi-Fi que le téléphone :
//   node poste/simulateur.mjs [--forme 2.0|2.1] [--port 3180] [--demo] [--local]
// Puis on tape des fléchettes au clavier (T20, D16, 25, BULL, 0…), « r » pour le retrait. Rien n'est écrit sur le disque.
// Moteur du faux boîtier : tools/lib/autodarts-sim.mjs (le même que les tests).
import os from 'node:os';
import readline from 'node:readline';
import { startAutodartsSim } from '../tools/lib/autodarts-sim.mjs';
import { parseDart, formatDart } from '../src/engine/darts.js';
import { dartPoint } from '../src/engine/board.js';
import { AD_RADIUS } from '../src/engine/autoscore.js';

const AIDE = `
Commandes (puis Entrée) :
  T20  D16  S5  5  25  BULL  0    une fléchette plantée (0 = à côté)
  r                               retrait des fléchettes (la cible se vide)
  corrige 2 T19                   Autodarts corrige la 2e fléchette de la volée
  demo                            joue tout seul (une volée toutes les ~8 s) ; « demo » encore pour arrêter
  forme 2.0 | forme 2.1           change la forme des données envoyées
  coupe | remet                   simule une panne du boîtier puis son retour
  etat                            ce que le boîtier envoie en ce moment
  aide                            cette aide ;  q  pour quitter
`;

/** Arguments de la ligne de commande → réglages. */
export function parseArgs(argv) {
  const o = { shape: '2.0', port: 3180, demo: false, host: '0.0.0.0' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--forme' || a === '--shape') o.shape = argv[++i];
    else if (a.startsWith('--forme=')) o.shape = a.slice(8);
    else if (a === '--port') o.port = Number(argv[++i]);
    else if (a.startsWith('--port=')) o.port = Number(a.slice(7));
    else if (a === '--demo') o.demo = true;
    else if (a === '--local') o.host = '127.0.0.1';
    else if (a === '--aide' || a === '-h' || a === '--help') o.help = true;
    else throw new Error(`option inconnue : ${a}`);
  }
  if (!['2.0', '2.1'].includes(o.shape)) throw new Error('forme : 2.0 ou 2.1');
  if (!Number.isInteger(o.port) || o.port < 0 || o.port > 65535) throw new Error('port invalide');
  return o;
}

/** Notation tapée → nom du faux boîtier ('T20', 'Bull', '25', 'Out') et point au repère d'Autodarts (y vers le 20). */
export function dartFromText(text, jitter = 0) {
  const t = String(text).trim().toUpperCase();
  const dart = t === 'RATE' || t === 'RATÉ' || t === 'OUT' ? parseDart('0') : parseDart(t);
  if (!dart) return null;
  const f = formatDart(dart);
  const name = f === '50' ? 'Bull' : f === '0' ? 'Out' : f;
  const p = dartPoint(dart);
  if (!p) return { name, coords: { x: 1.2 * AD_RADIUS, y: 0 } };
  const j = () => (Math.random() - 0.5) * jitter;
  return { name, coords: { x: round((p[0] + j()) * AD_RADIUS), y: round(-(p[1] + j()) * AD_RADIUS) } };
}
const round = v => Math.round(v * 10000) / 10000;

/** Adresses IPv4 du réseau local de cette machine (à taper dans Strela). */
export function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const n of list ?? []) {
    if (n.family === 'IPv4' && !n.internal) out.push(n.address);
  }
  return out;
}

const DEMO_DARTS = ['T20', 'S20', 'S1', 'S5', 'T19', 'S19', 'D16', 'S7', 'T20', '25', 'BULL', '0', 'S18', 'D20', 'S3'];

async function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  if (o.help) { console.log('node poste/simulateur.mjs [--forme 2.0|2.1] [--port 3180] [--demo] [--local]' + AIDE); return; }
  let sim;
  try { sim = await startAutodartsSim({ shape: o.shape, version: o.shape === '2.1' ? '2.1.1-simulateur' : '2.0.2-simulateur', host: o.host, port: o.port }); }
  catch (e) {
    console.error(e.code === 'EADDRINUSE' ? `Le port ${o.port} est déjà pris (Autodarts tourne déjà ici ?). Essaie --port 3181.` : e.message);
    process.exit(1);
  }
  console.log(`SIMULATEUR DU BOÎTIER prêt (forme ${sim.shape}, port ${sim.port}).`);
  const ips = o.host === '127.0.0.1' ? ['127.0.0.1'] : lanAddresses();
  if (ips.length) console.log(`Dans Strela › Réglages › Comptage auto, tape : ${ips.map(ip => `${ip}:${sim.port}`).join('  ou  ')}`);
  else console.log('Aucune adresse réseau trouvée : branche cet ordinateur au Wi-Fi.');
  console.log(AIDE);

  let demo = null;
  const say = m => { readline.clearLine(process.stdout, 0); readline.cursorTo(process.stdout, 0); console.log(m); rl.prompt(true); };
  const plant = (txt, quiet) => {
    const d = dartFromText(txt, 0.03);
    if (!d) { say(`« ${txt} » : fléchette inconnue (aide : « aide »)`); return; }
    if (sim.throws.length >= 3) { say('Déjà 3 fléchettes plantées : fais d\'abord le retrait (« r »).'); return; }
    sim.throw(d.name, d.coords);
    if (!quiet) say(`→ ${d.name} (${sim.throws.length}/3)`);
  };
  const startDemo = () => {
    let step = 0;
    demo = setInterval(() => {
      step++;
      if (step % 4 === 0) { sim.takeout('start'); setTimeout(() => sim.takeout('finish'), 1200); say('démo : retrait'); return; }
      const t = DEMO_DARTS[Math.floor(Math.random() * DEMO_DARTS.length)];
      plant(t, true); say(`démo : ${t}`);
    }, 2000);
  };

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: 'boîtier> ' });
  if (o.demo) startDemo();
  rl.prompt();
  rl.on('line', line => {
    const [cmd, ...rest] = line.trim().split(/\s+/);
    const c = (cmd ?? '').toLowerCase();
    if (!c) { rl.prompt(); return; }
    if (c === 'q' || c === 'quitter' || c === 'exit') { quit = true; rl.close(); return; }
    if (c === 'aide' || c === '?') say(AIDE);
    else if (c === 'r' || c === 'retrait') { sim.takeout('start'); setTimeout(() => { sim.takeout('finish'); say('→ cible vide'); }, 800); say('→ retrait en cours…'); }
    else if (c === 'corrige') {
      const i = Number(rest[0]) - 1, d = dartFromText(rest[1] ?? '', 0.03);
      if (!(i >= 0 && i < sim.throws.length) || !d) say('Exemple : corrige 2 T19 (la 2e fléchette devient T19)');
      else { sim.revise(i, d.name, d.coords); say(`→ fléchette ${i + 1} corrigée en ${d.name}`); }
    }
    else if (c === 'demo' || c === 'démo') { if (demo) { clearInterval(demo); demo = null; say('démo arrêtée'); } else { startDemo(); say('démo lancée'); } }
    else if (c === 'forme') { if (['2.0', '2.1'].includes(rest[0])) { sim.setShape(rest[0]); say(`→ forme ${rest[0]}`); } else say('forme 2.0 ou forme 2.1'); }
    else if (c === 'coupe') { sim.down(); say('→ boîtier coupé (Strela doit afficher PERDUE)'); }
    else if (c === 'remet') { sim.up(); say('→ boîtier revenu'); }
    else if (c === 'etat' || c === 'état') {
      fetch(`${sim.url}/api/state`).then(r => r.text()).then(t => say(t), e => say(`(pas de réponse : ${e.message})`));
    }
    else plant(cmd);
    rl.prompt();
  });
  let quit = false;
  const stop = async () => { if (demo) clearInterval(demo); await sim.close(); console.log('\nSimulateur arrêté.'); process.exit(0); };
  // Sans clavier (lancé en arrière-plan), la démo continue jusqu'à Ctrl+C ; sinon la fin de l'entrée arrête tout.
  rl.on('close', () => { if (quit || !demo) stop(); });
  process.on('SIGINT', stop);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('simulateur.mjs')) main();
