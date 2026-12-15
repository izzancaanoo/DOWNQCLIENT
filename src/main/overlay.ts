import { BrowserWindow, globalShortcut, screen } from 'electron'
import type { OverlayClip } from '../shared/api'
import { log } from './log'

export type OverlayMode = 'play' | 'edit'

export const OVERLAY_HOTKEY = 'CommandOrControl+Shift+O'

/**
 * Overlay de partida.
 *
 * Es una ventana normal de Windows, transparente y siempre encima, que deja pasar los clics
 * al juego. No se inyecta en el proceso del juego ni lee su memoria (lo que sí haría un overlay
 * tipo Discord); los datos salen de la Live Client Data API oficial de Riot (puerto 2999).
 * Por eso solo se ve con el juego en «Sin bordes» o «Ventana», no en pantalla completa.
 */
export class Overlay {
  private win: BrowserWindow | null = null
  private inGame = false
  private editing = false
  private hiddenByHotkey = false

  constructor(
    private readonly load: (w: BrowserWindow, hash: string) => void,
    private readonly preload: string
  ) {}

  get mode(): OverlayMode {
    return this.editing ? 'edit' : 'play'
  }

  /** Atajo para ocultar/mostrar el overlay durante la partida. */
  registerHotkey(): void {
    try {
      globalShortcut.register(OVERLAY_HOTKEY, () => {
        this.hiddenByHotkey = !this.hiddenByHotkey
        this.sync()
      })
    } catch (err) {
      log('overlay', 'no se pudo registrar el atajo', err)
    }
  }

  /** El renderer avisa de si hay partida en curso y el overlay está activado. */
  setGame(visible: boolean): void {
    if (visible === this.inGame) return
    this.inGame = visible
    if (!visible) this.hiddenByHotkey = false
    this.sync()
  }

  setEditing(on: boolean): void {
    this.editing = on
    this.sync()
  }

  /** Aviso de «clip en marcha» (solo si el overlay está a la vista). */
  clip(clip: OverlayClip): void {
    if (this.win && !this.win.isDestroyed() && this.win.isVisible())
      this.win.webContents.send('overlay:clip', clip)
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }

  private ensure(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const d = screen.getPrimaryDisplay().bounds
    const w = new BrowserWindow({
      x: d.x,
      y: d.y,
      width: d.width,
      height: d.height,
      show: false,
      transparent: true,
      backgroundColor: '#00000000',
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      hasShadow: false,
      alwaysOnTop: true,
      title: 'DownQ Overlay',
      webPreferences: {
        preload: this.preload,
        sandbox: false,
        contextIsolation: true,
        backgroundThrottling: false
      }
    })
    w.setAlwaysOnTop(true, 'screen-saver')
    w.setIgnoreMouseEvents(true, { forward: true })
    w.webContents.on('did-finish-load', () => w.webContents.send('overlay:mode', this.mode))
    w.on('closed', () => (this.win = null))
    this.load(w, 'overlay')
    this.win = w
    return w
  }

  private sync(): void {
    const show = this.editing || (this.inGame && !this.hiddenByHotkey)
    if (!show) {
      if (this.win && !this.win.isDestroyed()) this.win.hide()
      return
    }
    const w = this.ensure()
    // En juego: no coge el foco ni los clics. Editando: se puede arrastrar todo.
    w.setIgnoreMouseEvents(!this.editing, { forward: true })
    w.setFocusable(this.editing)
    w.webContents.send('overlay:mode', this.mode)
    if (this.editing) {
      w.show()
      w.focus()
    } else {
      w.showInactive()
    }
  }
}
