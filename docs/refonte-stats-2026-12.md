# Refonte des stats — cahier du 08/12/2026 (lots A → B → F → C → D)

Prompt maître donné par Guillaume (via l'architecte). Maquettes : `docs/maquettes-refonte-stats/` (html + png ; refaites au
besoin ; 01 entrée Stats, 02 Parties › joueur, 03 filtres, 04 résumé de partie, 05 / 05a / 05b / 05c entraînement,
06 tri des séances, 07 séance en cours). Journal : `avancement-refonte-stats.md`. Décisions : `decisions-refonte-stats.md`.

## Autonomie (prime sur CLAUDE.md)
1. Aucune question à Guillaume ; décisions notées dans `decisions-refonte-stats.md`. Doute → option non destructive.
2. Fusion et publication de chaque lot dès `ci / tests` et les 4 `ci / grille` verts, sans redemander (08/12/2026).
3. Enchaîner A → B → F → C → D sans s'arrêter. Journal d'avancement commité à chaque étape.
4. Aucune perte de données : pas de migration destructive ; toute suppression = choix explicite, après sauvegarde auto.
5. Un message court par lot publié : **Fait** (3 lignes) / **À toi** (≤ 3 points sur le Pixel 10 Pro). Interface en français.
6. Limite d'utilisation : commiter, pousser, mettre à jour le journal, se replanifier ; au réveil relire le journal et `git status`.
7. Sous-agents : `eclaireur` (lecture), `codeur` (code), `relecteur` (obligatoire avant fusion, bloquants et importants traités).

## Décisions de Guillaume (ne pas rediscuter)
- Entrée : Accueil → Stats → Parties ou Entraînement → joueur (sélecteur d'avatars dans la barre de titre, profil principal
  présélectionné, amis en lecture seule). Plus de raccourci « Hier » ; Historique et Séances quittent l'accueil.
- Filtres discrets : période (7 j, 30 j, tout, plage), mode et départ (101…701, Cricket), exercice, jeu de fléchettes,
  source (toutes, locales, en ligne), derrière un bouton FILTRES (feuille du bas) ; ligne d'état avec ✕ Réinitialiser ;
  période et filtres mémorisés d'un écran à l'autre.
- Refonte, pas surcouche : un chiffre n'apparaît qu'une fois par écran ; les chiffres clés ouvrent la fiche du chiffre ;
  chaque lot supprime les anciens écrans qu'il remplace (anciennes routes redirigées) ; aucune information perdue.
- Calculs : séances mises de côté exclues partout ; « Réussite au double de fin » ≠ « Fléchettes dans un double » (bull
  compris) ; le Cricket entre partout ; forme du soir = comparée à toutes les parties hors soirée.
- « Habitude » = moyenne de toutes les parties précédentes du joueur hors soirée en cours (entraînement : toutes les
  séances précédentes du même type, hors celle affichée). Une seule définition, (i) replié, valeur affichée.
- Identité : l'entraînement est au nom du profil principal (fait au lot A).
- Clôture automatique des soirées et séances après 6 h d'inactivité (à l'ouverture), fin = dernière activité, bandeau
  « Séance en cours » + TERMINER, message de clôture avec réouverture.
- Entraînement en deux familles : Exercices et Parties solo (X01, Cricket) ; pas de précision en cm pour les parties solo.
- Départs 101 et 201 en jeu normal et en entraînement solo.
- DA inchangée (pas de bleu de lien ; explications derrière (i) ; valeurs sur les points des courbes ; retour = écran d'origine).

## Lots
- **A (0.26.1)** Identité — fait, publié (PR 56).
- **B (0.27.0)** Moteur de stats unique (`indicators.js` source ; `stats.js` réduit), `docs/glossaire-stats.md`, module de
  libellés unique, habitude et comparaison uniques, Cricket intégré (classement, soirée), tests de non-régression ;
  règles tranchées : pire volée = volées complètes de 3 fl. hors finition et bust ; abandons exclus des victoires et du
  dénominateur, listés à part ; Cricket : volée ouverte non comptée ; « Roi des uns » sur la période affichée ; même date
  pour un record partout.
- **F (0.27.1)** Départs 101 et 201 (`START_SCORES`, newgame, entraînement X01 solo, finitions, filtre par départ).
- **C (0.28.0)** Stats › Parties : entrée Stats, joueur (3 étages : dernière séance, chiffres clés, courbe ; blocs repliés),
  panneau FILTRES, résumé de partie, séances d'amis, clôture automatique + bandeau « Séance en cours », soirée alignée sur
  le glossaire, ménage (anciens écrans redirigés, Profil = identité).
- **D (0.29.0)** Stats › Entraînement : Exercices et Parties solo, fiche d'une séance solo, ménage (`trainstats.js`,
  `#/tableau/e`, Séances, Records fusionnés).
- Qualité : cibles ≥ 44 px, aucun libellé tronqué, un seul format de date, états vides, courbes lisibles, contraste ≥ 4,5:1 ;
  test « même indicateur deux fois sur un écran » ; liste des routes supprimées dans la PR ; check-layout et captures.
