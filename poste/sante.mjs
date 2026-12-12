#!/usr/bin/env node
// Contrôle de santé du boîtier de comptage (laptop Ubuntu ou Raspberry Pi) : caméras vues, Autodarts lancé et démarré tout
// seul, API qui répond sous une forme que Strela sait lire, adresse à taper dans Strela. Installé par poste/installer.sh
// sous le nom `strela-sante`. Ne modifie rien (seul --fleches écrit un fichier de diagnostic dans le dossier personnel).
//   strela-sante                    tout le contrôle
//   strela-sante --fleches          en plus, attend des fléchettes et montre ce que Strela en lit (repère, rayon)
//   strela-sante --hote 192.168.1.20:3180 --sans-systeme    seulement l'API d'un autre boîtier (ou du simulateur)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { readState, AD_RADIUS } from '../src/engine/autoscore.js';
import { formatDart } from '../src/engine/darts.js';
import { OFF_R } from '../src/engine/board.js';

export const CONF = '/etc/strela-poste.conf';

export function parseArgs(argv) {
  const o = { host: '127.0.0.1:3180', system: true, darts: false, wait: 90, sys: '/sys', conf: CONF };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--hote' || a === '--host') o.host = argv[++i];
    else if (a === '--sans-systeme') o.system = false;
    else if (a === '--fleches') o.darts = true;
    else if (a === '--attente') { o.wait = Number(argv[++i]); if (!(o.wait > 0)) throw new Error('--attente : un nombre de secondes'); }
    else if (a === '--sys') o.sys = argv[++i]; // tests : faux /sys
    else if (a === '--conf') o.conf = argv[++i]; // tests : faux fichier de réglages
    else if (a === '-h' || a === '--aide' || a === '--help') o.help = true;
    else throw new Error(`option inconnue : ${a}`);
  }
  if (!/^[\w.-]+(:\d{1,5})?$|^\[[0-9a-f:]+\](:\d{1,5})?$/i.test(o.host)) throw new Error(`adresse invalide : ${o.host}`);
  if (!/:\d+$/.test(o.host)) o.host += ':3180';
  return o;
}

/** Réglages écrits par l'installateur (CLE=valeur par ligne). */
export function readConf(file) {
  const out = {};
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = /^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
      if (m) out[m[1]] = m[2];
    }
  } catch { /* pas installé par l'installateur */ }
  return out;
}

/**
 * Caméras vues par Linux : une par appareil USB (une caméra UVC crée souvent deux /dev/video, seule celle d'index 0
 * filme). → [{ dev: 'video0', name, bus: '3' | null }]
 */
export function cameras(sys = '/sys') {
  const dir = path.join(sys, 'class/video4linux');
  let names = [];
  try { names = fs.readdirSync(dir).filter(n => /^video\d+$/.test(n)); } catch { return []; }
  names.sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
  const out = [];
  for (const n of names) {
    const base = path.join(dir, n);
    const read = f => { try { return fs.readFileSync(path.join(base, f), 'utf8').trim(); } catch { return null; } };
    const index = read('index');
    if (index !== null && index !== '0') continue;
    let real = '';
    try { real = fs.realpathSync(path.join(base, 'device')); } catch { /* pas d'appareil */ }
    if (real && !/\/usb\d+\//.test(real)) continue; // caméras internes non USB (décodeurs du Pi, etc.)
    // Webcam intégrée du laptop : appareil USB « fixe » (dossier de l'appareil, parent de l'interface), ou nom « Integrated ».
    const removable = (() => { try { return fs.readFileSync(path.join(path.dirname(real), 'removable'), 'utf8').trim(); } catch { return null; } })();
    if (removable === 'fixed' || /integrated/i.test(read('name') ?? '')) continue;
    const bus = /\/usb(\d+)\//.exec(real)?.[1] ?? null;
    out.push({ dev: n, name: read('name') ?? n, bus });
  }
  return out;
}

function run(cmd, args) {
  try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).trim(); }
  catch (e) { return e.stdout ? String(e.stdout).trim() : null; }
}

async function get(url, ms = 2000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, redirect: 'error' });
    const text = await r.text();
    return { ok: r.ok, status: r.status, text, cors: r.headers.get('access-control-allow-origin') };
  } finally { clearTimeout(t); }
}

