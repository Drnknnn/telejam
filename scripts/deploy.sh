#!/usr/bin/env bash
# Bringt den letzten Commit auf den Server: bash scripts/deploy.sh [live|staging]
# Das SSH-Ziel steht in TELEJAM_SSH oder in der Datei .ssh-ziel, zum Beispiel root@server.example. Sie bleibt außerhalb des Repos.
# Nicht committete Änderungen bleiben hier. Die Schlüssel liegen nur auf dem Server in der .env daneben.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-live}" in
  live) ordner=/srv/telejam ;;
  staging) ordner=/srv/telejam-staging ;;
  *) echo "Aufruf: bash scripts/deploy.sh [live|staging]"; exit 1 ;;
esac
ziel="${TELEJAM_SSH:-$(cat .ssh-ziel 2>/dev/null || true)}"
[ -n "$ziel" ] || { echo "SSH-Ziel fehlt: TELEJAM_SSH setzen oder in .ssh-ziel eintragen."; exit 1; }
stand="$(git rev-parse --short HEAD)"
[ -z "$(git status --porcelain)" ] || echo "Hinweis: Nicht committete Änderungen gehen nicht mit."

git archive --format=tar HEAD | ssh "$ziel" "ordner=$ordner; "'set -e
  neu=$ordner/neu; rm -rf "$neu"; mkdir -p "$neu"; tar -x -C "$neu"
  cp -p $ordner/app/.env "$neu/.env"
  rm -rf $ordner/vorher; mv $ordner/app $ordner/vorher; mv "$neu" $ordner/app
  cd $ordner/app
  docker compose build web
  docker compose up -d --wait web'
echo "Stand $stand läuft (${1:-live})."
