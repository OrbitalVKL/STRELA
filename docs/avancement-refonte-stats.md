# Avancement — refonte des stats (08/12/2026)

Cahier : docs/refonte-stats-2026-12.md. Reprise : relire ce journal et `git status`, vérifier la CI de la dernière PR.

| Lot | Version | État | Branche / PR |
|---|---|---|---|
| A Identité | 0.26.1 | fait, publié | PR 56 |
| B Moteur unique | 0.27.0 | fait, publié | PR 57 |
| F Départs 101/201 | 0.27.1 | fait, publié | PR 58 |
| C1 Stats › Parties (entrée, filtres, écran joueur) | 0.27.2 | fait, publié | PR 59 |
| C2 résumé de partie, séances d’amis | 0.27.3 | à faire | |
| C3 clôture auto + bandeau | 0.27.4 | codé (tests verts), à relire | |
| C4 soirée + ménage | 0.28.0 | à faire | |
| D Stats › Entraînement | 0.29.0 | à faire | |

## Journal
- 08/12 : démarrage ; agents et règle CLAUDE.md en place (lot A) ; docs de la refonte créés.
- 08/12 : lot B fusionné (PR 57, revue traitée). Prochain : lot F (101 et 201), puis C, D.
- 08/12 : lot F fusionné (PR 58 ; sync fmt 2, PROTO 2, records ≥ 301). Prochain : lot C (Stats › Parties) — gros lot, à découper en C1 (entrée + joueur + filtres), C2 (résumé de partie + séances d'amis), C3 (clôture auto + bandeau), C4 (soirée + ménage).
- 09/12 : C1 fusionné (PR 59, 0.27.2). Prochain : C2 (résumé de partie maquette 04 en haut du détail d'une partie ; séances d'amis ami → séance en 3 taps).
- 09/12 : C2 codé et commité (46ab99e, 0.27.3), revue faite : à corriger après C3 (double échappement Cricket, tuiles Cricket par manche/mode, doublons Fléchettes pour finir / bloc Joueurs / Classement / « n volées », fiche d'un joueur non listé, cache des recalculs, phrase tutoyée, étoile tronquée). C3 (clôture auto) en cours dans l'arbre de travail.
- 09/12 : C3 codé (0.27.4) : engine/autoclose.js, store.js (autoCloseSweep, reopenAuto), ui/session-banner.js ; docs/interface.md « Version 0.27.4 ». Décisions : activité = `activeAt` (les fléchettes n'ont pas d'heure), partie à moitié jouée gardée reprenable, boutons « EN COURS » de l'accueil conservés à côté du bandeau.
