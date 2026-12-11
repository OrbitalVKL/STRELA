package fr.orbitalvkl.strela;

import android.webkit.JavascriptInterface;

/**
 * Passerelle de la variante « github » : celle du tronc commun (Bridge) et la mise à jour depuis l'appli (Updater).
 * Dans la variante play, ces fonctions n'existent pas : la page n'affiche ni bouton ni repère de mise à jour.
 */
public class UpdateBridge extends Bridge {
    final Updater updater;

    final Autoscore autoscore;

    UpdateBridge(MainActivity a, Updater u, Autoscore s) { super(a); updater = u; autoscore = s; }

    /** Comptage automatique (0.37.0) : interroge le boîtier Autodarts (url = http://hôte:3180), résultats par strela-native { autoscore }. */
    @JavascriptInterface
    public String autoscoreStart(String url) { return autoscore.start(url); }

    @JavascriptInterface
    public void autoscoreStop() { autoscore.stop(); }

    /** Un seul essai (version + état) : événement { autoscore: { type: 'probe', ok, version, body, error } }. */
    @JavascriptInterface
    public String autoscoreProbe(String url) { return autoscore.probe(url); }

    /** RECHERCHER UNE MISE À JOUR (Réglages) : interroge GitHub. */
    @JavascriptInterface
    public void checkUpdate() { updater.check(); }

    /**
     * Recherche automatique (lot 6), demandée par la page au lancement, hors partie, si le réglage le permet : GitHub
     * n'est interrogé qu'une fois par 24 h au plus ; sinon l'état gardé de la dernière recherche est renvoyé.
     */
    @JavascriptInterface
    public void autoCheckUpdate() { updater.autoCheck(); }

    @JavascriptInterface
    public void installUpdate() { updater.install(); }

    @JavascriptInterface
    public String updateState() { return updater.state().toString(); }
}
