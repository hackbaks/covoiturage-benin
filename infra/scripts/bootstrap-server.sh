#!/usr/bin/env bash
# Prépare un serveur Ubuntu 22.04 / 24.04 NEUF : Docker, pare-feu, mises à jour de sécurité, rotation des journaux, sauvegarde quotidienne
# et contrôle horaire. Idempotent (peut être relancé). À exécuter une fois, en root, depuis la racine du dépôt cloné sur le serveur :
#   sudo ./infra/scripts/bootstrap-server.sh [--dry-run]
# --dry-run : affiche ce qui serait fait sans rien modifier (à lire avant la première exécution).
# Variables : SSH_PORT (défaut 22, port SSH laissé ouvert), BACKUP_HOUR (défaut 2, heure UTC de la sauvegarde).
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1
SSH_PORT="${SSH_PORT:-22}"; BACKUP_HOUR="${BACKUP_HOUR:-2}"
[[ "$SSH_PORT" =~ ^[0-9]{1,5}$ ]] && [ "$SSH_PORT" -ge 1 ] && [ "$SSH_PORT" -le 65535 ] || die "SSH_PORT invalide : « $SSH_PORT »"
[[ "$BACKUP_HOUR" =~ ^([0-9]|1[0-9]|2[0-3])$ ]] || die "BACKUP_HOUR invalide : « $BACKUP_HOUR » (0 à 23)"
[ "$DRY" = 1 ] || [ "$(id -u)" -eq 0 ] || die "à lancer en root (sudo), ou avec --dry-run pour simplement lire le plan"
[ "$DRY" = 1 ] || { [ -r /etc/os-release ] && . /etc/os-release && [ "${ID:-}" = ubuntu ] || die "Ubuntu attendu (22.04 ou 24.04) ; adapter le script pour une autre distribution"; }

run() { if [ "$DRY" = 1 ]; then printf '+ %s\n' "$*"; else "$@"; fi; }
write_file() { # chemin, contenu (stdin)
  if [ "$DRY" = 1 ]; then printf '+ écrire %s :\n' "$1"; sed 's/^/    /'; else cat > "$1"; fi
}

step "1/6 Paquets de base et mises à jour de sécurité automatiques"
run apt-get update
run env DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl gnupg ufw unattended-upgrades cron
run dpkg-reconfigure -f noninteractive unattended-upgrades

step "2/6 Docker (dépôt officiel) et Compose"
if [ "$DRY" = 0 ] && command -v docker > /dev/null && docker compose version > /dev/null 2>&1; then echo "Docker déjà installé : $(docker --version)"; else
  run install -m 0755 -d /etc/apt/keyrings
  run curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  run chmod a+r /etc/apt/keyrings/docker.asc
  write_file /etc/apt/sources.list.d/docker.list <<'DOCKERLIST'
deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu CODENAME stable
DOCKERLIST
  [ "$DRY" = 1 ] || sed -i -e "s/CODENAME/$(. /etc/os-release && echo "$VERSION_CODENAME")/" -e "s/arch=amd64/arch=$(dpkg --print-architecture)/" /etc/apt/sources.list.d/docker.list
  run apt-get update
  run env DEBIAN_FRONTEND=noninteractive apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
  run systemctl enable --now docker
fi

step "3/6 Rotation des journaux Docker (sans cela le disque se remplit)"
if [ "$DRY" = 0 ] && [ -s /etc/docker/daemon.json ]; then yellow "/etc/docker/daemon.json existe déjà : non modifié (vérifier qu'il limite la taille des journaux)."; else
  run install -m 0755 -d /etc/docker
  write_file /etc/docker/daemon.json <<'JSON'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "5" } }
JSON
  run systemctl restart docker
fi

step "4/6 Pare-feu : SSH ($SSH_PORT), 80 et 443 seulement"
run ufw default deny incoming
run ufw default allow outgoing
run ufw allow "$SSH_PORT/tcp"
run ufw allow 80/tcp
run ufw allow 443/tcp
run ufw --force enable
yellow "Rappel : Docker contourne ufw pour les ports qu'il publie. Le compose de production ne publie que 80 et 443 (Caddy) ; ne jamais ajouter de « ports: » à postgres ni redis."

step "5/6 Sauvegarde quotidienne (UTC) et contrôle horaire"
write_file /etc/cron.d/covoiturage <<CRON
# Géré par infra/scripts/bootstrap-server.sh. Variables (ex. BACKUP_REMOTE=s3sauvegardes:covoiturage) : /etc/covoiturage.env
15 $BACKUP_HOUR * * * root set -a; [ -f /etc/covoiturage.env ] && . /etc/covoiturage.env; set +a; cd $ROOT && ./infra/scripts/backup.sh >> /var/log/covoiturage-backup.log 2>&1 || logger -p user.err -t covoiturage "SAUVEGARDE EN ECHEC (voir /var/log/covoiturage-backup.log)"
5 * * * * root cd $ROOT && ./infra/scripts/smoke.sh > /tmp/covoiturage-smoke.log 2>&1 || logger -p user.err -t covoiturage "CONTROLE EN ECHEC (voir /tmp/covoiturage-smoke.log)"
CRON
run chmod 0644 /etc/cron.d/covoiturage

step "6/6 Terminé"
cat <<NEXT
Serveur prêt. Étapes suivantes (dans l'ordre) :
  1. DNS : API_DOMAIN, ADMIN_DOMAIN et WEB_DOMAIN vers l'adresse de ce serveur.
  2. cp infra/docker/prod.env.example infra/docker/prod.env && chmod 600 infra/docker/prod.env, puis le remplir.
  3. ./infra/scripts/preflight.sh
  4. ./infra/scripts/deploy.sh --build          (ou --tag vX.Y.Z avec les images publiées)
  5. ./infra/scripts/create-admin.sh +229XXXXXXXXXX
  6. Copie des sauvegardes HORS du serveur : installer rclone, puis BACKUP_REMOTE=… dans /etc/covoiturage.env.
Les avertissements du contrôle horaire et de la sauvegarde arrivent dans le journal système : journalctl -t covoiturage
Une alerte vraiment utile vient d'une sonde EXTERNE (ce serveur ne peut pas signaler qu'il est éteint) : voir docs/DEPLOIEMENT.md.
NEXT
