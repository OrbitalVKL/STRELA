package fr.orbitalvkl.strela;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Log;
import android.view.KeyEvent;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.content.FileProvider;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.File;

/**
 * Strela : la page Strela embarquée dans l'APK (assets/www, copiée par apk.yml), servie par WebViewAssetLoader sur
 * https://appassets.androidplatform.net (origine sûre : IndexedDB, Web Audio, modules ES), dans une WebView ; et la
 * passerelle « strelaNative » (Bridge) vers le vibreur, la voix, les fichiers et la mise à jour.
 * Hors ligne complet : seules les pages embarquées sont chargées ; tout autre lien s'ouvre dans le navigateur.
 * Rotation sans recharger la page (configChanges) ; retour d'Android confié à la page (window.strelaBack).
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;
    static final String START = ORIGIN + "/assets/www/index.html";
    // FileProvider : propre à chaque variante (github, play), pour que les deux puissent coexister sur un téléphone.
    static final String AUTHORITY = BuildConfig.APPLICATION_ID + ".files";
    static final int REQ_FILE = 11;

    WebView web;
    FrameLayout root;
    Bridge bridge;
    Speech speech;
    Listen listen;                          // lot 9.3 : saisie à la voix (SpeechRecognizer)
    Flavor flavor;                          // ce qui est propre à la variante (github : mise à jour ; play : rien)
    boolean pageReady = false;
    boolean immersive = false;
    volatile int backs = 0;                 // retours reçus (diagnostic, vérification sur émulateur)
    int gestureCss = 0;                     // zone des gestes en bas, en px CSS, au-delà de la marge déjà laissée
    ValueCallback<Uri[]> fileCallback;      // sélecteur de fichiers de la page en attente
    WebView fileWeb;                        // WebView qui l'a demandé (une autre si la page a été rechargée entre-temps)
    JSONObject pendingImport;               // sauvegarde choisie pendant que l'appli était recréée (voir onActivityResult)
    Uri photoUri;                           // photo en cours de prise de vue

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Log.i("Strela", "onCreate" + (state != null ? " (activité recréée)" : ""));
        speech = new Speech(this);
        listen = new Listen(this);
        flavor = new Flavor(this);
        bridge = flavor.bridge();

        root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        setContentView(root);
        // Bord à bord (imposé par Android 15) : le cadre laisse la place des barres système et de la découpe de la
        // caméra ; la zone des gestes en bas (getMandatorySystemGestureInsets) est transmise à la page, qui en fait la
        // marge basse du pavé (--gesture-native). En plein écran (partie), les barres sont masquées : seule la zone des
        // gestes reste, et la page la connaît.
        // Lot 9.5 (A2) : en bord à bord, android:windowSoftInputMode="adjustResize" n'a plus d'effet (Android 15+) : le
        // clavier recouvrait la page (champ du code de salon masqué). La place du clavier (WindowInsets.Type.ime()) est
        // donc laissée en bas, comme celle des barres : la page rapetisse au-dessus du clavier, et elle fait défiler le
        // champ actif dans la partie visible (src/ui/keyboard.js).
        root.setOnApplyWindowInsetsListener((v, ins) -> {
            Insets bars = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets ime = ins.getInsets(WindowInsets.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            Insets gest = ins.getInsets(WindowInsets.Type.mandatorySystemGestures());
            float d = getResources().getDisplayMetrics().density;
            int css = Math.round(Math.max(0, gest.bottom - bars.bottom) / d);
            if (css != gestureCss) { gestureCss = css; pushGesture(); }
            return WindowInsets.CONSUMED;
        });

        createWeb();
        // Retour d'Android 13 et plus (OnBackInvokedDispatcher, déclaré dans le manifeste) ; avant : onBackPressed().
        // Lot 6, retour prédictif (Android 16, targetSdk 36) : la page dit si elle a quelque chose à faire du retour
        // (setBackHandled) ; à l'accueil, rien : le rappel est retiré et Android joue son animation de retour à l'écran
        // d'accueil du téléphone, puis met Strela en arrière-plan (comme moveTaskToBack).
        setBackHandled(true);
        flavor.start();
        // Activité recréée (thème du téléphone changé) : la page revient où elle était ; sinon, l'accueil.
        if (state == null || web.restoreState(state) == null) web.loadUrl(START);
        takeJoin(getIntent());
    }

    // ------------------------------------------------------------------ lot 9.2 : lien d'un salon en ligne
    String pendingJoin;                     // code reçu avant que la page soit prête

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        takeJoin(i);
    }

    /** strela://rejoindre/CODE → la page ouvre le salon (événement strela-native { join }). */
    void takeJoin(Intent i) {
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction()) || i.getData() == null) return;
        Uri u = i.getData();
        if (!"strela".equals(u.getScheme()) || !"rejoindre".equals(u.getHost())) return;
        String code = u.getLastPathSegment();
        if (code == null || !code.matches("[A-Za-z0-9]{3,8}")) return;
        if (pageReady) { try { JSONObject d = new JSONObject(); d.put("join", code.toUpperCase(java.util.Locale.ROOT)); push(d); } catch (Exception e) { /* */ } }
        else pendingJoin = code.toUpperCase(java.util.Locale.ROOT);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /** WebView de la page (au démarrage, et de nouveau si Android arrête son moteur de rendu). */
    void createWeb() {
        web = new WebView(this);
        root.addView(web, 0, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);          // sons Web Audio sans geste préalable
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);                          // photo et sauvegarde choisies (content://)
        s.setUserAgentString(s.getUserAgentString() + " StrelaAPK/" + version());
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(s, false); // la page a ses propres thèmes
        }
        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debuggable);     // APK de test seulement (vérifications sur émulateur)
        web.setBackgroundColor(getColor(R.color.bg));

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* aucun navigateur */ }
                return true;
            }
            // Touche retour : jamais confiée à la page web (la WebView la garderait pour elle) ; l'activité la traite.
            @Override
            public boolean shouldOverrideKeyEvent(WebView v, KeyEvent e) {
                return e.getKeyCode() == KeyEvent.KEYCODE_BACK || super.shouldOverrideKeyEvent(v, e);
            }
            // Moteur de rendu de la page arrêté par Android (mémoire, appli en arrière-plan derrière l'appareil photo ou
            // le sélecteur) : sans cette réponse, toute l'appli s'arrêterait. Nouvelle WebView, page rechargée ; la
            // partie est enregistrée à chaque fléchette, rien n'est perdu.
            @Override
            public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
                Log.w("Strela", "moteur de rendu arrêté (plantage : " + d.didCrash() + ") : page rechargée");
                if (v != web) return true;
                root.removeView(v);
                v.destroy();
                pageReady = false;
                flavor.pause();
                setBackHandled(true);
                createWeb();
                web.loadUrl(START);
                return true;
            }
            @Override
            public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) {
                flavor.pause(); // page qui s'en va : le comptage automatique s'arrête
            }
            @Override
            public void onPageFinished(WebView v, String url) {
                pageReady = true;
                pushGesture();
                if (pendingJoin != null) {
                    try { JSONObject d = new JSONObject(); d.put("join", pendingJoin); pendingJoin = null; push(d); } catch (Exception e) { /* */ }
                }
                if (pendingImport != null) {
                    try { JSONObject d = new JSONObject(); d.put("importFile", pendingImport); pendingImport = null; push(d); } catch (Exception e) { /* */ }
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                return chooseFile(cb, p);
            }
        });
        web.addJavascriptInterface(bridge, "strelaNative");
    }

    String version() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }

    // ------------------------------------------------------------------ sélecteur de fichiers (photo, sauvegarde)
    /**
     * Sélecteur de la page : photo d'avatar (accept image/*) → appareil photo direct si la page le demande
     * (capture), sinon choix entre la galerie et l'appareil photo ; sauvegarde (accept JSON) → sélecteur de documents.
     */
    boolean chooseFile(ValueCallback<Uri[]> cb, WebChromeClient.FileChooserParams p) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = cb;
        fileWeb = web;
        photoUri = null;
        boolean image = false;
        for (String t : p.getAcceptTypes()) if (t != null && t.startsWith("image")) image = true;
        try {
            Intent pick;
            if (image) {
                Intent camera = cameraIntent();
                if (p.isCaptureEnabled() && camera != null) pick = camera;
                else {
                    Intent gallery = new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
                    if (gallery.resolveActivity(getPackageManager()) == null) {
                        gallery = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                    }
                    pick = Intent.createChooser(gallery, "Photo de l'avatar");
                    if (camera != null) pick.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
                }
            } else {
                pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/plain", "application/octet-stream"});
            }
            startActivityForResult(pick, REQ_FILE);
            return true;
        } catch (ActivityNotFoundException e) {
            fileCallback = null;
            return false;
        }
    }

    /** Prise de vue par l'appareil photo d'Android, dans un fichier du cache (FileProvider) ; null sans appareil. */
    Intent cameraIntent() {
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        if (i.resolveActivity(getPackageManager()) == null) return null;
        try {
            File dir = new File(getCacheDir(), "photos");
            dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (File o : old) o.delete();
            File f = new File(dir, "photo-" + System.currentTimeMillis() + ".jpg");
            photoUri = FileProvider.getUriForFile(this, AUTHORITY, f);
            i.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return i;
        } catch (Exception e) { return null; }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        Log.i("Strela", "fichier choisi : " + res + " " + (data != null ? data.getData() : null) + (fileCallback == null ? " (page perdue)" : ""));
        if (req != REQ_FILE) return;
        if (fileCallback != null && fileWeb != web) { fileCallback.onReceiveValue(null); fileCallback = null; } // page rechargée
        if (fileCallback == null) {
            // Android a fermé l'appli pendant le sélecteur (mémoire) : la page n'attend plus rien. Une sauvegarde choisie
            // n'est pas perdue pour autant : relue ici et remise à la page dès qu'elle est prête (événement importFile).
            if (res == RESULT_OK && data != null && data.getData() != null) readPendingImport(data.getData());
            return;
        }
        Uri[] out = null;
        if (res == RESULT_OK) {
            if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
            else if (data != null && data.getClipData() != null && data.getClipData().getItemCount() > 0) out = new Uri[]{data.getClipData().getItemAt(0).getUri()};
            else if (photoUri != null && new File(new File(getCacheDir(), "photos"), photoUri.getLastPathSegment()).length() > 0) out = new Uri[]{photoUri};
        }
        fileCallback.onReceiveValue(out);
        fileCallback = null;
    }

    void readPendingImport(Uri u) {
        new Thread(() -> {
            try {
                String name = "sauvegarde.json";
                try (android.database.Cursor c = getContentResolver().query(u, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                    if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
                }
                if (!name.toLowerCase(java.util.Locale.ROOT).endsWith(".json")) return; // une photo : la page la redemandera
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                try (java.io.InputStream in = getContentResolver().openInputStream(u)) {
                    byte[] b = new byte[65536]; int n;
                    while (in != null && (n = in.read(b)) > 0) { bo.write(b, 0, n); if (bo.size() > 200 * 1048576) throw new IllegalStateException("trop lourd"); }
                }
                JSONObject f = new JSONObject();
                f.put("name", name);
                f.put("text", bo.toString("UTF-8"));
                runOnUiThread(() -> {
                    if (pageReady) { try { JSONObject d = new JSONObject(); d.put("importFile", f); push(d); } catch (Exception e) { /* */ } }
                    else pendingImport = f;
                });
            } catch (Exception e) { Log.w("Strela", "sauvegarde illisible : " + e.getMessage()); }
        }).start();
    }

    // ------------------------------------------------------------------ écran (pilotés par la page)
    void keepScreenOn(boolean on) {
        runOnUiThread(() -> {
            if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    /** Plein écran immersif pendant la partie : barres masquées, rappelées par un geste depuis le bord. */
    void immersiveMode(boolean on) {
        runOnUiThread(() -> {
            immersive = on;
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            if (on) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            } else c.show(WindowInsets.Type.systemBars());
        });
    }

    /** Thème de la page : fond de la fenêtre et icônes des barres système lisibles (claires sur sombre). */
    void setDark(boolean dark) {
        runOnUiThread(() -> {
            int bg = dark ? 0xFF0A0C0E : 0xFFECEDEE;
            root.setBackgroundColor(bg);
            web.setBackgroundColor(bg);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(dark ? 0 : light, light);
            }
        });
    }

    void pushGesture() {
        if (!pageReady) return;
        runOnUiThread(() -> web.evaluateJavascript(
            "document.documentElement.style.setProperty('--gesture-native','" + gestureCss + "px')", null));
    }

    /** Envoi à la page : window.dispatchEvent(new CustomEvent('strela-native', {detail})). */
    void push(JSONObject detail) {
        if (!pageReady) return;
        String js = "window.dispatchEvent(new CustomEvent('strela-native',{detail:" + detail + "}))";
        runOnUiThread(() -> web.evaluateJavascript(js, null));
    }

    /**
     * Retour d'Android : confié à la page (window.strelaBack), qui ferme d'abord un panneau ou un menu ouvert, puis
     * remonte d'un écran ; en partie, elle ouvre le menu pause. Elle répond false seulement à l'accueil : Strela passe
     * alors en arrière-plan (jamais de sortie directe en pleine partie).
     */
    // Android 11 et 12 seulement (avant OnBackInvokedDispatcher) ; à partir d'Android 13, le retour passe par le rappel
    // enregistré à la demande (setBackHandled), et Android 16 n'appelle plus onBackPressed : lint le signale, à tort ici.
    @Override
    @SuppressWarnings("deprecation")
    @android.annotation.SuppressLint("GestureBackNavigation")
    public void onBackPressed() { goBack(); }

    /**
     * Touche retour (clavier, adb, navigation à 3 boutons) prise avant la WebView, qui sinon la garde pour elle (vu sur
     * l'émulateur, lot 5). Quand Android la transforme en retour prédictif (Android 13 et plus), elle n'arrive plus ici.
     */
    @Override
    @android.annotation.SuppressLint("GestureBackNavigation")
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_UP && !e.isCanceled()) goBack();
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    long lastBack = 0;
    boolean backHandled = false;
    android.window.OnBackInvokedCallback backCallback;

    /**
     * La page a-t-elle quelque chose à faire du retour ? Oui partout sauf à l'accueil sans rien d'ouvert. Android 13 et
     * plus : le rappel n'est enregistré que dans ce cas, pour que le retour prédictif montre la bonne animation (retour
     * dans la page, ou sortie vers l'écran d'accueil du téléphone).
     */
    void setBackHandled(boolean on) {
        runOnUiThread(() -> {
            if (android.os.Build.VERSION.SDK_INT < 33 || on == backHandled) { backHandled = on; return; }
            backHandled = on;
            android.window.OnBackInvokedDispatcher d = getOnBackInvokedDispatcher();
            if (on) {
                if (backCallback == null) backCallback = this::goBack;
                d.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
            } else if (backCallback != null) d.unregisterOnBackInvokedCallback(backCallback);
        });
    }

    void goBack() {
        long now = android.os.SystemClock.uptimeMillis();
        if (now - lastBack < 250) return;   // le même retour arrivé par deux chemins (touche et geste)
        lastBack = now;
        backs++;
        Log.i("Strela", "retour (page prête : " + pageReady + ")");
        if (!pageReady) { moveTaskToBack(true); return; }
        web.evaluateJavascript("window.strelaBack ? window.strelaBack() : false", v -> {
            Log.i("Strela", "retour traité par la page : " + v);
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        flavor.resume();
        if (immersive) immersiveMode(true);
    }

    /** Lot 9.3 : réponse d'Android à la demande du micro (saisie à la voix). */
    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == Listen.REQ_MIC) listen.onPermission(res.length > 0 && res[0] == android.content.pm.PackageManager.PERMISSION_GRANTED);
    }

    @Override
    protected void onPause() {
        listen.cancel();
        flavor.pause();
        speech.stop();
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        flavor.stop();
        listen.destroy();
        speech.shutdown();
        web.destroy();
        super.onDestroy();
    }

}
