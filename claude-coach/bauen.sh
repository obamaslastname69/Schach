#!/bin/sh
# Stellt die Coach-Seite in einem Ordner zusammen (zum Testen und Veröffentlichen als Claude-Artifact).
# Aufruf aus dem Repo-Ordner:  sh claude-coach/bauen.sh ZIELORDNER
set -e
z="$1"; mkdir -p "$z/vendor/stockfish"
cp app.css kern.js coach.js eroeffnungen.js claude-coach/seite.css claude-coach/seite.js "$z/"
cp vendor/chess.js vendor/chess.js.LICENSE "$z/vendor/"
cp vendor/stockfish/* "$z/vendor/stockfish/"
fig=$(grep -o '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>.*</defs></svg>' index.html)
[ -n "$fig" ] || { echo "Figuren nicht gefunden"; exit 1; }
FIG="$fig" perl -pe 's/<!--FIGUREN-->/$ENV{FIG}/' claude-coach/index.html > "$z/index.html"
echo "fertig: $z"
