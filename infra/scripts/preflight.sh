#!/usr/bin/env bash
# Contrôle le fichier de configuration AVANT de déployer : valeurs manquantes, exemples non remplacés, secrets trop courts,
# fournisseurs interdits en production. Reprend les règles de apps/api/src/config/env.ts pour échouer ici, avec un message clair,
# plutôt qu'au démarrage de l'API. Le fichier n'est jamais exécuté, seulement lu.
#   ./infra/scripts/preflight.sh [fichier.env]        (défaut : infra/docker/prod.env)
# Sortie 0 = prêt, 1 = au moins une erreur. Les avertissements ne bloquent pas.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
[ $# -ge 1 ] && ENV_FILE="$1"
[ -f "$ENV_FILE" ] || die "fichier introuvable : $ENV_FILE (copier infra/docker/prod.env.example)"

errors=0; warnings=0
err() { red "  ✗ $*"; errors=$((errors + 1)); }
warn() { yellow "  ! $*"; warnings=$((warnings + 1)); }
v() { env_get "$1"; }
need() { [ -n "$(v "$1")" ] || err "$1 est vide ou absent"; }
is_true() { case "$(v "$1")" in true | 1) return 0 ;; *) return 1 ;; esac; }

printf 'Contrôle de %s\n' "$ENV_FILE"

# Serveur de démonstration (DEMO_MODE=true) : tout en sandbox ou simulé ; les règles « production » sur les fournisseurs sont assouplies,
# mais l'argent réel reste interdit. Voir docs/DEMO.md.
DEMO=0
if is_true DEMO_MODE; then
  DEMO=1
  yellow "  ! SERVEUR DE DÉMONSTRATION : fournisseurs en sandbox ou simulés, comptes de test à code public. Jamais pour de vrais utilisateurs."
  warnings=$((warnings + 1))
fi

# --- Valeurs obligatoires -------------------------------------------------------------------------------------------------------
for k in REGISTRY TAG API_DOMAIN ADMIN_DOMAIN WEB_DOMAIN POSTGRES_USER POSTGRES_PASSWORD POSTGRES_DB PUBLIC_BASE_URL CORS_ORIGINS \
  JWT_ACCESS_SECRET JWT_REFRESH_SECRET S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY; do need "$k"; done
[ "$DEMO" = 1 ] || need GOOGLE_MAPS_API_KEY
if [ "$DEMO" = 1 ]; then need S3_DOMAIN; need DEMO_OTP_CODE; fi

# --- Exemples laissés tels quels ------------------------------------------------------------------------------------------------
for k in API_DOMAIN ADMIN_DOMAIN WEB_DOMAIN S3_DOMAIN PUBLIC_BASE_URL CORS_ORIGINS; do
  case "$(v "$k")" in *exemple.bj*) err "$k contient encore l'exemple « exemple.bj » : mettre le vrai domaine" ;; esac
done

# --- Domaines -------------------------------------------------------------------------------------------------------------------
for k in API_DOMAIN ADMIN_DOMAIN WEB_DOMAIN S3_DOMAIN; do
  d="$(v "$k")"
  [ -z "$d" ] || printf '%s' "$d" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,}$' || err "$k n'est pas un nom de domaine valide : « $d » (sans https://, sans chemin)"
done
if [ -n "$(v API_DOMAIN)" ] && { [ "$(v API_DOMAIN)" = "$(v ADMIN_DOMAIN)" ] || [ "$(v API_DOMAIN)" = "$(v WEB_DOMAIN)" ] || [ "$(v ADMIN_DOMAIN)" = "$(v WEB_DOMAIN)" ]; }; then
  err "API_DOMAIN, ADMIN_DOMAIN et WEB_DOMAIN doivent être trois domaines distincts"
fi
case "$(v PUBLIC_BASE_URL)" in https://*) ;; '') ;; *) err "PUBLIC_BASE_URL doit commencer par https://" ;; esac
[ -z "$(v API_DOMAIN)" ] || [ "$(v PUBLIC_BASE_URL)" = "https://$(v API_DOMAIN)" ] || warn "PUBLIC_BASE_URL (« $(v PUBLIC_BASE_URL) ») diffère de https://$(v API_DOMAIN) : les liens de partage pointeront ailleurs"
case ",$(v CORS_ORIGINS)," in *",https://$(v ADMIN_DOMAIN),"*) ;; *) [ -z "$(v ADMIN_DOMAIN)" ] || err "CORS_ORIGINS doit contenir https://$(v ADMIN_DOMAIN) (le back-office)" ;; esac

