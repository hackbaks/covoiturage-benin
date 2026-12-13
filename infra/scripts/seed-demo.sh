#!/usr/bin/env bash
# Crée les comptes et le trajet de démonstration sur un serveur de DÉMONSTRATION (DEMO_MODE=true) : Kofi (conducteur vérifié, avec véhicule),
# Awa (passager), Admin (console) et un trajet Cotonou -> Porto-Novo demain à 07h30. Idempotent : peut être relancé sans doublon ; recrée
# le trajet de demain s'il n'existe pas. À lancer après le premier déploiement, et avant chaque démonstration (le trajet de la veille est passé).
#   ./infra/scripts/seed-demo.sh
# Refuse de s'exécuter si le fichier d'environnement n'est pas celui d'une démonstration.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
[ -f "$ENV_FILE" ] || die "fichier introuvable : $ENV_FILE"
[ "$(env_get DEMO_MODE)" = true ] || die "DEMO_MODE n'est pas « true » dans $ENV_FILE : ce script ne sert qu'aux serveurs de démonstration (jamais en production)"
compose run --rm api node dist/scripts/seed-demo.js
echo
green "Comptes de démonstration (code de connexion : $(env_get DEMO_OTP_CODE)) :"
echo "  Kofi  (conducteur) : +22901000001"
echo "  Awa   (passager)   : +22901000002"
echo "  Admin (console)    : +22901000003"
