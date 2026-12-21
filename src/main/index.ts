import { app, shell, BrowserWindow, globalShortcut, ipcMain, protocol, screen } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type {
  HttpMethod,
  LcuEvent,
  LcuStatus,
  MediaState,
  MusicLink,
  RemoteInfo,
  UpdateStatus
} from '../shared/types'
import { MUSIC_LINKS } from '../shared/types'
import { LcuService } from './lcu/service'
import { ChampSelectService } from './champselect'
import { RemotePickServer } from './remote/server'
import { fetchTournament } from './ddq'
import { BuildsService } from './builds'
import { SerfService } from './serf'
import { ChampionPositions } from './positions'
import { log, logFile } from './log'
import { Updater } from './updater'
import { Overlay } from './overlay'
import { PlaysWatcher } from './plays'
import { MediaBridge } from './media'
import { MusicWebPush } from './musicWeb'
import { championModel, gameFile, ModelPreloader, pruneOldSkinFiles } from './models'
import { cursorScale } from './cursorScale'
import { applyZoom, initialSize, placeWindow, setWindowSize, sizeInfo } from './windowSize'
import type { WindowSizeId } from '../shared/windowSizes'

// Un fallo suelto en segundo plano (un evento raro del cliente de LoL, una descarga cortada…)
// no debe tumbar la app con el diálogo de error de Electron: se apunta con su pila y se sigue.
const stack = (e: unknown): string =>
  e instanceof Error
    ? `${e.message} | ${(e.stack ?? '').split('\n').slice(1, 6).join(' | ')}`
    : String(e)
process.on('uncaughtException', (e) => log('error interno', stack(e)))
process.on('unhandledRejection', (e) => log('promesa interna rechazada', stack(e)))

// Modo demo: `DOWNQ_MOCK=1` o argumento `--mock`. También se activa desde la UI.
const startMock = process.env['DOWNQ_MOCK'] === '1' || process.argv.includes('--mock')

const lcu = new LcuService(startMock)
const champSelect = new ChampSelectService(lcu)
const builds = new BuildsService(lcu)
const remote = new RemotePickServer(lcu, champSelect, builds)
const serf = new SerfService(lcu)
const positions = new ChampionPositions(lcu)
const updater = new Updater()
const media = new MediaBridge()
// Widget de música de la web: lo que suena sale en el OBS del jugador (con su clave de SERF SHELLS)
const musicWeb = new MusicWebPush(() => serf.playerKey())
// Descarga de modelos 3D por adelantado; en pausa durante la partida.
const preloader = new ModelPreloader(() =>
  lcu
    .get<string>('/lol-gameflow/v1/gameflow-phase')
    .then((p) => ['GameStart', 'InProgress', 'Reconnect'].includes(p))
    .catch(() => false)
)
const overlay = new Overlay(loadRenderer, join(__dirname, '../preload/index.js'))
// Clips automáticos en Twitch: avisa a DownQClipper de las jugadas del jugador.
const plays = new PlaysWatcher(
  lcu,
  () => serf.playerKey(),
  (p) => overlay.clip({ kind: p.kind, objective: p.objective, count: p.count })
)

let mainWindow: BrowserWindow | null = null
/** Prefijos de eventos LCU que el renderer quiere recibir. */
const watched = new Set<string>()

// `lcu://assets/lol-game-data/...` sirve imágenes de la LCU con autenticación.
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'lcu',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload)
}

/** Carga la interfaz (con `#overlay` para la ventana del overlay). */
function loadRenderer(w: BrowserWindow, hash = ''): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void w.loadURL(process.env['ELECTRON_RENDERER_URL'] + (hash ? `#${hash}` : ''))
  } else {
    void w.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
  }
}

