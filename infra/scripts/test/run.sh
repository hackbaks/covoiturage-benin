#!/usr/bin/env bash
# Tests des scripts d'exploitation, sans Docker ni réseau : `bash infra/scripts/test/run.sh`
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPTS="$HERE/.."
. "$HERE/fixtures.sh"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok() { pass=$((pass + 1)); printf '  ok   %s\n' "$1"; }
ko() { fail=$((fail + 1)); printf '  FAIL %s\n' "$1"; }

# preflight : doit refuser (code 1) et mentionner $3 quand on remplace/supprime la ligne.
check_refuse() { # nom, sed-script, motif attendu
  valid_env | sed -E "$2" > "$TMP/e.env"
  out="$("$SCRIPTS/preflight.sh" "$TMP/e.env" 2>&1)"; code=$?
  if [ "$code" -eq 1 ] && printf '%s' "$out" | grep -qF -- "$3"; then ok "$1"; else ko "$1 (code=$code, motif « $3 » absent)"; fi
}

echo "preflight"
valid_env > "$TMP/ok.env"
"$SCRIPTS/preflight.sh" "$TMP/ok.env" > "$TMP/out.txt" 2>&1 && ok "configuration valide acceptée" || { ko "configuration valide refusée"; cat "$TMP/out.txt"; }
"$SCRIPTS/preflight.sh" "$TMP/inexistant.env" > /dev/null 2>&1 && ko "fichier absent accepté" || ok "fichier absent refusé"

