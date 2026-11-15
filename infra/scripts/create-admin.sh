#!/usr/bin/env bash
# Crée le premier super-administrateur (il se connecte ensuite par code SMS). À lancer une fois, après le premier déploiement.
#   ./infra/scripts/create-admin.sh +229XXXXXXXXXX
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
[ $# -eq 1 ] || { echo "Usage : $0 +229XXXXXXXXXX" >&2; exit 2; }
printf '%s' "$1" | grep -Eq '^\+[0-9]{8,15}$' || die "numéro invalide : « $1 » (format international, ex. +22997000000)"
compose run --rm api node dist/scripts/create-admin.js "$1"