function createWindow(): void {
  // Tamaño fijo (se elige entre tres en Ajustes): así la interfaz nunca se descuadra.
  const size = initialSize()
  mainWindow = new BrowserWindow({
    ...size,
    useContentSize: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    minWidth: size.width,
    minHeight: size.height,
    maxWidth: size.width,
    maxHeight: size.height,
    show: false,
    frame: false,
    backgroundColor: '#070a12',
    title: 'DownQ Client',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    if (!mainWindow) return
    placeWindow(mainWindow)
    mainWindow.show()
  })
  mainWindow.webContents.on('did-finish-load', () => mainWindow && applyZoom(mainWindow))
  // Si la interfaz se cae (memoria, GPU…), se apunta y se vuelve a cargar sola en vez de
  // dejar la ventana en blanco. Si se cae en bucle, se deja de recargar para no empeorarlo.
  let crashes: number[] = []
  mainWindow.webContents.on('render-process-gone', (_, d) => {
    log('ui caída', d.reason, `exit=${d.exitCode}`)
    const now = Date.now()
    crashes = [...crashes.filter((t) => now - t < 60_000), now]
    if (d.reason === 'clean-exit' || !mainWindow || crashes.length > 3) return
    setTimeout(() => mainWindow && !mainWindow.isDestroyed() && loadRenderer(mainWindow), 500)
  })
  mainWindow.on('unresponsive', () => log('ui no responde'))
  mainWindow.on('responsive', () => log('ui responde de nuevo'))
  mainWindow.webContents.on('console-message', (e) => {
    if (e.level === 'error')
      log('consola', e.message.slice(0, 300), `${e.sourceId}:${e.lineNumber}`)
  })
  mainWindow.on('focus', () => mainWindow?.flashFrame(false))
  mainWindow.on('closed', () => {
    mainWindow = null
    // Sin la ventana principal, el overlay tampoco tiene sentido (y no debe dejar la app abierta).
    overlay.destroy()
    void musicWeb.close()
    media.stop()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (/^https?:\/\//.test(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  loadRenderer(mainWindow)
}

/** Apunta (una vez por ruta y código) las peticiones a la LCU que fallan. */
const failures = new Set<string>()
function logFailure(method: string, path: string, status: number, data: unknown): void {
  const key = `${method} ${path.replace(/\d{3,}/g, 'N')} ${status}`
  if (failures.has(key)) return
  failures.add(key)
  log('lcu', method, path, status, JSON.stringify(data ?? null).slice(0, 200))
}

function registerIpc(): void {
  ipcMain.handle('lcu:status', () => lcu.status)
  ipcMain.handle('lcu:request', (_e, method: HttpMethod, path: string, body?: unknown) => {
    if (typeof path !== 'string' || !path.startsWith('/')) throw new Error('Ruta LCU no válida')
    return lcu.request(method, path, body).then((res) => {
      if (res.status >= 400 && !lcu.status.mock) logFailure(method, path, res.status, res.data)
      else if (/(pickable|bannable)-champion-ids$/.test(path) && !lcu.status.mock) {
        const ids = Array.isArray(res.data) ? res.data : []
        const key = `${path} ${ids.length}`
        if (!failures.has(key)) {
          failures.add(key)
          log(
            'selección',
            path,
            `n=${ids.length}`,
            JSON.stringify(ids.slice(0, 8)),
            typeof res.data
          )
        }
      }
      return res
    })
  })
  ipcMain.on('lcu:watch', (_e, prefixes: string[]) => {
    for (const p of prefixes) if (typeof p === 'string') watched.add(p)
  })
  ipcMain.handle('lcu:set-mock', (_e, enabled: boolean) => lcu.setMock(Boolean(enabled)))

  ipcMain.handle('cs:hover', (_e, id: number) => champSelect.act('hover', Number(id)))
  ipcMain.handle('cs:lock', (_e, id: number) => champSelect.act('lock', Number(id)))

  ipcMain.handle('remote:info', () => remote.info())
  ipcMain.handle('remote:start', () => remote.start())
  ipcMain.handle('remote:stop', () => remote.stop())
  ipcMain.handle('remote:pin', () => remote.regeneratePin())

  ipcMain.handle('ddq:tournament', () => fetchTournament())
  ipcMain.handle('builds:get', (_e, championId: number, role: string) =>
    builds.get(Number(championId), String(role ?? ''))
  )

  ipcMain.handle('champions:positions', () => positions.get())
  ipcMain.handle('serf:state', () => serf.state())
  ipcMain.handle('serf:login', (_e, link: string) => serf.login(link))
  ipcMain.handle('serf:logout', () => serf.logout())
  ipcMain.handle('serf:launch', (_e, intento: string, objetivo: string, audio: string | null) =>
    serf.launch(intento, objetivo, audio)
  )
  ipcMain.handle('serf:test', () => serf.test())

  ipcMain.handle('update:status', () => updater.status)
  ipcMain.on('update:install', () => updater.install())
  updater.on('status', (s: UpdateStatus) => send('update:status', s))
  updater.start()

  ipcMain.on('win:minimize', () => mainWindow?.minimize())
  ipcMain.handle('win:size', () => sizeInfo(mainWindow))
  ipcMain.handle('win:set-size', (_e, id: WindowSizeId) =>
    mainWindow ? setWindowSize(mainWindow, id) : sizeInfo(null)
  )
  ipcMain.on('win:close', () => mainWindow?.close())
  ipcMain.handle('win:cursor-scale', () => cursorScale())
  // Arrastre de la ventana por la barra de título: sigue al ratón hasta que se suelta.
  let drag: { timer: NodeJS.Timeout; win: BrowserWindow } | null = null
  const endDrag = (): void => {
    if (!drag) return
    clearInterval(drag.timer)
    if (!drag.win.isDestroyed()) drag.win.removeListener('blur', endDrag)
    drag = null
  }
  ipcMain.on('win:drag-start', () => {
    const w = mainWindow
    if (!w || w.isDestroyed()) return
    endDrag()
    const start = screen.getCursorScreenPoint()
    const b = w.getBounds()
    const dx = start.x - b.x
    const dy = start.y - b.y
    const startedAt = Date.now()
    const timer = setInterval(() => {
      // Por si nunca llega el «soltar» (no debería: la barra captura el ratón).
      if (w.isDestroyed() || Date.now() - startedAt > 60_000) return endDrag()
      const p = screen.getCursorScreenPoint()
      // setBounds con el tamaño fijo: al pasar entre pantallas con distinto escalado,
      // setPosition puede cambiar el tamaño de la ventana en Windows.
      w.setBounds({ x: p.x - dx, y: p.y - dy, width: b.width, height: b.height })
    }, 8)
    drag = { timer, win: w }
    w.once('blur', endDrag)
  })
  ipcMain.on('win:drag-end', endDrag)
  ipcMain.on('overlay:game', (_e, visible: boolean) => overlay.setGame(Boolean(visible)))
  ipcMain.on('overlay:edit', (_e, on: boolean) => overlay.setEditing(Boolean(on)))
  ipcMain.handle('overlay:mode', () => overlay.mode)

  ipcMain.on('media:link', (_e, source: unknown) =>
    media.link(MUSIC_LINKS.includes(source as MusicLink) ? (source as MusicLink) : null)
  )
  ipcMain.on('media:command', (_e, cmd: unknown) => {
    if (cmd === 'toggle' || cmd === 'next' || cmd === 'prev') media.command(cmd)
  })
  ipcMain.on('media:volume', (_e, level: unknown) => {
    if (typeof level === 'number') media.setVolume(level)
  })
  ipcMain.on('media:open', (_e, source: unknown) => {
    if (MUSIC_LINKS.includes(source as MusicLink)) media.open(source as MusicLink)
  })
  ipcMain.handle('media:state', () => media.state)
  ipcMain.handle('models:get', (_e, alias: unknown) =>
    typeof alias === 'string' ? championModel(alias) : null
  )
  ipcMain.on('models:prefetch', (_e, alias: unknown) => {
    if (typeof alias === 'string') void championModel(alias)
  })
  ipcMain.handle('models:file', (_e, path: unknown) =>
    typeof path === 'string' ? gameFile(path) : null
  )
  ipcMain.on('models:preload', (_e, on: unknown) => {
    if (on) void preloader.start()
    else preloader.stop()
  })
  ipcMain.handle('models:preload-state', () => preloader.state)
  preloader.on('state', (st) => send('models:preload', st))
  void pruneOldSkinFiles()
  media.on('state', (s: MediaState | null) => {
    send('media:state', s)
    musicWeb.update(media.linked, s)
  })

  // Trae la ventana al frente (partida encontrada, te toca banear/elegir…).
  ipcMain.on('win:attention', () => {
    const w = mainWindow
    if (!w) return
    if (w.isMinimized()) w.restore()
    w.show()
    w.setAlwaysOnTop(true, 'screen-saver')
    w.moveTop()
    w.focus()
    setTimeout(() => w.setAlwaysOnTop(false), 1200)
    if (!w.isFocused()) w.flashFrame(true)
  })
  ipcMain.on('win:log', (_e, parts: unknown) => {
    if (Array.isArray(parts)) log('ui', ...parts.slice(0, 8).map((p) => String(p).slice(0, 600)))
  })
  ipcMain.on('win:open-log', () => {
    log('registro abierto por el usuario', `estado=${JSON.stringify(lcu.status)}`)
    setTimeout(() => shell.showItemInFolder(logFile()), 300)
  })

  let lastState = ''
  lcu.on('status', (s: LcuStatus) => {
    if (s.state !== lastState) log('conexión', JSON.stringify(s))
    lastState = s.state
    send('lcu:status', s)
  })
  lcu.on('event', (e: LcuEvent) => {
    for (const p of watched) {
      if (e.uri.startsWith(p)) return send('lcu:event', e)
    }
  })
  remote.on('info', (info: RemoteInfo) => send('remote:info', info))
}

// Fluidez: que la interfaz se pinte con la GPU. Chromium deja fuera algunas tarjetas y
// controladores (lista negra) y entonces todo se pinta con la CPU y las animaciones van a
// tirones; si la GPU fallase de verdad, Chromium vuelve solo al modo por software.
app.commandLine.appendSwitch('ignore-gpu-blocklist')
app.commandLine.appendSwitch('enable-gpu-rasterization')
app.commandLine.appendSwitch('enable-zero-copy')

app.whenReady().then(() => {
  overlay.registerHotkey()
  plays.start()
  log(`DownQ Client ${app.getVersion()} · ${process.platform} · demo=${startMock}`)
  // Para diagnosticar tirones: ¿se está usando la GPU para componer y pintar? Se mira cuando la
  // GPU ya ha arrancado (al principio Chromium aún no lo sabe) y se apunta si su proceso se cae.
  setTimeout(() => {
    const gpu = app.getGPUFeatureStatus()
    void app
      .getGPUInfo('basic')
      .then((info) => {
        const dev = (
          info as { gpuDevice?: { vendorId?: number; deviceId?: number; active?: boolean }[] }
        ).gpuDevice
        return (dev ?? [])
          .map(
            (d) => `${d.vendorId?.toString(16)}:${d.deviceId?.toString(16)}${d.active ? '*' : ''}`
          )
          .join(',')
      })
      .catch(() => '?')
      .then((devices) =>
        log(
          'gpu:',
          `composición=${gpu.gpu_compositing}`,
          `rasterizado=${gpu.rasterization}`,
          `webgl=${gpu.webgl}`,
          `tarjetas=${devices}`
        )
      )
  }, 8000)
  app.on('child-process-gone', (_, d) => {
    if (d.type === 'GPU') log('gpu: el proceso de la GPU se ha cerrado', d.reason, d.exitCode)
  })
  electronApp.setAppUserModelId('gg.downq.client')

  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window))

  protocol.handle('lcu', async (request) => {
    const url = new URL(request.url)
    const path = decodeURIComponent(url.pathname)
    if (!path.startsWith('/lol-game-data/assets/') || path.includes('..')) {
      return new Response(null, { status: 403 })
    }
    try {
      const res = await lcu.asset(path)
      return new Response(new Uint8Array(res.body), {
        status: res.status,
        headers: {
          'Content-Type': res.contentType || 'application/octet-stream',
          'Cache-Control': 'max-age=86400'
        }
      })
    } catch {
      return new Response(null, { status: 502 })
    }
  })

  registerIpc()
  lcu.start()
  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('will-quit', () => globalShortcut.unregisterAll())

app.on('window-all-closed', () => {
  void remote.stop()
  if (process.platform !== 'darwin') app.quit()
})