check_refuse "domaine d'exemple refusé" 's/^API_DOMAIN=.*/API_DOMAIN=api.exemple.bj/' "exemple.bj"
check_refuse "domaine avec https:// refusé" 's#^WEB_DOMAIN=.*#WEB_DOMAIN=https://app.covoiturage.bj#' "WEB_DOMAIN n'est pas un nom de domaine valide"
check_refuse "domaines identiques refusés" 's/^WEB_DOMAIN=.*/WEB_DOMAIN=api.covoiturage.bj/' "trois domaines distincts"
check_refuse "PUBLIC_BASE_URL en http refusé" 's#^PUBLIC_BASE_URL=.*#PUBLIC_BASE_URL=http://api.covoiturage.bj#' "PUBLIC_BASE_URL doit commencer par https://"
check_refuse "CORS sans le back-office refusé" 's#^CORS_ORIGINS=.*#CORS_ORIGINS=https://autre.bj#' "CORS_ORIGINS doit contenir"
check_refuse "secret JWT trop court refusé" 's/^JWT_ACCESS_SECRET=.*/JWT_ACCESS_SECRET=court/' "JWT_ACCESS_SECRET fait 5 caractères"
check_refuse "secrets JWT identiques refusés" 's/^JWT_REFRESH_SECRET=.*/JWT_REFRESH_SECRET=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/' "doivent être différents"
check_refuse "mot de passe de base trop court refusé" 's/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=court/' "POSTGRES_PASSWORD fait 5"
check_refuse "mot de passe de base avec @ refusé" 's/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=abcdefghijklmnop@qrst/' "casse l'URL"
check_refuse "clés S3 par défaut refusées" 's/^S3_SECRET_KEY=.*/S3_SECRET_KEY=minioadmin/' "minioadmin"
check_refuse "SMS console refusé" 's/^SMS_PROVIDER=.*/SMS_PROVIDER=console/' "SMS_PROVIDER=console est interdit"
check_refuse "Twilio sans SID refusé" 's/^SMS_PROVIDER=.*/SMS_PROVIDER=twilio/' "TWILIO_ACCOUNT_SID est vide"
check_refuse "Twilio sans expéditeur refusé" 's/^SMS_PROVIDER=.*/SMS_PROVIDER=twilio\nTWILIO_ACCOUNT_SID=ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nTWILIO_AUTH_TOKEN=jeton/' "renseigner TWILIO_MESSAGING_SERVICE_SID ou TWILIO_FROM"
check_refuse "Twilio avec deux expéditeurs refusé" 's/^SMS_PROVIDER=.*/SMS_PROVIDER=twilio\nTWILIO_ACCOUNT_SID=ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nTWILIO_AUTH_TOKEN=jeton\nTWILIO_FROM=+1500\nTWILIO_MESSAGING_SERVICE_SID=MGaaaa/' "pas les deux"
valid_env | sed -E 's/^SMS_PROVIDER=.*/SMS_PROVIDER=twilio\nTWILIO_ACCOUNT_SID=ACaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nTWILIO_AUTH_TOKEN=jeton\nTWILIO_FROM=Covoiturage/; /^SMS_API_(URL|KEY)=/d' > "$TMP/tw.env"
"$SCRIPTS/preflight.sh" "$TMP/tw.env" > "$TMP/out-tw.txt" 2>&1 && ok "Twilio configuré sans SMS_API_URL accepté" || { ko "Twilio configuré refusé"; cat "$TMP/out-tw.txt"; }
# --- Serveur de démonstration (DEMO_MODE) ---
demo_env > "$TMP/demo.env"
"$SCRIPTS/preflight.sh" "$TMP/demo.env" > "$TMP/out-demo.txt" 2>&1 && ok "démonstration toute en sandbox acceptée" || { ko "démonstration refusée"; cat "$TMP/out-demo.txt"; }
check_demo_refuse() { # nom, sed-script, motif attendu
  demo_env | sed -E "$2" > "$TMP/d.env"
  out="$("$SCRIPTS/preflight.sh" "$TMP/d.env" 2>&1)"; code=$?
  if [ "$code" -eq 1 ] && printf '%s' "$out" | grep -qF -- "$3"; then ok "$1"; else ko "$1 (code=$code, motif « $3 » absent)"; fi
}
check_demo_refuse "démonstration avec FedaPay live refusée" 's/^FEDAPAY_ENV=.*/FEDAPAY_ENV=live/' "jamais manipuler de vrais paiements"
check_demo_refuse "code de démonstration invalide refusé" 's/^DEMO_OTP_CODE=.*/DEMO_OTP_CODE=12ab/' "6 chiffres"
check_demo_refuse "stockage de démonstration incohérent refusé" 's#^S3_ENDPOINT=.*#S3_ENDPOINT=https://autre.bj#' "S3_ENDPOINT doit valoir"
check_demo_refuse "domaine de stockage d'exemple refusé" 's/^S3_DOMAIN=.*/S3_DOMAIN=fichiers.exemple.bj/' "exemple.bj"
check_refuse "code de démonstration sans DEMO_MODE refusé en production" 's/^PUSH_PROVIDER=expo/PUSH_PROVIDER=expo\nDEMO_OTP_CODE=123456/' "sans DEMO_MODE=true"
check_refuse "caches simulés refusés hors démonstration" 's/^MAPS_PROVIDER=.*/MAPS_PROVIDER=stub/' "MAPS_PROVIDER"
check_refuse "SMS en http refusé" 's#^SMS_API_URL=.*#SMS_API_URL=http://sms.example.com#' "SMS_API_URL doit commencer par https://"
check_refuse "cartes stub refusées" 's/^MAPS_PROVIDER=.*/MAPS_PROVIDER=stub/' "MAPS_PROVIDER"
check_refuse "push console refusé" 's/^PUSH_PROVIDER=.*/PUSH_PROVIDER=console/' "PUSH_PROVIDER"
check_refuse "paiement simulé refusé sans drapeau" 's/^PAYMENT_PROVIDER=.*/PAYMENT_PROVIDER=stub/' "ALLOW_SIMULATED_PAYMENTS=true"
check_refuse "FedaPay sans clé secrète refusé" 's/^FEDAPAY_SECRET_KEY=.*/FEDAPAY_SECRET_KEY=/' "FEDAPAY_SECRET_KEY est vide"
check_refuse "FedaPay sans secret de webhook refusé" 's/^FEDAPAY_WEBHOOK_SECRET=.*/FEDAPAY_WEBHOOK_SECRET=/' "FEDAPAY_WEBHOOK_SECRET est vide"
check_refuse "FedaPay sandbox refusé en production" 's/^FEDAPAY_ENV=.*/FEDAPAY_ENV=sandbox/' "sandbox » : interdit en production"
check_refuse "environnement FedaPay inconnu refusé" 's/^FEDAPAY_ENV=.*/FEDAPAY_ENV=demo/' "FEDAPAY_ENV inconnu"
check_refuse "connecteur mtn inexistant refusé" 's/^PAYMENT_PROVIDER=.*/PAYMENT_PROVIDER=mtn/' "ce connecteur n'existe pas"
check_refuse "paiement absent refusé" '/^PAYMENT_PROVIDER=/d' "stub » ou absent"
check_refuse "fournisseur de paiement inconnu refusé" 's/^PAYMENT_PROVIDER=.*/PAYMENT_PROVIDER=paypal/' "PAYMENT_PROVIDER inconnu"
check_refuse "textes juridiques non validés refusés" 's/^LEGAL_TEXTS_VALIDATED=.*/LEGAL_TEXTS_VALIDATED=false/' "Textes juridiques non validés"
check_refuse "Resend sans clé refusé" 's/^SMS_API_KEY=cle/SMS_API_KEY=cle\nEMAIL_PROVIDER=resend\nEMAIL_FROM=a@b.bj/' "RESEND_API_KEY est vide"
check_refuse "e-mail inconnu refusé" 's/^SMS_API_KEY=cle/SMS_API_KEY=cle\nEMAIL_PROVIDER=sendgrid/' "EMAIL_PROVIDER inconnu"
check_refuse "valeur obligatoire vide refusée" 's/^GOOGLE_MAPS_API_KEY=.*/GOOGLE_MAPS_API_KEY=/' "GOOGLE_MAPS_API_KEY est vide"

