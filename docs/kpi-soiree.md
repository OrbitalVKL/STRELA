# Bilan de soirée tous jeux et compteur de verres unique (0.35.0)

Demande de Guillaume du 11/12/2026, choisie sur maquettes (hors dépôt : /mnt/project-files/kpi-soiree/, A à D pour les
écrans, export-1 et export-2 pour l'export ; plan : plan.md). Analyse faite sur sa sauvegarde du 11/12 (soirée du 10/12).

## Constats

- Le Cricket n'avait pas d'identifiant de soirée : rattaché « à l'heure » (`soireeCricketGames`). Compté au classement,
  absent des cartes des joueurs, des faits marquants, des chiffres et du rapport (HPV, Cricket seul : que des tirets).
- Killer et jeux de cible à plusieurs (0.34.0) : hors soirée.
- Verres : rangés dans les parties (`g.drinks`), recopiés (`drinksBefore`), déplacés au lancement (`claimSoireeDrinks`) et
  à la fin de la soirée (`endSoireeCore`). Le 10/12, 2 verres de Guillaume et 2 de Jérémy ont disparu de la partie 1
  (on ne les voit plus que dans `drinksBefore` des parties 2 et 3). Cause la plus probable : `soireeRemoveDrink` (bouton −
  de l'écran Soirée) qui retire le dernier verre d'une partie close sans `recomputeSoiree`. Aucun verre n'était journalisé.

## Règles retenues

### 1. Toute partie lancée pendant une soirée en fait partie
- X01 (déjà), Cricket, Killer, jeux de cible à plusieurs : champ `soiree` (facultatif, déjà lu par `withDrinks`) posé au
  lancement quand une soirée est en cours, et ses joueurs rejoignent la soirée. Aucune migration de base.
- Anciennes parties de Cricket : au chargement, une fois, celles que la règle à l'heure rattache (`cricketSoireeMap`)
  reçoivent `soiree` en clair (écrites en base). Ensuite le modèle lit seulement `g.soiree` ; la règle à l'heure reste
  comme repli pour une sauvegarde importée d'un vieux téléphone (même passe à l'import).
- Les parties d'amis (`owner`) ne sont jamais réécrites.

### 2. Les verres d'une soirée : un registre unique
- Réglage `soirees` (magasin `settings`, aucune migration de base) :
  `{ [idSoirée]: { drinks: [{ p, t, v?, g?, at?, found? }] } }` — `p` joueur, `t` instant, `v: 0.5` pinte (absent : verre de
  25 cl), `g`/`at` partie en cours et place dans la partie quand le verre est pris en jeu, `found: true` verre retrouvé.
- C'est la seule source des comptes de la soirée (tableau de bord, rapport, résumé, écran Verres, bouton verre).
- +1 : ajoute une entrée. Si une partie de la soirée est en cours et que le joueur y joue, l'entrée porte `g`/`at` et le
  verre est AUSSI écrit dans `g.drinks` comme avant (historique de la partie, fiche de score, alcoolémie, moyenne au fil
  des verres, vieux téléphones et amis qui reçoivent la partie). `drinksBefore` est toujours écrit au lancement, calculé
  depuis le registre.
- − : retire la dernière entrée du joueur dans le registre ; si elle porte `g`, retire aussi ce verre (même `t`) de
  `g.drinks` de cette partie (en cours ou close) et recalcule les `drinksBefore` de la soirée.
- Corriger les verres depuis le détail d'une partie (`editGameDrinks`) met le registre à jour (ajout avec `g`, retrait de
  l'entrée de même `t`).
- Plus de verres « hors partie » dans `store.soiree.drinks`, plus de `claimSoireeDrinks`, plus de déplacement de verres à la
  fin de la soirée (la fin n'est plus jamais refusée pour des verres). Les verres hors partie vivent dans le registre seul.
- Soirée sans registre (ancienne) : reconstruite (migration ci-dessous). Partie sans soirée : verres dans `g.drinks` comme
  avant (pas de registre).
- Chaque +1 / − est noté au journal (`log('verres', …)`).

### 3. Migration des verres (au chargement, idempotente)
Pour chaque soirée connue (identifiants `soiree` des parties à soi + soirée en cours) sans entrée dans `soirees` :
1. chaque verre de `g.drinks` des parties de la soirée → entrée `{ p, t, v?, g, at }` ;
2. verres hors partie de la soirée en cours (`store.soiree.drinks`) → entrées sans `g` ;
3. verres retrouvés : parties prises dans l'ordre ; si `drinksBefore[p]` d'une partie dépasse les verres (en unités, une
   pinte = 2) de `p` déjà comptés avant elle, la différence est recréée en verres de 25 cl, `t` = début de cette partie − 1 s,
   `found: true` (soirée du 10/12 : Guillaume +2, Jérémy +2) ;
4. rien n'est retiré des parties (`drinks`, `drinksBefore`, `drinksRaw`, `drinksTournee` restent).

### 4. Sauvegarde
- Export : `settings.soirees`. Import REMPLACER TOUT : remplacé (sinon reconstruit par la migration). FUSIONNER : union
  par soirée, sans doublon (clé `p` + `t`). Une sauvegarde sans `soirees` reste lue.

## Écrans (maquettes A à D)
- Tableau de bord `#/soiree/<id>` : jeux de la soirée (X01, Cricket, Killer, Exercices), classement tous jeux (victoires /
  parties, détail par jeu), les parties dans l'ordre (heure, jeu, vainqueur), cartes des joueurs avec un bloc par jeu joué
  (X01 : moyenne, meilleure volée, busts ; Cricket : marques par volée, marques, meilleure volée ; Killer : victoires,
  éliminations, fois killer ; Exercices : exercice, place, score), bloc Verres lu dans le registre (total, litres, par
  joueur, au fil de la soirée).
- Écran Verres (`#/soiree`, partie haute) : bascule verre / pinte, une rangée par joueur de la soirée avec −, compte, +1,
  derniers verres.
- Bouton verre avec le total de la soirée dans la barre de chaque jeu (X01, Cricket, Killer, cible) quand une soirée est en
  cours ; il ouvre l'écran Verres.

## Export (maquettes export-1, export-2)
Rapport en 4 feuilles A4 (remplace A podium / B chronologie / C duels / D chiffres) :
1. **Bilan** : podium, la soirée en chiffres (parties par jeu, fléchettes, verres, moqueries), classement tous jeux
   (victoires, parties, X01 v/p, Cricket v/p, verres, moqueries), trophées dont ceux de la honte (motarde du fossé,
   roi des uns, roi du bust).
2. **Par jeu** : un tableau par jeu joué avec tous les chiffres (meilleur du soir en noir), verres, défis.
3. **Les moments** : partie par partie (heure, jeu, vainqueur) avec moqueries (moto, roi des uns, série, bust, zéro,
   volée sous 20 — recalculées depuis les fléchettes avec `ranking.js › flop` et la règle de `motoFlop`, rien d'enregistré),
   volées à 100+, meilleure volée de Cricket de chaque partie, défis réussis, verres ; palmarès des loosers (0.36.0).
4. **Duels et cibles** : comme avant, Cricket compris dans les duels.
Résumé à partager (1080 × 1920) : vainqueur, classement tous jeux, 4 moments forts, verres.

Réalisé (0.35.0) : `src/engine/moments.js › soireeMoments(games, m, { name, drinks, quote })` (m = `soireeModel`), rapport
`src/ui/soireereport.js › drawSoireeReport(m, who, mk, { moments })`, résumé `soireesummary.js › drawSoireeSummary(m, who, { moments })`
et `summaryMoments`. La règle de la moto (`motoFlop`, `isAngelina`) vit dans `engine/ranking.js` (game.js l'importe). Une volée = une
moquerie au plus ; les « sous 20 » comptent dans le total des moqueries. Débordement de la feuille 3 : lignes regroupées par genre,
puis une ligne par partie, puis réduction jusqu'à 60 % et « … et n parties de plus » (jamais de page de suite).
