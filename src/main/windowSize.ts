import { app, screen, type BrowserWindow } from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import {
  BASE_WIDTH,
  WINDOW_SIZES,
  type WindowSizeId,
  type WindowSizeInfo
} from '../shared/windowSizes'
import { log } from './log'

const file = (): string => join(app.getPath('userData'), 'window.json')

function saved(): WindowSizeId | null {
  try {
    const id = JSON.parse(readFileSync(file(), 'utf8')).size
    return WINDOW_SIZES.some((s) => s.id === id) ? id : null
  } catch {
    return null
  }
}

const displayOf = (win?: BrowserWindow | null): Electron.Display =>
  win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay()

/** Tamaños que caben en la pantalla (el que la ocupa entera, p. ej. 1920×1080, también vale). */
function fitting(win?: BrowserWindow | null): WindowSizeId[] {
  const { width, height } = displayOf(win).size
  const ok = WINDOW_SIZES.filter((s) => s.width <= width && s.height <= height).map((s) => s.id)
  return ok.length ? ok : ['small']
}

let current: WindowSizeId = 'small'

/** El elegido si cabe; si no (o la primera vez), el mediano, o el pequeño si no cabe. */
export function initialSize(): { width: number; height: number } {
  const fits = fitting()
  const pref = saved()
  current = pref && fits.includes(pref) ? pref : fits.includes('medium') ? 'medium' : 'small'
  const s = WINDOW_SIZES.find((x) => x.id === current)!
  return { width: s.width, height: s.height }
}

/** El contenido siempre mide 1280×720 «lógicos»: en los tamaños mayores se amplía. */
export function applyZoom(win: BrowserWindow): void {
  const s = WINDOW_SIZES.find((x) => x.id === current)!
  win.webContents.setZoomFactor(s.width / BASE_WIDTH)
  // Sin zoom con Ctrl+rueda ni pellizco: descuadraría la interfaz.
  void win.webContents.setVisualZoomLevelLimits(1, 1)
}

export function sizeInfo(win: BrowserWindow | null): WindowSizeInfo {
  return { current, fits: fitting(win) }
}

export function setWindowSize(win: BrowserWindow, id: WindowSizeId): WindowSizeInfo {
  const s = WINDOW_SIZES.find((x) => x.id === id)
  if (!s || !fitting(win).includes(id)) return sizeInfo(win)
  current = id
  try {
    writeFileSync(file(), JSON.stringify({ size: id }))
  } catch (err) {
    log('ventana: no se pudo guardar el tamaño', (err as Error).message)
  }
  if (win.isMaximized()) win.unmaximize()
  win.setResizable(true)
  win.setMinimumSize(s.width, s.height)
  win.setMaximumSize(s.width, s.height)
  win.setContentSize(s.width, s.height)
  win.setResizable(false)
  placeWindow(win)
  applyZoom(win)
  return sizeInfo(win)
}

/** Centrada en la zona útil; si ocupa toda la pantalla, desde la esquina (tapa la barra de tareas). */
export function placeWindow(win: BrowserWindow): void {
  const d = displayOf(win)
  const [w, h] = win.getSize()
  if (w > d.workArea.width || h > d.workArea.height) win.setPosition(d.bounds.x, d.bounds.y)
  else win.center()
}
