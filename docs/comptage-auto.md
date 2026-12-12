# Comptage automatique (Autodarts) — 0.37.0

## Ce que ça fait

Une touche AUTO dans la saisie (X01, Cricket, entraînement) : les fléchettes vues par les caméras entrent dans Strela comme si on
les avait tapées. Aucun écran de jeu ne change : VALIDER valide la volée, ANNULER corrige comme en manuel, le pavé reste
prioritaire. Le point d'impact donné par Autodarts est enregistré comme un doigt posé sur la cible (champ `pos`, repère de Strela).
Le seul écran nouveau est Réglages › Comptage auto (`#/reglages/comptage-auto`).

## Matériel

Installation du boîtier, simulateur et contrôle de santé : [poste-comptage.md](poste-comptage.md) (dossier `poste/`).

Autodarts (logiciel fermé) tourne sur un boîtier relié à 3 caméras (OV9732, LED) : d'abord un laptop Ubuntu, plus tard un
Raspberry Pi 5 (2 Go). Son Board Manager répond en HTTP sans authentification sur le port 3180 du réseau local :
`GET /api/state` (instantané de la volée) et `GET /api/version`. Strela interroge `/api/state` environ 4 fois par seconde.

## Formes lues (src/engine/autoscore.js)

- **2.0** (ex. 2.0.2) : `segment { name, number, bed, multiplier }`, `coords { x, y }`, `numThrows`, `status` « Throw », événements « Throw detected » / « Takeout started » / « Takeout finished ».
- **2.1** (depuis fin octobre 2026) : champs à plat en camelCase (`segmentName`, `coordsX`, `coordsY`, `failed`), événements `throwDetected`, `takeoutStarted`, `takeoutFinished`.
- Toute autre forme = « forme inconnue » : dit à l'écran (touche PERDUE), rien n'est compté.

## Repère

Autodarts : bull ≈ (0, 0), y positif vers le 20. Strela : y vers le bas, rayon 1 = bord extérieur du double.
Conversion `toStrelaPos` : `[x / AD_RADIUS, -y / AD_RADIUS]`. **`AD_RADIUS = 1` est à confirmer sur le vrai matériel.**
Un point qui ne retombe pas sur la case annoncée est jeté (la case reste comptée, sans `pos`).

## Suivi de la volée (tracker) et pause

Le tracker dédoublonne par rang dans la volée (0 à 2) : instantanés répétés = rien de plus. Il émet `dart` (nouvelle fléchette),
`revise` (Autodarts a changé une fléchette déjà vue), `takeout` (retrait fini ou cible vide), `unknown`.
Après VALIDER côté Strela, `hold()` : tout est ignoré jusqu'au retrait des fléchettes (touche RETRAIT).
Après une coupure, `reset()` : si on était en pause, les fléchettes déjà plantées ne sont pas rejouées ; sinon reprise en cours de volée.
Après `reset()`, une cible vide alors qu'on suivait des fléchettes (ou qu'on était en pause) vaut retrait (`takeout`).

Règles du contrôleur (src/ui/autoscore.js) :
- **Une seule fois** : la fléchette de rang i de la volée caméra n'est jouée que si la volée de Strela en compte exactement i ; sinon
  (déjà tapée à la main) elle est ignorée.