# Préproduction : paiements simulés + textes provisoires acceptés, avec avertissements visibles.
valid_env | sed -E 's/^PAYMENT_PROVIDER=.*/PAYMENT_PROVIDER=stub\nALLOW_SIMULATED_PAYMENTS=true/; s/^LEGAL_TEXTS_VALIDATED=.*/LEGAL_TEXTS_VALIDATED=false/; s/^ALLOW_DRAFT_LEGAL_TEXTS=.*/ALLOW_DRAFT_LEGAL_TEXTS=true/' > "$TMP/pre.env"
out="$("$SCRIPTS/preflight.sh" "$TMP/pre.env" 2>&1)"; code=$?
{ [ "$code" -eq 0 ] && printf '%s' "$out" | grep -q "PAIEMENTS SIMULÉS" && printf '%s' "$out" | grep -q "PROVISOIRES"; } && ok "préproduction acceptée avec avertissements" || { ko "préproduction (code=$code)"; echo "$out"; }

# Le fichier n'est jamais exécuté : une commande dans une valeur ne doit rien produire.
{ valid_env | grep -v '^SMS_API_KEY='; printf 'SMS_API_KEY=$(touch %s/pwned)\n' "$TMP"; printf '`touch %s/pwned2`=1\n' "$TMP"; } > "$TMP/inj.env"
grep -q 'touch' "$TMP/inj.env" || ko "le fichier d'injection n'a pas été écrit (test sans valeur)"
"$SCRIPTS/preflight.sh" "$TMP/inj.env" > /dev/null 2>&1
{ [ ! -e "$TMP/pwned" ] && [ ! -e "$TMP/pwned2" ]; } && ok "le fichier de configuration n'est pas exécuté" || ko "INJECTION : une commande du fichier a été exécutée"

# L'exemple fourni doit être refusé tant qu'il n'est pas rempli (garde-fou contre un déploiement avec l'exemple).
"$SCRIPTS/preflight.sh" "$SCRIPTS/../docker/prod.env.example" > /dev/null 2>&1 && ko "prod.env.example accepté tel quel" || ok "prod.env.example refusé tant qu'il n'est pas rempli"

# ---------------------------------------------------------------------------------------------------------------------------------
echo
echo "smoke"
start_server() { # BROKEN=... ; écrit le port dans $TMP/port
  BROKEN="$1" python3 "$HERE/fake-server.py" > "$TMP/port" 2> /dev/null &
  SERVER_PID=$!
  for _ in 1 2 3 4 5 6 7 8 9 10; do [ -s "$TMP/port" ] && break; sleep 0.2; done
  PORT="$(cat "$TMP/port")"; BASE="http://127.0.0.1:$PORT"
}
stop_server() { kill "$SERVER_PID" 2> /dev/null; wait "$SERVER_PID" 2> /dev/null; : > "$TMP/port"; }
smoke() { API_BASE="$BASE" ADMIN_BASE="$BASE" WEB_BASE="$BASE" SMOKE_RETRIES=1 SMOKE_PAUSE=0 SMOKE_TIMEOUT=3 "$SCRIPTS/smoke.sh" 2>&1; }

