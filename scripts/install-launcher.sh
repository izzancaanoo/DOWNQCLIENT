#!/usr/bin/env bash
# Añade DownQ Client al menú de aplicaciones y al escritorio (Linux).
DIR="$(cd "$(dirname "$0")/.." && pwd)"
chmod +x "$DIR/scripts/launch.sh"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APPS"
FILE="$APPS/downq-client.desktop"
cat >"$FILE" <<DESKTOP
[Desktop Entry]
Type=Application
Name=DownQ Client
GenericName=Cliente de League of Legends
Comment=Cliente del DownQChallenge (modo demo)
Exec="$DIR/scripts/launch.sh"
Icon=$DIR/build/icon.png
Terminal=false
Categories=Game;
StartupWMClass=downq-client
Actions=real;

[Desktop Action real]
Name=Abrir conectado al cliente de LoL
Exec="$DIR/scripts/launch.sh" --real
DESKTOP
chmod +x "$FILE"

DESK="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
if [ -d "$DESK" ]; then
  cp "$FILE" "$DESK/downq-client.desktop"
  chmod +x "$DESK/downq-client.desktop"
  command -v gio >/dev/null && gio set "$DESK/downq-client.desktop" metadata::trusted true 2>/dev/null
fi
command -v update-desktop-database >/dev/null && update-desktop-database "$APPS" 2>/dev/null
command -v kbuildsycoca6 >/dev/null && kbuildsycoca6 >/dev/null 2>&1
echo "Lanzador instalado: $FILE"
[ -d "$DESK" ] && echo "Acceso directo en: $DESK"
