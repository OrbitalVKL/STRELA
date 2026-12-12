// Boîtier de comptage (poste/) : installateur en mode essai, simulateur du boîtier, contrôle de santé.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startAutodartsSim } from '../tools/lib/autodarts-sim.mjs';
import { parseArgs as simArgs, dartFromText } from '../poste/simulateur.mjs';
import { parseArgs as santeArgs, cameras, checkApi, report, describeThrow, readConf } from '../poste/sante.mjs';
import { readState } from '../src/engine/autoscore.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INSTALLER = path.join(ROOT, 'poste/installer.sh');

// Un faux sudo qui note chaque appel : le mode essai ne doit jamais l'appeler.
function fakeBin() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'strela-bin-'));
  const log = path.join(dir, 'appels.txt');
  for (const cmd of ['sudo', 'apt-get', 'systemctl', 'curl', 'hostnamectl', 'loginctl']) {
    fs.writeFileSync(path.join(dir, cmd), `#!/bin/sh\necho "${cmd} $*" >> "${log}"\nexit 1\n`, { mode: 0o755 });
  }
  return { dir, log };
}
const installer = (args, env = {}) => {
  const fb = fakeBin();
  const r = spawnSync('bash', [INSTALLER, ...args], { encoding: 'utf8', env: { ...process.env, PATH: `${fb.dir}:${process.env.PATH}`, ...env } });
  return { ...r, calls: fs.existsSync(fb.log) ? fs.readFileSync(fb.log, 'utf8') : '' };
};