start_server ""
out="$(smoke)"; code=$?
[ "$code" -eq 0 ] && ok "déploiement sain : toutes les vérifications passent" || { ko "déploiement sain refusé"; echo "$out"; }
stop_server
for broken in "webhookopen:webhook de paiement ouvert à tous" "/api/v1/health/ready:santé de l'API en panne" "/hors-ligne:site en panne" "/manifest.webmanifest:manifeste absent" "swcache:service worker mis en cache"; do
  start_server "${broken%%:*}"
  out="$(smoke)"; code=$?
  { [ "$code" -eq 1 ] && printf '%s' "$out" | grep -q "FAIL"; } && ok "détecte : ${broken#*:}" || ko "ne détecte pas : ${broken#*:} (code=$code)"
  stop_server
done
API_BASE="http://127.0.0.1:1" ADMIN_BASE="http://127.0.0.1:1" WEB_BASE="http://127.0.0.1:1" SMOKE_RETRIES=1 SMOKE_PAUSE=0 SMOKE_TIMEOUT=1 "$SCRIPTS/smoke.sh" > /dev/null 2>&1 && ko "serveur injoignable accepté" || ok "serveur injoignable refusé"

# ---------------------------------------------------------------------------------------------------------------------------------
echo
echo "deploy / backup / restore (faux docker)"
mkdir -p "$TMP/bin"; cp "$HERE/fake-docker.sh" "$TMP/bin/docker"; chmod +x "$TMP/bin/docker"
export FAKE_LOG="$TMP/docker.log"
valid_env > "$TMP/deploy.env"
run_deploy() { # arguments de deploy.sh ; variables FAKE_* héritées
  : > "$FAKE_LOG"
  PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" STATE_DIR="$TMP/state" HEALTH_POLL=1 HEALTH_TIMEOUT=2 \
    API_BASE="$BASE" ADMIN_BASE="$BASE" WEB_BASE="$BASE" SMOKE_RETRIES=1 SMOKE_PAUSE=0 SMOKE_TIMEOUT=3 \
    "$SCRIPTS/deploy.sh" "$@" > "$TMP/deploy.out" 2>&1
}
start_server ""

rm -rf "$TMP/state"
run_deploy; [ $? -ne 0 ] && ok "sans --tag ni --build : refusé" || ko "déploiement sans version accepté"
run_deploy --tag 'v1;rm -rf /'; [ $? -ne 0 ] && ok "étiquette dangereuse refusée" || ko "étiquette dangereuse acceptée"

# Configuration invalide : aucun appel docker ne doit modifier quoi que ce soit.
valid_env | sed 's/^JWT_ACCESS_SECRET=.*/JWT_ACCESS_SECRET=court/' > "$TMP/deploy.env"
run_deploy --tag v1.0.0; code=$?
{ [ "$code" -ne 0 ] && ! grep -qE ' (up|pull|build) ' "$FAKE_LOG"; } && ok "configuration invalide : refus avant tout changement" || ko "configuration invalide : des commandes docker ont tourné"
valid_env > "$TMP/deploy.env"

# Première installation : pas de sauvegarde, version enregistrée.
FAKE_DB_UP=0 run_deploy --tag v1.0.0; code=$?
{ [ "$code" -eq 0 ] && [ "$(cat "$TMP/state/current-tag")" = v1.0.0 ] && ! grep -q "pg_dump" "$FAKE_LOG"; } && ok "première installation réussie, sans sauvegarde" || { ko "première installation (code=$code)"; cat "$TMP/deploy.out"; }

# Mise à jour saine : sauvegarde avant, pull, up, nouvelle version enregistrée.
FAKE_DB_UP=1 FAKE_DUMP_BYTES=5000 run_deploy --tag v1.1.0 ; code=$?
{ [ "$code" -eq 0 ] && [ "$(cat "$TMP/state/current-tag")" = v1.1.0 ] && grep -q "pg_dump" "$FAKE_LOG"; } && ok "mise à jour : sauvegarde, puis version v1.1.0 enregistrée" || { ko "mise à jour saine (code=$code)"; cat "$TMP/deploy.out"; }
n_backup="$(grep -n "pg_dump" "$FAKE_LOG" | head -1 | cut -d: -f1)"; n_up="$(grep -n " up " "$FAKE_LOG" | head -1 | cut -d: -f1)"
[ -n "$n_backup" ] && [ -n "$n_up" ] && [ "$n_backup" -lt "$n_up" ] && ok "la sauvegarde précède le démarrage de la nouvelle version" || ko "ordre sauvegarde / démarrage incorrect"
grep -q "v1.1.0" "$TMP/state/history.log" && ok "historique des déploiements tenu à jour" || ko "historique absent"