- **À l'allumage** : fléchettes déjà plantées = vues (attente du retrait), jamais injectées.
- **Fin de manche ou de partie aux caméras** : la volée entre au journal (`ok`), puis pause jusqu'au retrait ; chaque (re)départ de
  l'interrogation repart d'un suivi neuf (les rangs de l'ancienne volée sont oubliés).
- **Révision d'Autodarts** : appliquée (ANNULER puis rejouer) seulement si la fléchette vient des caméras, n'a pas été touchée à la
  main et est la dernière de la volée de Strela ; sinon ignorée.
- **Pause, panneau, fenêtre des verres** (saisie pas prête) : la fléchette vue est gardée et rejouée dès que la saisie est prête
  (si la règle « une seule fois » le permet).
- **Retour au premier plan** (APK : la coquille coupe à `onPause` et envoie `{ autoscore: { type: 'resumed' } }` à `onResume` ; page :
  `visibilitychange`) : l'interrogation repart ; la touche reste en `ATTENTE` jusqu'au premier instantané reçu.

## Journal et fiabilité

Réglage `autoscoreLog` (500 entrées au plus, dans la sauvegarde avec tous les réglages) : `fix` quand une fléchette venue des
caméras est annulée puis remplacée, `ok` pour une fléchette gardée sans correction. `reliability()` : part de fléchettes justes
sans correction, triples · doubles · bull, et un penchant (secteurs toujours du même côté, couronnes toujours vers
l'intérieur ou l'extérieur) avec la phrase « refais la calibration dans Autodarts ». Les fléchettes caméra sont repérées en
mémoire du contrôleur : aucun champ nouveau en base.

## Touche et états

Icône appareil photo + `AUTO`, à côté de la touche VOIX (seule quand VOIX est masquée, ce qui est le cas par défaut) (rangée S / D / T en X01 ; même endroit au Cricket et à l'entraînement).
États : éteinte ; `ATTENTE` (allumée, aucun instantané reçu encore) ; allumée ; `RETRAIT` (pause jusqu'au retrait) ; `PERDUE` (liaison perdue après 3 échecs de suite, ou forme inconnue ;
réessai toutes les 2 s, saisie à la main). Visible seulement si le comptage est possible ici et si un hôte est réglé.

## VOIX masquée

La touche VOIX n'est plus affichée sauf si le réglage `voiceKey` vaut `true` (Réglages › Saisie : « Touche VOIX en jeu »).
Tout le code de la voix reste (voiceinput.js, engine/voice.js, passerelle `listen*`).

## Réseau

- **APK github** : la coquille lit elle-même le boîtier (`Autoscore.java`, variante github seulement) : `autoscoreStart(url)`,
  `autoscoreStop()`, `autoscoreProbe(url)` ; événement `strela-native { autoscore: { type: 'state' | 'error' | 'probe', … } }`.
  Un fil d'arrière-plan, `HttpURLConnection`, délais 1,5 s, corps ≤ 256 Ko, redirections refusées, arrêt en arrière-plan
  (`onPause`, relance par l'événement `resumed` à `onResume`), quand la page se recharge et à la destruction de l'activité.
- **Trafic en clair** : le manifeste commun garde `usesCleartextTraffic="false"`. La variante github ajoute un
  `network_security_config` (`cleartextTrafficPermitted="true"`) : Android ne sait pas limiter le clair à une plage d'IP. La vraie
  protection est la **garde d'adresse privée** d'`Autoscore.java` : l'adresse est de la forme `http://hôte[:port]` seulement (ni chemin, ni requête, ni fragment), le
  nom est résolu (`InetAddress.getByName`, sur le fil d'arrière-plan), l'adresse obtenue doit être locale (privée 10/8, 172.16/12,
  192.168/16, IPv6 ULA fc00::/7, lien local, boucle) et la connexion se fait à cette IP résolue (pas de seconde résolution) ; sinon
  refus (« adresse hors du réseau local »). Dans la page, `hostUrl` accepte `[fe80::1]:3180` ; une IPv6 sans crochets est un hôte sans port.
- **Variante play** : ni INTERNET, ni clair, ni réglage, ni touche.
- **Navigateur** : seulement si la page est servie en `http:` (poste de dev, tests). Une page `https:` (GitHub Pages) ne peut pas
  joindre un boîtier en `http:` : le comptage auto n'y est pas proposé et l'écran Réglages le dit.

## Pas fait

- Les corrections servent à mesurer la fiabilité et à alerter (recalibrer) : elles n'entraînent pas Autodarts (logiciel fermé).
- « Vérifier la précision des caméras » (mesure avec un point d'impact exact relevé) : prévu, pas dans ce lot.
- Killer et jeux de cible à plusieurs ; partie en ligne ; QR code du boîtier (aucun lecteur de QR dans l'appli).
- Cricket et entraînement : pas de position enregistrée là où la saisie au doigt n'en garde pas.

## À vérifier sur le vrai matériel

`AD_RADIUS` ; sens de `y` ; noms exacts (Bull / D25 / 25) ; forme réelle de l'instantané 2.0 et 2.1 ; durée d'un retrait ;
cadence de 4 lectures par seconde sur le Pi ; comportement quand le téléphone est sur un autre sous-réseau (Wi-Fi invité) ;
rebonds (`bouncer`) ; adresse `.local` résolue par Android ; en-tête CORS du Board Manager (usage navigateur sur le laptop : le faux
boîtier envoie `Access-Control-Allow-Origin: *`, le vrai est à vérifier) ; `AD_RADIUS` et sens de y (déjà cités plus haut, à mesurer avec un point connu).
