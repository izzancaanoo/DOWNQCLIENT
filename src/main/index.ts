import { app, shell, BrowserWindow, ipcMain, protocol } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type { HttpMethod, LcuEvent, LcuStatus, RemoteInfo, UpdateStatus } from '../shared/types'
import { LcuService } from './lcu/service'
import { ChampSelectService } from './champselect'
import { RemotePickServer } from './remote/server'
import { fetchTournament } from './ddq'
import { BuildsService } from './builds'
import { SerfService } from './serf'
import { ChampionPositions } from './positions'
import { log, logFile } from './log'
import { Updater } from './updater'

// Modo demo: `DOWNQ_MOCK=1` o argumento `--mock`. También se activa desde la UI.
const startMock = process.env['DOWNQ_MOCK'] === '1' || process.argv.includes('--mock')

const lcu = new LcuService(startMock)
const champSelect = new ChampSelectService(lcu)
const remote = new RemotePickServer(lcu, champSelect)
const builds = new BuildsService(lcu)
const serf = new SerfService(lcu)
const positions = new ChampionPositions(lcu)
const updater = new Updater()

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

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 800,
    minWidth: 1180,
    minHeight: 700,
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

  mainWindow.on('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => (mainWindow = null))

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (/^https?:\/\//.test(details.url)) void shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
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
  ipcMain.on('win:maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.on('win:close', () => mainWindow?.close())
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

app.whenReady().then(() => {
  log(`DownQ Client ${app.getVersion()} · ${process.platform} · demo=${startMock}`)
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

app.on('window-all-closed', () => {
  void remote.stop()
  if (process.platform !== 'darwin') app.quit()
})
