#!/usr/bin/env bash
# Sauvegarde PostgreSQL compressée. À planifier (cron, voir bootstrap-server.sh), puis à copier HORS du serveur.
#   ./infra/scripts/backup.sh [dossier]      (défaut : ./backups)
# Copie hors du serveur : définir BACKUP_REMOTE (ex. « s3sauvegardes:covoiturage ») avec rclone configuré ; sans cela, un avertissement
# rappelle que la sauvegarde ne protège pas d'une perte du serveur. La copie échouée fait échouer le script.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
DIR="${1:-$ROOT/backups}"
mkdir -p "$DIR"
FILE="$DIR/covoiturage-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' | gzip > "$FILE"
# Une sauvegarde vide ou tronquée ne doit jamais passer pour valide.
[ "$(gzip -dc "$FILE" | wc -c)" -gt 1000 ] || { rm -f "$FILE"; die "sauvegarde suspecte (vide ou tronquée), fichier supprimé"; }
gzip -t "$FILE" || { rm -f "$FILE"; die "archive corrompue, fichier supprimé"; }
echo "$FILE"
if [ -n "${BACKUP_REMOTE:-}" ]; then
  command -v rclone > /dev/null || die "BACKUP_REMOTE est défini mais rclone n'est pas installé"
  rclone copy "$FILE" "$BACKUP_REMOTE" || die "la copie hors du serveur a échoué"
  echo "copiée vers $BACKUP_REMOTE"
else
  yellow "Aucune copie hors du serveur (BACKUP_REMOTE non défini) : une panne du serveur ferait perdre aussi les sauvegardes."
fi
# Conserver 14 jours en local.
find "$DIR" -name 'covoiturage-*.sql.gz' -mtime +14 -delete