test('installateur : syntaxe bash valide', () => {
  const r = spawnSync('bash', ['-n', INSTALLER], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('installateur en mode essai (PC) : montre toutes les étapes, ne lance rien', () => {
  const r = installer(['--essai', '--source', ROOT], { STRELA_MODELE: 'Latitude 7490' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(r.calls, '', 'aucune commande du système ne doit être lancée en essai');
  for (const s of ['1/8', '2/8', '3/8', '4/8', '5/8', '6/8', '7/8', '8/8']) assert.match(r.stdout, new RegExp(s));
  assert.match(r.stdout, /\[essai\] sudo hostnamectl set-hostname strela-cible/);
  assert.match(r.stdout, /--headless --version 2\.1\.1/);
  assert.match(r.stdout, /HandleLidSwitch=ignore/);
  assert.match(r.stdout, /ExecStart=.*autodarts run/);
  assert.match(r.stdout, /enable-linger/);
  assert.match(r.stdout, /strela-cible\.local:3180/);
  assert.doesNotMatch(r.stdout, /usb_max_current_enable/);
});

test('installateur en mode essai (Raspberry Pi 5) : courant USB, autre nom, autre version', () => {
  const r = installer(['--essai', '--source', ROOT, '--nom', 'cible-salon', '--version', 'v2.0.2'], { STRELA_MODELE: 'Raspberry Pi 5 Model B Rev 1.0' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(r.calls, '');
  assert.match(r.stdout, /usb_max_current_enable=1/);
  assert.match(r.stdout, /--version 2\.0\.2/);
  assert.match(r.stdout, /cible-salon\.local:3180/);
});

test('installateur : refuse une version ou un nom invalides', () => {
  assert.equal(installer(['--essai', '--version', 'derniere']).status, 2);
  assert.equal(installer(['--essai', '--nom', 'Mon PC']).status, 2);
  assert.equal(installer(['--essai', '--inconnue']).status, 2);
});

test('installateur : tous les fichiers copiés sur le boîtier existent', () => {
  const src = fs.readFileSync(INSTALLER, 'utf8');
  const list = /FICHIERS=\(([^)]*)\)/.exec(src)[1].trim().split(/\s+/);
  assert.ok(list.length >= 5);
  for (const f of list) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  // Les modules copiés n'importent que des fichiers eux aussi copiés.
  for (const f of list.filter(f => f.endsWith('.js') || f.endsWith('.mjs'))) {
    for (const m of fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/^import .* from '(\.[^']+)'/gm)) {
      const dep = path.relative(ROOT, path.resolve(path.dirname(path.join(ROOT, f)), m[1]));
      assert.ok(list.includes(dep), `${f} importe ${dep}, absent de FICHIERS`);
    }
  }
});

test('simulateur : arguments et fléchettes tapées', () => {
  assert.deepEqual(simArgs([]), { shape: '2.0', port: 3180, demo: false, host: '0.0.0.0' });
  assert.equal(simArgs(['--forme', '2.1', '--port=3181', '--local']).shape, '2.1');
  assert.throws(() => simArgs(['--forme', '3']));
  assert.equal(dartFromText('t20').name, 'T20');
  assert.equal(dartFromText('BULL').name, 'Bull');
  assert.equal(dartFromText('50').name, 'Bull');
  assert.equal(dartFromText('25').name, '25');
  assert.equal(dartFromText('0').name, 'Out');
  assert.equal(dartFromText('T25'), null);
  // Point au repère d'Autodarts : T20 vers le haut (y positif).
  const t20 = dartFromText('T20');
  assert.ok(t20.coords.y > 0 && Math.abs(t20.coords.x) < 0.05);
});

test('simulateur : fléchettes tapées au clavier, lues par Strela avec leur point, puis retrait', async () => {
  const child = spawn(process.execPath, [path.join(ROOT, 'poste/simulateur.mjs'), '--local', '--port', '0', '--forme', '2.1'], { stdio: ['pipe', 'pipe', 'pipe'] });
  try {
    let out = '';
    child.stdout.on('data', d => { out += d; });
    const port = await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('simulateur muet : ' + out)), 5000);
      const iv = setInterval(() => { const m = /port (\d+)\)[\s\S]*Commandes/.exec(out); if (m) { clearInterval(iv); clearTimeout(t); res(Number(m[1])); } }, 20);
    });
    assert.match(out, /127\.0\.0\.1:\d+/);
    const state = async () => readState(await (await fetch(`http://127.0.0.1:${port}/api/state`)).json());
    child.stdin.write('T20\nD16\n');
    let s;
    for (let i = 0; i < 50; i++) { s = await state(); if (s.darts.length === 2) break; await new Promise(r => setTimeout(r, 20)); }
    assert.equal(s.shape, '2.1');
    assert.deepEqual(s.darts.map(d => [d.dart.segment, d.dart.multiplier]), [[20, 3], [16, 2]]);
    assert.ok(s.darts.every(d => Array.isArray(d.pos)), 'le point doit être gardé par Strela');
    child.stdin.write('r\n');
    for (let i = 0; i < 100; i++) { s = await state(); if (s.empty) break; await new Promise(r => setTimeout(r, 30)); }
    assert.equal(s.empty, true);
    assert.equal(s.takeout, 'finished');
    child.stdin.write('q\n');
    const code = await new Promise(r => child.on('exit', r));
    assert.equal(code, 0);
  } finally { child.kill(); }
});

test('santé : caméras vues dans /sys (une par appareil USB, bus)', () => {
  const sys = fs.mkdtempSync(path.join(os.tmpdir(), 'strela-sys-'));
  const mk = (n, index, name, devPath) => {
    const d = path.join(sys, 'class/video4linux', n);
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'index'), String(index));
    fs.writeFileSync(path.join(d, 'name'), name + '\n');
    const real = path.join(sys, 'devices', devPath);
    fs.mkdirSync(real, { recursive: true });
    fs.symlinkSync(real, path.join(d, 'device'));
  };
  mk('video0', 0, 'USB Camera A', 'pci0000:00/0000:00:14.0/usb1/1-1/1-1:1.0');
  mk('video1', 1, 'USB Camera A', 'pci0000:00/0000:00:14.0/usb1/1-1/1-1:1.0');
  mk('video2', 0, 'USB Camera B', 'pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.0');
  mk('video4', 0, 'USB Camera C', 'axi/1000120000.pcie/usb3/3-1/3-1:1.0');
  mk('video19', 0, 'pispbe', 'platform/1000880000.pisp_be');
  mk('video6', 0, 'Integrated_Webcam_HD', 'pci0000:00/0000:00:14.0/usb1/1-5/1-5:1.0');
  mk('video8', 0, 'Webcam', 'pci0000:00/0000:00:14.0/usb1/1-6/1-6:1.0');
  fs.writeFileSync(path.join(sys, 'devices/pci0000:00/0000:00:14.0/usb1/1-6/removable'), 'fixed\n');
  const cams = cameras(sys);
  assert.deepEqual(cams.map(c => [c.dev, c.bus]), [['video0', '1'], ['video2', '1'], ['video4', '3']]);
  assert.deepEqual(cameras(path.join(sys, 'absent')), []);
});

