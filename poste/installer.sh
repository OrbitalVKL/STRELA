#!/usr/bin/env bash
# Installe le boîtier de comptage de Strela : Autodarts (version figée) qui démarre tout seul, sans écran, un nom local
# fixe (strela-cible.local), pas de mise en veille, et les outils strela-sante (contrôle) et strela-simulateur.
# Même script pour le laptop sous Ubuntu (clé USB) et pour le Raspberry Pi 5 (Raspberry Pi OS 64 bits).
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/OrbitalVKL/STRELA/main/poste/installer.sh)
#
# Options : --version 2.1.1 (Autodarts), --nom strela-cible, --essai (montre ce qui serait fait, ne change rien),
#           --sans-autodarts (seulement le système et les outils), --source <dossier> (fichiers de Strela déjà là).
# À lancer en utilisateur normal (pas avec sudo) : Autodarts s'installe dans le dossier de l'utilisateur ; le mot de passe
# est demandé pour les réglages du système. Guide : docs/poste-comptage.md.
set -euo pipefail

# Version d'Autodarts figée : la dernière dont Strela lit la forme des données (2.0 et 2.1, src/engine/autoscore.js).
AUTODARTS_VERSION_DEFAUT="2.1.1"
VERSION="$AUTODARTS_VERSION_DEFAUT"
NOM="strela-cible"
ESSAI=false
AVEC_AUTODARTS=true
SOURCE=""
REF="main"
DEST="/opt/strela-poste"

while [ $# -gt 0 ]; do
  case "$1" in
    --version) VERSION="${2:?--version demande une version, ex. 2.1.1}"; shift ;;
    --version=*) VERSION="${1#*=}" ;;
    --nom) NOM="${2:?--nom demande un nom}"; shift ;;
    --nom=*) NOM="${1#*=}" ;;
    --essai) ESSAI=true ;;
    --sans-autodarts) AVEC_AUTODARTS=false ;;
    --source) SOURCE="${2:?--source demande un dossier}"; shift ;;
    --ref) REF="${2:?}"; shift ;;
    -h|--aide|--help)
      cat <<'AIDE'
Installe le boîtier de comptage de Strela (Autodarts à version figée, démarrage automatique, nom strela-cible.local).
Options : --version 2.1.1   version d'Autodarts
          --nom strela-cible nom sur le réseau
          --essai           montre ce qui serait fait, ne change rien
          --sans-autodarts  seulement le système et les outils
          --source <dossier> fichiers de Strela déjà présents ; --ref <branche> branche du dépôt (main)
Guide : docs/poste-comptage.md
AIDE
      exit 0 ;;
    *) echo "Option inconnue : $1" >&2; exit 2 ;;
  esac
  shift
done

VERSION="${VERSION#v}"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[a-z]+\.[0-9]+)?$ ]] || { echo "Version invalide : $VERSION (ex. 2.1.1)" >&2; exit 2; }
[[ "$REF" =~ ^[A-Za-z0-9._/-]+$ ]] || { echo "Branche invalide : $REF" >&2; exit 2; }
[[ "$NOM" =~ ^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$ ]] || { echo "Nom invalide : $NOM (lettres minuscules, chiffres, tirets)" >&2; exit 2; }

etape() { printf '\n== %s\n' "$*"; }
info()  { printf '   %s\n' "$*"; }
# Lance une commande, ou la montre seulement en mode essai.
run() { if $ESSAI; then printf '   [essai] %s\n' "$*"; else "$@"; fi; }
# Écrit un fichier système (contenu sur l'entrée standard).
ecrit_root() {
  local f="$1" contenu; contenu="$(cat)"
  if $ESSAI; then printf '   [essai] écrire %s :\n%s\n' "$f" "$(printf '%s\n' "$contenu" | sed 's/^/           | /')"; return; fi
  sudo mkdir -p "$(dirname "$f")"
  printf '%s\n' "$contenu" | sudo tee "$f" > /dev/null
}

# --- Vérifications
[ "$(uname -s)" = "Linux" ] || { echo "Ce script est pour Linux (Ubuntu ou Raspberry Pi OS)." >&2; exit 1; }
if [ "$(id -u)" = "0" ] && ! $ESSAI; then
  echo "Lance ce script sans sudo, avec ton utilisateur habituel : il demandera le mot de passe quand il en a besoin." >&2; exit 1
