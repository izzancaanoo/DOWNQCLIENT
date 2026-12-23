import { create } from 'zustand'
import { MotionGlobalConfig } from 'framer-motion'
import type { MusicLink } from '@shared/types'
import {
  applyCursor,
  CURSOR_SIZES,
  CURSOR_STYLES,
  type CursorSize,
  type CursorStyle
} from '@renderer/lib/cursor'

export type MusicStyle = 'epica' | 'lofi' | 'synthwave'

export type OverlayWidget = 'clock' | 'gold' | 'stats' | 'build' | 'objectives' | 'feed' | 'twitch'

export interface WidgetPlace {
  on: boolean
  /** posición en fracción de la pantalla (0..1), esquina superior izquierda */
  x: number
  y: number
}

export const OVERLAY_WIDGETS: { id: OverlayWidget; label: string; hint: string }[] = [
  { id: 'clock', label: 'Reloj y marcador', hint: 'Tiempo, asesinatos, torres y dragones' },
  { id: 'gold', label: 'Oro de los equipos', hint: 'Oro en objetos y diferencia' },
  { id: 'stats', label: 'Tus estadísticas', hint: 'KDA, CS por minuto y oro' },
  { id: 'build', label: 'Siguiente objeto', hint: 'De la build más popular, con sus componentes' },
  { id: 'objectives', label: 'Dragón y Barón', hint: 'Cuándo vuelven (aproximado)' },
  { id: 'feed', label: 'Sucesos', hint: 'Asesinatos, rachas y objetivos recientes' },
  { id: 'twitch', label: 'Chat de Twitch', hint: 'El chat de tu directo, para leerlo jugando' }
]

export const DEFAULT_PLACES: Record<OverlayWidget, WidgetPlace> = {
  clock: { on: true, x: 0.42, y: 0.075 },
  gold: { on: true, x: 0.42, y: 0.155 },
  // a la izquierda, junto a los retratos de los aliados
  objectives: { on: true, x: 0.045, y: 0.18 },
  stats: { on: true, x: 0.045, y: 0.29 },
  build: { on: true, x: 0.045, y: 0.37 },
  feed: { on: false, x: 0.8, y: 0.3 },
  twitch: { on: false, x: 0.8, y: 0.45 }
}

export interface Settings {
  /** música en la cola y la selección */
  musicOn: boolean
  /** 0..1 */
  musicVolume: number
  musicStyle: MusicStyle
  /** efectos de sonido de la interfaz */
  sfxOn: boolean
  sfxVolume: number
  /** sacar la ventana al frente (partida encontrada, tu turno…) */
  attention: boolean
  /** animación grande «TU TURNO» */
  turnBanner: boolean
  /** alarma cuando quedan 10 s para elegir */
  hurryAlarm: boolean
  /** importar runas y hechizos más populares al fijar campeón */
  autoImport: boolean
  /** tecla de Destello al importar hechizos (auto = la que ya llevas) */
  flashKey: 'auto' | 'D' | 'F'
  /** Spotify / YouTube Music vinculado (botón y reproductor en la barra de arriba) */
  musicLink: MusicLink | null
  /** callar la música del cliente mientras suena la tuya */
  pauseOwnMusic: boolean
  /** animaciones y efectos de la interfaz (desactivadas: todo aparece al instante y quieto) */
  animations: boolean
  /** cursor propio del cliente en vez del de Windows */
  cursorCustom: boolean
  cursorStyle: CursorStyle
  /** color del cursor (#rrggbb) */
  cursorColor: string
  cursorSize: CursorSize
  /** descargar por adelantado los modelos 3D (baneo) para que carguen al instante */
  preloadModels: boolean
  /** overlay durante la partida */
  overlayOn: boolean
  overlayOpacity: number
  overlayScale: number
  overlayWidgets: Record<OverlayWidget, WidgetPlace>
  /** canal del chat de Twitch del overlay ('' = el que tengas en la web del torneo) */
  twitchChannel: string
}

