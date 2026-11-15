#!/usr/bin/env bash
# Faux « docker » pour tester les scripts sans démon. Journalise chaque appel dans $FAKE_LOG ; comportements pilotés par l'environnement :
#   FAKE_DB_UP=1          postgres existe déjà (sinon : première installation)
#   FAKE_BAD_TAG=<tag>    api jamais « healthy » quand TAG vaut ce tag
#   FAKE_FAIL_UP_TAG=<t>  « up » échoue quand TAG vaut ce tag
#   FAKE_FAIL_ALWAYS_UP=1  « up » échoue toujours
#   FAKE_DUMP_BYTES=<n>   taille de la sortie de pg_dump
#   FAKE_TABLES=<n>       nombre de tables dans la base à restaurer
echo "TAG=${TAG:-} $*" >> "$FAKE_LOG"
[ "${1:-}" = compose ] || exit 0
shift
args=("$@"); cmd=""
for a in "${args[@]}"; do case "$a" in ps | up | pull | build | exec | logs | run) cmd="$a"; break ;; esac; done
case "$cmd" in
  ps)
    if printf '%s\n' "${args[@]}" | grep -qx -- '-q'; then [ "${FAKE_DB_UP:-0}" = 1 ] && echo "abc123"; exit 0; fi
    for s in postgres api admin web; do
      if [ "$s" = api ] && [ -n "${FAKE_BAD_TAG:-}" ] && [ "${TAG:-}" = "$FAKE_BAD_TAG" ]; then echo "$s=starting"; else echo "$s=healthy"; fi
    done ;;
  up) [ "${FAKE_FAIL_ALWAYS_UP:-0}" = 1 ] && exit 1; [ -n "${FAKE_FAIL_UP_TAG:-}" ] && [ "${TAG:-}" = "$FAKE_FAIL_UP_TAG" ] && exit 1; exit 0 ;;
  exec)
    all="${args[*]}"
    case "$all" in
      *pg_tables*) echo "${FAKE_TABLES:-0}" ;;
      *pg_dump*) head -c "${FAKE_DUMP_BYTES:-5000}" /dev/zero | tr '\0' 'x' ;;
      *ON_ERROR_STOP*) cat > /dev/null ;;
    esac ;;
  *) exit 0 ;;
esac