/** Interroge l'API du Board Manager et dit si Strela sait la lire. */
export async function checkApi(host) {
  const base = `http://${host}`;
  const res = { base, reachable: false, shape: null, version: null, darts: [], raw: null, cors: null, error: null };
  try {
    const r = await get(`${base}/api/state`);
    res.reachable = true;
    res.cors = r.cors;
    if (!r.ok) { res.error = `réponse ${r.status}`; return res; }
    try { res.raw = JSON.parse(r.text); } catch { res.error = 'réponse illisible (pas du JSON)'; res.shape = 'unknown'; return res; }
    const s = readState(res.raw);
    res.shape = s.shape;
    res.darts = s.darts;
    res.takeout = s.takeout;
  } catch (e) {
    res.error = e.name === 'AbortError' ? 'pas de réponse en 2 s' : (e.cause?.code ?? e.message);
    return res;
  }
  try { const v = await get(`${base}/api/version`, 1500); if (v.ok && v.text.length < 64) res.version = v.text.trim(); } catch { /* facultative */ }
  return res;
}

/** Une fléchette lue : ce que Strela comprend + le rayon brut (pour vérifier l'échelle AD_RADIUS sur le vrai matériel). */
export function describeThrow(raw, read) {
  const nested = raw && typeof raw.segment === 'object';
  const x = nested ? raw.coords?.x : raw?.coordsX, y = nested ? raw.coords?.y : raw?.coordsY;
  const r = Number.isFinite(x) && Number.isFinite(y) ? Math.hypot(x, y) : null;
  return {
    dart: formatDart(read.dart),
    x, y, radius: r == null ? null : Math.round(r * 1000) / 1000,
    strelaRadius: r == null ? null : Math.round((r / AD_RADIUS) * 1000) / 1000,
    kept: !!read.pos,
  };
}

const L = { ok: 'OK ', ko: '!! ', info: '   ' };

/** Tout le contrôle → { lines: [[kind, text]], fine, api }. */
export async function report(o) {
  const lines = [];
  const add = (k, t) => lines.push([k, t]);
  let fine = true;
  const conf = readConf(o.conf);
  if (o.system) {
    const model = (() => {
      for (const f of ['/proc/device-tree/model', '/sys/devices/virtual/dmi/id/product_name']) {
        try { return fs.readFileSync(f, 'utf8').replace(/\0/g, '').trim(); } catch { /* suivant */ }
      }
      return 'machine inconnue';
    })();
    add('info', `Machine : ${model} — nom « ${os.hostname()} »`);
    const isPi = /raspberry/i.test(model);
    const cams = cameras(o.sys);
    const buses = new Set(cams.map(c => c.bus).filter(Boolean));
    if (cams.length >= 3) add('ok', `${cams.length} caméras branchées (${cams.map(c => c.name).join(', ')})`);
    else { fine = false; add('ko', `${cams.length} caméra(s) vue(s) sur 3 : vérifie les câbles USB, puis débranche et rebranche chacune`); }
    if (cams.length >= 3 && buses.size < 2 && !isPi) add('info', 'Les 3 caméras passent par le même contrôleur USB : si une image saute, essaie un autre port');
    const svc = run('systemctl', ['--user', 'is-active', 'autodarts.service']);
    if (svc === 'active') add('ok', 'Autodarts tourne (service démarré tout seul)');
    else { fine = false; add('ko', `Autodarts ne tourne pas (service : ${svc ?? 'absent'}). Relance : systemctl --user restart autodarts`); }
    const linger = run('loginctl', ['show-user', os.userInfo().username, '--property=Linger']);
    if (linger === 'Linger=yes') add('ok', 'Démarrage sans ouvrir de session : oui');
    else { fine = false; add('ko', 'Autodarts ne démarrera pas seul après un redémarrage. Corrige : sudo loginctl enable-linger $USER'); }
    if (run('systemctl', ['is-active', 'avahi-daemon']) === 'active') add('ok', `Nom local publié : ${os.hostname()}.local`);
    else add('info', 'Nom local non publié (avahi-daemon arrêté) : utilise l\'adresse en chiffres');
    if (isPi) {
      const thr = run('vcgencmd', ['get_throttled']);
      const bits = thr && /0x([0-9a-f]+)/i.exec(thr) ? parseInt(/0x([0-9a-f]+)/i.exec(thr)[1], 16) : 0;
      if (bits & 0x50005) { fine = false; add('ko', 'Alimentation trop faible (sous-tension vue) : prends l\'alimentation officielle 27 W du Pi 5'); }
      else if (thr) add('ok', 'Alimentation correcte');
      const temp = (() => { try { return Number(fs.readFileSync('/sys/class/thermal/thermal_zone0/temp', 'utf8')) / 1000; } catch { return null; } })();
      if (temp != null) add(temp < 75 ? 'ok' : 'ko', `Température : ${Math.round(temp)} °C${temp < 75 ? '' : ' (trop chaud : ajoute le ventilateur officiel)'}`);
    }
  }
  const api = await checkApi(o.host);
  if (!api.reachable) { fine = false; add('ko', `Le boîtier ne répond pas sur ${o.host} (${api.error}). Autodarts démarre en ~20 s après l'allumage : réessaie.`); }
  else if (api.error && api.shape !== 'unknown') { fine = false; add('ko', `Le boîtier répond mal : ${api.error}`); }
  else if (api.shape === 'unknown') { fine = false; add('ko', 'Le boîtier répond, mais sous une forme que Strela ne connaît pas : envoie le fichier de diagnostic (strela-sante --fleches) pour qu\'on l\'ajoute'); }
  else {
    add('ok', `Le boîtier répond (forme ${api.shape}${api.version ? `, Autodarts ${api.version}` : ''}) et Strela sait le lire`);
    if (conf.AUTODARTS_VERSION && api.version && !api.version.startsWith(conf.AUTODARTS_VERSION)) {
      add('ko', `Autodarts est en ${api.version} au lieu de ${conf.AUTODARTS_VERSION} (version figée) : il a été mis à jour. Si la touche AUTO ne marche plus, réinstalle la version figée (voir le guide)`);
    }
    if (api.darts.length) add('info', `Fléchettes plantées en ce moment : ${api.darts.map(d => formatDart(d.dart)).join(' ')}`);
    else if (api.shape && !api.raw?.throws) add('info', 'Cible vide : pour vérifier la lecture des fléchettes, lance strela-sante --fleches');
  }
  if (o.system) {
    const ips = [];
    for (const list of Object.values(os.networkInterfaces())) for (const n of list ?? []) if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
    const port = o.host.split(':').pop();
    add('info', '');
    add('info', 'À taper dans Strela › Réglages › Comptage auto :');
    add('info', `    ${os.hostname()}.local:${port}`);
    for (const ip of ips) add('info', `    ou ${ip}:${port}   (si le nom ne marche pas)`);
    if (!ips.length) { fine = false; add('ko', 'Pas de réseau : branche le boîtier au Wi-Fi (voir le guide)'); }
  }
  return { lines, fine, api };
}

