package fr.orbitalvkl.strela;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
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
 * adresse privée ou locale exigée après résolution du nom (connexion à l'IP résolue, rien d'autre que http://hôte[:port]), redirections refusées, délais courts, corps limité à 256 Ko.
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

    /** Adresse locale : privée (10/8, 172.16/12, 192.168/16, IPv6 ULA fc00::/7), lien local (169.254/16, fe80::/10) ou boucle (127/8, ::1). */
    static boolean isLocalAddress(InetAddress ad) {
        if (ad == null) return false;
        if (ad.isSiteLocalAddress() || ad.isLinkLocalAddress() || ad.isLoopbackAddress()) return true;
        byte[] b = ad.getAddress();
        return b.length == 16 && (b[0] & 0xFE) == 0xFC; // ULA IPv6 fc00::/7 (isSiteLocalAddress ne la reconnaît pas)
    }

    /** Une adresse vérifiée : l'IP résolue (la connexion s'y fait directement, sans nouvelle résolution) et l'url qui l'utilise. */
    static final class Target {
        final String base;       // http://IP:port, sans chemin
        final String host;       // nom d'origine (en-tête Host)
        Target(String base, String host) { this.base = base; this.host = host; }
    }

    /**
     * Vérifie et résout l'adresse (à appeler sur le fil d'arrière-plan : la résolution d'un nom peut durer). Seulement
     * `http://hôte[:port]` : ni chemin, ni requête, ni fragment, ni identifiants. Le nom est résolu ici et l'adresse obtenue doit
     * être locale ; la connexion se fait à cette IP (pas de seconde résolution qui pourrait répondre autre chose).
     * Lève une exception « adresse hors du réseau local » sinon.
     */
    static Target resolve(String url) throws Exception {
        final String bad = "adresse hors du réseau local";
        URI u;
        try { u = new URI(url); } catch (Exception e) { throw new Exception(bad); }
        if (!"http".equalsIgnoreCase(u.getScheme()) || u.getUserInfo() != null || u.getHost() == null) throw new Exception(bad);
        String path = u.getRawPath();
        if ((path != null && !path.isEmpty() && !path.equals("/")) || u.getRawQuery() != null || u.getRawFragment() != null) throw new Exception(bad);
        String host = u.getHost();
        if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);
        InetAddress ad;
        try { ad = InetAddress.getByName(host); } catch (Exception e) { throw new Exception("boîtier introuvable"); }
        if (!isLocalAddress(ad)) throw new Exception(bad);
        String ip = ad.getHostAddress();
        int pct = ip.indexOf('%');
        if (pct >= 0) ip = ip.substring(0, pct); // portée IPv6 : gardée hors de l'url
        if (ip.contains(":")) ip = "[" + ip + "]";
        int port = u.getPort() < 0 ? 80 : u.getPort();
        return new Target("http://" + ip + ":" + port, host);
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

    /** Interrogation continue ; 'started' (la vérification de l'adresse et sa résolution se font sur le fil d'arrière-plan). */
    synchronized String start(String url) {
        stop();
        final int my = ++gen;
        version = "";
        job = pool.schedule(() -> begin(url, my), 0, TimeUnit.MILLISECONDS);
        return "started";
    }

    void begin(String url, int my) {
        Target t;
        try { t = resolve(url); } catch (Exception e) {
            if (my == gen) send("error", "error", why(e));
            synchronized (this) { if (my == gen) job = pool.schedule(() -> begin(url, my), RETRY_MS, TimeUnit.MILLISECONDS); }
            return;
        }
        tick(t, my);
    }

    void tick(Target t, int my) {
        boolean ok = false;
        try {
            if (my != gen) return;
            String body = fetch(t.base + "/api/state");
            if (my != gen) return;
            if (version.isEmpty()) {
                try { version = fetch(t.base + "/api/version").trim(); } catch (Exception e) { /* facultative, réessayée au tour suivant */ }
            }
            send("state", "body", body, "version", version);
            ok = true;
        } catch (Exception e) {
            if (my == gen) send("error", "error", why(e));
        }
        synchronized (this) {
            if (my == gen) job = pool.schedule(() -> tick(t, my), ok ? POLL_MS : RETRY_MS, TimeUnit.MILLISECONDS);
        }
    }

    /** Un seul essai (version + état) pour TESTER. */
    synchronized String probe(String url) {
        pool.execute(() -> {
            try {
                Target t = resolve(url);
                String body = fetch(t.base + "/api/state");
                String v = "";
                try { v = fetch(t.base + "/api/version").trim(); } catch (Exception e) { /* facultative */ }
                send("probe", "ok", true, "version", v, "body", body);
            } catch (Exception e) { send("probe", "ok", false, "error", why(e)); }
        });
        return "started";
    }

    /** Retour au premier plan : la page relance l'interrogation (coupée à onPause). Événement { autoscore: { type: 'resumed' } }. */
    void resume() { send("resumed"); }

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
