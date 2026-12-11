// Strela — bouton retour d'Android (lot 5) : la coquille appelle window.strelaBack() et ne fait sortir de l'appli
// (passage en arrière-plan) que si la page répond false, c'est-à-dire à l'accueil.
// Ordre : 1. fermer ce qui est ouvert (confirmation, correction, panneau, menu, sélection, aperçu d'import,
// recadrage), le plus « au-dessus » d'abord ; 2. en partie, ouvrir le menu pause (jamais de sortie en pleine partie) ;
// 3. remonter d'un écran (lien Retour de la barre du haut, sinon l'accueil) ; 4. à l'accueil : false.

// Commandes qui ferment quelque chose, de la plus « au-dessus » à la plus « en dessous ».
export const CLOSERS = [
  'sf-close',         // lot C1a : feuille FILTRES des stats
  'cmp-close',        // 0.33.0 : feuilles de Comparer (choix du joueur, choix du jeu)
  'sp-close',         // lot C1a : liste des joueurs des stats
  'voice-explain-no', // lot 9.3 : explication du micro (saisie à la voix)
  'badge-close',      // fenêtre d'un badge (lot 7.8)
  'tb-close',         // lot 8 du 23/11 : badge d'entraînement ou petit défi en séance
  'fix-cancel',       // correction d'une fléchette
  'abandon-no',       // confirmations du menu pause
  'ck-abandon-no',    // confirmations du menu pause du Cricket (lot 10)
  'resume',           // menu pause
  'ck-resume',        // menu pause du Cricket
  'ptd-del-no',       // détail d'une partie Killer / cible : confirmation de suppression
  'pt-abandon-no',    // 0.34.0 : confirmations du menu pause du Killer et des jeux de cible
  'pt-resume',        // 0.34.0 : menu pause du Killer et des jeux de cible
  'drinks-close',     // panneau des verres (lot 7.6)
  'soiree-end-no',    // terminer la soirée (lot 7.6)
  'sess-end-no',      // terminer depuis le bandeau « séance en cours » (0.27.4)
  'close-panel',      // panneau cible + historique
  'launch-no',        // LANCER pendant une partie
  'del-game-no',      // supprimer une partie
  'dash-fix-no',      // corriger les verres d'une soirée (0.8.1)
  'h2-cancel',        // sélection de l'historique (0.8.0)
  'delete-no',        // supprimer un joueur
  'archive-no',       // archiver un joueur
  'backup-no',        // confirmation d'import
  'backup-cancel',    // aperçu d'import
  'crop-cancel',      // recadrage de la photo
  'tr-sheet-close',   // 0.35.0 : feuille de réglages du menu Entraînement
  'tr-rules-close',   // lot 8 du 23/11 : règles de l'exercice, par-dessus la saisie
  'tr-pick-cancel',   // lot 8 du 23/11 : zone du nombre choisi au pavé (retour au choix du nombre)
  'tr-confirm-no',    // lot 8 : supprimer la séance (menu pause de l'entraînement)
  'tr-resume',        // lot 8 : menu pause de l'entraînement
  'tr-add-cancel',    // lot 8 : série suivante (libre)
  'tr-del-no',        // lot 8 : supprimer une séance (détail)
  'ds-del-no',        // lot 8 : supprimer un jeu de fléchettes
];

/**
 * Retour : vrai si la page l'a traité. `actions` : les commandes de l'appli (ACTIONS d'app.js) ; `go` : navigation.
 */
export function handleBack(actions, go, root = document.getElementById('app')) {
  if (document.body.dataset.rescue || !root) return false;
  const path = decodeURIComponent(location.hash.replace(/^#/, '')) || '/';
  for (const act of CLOSERS) {
    const el = root.querySelector(`[data-act="${act}"]:not([disabled])`);
    if (el && actions[act]) { actions[act](el.dataset.arg, el, null); return true; }
  }
  if (path === '/jeu') { if (actions.pause) actions.pause(); return true; }
  if (path === '/killer' || path === '/cible') { if (actions['pt-pause']) actions['pt-pause'](); return true; }
  if (path === '/cricket') { if (actions['ck-pause']) actions['ck-pause'](); return true; }
  if (path === '/entrainement/jeu') { if (actions['tr-pause']) actions['tr-pause'](); return true; }
  const up = root.querySelector('header.top a.back');
  if (up) { go(up.getAttribute('href')); return true; }
  if (path === '/' || path === '') return false;
  go('#/');
  return true;
}

/**
 * Le retour aurait-il un effet dans la page (sans rien faire) ? Faux seulement à l'accueil sans rien d'ouvert, et sur
 * l'écran de secours : la coquille laisse alors Android jouer son retour prédictif vers l'écran d'accueil (lot 6).
 */
export function backHandled(root = document.getElementById('app')) {
  if (document.body.dataset.rescue || !root) return false;
  const path = decodeURIComponent(location.hash.replace(/^#/, '')) || '/';
  if (CLOSERS.some(act => root.querySelector(`[data-act="${act}"]:not([disabled])`))) return true;
  return !(path === '/' || path === '');
}
