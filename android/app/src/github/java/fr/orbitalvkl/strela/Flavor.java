package fr.orbitalvkl.strela;

import android.content.IntentFilter;

import androidx.core.content.ContextCompat;

/**
 * Variante « github » (APK publié en release GitHub, lot 6) : mise à jour depuis l'appli (Updater) et ses fonctions de
 * passerelle (UpdateBridge). La variante play a son propre Flavor, sans rien de cela.
 */
class Flavor {
    final MainActivity act;
    final Updater updater;
    final Autoscore autoscore;

    Flavor(MainActivity a) { act = a; updater = new Updater(a); autoscore = new Autoscore(a); }

    Bridge bridge() { return new UpdateBridge(act, updater, autoscore); }

    /** Appli en arrière-plan ou page rechargée : le comptage automatique s'arrête (la page le relance si besoin). */
    void pause() { autoscore.stop(); }

    /** Retour au premier plan : la page relance l'interrogation que pause() a coupée. */
    void resume() { autoscore.resume(); }

    /** Retour de l'installateur d'Android (PackageInstaller). */
    void start() {
        ContextCompat.registerReceiver(act, updater.receiver, new IntentFilter(Updater.ACTION), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    void stop() {
        autoscore.shutdown();
        try { act.unregisterReceiver(updater.receiver); } catch (Exception e) { /* */ }
    }
}
