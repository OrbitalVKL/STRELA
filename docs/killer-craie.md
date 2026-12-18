# Killer « tableau à la craie » (0.38.0)

Demande de Guillaume du 17/12/2026, validée sur maquette fonctionnelle le 18/12 (« Go pour le dev »). Maquette (hors
dépôt, sert de référence visuelle et de comportement) : /mnt/project-files/killer-craie/maquette-fonctionnelle/index.html
(artefact https://claude.ai/artifact/EvYbn9U9zGpLec9uQ7PFXz). Elle remplace l'écran de jeu du Killer de la 0.34.0
(pavé de numéros + SIMPLE / DOUBLE / TRIPLE). Le tirage des numéros, l'écran de fin et le détail d'une partie restent.

## Règles (règles 2, `config.rules: 2`)

1. Tirage inchangé (main gauche, secteur 1 à 20 libre ; pris, bull, hors cible : relance).
2. Tout le monde part de 0 vie, sans plafond.
3. **Moins de 3 vies : on ne peut que DONNER.** Chaque touche donne m vies au propriétaire du numéro, soi ou un autre
   joueur encore en jeu. Le lanceur ne perd rien, personne ne perd rien.
4. **3 vies ou plus : KILLER** (réévalué après chaque fléchette). Chaque touche ENLÈVE m vies au propriétaire du numéro,
   soi compris. Seul un killer fait perdre des vies.
5. Rien sur un secteur sans propriétaire, le numéro d'un éliminé, le bull, hors cible.
6. Éliminé à −1 (sous 0). Volée de 3 fléchettes. Dernier en vie gagne.

Différence avec les règles 1 (0.34.0, parties sans `rules`) : un non-killer qui touche le numéro d'un autre ne perd plus
ses vies (effet `steal` → effet `give`). Les anciennes parties gardent leurs règles (recalculées avec `rules` absent).
Pas de règle spéciale du premier tour (Guillaume, 18/12 : « tant qu'on n'a pas trois vies on ne peut pas faire perdre de
vies, juste en donner » — c'est cette règle, permanente, qui évite les éliminations du début).

## Saisie (écran de jeu)

- On ne saisit plus une fléchette par un pavé : **toucher la ligne d'un joueur** (son numéro ou ses cœurs) = le lanceur a
  touché ce numéro. 2 ou 3 appuis sur la même ligne à moins d'1 s = double ou triple (une seule fléchette, m = 2 ou 3).
  Barre de temps sur la ligne pendant l'attente, cœurs concernés marqués, « −2 » / « +2 » affiché ; à la fin du délai
  (ou à un appui sur une autre ligne, ou SUIVANT) la fléchette est enregistrée `{ segment: numéro, multiplier: m }`.
- **SUIVANT** = les fléchettes restantes de la volée sont ratées : on enregistre des `{ segment: 0, multiplier: 1 }`
  jusqu'à la fin de la volée. Après la 3e fléchette, la main passe toute seule.
- **ANNULER** = retire le dernier geste : un appui en attente, sinon la dernière fléchette ; si la dernière fléchette est
  un raté, retire tous les ratés qui la précèdent dans la même volée (un SUIVANT entier). L'écran ne produit pas d'autre
  raté que ceux de SUIVANT.
- Rien d'autre n'est enregistré : l'état se recalcule toujours depuis config + fléchettes.

## Écran

- Bandeau : nom du joueur en cours seul, ses 3 fléchettes de la volée (à lancer : encadrée qui clignote ; en cours de
  saisie : pleine avec « ×2 » ; lancée : grisée, penchée, « D14 −2 », perte en rouge), verre de soirée, pause.
- Une ligne par joueur, dans l'ordre du tirage : case numéro (le joueur en cours : blanc sur rouge, avec ▶), avatar,
  nom, étiquettes (KILLER ; pour le lanceur « TIRE » revolver s'il est killer, « DONNE » cœur sinon ; « ENCORE EN JEU »
  à 0 vie), compteur « n VIES », cœurs : au moins 3 cases pleine largeur (grandes), plus au-delà de 3 (elles
  rétrécissent), filet après la 3e. Cœur plein noir, rouge chez un killer ; vide en pointillés.
- Killer : zone des cœurs cernée de rouge qui pulse. Ligne du joueur en cours cernée.
- Éliminé : ligne barrée, grisée, tête de mort « ÉLIMINÉ », non touchable ; alerte plein écran (tête de mort, ÉLIMINÉ,
  nom, arme) qui se ferme à l'appui ou après 2,2 s.
- Pied : ANNULER | SUIVANT, sans autre texte (SUIVANT mis en avant après la 3e fléchette).
- Animations : perte = une arme tire dans les cœurs (−1 revolver, pistolet, derringer, magnum ; −2 fusil à pompe,
  double canon, Winchester ; −3 Gatling, mitraillette, bazooka ; tirage au hasard sans répéter la précédente), cœurs
  brisés qui tombent, « −k » ; gain = cœur qui jaillit, « +k » ; passage killer = revolver qui glisse. Sons synthétisés
  (Web Audio, réglage Sons) ; animations coupées avec le réglage Animations.
- Exception à la DA (validée sur maquette) : rouge en jeu pour le numéro du lanceur et la zone du killer.

## Données (aucune migration)

`config.rules: 2` sur toute nouvelle partie ; magasin, sauvegarde, rangées en mémoire inchangés. Une partie de Killer
en cours d'avant la mise à jour continue dans le nouvel écran avec ses règles 1 (étiquettes tirées du moteur).
Un téléphone ≤ 0.37 lit une partie règles 2 avec les règles 1 (chiffres différents si un non-killer a donné des vies) :
mettre à jour les téléphones.
