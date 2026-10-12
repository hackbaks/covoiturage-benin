#!/usr/bin/env bash
# Régénère un document PDF à partir de son contenu (noir et blanc, forme de rapport).
# Prérequis : Node.js, Python avec PyMuPDF (pip install pymupdf), Microsoft Edge ou Chrome.
# Usage : EDGE="/chemin/vers/msedge" bash generer.sh contenus/d8_lancement.js sortie.pdf
set -eu
cd "$(dirname "$0")"
EDGE="${EDGE:-msedge}"
n=$(basename "$1" .js); mkdir -p tmp
abs() { (cd "$(dirname "$1")" && echo "$PWD/$(basename "$1")"); }
pr() { "$EDGE" --headless --disable-gpu --no-pdf-header-footer --print-to-pdf="$(abs "$2")" "file://$(abs "$1")" >/dev/null 2>&1; }
node html_build.js "tmp/$n.a.html" "$1" >/dev/null && pr "tmp/$n.a.html" "tmp/$n.a.pdf"
sed "s#out/#tmp/#g" mkpages.py > tmp/mkpages.py && python tmp/mkpages.py "$n"
node html_build.js "tmp/$n.html" "$1" "tmp/$n.pages.json" >/dev/null && pr "tmp/$n.html" "$2"
echo "$2"
