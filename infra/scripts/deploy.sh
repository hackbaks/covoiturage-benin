#!/usr/bin/env bash
# Met en ligne une version : contrôle de la configuration, sauvegarde, images, migrations, démarrage, attente de la santé,
# vérification externe, et RETOUR ARRIÈRE automatique vers la version précédente si quelque chose échoue.
#   ./infra/scripts/deploy.sh --tag v1.2.3            images publiées sur GHCR (workflow « Publication »)
#   ./infra/scripts/deploy.sh --build                 construit les images sur le serveur depuis ce dépôt (sans registre ni GitHub Actions)
# Options : --skip-backup (déconseillé), --no-rollback, --help
# Le retour arrière remet l'ancienne version du code ; il n'annule PAS une migration de base déjà appliquée (écrire des migrations
# rétro-compatibles : ajouter avant de supprimer). En cas de doute, restaurer la sauvegarde faite juste avant (indiquée au début).
set -uo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
SCRIPTS="$ROOT/infra/scripts"
TAG_ARG=""; SKIP_BACKUP=0; ROLLBACK=1; MODE=registry
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG_ARG="${2:-}"; shift 2 || die "--tag demande une valeur" ;;
    --build) MODE=build; shift ;;
    --skip-backup) SKIP_BACKUP=1; shift ;;
    --no-rollback) ROLLBACK=0; shift ;;
    --help | -h) sed -n '2,10p' "$0"; exit 0 ;;
    *) die "option inconnue : $1 (voir --help)" ;;
  esac
done
export MODE
[ "$MODE" = build ] || [ -n "$TAG_ARG" ] || die "indiquer --tag vX.Y.Z (images publiées) ou --build (construction sur le serveur)"
[ -z "$TAG_ARG" ] || printf '%s' "$TAG_ARG" | grep -Eq '^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$' || die "étiquette invalide : « $TAG_ARG »"
command -v docker > /dev/null || die "docker n'est pas installé (voir bootstrap-server.sh)"

mkdir -p "$STATE_DIR"
PREV_TAG="$(cat "$STATE_DIR/current-tag" 2> /dev/null || true)"
if [ "$MODE" = build ]; then NEW_TAG="local-$(git -C "$ROOT" rev-parse --short HEAD 2> /dev/null || date -u +%Y%m%d%H%M%S)"; else NEW_TAG="$TAG_ARG"; fi
export TAG="$NEW_TAG"
echo "Version à déployer : $NEW_TAG (précédente : ${PREV_TAG:-aucune})"

step "1/6 Contrôle de la configuration"
"$SCRIPTS/preflight.sh" "$ENV_FILE" || die "configuration invalide, rien n'a été modifié"

BACKUP_FILE=""
step "2/6 Sauvegarde de la base"
if [ "$SKIP_BACKUP" = 1 ]; then yellow "Sauvegarde ignorée (--skip-backup)."
elif [ -z "$(compose ps -q postgres 2> /dev/null)" ]; then echo "Première installation (base non démarrée) : pas de sauvegarde à faire."
else BACKUP_FILE="$("$SCRIPTS/backup.sh" | head -n1)" || die "sauvegarde impossible : déploiement annulé, rien n'a été modifié"; echo "Sauvegarde : $BACKUP_FILE"; fi

step "3/6 Images"
if [ "$MODE" = build ]; then compose build || die "construction des images échouée, rien n'a été modifié"; else compose pull || die "téléchargement des images échoué (étiquette $NEW_TAG publiée ? connexion au registre ?), rien n'a été modifié"; fi

rollback() {
  [ "$ROLLBACK" = 1 ] || { yellow "Retour arrière désactivé (--no-rollback)."; return 1; }
  [ -n "$PREV_TAG" ] || { red "Aucune version précédente connue : pas de retour arrière possible."; return 1; }
  [ "$PREV_TAG" != "$NEW_TAG" ] || { red "La version précédente est identique : rien à restaurer."; return 1; }
  step "RETOUR ARRIÈRE vers $PREV_TAG"
  export TAG="$PREV_TAG"
  if compose up -d --remove-orphans && wait_healthy "${HEALTH_TIMEOUT:-180}" && "$SCRIPTS/smoke.sh"; then
    yellow "Retour à $PREV_TAG réussi. Les migrations de la version $NEW_TAG, si elles ont été appliquées, restent en base."
    [ -z "$BACKUP_FILE" ] || yellow "Sauvegarde d'avant déploiement : $BACKUP_FILE (restore.sh en dernier recours, sur base vide)."
    return 0
  fi
  red "Le retour arrière a lui aussi échoué : intervention manuelle nécessaire (compose logs, restore.sh)."
  return 1
}

# Attend que api, admin, web et postgres soient « healthy » (sondes des images). $1 = délai maximal en secondes.
wait_healthy() {
  local limit="$1" waited=0 out bad
  while :; do
    out="$(compose ps --format '{{.Service}}={{.Health}}' 2> /dev/null || true)"
    bad=""
    for s in postgres api admin web; do printf '%s\n' "$out" | grep -qx "$s=healthy" || bad="$bad $s"; done
    [ -z "$bad" ] && return 0
    [ "$waited" -lt "$limit" ] || { red "Pas « healthy » après ${limit}s :$bad"; return 1; }
    sleep "${HEALTH_POLL:-3}"; waited=$((waited + ${HEALTH_POLL:-3}))
  done
}

fail_and_rollback() {
  red "ÉCHEC : $1"
  compose logs --tail=40 api 2> /dev/null | tail -n 40 >&2 || true
  rollback; exit 1
}

step "4/6 Migrations et démarrage"
compose up -d --remove-orphans || fail_and_rollback "démarrage des services (voir les journaux ci-dessus ; migration en échec ?)"
step "5/6 Attente de la santé des services"
wait_healthy "${HEALTH_TIMEOUT:-180}" || fail_and_rollback "services non sains"
step "6/6 Vérification externe"
"$SCRIPTS/smoke.sh" || fail_and_rollback "vérification externe en échec"

echo "$NEW_TAG" > "$STATE_DIR/current-tag"
printf '%s %s (précédente : %s, sauvegarde : %s)\n' "$(date -u +%FT%TZ)" "$NEW_TAG" "${PREV_TAG:--}" "${BACKUP_FILE:--}" >> "$STATE_DIR/history.log"
green "Déploiement de $NEW_TAG terminé."
