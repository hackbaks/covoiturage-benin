#!/usr/bin/env bash
# Fonctions communes aux scripts d'exploitation. À inclure avec : . "$(dirname "$0")/lib.sh"
# Les scripts se placent toujours à la racine du dépôt, d'où qu'ils soient lancés.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ENV_FILE:-$ROOT/infra/docker/prod.env}"
COMPOSE_FILE="$ROOT/infra/docker/docker-compose.prod.yml"
BUILD_FILE="$ROOT/infra/docker/docker-compose.build.yml"
STATE_DIR="${STATE_DIR:-$ROOT/.deploy}"

red() { printf '\033[31m%s\033[0m\n' "$*" >&2; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }
yellow() { printf '\033[33m%s\033[0m\n' "$*" >&2; }
step() { printf '\n==> %s\n' "$*"; }
die() { red "ERREUR : $*"; exit 1; }

# Commande compose : MODE=build ajoute le fichier qui construit les images sur le serveur (sans registre).
compose() {
  local files=(-f "$COMPOSE_FILE")
  [ "${MODE:-registry}" = build ] && files+=(-f "$BUILD_FILE")
  docker compose "${files[@]}" --env-file "$ENV_FILE" "$@"
}

# Valeur d'une variable du fichier d'environnement (lecture simple, sans exécuter le fichier).
env_get() {
  local line
  line="$(grep -E "^$1=" "$ENV_FILE" | tail -n1 || true)"
  line="${line#*=}"
  line="${line%\"}"; line="${line#\"}"; line="${line%\'}"; line="${line#\'}"
  printf '%s' "$line"
}