fi
ARCH="$(uname -m)"
case "$ARCH" in x86_64|amd64|aarch64|arm64) ;; *) echo "Processeur $ARCH non prévu (il faut un PC 64 bits ou un Raspberry Pi en 64 bits)." >&2; exit 1 ;; esac
MODELE="${STRELA_MODELE:-$( { tr -d '\0' < /proc/device-tree/model || cat /sys/devices/virtual/dmi/id/product_name || echo inconnu; } 2>/dev/null)}"
EST_PI=false; case "$MODELE" in *Raspberry*) EST_PI=true ;; esac
UTIL="$(id -un)"

echo "BOÎTIER DE COMPTAGE STRELA"
info "Machine : $MODELE ($ARCH)"
info "Nom sur le réseau : $NOM.local — Autodarts $VERSION"
$ESSAI && info "MODE ESSAI : rien n'est modifié."

# --- 1. Paquets
etape "1/8 Paquets du système (curl, nom local, outils caméra, Node.js)"
run sudo apt-get update
run sudo apt-get install -y curl ca-certificates avahi-daemon libnss-mdns v4l-utils nodejs
if ! $ESSAI; then
  NODE_MAJ="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  [ "$NODE_MAJ" -ge 18 ] || { echo "Node.js 18 ou plus est nécessaire (trouvé : $NODE_MAJ)." >&2; exit 1; }
fi

# --- 2. Nom fixe sur le réseau
etape "2/8 Nom fixe : $NOM.local"
if $ESSAI || ! grep -qE "^127\.0\.1\.1[[:space:]]+$NOM\$" /etc/hosts; then
  if $ESSAI; then info "[essai] /etc/hosts : 127.0.1.1 $NOM"
  elif grep -q '^127\.0\.1\.1' /etc/hosts; then sudo sed -i "s/^127\.0\.1\.1.*/127.0.1.1\t$NOM/" /etc/hosts
  else printf '127.0.1.1\t%s\n' "$NOM" | sudo tee -a /etc/hosts > /dev/null; fi
fi
run sudo hostnamectl set-hostname "$NOM"
run sudo systemctl enable --now avahi-daemon

# --- 3. Accès aux caméras
etape "3/8 Accès aux caméras (groupe video)"
run sudo usermod -aG video "$UTIL"

# --- 4. Jamais de veille
etape "4/8 Pas de mise en veille (écran rabattu compris)"
run sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
ecrit_root /etc/systemd/logind.conf.d/strela-poste.conf <<'EOF'
# Boîtier de comptage Strela : rabattre l'écran ou rester inactif ne met jamais en veille.
[Login]
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
HandleLidSwitchDocked=ignore
HandleSuspendKey=ignore
IdleAction=ignore
EOF
if $ESSAI || [ -d /etc/NetworkManager/conf.d ]; then
  ecrit_root /etc/NetworkManager/conf.d/strela-poste-wifi.conf <<'EOF'
# Boîtier de comptage Strela : Wi-Fi sans économie d'énergie (réponses plus régulières au téléphone).
[connection]
wifi.powersave=2
EOF
fi

# --- 5. Raspberry Pi 5 : courant USB pour les 3 caméras
etape "5/8 Réglages propres au Raspberry Pi"
if $EST_PI; then
  CFG=/boot/firmware/config.txt; [ -f "$CFG" ] || CFG=/boot/config.txt
  case "$MODELE" in
    *"Pi 5"*)
      if $ESSAI; then info "[essai] $CFG : usb_max_current_enable=1"
      elif ! grep -q '^usb_max_current_enable=1' "$CFG" 2>/dev/null; then
        printf '\n[all]\n# Boîtier de comptage Strela : courant USB complet pour les 3 caméras\nusb_max_current_enable=1\n' | sudo tee -a "$CFG" > /dev/null
      fi ;;
  esac
else
  info "Pas un Raspberry Pi : rien à faire."
fi

