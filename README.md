# DownQ Client

Cliente alternativo de League of Legends para el torneo **DownQChallenge**. Sustituye la interfaz del cliente oficial hablando con la LCU API local.

Stack: Electron + React + TypeScript (electron-vite), Tailwind CSS v4, Framer Motion, Zustand.

## Scripts

```bash
npm install
npm run dev          # desarrollo (necesita el cliente de LoL abierto en Windows)
npm run dev:mock     # desarrollo en modo demo (sin cliente; funciona en Linux/macOS)
npm run typecheck
npm run build:win    # instalador de Windows
```

### Instalar en Windows

Descarga `downq-client-…-setup.exe` de la última versión en **Releases** y ejecútalo. Para publicar una versión nueva: sube `version` en `package.json` y crea una etiqueta `vX.Y.Z` (`git tag v1.1.0 && git push --tags`); la acción «Instalador de Windows» compila el instalador y lo adjunta a la release. Cada subida a `main` también deja el instalador como artefacto de la ejecución. La app instalada busca versiones nuevas al abrirse y cada 30 min (`src/main/updater.ts`, con `electron-updater` leyendo el `latest.yml` de la release): la descarga sola y se reinicia para instalarla cuando no estás en cola ni en partida. Windows SmartScreen avisará de que el programa no está firmado: «Más información» → «Ejecutar de todas formas».

Para ejecutarlo desde el código en Windows: instala Node.js 22, clona el repositorio y ejecuta `npm install` y `npm run dev` con el cliente de LoL abierto.

### Abrir con un clic (Linux)

`./scripts/install-launcher.sh` añade **DownQ Client** al menú de aplicaciones y un acceso directo al escritorio. Por defecto abre el modo demo; con clic derecho → «Abrir conectado al cliente de LoL» arranca en modo real. El registro queda en `~/.cache/downq-client/launch.log`. `node scripts/make-icon.mjs` regenera los iconos del escudo (`build/icon.*`).

El modo demo también se activa con `DOWNQ_MOCK=1` o desde la pantalla de conexión («Entrar en modo demo»). Es un cliente de LoL simulado que responde a las **mismas rutas y eventos de la LCU** que el real, así que la interfaz no distingue entre uno y otro:

- Sala → posiciones → cola (con tiempo estimado) → aceptar partida → selección → partida en directo → fin de partida → LP e historial actualizados.
- Selección de clasificatoria: planificación, baneos simultáneos con revelación, picks en serpiente 1-2-2-2-2-1, rivales anónimos, intercambios de campeón.
- Personalizadas con draft de torneo (en salas con contraseña del demo, la contraseña es `downq`).
- Amigos que cambian de estado, te contestan en el chat y aceptan invitaciones a la sala.

Los datos e imágenes del juego salen de CommunityDragon.

## Secciones

Inicio · Jugar (colas, sala, personalizadas) · Amigos y chat · Historial (con detalle de cada partida) · Perfil (rango, maestrías) · Pick remoto · Selección de campeones · Partida en curso (Live Client Data API, puerto 2999) · Fin de partida.

## Estructura

```
src/
├─ shared/                  tipos y contrato de la API compartidos main ↔ renderer
├─ main/
│  ├─ index.ts              ventana, IPC y protocolo lcu:// (imágenes de la LCU)
│  ├─ lcu/
│  │  ├─ credentials.ts     lockfile / línea de comandos de LeagueClientUx.exe
│  │  ├─ http.ts            HTTPS con auth básica (riot:<token>)
│  │  ├─ real.ts            conexión real: reintentos + WebSocket (OnJsonApiEvent)
│  │  ├─ mock/              cliente simulado (sala, cola, selección, partida, social, perfil)
│  │  └─ service.ts         fachada única (real o demo) + caché de imágenes
│  ├─ champselect.ts        sesión de selección y acciones (previsualizar / fijar)
│  └─ remote/               servidor de pick a distancia (HTTP + WebSocket + PIN)
├─ preload/                 expone window.downq
└─ renderer/src/
   ├─ components/brand/     escudo e intro animada
   ├─ components/fx/        fondo vivo (auroras, partículas, parallax), tarjetas 3D, números animados
   ├─ components/ui/        botones, avatares, emblemas de rango, iconos de posición
   ├─ components/shell/     barra de título (con indicador de cola), navegación, avisos
   ├─ lib/sfx.ts            sonidos de interfaz sintetizados (se silencian desde la barra de título)
   ├─ stores/               estado (zustand): LCU, sala, social, perfil, partida, selección…
   └─ screens/              home, play/, friends/, history/, profile/, champ-select/, game/
```

