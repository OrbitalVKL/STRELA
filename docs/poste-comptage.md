# Boîtier de comptage : guide pas à pas

Le boîtier de comptage est l'ordinateur qui regarde la cible avec 3 caméras et dit à Strela où sont les fléchettes.
Il fait tourner **Autodarts** (logiciel gratuit, fermé, qu'on installe tel quel). Strela le lit par le Wi-Fi (touche AUTO,
voir [comptage-auto.md](comptage-auto.md)).

- **Phase 1** : le laptop Dell, démarré sur une clé USB avec Ubuntu (le disque du laptop n'est pas touché).
- **Phase 2** : un Raspberry Pi 5 (2 Go), seul dans son coin, sans écran. Seule l'adresse change dans Strela, et le
  script est le même.

Usage strictement privé.

## Ce qu'il faut

- 3 caméras USB OV9732 100° (1280 × 720) et un anneau LED blanc neutre (4000 à 5000 K) autour de la cible.
- Phase 1 : le laptop, une clé USB 3.1 de 64 Go (Ubuntu y sera installé) et une seconde clé de 8 Go au moins (pour
  l'installateur d'Ubuntu, effacée ensuite).
- Phase 2 : Raspberry Pi 5 2 Go, son alimentation officielle 27 W (indispensable : sinon les caméras manquent de courant),
  une carte microSD de 32 Go, le boîtier avec ventilateur.
- Un compte Autodarts gratuit (play.autodarts.io) : il sert à relier le boîtier et à calibrer. L'abonnement payant n'est
  pas utile.
- Internet pendant l'installation et la calibration.

## Phase 1 : le laptop sur clé USB

1. **Préparer l'installateur.** Sur n'importe quel ordinateur : télécharger Ubuntu 24.04 LTS (ubuntu.com, « Ubuntu
   Desktop »), puis l'écrire sur la **petite** clé avec Raspberry Pi Imager ou balenaEtcher.
2. **Démarrer dessus.** Brancher les deux clés sur le laptop, l'allumer en appuyant sur **F12**, choisir la petite clé,
   puis « Installer Ubuntu ».
3. **Installer sur la grande clé.** Langue française, Wi-Fi de la maison, installation normale. À « Type d'installation »,
   choisir « Effacer le disque et installer Ubuntu » **puis bien choisir la clé de 64 Go** dans la liste (pas le disque du
   laptop : celui-ci fait plusieurs centaines de Go). Utilisateur au choix, cocher « ouvrir la session
   automatiquement ».
4. Retirer la petite clé quand c'est fini. Désormais, pour démarrer sur Ubuntu : F12 au démarrage, puis la grande clé
   (sans la clé, le laptop démarre comme avant).
5. **Lancer l'installation du boîtier.** Ouvrir le Terminal (touche Windows, taper « terminal ») et coller cette ligne :

   ```
   bash <(curl -fsSL https://raw.githubusercontent.com/OrbitalVKL/STRELA/main/poste/installer.sh)
   ```

   Si `curl` manque : `sudo apt install -y curl`, puis recoller la ligne. Le mot de passe est demandé une fois. Durée :
   quelques minutes.
6. Redémarrer (`sudo reboot`), sur la grande clé.
7. Brancher les 3 caméras (si possible sur des ports des deux côtés du laptop), allumer les LED.
8. **Contrôler** : dans le Terminal, `strela-sante`. Tout doit être « OK ». Sinon, la ligne « !! » dit quoi faire.
9. **Relier Autodarts et calibrer** : depuis le téléphone ou le laptop, ouvrir `http://strela-cible.local:3180`, se
   connecter au compte Autodarts, puis suivre la calibration (les 4 points de la cible sur chaque caméra).
10. **Dans Strela** › Réglages › Comptage auto : taper `strela-cible.local:3180`, appuyer sur TESTER. Si le nom ne marche
    pas, taper l'adresse en chiffres que donne `strela-sante` (ex. `192.168.1.23:3180`).
11. **Vérifier la lecture** : `strela-sante --fleches`, puis planter une fléchette au centre du 50, une dans le D20 et une
    dans le D6. Pour chacune, le contrôle dit ce que Strela lit et si le point d'impact est gardé. Le fichier
    `strela-diagnostic-….json` créé dans le dossier personnel est celui à envoyer si quelque chose cloche.

Le laptop peut rester écran rabattu : il ne se met plus en veille. Autodarts redémarre tout seul à chaque allumage, sans
ouvrir de session.

## Phase 2 : le Raspberry Pi 5

1. Sur un ordinateur, **Raspberry Pi Imager** : appareil « Raspberry Pi 5 », système « Raspberry Pi OS Lite (64-bit) »,
   la carte microSD. Avant d'écrire, « Modifier les réglages » :
   - nom d'hôte : `strela-cible`
   - utilisateur et mot de passe au choix
   - Wi-Fi de la maison, pays FR
   - onglet Services : activer SSH (mot de passe)
2. Mettre la carte dans le Pi, brancher les 3 caméras et l'alimentation officielle. Attendre 2 minutes.
3. Depuis le laptop (ou tout ordinateur) : `ssh <utilisateur>@strela-cible.local`, puis coller la même ligne qu'en
   phase 1, étape 5.
4. `sudo reboot`, se reconnecter (`ssh …`), puis `strela-sante`, puis étapes 9 à 11 de la phase 1.
5. Le laptop est libéré. Si le laptop et le Pi tournent en même temps, ils portent le même nom : en éteindre un.

## Essayer Strela sans caméras (simulateur)

Un faux boîtier qui répond comme Autodarts : on tape les fléchettes au clavier, Strela les reçoit par la touche AUTO.

- Sur le boîtier déjà installé (Autodarts arrêté ou sur un autre port) : `strela-simulateur --port 3181`, puis dans Strela
  `strela-cible.local:3181`.
- Sur n'importe quel ordinateur avec Node.js 18 ou plus : télécharger le dépôt (bouton « Code › Download ZIP » sur GitHub),
  puis dans le dossier : `node poste/simulateur.mjs`.

Ensuite : taper `T20`, `D16`, `25`, `BULL`, `0`… puis Entrée ; `r` pour le retrait des fléchettes ; `demo` pour qu'il joue
seul ; `forme 2.1` pour l'autre forme des données ; `coupe` / `remet` pour une panne ; `aide` pour tout. Le téléphone doit
être sur le même Wi-Fi. Ctrl+C l'arrête. Il affiche l'adresse à taper dans Strela.

## Version d'Autodarts figée

Autodarts change parfois la forme de ses données. Strela sait lire les formes 2.0 et 2.1 ; l'installateur prend donc
**Autodarts 2.1.1** et pas la dernière (3.0.0 en décembre 2026, forme pas encore vérifiée).

- Ne pas accepter de mise à jour proposée dans Autodarts. `strela-sante` prévient si la version a changé.
- Changer de version : relancer l'installateur avec `--version`, par exemple pour la forme 2.0 documentée :
  `bash <(curl -fsSL https://raw.githubusercontent.com/OrbitalVKL/STRELA/main/poste/installer.sh) --version 2.0.2`.
- Si une version plus récente doit être prise (ex. Autodarts refuse les anciennes) : l'installer, lancer
  `strela-sante --fleches` ; si la forme est inconnue, envoyer le fichier de diagnostic pour qu'on l'ajoute à Strela.

## Ce que fait l'installateur (poste/installer.sh)

Un seul script pour le laptop et le Pi, qui peut être relancé sans risque :

1. paquets : curl, avahi (nom `.local`), outils caméra (v4l-utils), Node.js (pour `strela-sante`) ;
2. nom fixe `strela-cible` (option `--nom`), publié sur le réseau ;
3. utilisateur dans le groupe `video` (accès aux caméras) ;
4. jamais de veille (écran rabattu compris), Wi-Fi sans économie d'énergie ;
5. Pi 5 : courant USB complet pour les caméras (`usb_max_current_enable=1`) ;
6. outils de Strela dans `/opt/strela-poste` : `strela-sante`, `strela-simulateur` ; réglages dans `/etc/strela-poste.conf` ;
7. Autodarts à la version figée, par son installateur officiel (`autodarts.sh`, mode sans écran) ;
8. démarrage automatique : service utilisateur `autodarts.service` (le même que celui qu'écrit Autodarts) et « linger »
   (le service démarre à l'allumage sans session ouverte).

`--essai` montre tout ce qui serait fait sans rien changer ; `--sans-autodarts` n'installe que le système et les outils.

## Dépannage

| Ce qu'on voit | Quoi faire |
|---|---|
| `strela-sante` : moins de 3 caméras | Débrancher et rebrancher ; sur le laptop, répartir sur les deux côtés ; sur le Pi, vérifier l'alimentation 27 W |
| « Autodarts ne tourne pas » | `systemctl --user restart autodarts`, puis `journalctl --user -u autodarts -n 50` pour le message |
| « Le boîtier ne répond pas » juste après l'allumage | Attendre 30 s : Autodarts ouvre les caméras avant de répondre |
| Strela : PERDUE alors que `strela-sante` est bon | Téléphone sur le même Wi-Fi (pas le Wi-Fi invité) ; essayer l'adresse en chiffres |
| L'adresse en chiffres change d'un jour à l'autre | Dans la box internet, « réserver » l'adresse du boîtier (bail DHCP fixe) |
| « forme que Strela ne connaît pas » | Autodarts a changé : `strela-sante --fleches`, envoyer le fichier de diagnostic |
| Pi : « alimentation trop faible » | Alimentation officielle 27 W du Pi 5 |

## Pas encore vérifié sur le vrai matériel

- L'installateur officiel d'Autodarts avec `--headless --version 2.1.1` en pratique, et la page de réglage sur le port 3180.
- Que la version 2.1.1 se relie encore au compte Autodarts (une trop vieille version pourrait être refusée).
- L'échelle des points (`AD_RADIUS`) et le sens de y : `strela-sante --fleches` les mesure (si l'échelle est bonne, une
  fléchette dans le double donne un rayon pour Strela proche de 1, et son point est gardé).
- Le nom `strela-cible.local` dans l'APK (Android 12 et plus le résout normalement ; sinon l'adresse en chiffres).
- Le service : `Type=notify` et `WatchdogSec=30` reprennent l'unité qu'écrit Autodarts (lue dans son binaire 2.1.1) ; si
  `strela-sante` dit « ne tourne pas » en boucle, `journalctl --user -u autodarts` le dira.
- La cadence de 4 lectures par seconde sur le Pi 5.