# --- 6. Outils de Strela
etape "6/8 Outils de Strela (strela-sante, strela-simulateur) dans $DEST"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
if [ -n "$SOURCE" ]; then
  SRC="$(cd "$SOURCE" && pwd)"
  case "$SRC/" in "$DEST"/*) echo "--source ne peut pas être $DEST (il est remplacé)." >&2; exit 2 ;; esac
else
  SRC="$TMP/strela"; mkdir -p "$SRC"
  run bash -c "curl -fsSL https://codeload.github.com/OrbitalVKL/STRELA/tar.gz/refs/heads/$REF | tar xz -C '$SRC' --strip-components=1"
fi
FICHIERS=(poste/sante.mjs poste/simulateur.mjs poste/installer.sh tools/lib/autodarts-sim.mjs src/engine/autoscore.js src/engine/darts.js src/engine/board.js)
if ! $ESSAI; then for f in "${FICHIERS[@]}"; do [ -f "$SRC/$f" ] || { echo "Fichier manquant : $f" >&2; exit 1; }; done; fi
run sudo rm -rf "$DEST"
for f in "${FICHIERS[@]}"; do run sudo install -D -m 0644 "$SRC/$f" "$DEST/$f"; done
printf '{ "type": "module" }\n' > "$TMP/package.json"
run sudo install -m 0644 "$TMP/package.json" "$DEST/package.json"
ecrit_root /usr/local/bin/strela-sante <<EOF
#!/bin/sh
exec node --no-warnings $DEST/poste/sante.mjs "\$@"
EOF
ecrit_root /usr/local/bin/strela-simulateur <<EOF
#!/bin/sh
exec node --no-warnings $DEST/poste/simulateur.mjs "\$@"
EOF
run sudo chmod 0755 /usr/local/bin/strela-sante /usr/local/bin/strela-simulateur
ecrit_root /etc/strela-poste.conf <<EOF
# Écrit par l'installateur du boîtier de comptage Strela (poste/installer.sh). Lu par strela-sante.
AUTODARTS_VERSION="$VERSION"
NOM="$NOM"
MACHINE="$MODELE"
INSTALLE_LE="$(date -Iseconds)"
EOF

# --- 7. Autodarts, version figée
etape "7/8 Autodarts $VERSION (sans écran)"
if $AVEC_AUTODARTS; then
  # Téléchargé d'abord (un échec de curl arrête tout), puis lancé ; strela-sante vérifie ensuite la version qui répond.
  run curl -fsSL -o "$TMP/autodarts-install.sh" https://autodarts.sh/sh/install.sh
  run bash "$TMP/autodarts-install.sh" --headless --version "$VERSION" --no-color
  BIN="$HOME/.local/bin/autodarts"
  if ! $ESSAI; then
    [ -e "$BIN" ] || { echo "Autodarts ne s'est pas installé (fichier $BIN absent)." >&2; exit 1; }
    BIN="$(readlink -f "$BIN")"
  fi
  # --- 8. Démarrage automatique : service utilisateur (comme celui qu'écrit Autodarts) + « linger » (sans session ouverte)
  etape "8/8 Démarrage automatique d'Autodarts à l'allumage"
  UNIT="$HOME/.config/systemd/user/autodarts.service"
  CONTENU="# Écrit par l'installateur du boîtier de comptage Strela (poste/installer.sh), sur le modèle de « autodarts service install ».
[Unit]
Description=Autodarts board
# Jamais abandonné : au démarrage, Wi-Fi ou caméras peuvent manquer quelques dizaines de secondes.
StartLimitIntervalSec=0

[Service]
Type=notify
NotifyAccess=main
ExecStart=$BIN run
Restart=always
RestartSec=10
TimeoutStopSec=15
WatchdogSec=30
StateDirectory=autodarts
StateDirectoryMode=0700
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=default.target"
  if $ESSAI; then printf '   [essai] écrire %s :\n%s\n' "$UNIT" "$(printf '%s\n' "$CONTENU" | sed 's/^/           | /')"
  else mkdir -p "$(dirname "$UNIT")"; printf '%s\n' "$CONTENU" > "$UNIT"; fi
  run sudo loginctl enable-linger "$UTIL"
  run systemctl --user daemon-reload
  run systemctl --user enable autodarts.service
  run systemctl --user restart autodarts.service
else
  info "Autodarts non installé (--sans-autodarts)."
fi

echo
echo "INSTALLATION FINIE."
info "1. Redémarre : sudo reboot   (le nom $NOM.local et l'accès aux caméras ne valent qu'après)"
info "2. Après le redémarrage, contrôle : strela-sante"
info "3. Ouvre http://$NOM.local:3180 dans un navigateur pour relier Autodarts à ton compte et calibrer les caméras"
info "4. Dans Strela › Réglages › Comptage auto, tape : $NOM.local:3180"
