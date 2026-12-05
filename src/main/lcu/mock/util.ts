import type { HttpMethod, LcuResponse } from '../../../shared/types'

export type Res = LcuResponse<unknown>
export interface RouteCtx {
  params: string[]
  body: unknown
  query: URLSearchParams
}
export interface Route {
  method: HttpMethod
  pattern: RegExp
  handler: (ctx: RouteCtx) => Res | Promise<Res>
}

/** Declara una ruta con parámetros `:nombre` (se decodifican con decodeURIComponent). */
export function route(method: HttpMethod, path: string, handler: Route['handler']): Route {
  const pattern = new RegExp('^' + path.replace(/:[a-zA-Z]+/g, '([^/]+)') + '$')
  return { method, pattern, handler }
}

export const ok = (data: unknown = null, status = 200): Res => ({ ok: true, status, data })
export const noContent = (): Res => ({ ok: true, status: 204, data: null })
export const fail = (status: number, message: string): Res => ({
  ok: false,
  status,
  data: { message }
})

export const rand = (min: number, max: number): number => min + Math.random() * (max - min)
export const randInt = (min: number, max: number): number => Math.floor(rand(min, max + 1))
export const chance = (p: number): boolean => Math.random() < p
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]
export function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
let seq = 1
export const uid = (prefix = ''): string =>
  `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`

// ───────────────────────── jugadores ficticios ─────────────────────────

const NAMES = [
  'Kaiser Lobo',
  'Nébula',
  'Ratón Feroz',
  'Sol de Oro',
  'Tormenta',
  'Hielo Negro',
  'Zeta',
  'Lince',
  'Cuervo',
  'Mantis',
  'Valquiria',
  'Dragón Azul',
  'Pixel',
  'Bruma',
  'Halcón',
  'Rayo Gris',
  'Sombra',
  'Trueno',
  'Kraken',
  'Sirena',
  'Fénix',
  'Neón',
  'Coyote',
  'Mistral',
  'Ónix',
  'Pantera',
  'Vórtice',
  'Yeti',
  'Ámbar',
  'Oráculo',
  'Titán',
  'Ícaro',
  'Lobo Solitario',
  'Gárgola',
  'Bisonte',
  'Escarcha',
  'Nómada',
  'Centella',
  'Quimera',
  'Arcano',
  'Tifón',
  'Sable',
  'Erizo',
  'Polaris',
  'Duende',
  'Ciclón',
  'Cobra',
  'Zafiro',
  'Grifo',
  'Vega'
]
const TAGS = ['EUW', 'ESP', 'DQC', '1234', '777', 'MAD', 'BCN', 'GG', 'KING', 'XD', 'EUW1', '420']

export interface FakePlayer {
  summonerId: number
  puuid: string
  gameName: string
  tagLine: string
  icon: number
  level: number
}

let nameCursor = Math.floor(Math.random() * NAMES.length)
let idCursor = 50_000

export function fakePlayer(): FakePlayer {
  const gameName = NAMES[nameCursor++ % NAMES.length]
  const id = idCursor++
  return {
    summonerId: id,
    puuid: `mock-puuid-${id}`,
    gameName,
    tagLine: pick(TAGS),
    icon: randInt(1, 28),
    level: randInt(40, 520)
  }
}

// ───────────────────────── posiciones ─────────────────────────

export const POSITIONS = ['top', 'jungle', 'middle', 'bottom', 'utility'] as const
export type Pos = (typeof POSITIONS)[number]

export const POSITION_ROLES: Record<Pos, string[]> = {
  top: ['fighter', 'tank'],
  jungle: ['fighter', 'assassin', 'tank'],
  middle: ['mage', 'assassin'],
  bottom: ['marksman'],
  utility: ['support']
}

export const POSITION_SPELLS: Record<Pos, [number, number]> = {
  top: [4, 12],
  jungle: [4, 11],
  middle: [4, 14],
  bottom: [4, 7],
  utility: [4, 3]
}

/** Valores de posición de la sala (LCU) → posición de juego. */
export const LOBBY_TO_POS: Record<string, Pos> = {
  TOP: 'top',
  JUNGLE: 'jungle',
  MIDDLE: 'middle',
  BOTTOM: 'bottom',
  UTILITY: 'utility'
}
