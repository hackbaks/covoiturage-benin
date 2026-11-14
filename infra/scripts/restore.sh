#!/usr/bin/env bash
# Restauration dans une base VIDE. Tester régulièrement sur un autre serveur : une sauvegarde jamais restaurée n'est pas une sauvegarde.
#   ./infra/scripts/restore.sh backups/covoiturage-XXXX.sql.gz
# Refuse de restaurer dans une base qui contient déjà des données (écraser la production par erreur est irréversible).
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
[ $# -eq 1 ] || { echo "Usage : $0 fichier.sql.gz" >&2; exit 2; }
[ -f "$1" ] || die "fichier introuvable : $1"
gzip -t "$1" || die "archive corrompue : $1"
tables="$(compose exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -Atc \"select count(*) from pg_tables where schemaname='public'\"" | tr -d '[:space:]')"
if [ "${tables:-0}" != 0 ] && [ "${FORCE_RESTORE:-}" != yes ]; then
  die "la base contient déjà $tables table(s). Restaurer par-dessus la production est destructif : utiliser une base vide, ou FORCE_RESTORE=yes en connaissance de cause."
fi
gzip -dc "$1" | compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
green "Restauration terminée."
