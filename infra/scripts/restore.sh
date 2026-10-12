#!/usr/bin/env sh
# Restauration dans une base VIDE. Tester régulièrement sur un autre serveur : une sauvegarde jamais restaurée n'est pas une sauvegarde.
#   ./infra/scripts/restore.sh backups/covoiturage-XXXX.sql.gz
set -eu
[ $# -eq 1 ] || { echo "Usage : $0 fichier.sql.gz" >&2; exit 2; }
gzip -dc "$1" | docker compose -f infra/docker/docker-compose.prod.yml --env-file infra/docker/prod.env exec -T postgres \
  sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