## Conexión con la LCU

1. Busca el `lockfile` en las rutas habituales de instalación y, si no lo encuentra, lee la línea de comandos de `LeagueClientUx.exe` (`--app-port`, `--remoting-auth-token`).
2. Abre `wss://127.0.0.1:<puerto>` y se suscribe a `OnJsonApiEvent`. Cuando el socket se cierra, vuelve a buscar el cliente cada 3 s.
3. El renderer nunca ve las credenciales: pide rutas por IPC (`window.downq.lcu.request`) y carga imágenes con `lcu://assets/lol-game-data/...`, que el proceso main sirve con autenticación.

## Builds populares (OP.GG)

Las runas, hechizos, objetos y orden de habilidades salen del [servidor MCP oficial de OP.GG](https://github.com/opgginc/opgg-mcp) (`https://mcp-api.op.gg/mcp`, sin clave), herramienta `lol_get_champion_analysis`. El código está en `src/main/builds/`: `opgg.ts` (cliente MCP y conversión), `compact.ts` (parser del formato de respuesta) e `index.ts` (caché de 1 h y builds de ejemplo como respaldo solo en modo demo).

- En la selección: botón «✦ Builds populares», con importación automática opcional al fijar campeón. Las runas se guardan siempre en una página «DownQ · Campeón», sin tocar las demás.
- En partida: panel «Tu build» con los objetos que ya llevas marcados y «Enviar a la tienda» (conjunto de objetos del juego).

## DownQChallenge

La pestaña del torneo lee `https://downqchallenge.up.railway.app/api/torneo` y calcula el ranking con las mismas reglas de PRZPOINTS que la web (`src/shared/ddqRules.ts`, copia de su `js/rules.js`).

## SERF SHELLS

La pestaña «Serf Shells» hace lo mismo que `serf-shells.html` de la web, usando su API (`/api/serf/estado`, `/yo`, `/lanzar`, `/probar`):

- Se entra una vez con el enlace personal (`…#k=<clave>`). La clave la guarda el proceso principal en `serf.json` dentro de la carpeta de datos de la app, cifrada con `safeStorage` cuando el sistema lo permite, y nunca llega a la interfaz.
- Mensaje de voz opcional con los mismos 9 efectos que la web (`src/renderer/src/lib/voz.ts`, copia de su `js/voz.js`), enviado como WAV mono.
- Cada lanzamiento lleva un identificador de intento, así que repetirlo tras un fallo de red no gasta otra concha.
- En modo demo todo se simula (jugadores, ruleta, castigos que te caen) y no se envía nada a la web real.

## Widget de música para OBS

Lo que suena en el reproductor del cliente (Ajustes → Tu música: **Cualquier reproductor**, Spotify o YouTube Music) sale en el widget de música de la web (`obs-musica.html`, en «Widgets OBS»). En Windows se lee con el control multimedia del sistema y en Linux con MPRIS (`src/main/mpris.ts`, vía `busctl`). «Cualquier reproductor» coge la app que esté sonando, sea cual sea (clientes alternativos de Spotify como Spotube, el navegador, VLC…), sin contar el propio cliente; en el widget sale con el nombre de esa app. `src/main/musicWeb.ts` lo manda a `/api/musica/estado` con la clave personal de SERF SHELLS: no hay que vincular ninguna cuenta. Avisa al cambiar de canción, al pausar o reanudar y cada 5 s; la carátula solo se sube cuando cambia. Sin clave o en modo demo no se envía nada.

## Pick a distancia

En «Pick remoto», al activar el servidor se abre el puerto **47800** en la red local con un PIN de 6 cifras. Desde el móvil se abre `http://<IP-del-PC>:47800` y se introduce el PIN; desde ahí se puede previsualizar, fijar o banear el campeón del jugador local. El servidor solo deja leer imágenes de `/lol-game-data/assets/` y bloquea durante 5 minutos una IP tras 8 PIN incorrectos.
