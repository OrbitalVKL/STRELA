// Appli Android (lot 6) : deux variantes de compilation. « github » (fr.orbitalvkl.strela, APK, mise à jour intégrée,
// INTERNET et REQUEST_INSTALL_PACKAGES) et « play » (fr.orbitalvkl.strela.play, .aab, sans mise à jour intégrée ni
// accès réseau) ; Android 16 (compileSdk et targetSdk 36). Vérifié dans les sources, et dans le manifeste fusionné de
// la variante play quand la coquille a été compilée (CI : STRELA_ANDROID_BUILT=1 l'exige).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = p => readFileSync(join(ROOT, p), 'utf8');
const APP = 'android/app';
const NET = ['android.permission.INTERNET', 'android.permission.REQUEST_INSTALL_PACKAGES'];
const perms = xml => [...xml.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)].map(m => m[1]);
const javaIn = dir => (existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir), { recursive: true }).filter(f => f.endsWith('.java')).map(f => join(dir, f)) : []);

test('variantes github et play : identifiants, Android 16 (compileSdk et targetSdk 36)', () => {
  const g = read(`${APP}/build.gradle`);
  assert.match(g, /compileSdk 36\b/);
  assert.match(g, /targetSdk 36\b/);
  assert.match(g, /minSdk 30\b/);
  assert.match(g, /applicationId 'fr\.orbitalvkl\.strela'\n/, 'github : identifiant inchangé (mise à jour en place)');
  assert.match(g, /play \{[^}]*applicationId 'fr\.orbitalvkl\.strela\.play'/);
  assert.match(g, /github \{/);
});

test('manifestes : réseau et installation de paquets dans la variante github seulement', () => {
  const main = perms(read(`${APP}/src/main/AndroidManifest.xml`));
  for (const p of NET) assert.ok(!main.includes(p), `${p} hors du manifeste commun`);
  assert.ok(main.includes('android.permission.VIBRATE'));
  // Lot 9.3 : saisie à la voix (micro demandé au premier appui) ; le service de reconnaissance doit être visible.
  assert.ok(main.includes('android.permission.RECORD_AUDIO'));
  assert.match(read(`${APP}/src/main/AndroidManifest.xml`), /android\.speech\.RecognitionService/);
  const github = perms(read(`${APP}/src/github/AndroidManifest.xml`));
  for (const p of NET) assert.ok(github.includes(p), `${p} dans la variante github`);
  // Lot 9.5 (A1) : la WebView connaît les réseaux du téléphone pour WebRTC (partie en ligne).
  assert.ok(github.includes('android.permission.ACCESS_NETWORK_STATE'));
  assert.ok(!main.includes('android.permission.ACCESS_NETWORK_STATE'), 'pas dans la variante play (sans réseau)');
  assert.ok(!existsSync(join(ROOT, `${APP}/src/play/AndroidManifest.xml`)) || NET.every(p => !perms(read(`${APP}/src/play/AndroidManifest.xml`)).includes(p)));
  // Les deux variantes sur un même téléphone : pas d'autorité de FileProvider en dur
  assert.match(read(`${APP}/src/main/AndroidManifest.xml`), /android:authorities="\$\{applicationId\}\.files"/);
  assert.match(read(`${APP}/src/main/java/fr/orbitalvkl/strela/MainActivity.java`), /AUTHORITY = BuildConfig\.APPLICATION_ID \+ "\.files"/);
});

test('mise à jour intégrée : code dans la variante github seulement', () => {
  const others = [...javaIn(`${APP}/src/main/java`), ...javaIn(`${APP}/src/play/java`)];
  assert.ok(others.length >= 5, 'MainActivity, Bridge, Speech, Listen, Flavor (play)');
  for (const f of others) {
    const src = read(f);
    assert.doesNotMatch(src, /api\.github\.com|PackageInstaller|new Updater|checkUpdate|HttpURLConnection/, `${f} sans mise à jour`);
  }
  assert.ok(existsSync(join(ROOT, `${APP}/src/github/java/fr/orbitalvkl/strela/Updater.java`)));
  assert.match(read(`${APP}/src/github/java/fr/orbitalvkl/strela/UpdateBridge.java`), /autoCheckUpdate/);
  assert.match(read(`${APP}/src/github/java/fr/orbitalvkl/strela/Updater.java`), /MIN_GAP = 10L \* 60 \* 1000/, 'lot 8 du 23/11 : recherche à chaque ouverture, au plus une fois par 10 min');
});

test('mise à jour : API de GitHub limitée (403) → page web de la dernière release (v0.6.1)', () => {
  const u = read(`${APP}/src/github/java/fr/orbitalvkl/strela/Updater.java`);
  assert.match(u, /LATEST_PAGE = "https:\/\/github\.com\/OrbitalVKL\/STRELA\/releases\/latest"/);
  assert.match(u, /try \{ found = fromApi\(\); \}[\s\S]*found = fromWeb\(\)/, 'repli sur la page web quand l\'API refuse');
  assert.match(u, /X-RateLimit-Remaining/);
  assert.match(u, /setInstanceFollowRedirects\(false\)/, 'étiquette lue dans la redirection, sans la suivre');
  assert.match(u, /\/OrbitalVKL\/STRELA\/releases\/tag\/\(apk-v/, 'seules les releases du dépôt Strela');
  assert.match(u, /réessaie dans une heure, ou en Wi-Fi/);
});

test('comptage auto (0.37.0) : réseau en clair et code dans la variante github seulement, adresses privées seulement', () => {
  // Manifeste commun : clair refusé ; config de sécurité réseau dans la variante github seulement.
  assert.match(read(`${APP}/src/main/AndroidManifest.xml`), /android:usesCleartextTraffic="false"/);
  assert.doesNotMatch(read(`${APP}/src/main/AndroidManifest.xml`), /networkSecurityConfig/);
  assert.match(read(`${APP}/src/github/AndroidManifest.xml`), /android:networkSecurityConfig="@xml\/network_security_config"/);
  assert.match(read(`${APP}/src/github/res/xml/network_security_config.xml`), /base-config cleartextTrafficPermitted="true"/);
  assert.ok(!existsSync(join(ROOT, `${APP}/src/play/res/xml/network_security_config.xml`)), 'play : pas de config réseau');
  assert.ok(!existsSync(join(ROOT, `${APP}/src/play/AndroidManifest.xml`)) || !/networkSecurityConfig|cleartext/i.test(read(`${APP}/src/play/AndroidManifest.xml`)));
  // Code : Autoscore et ses méthodes de passerelle n'existent que côté github.
  for (const f of [...javaIn(`${APP}/src/main/java`), ...javaIn(`${APP}/src/play/java`)]) assert.doesNotMatch(read(f), /autoscore/i, `${f} sans comptage auto`);
  const a = read(`${APP}/src/github/java/fr/orbitalvkl/strela/Autoscore.java`);
  assert.match(a, /adresse hors du réseau local/);
  // Résolution du nom sur le fil d'arrière-plan, adresse locale exigée, connexion à l'IP résolue, rien d'autre que http://hôte[:port].
  assert.match(a, /InetAddress\.getByName\(/);
  assert.match(a, /isSiteLocalAddress\(\) \|\| ad\.isLinkLocalAddress\(\) \|\| ad\.isLoopbackAddress\(\)/);
  assert.match(a, /0xFE\) == 0xFC/, 'IPv6 ULA fc00::/7');
  assert.match(a, /getRawQuery\(\) != null \|\| u\.getRawFragment\(\) != null/, 'ni requête ni fragment');
  assert.match(a, /fetch\(t\.base \+ "\/api\/state"\)/, 'lecture à l\'IP résolue');
  assert.doesNotMatch(a, /fetch\(url \+/, 'jamais de seconde résolution du nom');
  assert.match(a, /void resume\(\)/, 'événement de reprise');
  assert.match(a, /setInstanceFollowRedirects\(false\)/);
  assert.match(a, /MAX_BODY = 256 \* 1024/);
  assert.match(a, /TIMEOUT_MS = 1500/);
  const b = read(`${APP}/src/github/java/fr/orbitalvkl/strela/UpdateBridge.java`);
  for (const m of ['autoscoreStart', 'autoscoreStop', 'autoscoreProbe']) assert.match(b, new RegExp(`public \\w+ ${m}\\(`), m);
  assert.match(read(`${APP}/src/main/java/fr/orbitalvkl/strela/MainActivity.java`), /flavor\.pause\(\)/, 'arrêt en arrière-plan');
  assert.match(read(`${APP}/src/main/java/fr/orbitalvkl/strela/MainActivity.java`), /flavor\.resume\(\)/, 'relance au retour au premier plan');
  assert.match(read(`${APP}/src/main/java/fr/orbitalvkl/strela/MainActivity.java`), /flavor\.resume\(\)/, 'relance au retour au premier plan');
});

/** Manifestes fusionnés de la variante play (debug, release), s'ils ont été produits par une compilation. */
function mergedPlay() {
  const base = join(ROOT, `${APP}/build/intermediates/merged_manifests`);
  if (!existsSync(base)) return [];
  return readdirSync(base).filter(d => /^play/.test(d)).flatMap(d => readdirSync(join(base, d), { recursive: true })
    .filter(f => f.endsWith('AndroidManifest.xml')).map(f => join(base, d, f))).filter(f => statSync(f).isFile());
}

test('manifeste fusionné de la variante play : ni INTERNET ni REQUEST_INSTALL_PACKAGES', {
  skip: !mergedPlay().length && !process.env.STRELA_ANDROID_BUILT && 'coquille non compilée (gradle assemblePlayDebug)',
}, () => {
  const files = mergedPlay();
  assert.ok(files.length, 'manifeste fusionné de la variante play introuvable');
  for (const f of files) {
    const xml = readFileSync(f, 'utf8');
    const p = perms(xml);
    for (const n of NET) assert.ok(!p.includes(n), `${n} absente (${f.slice(ROOT.length)})`);
    assert.doesNotMatch(xml, /networkSecurityConfig/, 'play : pas de trafic en clair');
    assert.match(xml, /package="fr\.orbitalvkl\.strela\.play"/);
    assert.match(xml, /android:targetSdkVersion="36"/);
    assert.match(xml, /android:authorities="fr\.orbitalvkl\.strela\.play\.files"/);
  }
});
