#!/usr/bin/env sh
# Sauvegarde PostgreSQL compressée. À planifier (cron) sur le serveur, puis à copier HORS du serveur.
#   ./infra/scripts/backup.sh [dossier]      (défaut : ./backups)
set -eu
DIR="${1:-./backups}"
mkdir -p "$DIR"
FILE="$DIR/covoiturage-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
docker compose -f infra/docker/docker-compose.prod.yml --env-file infra/docker/prod.env exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip > "$FILE"
# Une sauvegarde vide ou tronquée ne doit jamais passer pour valide.
[ "$(gzip -dc "$FILE" | wc -c)" -gt 1000 ] || { echo "Sauvegarde suspecte : $FILE" >&2; rm -f "$FILE"; exit 1; }
echo "$FILE"
# Conserver 14 jours en local.
find "$DIR" -name 'covoiturage-*.sql.gz' -mtime +14 -delete
