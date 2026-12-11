package fr.orbitalvkl.strela;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Comptage automatique (0.37.0, docs/comptage-auto.md), variante « github » seulement : lit le Board Manager d'Autodarts
 * (GET <url>/api/state toutes les 250 ms, 2 s après un échec ; GET <url>/api/version une fois) et renvoie le texte brut à
 * la page par l'événement strela-native { autoscore }. La page lit et interprète (src/engine/autoscore.js) : ici, aucun
 * calcul.
 *
 * Réseau en clair : le boîtier répond en http sur le réseau local. La variante github autorise le clair dans son
 * network_security_config (Android ne sait pas le limiter à une plage d'adresses) ; la vraie protection est ici :
 * adresse privée ou locale exigée, redirections refusées, délais courts, corps limité à 256 Ko.
 * Un seul fil d'arrière-plan ; les résultats partent vers la page par act.push (qui repasse par le fil principal).
 */
class Autoscore {
    static final int TIMEOUT_MS = 1500;
    static final int MAX_BODY = 256 * 1024;
    static final long POLL_MS = 250, RETRY_MS = 2000;

    final MainActivity act;
    final ScheduledExecutorService pool = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "strela-autoscore");
        t.setDaemon(true);
        return t;
    });
    ScheduledFuture<?> job;
    int gen = 0;                 // course : une lecture d'une interrogation arrêtée est jetée
    String version = "";

    Autoscore(MainActivity a) { act = a; }

    /** Adresse privée ou locale seulement : 10/8, 172.16/12, 192.168/16, 169.254/16, 127/8, ::1, « .local », nom sans point. */
    static boolean isLocalHost(String host) {
        if (host == null || host.isEmpty()) return false;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        if (h.startsWith("[") && h.endsWith("]")) h = h.substring(1, h.length() - 1);
        if (h.equals("::1")) return true;
        if (h.contains(":")) return false;
        if (h.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) {
            String[] p = h.split("\\.");
            int[] v = new int[4];
            for (int i = 0; i < 4; i++) { v[i] = Integer.parseInt(p[i]); if (v[i] > 255) return false; }
            return v[0] == 10 || v[0] == 127 || (v[0] == 172 && v[1] >= 16 && v[1] <= 31)
                || (v[0] == 192 && v[1] == 168) || (v[0] == 169 && v[1] == 254);
        }
        if (h.matches("[0-9.]+")) return false; // adresse mal formée
        return h.endsWith(".local") || !h.contains(".");
    }

    /** null si l'adresse est acceptée, sinon le message d'erreur. */
    static String check(String url) {
        try {
            URI u = new URI(url);
            if (!"http".equalsIgnoreCase(u.getScheme()) || u.getUserInfo() != null) return "adresse hors du réseau local";
            return isLocalHost(u.getHost()) ? null : "adresse hors du réseau local";
        } catch (Exception e) { return "adresse hors du réseau local"; }
    }

    /** Lecture d'une adresse ; lève une exception (message en français) si elle échoue. */
    static String fetch(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        try {
            c.setConnectTimeout(TIMEOUT_MS);
            c.setReadTimeout(TIMEOUT_MS);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            int code = c.getResponseCode();
            if (code != 200) throw new Exception("HTTP " + code);
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    if (out.size() > MAX_BODY) throw new Exception("réponse trop grosse");
                }
                return out.toString(StandardCharsets.UTF_8.name());
            }
        } finally { c.disconnect(); }
    }

    static String why(Exception e) {
        String m = e.getMessage();
        return m == null || m.isEmpty() ? "injoignable" : m;
    }

    void send(String type, Object... kv) {
        try {
            JSONObject l = new JSONObject();
            l.put("type", type);
            for (int k = 0; k + 1 < kv.length; k += 2) l.put((String) kv[k], kv[k + 1]);
            JSONObject d = new JSONObject();
            d.put("autoscore", l);
            act.push(d);
        } catch (Exception e) { /* */ }
    }

    /** Interrogation continue ; 'started', ou 'refused' (adresse hors réseau local : l'erreur part aussi à la page). */
    synchronized String start(String url) {
        stop();
        String bad = check(url);
        if (bad != null) { send("error", "error", bad); return "refused"; }
        final int my = ++gen;
        version = "";
        job = pool.schedule(() -> tick(url, my), 0, TimeUnit.MILLISECONDS);
        return "started";
    }

    void tick(String url, int my) {
        boolean ok = false;
        try {
            if (my != gen) return;
            String body = fetch(url + "/api/state");
            if (my != gen) return;
            if (version.isEmpty()) {
                try { version = fetch(url + "/api/version").trim(); } catch (Exception e) { /* facultative, réessayée au tour suivant */ }
            }
            send("state", "body", body, "version", version);
            ok = true;
        } catch (Exception e) {
            if (my == gen) send("error", "error", why(e));
        }
        synchronized (this) {
            if (my == gen) job = pool.schedule(() -> tick(url, my), ok ? POLL_MS : RETRY_MS, TimeUnit.MILLISECONDS);
        }
    }

    /** Un seul essai (version + état) pour TESTER. */
    synchronized String probe(String url) {
        String bad = check(url);
        if (bad != null) { send("probe", "ok", false, "error", bad); return "refused"; }
        pool.execute(() -> {
            try {
                String body = fetch(url + "/api/state");
                String v = "";
                try { v = fetch(url + "/api/version").trim(); } catch (Exception e) { /* facultative */ }
                send("probe", "ok", true, "version", v, "body", body);
            } catch (Exception e) { send("probe", "ok", false, "error", why(e)); }
        });
        return "started";
    }

    /** Arrêt de l'interrogation continue (page quittée, appli en arrière-plan, demande de la page). */
    synchronized void stop() {
        gen++;
        if (job != null) { job.cancel(false); job = null; }
    }

    void shutdown() {
        stop();
        pool.shutdownNow();
    }
}
