#!/usr/bin/env bash
# Arranca DownQ Client sin terminal. Uso: launch.sh [--real]
# Por defecto en modo demo; con --real se conecta al cliente de LoL.
DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG="${XDG_CACHE_HOME:-$HOME/.cache}/downq-client/launch.log"
mkdir -p "$(dirname "$LOG")"
cd "$DIR" || exit 1

notify() { command -v notify-send >/dev/null && notify-send -i "$DIR/build/icon.png" "DownQ Client" "$1"; }

# Si ya está abierto, no abre otro.
if pgrep -f "$DIR/node_modules/electron/dist/[e]lectron" >/dev/null; then
  notify "Ya está abierto"
  exit 0
fi

{
  echo "── $(date '+%F %T') ──"
  [ -d node_modules ] || npm install
  if [ "$1" = "--real" ]; then npm run dev; else npm run dev:mock; fi
} >>"$LOG" 2>&1 || notify "No se pudo arrancar. Mira $LOG"
