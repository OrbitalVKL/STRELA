# Menu Entraînement en tuiles (demande du 11/12/2026)

Demande de Guillaume : retirer les onglets Coaché / Libre / Jeux de l'accueil de l'entraînement et les remplacer par
une seule liste de tout ce qu'on peut jouer, exercices et jeux confondus. Choisi sur maquettes, en tuiles « comme le
menu principal » : /mnt/project-files/entrainement-menu/maquettes/menu-tuiles-{sombre,clair}.png (source :
/mnt/project-files/entrainement-menu/source-maquettes/tuiles.html, tuiles.js : icônes SVG reprises dans le code).

## Écran `#/entrainement` (src/ui/screens/training.js › trainingHub)

De haut en bas :
1. Barre du haut (inchangée) ; bouton REPRENDRE LA SÉANCE s'il y a une séance en cours (inchangé).
2. Joueur : avatar, nom, sous-titre « NIVEAU <niveau> · <n> SÉANCES ».
3. Jeu de fléchettes en une ligne (`.trsetl`) : petit dessin du jeu choisi, « JEU DE FLÉCHETTES », son nom (ou « Sans jeu
   noté »), CHANGER ›. L'appui ouvre une feuille (`sheet-bg`/`sheet`) qui contient le choix des jeux d'aujourd'hui
   (setChips : jeux, « Sans jeu noté », ARMURERIE). Choisir un jeu ferme la feuille.
4. Gros bouton rouge (`.btn.accent.big.tr-propose`, `data-act="tr-start"`, `data-arg=<clé>`) : l'exercice proposé
   par le coach (`suggestNext`), nom en grand, « PROPOSÉ PAR LE COACH · <short> » en petit. Contour seul
   (`accent-line`) si une séance est en cours, comme avant.
5. Section « Tout ce qu'on peut jouer » + nombre, puis grille `.tiles3.trtiles3` (2 par rangée, même style que l'accueil).
   Ordre : `x01`, `cricket`, `libre`, puis les exercices débutant (`LEVEL_EXERCISES.debutant`), puis ceux de
   l'intermédiaire non déjà cités, puis `FUN_KEYS`. Liste exportée : `HUB_KEYS` (training.js).
6. Tuiles Stats / Conseils / Armurerie et « Dernières séances » : inchangées.

Une tuile (`button.tile3.trtile`, `data-key=<clé>`) : en haut icône (src/ui/trainicons.js) + nom en gras ; dessous
l'explication (`EXERCISES[k].short`) en petit, ni gras ni majuscules, couleur atténuée ; en bas le dernier résultat
(valeur + unité, ✓ si l'objectif du niveau est tenu, sinon JAMAIS ; rien pour Libre) et, pour X01, Cricket et Libre,
« RÉGLER › ». Appui sur une tuile d'exercice ou de jeu de cible : lance tout de suite (`tr-start`). Appui sur X01,
Cricket ou Libre : ouvre la feuille de réglages (`tr-sheet`), qui reprend les réglages d'avant (départ, sortie,
défis, manches pour X01 ; manches pour Cricket ; secteur, zone, nombre pour Libre), le (i) des règles, la ligne
« Dernière · objectif », et le bouton JOUER / VISER (`tr-start`). Fermer : ✕ ou retour. La feuille est remise à zéro dès qu'on quitte l'écran (lien ARMURERIE, etc.) : au retour, rien d'ouvert.
Ouvrir une feuille n'écrit pas le réglage `training` (seulement un changement de réglage ou le lancement).

**Séance en cours** : un appui sur une tuile (ou sur le bouton proposé, ou JOUER / VISER d'une feuille) demande d'abord
confirmation (« Une séance est en cours (<titre>). L'arrêter et commencer <exercice> ? », ANNULER / ARRÊTER ET COMMENCER).
Annuler garde la séance ; confirmer la range « arrêtée » et lance la nouvelle (actions `tr-start-no` / `tr-start-yes`).

## Supprimé

Onglets Coaché / Libre / Jeux (`tr-mode`, `.trmode`), bloc « EXERCICE PROPOSÉ » (`.propose`), liste des exercices du
niveau et les deux blocs repliés (exercices de l'autre niveau, jeux de cible : `tr-fold`, `tr-fold-fun`), bascule
X01 / Cricket (`tr-game kind|…`), carte de niveau sur l'accueil de l'entraînement (elle reste dans Stats ›
Entraînement). Le réglage `training.mode` mémorisé n'est plus lu (aucune migration, rien n'est perdu).

## Choix faits sans Guillaume

- Plus de (i) sur les tuiles d'exercice (la maquette n'en avait pas) : les règles restent dans l'écran de l'exercice.
- Le niveau et la progression vers le niveau suivant ne sont plus sur cet écran, seulement dans Stats › Entraînement.

## Écarts à la maquette (code)

- Les feuilles de réglages sont plein écran, comme les autres feuilles de l'appli (Règles, Pause) : fermeture par ✕ ou par le retour.
- Noms d'exercice du moteur sur les tuiles (« X01 solo », « Tour de l'horloge »…), pas les formes courtes de la maquette.
- Sur une tuile étroite, RÉGLER › passe sous la valeur.
