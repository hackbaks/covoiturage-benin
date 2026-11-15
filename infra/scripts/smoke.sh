#!/usr/bin/env bash
# Vérifie qu'un déploiement répond comme prévu, de l'extérieur (HTTP), avec des seuils clairs. À lancer après chaque mise en ligne,
# et à brancher sur une sonde régulière. Ne modifie rien : lecture seule.
#   ./infra/scripts/smoke.sh               (domaines lus dans prod.env, en https)
#   API_BASE=http://localhost:3000 ADMIN_BASE=… WEB_BASE=… ./infra/scripts/smoke.sh     (autres adresses, ex. essai local)
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
if [ -z "${API_BASE:-}" ] || [ -z "${ADMIN_BASE:-}" ] || [ -z "${WEB_BASE:-}" ]; then
  [ -f "$ENV_FILE" ] || die "fichier introuvable : $ENV_FILE (ou définir API_BASE, ADMIN_BASE et WEB_BASE)"
  API_BASE="${API_BASE:-https://$(env_get API_DOMAIN)}"; ADMIN_BASE="${ADMIN_BASE:-https://$(env_get ADMIN_DOMAIN)}"; WEB_BASE="${WEB_BASE:-https://$(env_get WEB_DOMAIN)}"
fi
fail=0
code() { curl -s -o /dev/null -w '%{http_code}' --max-time "${SMOKE_TIMEOUT:-10}" "$@" 2>/dev/null || echo 000; }
header() { curl -s -D - -o /dev/null --max-time "${SMOKE_TIMEOUT:-10}" "$1" 2>/dev/null | tr -d '\r' | grep -i "^$2:" | head -1 | cut -d: -f2- | sed 's/^ *//'; }
# expect <description> <codes acceptés séparés par |> <code obtenu>
expect() { if printf '%s' "$2" | tr '|' '\n' | grep -qx "$3"; then printf '  ok   %s (%s)\n' "$1" "$3"; else red "  FAIL $1 : attendu $2, obtenu $3"; fail=$((fail + 1)); fi; }
# Le service peut mettre quelques secondes à répondre juste après un démarrage : 5 essais espacés de 3 s.
retry() { local n=0 c; while :; do c="$(code "$2")"; [ "$c" = "$3" ] || [ $((n += 1)) -ge "${SMOKE_RETRIES:-5}" ] && break; sleep "${SMOKE_PAUSE:-3}"; done; expect "$1" "$3" "$c"; }

echo "API  ($API_BASE)"
retry "santé : base de données et services prêts" "$API_BASE/api/v1/health/ready" 200
expect "vivacité" 200 "$(code "$API_BASE/api/v1/health/live")"
expect "documentation interactive non exposée en production" "404|403|401" "$(code "$API_BASE/api/docs")"
expect "route d'administration refuse sans jeton" "401|403" "$(code "$API_BASE/api/v1/admin/users")"
# Webhook de paiement : sans signature valide il doit refuser (400) ; 404 si FedaPay n'est pas le fournisseur configuré. Jamais 200.
expect "webhook de paiement refuse une requête non signée" "400|404" "$(code -X POST -H 'Content-Type: application/json' -d '{}' "$API_BASE/api/v1/payments/webhooks/fedapay")"

echo "Back-office  ($ADMIN_BASE)"
retry "page de connexion" "$ADMIN_BASE/login" 200

echo "Site et PWA  ($WEB_BASE)"
retry "page hors ligne (sonde du conteneur)" "$WEB_BASE/hors-ligne" 200
expect "manifeste de l'application installable" 200 "$(code "$WEB_BASE/manifest.webmanifest")"
expect "service worker servi" 200 "$(code "$WEB_BASE/sw.js")"
cc="$(header "$WEB_BASE/sw.js" cache-control)"
case "$cc" in *no-cache* | *no-store* | *max-age=0*) printf '  ok   service worker non mis en cache (%s)\n' "$cc" ;; *) red "  FAIL service worker : Cache-Control « $cc » (doit empêcher la mise en cache, sinon les mises à jour n'arrivent pas)"; fail=$((fail + 1)) ;; esac
expect "espace connecté renvoie vers la connexion (pas de page sans session)" "302|303|307|308" "$(code "$WEB_BASE/app")"
expect "le relais refuse les routes d'administration" "403|404" "$(code "$WEB_BASE/relais/admin/users")"
expect "le relais refuse une écriture sans origine" "401|403" "$(code -X POST "$WEB_BASE/relais/bookings")"

echo
if [ "$fail" -gt 0 ]; then red "$fail vérification(s) en échec."; exit 1; fi
green "Toutes les vérifications passent."
