# Avancement — refonte des stats (08/12/2026)

Cahier : docs/refonte-stats-2026-12.md. Reprise : relire ce journal et `git status`, vérifier la CI de la dernière PR.

| Lot | Version | État | Branche / PR |
|---|---|---|---|
| A Identité | 0.26.1 | fait, publié | PR 56 |
| B Moteur unique | 0.27.0 | fait, publié | PR 57 |
| F Départs 101/201 | 0.27.1 | fait, publié | PR 58 |
| C1 Stats › Parties (entrée, filtres, écran joueur) | 0.27.2 | fait, publié | PR 59 |
| C2 résumé de partie, séances d’amis | 0.27.3 | fait, publié | PR 60 |
| C3 clôture auto + bandeau | 0.27.4 | fait, publié (3 revues) | PR 60 |
| C4 soirée + ménage | 0.28.0 | fait, publié (C4a soirée, C4b ménage ; 1 revue) | PR 61 |
| D Stats › Entraînement | 0.29.0 | fait (D1 entrée et Exercices, D2 Parties solo, D3 ménage) ; en attente de PR | |

## Journal
- 08/12 : démarrage ; agents et règle CLAUDE.md en place (lot A) ; docs de la refonte créés.
- 08/12 : lot B fusionné (PR 57, revue traitée). Prochain : lot F (101 et 201), puis C, D.
- 08/12 : lot F fusionné (PR 58 ; sync fmt 2, PROTO 2, records ≥ 301). Prochain : lot C (Stats › Parties) — gros lot, à découper en C1 (entrée + joueur + filtres), C2 (résumé de partie + séances d'amis), C3 (clôture auto + bandeau), C4 (soirée + ménage).
- 09/12 : C1 fusionné (PR 59, 0.27.2). Prochain : C2 (résumé de partie maquette 04 en haut du détail d'une partie ; séances d'amis ami → séance en 3 taps).
- 09/12 : C2 codé et commité (46ab99e, 0.27.3), revue faite : à corriger après C3 (double échappement Cricket, tuiles Cricket par manche/mode, doublons Fléchettes pour finir / bloc Joueurs / Classement / « n volées », fiche d'un joueur non listé, cache des recalculs, phrase tutoyée, étoile tronquée). C3 (clôture auto) en cours dans l'arbre de travail.
- 09/12 : C3 codé (0.27.4) : engine/autoclose.js, store.js (autoCloseSweep, reopenAuto), ui/session-banner.js ; docs/interface.md « Version 0.27.4 ». Décisions : activité = `activeAt` (les fléchettes n'ont pas d'heure), partie à moitié jouée gardée reprenable, boutons « EN COURS » de l'accueil conservés à côté du bandeau.
- 09/12 (limite d'utilisation atteinte, reprise prévue 03:42 UTC) : branche claude/magical-goodall-bo293x contient C2 (46ab99e) et C3 (c521309) PLUS un état de travail non terminé (commit « WIP »). À faire à la reprise, dans l'ordre :
  1. Finir les corrections de la revue C2 (agent codeur a195ef2… interrompu ; dernier constat : « X01 dartsToFinish utilise encore avg, passer à fin » dans src/engine/resume.js) : voir la liste dans le journal du 09/12 plus haut (double échappement Cricket, tuiles Cricket par manche/mode, doublons Fléchettes pour finir / blocs Joueurs-Classement / « n volées », tuile non liée si joueur hors statsPlayers, cache playerStats, titre « Tour par tour » unique, joueur par défaut du contexte, phrase 3e personne, abandon sans flèche, entiers sans décimale, étoile hors ellipse, date Cricket jj/mm).
  2. Finir les corrections de la revue C3 (agent codeur af0e9a0… interrompu) — BLOQUANT B1 : verres d'une partie en cours vide perdus à la clôture auto ; I1 verres hors partie sans partie hôte ; I2 relire la base avant de clore (deux onglets) ; I3/I4 retirer boutons « SOIRÉE/ENTRAÎNEMENT EN COURS » de home2 au profit du bandeau + pas de nombre de parties dans le bandeau sur Stats ; m1 resaveAll, m2 activeAt soirée, m3 Cricket d'ami, m4 redessin séance vide, m5 setChanges au ROUVRIR, m6 compte du bandeau, m8 REMPLACER TOUT vide autoNotices. Tests de reproduction : /tmp/.../scratchpad/head/tests-repro/repro.test.js (peut avoir disparu : les réécrire).
  3. `node --test` vert, push, PR (0.27.4, lots C2+C3), CI verte, fusion. Puis C4 (soirée alignée glossaire + ménage des anciens écrans + redirections + Profil = identité), puis lot D (0.29.0), puis message final.

- 09/12 : C2 + C3 fusionnés (PR 60, 0.27.4) après 3 revues ; les points 23-26 ci-dessus sont soldés. C4 (0.28.0) démarre.
- 09/12 : C4 fusionné (PR 61, 0.28.0). Lot D (0.29.0) démarre : D1 (entrée, Exercices, filtres), D2 (Parties solo, fiche séance solo), D3 (ménage).
- 09/12 : D3 codé (0.29.0) : ménage de l'entraînement (trainstats.js, #/tableau/e, onglet Entraînement du profil, Records d'entraînement supprimés et redirigés ; exports déplacés en bloc « Exporter », records et comparaison des jeux en blocs repliés). Liste : docs/decisions-refonte-stats.md « Lot D3 ». Lot D fait ; reste PR, CI, fusion.
- 09/12 : D fusionné (PR 63, 0.29.0). Refonte terminée : A, B, F, C (C1–C4), D publiés. Hors lot : v0.28.1 (PR 62, demande de Guillaume : records sur toutes les parties, règle ≥ 301 du lot F annulée).