# --- Secrets --------------------------------------------------------------------------------------------------------------------
a="$(v JWT_ACCESS_SECRET)"; r="$(v JWT_REFRESH_SECRET)"
[ -z "$a" ] || [ "${#a}" -ge 32 ] || err "JWT_ACCESS_SECRET fait ${#a} caractères : 32 au minimum (openssl rand -hex 32)"
[ -z "$r" ] || [ "${#r}" -ge 32 ] || err "JWT_REFRESH_SECRET fait ${#r} caractères : 32 au minimum (openssl rand -hex 32)"
[ -z "$a" ] || [ "$a" != "$r" ] || err "JWT_ACCESS_SECRET et JWT_REFRESH_SECRET doivent être différents"
p="$(v POSTGRES_PASSWORD)"
[ -z "$p" ] || [ "${#p}" -ge 16 ] || err "POSTGRES_PASSWORD fait ${#p} caractères : 16 au minimum"
case "$p" in *[@:/?#\ ]*) err "POSTGRES_PASSWORD contient un caractère (@ : / ? # espace) qui casse l'URL de connexion : utiliser openssl rand -hex 24" ;; esac
for k in S3_ACCESS_KEY S3_SECRET_KEY; do [ "$(v "$k")" != minioadmin ] || err "$k vaut « minioadmin » : valeur de développement interdite en production"; done

# --- Fournisseurs ---------------------------------------------------------------------------------------------------------------
case "$(v SMS_PROVIDER)" in
http)
  need SMS_API_URL
  need SMS_API_KEY
  case "$(v SMS_API_URL)" in https://* | '') ;; *) err "SMS_API_URL doit commencer par https:// (le jeton et les codes y transitent)" ;; esac
  ;;
twilio)
  need TWILIO_ACCOUNT_SID
  need TWILIO_AUTH_TOKEN
  case "$(v TWILIO_ACCOUNT_SID)" in AC* | '') ;; *) err "TWILIO_ACCOUNT_SID doit commencer par AC" ;; esac
  if [ -n "$(v TWILIO_MESSAGING_SERVICE_SID)" ] && [ -n "$(v TWILIO_FROM)" ]; then err "Twilio : renseigner TWILIO_MESSAGING_SERVICE_SID OU TWILIO_FROM, pas les deux"; fi
  if [ -z "$(v TWILIO_MESSAGING_SERVICE_SID)" ] && [ -z "$(v TWILIO_FROM)" ]; then err "Twilio : renseigner TWILIO_MESSAGING_SERVICE_SID ou TWILIO_FROM (expéditeur)"; fi
  ;;
console) [ "$DEMO" = 1 ] || err "SMS_PROVIDER=console est interdit en production (seulement avec DEMO_MODE=true)" ;;
*) err "SMS_PROVIDER doit valoir « twilio » ou « http » (« console » seulement en démonstration)" ;;
esac
[ "$DEMO" = 1 ] && [ "$(v SMS_PROVIDER)" = twilio ] && warn "Twilio : utiliser les identifiants de TEST (aucun SMS envoyé) avec l'expéditeur +15005550006"
if [ "$DEMO" = 1 ]; then
  case "$(v MAPS_PROVIDER)" in stub | google) ;; *) err "MAPS_PROVIDER inconnu : « $(v MAPS_PROVIDER) » (stub ou google)" ;; esac
  [ "$(v MAPS_PROVIDER)" != google ] || need GOOGLE_MAPS_API_KEY
  case "$(v PUSH_PROVIDER)" in console | fcm | expo) ;; *) err "PUSH_PROVIDER inconnu : « $(v PUSH_PROVIDER) »" ;; esac
else
  [ "$(v MAPS_PROVIDER)" = google ] || err "MAPS_PROVIDER doit valoir « google » (« stub » est interdit en production)"
  case "$(v PUSH_PROVIDER)" in fcm | expo) ;; *) err "PUSH_PROVIDER doit valoir « expo » ou « fcm » (« console » est interdit en production)" ;; esac
fi
[ "$(v PUSH_PROVIDER)" != fcm ] || need FCM_SERVICE_ACCOUNT_JSON

# --- E-mail ---------------------------------------------------------------------------------------------------------------------
case "$(v EMAIL_PROVIDER)" in
  resend) need RESEND_API_KEY; need EMAIL_FROM ;;
  console | '') warn "EMAIL_PROVIDER=console : aucun e-mail n'est envoyé (le canal e-mail des notifications est inactif)" ;;
  *) err "EMAIL_PROVIDER inconnu : « $(v EMAIL_PROVIDER) » (console ou resend)" ;;
esac