/** Attend des fléchettes et montre ce que Strela en lit ; écrit un fichier de diagnostic. */
async function watchDarts(o, out = console.log) {
  out('');
  out(`Plante des fléchettes (jusqu'à ${o.wait} s). Pour vérifier l'échelle : une au centre du 50, une dans le double 20 (D20), une dans le double 6.`);
  const seen = [];
  const samples = [];
  let shown = 0;
  const end = Date.now() + o.wait * 1000;
  while (Date.now() < end && seen.length < 3) {
    const api = await checkApi(o.host);
    if (api.raw) samples.push(api.raw);
    if (api.shape === 'unknown') { out('!! forme inconnue : rien ne peut être lu'); break; }
    const list = Array.isArray(api.raw?.throws) ? api.raw.throws : [];
    if (api.darts.length < shown) shown = 0; // retrait : nouvelle volée
    for (let i = shown; i < api.darts.length; i++, shown++) {
      const d = describeThrow(list[i], api.darts[i]);
      seen.push(d);
      const ring = d.strelaRadius == null ? 'sans position'
        : `point (${d.x}, ${d.y}), rayon brut ${d.radius} → ${d.strelaRadius} pour Strela (bord du double = 1, bord de la cible ≈ ${OFF_R})`;
      out(`${d.kept ? L.ok : L.ko}Fléchette ${i + 1} : ${d.dart} — ${ring}${d.kept || d.strelaRadius == null ? '' : ' — point jeté par Strela : l\'échelle n\'est pas la bonne'}`);
    }
    await new Promise(r => setTimeout(r, 300));
  }
  const file = path.join(os.homedir(), `strela-diagnostic-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  try {
    fs.writeFileSync(file, JSON.stringify({ host: o.host, at: new Date().toISOString(), seen, samples: samples.slice(-20) }, null, 2));
    out(`Diagnostic écrit : ${file}`);
  } catch (e) { out(`(diagnostic non écrit : ${e.message})`); }
  return seen;
}

async function main() {
  let o;
  try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  if (o.help) { console.log('strela-sante [--fleches] [--hote nom:port] [--sans-systeme] [--attente secondes]'); return; }
  console.log('CONTRÔLE DU BOÎTIER DE COMPTAGE');
  const { lines, fine } = await report(o);
  for (const [k, t] of lines) console.log(L[k] + t);
  console.log('');
  console.log(fine ? 'TOUT EST BON.' : 'À CORRIGER : voir les lignes marquées « !! ».');
  if (o.darts) await watchDarts(o);
  process.exitCode = fine ? 0 : 1;
}

if (process.argv[1]?.endsWith('sante.mjs')) main();