test('santé : arguments, réglages de l\'installateur, rayon d\'une fléchette', () => {
  assert.equal(santeArgs([]).host, '127.0.0.1:3180');
  assert.equal(santeArgs(['--hote', 'strela-cible.local']).host, 'strela-cible.local:3180');
  assert.equal(santeArgs(['--hote', '[fe80::1]:3180']).host, '[fe80::1]:3180');
  assert.throws(() => santeArgs(['--hote', 'http://x/y']));
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'strela-conf-')), 'c.conf');
  fs.writeFileSync(f, '# commentaire\nAUTODARTS_VERSION="2.1.1"\nNOM="strela-cible"\n');
  assert.deepEqual(readConf(f), { AUTODARTS_VERSION: '2.1.1', NOM: 'strela-cible' });
  assert.deepEqual(readConf(f + '.absent'), {});
  const raw = { segmentName: 'D20', segmentNumber: 20, bed: 'Double', multiplier: 2, coordsX: 0, coordsY: 0.98 };
  const d = describeThrow(raw, readState({ throws: [raw] }).darts[0]);
  assert.equal(d.dart, 'D20');
  assert.equal(d.radius, 0.98);
  assert.equal(d.kept, true);
});

test('santé : API du boîtier lue sous les deux formes, forme inconnue et boîtier coupé signalés', async () => {
  for (const shape of ['2.0', '2.1']) {
    const sim = await startAutodartsSim({ shape, version: shape === '2.1' ? '2.1.1' : '2.0.2' });
    try {
      sim.throw('T20', { x: 0, y: 0.6 });
      const api = await checkApi(`127.0.0.1:${sim.port}`);
      assert.equal(api.shape, shape);
      assert.equal(api.darts.length, 1);
      assert.equal(api.cors, '*');
      const conf = path.join(os.tmpdir(), `strela-conf-${process.pid}-${shape}`);
      fs.writeFileSync(conf, 'AUTODARTS_VERSION="2.1.1"\n');
      const r = await report({ host: `127.0.0.1:${sim.port}`, system: false, conf });
      assert.equal(r.fine, true);
      assert.ok(r.lines.some(([k, t]) => k === 'ok' && t.includes('Strela sait le lire')));
      // Version différente de la version figée : signalée.
      assert.equal(r.lines.some(([, t]) => t.includes('version figée')), shape === '2.0');
      sim.setState({ hello: 'monde' });
      const bad = await report({ host: `127.0.0.1:${sim.port}`, system: false, conf: '/absent' });
      assert.equal(bad.fine, false);
      assert.ok(bad.lines.some(([k, t]) => k === 'ko' && t.includes('ne connaît pas')));
      sim.setState(null);
      sim.down();
      const down = await report({ host: `127.0.0.1:${sim.port}`, system: false, conf: '/absent' });
      assert.equal(down.fine, false);
      assert.ok(down.lines.some(([k, t]) => k === 'ko' && t.includes('ne répond pas')));
    } finally { await sim.close(); }
  }
});

test('santé : la commande renvoie 0 quand tout va bien, 1 sinon', async () => {
  const sim = await startAutodartsSim({ shape: '2.1' });
  try {
    const go = () => new Promise(res => {
      const c = spawn(process.execPath, [path.join(ROOT, 'poste/sante.mjs'), '--sans-systeme', '--hote', `127.0.0.1:${sim.port}`, '--conf', '/absent']);
      let out = ''; c.stdout.on('data', d => { out += d; });
      c.on('exit', code => res({ code, out }));
    });
    let r = await go();
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /TOUT EST BON/);
    sim.down();
    r = await go();
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /À CORRIGER/);
  } finally { await sim.close(); }
});