# --- Paiement -------------------------------------------------------------------------------------------------------------------
case "$(v PAYMENT_PROVIDER)" in
  fedapay)
    need FEDAPAY_SECRET_KEY; need FEDAPAY_WEBHOOK_SECRET
    case "$(v FEDAPAY_ENV)" in
      live) [ "$DEMO" = 0 ] || err "FEDAPAY_ENV=live avec DEMO_MODE=true : interdit, un serveur de démonstration ne doit jamais manipuler de vrais paiements" ;;
      sandbox | '')
        if is_true ALLOW_SIMULATED_PAYMENTS || [ "$DEMO" = 1 ]; then warn "FEDAPAY EN SANDBOX : aucun argent réel ne circule. Préproduction uniquement, ne pas ouvrir au public."
        else err "FEDAPAY_ENV est « sandbox » : interdit en production (préproduction : ALLOW_SIMULATED_PAYMENTS=true ; réel : FEDAPAY_ENV=live)"; fi ;;
      *) err "FEDAPAY_ENV inconnu : « $(v FEDAPAY_ENV) » (sandbox ou live)" ;;
    esac
    [ -z "$(v API_DOMAIN)" ] || warn "Webhook à déclarer chez FedaPay : https://$(v API_DOMAIN)/api/v1/payments/webhooks/fedapay (événements transaction.*) ; son secret « wh_… » va dans FEDAPAY_WEBHOOK_SECRET"
    ;;
  mtn | moov | orange) err "PAYMENT_PROVIDER=$(v PAYMENT_PROVIDER) : ce connecteur n'existe pas, l'API refuse de démarrer (utiliser fedapay)" ;;
  stub | '')
    if is_true ALLOW_SIMULATED_PAYMENTS || [ "$DEMO" = 1 ]; then
      warn "PAIEMENTS SIMULÉS : aucun argent réel ne circule. Préproduction uniquement, ne pas ouvrir au public."
    else
      err "PAYMENT_PROVIDER est « stub » ou absent : interdit en production. Préproduction : ALLOW_SIMULATED_PAYMENTS=true ; production réelle : PAYMENT_PROVIDER=fedapay avec FEDAPAY_ENV=live"
    fi
    ;;
  *) err "PAYMENT_PROVIDER inconnu : « $(v PAYMENT_PROVIDER) » (fedapay ou stub)" ;;
esac

# --- Textes juridiques ----------------------------------------------------------------------------------------------------------
if is_true LEGAL_TEXTS_VALIDATED; then :
elif [ "$DEMO" = 1 ]; then warn "Textes juridiques PROVISOIRES (démonstration) : le site l'affiche, c'est voulu"
elif is_true ALLOW_DRAFT_LEGAL_TEXTS; then warn "Textes juridiques PROVISOIRES (ALLOW_DRAFT_LEGAL_TEXTS) : préproduction seulement, validation de l'avocat requise avant l'ouverture"
else err "Textes juridiques non validés : LEGAL_TEXTS_VALIDATED=true après validation écrite de l'avocat, ou ALLOW_DRAFT_LEGAL_TEXTS=true en préproduction"; fi
[ "$(v LEGAL_ENFORCEMENT)" != false ] || err "LEGAL_ENFORCEMENT=false est interdit en production"

# --- Démonstration : cohérence ---------------------------------------------------------------------------------------------------
if [ "$DEMO" = 1 ]; then
  printf '%s' "$(v DEMO_OTP_CODE)" | grep -Eq '^[0-9]{6}$' || err "DEMO_OTP_CODE doit contenir exactement 6 chiffres"
  [ "$(v S3_ENDPOINT)" = "https://$(v S3_DOMAIN)" ] || err "S3_ENDPOINT doit valoir https://$(v S3_DOMAIN) (adresse publique du stockage de démonstration : les adresses signées y sont construites)"
else
  [ -z "$(v DEMO_OTP_CODE)" ] || err "DEMO_OTP_CODE est défini sans DEMO_MODE=true : un code de connexion fixe en production serait une faille ; supprimer la ligne"
fi

# --- Rappels --------------------------------------------------------------------------------------------------------------------
[ -n "$(v S3_ENDPOINT)" ] || warn "S3_ENDPOINT vide : le stockage S3 d'Amazon sera utilisé (vide est normal seulement pour AWS)"
[ "$(v TAG)" != latest ] || warn "TAG=latest : préférer une version précise (vX.Y.Z) pour pouvoir revenir en arrière"

echo
if [ "$errors" -gt 0 ]; then red "$errors erreur(s), $warnings avertissement(s) : déploiement refusé."; exit 1; fi
green "Configuration valide ($warnings avertissement(s))."