const KEY = 'dq-settings'

const DEFAULTS: Settings = {
  musicOn: true,
  musicVolume: 0.5,
  musicStyle: 'lofi',
  sfxOn: true,
  sfxVolume: 0.7,
  attention: true,
  turnBanner: true,
  hurryAlarm: true,
  autoImport: false,
  flashKey: 'auto',
  musicLink: null,
  pauseOwnMusic: true,
  animations: true,
  cursorCustom: true,
  cursorStyle: 'filo',
  cursorColor: '#e2b65c',
  cursorSize: 'M',
  preloadModels: true,
  overlayOn: false,
  overlayOpacity: 0.9,
  overlayScale: 1,
  overlayWidgets: DEFAULT_PLACES,
  twitchChannel: ''
}

function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Settings> | null
    if (saved)
      return {
        ...DEFAULTS,
        ...saved,
        // Elementos nuevos del overlay que aún no estaban guardados.
        overlayWidgets: { ...DEFAULT_PLACES, ...(saved.overlayWidgets ?? {}) }
      }
    // Ajustes de versiones anteriores, guardados cada uno por separado.
    return {
      ...DEFAULTS,
      sfxOn: localStorage.getItem('dq-muted') !== '1',
      musicOn: localStorage.getItem('dq-music') !== '0',
      autoImport: localStorage.getItem('dq-auto-runes') === '1'
    }
  } catch {
    return DEFAULTS
  }
}

interface SettingsStore extends Settings {
  set(patch: Partial<Settings>): void
  reset(): void
}

export const useSettings = create<SettingsStore>((set, get) => ({
  ...load(),
  set(patch) {
    set(patch)
    const state = get()
    const values = Object.fromEntries(
      (Object.keys(DEFAULTS) as (keyof Settings)[]).map((k) => [k, state[k]])
    )
    try {
      localStorage.setItem(KEY, JSON.stringify(values))
    } catch {
      /* sin almacenamiento */
    }
  },
  reset() {
    get().set(DEFAULTS)
  }
}))

export const settings = (): Settings => useSettings.getState()

// La ventana principal y la del overlay comparten los ajustes: si una los cambia, la otra se
// entera por el evento «storage» del navegador.
window.addEventListener('storage', (e) => {
  if (e.key === KEY) useSettings.setState(load())
})

/** Cambia un elemento del overlay. */
export function setWidget(id: OverlayWidget, patch: Partial<WidgetPlace>): void {
  const s = useSettings.getState()
  s.set({ overlayWidgets: { ...s.overlayWidgets, [id]: { ...s.overlayWidgets[id], ...patch } } })
}

/** Sin animaciones: framer-motion salta al estado final y el CSS no anima ni hace transiciones. */
export const animationsOn = (): boolean => useSettings.getState().animations

function applyAnimations(on: boolean): void {
  MotionGlobalConfig.skipAnimations = !on
  document.documentElement.classList.toggle('no-anim', !on)
}
applyAnimations(animationsOn())
useSettings.subscribe((st, prev) => {
  if (st.animations !== prev.animations) applyAnimations(st.animations)
})

function syncCursor(st: Settings): void {
  const px = CURSOR_SIZES.find((c) => c.id === st.cursorSize)?.px ?? 28
  const style = CURSOR_STYLES.some((c) => c.id === st.cursorStyle) ? st.cursorStyle : 'filo'
  applyCursor(st.cursorCustom ? { style, color: st.cursorColor, size: px } : null)
}
syncCursor(useSettings.getState())
useSettings.subscribe((st, prev) => {
  if (
    st.cursorCustom !== prev.cursorCustom ||
    st.cursorStyle !== prev.cursorStyle ||
    st.cursorColor !== prev.cursorColor ||
    st.cursorSize !== prev.cursorSize
  )
    syncCursor(st)
})
