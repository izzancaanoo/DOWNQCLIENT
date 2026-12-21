/**
 * Cursor propio del cliente (en vez del de Windows), con el estilo, color y tamaño elegidos en
 * Ajustes.
 *
 * Se dibuja en SVG y se aplica con CSS a toda la ventana: cursor normal, de «se puede pulsar»,
 * barra para escribir y de «no disponible».
 */

export type CursorStyle = 'filo' | 'minimal' | 'contorno' | 'punto'
export type CursorSize = 'S' | 'M' | 'L' | 'XL'

export const CURSOR_STYLES: { id: CursorStyle; label: string }[] = [
  { id: 'filo', label: 'Filo' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'contorno', label: 'Contorno' },
  { id: 'punto', label: 'Punto' }
]

export const CURSOR_SIZES: { id: CursorSize; label: string; px: number }[] = [
  { id: 'S', label: 'Pequeño', px: 22 },
  { id: 'M', label: 'Mediano', px: 28 },
  { id: 'L', label: 'Grande', px: 36 },
  { id: 'XL', label: 'Enorme', px: 44 }
]

export const CURSOR_COLORS: { color: string; label: string }[] = [
  { color: '#e2b65c', label: 'Dorado' },
  { color: '#5fd4e6', label: 'Arcano' },
  { color: '#f4f6fb', label: 'Blanco' },
  { color: '#ff5d6c', label: 'Rojo' },
  { color: '#3ad19e', label: 'Verde' },
  { color: '#b07cff', label: 'Morado' },
  { color: '#ff8fc8', label: 'Rosa' }
]

const OUTLINE = '#070a12'
const RED = '#ff5d6c'
const ARROW = 'M3 2 V22 L8.2 17.4 L11.6 25.2 L14.6 23.9 L11.3 16.3 H18.5 Z'

/** Mezcla el color con blanco (amount > 0) o con negro (amount < 0). */
function mix(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return hex
  const n = parseInt(m[1], 16)
  const to = amount > 0 ? 255 : 0
  const a = Math.abs(amount)
  const ch = (shift: number): number => {
    const c = (n >> shift) & 255
    return Math.round(c + (to - c) * a)
  }
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}