# Version qui ne devient jamais saine : retour arrière vers la précédente.
FAKE_DB_UP=1 FAKE_BAD_TAG=v1.2.0 run_deploy --tag v1.2.0; code=$?
last_up="$(grep " up " "$FAKE_LOG" | tail -1)"
{ [ "$code" -ne 0 ] && printf '%s' "$last_up" | grep -q "TAG=v1.1.0" && [ "$(cat "$TMP/state/current-tag")" = v1.1.0 ]; } && ok "version défaillante : retour arrière vers v1.1.0, version courante inchangée" || { ko "retour arrière (code=$code, dernier up : $last_up)"; cat "$TMP/deploy.out"; }
grep -q "RETOUR ARRIÈRE" "$TMP/deploy.out" && ok "le retour arrière est annoncé" || ko "retour arrière non annoncé"
grep -q "Retour à v1.1.0 réussi" "$TMP/deploy.out" && ok "le retour arrière est vérifié (santé puis contrôle externe) avant d'être déclaré réussi" || { ko "retour arrière non vérifié"; cat "$TMP/deploy.out"; }

# Échec du démarrage lui-même.
FAKE_DB_UP=1 FAKE_FAIL_UP_TAG=v1.3.0 run_deploy --tag v1.3.0; code=$?
{ [ "$code" -ne 0 ] && [ "$(cat "$TMP/state/current-tag")" = v1.1.0 ] && grep " up " "$FAKE_LOG" | tail -1 | grep -q "TAG=v1.1.0"; } && ok "échec de « up » : retour arrière" || ko "échec de up sans retour arrière (code=$code)"

# --no-rollback : on s'arrête sans toucher à la version précédente.
FAKE_DB_UP=1 FAKE_BAD_TAG=v1.4.0 run_deploy --tag v1.4.0 --no-rollback; code=$?
{ [ "$code" -ne 0 ] && grep -q "Retour arrière désactivé" "$TMP/deploy.out"; } && ok "--no-rollback respecté" || ko "--no-rollback (code=$code)"

# Sans version précédente connue : échec franc, pas de faux retour arrière.
rm -rf "$TMP/state"
FAKE_DB_UP=0 FAKE_BAD_TAG=v2.0.0 run_deploy --tag v2.0.0; code=$?
{ [ "$code" -ne 0 ] && grep -q "Aucune version précédente connue" "$TMP/deploy.out" && [ ! -e "$TMP/state/current-tag" ]; } && ok "première installation en échec : pas de retour arrière imaginaire" || ko "première installation en échec (code=$code)"

# Sauvegarde trop petite : refus, et le déploiement s'arrête avant de toucher aux services.
FAKE_DB_UP=1 FAKE_DUMP_BYTES=10 run_deploy --tag v1.5.0; code=$?
{ [ "$code" -ne 0 ] && ! grep -qE ' (up|pull) ' "$FAKE_LOG"; } && ok "sauvegarde suspecte : déploiement annulé avant tout changement" || ko "sauvegarde suspecte (code=$code)"

# Mode construction sur le serveur : build au lieu de pull.
rm -rf "$TMP/state"
FAKE_DB_UP=0 run_deploy --build; code=$?
{ [ "$code" -eq 0 ] && grep -q " build" "$FAKE_LOG" && ! grep -q " pull" "$FAKE_LOG" && grep -q "docker-compose.build.yml" "$FAKE_LOG"; } && ok "--build : construit sur le serveur, sans registre" || { ko "--build (code=$code)"; cat "$TMP/deploy.out"; }
stop_server

echo
echo "restore / backup"
PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" FAKE_TABLES=12 "$SCRIPTS/restore.sh" "$TMP/ok.sql.gz" > /dev/null 2>&1 && ko "fichier absent accepté" || ok "restauration : fichier absent refusé"
printf 'x' | gzip > "$TMP/small.sql.gz"
PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" FAKE_TABLES=12 "$SCRIPTS/restore.sh" "$TMP/small.sql.gz" > "$TMP/r.out" 2>&1; code=$?
{ [ "$code" -ne 0 ] && grep -q "contient déjà 12 table" "$TMP/r.out"; } && ok "restauration par-dessus une base remplie refusée" || ko "restauration destructive non bloquée (code=$code)"
PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" FAKE_TABLES=0 "$SCRIPTS/restore.sh" "$TMP/small.sql.gz" > /dev/null 2>&1 && ok "restauration dans une base vide acceptée" || ko "restauration dans une base vide refusée"
printf 'pas du gzip' > "$TMP/bad.sql.gz"
PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" FAKE_TABLES=0 "$SCRIPTS/restore.sh" "$TMP/bad.sql.gz" > /dev/null 2>&1 && ko "archive corrompue acceptée" || ok "archive corrompue refusée"

PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" FAKE_DUMP_BYTES=5000 "$SCRIPTS/backup.sh" "$TMP/bk" > "$TMP/b.out" 2>&1; code=$?
{ [ "$code" -eq 0 ] && ls "$TMP"/bk/covoiturage-*.sql.gz > /dev/null 2>&1 && grep -q "Aucune copie hors du serveur" "$TMP/b.out"; } && ok "sauvegarde créée, absence de copie externe signalée" || { ko "sauvegarde (code=$code)"; cat "$TMP/b.out"; }
rm -rf "$TMP/bk2"
PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" FAKE_DUMP_BYTES=10 "$SCRIPTS/backup.sh" "$TMP/bk2" > /dev/null 2>&1; code=$?
{ [ "$code" -ne 0 ] && ! ls "$TMP"/bk2/covoiturage-*.sql.gz > /dev/null 2>&1; } && ok "sauvegarde trop petite supprimée et refusée" || ko "sauvegarde suspecte conservée (code=$code)"
PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" FAKE_DUMP_BYTES=5000 BACKUP_REMOTE=ailleurs:covoiturage "$SCRIPTS/backup.sh" "$TMP/bk3" > "$TMP/b3.out" 2>&1; code=$?
{ [ "$code" -ne 0 ] && grep -qiE "rclone" "$TMP/b3.out"; } && ok "BACKUP_REMOTE sans rclone : échec explicite (pas de fausse sécurité)" || ko "BACKUP_REMOTE sans rclone (code=$code)"

echo
echo "create-admin"
PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" "$SCRIPTS/create-admin.sh" "pas-un-numero" > /dev/null 2>&1 && ko "numéro invalide accepté" || ok "numéro invalide refusé"
: > "$FAKE_LOG"; PATH="$TMP/bin:$PATH" ENV_FILE="$TMP/deploy.env" "$SCRIPTS/create-admin.sh" "+22997000000" > /dev/null 2>&1; grep -q "create-admin.js +22997000000" "$FAKE_LOG" && ok "numéro valide transmis à l'API" || ko "create-admin n'a pas appelé l'API"

echo
echo "bootstrap-server (--dry-run)"
out="$("$SCRIPTS/bootstrap-server.sh" --dry-run 2>&1)"; code=$?
[ "$code" -eq 0 ] && ok "plan affiché sans erreur" || ko "dry-run en échec (code=$code)"
for needle in "ufw allow 22/tcp" "ufw allow 80/tcp" "ufw allow 443/tcp" "ufw default deny incoming" "docker-compose-plugin" "unattended-upgrades" "max-size" "/etc/cron.d/covoiturage" "backup.sh" "smoke.sh"; do
  printf '%s' "$out" | grep -qF -- "$needle" && ok "le plan contient : $needle" || ko "le plan ne contient pas : $needle"
done
printf '%s' "$out" | grep -qE '^\+ ufw allow (5432|6379)' && ko "le plan ouvre la base ou Redis" || ok "le plan n'ouvre ni la base ni Redis"
[ ! -e /etc/cron.d/covoiturage ] && ok "dry-run n'a rien écrit" || ko "dry-run a écrit /etc/cron.d/covoiturage"
SSH_PORT=abc "$SCRIPTS/bootstrap-server.sh" --dry-run > /dev/null 2>&1 && ko "SSH_PORT invalide accepté" || ok "SSH_PORT invalide refusé"
BACKUP_HOUR=25 "$SCRIPTS/bootstrap-server.sh" --dry-run > /dev/null 2>&1 && ko "BACKUP_HOUR invalide accepté" || ok "BACKUP_HOUR invalide refusé"
out="$(SSH_PORT=2222 "$SCRIPTS/bootstrap-server.sh" --dry-run 2>&1)"; printf '%s' "$out" | grep -qF "ufw allow 2222/tcp" && ok "port SSH personnalisé ouvert" || ko "SSH_PORT personnalisé ignoré"
[ "$(id -u)" -eq 0 ] || { "$SCRIPTS/bootstrap-server.sh" > /dev/null 2>&1 && ko "exécution réelle sans root acceptée" || ok "exécution réelle sans root refusée"; }

echo
echo "$pass réussi(s), $fail échec(s)"
[ "$fail" -eq 0 ]
