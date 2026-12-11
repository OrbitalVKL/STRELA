// Passerelle de l'APK (lot 5) : la vraie appli avec une passerelle « strelaNative » simulée (celle de Bridge.java,
// mêmes noms et mêmes réponses), puis sans passerelle (navigateur). Vérifie que la page s'en sert à la place des API
// web : vibreur, voix, export (Téléchargements/Strela + partage), écran allumé et plein écran en partie, zone des
// gestes, thème, bouton retour, mise à jour, diagnostic ; premier lancement de l'APK (import de la version web) ; et
// que rien de tout cela n'apparaît dans le navigateur. Playwright (sauté s'il est absent).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { serve, loadPlaywright } from '../tools/lib/serve.mjs';
import { openApp, readDb, settle, throwDarts, validate, createPlayer, newGame, reload } from '../tools/lib/app.mjs';
import { makeBackup, parseBackup } from '../src/data/backup.js';
import { ds } from './helpers.js';

const pw = await loadPlaywright();
const VIEW = { viewport: { width: 410, height: 914 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' };
const skip = !pw && 'Playwright absent';

/**
 * Passerelle simulée : chaque appel est noté dans window.__calls ; réponses comme Bridge.java (+ UpdateBridge.java de
 * la variante github ; sessionStorage « variant » = 'play' avant le chargement : sans les fonctions de mise à jour,
 * comme la variante play, lot 6).
 */
function fakeBridge() {
  const play = (() => { try { return sessionStorage.getItem('variant') === 'play'; } catch (e) { return false; } })();
  window.__calls = [];
  const rec = (name, ret) => (...a) => { window.__calls.push([name, ...a]); return typeof ret === 'function' ? ret(...a) : ret; };
  window.__spoken = [];
  try { speechSynthesis.speak = u => window.__spoken.push(u.text); } catch (e) { /* rien */ }
  window.__webVibrate = 0;
  try { navigator.vibrate = () => { window.__webVibrate++; return true; }; } catch (e) { /* rien */ }
  window.strelaNative = {
    info: rec('info', JSON.stringify({ version: '0.5.0', variant: play ? 'play' : 'github', package: play ? 'fr.orbitalvkl.strela.play' : 'fr.orbitalvkl.strela', sdk: 36, model: 'Google Pixel 10 Pro' })),
    vibrate: rec('vibrate', 'sent'),
    speak: rec('speak', true),
    speakAs: rec('speakAs', true),
    stopSpeaking: rec('stopSpeaking'),
    voice: rec('voice', JSON.stringify({ state: 'ok', name: 'Google · fr-fr-x-frc-local', native: true })),
    saveBackup: rec('saveBackup', n => JSON.stringify({ ok: true, path: `Téléchargements/Strela/${n}`, shared: true })),
    saveFile: rec('saveFile', n => JSON.stringify({ ok: true, path: `Téléchargements/Strela/${n}`, shared: true })),
    storage: rec('storage', JSON.stringify({ dir: '/data/user/0/fr.orbitalvkl.strela/app_webview', bytes: 1258291 })),
    keepScreenOn: rec('keepScreenOn'),
    immersive: rec('immersive'),
    setDark: rec('setDark'),
    gestureInset: rec('gestureInset', 0),
    setBackHandled: rec('setBackHandled'),
    backHandled: rec('backHandled', true),
  };
  if (!play) {
    Object.assign(window.strelaNative, {
      checkUpdate: rec('checkUpdate'),
      autoCheckUpdate: rec('autoCheckUpdate'),
      installUpdate: rec('installUpdate'),
      updateState: rec('updateState', JSON.stringify({ current: '0.5.0', available: false, state: 'idle', progress: 0 })),
      // 0.37.0 : comptage automatique (Autoscore.java, UpdateBridge.java)
      autoscoreStart: rec('autoscoreStart', 'started'),
      autoscoreStop: rec('autoscoreStop'),
      autoscoreProbe: rec('autoscoreProbe', 'started'),
    });
  }
}

const calls = (page, name) => page.evaluate(n => window.__calls.filter(c => c[0] === n).map(c => c.slice(1)), name);
const clear = page => page.evaluate(() => { window.__calls.length = 0; });
const hash = page => page.evaluate(() => location.hash);

test('APK (passerelle simulée) : vibreur, voix, export, écran, gestes, retour, mise à jour, premier lancement', { skip, timeout: 180e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  const dir = mkdtempSync(join(tmpdir(), 'strela-apk-'));
  try {
    const ctx = await browser.newContext(VIEW);
    await ctx.addInitScript(fakeBridge);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    assert.ok((await calls(page, 'setDark')).length, 'thème transmis à la coquille');

    // Premier lancement : importer la sauvegarde de la version web, ou commencer à zéro
    // Lot 8 du 23/11 : bienvenue avec le choix des modes ; IMPORTER UNE SAUVEGARDE (version web ou autre téléphone).
    assert.match(await page.textContent('.welcome'), /BIENVENUE DANS STRELA/);
    assert.match(await page.textContent('.welcome'), /IMPORTER UNE SAUVEGARDE/);
    assert.ok(await page.$('.welcome a[href="#/bienvenue/nom"]'), 'COMMENCER LA MISE EN PLACE');
    const web = makeBackup({
      players: [{ id: 'pa', name: 'Alpha', avatar: { kind: 'initials', color: 1 }, archived: false }, { id: 'pb', name: 'Bravo', avatar: { kind: 'initials', color: 4 }, archived: false }],
      games: [{ id: 'gw', startedAt: Date.now() - 86400e3, endedAt: Date.now() - 86000e3, config: { startScore: 301, outMode: 'double', legsToWin: 1, players: ['pa', 'pb'] }, darts: ds('T20 T20 T20 20 20 20 T20 T11 D14'), validated: 9, abandoned: false }],
      current: null, display: null, lastSetup: null,
    }, { app: '0.4.0' });
    const file = join(dir, 'strela-20261030-2118.json');
    writeFileSync(file, JSON.stringify(web));
    await page.setInputFiles('.welcome input[data-backup]', file);
    await page.waitForSelector('[data-act="backup-mode"][data-arg="replace"]');
    assert.equal(await hash(page), '#/reglages', 'aperçu de l’import dans les Réglages');
    await page.click('[data-act="backup-mode"][data-arg="replace"]');
    await page.click('[data-act="backup-yes"]');
    await settle(page);
    const db = await readDb(page);
    assert.deepEqual(db.players.map(p => p.name).sort(), ['Alpha', 'Bravo']);
    assert.equal(db.games.length, 1);

    // Sauvegarde relue par la coquille après une fermeture par Android pendant le sélecteur : aperçu proposé
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.t-main');
    await page.evaluate(text => window.dispatchEvent(new CustomEvent('strela-native', { detail: { importFile: { name: 'strela-20261030-2118.json', text } } })), JSON.stringify(web));
    await page.waitForSelector('[data-act="backup-mode"][data-arg="merge"]');
    assert.match(await page.textContent('.bk-prev'), /strela-20261030-2118\.json/);
    await page.click('[data-act="backup-cancel"]');

    // Réglages : vibreur natif, voix d'Android, diagnostic, avertissement, mise à jour
    await clear(page);
    await page.click('[data-act="s2-diag"]'); // lot 8 du 23/11 : essais (vibreur, voix, sons) et diagnostic dans « Développement », replié
    await page.click('[data-act="test-vibrate"]');
    assert.deepEqual(await calls(page, 'vibrate'), [['[40,120,40,120,300]']]);
    assert.match(await page.textContent('.vibe'), /VIBREUR D'ANDROID/);
    assert.match(await page.textContent('#app'), /fr-fr-x-frc-local/, 'voix d’Android affichée');
    await page.click('[data-act="test-voice"]');
    assert.equal((await calls(page, 'speak')).length, 1);
    assert.deepEqual(await page.evaluate(() => window.__spoken), [], 'speechSynthesis jamais utilisé');
    assert.match(await page.textContent('#diag'), /données dans l'appli \(\/data\/user\/0\/fr\.orbitalvkl\.strela\/app_webview, 1,2 Mo\)/);
    assert.match(await page.textContent('#diag'), /appli Android 0\.5\.0/);
    assert.match(await page.textContent('#app'), /DÉSINSTALLER EFFACE LES DONNÉES/);
    await page.click('[data-act="update-check"]');
    assert.equal((await calls(page, 'checkUpdate')).length, 1);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('strela-native', { detail: { update: { current: '0.5.0', latest: '0.6.0', available: true, state: 'idle', progress: 0, msg: 'Version 0.6.0 disponible.' } } })));
    await page.click('[data-act="update-install"]');
    assert.equal((await calls(page, 'installUpdate')).length, 1);
    assert.match(await page.textContent('#app'), /INSTALLER LA VERSION 0\.6\.0/);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('strela-native', { detail: { update: { current: '0.5.0', latest: '0.6.0', available: true, state: 'downloading', progress: 42 } } })));
    assert.match(await page.textContent('#app'), /Téléchargement : 42 %/);

    // EXPORTER : Téléchargements/Strela + menu de partage, fichier relu par l'import
    await clear(page);
    await page.click('.btns [data-act="backup-export"] >> nth=0');
    const [[name, text, share]] = await calls(page, 'saveBackup');
    assert.match(name, /^strela-\d{8}-\d{4}\.json$/);
    assert.equal(share, true);
    assert.equal(parseBackup(text).players.length, 2);
    assert.match(await page.textContent('.bk'), /Téléchargements\/Strela\/strela-\d{8}-\d{4}\.json enregistré/);

    // Lot 7.1 : fiche de score d'une partie de l'historique, en PDF puis en image : Téléchargements/Strela + partage
    await page.evaluate(() => { location.hash = '#/partie/gw'; });
    await page.waitForSelector('[data-act="sheet-export"]');
    await clear(page);
    await page.click('[data-act="sheet-export"][data-arg="pdf|gw"]');
    await page.waitForFunction(() => window.__calls.some(c => c[0] === 'saveFile'));
    let [[fname, b64, mime, fshare]] = await calls(page, 'saveFile');
    assert.match(fname, /^strela-fiche-\d{8}-\d{4}\.pdf$/);
    assert.equal(mime, 'application/pdf');
    assert.equal(fshare, true);
    assert.equal(Buffer.from(b64, 'base64').subarray(0, 5).toString(), '%PDF-');
    await page.waitForFunction(() => /PDF enregistrée : Téléchargements\/Strela\//.test(document.querySelector('.sheet-btns + .note')?.textContent || ''));
    await clear(page);
    await page.click('[data-act="sheet-export"][data-arg="png|gw"]');
    await page.waitForFunction(() => window.__calls.some(c => c[0] === 'saveFile'));
    [[fname, b64, mime]] = await calls(page, 'saveFile');
    assert.match(fname, /\.png$/);
    assert.equal(mime, 'image/png');
    assert.deepEqual([...Buffer.from(b64, 'base64').subarray(1, 4)], [...Buffer.from('PNG')]);
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('[data-act="backup-export"]');

    // Retour : remonte d'un écran ; à l'accueil, false (la coquille passe en arrière-plan)
    assert.equal(await page.evaluate(() => window.strelaBack()), true);
    await page.waitForSelector('.t-main');
    assert.equal(await page.evaluate(() => window.strelaBack()), false, 'accueil : sortie permise');
    await page.evaluate(() => { location.hash = '#/stats'; });
    await page.waitForSelector('.sx-entries'); // lot C1a : les Stats s'ouvrent sur leur entrée
    await page.evaluate(() => window.strelaBack());
    await page.waitForSelector('.t-main');

    // Partie : écran allumé et plein écran, vibreur à chaque fléchette, voix d'Android, zone des gestes
    await clear(page);
    await newGame(page, ['Alpha', 'Bravo'], { startScore: 301 });
    assert.deepEqual(await calls(page, 'keepScreenOn'), [[true]]);
    assert.deepEqual(await calls(page, 'immersive'), [[true]]);
    await throwDarts(page, 'T20 T20 T20');
    assert.deepEqual((await calls(page, 'vibrate')).slice(0, 3), [['25'], ['25'], ['25']]);
    await page.waitForFunction(() => window.__calls.some(c => c[0] === 'speak' && c[1] === 'Cent quatre-vingts !'));
    assert.equal(await page.evaluate(() => window.__webVibrate), 0, 'navigator.vibrate jamais utilisé');
    await validate(page);
    const padBottom = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.game')).paddingBottom));
    const before = await padBottom();
    await page.evaluate(() => document.documentElement.style.setProperty('--gesture-native', '48px')); // comme MainActivity
    assert.equal(await padBottom(), 48, `marge basse = zone des gestes mesurée (avant : ${before})`);

    // Retour en partie : ouvre le menu pause, puis le referme ; ferme le panneau ; jamais de sortie
    assert.equal(await page.evaluate(() => window.strelaBack()), true);
    await page.waitForSelector('.sheet [data-act="resume"]');
    await page.evaluate(() => window.strelaBack());
    await page.waitForFunction(() => !document.querySelector('.sheet-bg'));
    await page.click('[data-act="open-panel"], .mini-board');
    await page.waitForSelector('[data-act="close-panel"]');
    await page.evaluate(() => window.strelaBack());
    await page.waitForFunction(() => !document.querySelector('[data-act="close-panel"]'));
    assert.equal(await hash(page), '#/jeu', 'toujours en partie');

    // Quitter la partie : écran relâché, barres rendues
    await clear(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.t-main');
    assert.deepEqual(await calls(page, 'keepScreenOn'), [[false]]);
    assert.deepEqual(await calls(page, 'immersive'), [[false]]);

    // Écran de secours : l'export passe aussi par la passerelle
    await clear(page);
    await page.evaluate(() => { setTimeout(() => { null.boom(); }, 0); });
    await page.waitForSelector('.rescue');
    await page.click('.rescue button:has-text("EXPORTER")');
    await page.waitForFunction(() => /Téléchargements\/Strela/.test(document.getElementById('rescue-status').textContent));
    assert.equal((await calls(page, 'saveBackup')).length, 1);
    assert.equal(await page.evaluate(() => window.strelaBack()), false, 'écran de secours : la coquille peut sortir');
    assert.deepEqual(errors.filter(e => !/boom/.test(e)), []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('navigateur (sans passerelle) : API web, rien de propre à l’APK', { skip, timeout: 90e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext(VIEW);
    await ctx.addInitScript(() => {
      window.__webVibrate = [];
      navigator.vibrate = p => { window.__webVibrate.push(p); return true; };
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    assert.match(await page.textContent('.welcome'), /BIENVENUE/);
    assert.doesNotMatch(await page.textContent('.welcome'), /VERSION WEB/);
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('.settings2');
    if (!await page.$('#diag')) await page.click('[data-act="s2-diag"]');
    await page.waitForSelector('#diag');
    assert.doesNotMatch(await page.textContent('#app'), /Appli Android|DÉSINSTALLER|RECHERCHER UNE MISE À JOUR/);
    assert.doesNotMatch(await page.textContent('#diag'), /données dans l'appli/);
    await page.click('[data-act="test-vibrate"]');
    assert.deepEqual(await page.evaluate(() => window.__webVibrate), [[40, 120, 40, 120, 300]]);
    assert.equal(await page.evaluate(() => window.strelaBack()), true, 'retour géré aussi dans le navigateur');
    await createPlayer(page, 'Alpha');
    await newGame(page, ['Alpha']);
    await throwDarts(page, '20');
    assert.deepEqual((await page.evaluate(() => window.__webVibrate)).slice(-1), [25]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

// Lot 6 : variante github (recherche automatique, repère « mise à jour disponible », réglage), retour prédictif,
// À propos ; variante play (ni code ni bouton de mise à jour).
test('APK github : recherche automatique au lancement, repère, réglage ; retour prédictif ; À propos', { skip, timeout: 120e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext(VIEW);
    await ctx.addInitScript(fakeBridge);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    // Accueil : une recherche automatique (la coquille limite GitHub à une fois par 10 min), retour laissé à Android
    assert.equal((await calls(page, 'autoCheckUpdate')).length, 1, 'recherche automatique au lancement');
    assert.deepEqual((await calls(page, 'setBackHandled')).at(-1), [false], 'accueil : retour prédictif vers le téléphone');
    assert.equal(await page.$('.updcard'), null, 'pas de carte sans mise à jour');
    // La coquille trouve une version plus récente : carte à l'accueil (lot 8 du 23/11), qui mène aux Réglages
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('strela-native', { detail: { update: { current: '0.5.0', latest: '0.6.0', available: true, state: 'idle', progress: 0, auto: true } } })));
    // 0.23.3 : l'accueil déjà affiché se redessine (avant, seuls les Réglages le faisaient : l'accueil gardait la version
    // de la recherche précédente, v0.23.0 quand les Réglages disaient v0.23.2).
    await page.waitForSelector('.t-main .updcard');
    assert.match(await page.textContent('.updcard'), /MISE À JOUR v0\.6\.0/);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('strela-native', { detail: { update: { current: '0.5.0', latest: '0.6.1', available: true, state: 'idle', progress: 0, auto: true } } })));
    await page.waitForFunction(() => /v0\.6\.1/.test(document.querySelector('.updcard')?.textContent || ''));
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('strela-native', { detail: { update: { current: '0.5.0', latest: '0.6.0', available: true, state: 'idle', progress: 0, auto: true } } })));
    await page.waitForFunction(() => /v0\.6\.0/.test(document.querySelector('.updcard')?.textContent || ''));
    await page.evaluate(() => { location.hash = '#/joueurs'; });
    await page.waitForSelector('.empty');
    assert.deepEqual((await calls(page, 'setBackHandled')).at(-1), [true], 'ailleurs, la page traite le retour');
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.t-main .updcard');
    assert.match(await page.textContent('.updcard'), /MISE À JOUR v0\.6\.0/);
    assert.equal((await calls(page, 'installUpdate')).length, 0, 'rien n’est téléchargé sans appui');
    // PLUS TARD : la carte disparaît (masquée 3 jours) ; elle reste dans les Réglages.
    await page.click('[data-act="update-snooze"]');
    assert.equal(await page.$('.updcard'), null, 'masquée');
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('[data-act="update-install"].upd-go');
    // Version importante : jamais masquée.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('strela-native', { detail: { update: { current: '0.5.0', latest: '0.6.0', available: true, important: true, state: 'idle', progress: 0 } } })));
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.t-main .updcard');
    assert.match(await page.textContent('.updcard'), /IMPORTANTE/);
    assert.equal(await page.$('[data-act="update-snooze"]'), null, 'pas de PLUS TARD pour une version importante');
    await page.click('.updcard [data-act="show-update"]');
    await page.waitForSelector('[data-act="update-install"]');
    assert.equal(await hash(page), '#/reglages');
    assert.match(await page.textContent('#app'), /INSTALLER LA VERSION 0\.6\.0/);
    assert.match(await page.textContent('.upd-line'), /MISE À JOUR v0\.6\.0 DISPONIBLE/);
    // Réglage : recherche automatique coupée, gardée au rechargement ; plus aucune recherche au lancement
    await page.click('[data-act="auto-update"][data-arg="0"]');
    await settle(page);
    await reload(page);
    assert.equal((await calls(page, 'autoCheckUpdate')).length, 0, 'recherche automatique désactivée');
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('[data-act="auto-update"][data-arg="0"][aria-pressed="true"]');
    await page.click('[data-act="auto-update"][data-arg="1"]');
    await settle(page);
    // Jamais de recherche pendant une partie : lancement directement en partie
    await createPlayer(page, 'Alpha');
    await newGame(page, ['Alpha']);
    assert.equal(await hash(page), '#/jeu');
    await reload(page); // la page s'ouvre sur la partie
    assert.equal((await calls(page, 'autoCheckUpdate')).length, 0, 'aucune recherche en partie');
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.t-main');
    assert.equal((await calls(page, 'autoCheckUpdate')).length, 1, 'faite en revenant à l’accueil');
    // À propos : variante, confidentialité, licence de la police
    await page.evaluate(() => { location.hash = '#/apropos'; });
    await page.waitForSelector('.about');
    assert.match(await page.textContent('.about'), /Appli Android · GitHub/);
    assert.match(await page.textContent('.about'), /fr\.orbitalvkl\.strela/);
    assert.match(await page.textContent('.about'), /ne collecte, ne transmet ni ne partage aucune donnée/);
    assert.equal(await page.getAttribute('a.btn[target="_blank"]', 'href'), 'https://orbitalvkl.github.io/STRELA/confidentialite.html');
    assert.match(await page.textContent('.about'), /\[E-MAIL DE CONTACT\]/);
    await page.click('[data-act="about-licence"]');
    await page.waitForFunction(() => /SIL OPEN FONT LICENSE/i.test(document.querySelector('.licence')?.textContent || ''));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});

test('APK github : le comptage auto passe par la passerelle (url, événements, arrêt)', { skip, timeout: 90e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext(VIEW);
    await ctx.addInitScript(fakeBridge);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    const emit = a => page.evaluate(x => window.dispatchEvent(new CustomEvent('strela-native', { detail: { autoscore: x } })), a);
    await page.evaluate(() => { location.hash = '#/reglages/comptage-auto'; });
    await page.waitForSelector('#camhost');
    await page.fill('#camhost', '192.168.1.50');
    // L'adresse reçoit le port 3180 ; la page passe par la passerelle, jamais par fetch.
    await page.waitForFunction(() => window.__calls.some(c => c[0] === 'autoscoreStart'));
    assert.deepEqual((await calls(page, 'autoscoreStart')).at(-1), ['http://192.168.1.50:3180']);
    // Événements de la coquille : une lecture réussie puis une erreur (le champ perd le focus : l'écran se redessine).
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await emit({ type: 'state', body: '{"connected":true,"running":true,"status":"Throw","throws":[]}', version: '2.0.2' });
    await page.waitForFunction(() => /2\.0\.2/.test(document.querySelector('.cam-screen')?.textContent || ''));
    await emit({ type: 'error', error: 'injoignable' });
    // B1 : la coquille avait coupé l'interrogation (onPause) ; au retour au premier plan elle envoie « resumed » et la page relance.
    const nStart = (await calls(page, 'autoscoreStart')).length;
    await emit({ type: 'resumed' });
    await page.waitForFunction(n => window.__calls.filter(c => c[0] === 'autoscoreStart').length > n, nStart);
    assert.deepEqual((await calls(page, 'autoscoreStart')).at(-1), ['http://192.168.1.50:3180']);
    // Même chose quand la page redevient visible.
    const nVis = (await calls(page, 'autoscoreStart')).length;
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.waitForFunction(n => window.__calls.filter(c => c[0] === 'autoscoreStart').length > n, nVis);
    // TESTER : une seule sonde par la passerelle, résultat par l'événement.
    await page.click('[data-act="cam-test"]');
    await page.waitForFunction(() => window.__calls.some(c => c[0] === 'autoscoreProbe'));
    assert.deepEqual((await calls(page, 'autoscoreProbe')).at(-1), ['http://192.168.1.50:3180']);
    await emit({ type: 'probe', ok: true, version: '2.0.2', body: '{"connected":true,"throws":[{"segment":{"name":"T20","number":20,"bed":"Triple","multiplier":3},"coords":{"x":0,"y":0.6}}]}' });
    await page.waitForFunction(() => /forme 2\.0 reconnue/.test(document.querySelector('.vibe')?.textContent || ''));
    // Quitter l'écran : l'interrogation s'arrête (touche éteinte).
    await clear(page);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForFunction(() => window.__calls.some(c => c[0] === 'autoscoreStop'));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); await srv.close(); }
});

test('APK play : ni recherche, ni bouton, ni repère de mise à jour', { skip, timeout: 90e3 }, async () => {
  const srv = await serve();
  const browser = await pw.chromium.launch();
  try {
    const ctx = await browser.newContext(VIEW);
    await ctx.addInitScript(() => { try { sessionStorage.setItem('variant', 'play'); } catch (e) { /* rien */ } });
    await ctx.addInitScript(fakeBridge);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await openApp(page, srv.url);
    assert.equal(await page.evaluate(() => typeof window.strelaNative.checkUpdate), 'undefined');
    assert.equal(await page.evaluate(() => typeof window.strelaNative.autoscoreStart), 'undefined', 'play : pas de comptage auto');
    await page.evaluate(() => { location.hash = '#/reglages'; });
    await page.waitForSelector('.settings2');
    if (!await page.$('#diag')) await page.click('[data-act="s2-diag"]');
    await page.waitForSelector('#diag');
    const text = await page.textContent('#app');
    assert.doesNotMatch(text, /RECHERCHER UNE MISE À JOUR|Recherche automatique|INSTALLER LA VERSION/);
    assert.match(text, /Version Google Play/);
    assert.match(text, /DÉSINSTALLER EFFACE LES DONNÉES/);
    assert.match(await page.textContent('#diag'), /\(play\)/);
    await page.evaluate(() => { location.hash = '#/apropos'; });
    await page.waitForSelector('.about');
    assert.match(await page.textContent('.about'), /Appli Android · Google Play/);
    assert.match(await page.textContent('.about'), /aucun accès à Internet/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await srv.close();
  }
});