const svg = (size: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">${body}</svg>`

/** Dibujo de cada estilo: normal y «se puede pulsar» (hover). */
const DRAW: Record<CursorStyle, (c: string, hover: boolean) => string> = {
  // Punta afilada sin cola, en dos tonos como una gema facetada.
  filo: (c, h) =>
    `<path d="M3 2 L21 12.6 L12 14 L7.6 23 Z" fill="${OUTLINE}" stroke="${OUTLINE}" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="M3 2 L21 12.6 L12 14 Z" fill="${mix(c, h ? 0.55 : 0.3)}"/>` +
    `<path d="M3 2 L12 14 L7.6 23 Z" fill="${mix(c, h ? 0.1 : -0.25)}"/>` +
    (h ? `<circle cx="3.2" cy="2.4" r="1.6" fill="#fff"/>` : ''),
  // La flecha de siempre, de un color y con borde fino.
  minimal: (c, h) =>
    `<path d="${ARROW}" fill="${h ? mix(c, 0.35) : c}" stroke="${OUTLINE}" stroke-width="1.6" stroke-linejoin="round"/>`,
  // Flecha oscura con el borde de color; se rellena al pasar por encima.
  contorno: (c, h) =>
    `<path d="${ARROW}" fill="none" stroke="${OUTLINE}" stroke-width="3.4" stroke-linejoin="round"/>` +
    `<path d="${ARROW}" fill="${h ? mix(c, -0.55) : OUTLINE}" stroke="${c}" stroke-width="1.7" stroke-linejoin="round"/>`,
  // Aro con un punto en el centro; crece y se rellena al pasar por encima.
  punto: (c, h) =>
    `<circle cx="16" cy="16" r="${h ? 9 : 7}" fill="${h ? c : 'none'}" fill-opacity="0.22" stroke="${OUTLINE}" stroke-width="3.4"/>` +
    `<circle cx="16" cy="16" r="${h ? 9 : 7}" fill="none" stroke="${c}" stroke-width="1.6"/>` +
    `<circle cx="16" cy="16" r="2.2" fill="${mix(c, 0.3)}" stroke="${OUTLINE}" stroke-width="1"/>`
}

/** Punto exacto del clic en cada estilo (en la cuadrícula de 32). */
const HOTSPOT: Record<CursorStyle, [number, number]> = {
  filo: [3, 2],
  minimal: [3, 2],
  contorno: [3, 2],
  punto: [16, 16]
}

const IBEAM =
  'M12 5.5 Q16 5.5 16 8.5 Q16 5.5 20 5.5 M16 8.5 V23.5 M12 26.5 Q16 26.5 16 23.5 Q16 26.5 20 26.5'

/** Las imágenes de cada cursor (SVG), para el CSS y la vista previa de Ajustes. */
export function cursorImages(
  style: CursorStyle,
  color: string,
  size: number
): { normal: string; pointer: string; text: string; blocked: string } {
  const draw = DRAW[style] ?? DRAW.filo
  const text =
    `<path d="${IBEAM}" fill="none" stroke="${OUTLINE}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${IBEAM}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
  const blocked =
    style === 'punto'
      ? `<circle cx="16" cy="16" r="7" fill="none" stroke="${OUTLINE}" stroke-width="3.4"/>` +
        `<circle cx="16" cy="16" r="7" fill="none" stroke="${RED}" stroke-width="1.8"/>` +
        `<path d="M11.2 20.8 L20.8 11.2" stroke="${OUTLINE}" stroke-width="3.4" stroke-linecap="round"/>` +
        `<path d="M11.2 20.8 L20.8 11.2" stroke="${RED}" stroke-width="1.8" stroke-linecap="round"/>`
      : `<g opacity="0.5">${draw(color, false)}</g>` +
        `<circle cx="23.5" cy="23.5" r="5" fill="${OUTLINE}" stroke="${RED}" stroke-width="1.8"/>` +
        `<path d="M20.2 26.8 L26.8 20.2" stroke="${RED}" stroke-width="1.8"/>`
  return {
    normal: svg(size, draw(color, false)),
    pointer: svg(size, draw(color, true)),
    text: svg(size, text),
    blocked: svg(size, blocked)
  }
}

const url = (s: string): string => `url("data:image/svg+xml,${encodeURIComponent(s)}")`

const CLICKABLE =
  'button:not(:disabled), a[href], [role="button"], [role="tab"], [role="option"], [role="menuitem"], summary, select, label, input[type="range"], input[type="checkbox"], input[type="radio"], input[type="color"], .cursor-pointer'
const TYPING =
  'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="button"]), textarea, [contenteditable="true"]'
const BLOCKED = 'button:disabled, [aria-disabled="true"], .cursor-not-allowed'

type CursorOpts = { style: CursorStyle; color: string; size: number }

/**
 * Pone (o quita, con `null`) el cursor propio en esta ventana.
 *
 * En la ventana principal se dibuja como un elemento que sigue al ratón (y el del sistema se
 * oculta con `cursor: none`). Con imágenes de cursor de CSS, Chromium vuelve al cursor de Windows
 * cada vez que la imagen no cabe entera en la ventana (cerca de los bordes, con escalado de
 * pantalla o con el puntero ampliado de accesibilidad de Windows), y se iban intercalando los dos.
 * El overlay de partida sigue usando el de CSS: solo recibe el ratón al editarlo.
 */
export function applyCursor(opts: CursorOpts | null): void {
  if (location.hash === '#overlay') return applyCssCursor(opts)
  if (opts) DomCursor.get().set(opts)
  else DomCursor.instance?.remove()
}

/** Elementos donde se deja el cursor del sistema (mover, arrastrar). */
const NATIVE = '.cursor-move, .cursor-grab, .cursor-grabbing, .active\\:cursor-grabbing'

type Kind = 'normal' | 'pointer' | 'text' | 'blocked'

class DomCursor {
  static instance: DomCursor | null = null
  static get(): DomCursor {
    return (DomCursor.instance ??= new DomCursor())
  }

  private readonly css = document.createElement('style')
  private readonly el = document.createElement('div')
  private imgs: Record<Kind, string> = { normal: '', pointer: '', text: '', blocked: '' }
  private hot: Record<Kind, [number, number]> = {
    normal: [0, 0],
    pointer: [0, 0],
    text: [0, 0],
    blocked: [0, 0]
  }
  private kind: Kind | 'native' | null = null
  private size = 28
  private target: Element | null = null
  private x = -100
  private y = -100
  private zoom = 1

  private constructor() {
    this.css.id = 'dq-cursor'
    this.css.textContent = `
html.dq-cursor, html.dq-cursor * { cursor: none !important; }
html.dq-cursor .cursor-move, html.dq-cursor .cursor-move * { cursor: move !important; }
html.dq-cursor :is(.cursor-grab, .active\\:cursor-grabbing) { cursor: grab !important; }
html.dq-cursor :is(.cursor-grabbing, .active\\:cursor-grabbing:active) { cursor: grabbing !important; }
#dq-cursor-el { position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none;
  background: no-repeat center / contain; will-change: transform; display: none; }
`
    this.el.id = 'dq-cursor-el'
    this.el.setAttribute('aria-hidden', 'true')
    document.head.appendChild(this.css)
    document.documentElement.classList.add('dq-cursor')
    const mount = (): void => {
      document.body.appendChild(this.el)
    }
    if (document.body) mount()
    else document.addEventListener('DOMContentLoaded', mount, { once: true })
    window.addEventListener('pointermove', this.onMove, { capture: true, passive: true })
    window.addEventListener('pointerdown', this.onMove, { capture: true, passive: true })
    // Al hacer clic, desplazar o cambiar la interfaz, lo que hay bajo el ratón puede cambiar sin moverlo.
    window.addEventListener('pointerup', this.refresh, { capture: true, passive: true })
    window.addEventListener('wheel', this.refresh, { capture: true, passive: true })
    document.documentElement.addEventListener('pointerleave', this.hide)
    window.addEventListener('blur', this.hide)
    window.addEventListener('resize', this.measure)
    this.measure()
  }

  set({ style, color, size }: CursorOpts): void {
    const imgs = cursorImages(style, color, size)
    // El tamaño elegido es en píxeles de pantalla: se compensa el zoom de la ventana.
    const k = size / 32
    const [hx, hy] = HOTSPOT[style] ?? HOTSPOT.filo
    this.imgs = {
      normal: url(imgs.normal),
      pointer: url(imgs.pointer),
      text: url(imgs.text),
      blocked: url(imgs.blocked)
    }
    this.hot = {
      normal: [hx * k, hy * k],
      pointer: [hx * k, hy * k],
      text: [16 * k, 16 * k],
      blocked: [hx * k, hy * k]
    }
    this.size = size
    this.kind = null
    this.measure()
  }

  remove(): void {
    window.removeEventListener('pointermove', this.onMove, { capture: true })
    window.removeEventListener('pointerdown', this.onMove, { capture: true })
    window.removeEventListener('pointerup', this.refresh, { capture: true })
    window.removeEventListener('wheel', this.refresh, { capture: true })
    document.documentElement.removeEventListener('pointerleave', this.hide)
    window.removeEventListener('blur', this.hide)
    window.removeEventListener('resize', this.measure)
    document.documentElement.classList.remove('dq-cursor')
    this.css.remove()
    this.el.remove()
    DomCursor.instance = null
  }

  /** Zoom de la ventana (el contenido mide 1280 «lógicos» y se amplía en los tamaños mayores). */
  private readonly measure = (): void => {
    const z = window.innerWidth > 0 ? window.outerWidth / window.innerWidth : 1
    this.zoom = Number.isFinite(z) && z >= 0.5 && z <= 4 ? z : 1
    const css = this.size / this.zoom
    this.el.style.width = `${css}px`
    this.el.style.height = `${css}px`
    this.kind = null
    this.draw()
  }

  private readonly onMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return
    this.x = e.clientX
    this.y = e.clientY
    this.target = e.target instanceof Element ? e.target : null
    this.draw()
  }

  private readonly refresh = (): void => {
    requestAnimationFrame(() => {
      this.target = document.elementFromPoint(this.x, this.y)
      this.draw()
    })
  }

  private readonly hide = (): void => {
    this.el.style.display = 'none'
    this.kind = null
  }

  private kindOf(t: Element | null): Kind | 'native' {
    if (!t) return 'normal'
    if (t.closest(NATIVE)) return 'native'
    if (t.closest(BLOCKED)) return 'blocked'
    if (t.closest(TYPING)) return 'text'
    if (t.closest(CLICKABLE)) return 'pointer'
    return 'normal'
  }

  private draw(): void {
    if (this.x < 0 && this.y < 0) return
    const kind = this.kindOf(this.target)
    if (kind !== this.kind) {
      this.kind = kind
      if (kind === 'native') {
        this.el.style.display = 'none'
        return
      }
      this.el.style.backgroundImage = this.imgs[kind]
      this.el.style.display = 'block'
    }
    if (kind === 'native') return
    const [hx, hy] = this.hot[kind]
    this.el.style.transform = `translate3d(${this.x - hx / this.zoom}px, ${this.y - hy / this.zoom}px, 0)`
  }
}

/** Cursor con imágenes de CSS (solo el overlay de partida). */
function applyCssCursor(opts: CursorOpts | null): void {
  let el = document.getElementById('dq-cursor') as HTMLStyleElement | null
  if (!opts) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('style')
    el.id = 'dq-cursor'
    document.head.appendChild(el)
  }
  const { style, color, size } = opts
  const k = size / 32
  const img = cursorImages(style, color, size)
  const [hx, hy] = HOTSPOT[style] ?? HOTSPOT.filo
  const hot = (x: number, y: number): string => `${Math.round(x * k)} ${Math.round(y * k)}`
  // Sin @layer: así gana a las utilidades de Tailwind (cursor-pointer, etc.).
  el.textContent = `
html, html * { cursor: ${url(img.normal)} ${hot(hx, hy)}, default; }
:is(${CLICKABLE}), :is(${CLICKABLE}) * { cursor: ${url(img.pointer)} ${hot(hx, hy)}, pointer; }
:is(${TYPING}) { cursor: ${url(img.text)} ${hot(16, 16)}, text; }
:is(${BLOCKED}), :is(${BLOCKED}) * { cursor: ${url(img.blocked)} ${hot(hx, hy)}, not-allowed; }
.cursor-move, .cursor-move * { cursor: move; }
.cursor-grab { cursor: grab; }
.cursor-grabbing, .active\\:cursor-grabbing:active { cursor: grabbing; }
`
}
