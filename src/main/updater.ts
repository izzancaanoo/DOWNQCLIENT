import { app } from 'electron'
import { EventEmitter } from 'events'
import { autoUpdater } from 'electron-updater'
import type { UpdateStatus } from '../shared/types'
import { log } from './log'

const EVERY = 30 * 60_000

/**
 * Actualizaciones automáticas desde GitHub Releases (latest.yml que sube la acción de Windows).
 * Descarga sola en segundo plano; la interfaz decide cuándo reiniciar para no cortar una partida.
 */
export class Updater extends EventEmitter {
  private _status: UpdateStatus = { state: 'idle', current: app.getVersion() }

  get status(): UpdateStatus {
    return this._status
  }

  private set(s: Partial<UpdateStatus>): void {
    this._status = { ...this._status, ...s }
    this.emit('status', this._status)
  }

  start(): void {
    // Solo la app instalada se actualiza (en desarrollo o en Linux no hay instalador NSIS).
    if (!app.isPackaged || process.platform !== 'win32') return
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.logger = {
      info: (m) => log('update', String(m)),
      warn: (m) => log('update', String(m)),
      error: (m) => log('update error', String(m)),
      debug: () => {}
    }
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking' }))
    autoUpdater.on('update-not-available', () => this.set({ state: 'none' }))
    autoUpdater.on('update-available', (i) =>
      this.set({ state: 'downloading', version: i.version, percent: 0 })
    )
    autoUpdater.on('download-progress', (p) =>
      this.set({ state: 'downloading', percent: Math.round(p.percent) })
    )
    autoUpdater.on('update-downloaded', (i) => this.set({ state: 'ready', version: i.version }))
    autoUpdater.on('error', (e) => {
      log('update error', e?.message ?? String(e))
      // Un fallo (sin internet, GitHub caído) no debe molestar: se reintenta en la siguiente vuelta.
      if (this._status.state !== 'ready') this.set({ state: 'error' })
    })
    const check = (): void => {
      if (this._status.state === 'ready' || this._status.state === 'downloading') return
      autoUpdater.checkForUpdates().catch(() => {})
    }
    setTimeout(check, 5_000)
    setInterval(check, EVERY)
  }

  install(): void {
    if (this._status.state !== 'ready') return
    log('update', `instalando ${this._status.version}`)
    // Silencioso y vuelve a abrir la app al terminar.
    setImmediate(() => autoUpdater.quitAndInstall(true, true))
  }
}
