#!/usr/bin/env bash
# Prouve qu'une sauvegarde est restaurable : la charge dans une base jetable (conteneur temporaire, sans toucher à la production) et
# vérifie qu'elle contient des tables et les extensions attendues. À lancer chaque mois, sur le serveur ou ailleurs.
#   ./infra/scripts/verify-backup.sh [backups/covoiturage-XXXX.sql.gz]      (défaut : la plus récente de ./backups)
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
FILE="${1:-$(ls -1t "$ROOT"/backups/covoiturage-*.sql.gz 2> /dev/null | head -n1 || true)}"
[ -n "$FILE" ] && [ -f "$FILE" ] || die "aucune sauvegarde trouvée (indiquer le fichier en argument)"
gzip -t "$FILE" || die "archive corrompue : $FILE"
NAME="covoiturage-verify-$$"
cleanup() { docker rm -f "$NAME" > /dev/null 2>&1 || true; }; trap cleanup EXIT
step "Base jetable PostGIS"
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=verif -e POSTGRES_DB=verif postgis/postgis:16-3.4 > /dev/null
for _ in $(seq 1 30); do docker exec "$NAME" pg_isready -U postgres -d verif > /dev/null 2>&1 && break; sleep 2; done
docker exec "$NAME" pg_isready -U postgres -d verif > /dev/null 2>&1 || die "la base jetable n'a pas démarré"
step "Restauration de $(basename "$FILE")"
gzip -dc "$FILE" | docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d verif > /dev/null
q() { docker exec "$NAME" psql -U postgres -d verif -Atc "$1" | tr -d '[:space:]'; }
tables="$(q "select count(*) from pg_tables where schemaname='public'")"
users="$(q "select count(*) from \"User\"" 2> /dev/null || echo "?")"
postgis="$(q "select count(*) from pg_extension where extname='postgis'")"
echo "tables : $tables | utilisateurs : $users | postgis : $postgis"
[ "${tables:-0}" -gt 5 ] || die "trop peu de tables ($tables) : la sauvegarde est incomplète"
[ "${postgis:-0}" -ge 1 ] || die "l'extension PostGIS manque : la recherche de trajets ne fonctionnerait pas après restauration"
green "Sauvegarde restaurable."
